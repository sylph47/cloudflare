import { SwissRoundService } from '../src/modules/swiss/swiss-round.service';
import { SwissStandingsService } from '../src/modules/swiss/swiss-standings.service';
import { SwissTieBreakerService } from '../src/modules/swiss/swiss-tiebreaker.service';
import { SwissRoundStatus, TournamentStatus, TournamentFormat, MatchStatus, RegistrationStatus } from '@prisma/client';

function createMockRegistration(id: string, seed: number | null) {
  return {
    id,
    seed,
    createdAt: new Date(),
  };
}

function createMockStanding(id: string, stageId: string, regId: string, wins: number, losses: number, draws: number, points: number, seed: number | null) {
  return {
    id,
    stageId,
    registrationId: regId,
    wins,
    losses,
    draws,
    points,
    buchholz: 0.0,
    medianBuchholz: 0.0,
    sonnebornBerger: 0.0,
    currentRank: 1,
    scoreGroup: points,
    registration: createMockRegistration(regId, seed),
  };
}

function createMockMatch(id: string, swissRoundId: string, round: number, matchNumber: number, p1Id: string, p2Id: string, status: MatchStatus) {
  return {
    id,
    swissRoundId,
    round,
    matchNumber,
    playerOneRegistrationId: p1Id,
    playerTwoRegistrationId: p2Id,
    status,
    playerOneScore: status === MatchStatus.COMPLETED ? 2 : 0,
    playerTwoScore: status === MatchStatus.COMPLETED ? 1 : 0,
    winnerRegistrationId: status === MatchStatus.COMPLETED ? p1Id : null,
  };
}

