import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { TournamentFormat } from '@prisma/client';

/**
 * ============================================================================
 * ARCHITECTURAL SPECIFICATION: SWISS TIE-BREAK CALCULATION LIFECYCLE
 * ============================================================================
 * This service implements the calculation and persistence of core Swiss tie-breaks:
 * 1. Buchholz Score
 * 2. Median Buchholz Score
 * 3. Sonneborn-Berger Score
 * 
 * --- LIFECYCLE TIMING & DATA STATE DEFINITIONS ---
 * To eliminate ambiguity, the tie-break calculations operate under a dual-phase 
 * lifecycle strategy:
 * 
 * A) DURING AN ACTIVE SWISS TOURNAMENT (InProgress Status):
 *    - All tie-break calculators evaluate opponent metrics using each opponent's 
 *      CURRENT (live, dynamic) tournament points at that exact point in time.
 *    - Buchholz is computed using the sum of opponents' current points.
 *    - Median Buchholz is derived from those active Buchholz inputs.
 *    - Sonneborn-Berger uses opponent points at their current value.
 *    - Rationale: This delivers real-time standings and visual rankings inside 
 *      the active bracket dashboard, keeping the leaderboard accurate and current.
 * 
 * B) AFTER SWISS TOURNAMENT COMPLETION (Completed Status):
 *    - A final, definitive recalculation of all tie-break metrics is triggered
 *      by the orchestrating completion service.
 *    - The calculations utilize the FINAL, static tournament scores of every opponent.
 *    - Upon transaction commit, these computed tie-break values are frozen and 
 *      persisted as the official, immutable tie-break values of the tournament.
 * ============================================================================
 */
@Injectable()
export class SwissTieBreakerService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Modular Buchholz calculator
   * Definition: Sum of every opponent's tournament points.
   * - During Active Tournament: Uses opponents' CURRENT points.
   * - Upon Completion: Uses opponents' FINAL tournament points.
   */
  calculateBuchholz(opponentsPoints: number[]): number {
    return opponentsPoints.reduce((sum, p) => sum + p, 0);
  }

  /**
   * Modular Median Buchholz calculator
   * Definition: Sum of opponent scores after removing the highest and lowest scores.
   * If opponents count < 3, falls back to standard Buchholz.
   * - During Active Tournament: Uses opponents' CURRENT points.
   * - Upon Completion: Uses opponents' FINAL tournament points.
   */
  calculateMedianBuchholz(opponentsPoints: number[], buchholz: number): number {
    if (opponentsPoints.length < 3) {
      return buchholz;
    }
    const sorted = [...opponentsPoints].sort((a, b) => a - b);
    sorted.shift(); // Remove the lowest opponent score
    sorted.pop();   // Remove the highest opponent score
    return sorted.reduce((sum, p) => sum + p, 0);
  }

  /**
   * Modular Sonneborn-Berger calculator
   * Definition: Sum of opponents' points for victories, plus half points for draws.
   * - During Active Tournament: Uses opponents' CURRENT points.
   * - Upon Completion: Uses opponents' FINAL tournament points.
   */
  calculateSonnebornBerger(results: { opponentPoints: number; outcome: 'win' | 'draw' | 'loss' }[]): number {
    let sbScore = 0;
    for (const res of results) {
      if (res.outcome === 'win') {
        sbScore += res.opponentPoints;
      } else if (res.outcome === 'draw') {
        sbScore += 0.5 * res.opponentPoints;
      }
    }
    return sbScore;
  }

  /**
   * Main entry point to calculate and persist tiebreakers inside a transaction.
   * Operates either with live current opponent points (active tournament) or
   * final opponent points (re-triggered upon tournament completion).
   */
  async calculateAndPersistTieBreakers(stageId: string, tx?: any): Promise<void> {
    const client = tx || this.prisma;

    // 1. Fetch all standings in the stage
    const standings = await client.swissStanding.findMany({
      where: { stageId },
    });

    if (standings.length === 0) {
      return;
    }

    const standingMap = new Map<string, any>(standings.map(s => [s.registrationId, s]));

    // 2. Fetch all pairings in the stage
    const pairings = await client.pairingHistory.findMany({
      where: { stageId },
    });

    const pairingsByPlayer = new Map<string, any[]>();
    for (const p of pairings) {
      if (p.playerOneId) {
        if (!pairingsByPlayer.has(p.playerOneId)) pairingsByPlayer.set(p.playerOneId, []);
        pairingsByPlayer.get(p.playerOneId)!.push(p);
      }
      if (p.playerTwoId) {
        if (!pairingsByPlayer.has(p.playerTwoId)) pairingsByPlayer.set(p.playerTwoId, []);
        pairingsByPlayer.get(p.playerTwoId)!.push(p);
      }
    }

    // 3. Calculate tie-breakers for each participant
    for (const standing of standings) {
      const playerId = standing.registrationId;
      const playerPairings = pairingsByPlayer.get(playerId) || [];

      const opponentsPoints: number[] = [];
      const sbResults: { opponentPoints: number; outcome: 'win' | 'draw' | 'loss' }[] = [];

      for (const p of playerPairings) {
        if (p.isBye) {
          continue; // Ignore BYEs
        }

        // Only pairings with completed results and processed standings contribute to tie-breakers
        if (!p.winnerId || p.standingsProcessedAt === null) {
          continue;
        }

        const opponentId = p.playerOneId === playerId ? p.playerTwoId : p.playerOneId;
        if (!opponentId) {
          continue; // Ignore missing opponents
        }

        const opponentStanding = standingMap.get(opponentId);
        if (!opponentStanding) {
          continue; // Ignore missing opponents
        }

        const opponentPoints = opponentStanding.points;
        opponentsPoints.push(opponentPoints);

        let outcome: 'win' | 'draw' | 'loss' = 'loss';
        if (p.winnerId === playerId) {
          outcome = 'win';
        } else if (p.winnerId === '00000000-0000-0000-0000-000000000000') {
          outcome = 'draw';
        }

        sbResults.push({ opponentPoints, outcome });
      }

      // Compute individual scores using modular helper functions
      const buchholz = this.calculateBuchholz(opponentsPoints);
      const medianBuchholz = this.calculateMedianBuchholz(opponentsPoints, buchholz);
      const sonnebornBerger = this.calculateSonnebornBerger(sbResults);

      // Persist the calculated values to the SwissStanding record inside the transaction
      await client.swissStanding.update({
        where: { id: standing.id },
        data: {
          buchholz,
          medianBuchholz,
          sonnebornBerger,
        },
      });
    }
  }

  // Preserve public API with optional stageId isolation
  async calculateTieBreakers(tournamentId: string, stageId?: string): Promise<any[]> {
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

    // Standard calculation and persist
    await this.calculateAndPersistTieBreakers(stage.id);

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

