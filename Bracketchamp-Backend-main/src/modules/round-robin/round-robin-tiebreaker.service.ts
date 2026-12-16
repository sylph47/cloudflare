import { Injectable } from '@nestjs/common';
import { TiebreakMethod } from '@prisma/client';

export type RoundRobinTiebreakCriterion =
  | 'HEAD_TO_HEAD'
  | 'SCORE_DIFFERENCE'
  | 'POINTS_FOR'
  | 'WINS'
  | 'WIN_PERCENTAGE'
  | 'SONNEBORN_BERGER'
  | 'BUCHHOLZ';

export interface RoundRobinTiebreakConfig {
  tiebreakMethod?: TiebreakMethod | string | null;
  tiebreakers?: string[] | null;
  rrWinPoints?: number | null;
  rrDrawPoints?: number | null;
  rrLossPoints?: number | null;
  stageOptions?: any;
}

const FLOAT_EPSILON = 1e-9;

const LEGACY_DEFAULT_CRITERIA: RoundRobinTiebreakCriterion[] = [
  'HEAD_TO_HEAD',
  'SCORE_DIFFERENCE',
  'POINTS_FOR',
  'WINS',
  'WIN_PERCENTAGE',
];

/**
 * ============================================================================
 * ARCHITECTURAL SPECIFICATION: ROUND ROBIN TIE-BREAK ENGINE
 * ============================================================================
 * Resolves Round Robin rankings dynamically from saved stage / ruleSet config:
 * 1. Primary criterion is ALWAYS total Points (descending).
 * 2. Secondary criteria follow configured order strictly:
 *    - stageOptions.tiebreakers (ordered list, if configured)
 *    - ruleSet.tiebreakMethod (HEAD_TO_HEAD, SONNEBORN_BERGER, BUCHHOLZ, NONE)
 *    - Legacy default cascade (when no configuration is supplied)
 * 3. Supports 2-way and multi-participant (3+ way) Head-to-Head mini-leagues,
 *    Score Difference, Points For, Wins, Win Percentage, Sonneborn-Berger, and Buchholz.
 * 4. Registration Seed & UUID are ONLY deterministic display fallbacks at the end
 *    of resolveRankings and are NEVER used to resolve qualification-boundary ties.
 * ============================================================================
 */
@Injectable()
export class RoundRobinTieBreakerService {
  /**
   * Extracts stage-isolated tiebreak configuration without leaking Stage 1
   * settings into subsequent stages.
   */
  extractStageConfig(stage: any, tournament?: any): RoundRobinTiebreakConfig | undefined {
    const isFirstOrSingleStage = !stage?.order || stage.order <= 1;
    const stageRuleSet = stage?.ruleSet ?? null;
    const effectiveRuleSet =
      stageRuleSet ?? (isFirstOrSingleStage ? (tournament?.ruleSet ?? null) : null);

    const stageOptions = stage?.stageOptions ?? stage?.options ?? null;

    let metadataStageCfg: any = null;
    if (tournament?.metadata?.rules) {
      try {
        const parsed =
          typeof tournament.metadata.rules === 'string' &&
          tournament.metadata.rules.trim().startsWith('{')
            ? JSON.parse(tournament.metadata.rules)
            : tournament.metadata.rules;
        if (parsed && Array.isArray(parsed.stagesConfig)) {
          metadataStageCfg = stage
            ? parsed.stagesConfig.find(
                (c: any) =>
                  c.id === stage.id ||
                  (c.order !== undefined && c.order === stage.order) ||
                  (c.name && c.name === stage.name),
              )
            : parsed.stagesConfig[0];
        }
      } catch {
        metadataStageCfg = null;
      }
    }

    const tiebreakers = Array.isArray(stageOptions?.tiebreakers)
      ? stageOptions.tiebreakers
      : Array.isArray(metadataStageCfg?.options?.tiebreakers)
        ? metadataStageCfg.options.tiebreakers
        : Array.isArray(metadataStageCfg?.tiebreakers)
          ? metadataStageCfg.tiebreakers
          : undefined;

    const tiebreakMethod =
      stageOptions?.tiebreakMethod !== undefined
        ? stageOptions.tiebreakMethod
        : effectiveRuleSet?.tiebreakMethod !== undefined
          ? effectiveRuleSet.tiebreakMethod
          : metadataStageCfg?.tiebreakMethod;

    const rrWinPoints = effectiveRuleSet?.rrWinPoints;
    const rrDrawPoints = effectiveRuleSet?.rrDrawPoints;
    const rrLossPoints = effectiveRuleSet?.rrLossPoints;

    if (
      tiebreakers === undefined &&
      tiebreakMethod === undefined &&
      rrWinPoints === undefined &&
      rrDrawPoints === undefined &&
      rrLossPoints === undefined
    ) {
      return undefined;
    }

    return {
      tiebreakMethod,
      tiebreakers,
      rrWinPoints,
      rrDrawPoints,
      rrLossPoints,
    };
  }

