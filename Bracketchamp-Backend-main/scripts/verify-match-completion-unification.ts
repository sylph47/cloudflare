import { MatchCompletionService } from '../src/modules/brackets/match-completion.service';
import { SwissStandingsService } from '../src/modules/swiss/swiss-standings.service';
import { RoundRobinStandingsService } from '../src/modules/round-robin/round-robin-standings.service';
import { RoundRobinValidationService } from '../src/modules/round-robin/round-robin-validation.service';
import { RoundRobinTieBreakerService } from '../src/modules/round-robin/round-robin-tiebreaker.service';
import { TournamentFormat, TournamentStatus, MatchStatus, BracketStatus, NextMatchSlot, BracketSide } from '@prisma/client';

async function runTests() {
  console.log('================================================================');
  console.log('STARTING MATCH COMPLETION & ADVANCEMENT UNIFICATION VERIFICATION');
  console.log('================================================================');

  let standingsUpdated = false;
  let swissStandingsUpdated = false;
  let matchPropagationRan = false;

  // 1. Mock the services
  const dummyPrisma: any = {};
  
  const mockSwissStandingsService: any = {
    updateStandings: async (tx: any, matchId: string) => {
      swissStandingsUpdated = true;
    }
  };

  const mockRoundRobinStandingsService: any = {
    updateStandings: async (tx: any, matchId: string) => {
      standingsUpdated = true;
    }
  };

  const matchCompletionService = new MatchCompletionService(
    dummyPrisma as any,
    mockSwissStandingsService,
    mockRoundRobinStandingsService,
  );

  // Helper to build a transaction context mock
  function buildTxMock(options: {
    match: any;
    tournament: any;
    registrations?: any[];
    bracket?: any;
    nextMatch?: any;
  }) {
    const registrations = options.registrations || [
      { id: 'reg-1', tournamentId: 'tour-1', status: 'APPROVED' },
      { id: 'reg-2', tournamentId: 'tour-1', status: 'APPROVED' },
    ];

    // Automatically set up the correct nested relation on options.match mimicking prisma include
    if (options.tournament) {
      if (options.tournament.format === TournamentFormat.SINGLE_ELIMINATION || options.tournament.format === TournamentFormat.DOUBLE_ELIMINATION) {
        options.match.bracket = {
          id: options.match.bracketId || 'bracket-1',
          status: options.bracket?.status || BracketStatus.LIVE,
          tournament: options.tournament,
        };
      } else if (options.tournament.format === TournamentFormat.SWISS) {
        options.match.swissRound = {
          id: options.match.swissRoundId || 'swiss-round-1',
          stage: {
            id: 'stage-1',
            status: 'LIVE',
            tournament: options.tournament,
          }
        };
      } else if (options.tournament.format === TournamentFormat.ROUND_ROBIN || options.tournament.format === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
        if (options.match.groupId || options.match.roundRobinRound) {
          const roundStatus = options.match.roundRobinRound?.stage?.status || 'LIVE';
          options.match.roundRobinRound = {
            id: options.match.roundRobinRoundId || 'round-1',
            stage: {
              id: 'stage-1',
              status: roundStatus,
              tournament: options.tournament,
            }
          };
        } else {
          // Playoff match in GROUP_STAGE_PLAYOFFS uses bracket!
          options.match.bracket = {
            id: options.match.bracketId || 'bracket-1',
            status: options.bracket?.status || BracketStatus.LIVE,
            tournament: options.tournament,
          };
        }
      }
    }

    const mockPrismaTx: any = {
      bracketMatch: {
        findUnique: async (args: any) => {
          if (args.where.id === 'match-1') {
            return options.match;
          }
          if (args.where.id === 'next-match-1') {
            return options.nextMatch;
          }
          return null;
        },
        findFirst: async (args: any) => {
          return null;
        },
        update: async (args: any) => {
          // Record update
          return { id: args.where.id, ...args.data };
        },
      },
      registration: {
        findUnique: async (args: any) => {
          return registrations.find(r => r.id === args.where.id) || null;
        },
      },
      tournament: {
        findUnique: async (args: any) => {
          return options.tournament;
        },
        update: async (args: any) => {
          return options.tournament;
        },
      },
      bracket: {
        update: async (args: any) => {
          return options.bracket;
        },
      },
      organizerProfile: {
        findUnique: async () => {
          return { id: 'org-1', userId: 'user-org' };
        },
      }
    };

    return mockPrismaTx;
  }

  // Inject transaction helper into MatchCompletionService
  (matchCompletionService as any).prisma = {
    $transaction: async (cb: any) => {
      // Create transaction mock dynamically inside cb
      return cb(activeTx);
    }
  };

  let activeTx: any = null;

  // ---------------------------------------------------------------------------
  // TEST 1: Prevent completing an already completed match
  // ---------------------------------------------------------------------------
  console.log('[TEST 1] Prevent completing an already completed match');
  activeTx = buildTxMock({
    match: {
      id: 'match-1',
      status: MatchStatus.COMPLETED,
      playerOneRegistrationId: 'reg-1',
      playerTwoRegistrationId: 'reg-2',
    },
    tournament: {
      id: 'tour-1',
      format: TournamentFormat.SINGLE_ELIMINATION,
      status: TournamentStatus.LIVE,
      organizerProfileId: 'org-1',
    }
  });

  try {
    await matchCompletionService.completeMatch('match-1', 2, 1, 'user-org');
    throw new Error('Test 1 failed: did not throw when match already completed');
  } catch (err: any) {
    if (err.message === 'Match is already completed.') {
      console.log('  ✓ Correctly rejected already completed match.');
    } else {
      throw err;
    }
  }

  // ---------------------------------------------------------------------------
  // TEST 2: Reject invalid negative scores
  // ---------------------------------------------------------------------------
  console.log('[TEST 2] Reject negative scores');
  activeTx = buildTxMock({
    match: {
      id: 'match-1',
      status: MatchStatus.PENDING,
      playerOneRegistrationId: 'reg-1',
      playerTwoRegistrationId: 'reg-2',
    },
    tournament: {
      id: 'tour-1',
      format: TournamentFormat.SINGLE_ELIMINATION,
      status: TournamentStatus.LIVE,
      organizerProfileId: 'org-1',
      ruleSet: { matchFormat: 'BO1' },
    }
  });

  try {
    await matchCompletionService.completeMatch('match-1', -1, 1, 'user-org');
    throw new Error('Test 2 failed: did not reject negative score');
  } catch (err: any) {
    if (err.message === 'Scores cannot be negative.') {
      console.log('  ✓ Correctly rejected negative score.');
    } else {
      throw err;
    }
  }

  // ---------------------------------------------------------------------------
  // TEST 3: Reject draw when allowDraws is false / elimination stage
  // ---------------------------------------------------------------------------
  console.log('[TEST 3] Reject draw when allowDraws is false');
  try {
    await matchCompletionService.completeMatch('match-1', 1, 1, 'user-org');
    throw new Error('Test 3 failed: did not reject draw when allowDraws is false');
  } catch (err: any) {
    if (err.message.includes('not allowed in elimination') || err.message.includes('cannot end in a draw')) {
      console.log('  ✓ Correctly rejected draw when disallowed.');
    } else {
      throw err;
    }
  }

  // ---------------------------------------------------------------------------
  // TEST 4: Reject invalid scores based on BO format (e.g. BO3 but score is 1-0)
  // ---------------------------------------------------------------------------
  console.log('[TEST 4] Reject invalid match score line based on format (BO3 requires 2 wins)');
  activeTx = buildTxMock({
    match: {
      id: 'match-1',
      status: MatchStatus.PENDING,
      playerOneRegistrationId: 'reg-1',
      playerTwoRegistrationId: 'reg-2',
    },
    tournament: {
      id: 'tour-1',
      format: TournamentFormat.SINGLE_ELIMINATION,
      status: TournamentStatus.LIVE,
      organizerProfileId: 'org-1',
      ruleSet: { matchFormat: 'BO3' },
    }
  });

  try {
    await matchCompletionService.completeMatch('match-1', 1, 0, 'user-org');
    throw new Error('Test 4 failed: did not validate BO3 required wins');
  } catch (err: any) {
    if (err.message.includes('Invalid score line for BO3')) {
      console.log('  ✓ Correctly validated required wins for BO3.');
    } else {
      throw err;
    }
  }

  // ---------------------------------------------------------------------------
  // TEST 5: Reject draws on BO1 even if allowDraws flag is true
  // ---------------------------------------------------------------------------
  console.log('[TEST 5] Reject overall draws when matchFormat is BO1 (draws require BO2)');
  activeTx = buildTxMock({
    match: {
      id: 'match-1',
      status: MatchStatus.PENDING,
      playerOneRegistrationId: 'reg-1',
      playerTwoRegistrationId: 'reg-2',
    },
    tournament: {
      id: 'tour-1',
      gameTitle: 'Football',
      format: TournamentFormat.ROUND_ROBIN,
      status: TournamentStatus.LIVE,
      organizerProfileId: 'org-1',
      ruleSet: { matchFormat: 'BO1', allowDraws: true },
    }
  });

  try {
    await matchCompletionService.completeMatch('match-1', 1, 1, 'user-org');
    throw new Error('Test 5 failed: allowed BO1 overall draw');
  } catch (err: any) {
    if (err.message.includes('only allowed when matchFormat is BO2')) {
      console.log('  ✓ Correctly validated that overall draws require BO2.');
    } else {
      throw err;
    }
  }

  // ---------------------------------------------------------------------------
  // TEST 6: Reject when participating players do not belong/exist or are not approved
  // ---------------------------------------------------------------------------
  console.log('[TEST 6] Reject when participating players are invalid/not approved');
  activeTx = buildTxMock({
    match: {
      id: 'match-1',
      status: MatchStatus.PENDING,
      playerOneRegistrationId: 'reg-1',
      playerTwoRegistrationId: 'reg-unapproved',
    },
    tournament: {
      id: 'tour-1',
      format: TournamentFormat.SINGLE_ELIMINATION,
      status: TournamentStatus.LIVE,
      organizerProfileId: 'org-1',
      ruleSet: { matchFormat: 'BO1' },
    },
    registrations: [
      { id: 'reg-1', tournamentId: 'tour-1', status: 'APPROVED' },
      { id: 'reg-unapproved', tournamentId: 'tour-1', status: 'PENDING' },
    ]
  });

  try {
    await matchCompletionService.completeMatch('match-1', 1, 0, 'user-org');
    throw new Error('Test 6 failed: allowed unapproved player registration');
  } catch (err: any) {
    if (err.message.includes('Player two registration is invalid')) {
      console.log('  ✓ Correctly rejected unapproved player registration.');
    } else {
      throw err;
    }
  }

  // ---------------------------------------------------------------------------
  // TEST 7: Prevent editing locked matches in completed stages
  // ---------------------------------------------------------------------------
  console.log('[TEST 7] Prevent editing locked matches in completed stages');
  activeTx = buildTxMock({
    match: {
      id: 'match-1',
      status: MatchStatus.PENDING,
      playerOneRegistrationId: 'reg-1',
      playerTwoRegistrationId: 'reg-2',
      roundRobinRound: {
        stage: {
          id: 'stage-1',
          status: 'COMPLETED',
        }
      }
    },
    tournament: {
      id: 'tour-1',
      format: TournamentFormat.ROUND_ROBIN,
      status: TournamentStatus.LIVE,
      organizerProfileId: 'org-1',
      ruleSet: { matchFormat: 'BO1' },
    }
  });

  try {
    await matchCompletionService.completeMatch('match-1', 1, 0, 'user-org');
    throw new Error('Test 7 failed: edited locked match in completed stage');
  } catch (err: any) {
    if (err.message.includes('tournament stage is already completed')) {
      console.log('  ✓ Correctly rejected editing match in completed stage.');
    } else {
      throw err;
    }
  }

  // ---------------------------------------------------------------------------
  // TEST 8: Execute Round Robin completion workflow & standings recalculation
  // ---------------------------------------------------------------------------
  console.log('[TEST 8] Execute Round Robin completion & standings recalculation');
  standingsUpdated = false;
  activeTx = buildTxMock({
    match: {
      id: 'match-1',
      status: MatchStatus.PENDING,
      playerOneRegistrationId: 'reg-1',
      playerTwoRegistrationId: 'reg-2',
      roundRobinRound: {
        stage: {
          id: 'stage-1',
          status: 'LIVE',
        }
      }
    },
    tournament: {
      id: 'tour-1',
      format: TournamentFormat.ROUND_ROBIN,
      status: TournamentStatus.LIVE,
      organizerProfileId: 'org-1',
      ruleSet: { matchFormat: 'BO1' },
    }
  });

  await matchCompletionService.completeMatch('match-1', 1, 0, 'user-org');
  if (standingsUpdated) {
    console.log('  ✓ Successfully recalculated Round Robin standings.');
  } else {
    throw new Error('Test 8 failed: Round Robin standings were not recalculated.');
  }

  // ---------------------------------------------------------------------------
  // TEST 9: Execute Group Stage match completion, standing update & skip playoff auto-gen
  // ---------------------------------------------------------------------------
  console.log('[TEST 9] Execute Group Stage (GROUP_STAGE_PLAYOFFS) match completion');
  standingsUpdated = false;
  activeTx = buildTxMock({
    match: {
      id: 'match-1',
      groupId: 'group-A',
      status: MatchStatus.PENDING,
      playerOneRegistrationId: 'reg-1',
      playerTwoRegistrationId: 'reg-2',
      roundRobinRound: {
        stage: {
          id: 'stage-1',
          status: 'LIVE',
        }
      }
    },
    tournament: {
      id: 'tour-1',
      format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
      status: TournamentStatus.LIVE,
      organizerProfileId: 'org-1',
      ruleSet: { matchFormat: 'BO1' },
    }
  });

  await matchCompletionService.completeMatch('match-1', 1, 0, 'user-org');
  if (standingsUpdated) {
    console.log('  ✓ Recalculated standings inside Group Stage match.');
  } else {
    throw new Error('Test 9 failed: Group Stage standings were not updated.');
  }

  // ---------------------------------------------------------------------------
  // TEST 10: Downstream propagation for Playoff match (GROUP_STAGE_PLAYOFFS, groupId is null)
  // ---------------------------------------------------------------------------
  console.log('[TEST 10] Downstream propagation for Playoff stage match (groupId is null)');
  let playoffPropagated = false;
  activeTx = buildTxMock({
    match: {
      id: 'match-1',
      bracketId: 'bracket-1',
      nextMatchId: 'next-match-1',
      nextMatchSlot: NextMatchSlot.PLAYER_ONE,
      status: MatchStatus.PENDING,
      playerOneRegistrationId: 'reg-1',
      playerTwoRegistrationId: 'reg-2',
    },
    nextMatch: {
      id: 'next-match-1',
      playerOneRegistrationId: null,
      playerTwoRegistrationId: 'reg-3',
      status: MatchStatus.PENDING,
    },
    tournament: {
      id: 'tour-1',
      format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
      status: TournamentStatus.LIVE,
      organizerProfileId: 'org-1',
      ruleSet: { matchFormat: 'BO1' },
    },
    bracket: {
      id: 'bracket-1',
      status: BracketStatus.LIVE,
    }
  });

  // Inject a capture to verify update is called for downstream match
  const origUpdate = activeTx.bracketMatch.update;
  activeTx.bracketMatch.update = async (args: any) => {
    if (args.where.id === 'next-match-1' && args.data.playerOneRegistrationId === 'reg-1') {
      playoffPropagated = true;
    }
    return origUpdate(args);
  };

  await matchCompletionService.completeMatch('match-1', 1, 0, 'user-org');
  if (playoffPropagated) {
    console.log('  ✓ Successfully completed playoff stage match and propagated winner downstream.');
  } else {
    throw new Error('Test 10 failed: Playoff winner was not propagated downstream.');
  }

  console.log('================================================================');
  console.log('ALL MATCH COMPLETION UNIFICATION TESTS PASSED SUCCESSFULLY! ✓');
  console.log('================================================================');
}

runTests().catch(err => {
  console.error('❌ Verification failed with error:', err);
  process.exit(1);
});
