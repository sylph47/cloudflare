import { Injectable, ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { RoundRobinValidationService } from './round-robin-validation.service';
import {
  TournamentFormat,
  TournamentStatus,
  MatchStatus,
  RoundRobinRoundStatus,
  StageConfigStatus,
  StageParticipantSource,
} from '@prisma/client';
import * as crypto from 'crypto';

@Injectable()
export class RoundRobinFixtureService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly validationService: RoundRobinValidationService,
  ) {}

  /**
   * Generates Round Robin fixtures inside a provided transaction.
   * Maps out fixtures and assigns them to the given rounds.
   */
  async generateFixtures(
    tx: any,
    stageId: string,
    rounds: any[],
    tournament: any,
    registrations: any[],
    groupId?: string,
  ): Promise<void> {
    const stage = tx.tournamentStage?.findUnique
      ? await tx.tournamentStage
          .findUnique({
            where: { id: stageId },
            include: { ruleSet: true },
          })
          .catch(() => null)
      : null;

    if (stage?.configStatus === 'PENDING_CONFIG') {
      throw new BadRequestException(
        `Cannot generate Round Robin fixtures for stage "${stage.name}" while configuration is pending.`,
      );
    }

    const effectiveRuleSet = stage?.ruleSet ?? tournament.ruleSet;
    const effectiveMatchFormat = effectiveRuleSet?.matchFormat ?? tournament.ruleSet?.matchFormat ?? null;
    const isDouble = effectiveRuleSet?.roundRobinType === 'DOUBLE';
    const homeAwayEnabled = effectiveRuleSet?.rrHomeAway;

    // 1. Sort registrations according to stage/tournament seeding order (lowest seed first)
    const sorted = [...registrations].sort((a, b) => {
      const rawSeedA = a.stageParticipantSeed ?? a.seed;
      const rawSeedB = b.stageParticipantSeed ?? b.seed;
      const seedA = rawSeedA !== null && rawSeedA !== undefined ? rawSeedA : Infinity;
      const seedB = rawSeedB !== null && rawSeedB !== undefined ? rawSeedB : Infinity;
      if (seedA !== seedB) {
        return seedA - seedB;
      }
      return a.id.localeCompare(b.id);
    });

    // 2. Handle Odd Participants: insert virtual BYE participant (null)
    const participants = [...sorted];
    const isOdd = participants.length % 2 !== 0;
    if (isOdd) {
      participants.push(null);
    }

    const M = participants.length;
    const baseRoundsCount = M - 1;

    // 3. Generate pairings for the base rounds using Circle Method
    const pairingsByRound: any[][] = []; // 1-indexed (so index 0 is empty/unused)
    let currList = [...participants];

    for (let r = 1; r <= baseRoundsCount; r++) {
      pairingsByRound[r] = [];
      for (let i = 0; i < M / 2; i++) {
        const p1 = currList[i];
        const p2 = currList[M - 1 - i];
        pairingsByRound[r].push({ p1, p2 });
      }

      // Rotate clockwise keeping index 0 fixed
      const nextList = [currList[0]];
      nextList.push(currList[currList.length - 1]);
      for (let j = 1; j < currList.length - 1; j++) {
        nextList.push(currList[j]);
      }
      currList = nextList;
    }

    // 4. Create BracketMatch data objects
    const matchesData: any[] = [];
    const homeCounts = new Map<string, number>();
    for (const reg of sorted) {
      homeCounts.set(reg.id, 0);
    }

    // First Half (or Single Round Robin)
    for (let r = 1; r <= baseRoundsCount; r++) {
      const roundObj = rounds.find(cr => cr.roundNumber === r);
      if (!roundObj) {
        throw new BadRequestException(`Round number ${r} not found in the initialized rounds.`);
      }

      const pairings = pairingsByRound[r];
      for (let pIdx = 0; pIdx < pairings.length; pIdx++) {
        const { p1, p2 } = pairings[pIdx];

        if (p1 === null || p2 === null) {
          // BYE match
          const realPlayer = p1 !== null ? p1 : p2;
          matchesData.push({
            id: crypto.randomUUID(),
            stageId,
            matchFormat: effectiveMatchFormat,
            roundRobinRoundId: roundObj.id,
            groupId: groupId || null,
            round: r,
            matchNumber: pIdx + 1,
            playerOneRegistrationId: realPlayer.id,
            playerTwoRegistrationId: null,
            seedOne: realPlayer.stageParticipantSeed ?? realPlayer.seed ?? null,
            seedTwo: null,
            isBye: true,
            isNeutral: true,
            status: MatchStatus.BYE,
            winnerRegistrationId: realPlayer.id,
            completedAt: new Date(),
            playerOneScore: 0,
            playerTwoScore: 0,
          });
        } else {
          // Real Match
          let home: any;
          let away: any;

          if (homeAwayEnabled) {
            const idx1 = sorted.indexOf(p1);
            const idx2 = sorted.indexOf(p2);
            const minIdx = Math.min(idx1, idx2);
            const maxIdx = Math.max(idx1, idx2);

            if ((minIdx + maxIdx) % 2 === 1) {
              home = sorted[minIdx];
              away = sorted[maxIdx];
            } else {
              home = sorted[maxIdx];
              away = sorted[minIdx];
            }
          } else {
            // Home/Away is disabled, treat as neutral
            home = p1;
            away = p2;
          }

          matchesData.push({
            id: crypto.randomUUID(),
            stageId,
            matchFormat: effectiveMatchFormat,
            roundRobinRoundId: roundObj.id,
            groupId: groupId || null,
            round: r,
            matchNumber: pIdx + 1,
            playerOneRegistrationId: home.id,
            playerTwoRegistrationId: away.id,
            seedOne: home.stageParticipantSeed ?? home.seed ?? null,
            seedTwo: away.stageParticipantSeed ?? away.seed ?? null,
            isBye: false,
            isNeutral: !homeAwayEnabled,
            status: MatchStatus.PENDING,
            winnerRegistrationId: null,
            completedAt: null,
            playerOneScore: 0,
            playerTwoScore: 0,
          });
        }
      }
    }

    // Second Half (for Double Round Robin)
    if (isDouble) {
      for (let r = 1; r <= baseRoundsCount; r++) {
        const doubleRoundNum = baseRoundsCount + r;
        const roundObj = rounds.find(cr => cr.roundNumber === doubleRoundNum);
        if (!roundObj) {
          throw new BadRequestException(`Round number ${doubleRoundNum} not found in the initialized rounds.`);
        }

        // Find the matches from the first half round `r`
        const firstHalfMatches = matchesData.filter(m => m.round === r);
        for (const fhm of firstHalfMatches) {
          if (fhm.isBye) {
            // BYE matches: Keep the same setup (only playerOne assigned)
            matchesData.push({
              id: crypto.randomUUID(),
              stageId,
              matchFormat: effectiveMatchFormat,
              roundRobinRoundId: roundObj.id,
              groupId: groupId || null,
              round: doubleRoundNum,
              matchNumber: fhm.matchNumber,
              playerOneRegistrationId: fhm.playerOneRegistrationId,
              playerTwoRegistrationId: null,
              seedOne: fhm.seedOne,
              seedTwo: null,
              isBye: true,
              isNeutral: true,
              status: MatchStatus.BYE,
              winnerRegistrationId: fhm.playerOneRegistrationId,
              completedAt: new Date(),
              playerOneScore: 0,
              playerTwoScore: 0,
            });
          } else {
            // Real match: reverse home/away
            matchesData.push({
              id: crypto.randomUUID(),
              stageId,
              matchFormat: effectiveMatchFormat,
              roundRobinRoundId: roundObj.id,
              groupId: groupId || null,
              round: doubleRoundNum,
              matchNumber: fhm.matchNumber,
              playerOneRegistrationId: fhm.playerTwoRegistrationId,
              playerTwoRegistrationId: fhm.playerOneRegistrationId,
              seedOne: fhm.seedTwo,
              seedTwo: fhm.seedOne,
              isBye: false,
              isNeutral: fhm.isNeutral,
              status: MatchStatus.PENDING,
              winnerRegistrationId: null,
              completedAt: null,
              playerOneScore: 0,
              playerTwoScore: 0,
            });
          }
        }
      }
    }

    // 5. Batch write the matches inside the transaction
    await tx.bracketMatch.createMany({
      data: matchesData,
    });

    console.log(`[Round Robin Fixture Service] Successfully generated and created ${matchesData.length} matches across ${rounds.length} rounds.`);
  }

  /**
   * Retrieves or creates the target Round Robin stage for the tournament.
   */
  async getOrCreateRoundRobinStage(tournamentId: string, tx?: any, stageId?: string) {
    const client = tx || this.prisma;

    if (stageId) {
      const stage = await client.tournamentStage.findFirst({
        where: {
          id: stageId,
          tournamentId,
        },
        include: { ruleSet: true },
      });
      if (!stage) {
        throw new NotFoundException(
          `Stage with ID ${stageId} not found for tournament ${tournamentId}.`,
        );
      }
      if (stage.format !== TournamentFormat.ROUND_ROBIN) {
        throw new BadRequestException(
          `Stage "${stage.name}" has format ${stage.format}, expected ROUND_ROBIN.`,
        );
      }
      return stage;
    }

    const rrStages = client.tournamentStage?.findMany
      ? await client.tournamentStage.findMany({
          where: {
            tournamentId,
            format: TournamentFormat.ROUND_ROBIN,
          },
          orderBy: { order: 'asc' },
          include: { ruleSet: true },
        })
      : [];

    if (rrStages.length > 1) {
      throw new BadRequestException(
        'Tournament has multiple ROUND_ROBIN stages; stageId is required.',
      );
    }

    let stage =
      rrStages[0] ||
      (!client.tournamentStage?.findMany
        ? await client.tournamentStage.findFirst({
            where: {
              tournamentId,
              format: TournamentFormat.ROUND_ROBIN,
            },
          })
        : null);

    if (!stage) {
      // Find current max order
      const stages = client.tournamentStage?.findMany
        ? await client.tournamentStage.findMany({
            where: { tournamentId },
            orderBy: { order: 'desc' },
            take: 1,
          })
        : [];

      const nextOrder = stages.length > 0 ? stages[0].order + 1 : 1;

      const tournament = client.tournament?.findUnique
        ? await client.tournament
            .findUnique({
              where: { id: tournamentId },
              include: { ruleSet: true },
            })
            .catch(() => null)
        : null;

      const isSingleStageReady = Boolean(
        tournament &&
          tournament.format === TournamentFormat.ROUND_ROBIN &&
          tournament.ruleSet &&
          tournament.ruleSet.roundRobinType,
      );

      stage = await client.tournamentStage.create({
        data: {
          tournamentId,
          name: 'Round Robin Stage',
          format: TournamentFormat.ROUND_ROBIN,
          status: TournamentStatus.DRAFT,
          configStatus: isSingleStageReady
            ? StageConfigStatus.CONFIGURED
            : StageConfigStatus.PENDING_CONFIG,
          participantSource:
            nextOrder === 1
              ? StageParticipantSource.REGISTRATION_POOL
              : StageParticipantSource.PREVIOUS_STAGE,
          order: nextOrder,
        },
      });
    }

    return stage;
  }
}