  /**
   * Main entry point to resolve and fully rank calculated standings.
   * Groups participants by points, resolves ties using the configured criteria pipeline,
   * applies seed/UUID strictly as final deterministic display fallback, and maps currentRank.
   */
  resolveRankings(
    standings: any[],
    completedMatches: any[],
    config?: RoundRobinTiebreakConfig | TiebreakMethod | string,
  ): any[] {
    if (!Array.isArray(standings) || standings.length === 0) {
      return [];
    }

    const buckets = this.partitionStandingsByConfiguredCriteria(
      standings,
      completedMatches || [],
      config,
    );

    const finalRanked: any[] = [];
    for (const bucket of buckets) {
      if (bucket.length === 1) {
        finalRanked.push(bucket[0]);
      } else {
        const displaySorted = [...bucket].sort((a, b) => this.applyDisplayFallbackOnly(a, b));
        finalRanked.push(...displaySorted);
      }
    }

    return finalRanked.map((s, index) => ({
      ...s,
      currentRank: index + 1,
    }));
  }

  /**
   * Detects whether an unresolvable tie spans the qualification boundary (rank q vs q+1)
   * under Points + configured tiebreaker criteria.
   * Never treats registration seed or registration UUID as a valid qualification tie-breaker.
   */
  detectQualificationBoundaryTie(
    standings: any[],
    qualifiersCount: number,
    completedMatches: any[],
    config?: RoundRobinTiebreakConfig | TiebreakMethod | string,
  ): {
    hasUnresolvedTie: boolean;
    tiedRegistrations: any[];
    reason?: string;
  } {
    if (!Array.isArray(standings) || qualifiersCount <= 0 || standings.length <= qualifiersCount) {
      return { hasUnresolvedTie: false, tiedRegistrations: [] };
    }

    const buckets = this.partitionStandingsByConfiguredCriteria(
      standings,
      completedMatches || [],
      config,
    );

    let indexOffset = 0;
    for (const bucket of buckets) {
      const bucketStart = indexOffset;
      const bucketEnd = indexOffset + bucket.length;

      if (bucketStart < qualifiersCount && bucketEnd > qualifiersCount) {
        const names = bucket.map(
          (s) => s.registration?.playerProfile?.displayName || s.registrationId,
        );
        const pts = bucket[0]?.points ?? 0;
        const resolvedCfg = this.resolveCriteria(config);
        const criteriaLabel =
          resolvedCfg.mode === 'CONFIGURED'
            ? resolvedCfg.criteria.length > 0
              ? resolvedCfg.criteria.join(', ')
              : 'NONE (points only)'
            : 'default Round Robin tiebreakers';
        return {
          hasUnresolvedTie: true,
          tiedRegistrations: bucket,
          reason: `Unresolved tie at qualification cutoff (${qualifiersCount}) on ${pts} pts [${criteriaLabel}] among: ${names.join(', ')}`,
        };
      }

      indexOffset = bucketEnd;
    }

    return { hasUnresolvedTie: false, tiedRegistrations: [] };
  }

