import { Injectable, NotFoundException, BadRequestException, ForbiddenException, Optional } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { RoundRobinValidationService } from './round-robin-validation.service';
import { RoundRobinStandingsService } from './round-robin-standings.service';
import { RoundRobinFixtureService } from './round-robin-fixture.service';
import { TournamentFormat, TournamentStatus, MatchStatus } from '@prisma/client';
import { CacheService } from '../cache/cache.service';
import { GamesPlayedService } from '../profiles/games-played.service';

@Injectable()
export class RoundRobinRoundService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly validationService: RoundRobinValidationService,
    private readonly standingsService: RoundRobinStandingsService,
    private readonly fixtureService: RoundRobinFixtureService,
    private readonly cacheService: CacheService,
    @Optional() private readonly gamesPlayedService?: GamesPlayedService,
  ) {}

  /**
   * Orchestrates Stage Initialization inside a single transaction:
   * 1. Validating the stage config and participants.
   * 2. Creating all rounds (RoundRobinRound records).
   * 3. Calling RoundRobinFixtureService to map/generate fixtures.
   * 4. Initializing RoundRobinStandings.
   */
  async initializeStage(tournamentId: string, userId: string, stageId?: string): Promise<{ message: string; stageId: string; totalRounds: number }> {
    const result = await this.prisma.$transaction(async (tx) => {
      // 1. Verify user authorization (Organizer only)
      const tournament = await tx.tournament.findUnique({
        where: { id: tournamentId },
        include: { organizerProfile: true, ruleSet: true },
      });

      if (!tournament) {
        throw new NotFoundException(`Tournament with ID ${tournamentId} not found.`);
      }

      if (tournament.organizerProfile?.userId !== userId) {
        throw new ForbiddenException('Only the tournament organizer can initialize the stage.');
      }

      // Validate configuration and setup/retrieve the TournamentStage for Round Robin
      await this.validationService.validateTournamentConfig(tournamentId, tx, stageId);
      const stage = await this.fixtureService.getOrCreateRoundRobinStage(tournamentId, tx, stageId);
      if (stage?.configStatus === 'PENDING_CONFIG') {
        throw new BadRequestException(
          `Stage "${stage.name}" has pending configuration and cannot be initialized until configured.`,
        );
      }
      await this.validationService.validateStageActive(stage.id, tx);

      // Check if rounds already exist to prevent duplicate generation
      const existingRounds = await tx.roundRobinRound.findMany({
        where: { stageId: stage.id },
      });
      if (existingRounds.length > 0) {
        throw new BadRequestException('Stage has already been initialized.');
      }

      // Resolve and validate participants strictly for this stage (uses TournamentStageParticipant when assigned)
      const {
        count,
        isOdd,
        participants: stageParticipants,
      } = await this.validationService.validateParticipants(tournamentId, tx, stage.id);

      const stageRuleSet = tx.tournamentStageRuleSet?.findUnique
        ? await tx.tournamentStageRuleSet.findUnique({ where: { stageId: stage.id } }).catch(() => null)
        : null;
      const ruleSet = (stage as any).ruleSet ?? stageRuleSet ?? tournament.ruleSet!;
      const isDouble = ruleSet.roundRobinType === 'DOUBLE';

      // Calculate total rounds to be played
      const baseRounds = isOdd ? count : count - 1;
      const totalRounds = isDouble ? baseRounds * 2 : baseRounds;

      // 2. Creating all rounds (RoundRobinRound records)
      const createdRounds: any[] = [];
      for (let roundNumber = 1; roundNumber <= totalRounds; roundNumber++) {
        const round = await tx.roundRobinRound.create({
          data: {
            stageId: stage.id,
            roundNumber,
            status: 'PENDING',
          },
        });
        createdRounds.push(round);
      }

      // 3. Calling RoundRobinFixtureService to generate fixtures using only resolved stage participants
      await this.fixtureService.generateFixtures(tx, stage.id, createdRounds, tournament, stageParticipants);

      // 4. Initializing RoundRobinStandings
      await this.standingsService.initializeStandings(stage.id, tx);

      return {
        message: `Successfully initialized Round Robin stage with ${totalRounds} rounds and zeroed standings.`,
        stageId: stage.id,
        totalRounds,
      };
    });

    if ((this.cacheService as any)?.invalidateStage) {
      await (this.cacheService as any).invalidateStage(tournamentId, result.stageId).catch(() => {});
      await (this.cacheService as any).invalidateTournamentSummary?.(tournamentId)?.catch?.(() => {});
    } else {
      await this.cacheService?.invalidateTournament?.(tournamentId)?.catch?.(() => {});
    }
    return result;
  }

  /**
   * Retrieves all Round Robin rounds and their scheduled matches for a tournament stage.
   */
  async listRounds(tournamentId: string, stageId?: string) {
    const { stage } = await this.validationService.resolveRoundRobinStage(
      tournamentId,
      stageId,
    );

    if (!stage) {
      throw new NotFoundException('Round Robin stage not found for this tournament.');
    }

    return this.prisma.roundRobinRound.findMany({
      where: { stageId: stage.id },
      orderBy: { roundNumber: 'asc' },
      include: {
        matches: {
          include: {
            playerOneRegistration: { include: { playerProfile: true } },
            playerTwoRegistration: { include: { playerProfile: true } },
            winnerRegistration: { include: { playerProfile: true } },
          },
        },
      },
    });
  }

  /**
   * Finalizes the Round Robin stage and completes the tournament (if no subsequent stage remains).
   * Defined with strict transaction boundaries as part of the Transaction Strategy.
   */
  async finalizeStage(tournamentId: string, userId: string, stageId?: string): Promise<any> {
    const result = await this.prisma.$transaction(async (tx) => {
      // 1. Authorization Check (Organizer Profile Match)
      const tournamentCheck = await tx.tournament.findUnique({
        where: { id: tournamentId },
        include: { organizerProfile: true, stages: { orderBy: { order: 'asc' } } },
      });

      if (!tournamentCheck) {
        throw new NotFoundException(`Tournament with ID ${tournamentId} not found.`);
      }

      if (tournamentCheck.organizerProfile?.userId !== userId) {
        throw new ForbiddenException('Only the tournament organizer can finalize the stage.');
      }

      const { tournament, stage } = await this.validationService.resolveRoundRobinStage(
        tournamentId,
        stageId,
        tx,
      );

      if (!stage) {
        throw new NotFoundException('Round Robin stage not found.');
      }

      // Check if already completed (Duplicate finalization protection / deterministic repeated execution check)
      if (stage.status === TournamentStatus.COMPLETED) {
        throw new BadRequestException('This Round Robin stage is already completed.');
      }

      await this.validationService.validateStageActive(stage.id, tx);

      // 2. Resolve expected participants for THIS Round Robin stage
      const {
        participants: expectedStageParticipants,
        usedStageParticipants,
      } = await this.validationService.resolveStageParticipantPool(tx, tournamentId, stage);

      if (expectedStageParticipants.length < 2) {
        throw new BadRequestException(
          'Cannot finalize Round Robin stage. At least two stage participants are required.',
        );
      }

      const stageRuleSet =
        stage.ruleSet ??
        (tx.tournamentStageRuleSet?.findUnique
          ? await tx.tournamentStageRuleSet.findUnique({ where: { stageId: stage.id } }).catch(() => null)
          : null);
      const effectiveRuleSet = stageRuleSet ?? tournament.ruleSet;
      const isDouble = effectiveRuleSet?.roundRobinType === 'DOUBLE';
      const paddedCount =
        expectedStageParticipants.length % 2 === 0
          ? expectedStageParticipants.length
          : expectedStageParticipants.length + 1;
      const baseRounds = paddedCount - 1;
      const expectedRoundsCount = isDouble ? baseRounds * 2 : baseRounds;

      // 3. Fetch and Validate Completion status of all rounds and fixtures
      const rounds = await tx.roundRobinRound.findMany({
        where: { stageId: stage.id },
        include: { matches: true },
        orderBy: { roundNumber: 'asc' },
      });

      if (rounds.length === 0) {
        throw new BadRequestException('No rounds found to finalize.');
      }

      for (let r = 1; r <= expectedRoundsCount; r++) {
        const foundRound = rounds.find((rr: any) => rr.roundNumber === r);
        if (!foundRound) {
          throw new BadRequestException(
            `Cannot finalize Round Robin stage "${stage.name || stage.id}": missing Round ${r} (expected ${expectedRoundsCount} rounds).`,
          );
        }
        if (!Array.isArray(foundRound.matches) || foundRound.matches.length === 0) {
          throw new BadRequestException(
            `Cannot finalize Round Robin stage "${stage.name || stage.id}": Round ${r} has no generated fixtures.`,
          );
        }
      }

      for (const round of rounds) {
        const roundMatches = Array.isArray(round.matches) ? round.matches : [];
        const unfinishedMatches = roundMatches.filter(
          (m) => m.status !== MatchStatus.COMPLETED && m.status !== MatchStatus.BYE,
        );
        if (unfinishedMatches.length > 0) {
          throw new BadRequestException(
            `Cannot finalize tournament. Round ${round.roundNumber} has ${unfinishedMatches.length} unfinished matches.`
          );
        }

        for (const match of roundMatches) {
          if (
            match.status === MatchStatus.PENDING ||
            match.status === MatchStatus.READY ||
            match.status === MatchStatus.LIVE
          ) {
            throw new BadRequestException(
              `Cannot finalize tournament. Match ${match.id} is in unfinished state (${match.status}).`
            );
          }
          if (
            match.isBye &&
            ((match.status !== MatchStatus.BYE && match.status !== MatchStatus.COMPLETED) ||
              !match.playerOneRegistrationId)
          ) {
            throw new BadRequestException(
              `Cannot finalize tournament. Incomplete BYE processing detected for match ${match.id}.`
            );
          }
        }
      }

      // 4. Force Recalculate Standings inside the same transaction
      await this.standingsService.recalculateStageStandings(stage.id, tx);

      // 5. Fetch recalculated and fully tie-broken standings
      const finalStandingsRaw = await tx.roundRobinStanding.findMany({
        where: { stageId: stage.id },
        include: { registration: { include: { playerProfile: true } } },
        orderBy: { currentRank: 'asc' },
      });

      const finalStandings = [...finalStandingsRaw].sort(
        (a: any, b: any) => (a.currentRank ?? Number.MAX_SAFE_INTEGER) - (b.currentRank ?? Number.MAX_SAFE_INTEGER),
      );

      if (finalStandings.length === 0) {
        throw new BadRequestException(
          `Cannot finalize Round Robin stage "${stage.name || stage.id}". Standings are unavailable.`,
        );
      }

      // 6. Validate standings strictly against this stage's expected participant pool
      const expectedIds = new Set(expectedStageParticipants.map((reg: any) => reg.id));

      for (const s of finalStandings) {
        if (!expectedIds.has(s.registrationId)) {
          throw new BadRequestException(
            `Cannot finalize Round Robin stage. Standings contain unassigned participant ${s.registrationId}.`,
          );
        }
        if (
          typeof s.points !== 'number' ||
          !Number.isFinite(s.points) ||
          typeof s.wins !== 'number' ||
          !Number.isFinite(s.wins) ||
          typeof s.losses !== 'number' ||
          !Number.isFinite(s.losses) ||
          typeof s.draws !== 'number' ||
          !Number.isFinite(s.draws) ||
          typeof s.currentRank !== 'number' ||
          !Number.isFinite(s.currentRank) ||
          s.currentRank < 1
        ) {
          throw new BadRequestException(
            `Cannot finalize Round Robin stage. Standings contain invalid score or ranking data for participant ${s.registrationId}.`,
          );
        }
      }

      if (finalStandings.length !== expectedStageParticipants.length) {
        throw new BadRequestException(
          usedStageParticipants
            ? `Cannot finalize Round Robin stage. Standings count (${finalStandings.length}) does not match stage participant count (${expectedStageParticipants.length}).`
            : `Cannot finalize tournament. Standings count (${finalStandings.length}) does not match approved registration count (${expectedStageParticipants.length}).`
        );
      }

      const registrationIdsWithStandings = new Set(finalStandings.map((s) => s.registrationId));
      for (const reg of expectedStageParticipants) {
        if (!registrationIdsWithStandings.has(reg.id)) {
          throw new BadRequestException(
            `Cannot finalize tournament. Standings are missing for stage participant ${reg.id}.`
          );
        }
      }

      // 7. Freeze rankings & placements
      for (let i = 0; i < finalStandings.length; i++) {
        await tx.roundRobinStanding.update({
          where: { id: finalStandings[i].id },
          data: { currentRank: i + 1 },
        });
        finalStandings[i].currentRank = i + 1; // Sync in-memory rank for the response
      }

      // 8. Declare champion only when no subsequent stage remains
      const championId = finalStandings[0]?.registrationId || null;
      let stagesForOrderCheck: any[] = Array.isArray(tournament.stages) ? tournament.stages : [];
      if (stagesForOrderCheck.length === 0 && tx.tournamentStage?.findMany) {
        stagesForOrderCheck =
          (await tx.tournamentStage
            .findMany({
              where: { tournamentId },
              orderBy: { order: 'asc' },
            })
            .catch(() => [])) || [];
      }
      const hasSubsequentStage = stagesForOrderCheck.some((s: any) => s.order > stage.order);

      if (!hasSubsequentStage) {
        await tx.tournament.update({
          where: { id: tournamentId },
          data: {
            status: TournamentStatus.COMPLETED,
            championRegistrationId: championId,
          },
        });
      }

      // 8. Lock Stage by marking it as COMPLETED (Prevent further standings modifications)
      await tx.tournamentStage.update({
        where: { id: stage.id },
        data: { status: TournamentStatus.COMPLETED },
      });

      // 9. Mark all Round Robin rounds as COMPLETED with updated audit timestamp
      await tx.roundRobinRound.updateMany({
        where: { stageId: stage.id },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
        },
      });

      // 10. Return Structured Final Summary
      return {
        message: 'Round Robin tournament finalized successfully.',
        stageId: stage.id,
        championRegistrationId: championId,
        standings: finalStandings.map((s) => ({
          rank: s.currentRank,
          registrationId: s.registrationId,
          points: s.points,
          wins: s.wins,
          losses: s.losses,
          draws: s.draws,
          scoreDifference: s.scoreDifference,
          pointsFor: s.pointsFor,
          pointsAgainst: s.pointsAgainst,
        })),
      };
    });

    if ((this.cacheService as any)?.invalidateStage) {
      await (this.cacheService as any).invalidateStage(tournamentId, result.stageId).catch(() => {});
      await (this.cacheService as any).invalidateTournamentSummary?.(tournamentId)?.catch?.(() => {});
    } else {
      await this.cacheService?.invalidateTournament?.(tournamentId)?.catch?.(() => {});
    }
    if (this.gamesPlayedService) {
      void Promise.resolve()
        .then(() => this.gamesPlayedService?.syncTournamentParticipants(tournamentId))
        .catch(() => {});
    }
    return result;
  }
}
