import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { RoundRobinValidationService } from './round-robin-validation.service';
import {
  TournamentFormat,
  MatchStatus,
  RegistrationStatus,
  StageParticipantSource,
  StageParticipantStatus,
} from '@prisma/client';
import { RoundRobinTieBreakerService } from './round-robin-tiebreaker.service';
import { CacheService } from '../cache/cache.service';
import { CacheKeys } from '../cache/cache.keys';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class RoundRobinStandingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly validationService: RoundRobinValidationService,
    private readonly tieBreakerService: RoundRobinTieBreakerService,
    private readonly cacheService: CacheService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Initializes zero-value standings records for all approved registrations in the stage.
   */
  async initializeStandings(stageId: string, tx?: any, groupId?: string): Promise<void> {
    const client = tx || this.prisma;

    const stage = await client.tournamentStage.findUnique({
      where: { id: stageId },
      include: { tournament: { include: { registrations: true } } },
    });

    if (!stage) {
      throw new NotFoundException(`Tournament stage with ID ${stageId} not found.`);
    }

    let approvedRegistrations: any[];
    if (groupId) {
      const groupParticipants = await client.groupParticipant.findMany({
        where: { groupId },
        include: { registration: true },
      });
      approvedRegistrations = groupParticipants
        .map((gp) => gp.registration)
        .filter((r) => r.status === 'APPROVED');
    } else {
      approvedRegistrations = await this.resolveNonGroupStageParticipants(client, stage);
    }

    for (const reg of approvedRegistrations) {
      // Upsert standing record with zeroed values
      await client.roundRobinStanding.upsert({
        where: {
          stageId_registrationId: {
            stageId,
            registrationId: reg.id,
          },
        },
        update: {
          groupId: groupId || null,
          gamesPlayed: 0,
          wins: 0,
          losses: 0,
          draws: 0,
          points: 0.0,
          pointsFor: 0,
          pointsAgainst: 0,
          scoreDifference: 0,
          winPercentage: 0.0,
          currentRank: 1,
        },
        create: {
          stageId,
          registrationId: reg.id,
          groupId: groupId || null,
          gamesPlayed: 0,
          wins: 0,
          losses: 0,
          draws: 0,
          points: 0.0,
          pointsFor: 0,
          pointsAgainst: 0,
          scoreDifference: 0,
          winPercentage: 0.0,
          currentRank: 1,
        },
      });
    }

    // Process initially completed matches (such as BYE matches generated)
    await this.recalculateStageStandings(stageId, client, groupId);
  }

  /**
   * Recalculates and updates the standings table based on a match completion event.
   * Runs inside the database transaction of the match completion flow.
   */
  async updateStandings(tx: any, matchId: string): Promise<void> {
    // 1. Fetch completed match and corresponding round robin round
    const match = await tx.bracketMatch.findUnique({
      where: { id: matchId },
      include: {
        roundRobinRound: {
          include: { stage: { include: { tournament: { include: { ruleSet: true } } } } },
        },
      },
    });

    if (!match || !match.roundRobinRound) {
      // Not a Round Robin match, skip
      return;
    }

    const stageId = match.roundRobinRound.stageId;
    await this.validationService.validateStageActive(stageId, tx);

    // Call the recalculate helper
    await this.recalculateStageStandings(stageId, tx, match.groupId || undefined);

    console.log(`[Round Robin Standings Architecture] Standing update completed for stage: ${stageId}, match: ${matchId}`);
  }

  /**
   * Helper to recalculate all standings for a stage from scratch in a transaction.
   * This is perfectly idempotent, providing native double-update/duplicate protection.
   */
  async recalculateStageStandings(stageId: string, tx: any, groupId?: string): Promise<void> {
    // 1. Fetch the stage with its approved registrations and ruleSet
    const stage = await tx.tournamentStage.findUnique({
      where: { id: stageId },
      include: {
        ruleSet: true,
        tournament: {
          include: {
            stages: {
              select: { id: true, order: true },
            },
            registrations: {
              where: { status: 'APPROVED' },
            },
            ruleSet: true,
            metadata: true,
          },
        },
      },
    });

    if (!stage) {
      throw new NotFoundException(`Stage with ID ${stageId} not found.`);
    }

    const stageRuleSet =
      stage.ruleSet ??
      (tx.tournamentStageRuleSet?.findUnique
        ? await tx.tournamentStageRuleSet.findUnique({ where: { stageId: stage.id } }).catch(() => null)
        : null);
    const ruleSet = stageRuleSet ?? stage.tournament.ruleSet;
    if (!ruleSet) {
      throw new BadRequestException('Tournament rule set is missing.');
    }

    let registrations: any[];
    if (groupId) {
      const groupParticipants = await tx.groupParticipant.findMany({
        where: { groupId },
        include: { registration: true },
      });
      registrations = groupParticipants.map((gp: any) => gp.registration);
    } else {
      registrations = await this.resolveNonGroupStageParticipants(tx, stage);
    }

    const allowLegacyNullStageBracket =
      !groupId &&
      stage.order === 1 &&
      (!Array.isArray(stage.tournament?.stages) || stage.tournament.stages.length <= 1);

    const matchStageClauses: any[] = [
      { roundRobinRound: { stageId } },
      { stageId },
      { bracket: { stageId } },
    ];
    if (allowLegacyNullStageBracket) {
      matchStageClauses.push({
        bracket: { tournamentId: stage.tournamentId, stageId: null },
        stageId: null,
      });
    }

    // 2. Fetch all completed/bye matches strictly for this stage/group
    const completedMatches = await tx.bracketMatch.findMany({
      where: {
        OR: matchStageClauses,
        groupId: groupId || null,
        status: { in: [MatchStatus.COMPLETED, MatchStatus.BYE] },
      },
    });

    // 3. Initialize standings map
    const standingsMap = new Map<string, {
      gamesPlayed: number;
      wins: number;
      losses: number;
      draws: number;
      points: number;
      pointsFor: number;
      pointsAgainst: number;
    }>();

    for (const reg of registrations) {
      standingsMap.set(reg.id, {
        gamesPlayed: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        points: 0.0,
        pointsFor: 0,
        pointsAgainst: 0,
      });
    }

    // 4. Score points configuration
    const winPoints = ruleSet.rrWinPoints ?? 3.0;
    const drawPoints = ruleSet.rrDrawPoints ?? 1.0;
    const lossPoints = ruleSet.rrLossPoints ?? 0.0;

    // 5. Process matches
    for (const match of completedMatches) {
      if (match.isBye) {
        // BYE matches:
        // - Increase Games Played
        // - Award configured Win Points
        // - Increase Wins
        // - Never affect Points For, Points Against, or Score Difference
        const p1Id = match.playerOneRegistrationId;
        if (p1Id && standingsMap.has(p1Id)) {
          const s = standingsMap.get(p1Id)!;
          s.gamesPlayed += 1;
          s.wins += 1;
          s.points += winPoints;
        }
        continue;
      }

      // Design code so Walkovers can be added later without refactoring
      const isWalkover = (match as any).isWalkover || false;
      if (isWalkover) {
        // Placeholder for future Walkover implementation
        continue;
      }

      const p1Id = match.playerOneRegistrationId;
      const p2Id = match.playerTwoRegistrationId;

      if (!p1Id || !p2Id) {
        continue;
      }

      const s1 = standingsMap.get(p1Id);
      const s2 = standingsMap.get(p2Id);

      if (!s1 || !s2) {
        continue;
      }

      const score1 = match.playerOneScore ?? 0;
      const score2 = match.playerTwoScore ?? 0;

      s1.pointsFor += score1;
      s1.pointsAgainst += score2;

      s2.pointsFor += score2;
      s2.pointsAgainst += score1;

      if (match.winnerRegistrationId === p1Id) {
        s1.gamesPlayed += 1;
        s1.wins += 1;
        s1.points += winPoints;

        s2.gamesPlayed += 1;
        s2.losses += 1;
        s2.points += lossPoints;
      } else if (match.winnerRegistrationId === p2Id) {
        s2.gamesPlayed += 1;
        s2.wins += 1;
        s2.points += winPoints;

        s1.gamesPlayed += 1;
        s1.losses += 1;
        s1.points += lossPoints;
      } else if (
        (match as any).outcomeType === 'DRAW' ||
        (match as any).outcomeType === 'TIE' ||
        (match as any).outcomeType === 'NO_RESULT' ||
        score1 === score2
      ) {
        // Draw / Shared Tie / No Result
        s1.gamesPlayed += 1;
        s1.draws += 1;
        s1.points += drawPoints;

        s2.gamesPlayed += 1;
        s2.draws += 1;
        s2.points += drawPoints;
      } else if (score1 > score2) {
        // Player 1 Wins, Player 2 Loses
        s1.gamesPlayed += 1;
        s1.wins += 1;
        s1.points += winPoints;

        s2.gamesPlayed += 1;
        s2.losses += 1;
        s2.points += lossPoints;
      } else {
        // Player 2 Wins, Player 1 Loses
        s2.gamesPlayed += 1;
        s2.wins += 1;
        s2.points += winPoints;

        s1.gamesPlayed += 1;
        s1.losses += 1;
        s1.points += lossPoints;
      }
    }

    // 6. Calculate fields and sort
    const calculatedStandings = Array.from(standingsMap.entries()).map(([regId, s]) => {
      const scoreDifference = s.pointsFor - s.pointsAgainst;
      const winPercentage = s.gamesPlayed > 0 ? (s.wins / s.gamesPlayed) * 100.0 : 0.0;
      const regObj = registrations.find(r => r.id === regId);
      const seed = regObj?.stageParticipantSeed ?? regObj?.seed ?? null;

      return {
        registrationId: regId,
        gamesPlayed: s.gamesPlayed,
        wins: s.wins,
        losses: s.losses,
        draws: s.draws,
        points: s.points,
        pointsFor: s.pointsFor,
        pointsAgainst: s.pointsAgainst,
        scoreDifference,
        winPercentage,
        seed,
      };
    });

    // 6. Delegate ranking resolution to RoundRobinTieBreakerService
    const isStandaloneRoundRobin =
      !groupId &&
      stage.format !== TournamentFormat.GROUP_STAGE_PLAYOFFS;
    const stageForConfig =
      stageRuleSet && !stage.ruleSet ? { ...stage, ruleSet: stageRuleSet } : stage;
    const tiebreakConfig = isStandaloneRoundRobin
      ? this.tieBreakerService.extractStageConfig?.(stageForConfig, stage.tournament)
      : undefined;
    const resolvedStandings = this.tieBreakerService.resolveRankings(
      calculatedStandings,
      completedMatches,
      tiebreakConfig,
    );

    // 7. Write back to database in sorted order, setting rank
    for (const s of resolvedStandings) {
      await tx.roundRobinStanding.upsert({
        where: {
          stageId_registrationId: {
            stageId,
            registrationId: s.registrationId,
          },
        },
        update: {
          groupId: groupId || null,
          gamesPlayed: s.gamesPlayed,
          wins: s.wins,
          losses: s.losses,
          draws: s.draws,
          points: s.points,
          pointsFor: s.pointsFor,
          pointsAgainst: s.pointsAgainst,
          scoreDifference: s.scoreDifference,
          winPercentage: s.winPercentage,
          currentRank: s.currentRank,
        },
        create: {
          stageId,
          registrationId: s.registrationId,
          groupId: groupId || null,
          gamesPlayed: s.gamesPlayed,
          wins: s.wins,
          losses: s.losses,
          draws: s.draws,
          points: s.points,
          pointsFor: s.pointsFor,
          pointsAgainst: s.pointsAgainst,
          scoreDifference: s.scoreDifference,
          winPercentage: s.winPercentage,
          currentRank: s.currentRank,
        },
      });
    }
  }

  /**
   * Retrieves current sorted standings for a Round Robin tournament stage.
   */
  async getStandings(tournamentId: string, stageId?: string) {
    const { stage } = await this.validationService.resolveRoundRobinStage(
      tournamentId,
      stageId,
    );

    if (!stage) {
      throw new NotFoundException('Round Robin stage not found for this tournament.');
    }

    const key = CacheKeys.getStandingsKey(tournamentId, stage.id);
    const ttl = this.configService?.get?.<number>('app.cache.ttl.standings', 300) ?? 300;

    const fetchStandings = async () =>
      this.prisma.roundRobinStanding.findMany({
        where: { stageId: stage.id },
        include: {
          registration: {
            include: {
              playerProfile: true,
            },
          },
        },
        orderBy: [{ currentRank: 'asc' }],
      });

    if (this.cacheService?.wrap) {
      return this.cacheService.wrap(key, ttl, fetchStandings);
    }
    return fetchStandings();
  }

  /**
   * Resolves the authoritative participant pool for a non-group Round Robin stage.
   * Uses assigned TournamentStageParticipant rows when present; rejects unadvanced
   * PREVIOUS_STAGE stages; preserves tournament APPROVED registrations fallback for Stage 1 / single-stage.
   */
  private async resolveNonGroupStageParticipants(client: any, stage: any): Promise<any[]> {
    if (stage?.id && client?.tournamentStageParticipant?.findMany) {
      const stageParticipantRows =
        (await client.tournamentStageParticipant
          .findMany({
            where: {
              stageId: stage.id,
              status: { in: [StageParticipantStatus.ACTIVE, StageParticipantStatus.QUALIFIED] },
            },
            include: {
              registration: {
                include: { playerProfile: true },
              },
            },
            orderBy: [{ seed: 'asc' }, { sourceRank: 'asc' }, { createdAt: 'asc' }],
          })
          .catch(() => [])) || [];

      if (stageParticipantRows.length > 0) {
        const regById = new Map<string, any>();
        for (const r of stage.tournament?.registrations || []) {
          regById.set(r.id, r);
        }
        const missingRegs = stageParticipantRows.some(
          (sp: any) => !sp.registration && !regById.has(sp.registrationId),
        );
        if (missingRegs && client.registration?.findMany) {
          const fetchedRegs = await client.registration.findMany({
            where: {
              tournamentId: stage.tournamentId,
              id: { in: stageParticipantRows.map((sp: any) => sp.registrationId) },
            },
          });
          for (const r of fetchedRegs || []) {
            regById.set(r.id, r);
          }
        }

        return stageParticipantRows
          .map((sp: any) => {
            const reg = sp.registration || regById.get(sp.registrationId);
            if (!reg || reg.status !== RegistrationStatus.APPROVED) return null;
            return {
              ...reg,
              seed: sp.seed ?? reg.seed ?? null,
              stageParticipantSeed: sp.seed ?? null,
              sourceRank: sp.sourceRank ?? null,
            };
          })
          .filter(Boolean);
      }

      if (stage.participantSource === StageParticipantSource.PREVIOUS_STAGE) {
        throw new BadRequestException(
          `Stage "${stage.name || stage.id}" has no assigned stage participants. Advance the previous stage first.`,
        );
      }
    } else if (stage?.participantSource === StageParticipantSource.PREVIOUS_STAGE) {
      throw new BadRequestException(
        `Stage "${stage.name || stage.id}" has no assigned stage participants. Advance the previous stage first.`,
      );
    }

    return (stage.tournament?.registrations || []).filter(
      (r: any) => r.status === RegistrationStatus.APPROVED,
    );
  }
}