  /**
   * Compare head-to-head match history between exactly two competitors.
   * Returns negative if playerA ranks higher, positive if playerB ranks higher, 0 if tied.
   */
  compareHeadToHead(playerAId: string, playerBId: string, completedMatches: any[]): number {
    const directMatches = (completedMatches || []).filter(
      (m) =>
        !m.isBye &&
        !(m as any).isWalkover &&
        ((m.playerOneRegistrationId === playerAId && m.playerTwoRegistrationId === playerBId) ||
          (m.playerOneRegistrationId === playerBId && m.playerTwoRegistrationId === playerAId)),
    );

    let playerAWins = 0;
    let playerBWins = 0;

    for (const match of directMatches) {
      const p1 = match.playerOneRegistrationId;
      const p2 = match.playerTwoRegistrationId;
      const outcome = this.getMatchOutcomeForPlayers(match, p1, p2);
      if (outcome === 'P1_WIN') {
        if (p1 === playerAId) playerAWins++;
        else playerBWins++;
      } else if (outcome === 'P2_WIN') {
        if (p2 === playerAId) playerAWins++;
        else playerBWins++;
      }
    }

    if (playerAWins > playerBWins) return -1;
    if (playerBWins > playerAWins) return 1;
    return 0;
  }

  compareScoreDifference(playerA: any, playerB: any): number {
    const diffA = playerA.scoreDifference ?? (playerA.pointsFor ?? 0) - (playerA.pointsAgainst ?? 0);
    const diffB = playerB.scoreDifference ?? (playerB.pointsFor ?? 0) - (playerB.pointsAgainst ?? 0);
    if (diffA !== diffB) {
      return diffB - diffA;
    }
    return 0;
  }

  comparePointsFor(playerA: any, playerB: any): number {
    const ptsA = playerA.pointsFor ?? 0;
    const ptsB = playerB.pointsFor ?? 0;
    if (ptsA !== ptsB) {
      return ptsB - ptsA;
    }
    return 0;
  }

  compareWins(playerA: any, playerB: any): number {
    const winsA = playerA.wins ?? 0;
    const winsB = playerB.wins ?? 0;
    if (winsA !== winsB) {
      return winsB - winsA;
    }
    return 0;
  }

  compareWinPercentage(playerA: any, playerB: any): number {
    const pctA = playerA.winPercentage ?? 0.0;
    const pctB = playerB.winPercentage ?? 0.0;
    if (Math.abs(pctA - pctB) > FLOAT_EPSILON) {
      return pctB - pctA;
    }
    return 0;
  }

  compareRegistrationSeed(playerA: any, playerB: any): number {
    const seedA = playerA.seed !== null && playerA.seed !== undefined ? playerA.seed : Infinity;
    const seedB = playerB.seed !== null && playerB.seed !== undefined ? playerB.seed : Infinity;
    if (seedA !== seedB) {
      return seedA - seedB;
    }
    return 0;
  }

  compareRegistrationUuid(playerA: any, playerB: any): number {
    const idA = playerA.registrationId ?? '';
    const idB = playerB.registrationId ?? '';
    return idA.localeCompare(idB);
  }

  private normalizeCriterion(raw: unknown): RoundRobinTiebreakCriterion | null {
    if (typeof raw !== 'string') return null;
    const key = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
    switch (key) {
      case 'HEADTOHEAD':
      case 'H2H':
        return 'HEAD_TO_HEAD';
      case 'SCOREDIFFERENCE':
      case 'SCOREDIFF':
      case 'GOALDIFFERENCE':
      case 'GOALDIFF':
      case 'GD':
      case 'MAPDIFFERENCE':
      case 'MAPDIFF':
        return 'SCORE_DIFFERENCE';
      case 'POINTSFOR':
      case 'SCOREFOR':
      case 'POINTSSCORED':
      case 'GOALSFOR':
      case 'PF':
        return 'POINTS_FOR';
      case 'WINS':
      case 'MOSTWINS':
        return 'WINS';
      case 'WINPERCENTAGE':
      case 'WINPCT':
      case 'WINRATE':
        return 'WIN_PERCENTAGE';
      case 'SONNEBORNBERGER':
      case 'SB':
        return 'SONNEBORN_BERGER';
      case 'BUCHHOLZ':
      case 'BH':
        return 'BUCHHOLZ';
      default:
        return null;
    }
  }

