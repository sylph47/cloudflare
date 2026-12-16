import { BadRequestException, Injectable } from '@nestjs/common';
import { ByePlacement, SwissPairingMethod } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';

export interface SwissPairingOptions {
  pairingMethod?: SwissPairingMethod | string | null;
  allowRematches?: boolean;
  byePlacement?: ByePlacement | string | null;
  stageSeedMap?: Map<string, number>;
  randomFn?: () => number;
}

export interface InitialPairingResult<T = any> {
  pairings: [T, T][];
  byeParticipant: T | null;
}

export interface NextRoundPairingResult<T = any> {
  pairings: [T, T][];
  byeStanding: T | null;
  usedRematchFallback: boolean;
}

@Injectable()
export class SwissPairingService {
  constructor(private readonly prisma: PrismaService) {}

  normalizePoints(value: number | null | undefined): number {
    return Math.round((Number(value ?? 0) + Number.EPSILON) * 1000) / 1000;
  }

  private getEffectiveSeed(standing: any, stageSeedMap?: Map<string, number>): number {
    const regId = standing?.registrationId ?? standing?.id;
    const mapped = regId ? stageSeedMap?.get(regId) : undefined;
    const rawSeed = mapped ?? standing?.stageParticipantSeed ?? standing?.registration?.seed ?? standing?.seed;
    return rawSeed !== null && rawSeed !== undefined ? Number(rawSeed) : Infinity;
  }

  compareStandings(a: any, b: any, stageSeedMap?: Map<string, number>): number {
    const ptsDiff = this.normalizePoints(b?.points) - this.normalizePoints(a?.points);
    if (ptsDiff !== 0) return ptsDiff;

    const buchDiff = this.normalizePoints(b?.buchholz) - this.normalizePoints(a?.buchholz);
    if (buchDiff !== 0) return buchDiff;

    const medianDiff =
      this.normalizePoints(b?.medianBuchholz) - this.normalizePoints(a?.medianBuchholz);
    if (medianDiff !== 0) return medianDiff;

    const sbDiff =
      this.normalizePoints(b?.sonnebornBerger) - this.normalizePoints(a?.sonnebornBerger);
    if (sbDiff !== 0) return sbDiff;

    const winsDiff = Number(b?.wins ?? 0) - Number(a?.wins ?? 0);
    if (winsDiff !== 0) return winsDiff;

    const seedA = this.getEffectiveSeed(a, stageSeedMap);
    const seedB = this.getEffectiveSeed(b, stageSeedMap);
    if (seedA !== seedB) return seedA - seedB;

    const idA = String(a?.registration?.id ?? a?.registrationId ?? a?.id ?? '');
    const idB = String(b?.registration?.id ?? b?.registrationId ?? b?.id ?? '');
    return idA.localeCompare(idB);
  }

  private pairKey(idA: string, idB: string): string {
    return idA < idB ? `${idA}::${idB}` : `${idB}::${idA}`;
  }

  /**
   * Computes Round 1 pairings (Top Half vs Bottom Half + optional odd-count BYE).
   * Preserves sorted seed order provided by the caller.
   */
  computeInitialPairings<T>(
    sortedParticipants: T[],
    options?: Pick<SwissPairingOptions, 'byePlacement' | 'randomFn'>,
  ): InitialPairingResult<T> {
    const pairingPool = [...sortedParticipants];
    let byeParticipant: T | null = null;
    const rand = options?.randomFn ?? Math.random;

    if (pairingPool.length % 2 !== 0) {
      const byePlacement = String(options?.byePlacement ?? ByePlacement.BOTTOM_SEED).toUpperCase();
      let byeIndex = pairingPool.length - 1;

      if (byePlacement === ByePlacement.TOP_SEED) {
        byeIndex = 0;
      } else if (byePlacement === ByePlacement.RANDOM) {
        byeIndex = Math.floor(rand() * pairingPool.length);
      }

      byeParticipant = pairingPool[byeIndex];
      pairingPool.splice(byeIndex, 1);
    }

    const halfSize = pairingPool.length / 2;
    const pairings: [T, T][] = [];
    for (let i = 0; i < halfSize; i++) {
      pairings.push([pairingPool[i], pairingPool[halfSize + i]]);
    }

    return {
      pairings,
      byeParticipant,
    };
  }

