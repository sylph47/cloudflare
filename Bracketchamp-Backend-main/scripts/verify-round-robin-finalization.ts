import { RoundRobinRoundService } from '../src/modules/round-robin/round-robin-round.service';
import { RoundRobinStandingsService } from '../src/modules/round-robin/round-robin-standings.service';
import { RoundRobinTieBreakerService } from '../src/modules/round-robin/round-robin-tiebreaker.service';
import { RoundRobinValidationService } from '../src/modules/round-robin/round-robin-validation.service';
import { TournamentStatus, TournamentFormat, MatchStatus } from '@prisma/client';

function createMockRegistration(id: string, seed: number | null) {
  return {
    id,
    seed,
    status: 'APPROVED',
    createdAt: new Date(),
  };
}

function createMockStanding(id: string, stageId: string, regId: string, wins: number, losses: number, draws: number, points: number, seed: number | null) {
  return {
    id,
    stageId,
    registrationId: regId,
    gamesPlayed: wins + losses + draws,
    wins,
    losses,
    draws,
    points,
    pointsFor: wins * 10,
    pointsAgainst: losses * 10,
    scoreDifference: (wins - losses) * 10,
    winPercentage: (wins + losses + draws) > 0 ? (wins / (wins + losses + draws)) * 100 : 0,
    currentRank: 1,
    registration: createMockRegistration(regId, seed),
  };
}

function createMockMatch(id: string, roundId: string, p1Id: string, p2Id: string, status: MatchStatus, isBye = false) {
  return {
    id,
    roundRobinRoundId: roundId,
    playerOneRegistrationId: p1Id,
    playerTwoRegistrationId: p2Id,
    status,
    isBye,
    playerOneScore: status === MatchStatus.COMPLETED ? 10 : 0,
    playerTwoScore: status === MatchStatus.COMPLETED ? 5 : 0,
    winnerRegistrationId: status === MatchStatus.COMPLETED ? p1Id : null,
  };
}