  private resolveCriteria(
    config?: RoundRobinTiebreakConfig | TiebreakMethod | string,
  ): {
    mode: 'LEGACY_DEFAULT' | 'CONFIGURED';
    criteria: RoundRobinTiebreakCriterion[];
    winPoints: number;
    drawPoints: number;
    lossPoints: number;
  } {
    if (config === undefined || config === null) {
      return {
        mode: 'LEGACY_DEFAULT',
        criteria: [...LEGACY_DEFAULT_CRITERIA],
        winPoints: 3.0,
        drawPoints: 1.0,
        lossPoints: 0.0,
      };
    }

    const cfgObj: RoundRobinTiebreakConfig =
      typeof config === 'string' ? { tiebreakMethod: config } : config;

    const winPoints = cfgObj.rrWinPoints ?? 3.0;
    const drawPoints = cfgObj.rrDrawPoints ?? 1.0;
    const lossPoints = cfgObj.rrLossPoints ?? 0.0;

    const rawList = Array.isArray(cfgObj.tiebreakers)
      ? cfgObj.tiebreakers
      : Array.isArray(cfgObj.stageOptions?.tiebreakers)
        ? cfgObj.stageOptions.tiebreakers
        : undefined;

    if (rawList !== undefined) {
      const deduped: RoundRobinTiebreakCriterion[] = [];
      const seen = new Set<RoundRobinTiebreakCriterion>();
      for (const entry of rawList) {
        const normalized = this.normalizeCriterion(entry);
        if (normalized && !seen.has(normalized)) {
          seen.add(normalized);
          deduped.push(normalized);
        }
      }
      return {
        mode: 'CONFIGURED',
        criteria: deduped,
        winPoints,
        drawPoints,
        lossPoints,
      };
    }

    const rawMethod = cfgObj.stageOptions?.tiebreakMethod ?? cfgObj.tiebreakMethod;
    if (rawMethod === undefined || rawMethod === null) {
      return {
        mode: 'LEGACY_DEFAULT',
        criteria: [...LEGACY_DEFAULT_CRITERIA],
        winPoints,
        drawPoints,
        lossPoints,
      };
    }

    const trimmedMethod = String(rawMethod).toUpperCase().trim();
    if (trimmedMethod === 'NONE') {
      return {
        mode: 'CONFIGURED',
        criteria: [],
        winPoints,
        drawPoints,
        lossPoints,
      };
    }

    const normalizedMethod = this.normalizeCriterion(trimmedMethod);
    return {
      mode: 'CONFIGURED',
      criteria: normalizedMethod ? [normalizedMethod] : [],
      winPoints,
      drawPoints,
      lossPoints,
    };
  }

  private partitionStandingsByConfiguredCriteria(
    standings: any[],
    completedMatches: any[],
    config?: RoundRobinTiebreakConfig | TiebreakMethod | string,
  ): any[][] {
    const resolved = this.resolveCriteria(config);
    const pointBuckets = this.bucketDescending(standings, (s) => s.points ?? 0);

    const needsSB = resolved.criteria.includes('SONNEBORN_BERGER');
    const needsBH = resolved.criteria.includes('BUCHHOLZ');

    const { sonnebornBergerMap, buchholzMap } =
      needsSB || needsBH
        ? this.computeOpponentPointsMetrics(standings, completedMatches)
        : { sonnebornBergerMap: new Map<string, number>(), buchholzMap: new Map<string, number>() };

    const result: any[][] = [];
    for (const pointBucket of pointBuckets) {
      if (pointBucket.length <= 1) {
        result.push(pointBucket);
      } else {
        result.push(
          ...this.splitBucketByCriteria(pointBucket, resolved.criteria, 0, {
            mode: resolved.mode,
            completedMatches,
            winPoints: resolved.winPoints,
            drawPoints: resolved.drawPoints,
            lossPoints: resolved.lossPoints,
            sonnebornBergerMap,
            buchholzMap,
          }),
        );
      }
    }
    return result;
  }

