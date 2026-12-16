import { TournamentsService } from '../src/modules/tournaments/tournaments.service';
import { BracketsService } from '../src/modules/brackets/brackets.service';
import { RoundRobinFixtureService } from '../src/modules/round-robin/round-robin-fixture.service';
import { RoundRobinStandingsService } from '../src/modules/round-robin/round-robin-standings.service';
import { RoundRobinValidationService } from '../src/modules/round-robin/round-robin-validation.service';
import { RoundRobinTieBreakerService } from '../src/modules/round-robin/round-robin-tiebreaker.service';
import { TournamentFormat, SeedingMethod, TournamentStatus, MatchStatus } from '@prisma/client';

async function runTests() {
  console.log('================================================================');
  console.log('STARTING GS-004 PLAYOFF SEEDING & QUALIFICATION SERVICE VERIFICATION');
  console.log('================================================================');

  let bracketDeleted = false;
  let stageUpdated = false;
  let recalculateCalled = 0;

  // Setup mock tournament with 2 groups, 2 qualifiers per group
  const mockTournament: any = {
    id: 'tournament-1',
    format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
    organizerProfile: { userId: 'organizer-user-1' },
    ruleSet: {
      groupCount: 2,
      qualifiersPerGroup: 2,
      playoffFormat: TournamentFormat.SINGLE_ELIMINATION,
    },
    bracket: null,
    groups: [
      {
        id: 'group-a',
        name: 'Group A',
        participants: [
          { registration: { id: 'reg-a1', playerProfile: { displayName: 'A1' } } },
          { registration: { id: 'reg-a2', playerProfile: { displayName: 'A2' } } },
        ],
        standings: [
          { registrationId: 'reg-a1', currentRank: 1, registration: { id: 'reg-a1', playerProfile: { displayName: 'A1' } } },
          { registrationId: 'reg-a2', currentRank: 2, registration: { id: 'reg-a2', playerProfile: { displayName: 'A2' } } },
        ],
        matches: [
          { id: 'match-a1', status: MatchStatus.COMPLETED },
        ],
      },
      {
        id: 'group-b',
        name: 'Group B',
        participants: [
          { registration: { id: 'reg-b1', playerProfile: { displayName: 'B1' } } },
          { registration: { id: 'reg-b2', playerProfile: { displayName: 'B2' } } },
        ],
        standings: [
          { registrationId: 'reg-b1', currentRank: 1, registration: { id: 'reg-b1', playerProfile: { displayName: 'B1' } } },
          { registrationId: 'reg-b2', currentRank: 2, registration: { id: 'reg-b2', playerProfile: { displayName: 'B2' } } },
        ],
        matches: [
          { id: 'match-b1', status: MatchStatus.COMPLETED },
        ],
      },
    ],
  };

  const dummyPrisma: any = {
    tournament: {
      findUnique: async () => mockTournament,
      delete: async () => { bracketDeleted = true; },
    },
    tournamentStage: {
      findFirst: async () => ({ id: 'stage-1', format: TournamentFormat.GROUP_STAGE_PLAYOFFS }),
      update: async () => { stageUpdated = true; },
    },
    bracket: {
      findUnique: async () => mockTournament.bracket,
      delete: async () => { bracketDeleted = true; },
    },
    $transaction: async (cb: any) => cb(dummyPrisma),
  };

  const validationService = new RoundRobinValidationService(dummyPrisma);
  const tieBreakerService = new RoundRobinTieBreakerService();
  const fixtureService = new RoundRobinFixtureService(dummyPrisma, validationService);
  const standingsService = new RoundRobinStandingsService(dummyPrisma, validationService, tieBreakerService);

  // Mock recalculateStageStandings
  standingsService.recalculateStageStandings = async (stageId, tx, groupId) => {
    recalculateCalled++;
  };

  const mockBracketsService: any = {
    generatePlayoffBracket: async (tournament: any, participants: any[], playoffFormat: any) => {
      return { id: 'new-bracket-id', matches: [] };
    },
  };

  const tournamentsService = new TournamentsService(
    dummyPrisma,
    fixtureService,
    standingsService,
    mockBracketsService
  );

  console.log('\n[TEST 1] Validation: Reject if format is not GROUP_STAGE_PLAYOFFS');
  mockTournament.format = TournamentFormat.SINGLE_ELIMINATION;
  try {
    await tournamentsService.generatePlayoffs('tournament-1', 'organizer-user-1');
    throw new Error('Should have failed because format is not GROUP_STAGE_PLAYOFFS');
  } catch (err: any) {
    if (err.message.includes('Tournament format must be GROUP_STAGE_PLAYOFFS')) {
      console.log('  ✓ Correctly rejected non-GROUP_STAGE_PLAYOFFS tournament.');
    } else {
      throw err;
    }
  }
  mockTournament.format = TournamentFormat.GROUP_STAGE_PLAYOFFS; // restore

  console.log('\n[TEST 2] Validation: Reject if group stage matches are not completed');
  mockTournament.groups[0].matches[0].status = MatchStatus.LIVE;
  try {
    await tournamentsService.generatePlayoffs('tournament-1', 'organizer-user-1');
    throw new Error('Should have failed because group matches are not completed');
  } catch (err: any) {
    if (err.message.includes('is not completed')) {
      console.log('  ✓ Correctly rejected with unfinished group matches.');
    } else {
      throw err;
    }
  }
  mockTournament.groups[0].matches[0].status = MatchStatus.COMPLETED; // restore

  console.log('\n[TEST 3] Validation: Reject duplicate playoff generation unless forceRegenerate=true');
  mockTournament.bracket = { id: 'bracket-id' };
  try {
    await tournamentsService.generatePlayoffs('tournament-1', 'organizer-user-1');
    throw new Error('Should have failed because playoff bracket already exists');
  } catch (err: any) {
    if (err.message.includes('Playoff bracket has already been generated')) {
      console.log('  ✓ Correctly rejected duplicate generation when forceRegenerate is false.');
    } else {
      throw err;
    }
  }

  bracketDeleted = false;
  await tournamentsService.generatePlayoffs('tournament-1', 'organizer-user-1', true);
  if (bracketDeleted) {
    console.log('  ✓ Successfully deleted existing bracket when forceRegenerate is true.');
  } else {
    throw new Error('Should have deleted existing bracket!');
  }
  mockTournament.bracket = null; // restore

  console.log('\n[TEST 4] Standings Recalculate and Stage Finalization');
  recalculateCalled = 0;
  stageUpdated = false;
  await tournamentsService.generatePlayoffs('tournament-1', 'organizer-user-1');
  if (recalculateCalled === 2 && stageUpdated) {
    console.log('  ✓ Correctly recalculated standings for each group and marked stage status to COMPLETED.');
  } else {
    throw new Error(`Expected recalculateCalled=2 and stageUpdated=true, got recalculateCalled=${recalculateCalled}, stageUpdated=${stageUpdated}`);
  }

  console.log('\n[TEST 5] Cross-Group Seeding Order (2 Groups, 2 Qualifiers per group = 4 total qualifiers)');
  // Standings are Group A (#1: A1, #2: A2), Group B (#1: B1, #2: B2)
  // Expected seed order of participants: [Group A #1, Group B #1, Group A #2, Group B #2] -> [A1, B1, A2, B2]
  let passedParticipants: any[] = [];
  mockBracketsService.generatePlayoffBracket = async (tournament: any, participants: any[], playoffFormat: any) => {
    passedParticipants = participants;
    return { id: 'new-bracket-id', matches: [] };
  };

  await tournamentsService.generatePlayoffs('tournament-1', 'organizer-user-1');
  const seeds = passedParticipants.map(p => p.playerProfile.displayName);
  console.log('  - Seeding results:', seeds);
  if (seeds[0] === 'A1' && seeds[1] === 'B1' && seeds[2] === 'A2' && seeds[3] === 'B2') {
    console.log('  ✓ Flawless cross-group seed order [A1, B1, A2, B2] verified.');
  } else {
    throw new Error(`Expected [A1, B1, A2, B2], got [${seeds.join(', ')}]`);
  }

  console.log('\n[TEST 6] Cross-Group Seeding Order (4 Groups, 2 Qualifiers per group = 8 total qualifiers)');
  mockTournament.ruleSet.groupCount = 4;
  mockTournament.groups = [
    {
      id: 'group-a',
      name: 'Group A',
      participants: [],
      standings: [
        { registrationId: 'reg-a1', currentRank: 1, registration: { id: 'reg-a1', playerProfile: { displayName: 'A1' } } },
        { registrationId: 'reg-a2', currentRank: 2, registration: { id: 'reg-a2', playerProfile: { displayName: 'A2' } } },
      ],
      matches: [{ id: 'm1', status: MatchStatus.COMPLETED }],
    },
    {
      id: 'group-b',
      name: 'Group B',
      participants: [],
      standings: [
        { registrationId: 'reg-b1', currentRank: 1, registration: { id: 'reg-b1', playerProfile: { displayName: 'B1' } } },
        { registrationId: 'reg-b2', currentRank: 2, registration: { id: 'reg-b2', playerProfile: { displayName: 'B2' } } },
      ],
      matches: [{ id: 'm2', status: MatchStatus.COMPLETED }],
    },
    {
      id: 'group-c',
      name: 'Group C',
      participants: [],
      standings: [
        { registrationId: 'reg-c1', currentRank: 1, registration: { id: 'reg-c1', playerProfile: { displayName: 'C1' } } },
        { registrationId: 'reg-c2', currentRank: 2, registration: { id: 'reg-c2', playerProfile: { displayName: 'C2' } } },
      ],
      matches: [{ id: 'm3', status: MatchStatus.COMPLETED }],
    },
    {
      id: 'group-d',
      name: 'Group D',
      participants: [],
      standings: [
        { registrationId: 'reg-d1', currentRank: 1, registration: { id: 'reg-d1', playerProfile: { displayName: 'D1' } } },
        { registrationId: 'reg-d2', currentRank: 2, registration: { id: 'reg-d2', playerProfile: { displayName: 'D2' } } },
      ],
      matches: [{ id: 'm4', status: MatchStatus.COMPLETED }],
    },
  ];

  await tournamentsService.generatePlayoffs('tournament-1', 'organizer-user-1');
  const seeds8 = passedParticipants.map(p => p.playerProfile.displayName);
  console.log('  - Seeding results (8 players):', seeds8);
  // For P = 8, k = 4, q = 2:
  // idx = 0 (S=1): Group A #1 (A1)
  // idx = 1 (S=2): Group B #1 (B1)
  // idx = 2 (S=3): Group C #1 (C1)
  // idx = 3 (S=4): Group D #1 (D1)
  // idx = 4 (S=5): opponentSeed = 4 (idx=3, g=3) -> g = 3 - 3 = 0 (Group A), rank = 2 - 1 - 0 = 1 (A2)
  // idx = 5 (S=6): opponentSeed = 3 (idx=2, g=2) -> g = 3 - 2 = 1 (Group B), rank = 2 - 1 - 0 = 1 (B2)
  // idx = 6 (S=7): opponentSeed = 2 (idx=1, g=1) -> g = 3 - 1 = 2 (Group C), rank = 2 - 1 - 0 = 1 (C2)
  // idx = 7 (S=8): opponentSeed = 1 (idx=0, g=0) -> g = 3 - 0 = 3 (Group D), rank = 2 - 1 - 0 = 1 (D2)
  // Expected order: [A1, B1, C1, D1, A2, B2, C2, D2]
  if (
    seeds8[0] === 'A1' && seeds8[1] === 'B1' && seeds8[2] === 'C1' && seeds8[3] === 'D1' &&
    seeds8[4] === 'A2' && seeds8[5] === 'B2' && seeds8[6] === 'C2' && seeds8[7] === 'D2'
  ) {
    console.log('  ✓ Flawless cross-group seed order [A1, B1, C1, D1, A2, B2, C2, D2] verified.');
  } else {
    throw new Error(`Expected [A1, B1, C1, D1, A2, B2, C2, D2], got [${seeds8.join(', ')}]`);
  }

  console.log('\n================================================================');
  console.log('ALL PLAYOFF QUALIFICATION & SEEDING TESTS PASSED SUCCESSFULLY! ✓');
  console.log('================================================================');
}

runTests().catch((err) => {
  console.error('\nTest run failed:', err);
  process.exit(1);
});
