import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { TournamentStatus, TournamentFormat, MatchStatus, StageParticipantSource, StageParticipantStatus } from '@prisma/client';
import { SwissTieBreakerService } from './swiss-tiebreaker.service';

@Injectable()
export class SwissStandingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly swissTieBreakerService: SwissTieBreakerService,
  ) {}

  private async getAssignedStageParticipants(stageId: string, client: any): Promise<{
    rows: any[];
    seedMap: Map<string, number>;
  }> {
    if (!client?.tournamentStageParticipant?.findMany) {
      return { rows: [], seedMap: new Map() };
    }
    const rows =
      (await client.tournamentStageParticipant
        .findMany({
          where: {
            stageId,
            status: { in: [StageParticipantStatus.ACTIVE, StageParticipantStatus.QUALIFIED] },
          },
          include: { registration: true },
          orderBy: [{ seed: 'asc' }, { sourceRank: 'asc' }, { createdAt: 'asc' }],
        })
        .catch(() => [])) || [];

    const seedMap = new Map<string, number>();
    for (const row of rows) {
      if (row?.registrationId && row.seed !== null && row.seed !== undefined) {
        seedMap.set(row.registrationId, row.seed);
      }
    }
    return { rows, seedMap };
  }

  /**
   * Centralized lock validation: Checks if the stage is completed.
   * If the stage is completed, all write operations must be rejected.
   */
  async assertStageActive(stageId: string, tx?: any): Promise<void> {
    const client = tx || this.prisma;
    const stage = await client.tournamentStage.findUnique({
      where: { id: stageId },
    });
    if (!stage) {
      throw new NotFoundException(`Tournament stage with ID ${stageId} not found`);
    }
    if (stage.status === TournamentStatus.COMPLETED) {
      throw new BadRequestException('This Swiss stage is completed and is now read-only.');
    }
  }

  /**
   * Updates Swiss standings for the participants of a completed match.
   * Executes inside the provided transaction client.
   */
  async updateStandings(tx: any, matchId: string): Promise<void> {
    const client = tx || this.prisma;

    // 1. Fetch match and its Swiss context
    const match = await client.bracketMatch.findUnique({
      where: { id: matchId },
      include: {
        swissRound: {
          include: {
            stage: {
              include: {
                ruleSet: true,
                tournament: {
                  include: {
                    ruleSet: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!match) {
      throw new NotFoundException(`Match with ID ${matchId} not found`);
    }

    const swissRound = match.swissRound;
    if (!swissRound) {
      throw new BadRequestException('Standing updates are only supported for Swiss matches.');
    }

    const stage = swissRound.stage;
    const tournament = stage.tournament;

    // 1.5. Centralized lock validation
    await this.assertStageActive(stage.id, client);

    // 2. Perform validations
    if (
      stage.format !== TournamentFormat.SWISS &&
      tournament.format !== TournamentFormat.SWISS
    ) {
      throw new BadRequestException('Tournament format must be SWISS.');
    }

    if (tournament.status === TournamentStatus.COMPLETED) {
      throw new BadRequestException('Cannot update standings for a completed tournament.');
    }

    if (tournament.status === TournamentStatus.ARCHIVED) {
      throw new BadRequestException('Cannot update standings for an archived tournament.');
    }

    const ruleSet = stage.ruleSet ?? tournament.ruleSet;
    if (!ruleSet) {
      throw new BadRequestException('Tournament rule set configuration is missing.');
    }

    const p1Id = match.playerOneRegistrationId;
    const p2Id = match.playerTwoRegistrationId;
    if (!p1Id || !p2Id) {
      throw new BadRequestException('Match is missing participant registrations.');
    }

    // 3. Duplicate / Idempotency protection & lookup pairing history
    const pairing = await client.pairingHistory.findFirst({
      where: {
        stageId: stage.id,
        roundNumber: swissRound.roundNumber,
        OR: [
          { playerOneId: p1Id, playerTwoId: p2Id },
          { playerOneId: p2Id, playerTwoId: p1Id },
        ],
      },
    });

    if (!pairing) {
      throw new BadRequestException(`Missing PairingHistory for the pairing in round ${swissRound.roundNumber}.`);
    }

    if (pairing.standingsProcessedAt !== null) {
      throw new BadRequestException('Standings for this match have already been updated (duplicate update protection).');
    }

    // 4. Validate Draw configuration
    const hasExplicitWinner =
      match.winnerRegistrationId === p1Id || match.winnerRegistrationId === p2Id;
    const isNonWinOutcome =
      match.outcomeType === 'DRAW' ||
      match.outcomeType === 'TIE' ||
      match.outcomeType === 'NO_RESULT';
    const isDraw = !hasExplicitWinner && (isNonWinOutcome || match.playerOneScore === match.playerTwoScore);
    if (isDraw && !ruleSet.allowDraws && match.outcomeType !== 'TIE' && match.outcomeType !== 'NO_RESULT') {
      throw new BadRequestException('Match ended in a draw, but draws are disabled in ruleset.');
    }

    // 5. Retrieve SwissStanding records
    const standing1 = await client.swissStanding.findUnique({
      where: {
        stageId_registrationId: {
          stageId: stage.id,
          registrationId: p1Id,
        },
      },
    });

    const standing2 = await client.swissStanding.findUnique({
      where: {
        stageId_registrationId: {
          stageId: stage.id,
          registrationId: p2Id,
        },
      },
    });

    if (!standing1 || !standing2) {
      throw new BadRequestException('One or both participants are missing SwissStanding records.');
    }

    // 6. Calculate scoring deltas
    const winPoints = ruleSet.swissWinPoints ?? 1.0;
    const drawPoints = ruleSet.swissDrawPoints ?? 0.5;
    const lossPoints = ruleSet.swissLossPoints ?? 0.0;

    let p1WinsDelta = 0;
    let p1LossesDelta = 0;
    let p1DrawsDelta = 0;
    let p1PointsDelta = 0;

    let p2WinsDelta = 0;
    let p2LossesDelta = 0;
    let p2DrawsDelta = 0;
    let p2PointsDelta = 0;

    let newWinnerId: string;

    if (isDraw) {
      p1DrawsDelta = 1;
      p1PointsDelta = drawPoints;

      p2DrawsDelta = 1;
      p2PointsDelta = drawPoints;

      newWinnerId = '00000000-0000-0000-0000-000000000000'; // Draw UUID placeholder
    } else {
      const p1Won = match.winnerRegistrationId === p1Id || match.playerOneScore > match.playerTwoScore;
      if (p1Won) {
        p1WinsDelta = 1;
        p1PointsDelta = winPoints;

        p2LossesDelta = 1;
        p2PointsDelta = lossPoints;

        newWinnerId = p1Id;
      } else {
        p2WinsDelta = 1;
        p2PointsDelta = winPoints;

        p1LossesDelta = 1;
        p1PointsDelta = lossPoints;

        newWinnerId = p2Id;
      }
    }

    // 7. Persist updated standings
    const newP1Points = standing1.points + p1PointsDelta;
    const newP2Points = standing2.points + p2PointsDelta;

    await client.swissStanding.update({
      where: { id: standing1.id },
      data: {
        wins: standing1.wins + p1WinsDelta,
        losses: standing1.losses + p1LossesDelta,
        draws: standing1.draws + p1DrawsDelta,
        points: newP1Points,
        scoreGroup: newP1Points,
      },
    });

    await client.swissStanding.update({
      where: { id: standing2.id },
      data: {
        wins: standing2.wins + p2WinsDelta,
        losses: standing2.losses + p2LossesDelta,
        draws: standing2.draws + p2DrawsDelta,
        points: newP2Points,
        scoreGroup: newP2Points,
      },
    });

    // 8. Record result in PairingHistory
    await client.pairingHistory.update({
      where: { id: pairing.id },
      data: {
        winnerId: newWinnerId,
        standingsProcessedAt: new Date(),
      },
    });

    // 8.5. Calculate and persist tie-breakers for all stage participants inside the transaction
    await this.swissTieBreakerService.calculateAndPersistTieBreakers(stage.id, client);

    // 9. Recalculate Swiss ranks deterministically for all stage participants
    const { seedMap: stageSeedMap } = await this.getAssignedStageParticipants(stage.id, client);
    const allStandings = await client.swissStanding.findMany({
      where: { stageId: stage.id },
      include: {
        registration: true,
      },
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

    for (let i = 0; i < allStandings.length; i++) {
      const rank = i + 1;
      await client.swissStanding.update({
        where: { id: allStandings[i].id },
        data: {
          currentRank: rank,
        },
      });
    }
  }

  /**
   * Reverts Swiss standings for a match that is being reset/reverted.
   * Clears the pairing's standingsProcessedAt and winnerId markers, then
   * idempotently recalculates all participant standings from persisted completed matches and BYEs.
   */
  async revertStandings(tx: any, matchId: string): Promise<void> {
    const client = tx || this.prisma;

    // 1. Fetch match and its Swiss context
    const match = await client.bracketMatch.findUnique({
      where: { id: matchId },
      include: {
        swissRound: {
          include: {
            stage: true,
          },
        },
      },
    });

    if (!match || !match.swissRound) {
      // Not a Swiss match, skip
      return;
    }

    const stage = match.swissRound.stage;
    if (!stage) {
      return;
    }

    await this.assertStageActive(stage.id, client);

    const p1Id = match.playerOneRegistrationId;
    const p2Id = match.playerTwoRegistrationId;

    if (p1Id && p2Id) {
      const pairing = await client.pairingHistory.findFirst({
        where: {
          stageId: stage.id,
          roundNumber: match.swissRound.roundNumber,
          OR: [
            { playerOneId: p1Id, playerTwoId: p2Id },
            { playerOneId: p2Id, playerTwoId: p1Id },
          ],
        },
      });

      if (pairing) {
        await client.pairingHistory.update({
          where: { id: pairing.id },
          data: {
            winnerId: null,
            standingsProcessedAt: null,
          },
        });
      }
    }

    // Authoritative full stage recalculation from persisted completed/BYE matches
    await this.recalculateStageStandings(stage.id, client);
  }

  /**
   * Authoritatively recalculates all Swiss standings for a tournament stage from scratch.
   * Derives wins, losses, draws, points, scoreGroup, tie-breakers, and ranks strictly
   * from persisted COMPLETED matches and BYEs.
   * Fully idempotent, transaction-safe, and duplicate-safe.
   */
  async recalculateStageStandings(stageId: string, tx?: any): Promise<void> {
    const client = tx || this.prisma;

    // 1. Fetch stage with approved registrations and ruleSet
    const stage = await client.tournamentStage.findUnique({
      where: { id: stageId },
      include: {
        ruleSet: true,
        tournament: {
          include: {
            registrations: {
              where: { status: 'APPROVED' },
            },
            ruleSet: true,
          },
        },
      },
    });

    if (!stage) {
      throw new NotFoundException(`Tournament stage with ID ${stageId} not found.`);
    }

    const ruleSet = stage.ruleSet ?? stage.tournament.ruleSet;
    if (!ruleSet) {
      throw new BadRequestException('Tournament rule set is missing.');
    }

    const winPoints = ruleSet.swissWinPoints ?? 1.0;
    const drawPoints = ruleSet.swissDrawPoints ?? 0.5;
    const lossPoints = ruleSet.swissLossPoints ?? 0.0;
    const byePoints = ruleSet.swissByePoints ?? 1.0;
    const allowDraws = ruleSet.allowDraws ?? false;

    // 2. Initialize zeroed map strictly for this stage's participants (assigned stage qualifiers when present, otherwise approved tournament registrations)
    const { rows: stageParticipants, seedMap: stageSeedMap } = await this.getAssignedStageParticipants(stageId, client);
    if (stageParticipants.length === 0 && stage.participantSource === StageParticipantSource.PREVIOUS_STAGE) {
      throw new BadRequestException(
        `Stage "${stage.name || stageId}" has no assigned participants from the previous stage.`,
      );
    }

    const standingsMap = new Map<string, {
      wins: number;
      losses: number;
      draws: number;
      points: number;
    }>();

    if (stageParticipants.length > 0) {
      const approvedById = new Map<string, any>(
        (stage.tournament?.registrations || []).map((r: any) => [r.id, r]),
      );
      const assignedIds: string[] = [];
      for (const sp of stageParticipants) {
        const reg = sp.registration || approvedById.get(sp.registrationId);
        if (reg && reg.status && reg.status !== 'APPROVED') {
          continue;
        }
        standingsMap.set(sp.registrationId, {
          wins: 0,
          losses: 0,
          draws: 0,
          points: 0.0,
        });
        assignedIds.push(sp.registrationId);
      }

      if (assignedIds.length > 0 && client.swissStanding?.deleteMany) {
        await client.swissStanding
          .deleteMany({
            where: {
              stageId,
              registrationId: { notIn: assignedIds },
            },
          })
          .catch(() => {});
      }
    } else {
      for (const reg of stage.tournament.registrations) {
        standingsMap.set(reg.id, {
          wins: 0,
          losses: 0,
          draws: 0,
          points: 0.0,
        });
      }
    }

    // 3. Process all COMPLETED matches for this Swiss stage
    const completedMatches = await client.bracketMatch.findMany({
      where: {
        swissRound: { stageId },
        status: MatchStatus.COMPLETED,
      },
    });

    for (const match of completedMatches) {
      const p1Id = match.playerOneRegistrationId;
      const p2Id = match.playerTwoRegistrationId;
      if (!p1Id || !p2Id) continue;

      const s1 = standingsMap.get(p1Id);
      const s2 = standingsMap.get(p2Id);
      if (!s1 || !s2) continue;

      const hasExplicitWinner =
        match.winnerRegistrationId === p1Id || match.winnerRegistrationId === p2Id;
      const isNonWinOutcome =
        match.outcomeType === 'DRAW' ||
        match.outcomeType === 'TIE' ||
        match.outcomeType === 'NO_RESULT';
      const isDraw =
        !hasExplicitWinner &&
        (isNonWinOutcome || (allowDraws && match.playerOneScore === match.playerTwoScore));
      if (isDraw) {
        s1.draws += 1;
        s1.points += drawPoints;

        s2.draws += 1;
        s2.points += drawPoints;
      } else {
        const p1Won =
          match.winnerRegistrationId === p1Id ||
          (!hasExplicitWinner && match.playerOneScore > match.playerTwoScore);
        if (p1Won) {
          s1.wins += 1;
          s1.points += winPoints;

          s2.losses += 1;
          s2.points += lossPoints;
        } else {
          s2.wins += 1;
          s2.points += winPoints;

          s1.losses += 1;
          s1.points += lossPoints;
        }
      }
    }

    // 4. Process all BYEs in PairingHistory for this stage
    const byePairings = await client.pairingHistory.findMany({
      where: {
        stageId,
        isBye: true,
      },
    });

    for (const bye of byePairings) {
      const pId = bye.playerOneId;
      if (pId && standingsMap.has(pId)) {
        const s = standingsMap.get(pId)!;
        s.wins += 1;
        s.points += byePoints;
      }
    }

    // 5. Update SwissStanding records for each participant
    for (const [regId, data] of standingsMap.entries()) {
      await client.swissStanding.upsert({
        where: {
          stageId_registrationId: {
            stageId,
            registrationId: regId,
          },
        },
        create: {
          stageId,
          registrationId: regId,
          wins: data.wins,
          losses: data.losses,
          draws: data.draws,
          points: data.points,
          scoreGroup: data.points,
          currentRank: 1,
        },
        update: {
          wins: data.wins,
          losses: data.losses,
          draws: data.draws,
          points: data.points,
          scoreGroup: data.points,
        },
      });
    }

    // 6. Recalculate and persist tie-breakers inside the transaction
    await this.swissTieBreakerService.calculateAndPersistTieBreakers(stage.id, client);

    // 7. Recalculate deterministic Swiss ranks
    const allStandings = await client.swissStanding.findMany({
      where: { stageId },
      include: {
        registration: true,
      },
    });

    allStandings.sort((a: any, b: any) => {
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

    for (let i = 0; i < allStandings.length; i++) {
      const rank = i + 1;
      await client.swissStanding.update({
        where: { id: allStandings[i].id },
        data: {
          currentRank: rank,
        },
      });
    }
  }

  /**
   * Retrieves standings for a Swiss tournament stage.
   */
  async calculateStandings(tournamentId: string, stageId?: string): Promise<any[]> {
    let stage: any = null;
    if (stageId) {
      stage = await this.prisma.tournamentStage.findFirst({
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
    } else {
      const stages = this.prisma.tournamentStage?.findMany
        ? await this.prisma.tournamentStage.findMany({
            where: {
              tournamentId,
              format: TournamentFormat.SWISS,
            },
            orderBy: { order: 'asc' },
          })
        : [];
      if (stages.length > 1) {
        throw new BadRequestException(
          'Tournament has multiple SWISS stages; stageId is required.',
        );
      }
      stage =
        stages[0] ||
        (!this.prisma.tournamentStage?.findMany
          ? await this.prisma.tournamentStage.findFirst({
              where: {
                tournamentId,
                format: TournamentFormat.SWISS,
              },
            })
          : null);
    }

    if (!stage) return [];
    return this.prisma.swissStanding.findMany({
      where: { stageId: stage.id },
      orderBy: [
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
  }
}
