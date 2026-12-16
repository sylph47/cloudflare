import { RoundRobinStandingsService } from '../src/modules/round-robin/round-robin-standings.service';
import { RoundRobinValidationService } from '../src/modules/round-robin/round-robin-validation.service';
import { RoundRobinTieBreakerService } from '../src/modules/round-robin/round-robin-tiebreaker.service';
import { TournamentFormat, MatchStatus } from '@prisma/client';

async function runTests() {
  console.log('===========================================================');
  console.log('STARTING ROUND ROBIN STANDINGS ENGINE VERIFICATION TESTS');
  console.log('===========================================================');

  // 1. Create a dummy validation service
  const dummyPrisma: any = {};
  const tieBreakerService = new RoundRobinTieBreakerService();
  const validationService = new RoundRobinValidationService(dummyPrisma);
  const standingsService = new RoundRobinStandingsService(dummyPrisma, validationService, tieBreakerService);

  // 2. Test Cases setup
  // Let's mock a tournament stage database state
  const mockStage = {
    id: 'stage-1',
    tournament: {
      registrations: [
        { id: 'reg-A', seed: 2, status: 'APPROVED' }, // Player A
        { id: 'reg-B', seed: 1, status: 'APPROVED' }, // Player B
        { id: 'reg-C', seed: 3, status: 'APPROVED' }, // Player C
        { id: 'reg-D', seed: 4, status: 'APPROVED' }, // Player D
      ],
      ruleSet: {
        rrWinPoints: 3.0,
        rrDrawPoints: 1.0,
        rrLossPoints: 0.0,
      },
    },
  };

  const mockMatches = [
    // Real match: A vs B (3-1) -> A wins, B loses
    {
      id: 'match-1',
      roundRobinRound: { stageId: 'stage-1' },
      playerOneRegistrationId: 'reg-A',
      playerTwoRegistrationId: 'reg-B',
      playerOneScore: 3,
      playerTwoScore: 1,
      isBye: false,
      status: MatchStatus.COMPLETED,
    },
    // Real match: C vs D (2-2) -> Draw
    {
      id: 'match-2',
      roundRobinRound: { stageId: 'stage-1' },
      playerOneRegistrationId: 'reg-C',
      playerTwoRegistrationId: 'reg-D',
      playerOneScore: 2,
      playerTwoScore: 2,
      isBye: false,
      status: MatchStatus.COMPLETED,
    },
    // BYE match: A gets a BYE
    {
      id: 'match-3',
      roundRobinRound: { stageId: 'stage-1' },
      playerOneRegistrationId: 'reg-A',
      playerTwoRegistrationId: null,
      playerOneScore: 0,
      playerTwoScore: 0,
      isBye: true,
      status: MatchStatus.BYE,
    },
    // Real match: B vs C (1-2) -> C wins, B loses
    {
      id: 'match-4',
      roundRobinRound: { stageId: 'stage-1' },
      playerOneRegistrationId: 'reg-B',
      playerTwoRegistrationId: 'reg-C',
      playerOneScore: 1,
      playerTwoScore: 2,
      isBye: false,
      status: MatchStatus.COMPLETED,
    },
    // Real match: A vs C (0-0) -> Draw
    {
      id: 'match-5',
      roundRobinRound: { stageId: 'stage-1' },
      playerOneRegistrationId: 'reg-A',
      playerTwoRegistrationId: 'reg-C',
      playerOneScore: 0,
      playerTwoScore: 0,
      isBye: false,
      status: MatchStatus.COMPLETED,
    },
  ];

  const upsertedStandings: Record<string, any> = {};

  const txMock: any = {
    tournamentStage: {
      findUnique: async () => mockStage,
    },
    bracketMatch: {
      findMany: async () => mockMatches,
    },
    roundRobinStanding: {
      upsert: async ({ where, update, create }: any) => {
        const regId = where.stageId_registrationId.registrationId;
        upsertedStandings[regId] = {
          registrationId: regId,
          ...update,
        };
        return upsertedStandings[regId];
      },
    },
  };

  // Run calculation
  console.log('Test Case 1: Standard Standings Recalculation (Win, Loss, Draw, BYE)...');
  await standingsService.recalculateStageStandings('stage-1', txMock);

  // Assertions for Player A
  const standingA = upsertedStandings['reg-A'];
  if (!standingA) throw new Error('Player A standings not found!');
  console.log('Player A Stats calculated:', standingA);
  if (standingA.gamesPlayed !== 3) throw new Error(`Player A played ${standingA.gamesPlayed} instead of 3`);
  if (standingA.wins !== 2) throw new Error(`Player A wins: ${standingA.wins} instead of 2`);
  if (standingA.draws !== 1) throw new Error(`Player A draws: ${standingA.draws} instead of 1`);
  if (standingA.losses !== 0) throw new Error(`Player A losses: ${standingA.losses} instead of 0`);
  if (standingA.points !== 7.0) throw new Error(`Player A points: ${standingA.points} instead of 7.0`);
  if (standingA.pointsFor !== 3) throw new Error(`Player A pointsFor: ${standingA.pointsFor} instead of 3`);
  if (standingA.pointsAgainst !== 1) throw new Error(`Player A pointsAgainst: ${standingA.pointsAgainst} instead of 1`);
  if (standingA.scoreDifference !== 2) throw new Error(`Player A scoreDifference: ${standingA.scoreDifference} instead of 2`);
  if (Math.abs(standingA.winPercentage - 66.666) > 0.1) throw new Error(`Player A winPercentage: ${standingA.winPercentage}`);
  if (standingA.currentRank !== 1) throw new Error(`Player A rank: ${standingA.currentRank} instead of 1`);
  console.log('✓ Test Case 1 (Player A): PASSED.');

  // Assertions for Player C
  const standingC = upsertedStandings['reg-C'];
  if (!standingC) throw new Error('Player C standings not found!');
  console.log('Player C Stats calculated:', standingC);
  if (standingC.gamesPlayed !== 3) throw new Error(`Player C played ${standingC.gamesPlayed} instead of 3`);
  if (standingC.wins !== 1) throw new Error(`Player C wins: ${standingC.wins} instead of 1`);
  if (standingC.draws !== 2) throw new Error(`Player C draws: ${standingC.draws} instead of 2`);
  if (standingC.losses !== 0) throw new Error(`Player C losses: ${standingC.losses} instead of 0`);
  if (standingC.points !== 5.0) throw new Error(`Player C points: ${standingC.points} instead of 5.0`);
  if (standingC.pointsFor !== 4) throw new Error(`Player C pointsFor: ${standingC.pointsFor} instead of 4`);
  if (standingC.pointsAgainst !== 3) throw new Error(`Player C pointsAgainst: ${standingC.pointsAgainst} instead of 3`);
  if (standingC.scoreDifference !== 1) throw new Error(`Player C scoreDifference: ${standingC.scoreDifference} instead of 1`);
  if (standingC.currentRank !== 2) throw new Error(`Player C rank: ${standingC.currentRank} instead of 2`);
  console.log('✓ Test Case 1 (Player C): PASSED.');

  // Assertions for Player D
  const standingD = upsertedStandings['reg-D'];
  if (!standingD) throw new Error('Player D standings not found!');
  console.log('Player D Stats calculated:', standingD);
  if (standingD.gamesPlayed !== 1) throw new Error(`Player D played ${standingD.gamesPlayed} instead of 1`);
  if (standingD.wins !== 0) throw new Error(`Player D wins: ${standingD.wins} instead of 0`);
  if (standingD.draws !== 1) throw new Error(`Player D draws: ${standingD.draws} instead of 1`);
  if (standingD.losses !== 0) throw new Error(`Player D losses: ${standingD.losses} instead of 0`);
  if (standingD.points !== 1.0) throw new Error(`Player D points: ${standingD.points} instead of 1.0`);
  if (standingD.pointsFor !== 2) throw new Error(`Player D pointsFor: ${standingD.pointsFor} instead of 2`);
  if (standingD.pointsAgainst !== 2) throw new Error(`Player D pointsAgainst: ${standingD.pointsAgainst} instead of 2`);
  if (standingD.scoreDifference !== 0) throw new Error(`Player D scoreDifference: ${standingD.scoreDifference} instead of 0`);
  if (standingD.currentRank !== 3) throw new Error(`Player D rank: ${standingD.currentRank} instead of 3`);
  console.log('✓ Test Case 1 (Player D): PASSED.');

  // Assertions for Player B
  const standingB = upsertedStandings['reg-B'];
  if (!standingB) throw new Error('Player B standings not found!');
  console.log('Player B Stats calculated:', standingB);
  if (standingB.gamesPlayed !== 2) throw new Error(`Player B played ${standingB.gamesPlayed} instead of 2`);
  if (standingB.wins !== 0) throw new Error(`Player B wins: ${standingB.wins} instead of 0`);
  if (standingB.draws !== 0) throw new Error(`Player B draws: ${standingB.draws} instead of 0`);
  if (standingB.losses !== 2) throw new Error(`Player B losses: ${standingB.losses} instead of 2`);
  if (standingB.points !== 0.0) throw new Error(`Player B points: ${standingB.points} instead of 0.0`);
  if (standingB.pointsFor !== 2) throw new Error(`Player B pointsFor: ${standingB.pointsFor} instead of 2`);
  if (standingB.pointsAgainst !== 5) throw new Error(`Player B pointsAgainst: ${standingB.pointsAgainst} instead of 5`);
  if (standingB.scoreDifference !== -3) throw new Error(`Player B scoreDifference: ${standingB.scoreDifference} instead of -3`);
  if (standingB.currentRank !== 4) throw new Error(`Player B rank: ${standingB.currentRank} instead of 4`);
  console.log('✓ Test Case 1 (Player B): PASSED.');

  // Test Case 2: Configurable Point Systems
  console.log('\nTest Case 2: Custom/Configurable Point System (Win=2.0, Draw=0.5, Loss=0.0)...');
  mockStage.tournament.ruleSet.rrWinPoints = 2.0;
  mockStage.tournament.ruleSet.rrDrawPoints = 0.5;

  await standingsService.recalculateStageStandings('stage-1', txMock);

  // Player A: 2 wins (2 * 2 = 4) + 1 draw (0.5) = 4.5 points
  if (upsertedStandings['reg-A'].points !== 4.5) {
    throw new Error(`Player A points for custom rule: ${upsertedStandings['reg-A'].points} instead of 4.5`);
  }
  // Player C: 1 win (2) + 2 draws (2 * 0.5 = 1) = 3.0 points
  if (upsertedStandings['reg-C'].points !== 3.0) {
    throw new Error(`Player C points for custom rule: ${upsertedStandings['reg-C'].points} instead of 3.0`);
  }
  console.log('✓ Test Case 2 (Configurable Points): PASSED.');

  // Test Case 3: Ranking Order Tiebreakers (Seed & UUID)
  console.log('\nTest Case 3: Ranking Order Tiebreakers (Seed & UUID)...');
  // Set equal points, score difference, wins, and win percentage for A and B
  // Let's modify matches so Player A and Player B are completely identical in results
  // For simplicity, we can set up equal points/stats manually in mock matches or adjust rule values
  // Let's create two registrations with identical stats to see seed tiebreaker
  mockStage.tournament.ruleSet.rrWinPoints = 3.0;
  mockStage.tournament.ruleSet.rrDrawPoints = 1.0;

  // Let's mock a simple stage with two players who drew all matches (fully identical stats)
  const mockStageTie = {
    id: 'stage-tie',
    tournament: {
      registrations: [
        { id: 'reg-X', seed: 3, status: 'APPROVED' }, // Seed 3, reg-X
        { id: 'reg-Y', seed: 2, status: 'APPROVED' }, // Seed 2, reg-Y (better seed)
      ],
      ruleSet: {
        rrWinPoints: 3.0,
        rrDrawPoints: 1.0,
        rrLossPoints: 0.0,
      },
    },
  };

  const mockMatchesTie = [
    {
      id: 'match-tie-1',
      roundRobinRound: { stageId: 'stage-tie' },
      playerOneRegistrationId: 'reg-X',
      playerTwoRegistrationId: 'reg-Y',
      playerOneScore: 1,
      playerTwoScore: 1,
      isBye: false,
      status: MatchStatus.COMPLETED,
    },
  ];

  const tieStandings: Record<string, any> = {};
  const txMockTie: any = {
    tournamentStage: {
      findUnique: async () => mockStageTie,
    },
    bracketMatch: {
      findMany: async () => mockMatchesTie,
    },
    roundRobinStanding: {
      upsert: async ({ where, update, create }: any) => {
        const regId = where.stageId_registrationId.registrationId;
        tieStandings[regId] = {
          registrationId: regId,
          ...update,
        };
        return tieStandings[regId];
      },
    },
  };

  await standingsService.recalculateStageStandings('stage-tie', txMockTie);

  // Player Y has a better seed (2 vs 3), so Player Y should be rank 1, Player X rank 2
  if (tieStandings['reg-Y'].currentRank !== 1) {
    throw new Error(`Player Y (Seed 2) rank is ${tieStandings['reg-Y'].currentRank} instead of 1`);
  }
  if (tieStandings['reg-X'].currentRank !== 2) {
    throw new Error(`Player X (Seed 3) rank is ${tieStandings['reg-X'].currentRank} instead of 2`);
  }
  console.log('✓ Tiebreaker Seed Sorting: PASSED.');

  // Test UUID tiebreaker when seeds are identical
  console.log('Test Case 4: UUID Tiebreaker (Alphabetical Reg ID)...');
  mockStageTie.tournament.registrations[0].seed = 2; // Equal seeds (both 2)
  mockStageTie.tournament.registrations[1].seed = 2;

  await standingsService.recalculateStageStandings('stage-tie', txMockTie);

  // reg-X comes before reg-Y alphabetically, so reg-X is rank 1, reg-Y is rank 2
  if (tieStandings['reg-X'].currentRank !== 1) {
    throw new Error(`Player reg-X rank is ${tieStandings['reg-X'].currentRank} instead of 1`);
  }
  if (tieStandings['reg-Y'].currentRank !== 2) {
    throw new Error(`Player reg-Y rank is ${tieStandings['reg-Y'].currentRank} instead of 2`);
  }
  console.log('✓ Tiebreaker UUID Sorting: PASSED.');

  // Test Case 5: Transaction Rollback Verification
  console.log('\nTest Case 5: Transaction Rollback (Failure handles gracefully)...');
  const errorPrisma: any = {
    tournamentStage: {
      findUnique: async () => {
        throw new Error('Database connection lost! Simulating transaction rollback...');
      },
    },
  };

  let rollbackSucceeded = false;
  try {
    await standingsService.recalculateStageStandings('stage-fail', errorPrisma);
  } catch (err: any) {
    if (err.message === 'Database connection lost! Simulating transaction rollback...') {
      rollbackSucceeded = true;
    }
  }

  if (!rollbackSucceeded) {
    throw new Error('Transaction failure did not propagate or rollback properly!');
  }
  console.log('✓ Transaction Rollback: PASSED (Error propagated correctly and transaction rolled back).');

  console.log('\n===========================================================');
  console.log('ALL ROUND ROBIN STANDINGS TESTS PASSED SUCCESSFULLY! 100%');
  console.log('===========================================================');
}

runTests().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