  /**
   * Generates all `numFloaters` subsets lazily, prioritizing lowest-ranked items first.
   */
  private *iterateFloaterCombos<T>(items: T[], numFloaters: number): IterableIterator<T[]> {
    if (numFloaters === 0) {
      yield [];
      return;
    }
    if (numFloaters === 1) {
      for (let i = items.length - 1; i >= 0; i--) {
        yield [items[i]];
      }
      return;
    }

    const current: T[] = [];
    function* backtrack(startIdx: number): IterableIterator<T[]> {
      if (current.length === numFloaters) {
        yield [...current];
        return;
      }
      const needed = numFloaters - current.length;
      for (let i = startIdx; i >= needed - 1; i--) {
        current.push(items[i]);
        yield* backtrack(i - 1);
        current.pop();
      }
    }

    yield* backtrack(items.length - 1);
  }

  /**
   * Determines preferred partner index ordering for `p1 = remaining[0]`.
   * - For DUTCH / FIDE:
   *   - Homogeneous group: Top Half (0..m-1) vs Bottom Half (m..2m-1), trying m, m+1, ..., 2m-1, then m-1..1.
   *   - Heterogeneous group (downfloaters + residents): higher-score MDPs pair top residents first
   *     (`splitIdx = higherCount` when `higherCount < half`, else `half`), then fallback.
   * - For RANDOM: randomized order within the score bracket while still preferring lower-rematch partners.
   */
  private getCandidateOrder(
    remaining: any[],
    pairingMethod: string,
    rand: () => number,
  ): number[] {
    const len = remaining.length;
    if (len <= 2) return [1];

    if (pairingMethod === SwissPairingMethod.RANDOM) {
      const indices: number[] = [];
      for (let i = 1; i < len; i++) indices.push(i);
      for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [indices[i], indices[j]] = [indices[j], indices[i]];
      }
      return indices;
    }

    const half = Math.floor(len / 2);
    const topScore = this.normalizePoints(remaining[0]?.points);
    let higherCount = 0;
    for (let i = 0; i < len; i++) {
      if (this.normalizePoints(remaining[i]?.points) === topScore) {
        higherCount++;
      } else {
        break;
      }
    }

    const isHeterogeneous = higherCount < len;
    const splitIdx = isHeterogeneous && higherCount < half ? higherCount : half;