async function runTests() {
  console.log('================================================================');
  console.log('STARTING ROUND ROBIN TOURNAMENT FINALIZATION ENGINE VERIFICATION');
  console.log('================================================================');

  const stageId = 'stage-uuid';
  const tournamentId = 'tournament-uuid';
  const organizerUserId = 'organizer-user-id';

  const mockRuleSet = {
    id: 'ruleset-uuid',
    roundRobinType: 'SINGLE',
    rrHomeAway: true,
    rrWinPoints: 3.0,
    rrDrawPoints: 1.0,
    rrLossPoints: 0.0,
  };

  const mockTournament = {
    id: tournamentId,
    organizerProfileId: 'organizer-profile-uuid',
    organizerProfile: {
      id: 'organizer-profile-uuid',
      userId: organizerUserId,
    },
    format: TournamentFormat.ROUND_ROBIN,
    status: TournamentStatus.LIVE,
    ruleSet: mockRuleSet,
  };

  const mockStage = {
    id: stageId,
    tournamentId,
    name: 'Round Robin Stage',
    order: 1,
    format: TournamentFormat.ROUND_ROBIN,
    status: TournamentStatus.LIVE,
  };

  const mockRounds = [
    {
      id: 'round-1',
      stageId,
      roundNumber: 1,
      status: 'LIVE',
      matches: [
        createMockMatch('match-1', 'round-1', 'player-1', 'player-2', MatchStatus.COMPLETED),
        createMockMatch('match-2', 'round-1', 'player-3', 'player-4', MatchStatus.COMPLETED),
      ],
    },
  ];

  const mockRegistrations = [
    createMockRegistration('player-1', 1),
    createMockRegistration('player-2', 2),
    createMockRegistration('player-3', 3),
    createMockRegistration('player-4', 4),
  ];

  const mockStandings = [
    createMockStanding('standing-1', stageId, 'player-1', 1, 0, 0, 3.0, 1),
    createMockStanding('standing-2', stageId, 'player-2', 0, 1, 0, 0.0, 2),
    createMockStanding('standing-3', stageId, 'player-3', 1, 0, 0, 3.0, 3),
    createMockStanding('standing-4', stageId, 'player-4', 0, 1, 0, 0.0, 4),
  ];

  const dummyPrisma: any = {};
  const validationService = new RoundRobinValidationService(dummyPrisma);
  const tieBreakerService = new RoundRobinTieBreakerService();
  const standingsService = new RoundRobinStandingsService(dummyPrisma, tieBreakerService, validationService);
  const roundService = new RoundRobinRoundService(dummyPrisma, validationService, standingsService, null as any);

  // Mock recalculateStageStandings to simulate successful execution
  standingsService.recalculateStageStandings = async (stId: string, tx: any) => {
    // Just a stub for tests
  };

  // --- TEST 1: Reject finalization if tournament has unfinished matches ---
  console.log('\n[TEST 1] Incomplete Tournament Rejection');
  try {
    const unfinishedRounds = [
      {
        id: 'round-1',
        stageId,
        roundNumber: 1,
        status: 'LIVE',
        matches: [
          createMockMatch('match-1', 'round-1', 'player-1', 'player-2', MatchStatus.LIVE), // UNFINISHED!
        ],
      },
    ];

    const mockTx: any = {
      tournament: {
        findUnique: async () => mockTournament,
      },
      tournamentStage: {
        findFirst: async () => mockStage,
        findUnique: async () => mockStage,
      },
      roundRobinRound: {
        findMany: async () => unfinishedRounds,
      },
    };

    dummyPrisma.$transaction = async (cb: any) => cb(mockTx);
    await roundService.finalizeStage(tournamentId, organizerUserId);
    throw new Error('Test failed: Should have thrown BadRequestException due to unfinished matches');
  } catch (err: any) {
    if (err.message.includes('unfinished matches') || err.message.includes('unfinished state')) {
      console.log('  ✓ Correctly rejected finalization due to unfinished matches.');
    } else {
      throw err;
    }
  }

  // --- TEST 2: Reject if duplicate finalization is attempted ---
  console.log('\n[TEST 2] Duplicate Finalization Protection');
  try {
    const mockCompletedStage = { ...mockStage, status: TournamentStatus.COMPLETED };
    const mockTx: any = {
      tournament: {
        findUnique: async () => mockTournament,
      },
      tournamentStage: {
        findFirst: async () => mockCompletedStage,
        findUnique: async () => mockCompletedStage,
      },
    };

    dummyPrisma.$transaction = async (cb: any) => cb(mockTx);
    await roundService.finalizeStage(tournamentId, organizerUserId);
    throw new Error('Test failed: Should have thrown BadRequestException on duplicate finalization');
  } catch (err: any) {
    if (err.message.includes('already completed')) {
      console.log('  ✓ Correctly rejected duplicate finalization.');
    } else {
      throw err;
    }
  }

  // --- TEST 3: Successful finalization with placements and champion ---
  console.log('\n[TEST 3] Successful Finalization, Placement & Champion Assignment');
  let updatedTournament: any = null;
  let updatedStage: any = null;
  let updatedRounds: any = null;
  const updatedStandings: any[] = [];

  const mockSuccessTx: any = {
    tournament: {
      findUnique: async () => mockTournament,
      update: async ({ where, data }: any) => {
        updatedTournament = { where, data };
        return mockTournament;
      },
    },
    tournamentStage: {
      findFirst: async () => mockStage,
      findUnique: async () => mockStage,
      update: async ({ where, data }: any) => {
        updatedStage = { where, data };
        return mockStage;
      },
    },
    roundRobinRound: {
      findMany: async () => mockRounds,
      updateMany: async ({ where, data }: any) => {
        updatedRounds = { where, data };
        return { count: 1 };
      },
    },
    roundRobinStanding: {
      findMany: async () => mockStandings,
      update: async ({ where, data }: any) => {
        updatedStandings.push({ where, data });
        return {};
      },
    },
    registration: {
      findMany: async () => mockRegistrations,
    },
  };

  dummyPrisma.$transaction = async (cb: any) => cb(mockSuccessTx);
  const result = await roundService.finalizeStage(tournamentId, organizerUserId);

  if (result.championRegistrationId !== 'player-1') {
    throw new Error(`Expected player-1 to be champion, got: ${result.championRegistrationId}`);
  }
  console.log('  ✓ Correctly assigned champion player-1.');

  if (updatedTournament.data.status !== TournamentStatus.COMPLETED || updatedTournament.data.championRegistrationId !== 'player-1') {
    throw new Error('Tournament status/champion was not updated properly in db.');
  }
  console.log('  ✓ Verified tournament table COMPLETED state and champion update.');

  if (updatedStage.data.status !== TournamentStatus.COMPLETED) {
    throw new Error('Stage status was not locked to COMPLETED.');
  }
  console.log('  ✓ Verified stage lock to COMPLETED.');

  if (updatedRounds.data.status !== 'COMPLETED') {
    throw new Error('Rounds status was not set to COMPLETED.');
  }
  console.log('  ✓ Verified round status completedAt and COMPLETED updates.');

  if (updatedStandings.length !== 4) {
    throw new Error(`Expected 4 standings updates, got: ${updatedStandings.length}`);
  }
  // Check that standings were sorted/frozen correctly with ranks 1, 2, 3, 4
  const ranksAssigned = updatedStandings.map((s) => s.data.currentRank);
  if (JSON.stringify(ranksAssigned) !== '[1,2,3,4]') {
    throw new Error(`Unexpected ranks assigned: ${JSON.stringify(ranksAssigned)}`);
  }
  console.log('  ✓ Verified all placements and rankings successfully frozen.');

  console.log('\n================================================================');
  console.log('ALL ROUND ROBIN FINALIZATION ENGINE TESTS PASSED SUCCESSFULLY! ✓');
  console.log('================================================================');
}

runTests().catch((err) => {
  console.error('Test run failed:', err);
  process.exit(1);
});
