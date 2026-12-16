import { Injectable, Optional, BadRequestException, NotFoundException, ConflictException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  SwissRoundStatus,
  TournamentStatus,
  TournamentFormat,
  RegistrationStatus,
  ByePlacement,
  MatchStatus,
  StageParticipantSource,
  StageParticipantStatus,
  SeedingMethod,
  BracketSide,
} from '@prisma/client';
import { SwissStandingsService } from './swiss-standings.service';
import { SwissTieBreakerService } from './swiss-tiebreaker.service';
import { SwissPairingService } from './swiss-pairing.service';
import { CacheService } from '../cache/cache.service';
import { CacheKeys } from '../cache/cache.keys';
import { ConfigService } from '@nestjs/config';
import { GamesPlayedService } from '../profiles/games-played.service';

@Injectable()
export class SwissRoundService {
  private readonly pairingEngine: SwissPairingService;

  constructor(
    private readonly prisma: PrismaService,
    private readonly swissStandingsService: SwissStandingsService,
    private readonly swissTieBreakerService: SwissTieBreakerService,
    private readonly cacheService?: CacheService,
    private readonly configService?: ConfigService,
    @Optional() private readonly swissPairingService?: SwissPairingService,
    @Optional() private readonly gamesPlayedService?: GamesPlayedService,
  ) {
    this.pairingEngine = this.swissPairingService ?? new SwissPairingService(this.prisma);
  }

  /**
   * Resolves and validates the target SWISS stage for a tournament.
   * Rejects invalid/unrelated stageIds, incompatible formats, and ambiguous
   * requests when multiple SWISS stages exist without stageId.
   */
  private async resolveSwissContext(
    client: any,
    tournamentId: string,
    stageId?: string,
    options?: { includeOrganizer?: boolean; preloadedTournament?: any },
  ): Promise<{ tournament: any; stage: any | null }> {
    const tournament =
      options?.preloadedTournament ||
      (await client.tournament.findUnique({
        where: { id: tournamentId },
        include: {
          ...(options?.includeOrganizer ? { organizerProfile: true } : {}),
          ruleSet: true,
          stages: {
            orderBy: { order: 'asc' },
            include: { ruleSet: true },
          },
        },
      }));

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    let stages: any[] = Array.isArray(tournament.stages) ? tournament.stages : [];
    if (stages.length === 0 && client.tournamentStage?.findMany) {
      stages =
        (await client.tournamentStage
          .findMany({
            where: { tournamentId },
            orderBy: { order: 'asc' },
            include: { ruleSet: true },
          })
          .catch(() => [])) || [];
    } else if (stages.length === 0 && client.tournamentStage?.findFirst) {
      const firstStage = await client.tournamentStage
        .findFirst({
          where: {
            tournamentId,
            ...(stageId ? { id: stageId } : { format: TournamentFormat.SWISS }),
          },
          include: { ruleSet: true },
        })
        .catch(() => null);
      if (firstStage) {
        stages = [firstStage];
      }
    }

    if (stageId) {
      let stage = stages.find((s: any) => s.id === stageId) || null;
      if (!stage && client.tournamentStage?.findFirst) {
        stage = await client.tournamentStage
          .findFirst({
            where: { id: stageId, tournamentId },
            include: { ruleSet: true },
          })
          .catch(() => null);
      }
      if (!stage) {
        throw new NotFoundException(
          `Stage with ID ${stageId} not found for tournament ${tournamentId}.`,
        );
      }
      if (stage.format !== TournamentFormat.SWISS) {
        throw new BadRequestException(
          `Stage "${stage.name}" has format ${stage.format}, expected SWISS.`,
        );
      }
      return { tournament, stage };
    }

    const swissStages = stages.filter((s: any) => s.format === TournamentFormat.SWISS);
    if (swissStages.length > 1) {
      throw new BadRequestException(
        'Tournament has multiple SWISS stages; stageId is required.',
      );
    }

    const swissStage = swissStages[0] || null;
    if (
      tournament.format !== TournamentFormat.SWISS &&
      swissStage?.format !== TournamentFormat.SWISS
    ) {
      throw new BadRequestException('Tournament format must be SWISS.');
    }

    return { tournament, stage: swissStage };
  }

