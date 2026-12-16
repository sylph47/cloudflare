import { TournamentsService } from '../src/modules/tournaments/tournaments.service';
import { BracketsService } from '../src/modules/brackets/brackets.service';
import { RoundRobinFixtureService } from '../src/modules/round-robin/round-robin-fixture.service';
import { RoundRobinStandingsService } from '../src/modules/round-robin/round-robin-standings.service';
import { RoundRobinValidationService } from '../src/modules/round-robin/round-robin-validation.service';
import { RoundRobinTieBreakerService } from '../src/modules/round-robin/round-robin-tiebreaker.service';
import { TournamentFormat, SeedingMethod, TournamentStatus, MatchStatus, RegistrationStatus } from '@prisma/client';

async function runTests() {
  console.log('================================================================');
  console.log('STARTING GS-005 END-TO-END LIFE CYCLE ORCHESTRATION VERIFICATION');
  console.log('================================================================');

  // We mock a complete tournament state starting in REGISTRATION
  const mockTournament: any = {
    id: 'tournament-e2e',
    format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
    status: TournamentStatus.DRAFT,
    organizerProfile: { userId: 'organizer-user-1' },
    ruleSet: {
      groupCount: 2,
      qualifiersPerGroup: 2,
      playoffFormat: TournamentFormat.SINGLE_ELIMINATION,
      seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    },
    bracket: null,
    groups: [],
    stages: [],
  };

  const mockApprovedRegistrations = [
    { id: 'reg-1', createdAt: new Date(), playerProfile: { displayName: 'Player A' } },
    { id: 'reg-2', createdAt: new Date(), playerProfile: { displayName: 'Player B' } },
    { id: 'reg-3', createdAt: new Date(), playerProfile: { displayName: 'Player C' } },
    { id: 'reg-4', createdAt: new Date(), playerProfile: { displayName: 'Player D' } },
  ];

  const dummyPrisma: any = {
    tournament: {
      findUnique: async () => mockTournament,
      update: async (args: any) => {
        if (args.data.status) {
          mockTournament.status = args.data.status;
        }
        return mockTournament;
      },
    },
    tournamentStage: {
      findFirst: async () => {
        const found = mockTournament.stages.find((s: any) => s.format === TournamentFormat.GROUP_STAGE_PLAYOFFS);
        return found || null;
      },
      create: async (args: any) => {
        const stage = { id: 'stage-robin', ...args.data };
        mockTournament.stages.push(stage);
        return stage;
      },
      update: async (args: any) => {
        const stage = mockTournament.stages.find((s: any) => s.id === args.where.id);
        if (stage) {
          stage.status = args.data.status;
        }
        return stage;
      },
      updateMany: async (args: any) => {
        mockTournament.stages.forEach((s: any) => {
          if (s.tournamentId === args.where.tournamentId) {
            s.status = args.data.status;
          }
        });
        return { count: mockTournament.stages.length };
      },
    },
    registration: {
      findMany: async () => mockApprovedRegistrations,
    },
    tournamentGroup: {
      findMany: async () => mockTournament.groups,
      deleteMany: async () => { mockTournament.groups = []; },
      create: async (args: any) => {
        const gp = {
          id: 'grp-' + args.data.name,
          name: args.data.name,
          participants: args.data.participants.create.map((p: any, idx: number) => ({
            id: 'gp-' + idx,
            registration: mockApprovedRegistrations.find(r => r.id === p.registrationId),
          })),
          matches: [],
        };
        mockTournament.groups.push(gp);
        return gp;
      },
    },
    bracketMatch: {
      findMany: async () => {
        const allMatches: any[] = [];
        mockTournament.groups.forEach((g: any) => {
          allMatches.push(...g.matches);
        });
        return allMatches;
      },
      deleteMany: async () => {
        mockTournament.groups.forEach((g: any) => {
          g.matches = [];
        });
      },
      create: async (args: any) => {
        const match = { id: 'm-' + Math.random(), status: MatchStatus.PENDING, ...args.data };
        const g = mockTournament.groups.find((gr: any) => gr.id === args.data.groupId);
        if (g) {
          g.matches.push(match);
        }
        return match;
      },
      createMany: async (args: any) => {
        for (const data of args.data) {
          const match = { id: 'm-' + Math.random(), status: MatchStatus.PENDING, ...data };
          const g = mockTournament.groups.find((gr: any) => gr.id === data.groupId);
          if (g) {
            g.matches.push(match);
          }
        }
        return { count: args.data.length };
      },
    },
    roundRobinStanding: {
      deleteMany: async () => {},
      createMany: async () => {},
    },
    roundRobinRound: {
      deleteMany: async () => {},
      create: async (args: any) => ({ id: 'round-' + args.data.roundNumber, ...args.data }),
    },
    bracket: {
      findUnique: async () => mockTournament.bracket,
      delete: async () => { mockTournament.bracket = null; },
    },
    $transaction: async (cb: any) => cb(dummyPrisma),
  };

  const validationService = new RoundRobinValidationService(dummyPrisma);
  const tieBreakerService = new RoundRobinTieBreakerService();
  const fixtureService = new RoundRobinFixtureService(dummyPrisma, validationService);
  const standingsService = new RoundRobinStandingsService(dummyPrisma, validationService, tieBreakerService);

  // Mock recalculateStageStandings and initializeStandings
  standingsService.recalculateStageStandings = async () => {};
  standingsService.initializeStandings = async () => {};

  const mockBracketsService: any = {
    generatePlayoffBracket: async (tournament: any, participants: any[], playoffFormat: any) => {
      mockTournament.bracket = { id: 'playoff-bracket-id', status: 'DRAFT' };
      return mockTournament.bracket;
    },
  };

  const tournamentsService = new TournamentsService(
    dummyPrisma,
    fixtureService,
    standingsService,
    mockBracketsService
  );

  console.log('\n[STAGE 1] INITIALIZATION & REGISTRATION CHECK');
  let currentStage = tournamentsService.getTournamentStage(mockTournament);
  console.log('  - Current computed stage:', currentStage);
  if (currentStage === 'REGISTRATION') {
    console.log('  ✓ Tournament correctly starts in REGISTRATION stage.');
  } else {
    throw new Error(`Expected REGISTRATION stage, got ${currentStage}`);
  }

  console.log('\n[STAGE 2] TRANSITION TO GROUP_STAGE');
  console.log('  - Executing startGroupStage orchestration...');
  const groupStageStartResult = await tournamentsService.startGroupStage('tournament-e2e', 'organizer-user-1');
  
  currentStage = tournamentsService.getTournamentStage(mockTournament);
  console.log('  - Computed stage after orchestration:', currentStage);
  if (currentStage === 'GROUP_STAGE') {
    console.log('  ✓ Tournament correctly transitioned to GROUP_STAGE.');
  } else {
    throw new Error(`Expected GROUP_STAGE stage, got ${currentStage}`);
  }

  if (mockTournament.status === TournamentStatus.LIVE) {
    console.log('  ✓ Tournament status updated to LIVE.');
  } else {
    throw new Error(`Expected status to be LIVE, got ${mockTournament.status}`);
  }

  console.log('\n[STAGE 3] VALIDATION: Prevent Replaying startGroupStage');
  try {
    await tournamentsService.startGroupStage('tournament-e2e', 'organizer-user-1');
    throw new Error('Should have failed to start group stage again.');
  } catch (err: any) {
    if (err.message.includes('Cannot start group stage from current stage')) {
      console.log('  ✓ Correctly blocked replaying startGroupStage.');
    } else {
      throw err;
    }
  }

  console.log('\n[STAGE 4] VALIDATION: Prevent Playoffs Generation if matches are unfinished');
  // Add group standings ranking for verification of playoffs
  mockTournament.groups.forEach((g: any, gIdx: number) => {
    g.standings = [
      { registrationId: `reg-${gIdx * 2 + 1}`, currentRank: 1, registration: { id: `reg-${gIdx * 2 + 1}`, playerProfile: { displayName: `P-${gIdx * 2 + 1}` } } },
      { registrationId: `reg-${gIdx * 2 + 2}`, currentRank: 2, registration: { id: `reg-${gIdx * 2 + 2}`, playerProfile: { displayName: `P-${gIdx * 2 + 2}` } } },
    ];
    // Put a live match
    g.matches = [{ id: `match-${g.id}`, status: MatchStatus.LIVE }];
  });

  try {
    await tournamentsService.startPlayoffs('tournament-e2e', 'organizer-user-1');
    throw new Error('Should have failed playoffs generation due to unfinished group matches.');
  } catch (err: any) {
    if (err.message.includes('is not completed')) {
      console.log('  ✓ Correctly rejected playoffs generation with unfinished matches.');
    } else {
      throw err;
    }
  }

  console.log('\n[STAGE 5] TRANSITION TO PLAYOFFS (After all group matches completed)');
  // Complete all group matches
  mockTournament.groups.forEach((g: any) => {
    g.matches.forEach((m: any) => { m.status = MatchStatus.COMPLETED; });
  });

  console.log('  - Executing startPlayoffs orchestration...');
  const playoffStartResult = await tournamentsService.startPlayoffs('tournament-e2e', 'organizer-user-1');
  
  currentStage = tournamentsService.getTournamentStage(mockTournament);
  console.log('  - Computed stage after playoffs start:', currentStage);
  if (currentStage === 'PLAYOFFS') {
    console.log('  ✓ Tournament correctly transitioned to PLAYOFFS.');
  } else {
    throw new Error(`Expected PLAYOFFS stage, got ${currentStage}`);
  }

  console.log('\n[STAGE 6] VALIDATION: Prevent Replaying startPlayoffs');
  try {
    await tournamentsService.startPlayoffs('tournament-e2e', 'organizer-user-1');
    throw new Error('Should have blocked replaying startPlayoffs.');
  } catch (err: any) {
    if (err.message.includes('Cannot start playoffs from current stage')) {
      console.log('  ✓ Correctly blocked replaying startPlayoffs.');
    } else {
      throw err;
    }
  }

  console.log('\n[STAGE 7] TRANSITION TO COMPLETED (Playoff completion)');
  mockTournament.status = TournamentStatus.COMPLETED;
  currentStage = tournamentsService.getTournamentStage(mockTournament);
  console.log('  - Computed stage after tournament status set to COMPLETED:', currentStage);
  if (currentStage === 'COMPLETED') {
    console.log('  ✓ Tournament correctly resolved to COMPLETED stage.');
  } else {
    throw new Error(`Expected COMPLETED stage, got ${currentStage}`);
  }

  console.log('\n================================================================');
  console.log('ALL E2E ORCHESTRATION & TRANSITION TESTS PASSED SUCCESSFULLY! ✓');
  console.log('================================================================');
}

runTests().catch((err) => {
  console.error('\nE2E Verification failed:', err);
  process.exit(1);
});