  private splitBucketByCriteria(
    group: any[],
    criteria: RoundRobinTiebreakCriterion[],
    criterionIdx: number,
    ctx: {
      mode: 'LEGACY_DEFAULT' | 'CONFIGURED';
      completedMatches: any[];
      winPoints: number;
      drawPoints: number;
      lossPoints: number;
      sonnebornBergerMap: Map<string, number>;
      buchholzMap: Map<string, number>;
    },
  ): any[][] {
    if (group.length <= 1 || criterionIdx >= criteria.length) {
      return [group];
    }

    const criterion = criteria[criterionIdx];

    if (criterion === 'HEAD_TO_HEAD') {
      if (ctx.mode === 'LEGACY_DEFAULT') {
        if (group.length === 2) {
          const h2hResult = this.compareHeadToHead(
            group[0].registrationId,
            group[1].registrationId,
            ctx.completedMatches,
          );
          if (h2hResult < 0) return [[group[0]], [group[1]]];
          if (h2hResult > 0) return [[group[1]], [group[0]]];
        }
        return this.splitBucketByCriteria(group, criteria, criterionIdx + 1, ctx);
      }

      const h2hPointsMap = this.computeMiniLeaguePoints(
        group,
        ctx.completedMatches,
        ctx.winPoints,
        ctx.drawPoints,
        ctx.lossPoints,
      );
      const subBuckets = this.bucketDescending(
        group,
        (s) => h2hPointsMap.get(s.registrationId) ?? 0,
      );

      const out: any[][] = [];
      for (const sb of subBuckets) {
        if (sb.length <= 1) {
          out.push(sb);
        } else if (subBuckets.length > 1 && sb.length < group.length) {
          out.push(...this.splitBucketByCriteria(sb, criteria, criterionIdx, ctx));
        } else {
          out.push(...this.splitBucketByCriteria(sb, criteria, criterionIdx + 1, ctx));
        }
      }
      return out;
    }

    const getValue = (s: any): number => {
      switch (criterion) {
        case 'SCORE_DIFFERENCE':
          return s.scoreDifference ?? (s.pointsFor ?? 0) - (s.pointsAgainst ?? 0);
        case 'POINTS_FOR':
          return s.pointsFor ?? 0;
        case 'WINS':
          return s.wins ?? 0;
        case 'WIN_PERCENTAGE':
          return s.winPercentage ?? 0;
        case 'SONNEBORN_BERGER':
          return ctx.sonnebornBergerMap.get(s.registrationId) ?? 0;
        case 'BUCHHOLZ':
          return ctx.buchholzMap.get(s.registrationId) ?? 0;
        default:
          return 0;
      }
    };

    const subBuckets = this.bucketDescending(group, getValue);
    const out: any[][] = [];
    for (const sb of subBuckets) {
      if (sb.length <= 1) {
        out.push(sb);
      } else {
        out.push(...this.splitBucketByCriteria(sb, criteria, criterionIdx + 1, ctx));
      }
    }
    return out;
  }

  private bucketDescending(items: any[], getValue: (item: any) => number): any[][] {
    const decorated = items.map((item) => ({ item, value: getValue(item) }));
    decorated.sort((a, b) => {
      if (Math.abs(b.value - a.value) > FLOAT_EPSILON) {
        return b.value - a.value;
      }
      return 0;
    });

    const buckets: any[][] = [];
    let currentBucket: any[] = [];
    let currentValue = 0;

    for (const entry of decorated) {
      if (currentBucket.length === 0) {
        currentBucket.push(entry.item);
        currentValue = entry.value;
      } else if (Math.abs(currentValue - entry.value) <= FLOAT_EPSILON) {
        currentBucket.push(entry.item);
      } else {
        buckets.push(currentBucket);
        currentBucket = [entry.item];
        currentValue = entry.value;
      }
    }

    if (currentBucket.length > 0) {
      buckets.push(currentBucket);
    }

    return buckets;
  }