    const order: number[] = [];
    for (let i = splitIdx; i < len; i++) {
      order.push(i);
    }
    for (let i = splitIdx - 1; i >= 1; i--) {
      order.push(i);
    }
    return order;
  }

  /**
   * Computes Round 2+ Swiss pairings across score groups with:
   * - Tiebreaker-aware standings ordering
   * - Candidate BYE selection (fewest prior BYEs + lowest rank, validated for pairing feasibility)
   * - Dutch / FIDE Top-Half vs Bottom-Half score-group pairing & RANDOM option
   * - Rematch avoidance + backtracking with minimal cross-score floaters
   * - Optional minimum-rematch fallback strictly gated behind `allowRematches === true`
   */
  computeNextRoundPairings<T extends { registrationId: string; points: number }>(
    standings: T[],
    pairingHistories: Array<{
      playerOneId?: string | null;
      playerTwoId?: string | null;
      isBye?: boolean | null;
    }>,
    options?: SwissPairingOptions,
  ): NextRoundPairingResult<T> {
    if (standings.length < 2) {
      throw new BadRequestException('Less than two active participants remain.');
    }

    const stageSeedMap = options?.stageSeedMap;
    const pairingMethod = String(options?.pairingMethod ?? SwissPairingMethod.DUTCH).toUpperCase();
    const allowRematches = Boolean(options?.allowRematches);
    const rand = options?.randomFn ?? Math.random;

    const rematchCounts = new Map<string, number>();
    const byeCounts = new Map<string, number>();

    for (const h of pairingHistories) {
      if (h?.isBye && h.playerOneId) {
        byeCounts.set(h.playerOneId, (byeCounts.get(h.playerOneId) ?? 0) + 1);
      }
      if (h?.playerOneId && h?.playerTwoId) {
        const key = this.pairKey(h.playerOneId, h.playerTwoId);
        rematchCounts.set(key, (rematchCounts.get(key) ?? 0) + 1);
      }
    }

    const getRematchCount = (id1: string, id2: string): number =>
      rematchCounts.get(this.pairKey(id1, id2)) ?? 0;

    const sortedStandings = [...standings].sort((a, b) =>
      this.compareStandings(a, b, stageSeedMap),
    );

    const solveForPool = (
      activePool: T[],
      maxAllowedRematchesPerPair: number,
    ): [T, T][] | null => {
      const distinctScores = Array.from(
        new Set(activePool.map((s) => this.normalizePoints(s.points))),
      ).sort((a, b) => b - a);

      const pairEvenGroup = (groupPool: T[]): [T, T][] | null => {
        const matchPlayers = (remaining: T[]): [T, T][] | null => {
          if (remaining.length === 0) return [];
          if (remaining.length % 2 !== 0) return null;

          // Feasibility pruning: every remaining player must have at least one eligible partner
          for (let a = 0; a < remaining.length; a++) {
            const pA = remaining[a];
            let hasPartner = false;
            for (let b = 0; b < remaining.length; b++) {
              if (a === b) continue;
              if (
                getRematchCount(pA.registrationId, remaining[b].registrationId) <=
                maxAllowedRematchesPerPair
              ) {
                hasPartner = true;
                break;
              }
            }
            if (!hasPartner) return null;
          }

          const p1 = remaining[0];
          const candidateIndices = this.getCandidateOrder(remaining, pairingMethod, rand);

          // If fallback allows rematches > 0, prefer fewer rematches among candidate positions
          if (maxAllowedRematchesPerPair > 0) {
            candidateIndices.sort((idxA, idxB) => {
              const rA = getRematchCount(p1.registrationId, remaining[idxA].registrationId);
              const rB = getRematchCount(p1.registrationId, remaining[idxB].registrationId);
              return rA - rB;
            });
          }

          for (const idx of candidateIndices) {
            const p2 = remaining[idx];
            if (getRematchCount(p1.registrationId, p2.registrationId) > maxAllowedRematchesPerPair) {
              continue;
            }
            const nextRemaining = remaining.filter((_, pos) => pos !== 0 && pos !== idx);
            const rest = matchPlayers(nextRemaining);
            if (rest !== null) {
              return [[p1, p2], ...rest];
            }
          }
          return null;
        };

        return matchPlayers(groupPool);
      };

      const findPairings = (
        scoreGroupIndex: number,
        incomingFloaters: T[],
      ): [T, T][] | null => {
        if (scoreGroupIndex === distinctScores.length) {
          return incomingFloaters.length === 0 ? [] : null;
        }

        const score = distinctScores[scoreGroupIndex];
        const groupPlayers = activePool.filter(
          (s) => this.normalizePoints(s.points) === score,
        );
        const combined = [...groupPlayers, ...incomingFloaters].sort((a, b) =>
          this.compareStandings(a, b, stageSeedMap),
        );

        const isLastGroup = scoreGroupIndex === distinctScores.length - 1;
        if (isLastGroup) {
          if (combined.length % 2 !== 0) return null;
          return pairEvenGroup(combined);
        }

        const baseFloatersCount = combined.length % 2 === 0 ? 0 : 1;
        for (
          let numFloaters = baseFloatersCount;
          numFloaters <= combined.length;
          numFloaters += 2
        ) {
          for (const floaters of this.iterateFloaterCombos(combined, numFloaters)) {
            const floaterIds = new Set(floaters.map((f) => f.registrationId));
            const remaining = combined.filter((p) => !floaterIds.has(p.registrationId));
            const localPairings = pairEvenGroup(remaining);
            if (localPairings !== null) {
              const recursiveResult = findPairings(scoreGroupIndex + 1, floaters);
              if (recursiveResult !== null) {
                return [...localPairings, ...recursiveResult];
              }
            }
          }
        }

        return null;
      };

      return findPairings(0, []);
    };

    // Build candidate list: if even, no BYE; if odd, sort by fewest prior BYEs ascending then lowest rank first
    const byeCandidates: Array<{ standing: T | null; byeCount: number; index: number }> = [];
    if (sortedStandings.length % 2 === 0) {
      byeCandidates.push({ standing: null, byeCount: 0, index: -1 });
    } else {
      for (let i = sortedStandings.length - 1; i >= 0; i--) {
        const s = sortedStandings[i];
        byeCandidates.push({
          standing: s,
          byeCount: byeCounts.get(s.registrationId) ?? 0,
          index: i,
        });
      }
      byeCandidates.sort((a, b) => {
        if (a.byeCount !== b.byeCount) return a.byeCount - b.byeCount;
        // Lowest rank (higher index in sortedStandings) gets BYE priority
        return b.index - a.index;
      });
    }

    // Pass 1: Strict rematch-free Swiss pairing (0 rematches allowed)
    for (const candidate of byeCandidates) {
      const pool = candidate.standing
        ? sortedStandings.filter((s) => s.registrationId !== candidate.standing!.registrationId)
        : sortedStandings;
      const pairings = solveForPool(pool, 0);
      if (pairings !== null) {
        return {
          pairings,
          byeStanding: candidate.standing,
          usedRematchFallback: false,
        };
      }
    }

    // Pass 2: If rematches are explicitly disabled, reject cleanly
    if (!allowRematches) {
      throw new BadRequestException(
        'Could not generate Swiss pairings without rematches for this round.',
      );
    }

    // Pass 3 (allowRematches === true): Find minimum-rematch solution while preserving minimal repeat BYEs
    const maxObservedRematches = Math.max(
      1,
      ...Array.from(rematchCounts.values()),
    );
    for (let cap = 1; cap <= maxObservedRematches + 1; cap++) {
      let bestResult: {
        pairings: [T, T][];
        byeStanding: T | null;
        cost: [number, number, number, number];
      } | null = null;

      for (const candidate of byeCandidates) {
        const pool = candidate.standing
          ? sortedStandings.filter((s) => s.registrationId !== candidate.standing!.registrationId)
          : sortedStandings;
        const pairings = solveForPool(pool, cap);
        if (pairings !== null) {
          let totalRematches = 0;
          let totalScoreGap = 0;
          for (const [p1, p2] of pairings) {
            totalRematches += getRematchCount(p1.registrationId, p2.registrationId);
            totalScoreGap += Math.abs(
              this.normalizePoints(p1.points) - this.normalizePoints(p2.points),
            );
          }
          const cost: [number, number, number, number] = [
            candidate.byeCount,
            totalRematches,
            this.normalizePoints(totalScoreGap),
            candidate.index === -1 ? 0 : -candidate.index,
          ];
          if (
            !bestResult ||
            cost[0] < bestResult.cost[0] ||
            (cost[0] === bestResult.cost[0] && cost[1] < bestResult.cost[1]) ||
            (cost[0] === bestResult.cost[0] &&
              cost[1] === bestResult.cost[1] &&
              cost[2] < bestResult.cost[2]) ||
            (cost[0] === bestResult.cost[0] &&
              cost[1] === bestResult.cost[1] &&
              cost[2] === bestResult.cost[2] &&
              cost[3] < bestResult.cost[3])
          ) {
            bestResult = {
              pairings,
              byeStanding: candidate.standing,
              cost,
            };
          }
        }
      }

      if (bestResult) {
        return {
          pairings: bestResult.pairings,
          byeStanding: bestResult.byeStanding,
          usedRematchFallback: true,
        };
      }
    }

    throw new BadRequestException(
      'Could not generate Swiss pairings for this round.',
    );
  }

  /**
   * Public helper kept for direct callers using (tournamentId, roundNumber).
   */
  async generatePairings(tournamentId: string, roundNumber: number): Promise<any> {
    if (!this.prisma?.tournamentStage?.findFirst) {
      return [];
    }
    const stage = await this.prisma.tournamentStage.findFirst({
      where: { tournamentId, format: 'SWISS' as any },
      include: { ruleSet: true, tournament: { include: { ruleSet: true } } },
    });
    if (!stage) return [];

    const ruleSet = stage.ruleSet ?? stage.tournament?.ruleSet;
    if (roundNumber === 1) {
      const registrations = await this.prisma.registration.findMany({
        where: { tournamentId, status: 'APPROVED' as any },
        orderBy: [{ seed: 'asc' }, { createdAt: 'asc' }],
      });
      return this.computeInitialPairings(registrations, {
        byePlacement: ruleSet?.byePlacement,
      });
    }

    const [standings, pairingHistories] = await Promise.all([
      this.prisma.swissStanding.findMany({
        where: { stageId: stage.id },
        include: { registration: true },
      }),
      this.prisma.pairingHistory.findMany({
        where: { stageId: stage.id },
      }),
    ]);

    return this.computeNextRoundPairings(standings, pairingHistories, {
      pairingMethod: ruleSet?.swissPairingMethod,
      allowRematches: ruleSet?.allowRematches,
      byePlacement: ruleSet?.byePlacement,
    });
  }
}