async function runTests() {
  console.log('====================================================');
  console.log('STARTING SWISS TOURNAMENT FINALIZATION ENGINE TESTS');
  console.log('====================================================');

  const stageId = 'swiss-stage-uuid';
  const tournamentId = 'tournament-uuid';
  const organizerUserId = 'organizer-user-id';

  const mockRuleSet = {
    id: 'ruleset-uuid',
    swissRounds: 3,
    swissWinPoints: 1.0,
    swissDrawPoints: 0.5,
    swissLossPoints: 0.0,
    swissByePoints: 1.0,
    allowDraws: true,
  };

  const mockTournament = {
    id: tournamentId,
    organizerProfileId: 'organizer-profile-uuid',
    format: TournamentFormat.SWISS,
    status: TournamentStatus.LIVE,
    ruleSet: mockRuleSet,
  };

  const mockOrganizerProfile = {
    id: 'organizer-profile-uuid',
    userId: organizerUserId,
  };

  const mockStage = {
    id: stageId,
    tournamentId,
    name: 'Swiss Stage',
    order: 1,
    format: TournamentFormat.SWISS,
    status: TournamentStatus.LIVE,
  };

  // 1. Instantiating Services with Mock/Real interfaces
  const dummyPrisma: any = {};
  const tieBreakerService = new SwissTieBreakerService(dummyPrisma);
  const standingsService = new SwissStandingsService(dummyPrisma, tieBreakerService);
  const roundService = new SwissRoundService(dummyPrisma, standingsService, tieBreakerService);

  // Override tieBreakerService to mock calculation logic for easy predictability
  tieBreakerService.calculateAndPersistTieBreakers = async (stId: string, tx: any) => {
    // Simply set some dummy values for Buchholz, SB, etc., based on player id to simulate the recalculation
    const standingsList = await tx.swissStanding.findMany({ where: { stageId: stId } });
    for (const standing of standingsList) {
      if (standing.registrationId === 'player-1') {
        standing.buchholz = 4.0;
        standing.medianBuchholz = 4.0;
        standing.sonnebornBerger = 3.5;
      } else if (standing.registrationId === 'player-2') {
        standing.buchholz = 3.0;
        standing.medianBuchholz = 3.0;
        standing.sonnebornBerger = 2.5;
      } else {
        standing.buchholz = 1.0;
        standing.medianBuchholz = 1.0;
        standing.sonnebornBerger = 0.5;
      }
    }
  };

  // --- Scenario 1: Validation Checks ---
  console.log('\n[TEST 1] Validation: Aborts if unfinished matches exist in final round');
  try {
    const mockTx: any = {
      tournament: {
        findUnique: async () => mockTournament,
      },
      organizerProfile: {
        findUnique: async () => mockOrganizerProfile,
      },
      tournamentStage: {
        findFirst: async () => mockStage,
      },
      swissRound: {
        findMany: async () => [
          { id: 'round-1', stageId, roundNumber: 1, status: SwissRoundStatus.COMPLETED },
          { id: 'round-2', stageId, roundNumber: 2, status: SwissRoundStatus.COMPLETED },
          { id: 'round-3', stageId, roundNumber: 3, status: SwissRoundStatus.LIVE },
        ],
      },
      bracketMatch: {
        findMany: async () => [
          createMockMatch('match-1', 'round-3', 3, 1, 'player-1', 'player-2', MatchStatus.READY), // UNFINISHED!
        ],
      },
    };

    dummyPrisma.$transaction = async (cb: any) => cb(mockTx);
    await roundService.finalizeStage(tournamentId, organizerUserId);
    throw new Error('Test failed: Should have thrown BadRequestException due to unfinished matches');
  } catch (err: any) {
    if (err.message.includes('Unfinished matches exist')) {
      console.log('  ✓ Correctly rejected finalization due to unfinished matches.');
    } else {
      throw err;
    }
  }

  console.log('\n[TEST 2] Validation: Aborts if missing standings exist');
  try {
    const mockTx: any = {
      tournament: {
        findUnique: async () => mockTournament,
      },
      organizerProfile: {
        findUnique: async () => mockOrganizerProfile,
      },
      tournamentStage: {
        findFirst: async () => mockStage,
      },
      swissRound: {
        findMany: async () => [
          { id: 'round-1', stageId, roundNumber: 1, status: SwissRoundStatus.COMPLETED },
          { id: 'round-2', stageId, roundNumber: 2, status: SwissRoundStatus.COMPLETED },
          { id: 'round-3', stageId, roundNumber: 3, status: SwissRoundStatus.COMPLETED },
        ],
      },
      bracketMatch: {
        findMany: async () => [
          createMockMatch('match-1', 'round-3', 3, 1, 'player-1', 'player-2', MatchStatus.COMPLETED),
        ],
      },
      registration: {
        findMany: async () => [
          { id: 'player-1', status: RegistrationStatus.APPROVED },
          { id: 'player-2', status: RegistrationStatus.APPROVED },
          { id: 'player-3', status: RegistrationStatus.APPROVED }, // Missing standing!
        ],
      },
      swissStanding: {
        findMany: async () => [
          createMockStanding('st-1', stageId, 'player-1', 2, 1, 0, 2.0, 1),
          createMockStanding('st-2', stageId, 'player-2', 1, 2, 0, 1.0, 2),
        ],
      },
    };

    dummyPrisma.$transaction = async (cb: any) => cb(mockTx);
    await roundService.finalizeStage(tournamentId, organizerUserId);
    throw new Error('Test failed: Should have thrown BadRequestException due to missing standings');
  } catch (err: any) {
    if (err.message.includes('Standings count') || err.message.includes('Standings are missing')) {
      console.log('  ✓ Correctly rejected finalization due to missing standings.');
    } else {
      throw err;
    }
  }

  console.log('\n[TEST 3] Validation: Aborts if tournament/stage is already completed');
  try {
    const mockCompletedStage = { ...mockStage, status: TournamentStatus.COMPLETED };
    const mockTx: any = {
      tournament: {
        findUnique: async () => mockTournament,
      },
      organizerProfile: {
        findUnique: async () => mockOrganizerProfile,
      },
      tournamentStage: {
        findFirst: async () => mockCompletedStage,
      },
    };

    dummyPrisma.$transaction = async (cb: any) => cb(mockTx);
    await roundService.finalizeStage(tournamentId, organizerUserId);
    throw new Error('Test failed: Should have thrown BadRequestException when finalizing already completed stage');
  } catch (err: any) {
    if (err.message.includes('already completed')) {
      console.log('  ✓ Correctly rejected finalization on already completed stage.');
    } else {
      throw err;
    }
  }

  console.log('\n[TEST 4] Validation: Lock Mechanism rejects write operations on completed stage');
  try {
    const mockTx: any = {
      tournamentStage: {
        findUnique: async () => ({ ...mockStage, status: TournamentStatus.COMPLETED }),
      },
    };
    dummyPrisma.tournamentStage = mockTx.tournamentStage;
    await standingsService.assertStageActive(stageId, dummyPrisma);
    throw new Error('Test failed: Should have thrown BadRequestException on assertStageActive');
  } catch (err: any) {
    if (err.message.includes('Swiss stage is completed')) {
      console.log('  ✓ Centralized lock mechanism correctly rejected write operation.');
    } else {
      throw err;
    }
  }

  // --- Scenario 2: Scale Verification (4, 8, 16, 32, 64 players) ---

  const scales = [4, 8, 16, 32, 64];

  for (const scale of scales) {
    console.log(`\n--- Scale Testing: ${scale} Players ---`);

    const playersList: any[] = [];
    const mockStandings: any[] = [];
    for (let i = 1; i <= scale; i++) {
      const pid = `player-${i}`;
      playersList.push({ id: pid, status: RegistrationStatus.APPROVED, seed: i });
      // Points distributed deterministically: player-1 gets highest points, etc.
      const points = scale - i;
      mockStandings.push(createMockStanding(`st-${pid}`, stageId, pid, points, 0, 0, points, i));
    }

    const mockTx: any = {
      tournament: {
        findUnique: async () => mockTournament,
        update: async ({ where, data }: any) => {
          console.log(`    [Prisma update] Tournament status updated to: ${data.status}, Champion: ${data.championRegistrationId}`);
        },
      },
      organizerProfile: {
        findUnique: async () => mockOrganizerProfile,
      },
      tournamentStage: {
        findFirst: async () => mockStage,
        update: async ({ where, data }: any) => {
          console.log(`    [Prisma update] Stage status updated to: ${data.status}`);
        },
      },
      swissRound: {
        findMany: async () => [
          { id: 'round-1', stageId, roundNumber: 1, status: SwissRoundStatus.COMPLETED },
          { id: 'round-2', stageId, roundNumber: 2, status: SwissRoundStatus.COMPLETED },
          { id: 'round-3', stageId, roundNumber: 3, status: SwissRoundStatus.COMPLETED },
        ],
        update: async ({ where, data }: any) => {
          console.log(`    [Prisma update] Final Swiss round status updated to: ${data.status}, completedAt: ${data.completedAt !== undefined}`);
        },
      },
      bracketMatch: {
        findMany: async () => [
          createMockMatch('match-1', 'round-3', 3, 1, 'player-1', 'player-2', MatchStatus.COMPLETED),
        ],
      },
      registration: {
        findMany: async () => playersList,
      },
      swissStanding: {
        findMany: async () => mockStandings,
        update: async ({ where, data }: any) => {
          const s = mockStandings.find(st => st.id === where.id);
          if (s) {
            s.currentRank = data.currentRank;
          }
        },
      },
    };

    dummyPrisma.$transaction = async (cb: any) => cb(mockTx);
    const result = await roundService.finalizeStage(tournamentId, organizerUserId);

    console.log(`  ✓ Scale of ${scale} players finalized successfully.`);
    console.log(`  ✓ Champion Registration ID: ${result.championRegistrationId}`);
    if (result.championRegistrationId !== 'player-1') {
      throw new Error(`[FAIL] Expected player-1 to be the champion, but got ${result.championRegistrationId}`);
    }

    // Verify placements are 1 to N
    const sortedRanks = result.standings.map((s: any) => s.rank);
    const expectedRanks = Array.from({ length: scale }, (_, i) => i + 1);
    if (JSON.stringify(sortedRanks) !== JSON.stringify(expectedRanks)) {
      throw new Error(`[FAIL] Placements are incorrect. Expected ${JSON.stringify(expectedRanks)}, got ${JSON.stringify(sortedRanks)}`);
    }
    console.log(`  ✓ Ranks are sequentially assigned and persisted from 1 to ${scale}.`);
  }

  // --- Scenario 3: Sorting Priority Verification ---
  console.log('\n[TEST 5] Priority-Based Tie-break Sorting Verification');
  // Sorting Priority rules: Points -> Buchholz -> Median Buchholz -> Sonneborn-Berger -> Wins -> Registration Seed -> Registration UUID
  // Let's craft specific standing values where players have identical parameters except one, to test all tiebreaker priorities.
  const priorityStandings = [
    // player-uuid-a: Points: 3, Buchholz: 4, Median: 4, SB: 3, Wins: 3, Seed: 1
    createMockStanding('st-a', stageId, 'player-uuid-a', 3, 0, 0, 3.0, 1),
    // player-uuid-b: Points: 3, Buchholz: 3, Median: 4, SB: 3, Wins: 3, Seed: 1 -> behind 'a' on Buchholz
    createMockStanding('st-b', stageId, 'player-uuid-b', 3, 0, 0, 3.0, 1),
    // player-uuid-c: Points: 3, Buchholz: 3, Median: 3, SB: 3, Wins: 3, Seed: 1 -> behind 'b' on Median Buchholz
    createMockStanding('st-c', stageId, 'player-uuid-c', 3, 0, 0, 3.0, 1),
    // player-uuid-d: Points: 3, Buchholz: 3, Median: 3, SB: 2, Wins: 3, Seed: 1 -> behind 'c' on Sonneborn-Berger
    createMockStanding('st-d', stageId, 'player-uuid-d', 3, 0, 0, 3.0, 1),
    // player-uuid-e: Points: 3, Buchholz: 3, Median: 3, SB: 2, Wins: 2, Seed: 1 -> behind 'd' on Wins
    createMockStanding('st-e', stageId, 'player-uuid-e', 2, 0, 2, 3.0, 1),
    // player-uuid-f: Points: 3, Buchholz: 3, Median: 3, SB: 2, Wins: 2, Seed: 2 -> behind 'e' on Registration Seed
    createMockStanding('st-f', stageId, 'player-uuid-f', 2, 0, 2, 3.0, 2),
    // player-uuid-g: Points: 3, Buchholz: 3, Median: 3, SB: 2, Wins: 2, Seed: 2 (UUID fallback comparison)
    createMockStanding('st-g', stageId, 'player-uuid-g', 2, 0, 2, 3.0, 2),
  ];

  // We set custom tiebreaker values to verify the priority hierarchy sorting
  priorityStandings[0].buchholz = 4.0; priorityStandings[0].medianBuchholz = 4.0; priorityStandings[0].sonnebornBerger = 3.0;
  priorityStandings[1].buchholz = 3.0; priorityStandings[1].medianBuchholz = 4.0; priorityStandings[1].sonnebornBerger = 3.0;
  priorityStandings[2].buchholz = 3.0; priorityStandings[2].medianBuchholz = 3.0; priorityStandings[2].sonnebornBerger = 3.0;
  priorityStandings[3].buchholz = 3.0; priorityStandings[3].medianBuchholz = 3.0; priorityStandings[3].sonnebornBerger = 2.0;
  priorityStandings[4].buchholz = 3.0; priorityStandings[4].medianBuchholz = 3.0; priorityStandings[4].sonnebornBerger = 2.0;
  priorityStandings[5].buchholz = 3.0; priorityStandings[5].medianBuchholz = 3.0; priorityStandings[5].sonnebornBerger = 2.0;
  priorityStandings[6].buchholz = 3.0; priorityStandings[6].medianBuchholz = 3.0; priorityStandings[6].sonnebornBerger = 2.0;

  const mockTxPriority: any = {
    tournament: {
      findUnique: async () => mockTournament,
      update: async () => {},
    },
    organizerProfile: {
      findUnique: async () => mockOrganizerProfile,
    },
    tournamentStage: {
      findFirst: async () => mockStage,
      update: async () => {},
    },
    swissRound: {
      findMany: async () => [
        { id: 'round-1', stageId, roundNumber: 1, status: SwissRoundStatus.COMPLETED },
        { id: 'round-2', stageId, roundNumber: 2, status: SwissRoundStatus.COMPLETED },
        { id: 'round-3', stageId, roundNumber: 3, status: SwissRoundStatus.COMPLETED },
      ],
      update: async () => {},
    },
    bracketMatch: {
      findMany: async () => [
        createMockMatch('match-1', 'round-3', 3, 1, 'player-uuid-a', 'player-uuid-b', MatchStatus.COMPLETED),
      ],
    },
    registration: {
      findMany: async () => priorityStandings.map(s => s.registration),
    },
    swissStanding: {
      findMany: async () => priorityStandings,
      update: async ({ where, data }: any) => {
        const s = priorityStandings.find(st => st.id === where.id);
        if (s) {
          s.currentRank = data.currentRank;
        }
      },
    },
  };

  // Skip calculating tie-breakers during finalization for priority sorting verification, so we preserve our custom crafted tie-breaker values
  tieBreakerService.calculateAndPersistTieBreakers = async () => {};

  dummyPrisma.$transaction = async (cb: any) => cb(mockTxPriority);
  const priorityResult = await roundService.finalizeStage(tournamentId, organizerUserId);

  const finalSortedPlayerIds = priorityResult.standings.map((s: any) => s.registrationId);
  const expectedOrder = [
    'player-uuid-a', // Points: 3, Buchholz: 4
    'player-uuid-b', // Points: 3, Buchholz: 3, Median: 4
    'player-uuid-c', // Points: 3, Buchholz: 3, Median: 3, SB: 3
    'player-uuid-d', // Points: 3, Buchholz: 3, Median: 3, SB: 2, Wins: 3
    'player-uuid-e', // Points: 3, Buchholz: 3, Median: 3, SB: 2, Wins: 2, Seed: 1
    'player-uuid-f', // Points: 3, Buchholz: 3, Median: 3, SB: 2, Wins: 2, Seed: 2, UUID 'f'
    'player-uuid-g', // Points: 3, Buchholz: 3, Median: 3, SB: 2, Wins: 2, Seed: 2, UUID 'g'
  ];

  console.log('Final Sorted Player IDs:  ', finalSortedPlayerIds);
  console.log('Expected Sorted Player IDs:', expectedOrder);

  if (JSON.stringify(finalSortedPlayerIds) !== JSON.stringify(expectedOrder)) {
    throw new Error('[FAIL] Priority sorting does not match expected tie-breaker priorities.');
  }
  console.log('  ✓ Priority Sorting matches exact criteria: Points -> Buchholz -> Median Buchholz -> Sonneborn-Berger -> Wins -> Registration Seed -> Registration UUID.');

  console.log('\n====================================================');
  console.log('ALL FINALIZATION ENGINE TESTS PASSED PERFECTLY!');
  console.log('====================================================');
}

runTests().catch((err) => {
  console.error('Test Suite Failed with error:', err);
  process.exit(1);
});