  private computeMiniLeaguePoints(
    group: any[],
    completedMatches: any[],
    winPoints: number,
    drawPoints: number,
    lossPoints: number,
  ): Map<string, number> {
    const groupIds = new Set(group.map((s) => s.registrationId));
    const pointsMap = new Map<string, number>();
    for (const s of group) {
      pointsMap.set(s.registrationId, 0);
    }

    for (const match of completedMatches || []) {
      if (match.isBye || (match as any).isWalkover) continue;
      if (match.status && match.status !== 'COMPLETED') continue;
      const p1 = match.playerOneRegistrationId;
      const p2 = match.playerTwoRegistrationId;
      if (!p1 || !p2 || !groupIds.has(p1) || !groupIds.has(p2)) continue;

      const outcome = this.getMatchOutcomeForPlayers(match, p1, p2);
      if (outcome === 'P1_WIN') {
        pointsMap.set(p1, (pointsMap.get(p1) ?? 0) + winPoints);
        pointsMap.set(p2, (pointsMap.get(p2) ?? 0) + lossPoints);
      } else if (outcome === 'P2_WIN') {
        pointsMap.set(p2, (pointsMap.get(p2) ?? 0) + winPoints);
        pointsMap.set(p1, (pointsMap.get(p1) ?? 0) + lossPoints);
      } else {
        pointsMap.set(p1, (pointsMap.get(p1) ?? 0) + drawPoints);
        pointsMap.set(p2, (pointsMap.get(p2) ?? 0) + drawPoints);
      }
    }

    return pointsMap;
  }

  private computeOpponentPointsMetrics(
    standings: any[],
    completedMatches: any[],
  ): {
    sonnebornBergerMap: Map<string, number>;
    buchholzMap: Map<string, number>;
  } {
    const pointsByRegId = new Map<string, number>();
    const sonnebornBergerMap = new Map<string, number>();
    const buchholzMap = new Map<string, number>();

    for (const s of standings) {
      pointsByRegId.set(s.registrationId, s.points ?? 0);
      sonnebornBergerMap.set(s.registrationId, 0);
      buchholzMap.set(s.registrationId, 0);
    }

    for (const match of completedMatches || []) {
      if (match.isBye || (match as any).isWalkover) continue;
      if (match.status && match.status !== 'COMPLETED') continue;
      const p1 = match.playerOneRegistrationId;
      const p2 = match.playerTwoRegistrationId;
      if (!p1 || !p2 || !pointsByRegId.has(p1) || !pointsByRegId.has(p2)) continue;

      const p1Pts = pointsByRegId.get(p1) ?? 0;
      const p2Pts = pointsByRegId.get(p2) ?? 0;

      buchholzMap.set(p1, (buchholzMap.get(p1) ?? 0) + p2Pts);
      buchholzMap.set(p2, (buchholzMap.get(p2) ?? 0) + p1Pts);

      const outcome = this.getMatchOutcomeForPlayers(match, p1, p2);
      if (outcome === 'P1_WIN') {
        sonnebornBergerMap.set(p1, (sonnebornBergerMap.get(p1) ?? 0) + p2Pts);
      } else if (outcome === 'P2_WIN') {
        sonnebornBergerMap.set(p2, (sonnebornBergerMap.get(p2) ?? 0) + p1Pts);
      } else {
        sonnebornBergerMap.set(p1, (sonnebornBergerMap.get(p1) ?? 0) + 0.5 * p2Pts);
        sonnebornBergerMap.set(p2, (sonnebornBergerMap.get(p2) ?? 0) + 0.5 * p1Pts);
      }
    }

    return { sonnebornBergerMap, buchholzMap };
  }

  private getMatchOutcomeForPlayers(
    match: any,
    p1Id: string,
    p2Id: string,
  ): 'P1_WIN' | 'P2_WIN' | 'DRAW' {
    const outcomeType = (match as any).outcomeType;
    if (outcomeType === 'DRAW' || outcomeType === 'TIE' || outcomeType === 'NO_RESULT') {
      if (match.winnerRegistrationId === p1Id) return 'P1_WIN';
      if (match.winnerRegistrationId === p2Id) return 'P2_WIN';
      return 'DRAW';
    }
    if (match.winnerRegistrationId === p1Id) return 'P1_WIN';
    if (match.winnerRegistrationId === p2Id) return 'P2_WIN';
    const s1 = match.playerOneScore ?? 0;
    const s2 = match.playerTwoScore ?? 0;
    if (s1 > s2) return 'P1_WIN';
    if (s2 > s1) return 'P2_WIN';
    return 'DRAW';
  }

  private applyDisplayFallbackOnly(a: any, b: any): number {
    const seed = this.compareRegistrationSeed(a, b);
    if (seed !== 0) return seed;
    return this.compareRegistrationUuid(a, b);
  }
}