  /**
   * Resolves the authoritative participant pool for a Swiss stage.
   * - If the stage has assigned TournamentStageParticipant rows, ONLY those participants are used.
   * - If the stage declares PREVIOUS_STAGE participation without assigned rows, rejects immediately.
   * - Otherwise (first-stage / standalone Swiss), uses tournament-wide APPROVED registrations.
   */
  private async resolveStageParticipantPool(
    client: any,
    tournamentId: string,
    swissStage: any | null,
  ): Promise<{
    participants: any[];
    usedStageParticipants: boolean;
    stageSeedMap: Map<string, number>;
  }> {
    const stageSeedMap = new Map<string, number>();

    if (swissStage?.id && client?.tournamentStageParticipant?.findMany) {
      const stageParticipantRows =
        (await client.tournamentStageParticipant
          .findMany({
            where: {
              stageId: swissStage.id,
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
        const missingRegs = stageParticipantRows.some((sp: any) => !sp.registration);
        const regById = new Map<string, any>();
        if (missingRegs && client.registration?.findMany) {
          const regs = await client.registration.findMany({
            where: {
              tournamentId,
              id: { in: stageParticipantRows.map((sp: any) => sp.registrationId) },
            },
            include: { playerProfile: true },
          });
          for (const r of regs || []) {
            regById.set(r.id, r);
          }
        }

        const assignedParticipants = stageParticipantRows
          .map((sp: any) => {
            const reg = sp.registration || regById.get(sp.registrationId);
            if (!reg || reg.status !== RegistrationStatus.APPROVED) return null;
            if (sp.seed !== null && sp.seed !== undefined) {
              stageSeedMap.set(reg.id, sp.seed);
            }
            return {
              ...reg,
              seed: sp.seed ?? reg.seed ?? null,
              stageParticipantSeed: sp.seed ?? null,
              sourceRank: sp.sourceRank ?? null,
            };
          })
          .filter(Boolean);

        return {
          participants: assignedParticipants,
          usedStageParticipants: true,
          stageSeedMap,
        };
      }

      if (swissStage.participantSource === StageParticipantSource.PREVIOUS_STAGE) {
        throw new BadRequestException(
          `Stage "${swissStage.name || swissStage.id}" requires qualified participants from the previous stage. Advance the previous stage first.`,
        );
      }
    } else if (swissStage?.participantSource === StageParticipantSource.PREVIOUS_STAGE) {
      throw new BadRequestException(
        `Stage "${swissStage.name || swissStage.id}" requires qualified participants from the previous stage. Advance the previous stage first.`,
      );
    }

    const approvedRegistrations = await client.registration.findMany({
      where: {
        tournamentId,
        status: RegistrationStatus.APPROVED,
      },
      include: {
        playerProfile: true,
      },
    });

    return {
      participants: approvedRegistrations,
      usedStageParticipants: false,
      stageSeedMap,
    };
  }

  /**
   * Helper method to find or create the target Swiss TournamentStage.
   */
  async getOrCreateSwissStage(tournamentId: string, tx?: any, stageId?: string): Promise<string> {
    const client = tx || this.prisma;

    if (stageId) {
      const stage = await client.tournamentStage.findFirst({
        where: {
          id: stageId,
          tournamentId,
        },
      });
      if (!stage) {
        throw new NotFoundException(
          `Stage with ID ${stageId} not found for tournament ${tournamentId}.`,
        );
      }
      if (stage.format !== TournamentFormat.SWISS) {
        throw new BadRequestException(
          `Stage "${stage.name}" has format ${stage.format}, expected SWISS.`,
        );
      }
      return stage.id;
    }

    const swissStages = client.tournamentStage?.findMany
      ? await client.tournamentStage.findMany({
          where: {
            tournamentId,
            format: TournamentFormat.SWISS,
          },
          orderBy: { order: 'asc' },
        })
      : [];

    if (swissStages.length > 1) {
      throw new BadRequestException(
        'Tournament has multiple SWISS stages; stageId is required.',
      );
    }

    let stage =
      swissStages[0] ||
      (!client.tournamentStage?.findMany
        ? await client.tournamentStage.findFirst({
            where: {
              tournamentId,
              format: TournamentFormat.SWISS,
            },
          })
        : null);

    if (!stage) {
      const existingStages = client.tournamentStage?.findMany
        ? await client.tournamentStage.findMany({
            where: { tournamentId },
            orderBy: { order: 'desc' },
            take: 1,
          })
        : [];
      const nextOrder = existingStages.length > 0 ? (existingStages[0].order || 0) + 1 : 1;

      stage = await client.tournamentStage.create({
        data: {
          tournamentId,
          name: 'Swiss Stage',
          order: nextOrder,
          format: TournamentFormat.SWISS,
          status: TournamentStatus.LIVE,
        },
      });
    }

    return stage.id;
  }

  async createRound(tournamentId: string, roundNumber: number, userId: string, stageIdParam?: string) {
    // 1. Fetch tournament and resolve stage strictly
    const { tournament, stage: swissStage } = await this.resolveSwissContext(
      this.prisma,
      tournamentId,
      stageIdParam,
    );

    if (swissStage?.configStatus === 'PENDING_CONFIG') {
      throw new BadRequestException(
        `Stage "${swissStage.name}" has pending configuration and cannot generate Swiss rounds until configured.`,
      );
    }

    // 3. Validate status
    if (
      tournament.status === TournamentStatus.DRAFT ||
      tournament.status === TournamentStatus.COMPLETED ||
      tournament.status === TournamentStatus.ARCHIVED
    ) {
      throw new BadRequestException(`Cannot create Swiss rounds for tournament in ${tournament.status} status.`);
    }

    // 4. Validate ruleset configuration
    const ruleSet = swissStage?.ruleSet ?? tournament.ruleSet;
    if (!ruleSet) {
      throw new BadRequestException('Tournament rule set is missing. Invalid configuration.');
    }

    // 5. Validate round number bounds
    if (roundNumber <= 0) {
      throw new BadRequestException('Swiss round number must be greater than 0.');
    }

    if (roundNumber > ruleSet.swissRounds) {
      throw new BadRequestException(
        `Round number ${roundNumber} exceeds the maximum configured Swiss rounds (${ruleSet.swissRounds}).`
      );
    }

    const stageId = swissStage?.id ?? (await this.getOrCreateSwissStage(tournamentId, undefined, stageIdParam));

    await this.swissStandingsService.assertStageActive(stageId);

    // 6. Check for duplicate round numbers
    const existingRound = await this.prisma.swissRound.findUnique({
      where: {
        stageId_roundNumber: {
          stageId,
          roundNumber,
        },
      },
    });

    if (existingRound) {
      throw new ConflictException(`Swiss Round ${roundNumber} already exists for this tournament.`);
    }

    // 7. Check round sequence (e.g., cannot create Round 2 if Round 1 does not exist or is not completed)
    if (roundNumber > 1) {
      const previousRound = await this.prisma.swissRound.findUnique({
        where: {
          stageId_roundNumber: {
            stageId,
            roundNumber: roundNumber - 1,
          },
        },
      });

      if (!previousRound) {
        throw new BadRequestException(`Cannot create Swiss Round ${roundNumber} because Round ${roundNumber - 1} does not exist.`);
      }

      if (previousRound.status !== SwissRoundStatus.COMPLETED) {
        throw new BadRequestException(`Cannot create Swiss Round ${roundNumber} because Round ${roundNumber - 1} is not completed yet.`);
      }
    }

    // Create the Swiss round (skeletons only - we do not generate pairings or standings)
    const result = await this.prisma.swissRound.create({
      data: {
        stageId,
        roundNumber,
        status: SwissRoundStatus.PENDING,
      },
    });

    if ((this.cacheService as any)?.invalidateStage) {
      await (this.cacheService as any).invalidateStage(tournamentId, stageId).catch(() => {});
      await (this.cacheService as any).invalidateTournamentSummary?.(tournamentId)?.catch?.(() => {});
    } else {
      await this.cacheService?.invalidateTournament?.(tournamentId)?.catch?.(() => {});
    }
    return result;
  }

  async generateRoundOne(tournamentId: string, userId: string, stageIdParam?: string) {
    // 1. Fetch tournament, verify organizer, and resolve stage strictly
    const { tournament, stage: swissStage } = await this.resolveSwissContext(
      this.prisma,
      tournamentId,
      stageIdParam,
      { includeOrganizer: true },
    );

    if (!tournament.organizerProfile || tournament.organizerProfile.userId !== userId) {
      throw new ForbiddenException('Only the tournament organizer can perform this action.');
    }

    if (swissStage?.configStatus === 'PENDING_CONFIG') {
      throw new BadRequestException(
        `Stage "${swissStage.name}" has pending configuration and cannot generate Swiss pairings until configured.`,
      );
    }

    // 3. Validate status (Tournament must be READY - meaning registration is closed / LIVE)
    if (
      tournament.status === TournamentStatus.DRAFT ||
      tournament.status === TournamentStatus.PUBLISHED ||
      tournament.status === TournamentStatus.REGISTRATION_OPEN
    ) {
      throw new BadRequestException('Tournament is not ready for pairing generation (registration is still open/not closed).');
    }

    if (tournament.status === TournamentStatus.ARCHIVED) {
      throw new BadRequestException('Cannot generate pairings for an archived tournament.');
    }

    if (tournament.status === TournamentStatus.COMPLETED) {
      throw new BadRequestException('Cannot generate pairings for a completed tournament.');
    }

    // 4. Validate ruleset configuration
    const ruleSet = swissStage?.ruleSet ?? tournament.ruleSet;
    if (!ruleSet) {
      throw new BadRequestException('Tournament rule set is missing. Invalid configuration.');
    }

    if (!ruleSet.swissRounds || ruleSet.swissRounds < 1) {
      throw new BadRequestException('Configured Swiss rounds count is missing or invalid.');
    }

    // 5. Fetch stage-assigned participants (or APPROVED registrations for first/single stage)
    const {
      participants: resolvedPool,
      usedStageParticipants,
      stageSeedMap,
    } = await this.resolveStageParticipantPool(this.prisma, tournamentId, swissStage);

    const P = resolvedPool.length;

    // 6. Reject if less than two approved participants
    if (P < 2) {
      throw new BadRequestException('At least two approved participants are required to generate Swiss pairings.');
    }

    // 7. Sort participants according to stage seed (when fed from previous stage) or tournament seeding order
    const participants = [...resolvedPool];
    const hasManualSeeds = participants.some((p) => p.seed !== null && p.seed !== undefined);
    if (
      !usedStageParticipants &&
      !hasManualSeeds &&
      ruleSet.seedingMethod === SeedingMethod.RANDOM
    ) {
      for (let i = participants.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [participants[i], participants[j]] = [participants[j], participants[i]];
      }
    } else {
      participants.sort((a, b) => {
        if (usedStageParticipants) {
          const stageSeedA = a.stageParticipantSeed ?? a.seed ?? Infinity;
          const stageSeedB = b.stageParticipantSeed ?? b.seed ?? Infinity;
          if (stageSeedA !== stageSeedB) return stageSeedA - stageSeedB;
          const rankA = a.sourceRank ?? Infinity;
          const rankB = b.sourceRank ?? Infinity;
          if (rankA !== rankB) return rankA - rankB;
        } else {
          if (a.seed !== null && b.seed !== null) {
            return a.seed - b.seed;
          }
          if (a.seed !== null) return -1;
          if (b.seed !== null) return 1;
        }
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        if (timeA !== timeB) return timeA - timeB;
        return String(a.id).localeCompare(String(b.id));
      });
    }

    const byePoints = ruleSet.swissByePoints ?? 1.0;

    // 8. Execute entire generation in a single transaction
    const result = await this.prisma.$transaction(async (tx) => {
      const stageId = swissStage?.id ?? (await this.getOrCreateSwissStage(tournamentId, tx, stageIdParam));

      await this.swissStandingsService.assertStageActive(stageId, tx);

      // 9. Reject if Round One has already been generated (allow promoting an empty PENDING Round 1 skeleton)
      const existingRoundOne = await tx.swissRound.findUnique({
        where: {
          stageId_roundNumber: {
            stageId,
            roundNumber: 1,
          },
        },
      });

      if (existingRoundOne) {
        if (existingRoundOne.status !== SwissRoundStatus.PENDING) {
          throw new ConflictException('Swiss Round One has already been generated.');
        }
        const existingR1Matches = tx.bracketMatch?.count
          ? await tx.bracketMatch.count({ where: { swissRoundId: existingRoundOne.id } }).catch(() => 0)
          : ((await tx.bracketMatch.findMany({ where: { swissRoundId: existingRoundOne.id } }).catch(() => []))?.length ?? 0);
        if (existingR1Matches > 0) {
          throw new ConflictException('Swiss Round One has already been generated.');
        }
      }

      // Check if any standings already exist to prevent duplicate standings
      const existingStandingsCount = await tx.swissStanding.count({
        where: { stageId },
      });
      if (existingStandingsCount > 0) {
        throw new ConflictException('Swiss standings have already been initialized.');
      }

      // Check if any pairings already exist to prevent duplicate pairings
      const existingPairingsCount = await tx.pairingHistory.count({
        where: { stageId },
      });
      if (existingPairingsCount > 0) {
        throw new ConflictException('Pairings already exist for this tournament stage.');
      }

      const stageBracket = tx.bracket?.findFirst
        ? await tx.bracket.findFirst({ where: { stageId } }).catch(() => null)
        : null;

      // 10. Compute Round 1 pairings (Top Half vs Bottom Half) and odd-count BYE
      const { pairings: roundOnePairings, byeParticipant } =
        this.pairingEngine.computeInitialPairings(participants, {
          byePlacement: ruleSet.byePlacement,
        });

      // 11. Create or activate SwissRound record with status LIVE
      const swissRound = existingRoundOne
        ? await tx.swissRound.update({
            where: { id: existingRoundOne.id },
            data: { status: SwissRoundStatus.LIVE },
          })
        : await tx.swissRound.create({
            data: {
              stageId,
              roundNumber: 1,
              status: SwissRoundStatus.LIVE,
            },
          });

      // 12. Persist BracketMatch & PairingHistory records
      const matchesData: any[] = [];
      const pairingsData: any[] = [];

      for (let i = 0; i < roundOnePairings.length; i++) {
        const [p1, p2] = roundOnePairings[i];

        const match = await tx.bracketMatch.create({
          data: {
            ...(stageBracket?.id
              ? { bracketId: stageBracket.id, bracketSide: BracketSide.WINNERS }
              : {}),
            swissRoundId: swissRound.id,
            stageId,
            matchFormat: ruleSet?.matchFormat ?? tournament.ruleSet?.matchFormat ?? null,
            round: 1,
            matchNumber: i + 1,
            playerOneRegistrationId: p1.id,
            playerTwoRegistrationId: p2.id,
            seedOne: stageSeedMap.get(p1.id) ?? p1.seed ?? null,
            seedTwo: stageSeedMap.get(p2.id) ?? p2.seed ?? null,
            status: 'READY',
            playerOneScore: 0,
            playerTwoScore: 0,
          },
        });

        const pairing = await tx.pairingHistory.create({
          data: {
            stageId,
            playerOneId: p1.id,
            playerTwoId: p2.id,
            roundNumber: 1,
            winnerId: null,
          },
        });

        matchesData.push(match);
        pairingsData.push(pairing);
      }

      // 13. Create SwissStanding for EVERY participant (including the BYE participant)
      const standingsData: any[] = [];
      for (const participant of participants) {
        const isByeUser = byeParticipant && participant.id === byeParticipant.id;
        const standing = await tx.swissStanding.create({
          data: {
            stageId,
            registrationId: participant.id,
            wins: isByeUser ? 1 : 0,
            losses: 0,
            draws: 0,
            points: isByeUser ? byePoints : 0.0,
            currentRank: 1,
            scoreGroup: isByeUser ? byePoints : 0.0,
          },
        });
        standingsData.push(standing);
      }

      // 14. Record the BYE in PairingHistory
      let byePairing: any = null;
      if (byeParticipant) {
        byePairing = await tx.pairingHistory.create({
          data: {
            stageId,
            playerOneId: byeParticipant.id,
            playerTwoId: null,
            roundNumber: 1,
            winnerId: byeParticipant.id,
            isBye: true,
            standingsProcessedAt: new Date(),
          },
        });
      }

      // 15. Transition Tournament/Stage status to LIVE cleanly
      if (swissStage?.id && swissStage.status !== TournamentStatus.LIVE && tx.tournamentStage?.update) {
        await tx.tournamentStage
          .update({
            where: { id: stageId },
            data: { status: TournamentStatus.LIVE },
          })
          .catch(() => {});
      }

      if (tournament.status === TournamentStatus.REGISTRATION_CLOSED) {
        await tx.tournament.update({
          where: { id: tournamentId },
          data: { status: TournamentStatus.LIVE },
        });
      }

      return {
        swissRound,
        matches: matchesData,
        pairings: pairingsData,
        standings: standingsData,
        bye: byeParticipant ? {
          participantId: byeParticipant.id,
          pointsAwarded: byePoints,
          pairing: byePairing,
        } : null,
      };
    });

    if ((this.cacheService as any)?.invalidateStage) {
      await (this.cacheService as any).invalidateStage(tournamentId, result.swissRound.stageId).catch(() => {});
      await (this.cacheService as any).invalidateTournamentSummary?.(tournamentId)?.catch?.(() => {});
    } else {
      await this.cacheService?.invalidateTournament?.(tournamentId)?.catch?.(() => {});
    }
    return result;
  }

  async generateNextRound(tournamentId: string, userId: string, stageIdParam?: string) {
    // 1. Fetch tournament, verify organizer, and resolve target Swiss stage strictly
    const { tournament, stage: swissStage } = await this.resolveSwissContext(
      this.prisma,
      tournamentId,
      stageIdParam,
      { includeOrganizer: true },
    );

    if (!tournament.organizerProfile || tournament.organizerProfile.userId !== userId) {
      throw new ForbiddenException('Only the tournament organizer can perform this action.');
    }

    if (swissStage?.configStatus === 'PENDING_CONFIG') {
      throw new BadRequestException(
        `Stage "${swissStage.name}" has pending configuration and cannot generate Swiss pairings until configured.`,
      );
    }

    // 3. Validate status
    if (tournament.status === TournamentStatus.ARCHIVED) {
      throw new BadRequestException('Cannot generate pairings for an archived tournament.');
    }

    if (tournament.status === TournamentStatus.COMPLETED) {
      throw new BadRequestException('Cannot generate pairings for a completed tournament.');
    }

    const ruleSet = swissStage?.ruleSet ?? tournament.ruleSet;
    if (!ruleSet) {
      throw new BadRequestException('Tournament rule set is missing. Invalid configuration.');
    }

    if (!ruleSet.swissRounds || ruleSet.swissRounds < 1) {
      throw new BadRequestException('Configured Swiss rounds count is missing or invalid.');
    }

    // 4. Run entire generation inside a transaction
    const result = await this.prisma.$transaction(async (tx) => {
      const stageId = swissStage?.id ?? (await this.getOrCreateSwissStage(tournamentId, tx, stageIdParam));

      await this.swissStandingsService.assertStageActive(stageId, tx);

      // Check existing rounds; ignore pre-created empty PENDING skeleton rounds when determining latest generated round
      const existingRounds = await tx.swissRound.findMany({
        where: { stageId },
        orderBy: { roundNumber: 'desc' },
      });

      const generatedRounds = existingRounds.filter(
        (r: any) => r.status !== SwissRoundStatus.PENDING,
      );

      if (generatedRounds.length === 0) {
        throw new BadRequestException('Round One must be generated first.');
      }

      const lastRound = generatedRounds[0];

      // Verify every match in the current Swiss round has been completed (allow BYE matches too)
      const lastRoundMatches = await tx.bracketMatch.findMany({
        where: { swissRoundId: lastRound.id },
      });

      if (
        lastRoundMatches.some(
          (m: any) => m.status !== MatchStatus.COMPLETED && m.status !== MatchStatus.BYE,
        )
      ) {
        throw new BadRequestException('Previous round is incomplete.');
      }

      // Verify standings for the last round matches are processed and current
      const pairingsForLastRound = await tx.pairingHistory.findMany({
        where: {
          stageId,
          roundNumber: lastRound.roundNumber,
        },
      });

      if (pairingsForLastRound.some((p: any) => !p.isBye && p.standingsProcessedAt === null)) {
        throw new BadRequestException('Standings are not current.');
      }

      // Determine next round number
      const nextRoundNumber = lastRound.roundNumber + 1;

      if (nextRoundNumber > ruleSet.swissRounds) {
        throw new BadRequestException(
          `Round number ${nextRoundNumber} exceeds the maximum configured Swiss rounds (${ruleSet.swissRounds}).`
        );
      }

      // Check if next round exists: reject if already generated, reuse only if it is an empty PENDING skeleton
      const existingNextRound = existingRounds.find((r: any) => r.roundNumber === nextRoundNumber);
      if (existingNextRound) {
        if (existingNextRound.status !== SwissRoundStatus.PENDING) {
          throw new ConflictException(`Swiss Round ${nextRoundNumber} already exists for this tournament.`);
        }
        const existingNextMatches = await tx.bracketMatch.findMany({
          where: { swissRoundId: existingNextRound.id },
        });
        if (existingNextMatches.length > 0) {
          throw new ConflictException(`Swiss Round ${nextRoundNumber} already exists for this tournament.`);
        }
      }

      // Fetch assigned stage participant seeds if this stage uses TournamentStageParticipant
      const stageSeedMap = new Map<string, number>();
      if (tx.tournamentStageParticipant?.findMany) {
        const spRows =
          (await tx.tournamentStageParticipant
            .findMany({
              where: {
                stageId,
                status: { in: [StageParticipantStatus.ACTIVE, StageParticipantStatus.QUALIFIED] },
              },
            })
            .catch(() => [])) || [];
        for (const sp of spRows) {
          if (sp?.registrationId && sp.seed !== null && sp.seed !== undefined) {
            stageSeedMap.set(sp.registrationId, sp.seed);
          }
        }
      }

      // Fetch all standings and pairing histories of the stage
      const standings = await tx.swissStanding.findMany({
        where: { stageId },
        include: {
          registration: true,
        },
      });

      if (standings.length < 2) {
        throw new BadRequestException('Less than two active participants remain.');
      }

      const allPairingHistories = await tx.pairingHistory.findMany({
        where: { stageId },
      });

      const byePoints = ruleSet.swissByePoints ?? 1.0;

      // Delegate pairing & candidate BYE resolution to SwissPairingService
      const { pairings: finalPairings, byeStanding } =
        this.pairingEngine.computeNextRoundPairings(standings, allPairingHistories, {
          pairingMethod: ruleSet.swissPairingMethod,
          allowRematches: ruleSet.allowRematches,
          byePlacement: ruleSet.byePlacement,
          stageSeedMap,
        });

      const stageBracket = tx.bracket?.findFirst
        ? await tx.bracket.findFirst({ where: { stageId } }).catch(() => null)
        : null;

      // Mark the last round as COMPLETED
      await tx.swissRound.update({
        where: { id: lastRound.id },
        data: { status: SwissRoundStatus.COMPLETED },
      });

      // Activate pre-created PENDING round or create SwissRound record with status LIVE
      const swissRound = existingNextRound
        ? await tx.swissRound.update({
            where: { id: existingNextRound.id },
            data: { status: SwissRoundStatus.LIVE },
          })
        : await tx.swissRound.create({
            data: {
              stageId,
              roundNumber: nextRoundNumber,
              status: SwissRoundStatus.LIVE,
            },
          });

      // Persist BracketMatch and PairingHistory records
      const matchesData: any[] = [];
      const pairingsData: any[] = [];

      for (let i = 0; i < finalPairings.length; i++) {
        const [p1, p2] = finalPairings[i];

        const match = await tx.bracketMatch.create({
          data: {
            ...(stageBracket?.id
              ? { bracketId: stageBracket.id, bracketSide: BracketSide.WINNERS }
              : {}),
            swissRoundId: swissRound.id,
            stageId,
            matchFormat: ruleSet?.matchFormat ?? tournament.ruleSet?.matchFormat ?? null,
            round: nextRoundNumber,
            matchNumber: i + 1,
            playerOneRegistrationId: p1.registrationId,
            playerTwoRegistrationId: p2.registrationId,
            seedOne: stageSeedMap.get(p1.registrationId) ?? p1.registration?.seed ?? null,
            seedTwo: stageSeedMap.get(p2.registrationId) ?? p2.registration?.seed ?? null,
            status: MatchStatus.READY,
            playerOneScore: 0,
            playerTwoScore: 0,
          },
        });

        const pairing = await tx.pairingHistory.create({
          data: {
            stageId,
            playerOneId: p1.registrationId,
            playerTwoId: p2.registrationId,
            roundNumber: nextRoundNumber,
            winnerId: null,
          },
        });

        matchesData.push(match);
        pairingsData.push(pairing);
      }

      // Record the BYE in PairingHistory and update Standings
      let byePairing: any = null;
      if (byeStanding) {
        byePairing = await tx.pairingHistory.create({
          data: {
            stageId,
            playerOneId: byeStanding.registrationId,
            playerTwoId: null,
            roundNumber: nextRoundNumber,
            winnerId: byeStanding.registrationId,
            isBye: true,
            standingsProcessedAt: new Date(),
          },
        });

        const nextByePoints = this.pairingEngine.normalizePoints(
          (byeStanding.points ?? 0) + byePoints,
        );

        await tx.swissStanding.update({
          where: { id: byeStanding.id },
          data: {
            wins: byeStanding.wins + 1,
            points: nextByePoints,
            scoreGroup: nextByePoints,
          },
        });
      }

      return {
        swissRound,
        matches: matchesData,
        pairings: pairingsData,
        bye: byeStanding
          ? {
              participantId: byeStanding.registrationId,
              pointsAwarded: byePoints,
              pairing: byePairing,
            }
          : null,
      };
    });

    if ((this.cacheService as any)?.invalidateStage) {
      await (this.cacheService as any).invalidateStage(tournamentId, result.swissRound.stageId).catch(() => {});
      await (this.cacheService as any).invalidateTournamentSummary?.(tournamentId)?.catch?.(() => {});
    } else {
      await this.cacheService?.invalidateTournament?.(tournamentId)?.catch?.(() => {});
    }
    return result;
  }

  async listRounds(tournamentId: string, stageIdParam?: string) {
    const { stage: swissStage } = await this.resolveSwissContext(
      this.prisma,
      tournamentId,
      stageIdParam,
    );

    if (!swissStage) {
      return [];
    }

    return this.prisma.swissRound.findMany({
      where: { stageId: swissStage.id },
      orderBy: { roundNumber: 'asc' },
      include: { matches: true },
    });
  }

  async getStandings(tournamentId: string, stageIdParam?: string) {
    const { stage: swissStage } = await this.resolveSwissContext(
      this.prisma,
      tournamentId,
      stageIdParam,
    );

    if (!swissStage) {
      return [];
    }

    const stageId = swissStage.id;
    const key = CacheKeys.getStandingsKey(tournamentId, stageId);
    const ttl = this.configService?.get?.<number>('app.cache.ttl.standings', 300) ?? 300;

    const fetchStandings = async () =>
      this.prisma.swissStanding.findMany({
        where: { stageId },
        orderBy: [
          { points: 'desc' },
          { wins: 'desc' },
          { currentRank: 'asc' },
        ],
        include: {
          registration: {
            include: {
              playerProfile: true,
            },
          },
        },
      });

    if (this.cacheService?.wrap) {
      return this.cacheService.wrap(key, ttl, fetchStandings);
    }
    return fetchStandings();
  }

  async finalizeStage(tournamentId: string, userId: string, stageIdParam?: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      // 1. Fetch tournament, ruleset, and stage
      const { tournament, stage } = await this.resolveSwissContext(
        tx,
        tournamentId,
        stageIdParam,
      );

      if (tournament.organizerProfileId) {
        const organizer = await tx.organizerProfile.findUnique({
          where: { id: tournament.organizerProfileId },
        });
        if (!organizer || organizer.userId !== userId) {
          throw new ForbiddenException('Only the tournament organizer can perform this action.');
        }
      } else {
        throw new ForbiddenException('Only the tournament organizer can perform this action.');
      }

      if (!stage) {
        throw new NotFoundException('Swiss stage not found.');
      }

      // If stage already completed, throw error (prevent finalizing twice)
      if (stage.status === TournamentStatus.COMPLETED) {
        throw new BadRequestException('This Swiss stage is already completed.');
      }

      const ruleSet = (stage as any).ruleSet ?? tournament.ruleSet;
      if (!ruleSet) {
        throw new BadRequestException('Tournament rule set is missing.');
      }

      // Check configured rounds
      const configuredRounds = ruleSet.swissRounds;
      if (!configuredRounds || configuredRounds < 1) {
        throw new BadRequestException('Configured Swiss rounds count is missing or invalid.');
      }

      // Fetch all SwissRound records for the stage
      const rounds = await tx.swissRound.findMany({
        where: { stageId: stage.id },
        orderBy: { roundNumber: 'asc' },
      });

      if (rounds.length < configuredRounds) {
        throw new BadRequestException(
          `Cannot finalize tournament. All configured Swiss rounds (${configuredRounds}) must be completed first. Current rounds created: ${rounds.length}.`
        );
      }

      // Verify every required round 1..configuredRounds exists and prior rounds were not skipped
      const requiredRounds: any[] = [];
      for (let r = 1; r <= configuredRounds; r++) {
        const roundRecord = rounds.find((sr) => sr.roundNumber === r);
        if (!roundRecord) {
          throw new BadRequestException(`Configured Swiss Round ${r} has not been generated.`);
        }
        if (r < configuredRounds && roundRecord.status === SwissRoundStatus.PENDING) {
          throw new BadRequestException(
            `Cannot finalize Swiss stage. Round ${r} is still PENDING and must be completed first.`,
          );
        }
        requiredRounds.push(roundRecord);
      }

      const finalRound = requiredRounds[requiredRounds.length - 1];
      const requiredRoundIds = requiredRounds.map((r) => r.id);

      // Fetch all matches across required Swiss rounds to ensure every required match is completed
      const requiredRoundMatches = await tx.bracketMatch.findMany({
        where: { swissRoundId: { in: requiredRoundIds } },
      });

      const finalRoundMatches = requiredRoundMatches.filter(
        (m: any) => !m.swissRoundId || m.swissRoundId === finalRound.id,
      );

      if (finalRoundMatches.length === 0) {
        throw new BadRequestException('No matches found in the final Swiss round.');
      }

      const unfinishedMatches = requiredRoundMatches.filter(
        (m: any) => m.status !== MatchStatus.COMPLETED && m.status !== MatchStatus.BYE,
      );
      if (unfinishedMatches.length > 0) {
        throw new BadRequestException(
          'Cannot finalize tournament. Unfinished matches exist in the Swiss round(s).'
        );
      }

      // Verify no non-BYE pairing in rounds 1..configuredRounds has unprocessed standings
      if (tx.pairingHistory?.findMany) {
        const stagePairings =
          (await tx.pairingHistory
            .findMany({
              where: { stageId: stage.id },
            })
            .catch(() => [])) || [];
        const unprocessed = stagePairings.filter(
          (p: any) =>
            !p.isBye &&
            p.roundNumber <= configuredRounds &&
            p.standingsProcessedAt === null,
        );
        if (unprocessed.length > 0) {
          throw new BadRequestException(
            'Cannot finalize Swiss stage. Standings have not been processed for all completed matches.',
          );
        }
      }

      // Validate standings strictly against participants assigned to this Swiss stage
      const {
        participants: expectedStageParticipants,
        usedStageParticipants,
        stageSeedMap,
      } = await this.resolveStageParticipantPool(tx, tournamentId, stage);

      if (expectedStageParticipants.length < 2) {
        throw new BadRequestException(
          'Cannot finalize Swiss stage. At least two assigned participants are required.',
        );
      }

      const standings = await tx.swissStanding.findMany({
        where: { stageId: stage.id },
      });

      if (standings.length === 0) {
        throw new BadRequestException('Cannot finalize Swiss stage. Standings are unavailable.');
      }

      const expectedParticipantIds = new Set(expectedStageParticipants.map((reg: any) => reg.id));

      for (const s of standings) {
        if (!expectedParticipantIds.has(s.registrationId)) {
          throw new BadRequestException(
            `Cannot finalize Swiss stage. Standings contain participant ${s.registrationId} not assigned to stage "${stage.name || stage.id}".`,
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
          !Number.isFinite(s.draws)
        ) {
          throw new BadRequestException(
            `Cannot finalize Swiss stage. Standings contain invalid score data for participant ${s.registrationId}.`,
          );
        }
      }

      if (standings.length !== expectedStageParticipants.length) {
        throw new BadRequestException(
          usedStageParticipants
            ? `Cannot finalize Swiss stage. Standings count (${standings.length}) does not match stage participant count (${expectedStageParticipants.length}).`
            : `Cannot finalize tournament. Standings count (${standings.length}) does not match approved registration count (${expectedStageParticipants.length}).`
        );
      }

      const registrationIdsWithStandings = new Set(standings.map((s) => s.registrationId));
      for (const reg of expectedStageParticipants) {
        if (!registrationIdsWithStandings.has(reg.id)) {
          throw new BadRequestException(
            `Cannot finalize tournament. Standings are missing for stage participant ${reg.id}.`
          );
        }
      }

      // Step 2: Execute one final Swiss tie-break recalculation
      await this.swissTieBreakerService.calculateAndPersistTieBreakers(stage.id, tx);

      // Step 3: Recalculate the final ranking using specified priority
      const allStandings = await tx.swissStanding.findMany({
        where: { stageId: stage.id },
        include: { registration: true },
      });

      allStandings.sort((a, b) => {
        // Priority 1: Higher points
        if (b.points !== a.points) {
          return b.points - a.points;
        }
        // Priority 2: Higher Buchholz
        if (b.buchholz !== a.buchholz) {
          return b.buchholz - a.buchholz;
        }
        // Priority 3: Higher Median Buchholz
        if (b.medianBuchholz !== a.medianBuchholz) {
          return b.medianBuchholz - a.medianBuchholz;
        }
        // Priority 4: Higher Sonneborn-Berger
        if (b.sonnebornBerger !== a.sonnebornBerger) {
          return b.sonnebornBerger - a.sonnebornBerger;
        }
        // Priority 5: Higher wins
        if (b.wins !== a.wins) {
          return b.wins - a.wins;
        }
        // Priority 6: Stage/Registration seed (lower seed value = higher rank)
        const rawSeedA = stageSeedMap.get(a.registrationId) ?? a.registration?.seed;
        const rawSeedB = stageSeedMap.get(b.registrationId) ?? b.registration?.seed;
        const seedA = rawSeedA !== null && rawSeedA !== undefined ? rawSeedA : Infinity;
        const seedB = rawSeedB !== null && rawSeedB !== undefined ? rawSeedB : Infinity;
        if (seedA !== seedB) {
          return seedA - seedB;
        }
        // Priority 7: Ultimate fallback: Deterministic UUID string comparison
        return (a.registration?.id ?? a.registrationId).localeCompare(b.registration?.id ?? b.registrationId);
      });

      // Step 4: Persist final placements
      for (let i = 0; i < allStandings.length; i++) {
        const placement = i + 1;
        await tx.swissStanding.update({
          where: { id: allStandings[i].id },
          data: {
            currentRank: placement,
          },
        });
      }

      // Step 5: Assign tournament champion only when no subsequent stage remains
      const championId = allStandings[0].registrationId;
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

      // Step 6: Mark stage as COMPLETED
      await tx.tournamentStage.update({
        where: { id: stage.id },
        data: {
          status: TournamentStatus.COMPLETED,
        },
      });

      // Update final round's status and completedAt
      await tx.swissRound.update({
        where: { id: finalRound.id },
        data: {
          status: SwissRoundStatus.COMPLETED,
          completedAt: new Date(),
        },
      });

      return {
        message: 'Swiss tournament finalized successfully.',
        stageId: stage.id,
        championRegistrationId: championId,
        standings: allStandings.map((s, idx) => ({
          rank: idx + 1,
          registrationId: s.registrationId,
          points: s.points,
          wins: s.wins,
          losses: s.losses,
          draws: s.draws,
          buchholz: s.buchholz,
          medianBuchholz: s.medianBuchholz,
          sonnebornBerger: s.sonnebornBerger,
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
