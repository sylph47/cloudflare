import { DisputesService } from '../src/modules/disputes/disputes.service';
import { MatchCompletionService } from '../src/modules/brackets/match-completion.service';
import { DisputeStatus, MatchStatus, TournamentStatus, TournamentFormat, BracketStatus, NextMatchSlot } from '@prisma/client';

async function runTests() {
  console.log('================================================================');
  console.log('STARTING MATCH DISPUTES SYSTEM VERIFICATION');
  console.log('================================================================');

  const dummyPrisma: any = {};
  const disputesService = new DisputesService(dummyPrisma as any);

  // Helper to build a transaction context mock
  function buildTxMock(options: {
    match: any;
    tournament: any;
    registrations?: any[];
    disputes?: any[];
    memberships?: any[];
    bracket?: any;
  }) {
    const registrations = options.registrations || [];
    const disputes = options.disputes || [];
    const memberships = options.memberships || [];

    if (options.tournament) {
      if (options.match) {
        options.match.bracket = {
          id: options.match.bracketId || 'bracket-1',
          status: options.bracket?.status || BracketStatus.LIVE,
          tournament: options.tournament,
        };
      }
    }

    const mockPrismaTx: any = {
      bracketMatch: {
        findUnique: async (args: any) => {
          if (args.where.id === 'match-1') {
            return options.match;
          }
          return null;
        },
      },
      matchDispute: {
        findFirst: async (args: any) => {
          // Mock findFirst logic based on the passed disputes
          const matchId = args.where.matchId;
          const statusIn = args.where.status?.in;
          const regId = args.where.registrationId;

          return disputes.find(d => {
            if (d.matchId !== matchId) return false;
            if (statusIn && !statusIn.includes(d.status)) return false;
            if (regId && d.registrationId !== regId) return false;
            return true;
          }) || null;
        },
        findUnique: async (args: any) => {
          return disputes.find(d => d.id === args.where.id) || null;
        },
        create: async (args: any) => {
          return { id: 'disp-new', ...args.data };
        },
        update: async (args: any) => {
          const index = disputes.findIndex(d => d.id === args.where.id);
          if (index !== -1) {
            disputes[index] = { ...disputes[index], ...args.data };
            return disputes[index];
          }
          return { id: args.where.id, ...args.data };
        },
      },
      organizerProfile: {
        findUnique: async (args: any) => {
          if (args.where.id === 'org-1') {
            return { id: 'org-1', userId: 'user-org' };
          }
          return null;
        },
      },
      teamMember: {
        findFirst: async (args: any) => {
          const teamId = args.where.teamId;
          const userId = args.where.playerProfile?.userId;
          return memberships.find(m => m.teamId === teamId && m.userId === userId) || null;
        },
      }
    };

    return mockPrismaTx;
  }

  // Inject transaction helper into DisputesService
  (disputesService as any).prisma = {
    $transaction: async (cb: any) => {
      return cb(activeTx);
    }
  };

  let activeTx: any = null;

  // ---------------------------------------------------------------------------
  // TEST 1: Reject dispute submission on unfinished matches
  // ---------------------------------------------------------------------------
  console.log('[TEST 1] Prevent disputes on unfinished matches');
  activeTx = buildTxMock({
    match: {
      id: 'match-1',
      status: MatchStatus.PENDING,
    },
    tournament: {
      id: 'tour-1',
      status: TournamentStatus.LIVE,
    }
  });

  try {
    await disputesService.submitDispute('match-1', { id: 'user-p1', role: 'PLAYER' } as any, { reason: 'Unfair play' });
    throw new Error('Test 1 failed: allowed dispute on unfinished match');
  } catch (err: any) {
    if (err.message === 'Cannot submit a dispute on an unfinished match.') {
      console.log('  ✓ Correctly rejected dispute on unfinished match.');
    } else {
      throw err;
    }
  }

  // ---------------------------------------------------------------------------
  // TEST 2: Prevent disputes after tournament is completed
  // ---------------------------------------------------------------------------
  console.log('[TEST 2] Prevent disputes after the tournament is completed');
  activeTx = buildTxMock({
    match: {
      id: 'match-1',
      status: MatchStatus.COMPLETED,
    },
    tournament: {
      id: 'tour-1',
      status: TournamentStatus.COMPLETED,
    }
  });

  try {
    await disputesService.submitDispute('match-1', { id: 'user-p1', role: 'PLAYER' } as any, { reason: 'Cheating' });
    throw new Error('Test 2 failed: allowed dispute after tournament completed');
  } catch (err: any) {
    if (err.message === 'Cannot submit a dispute after the tournament has been completed.') {
      console.log('  ✓ Correctly rejected dispute on completed tournament.');
    } else {
      throw err;
    }
  }

  // ---------------------------------------------------------------------------
  // TEST 3: Reject non-participant dispute submission
  // ---------------------------------------------------------------------------
  console.log('[TEST 3] Reject dispute submission by non-participating players');
  activeTx = buildTxMock({
    match: {
      id: 'match-1',
      status: MatchStatus.COMPLETED,
      playerOneRegistration: {
        id: 'reg-p1',
        playerProfile: { userId: 'user-p1' },
      },
      playerTwoRegistration: {
        id: 'reg-p2',
        playerProfile: { userId: 'user-p2' },
      },
    },
    tournament: {
      id: 'tour-1',
      status: TournamentStatus.LIVE,
    }
  });

  try {
    await disputesService.submitDispute('match-1', { id: 'user-intruder', role: 'PLAYER' } as any, { reason: 'Cheating' });
    throw new Error('Test 3 failed: allowed outsider to dispute match');
  } catch (err: any) {
    if (err.message === 'Only tournament participants may submit disputes.') {
      console.log('  ✓ Correctly rejected outsider dispute submission.');
    } else {
      throw err;
    }
  }

  // ---------------------------------------------------------------------------
  // TEST 4: Allow eligible participant to submit dispute
  // ---------------------------------------------------------------------------
  console.log('[TEST 4] Allow eligible participant to submit dispute (SOLO)');
  activeTx = buildTxMock({
    match: {
      id: 'match-1',
      status: MatchStatus.COMPLETED,
      playerOneRegistration: {
        id: 'reg-p1',
        playerProfile: { userId: 'user-p1' },
      },
      playerTwoRegistration: {
        id: 'reg-p2',
        playerProfile: { userId: 'user-p2' },
      },
    },
    tournament: {
      id: 'tour-1',
      status: TournamentStatus.LIVE,
    }
  });

  const dispute = await disputesService.submitDispute('match-1', { id: 'user-p1', role: 'PLAYER' } as any, { reason: 'Incorrect scores reported' });
  if (dispute && dispute.registrationId === 'reg-p1') {
    console.log('  ✓ Correctly permitted solo participant to file a dispute.');
  } else {
    throw new Error('Test 4 failed: dispute creation failed or wrong participant matched');
  }

  // ---------------------------------------------------------------------------
  // TEST 5: Prevent duplicate active disputes for the same match
  // ---------------------------------------------------------------------------
  console.log('[TEST 5] Prevent duplicate active disputes for the same match');
  activeTx = buildTxMock({
    match: {
      id: 'match-1',
      status: MatchStatus.COMPLETED,
      playerOneRegistration: {
        id: 'reg-p1',
        playerProfile: { userId: 'user-p1' },
      },
      playerTwoRegistration: {
        id: 'reg-p2',
        playerProfile: { userId: 'user-p2' },
      },
    },
    tournament: {
      id: 'tour-1',
      status: TournamentStatus.LIVE,
    },
    disputes: [
      {
        id: 'disp-1',
        matchId: 'match-1',
        registrationId: 'reg-p1',
        status: DisputeStatus.OPEN,
      }
    ]
  });

  try {
    await disputesService.submitDispute('match-1', { id: 'user-p2', role: 'PLAYER' } as any, { reason: 'Cheating' });
    throw new Error('Test 5 failed: allowed duplicate active dispute');
  } catch (err: any) {
    if (err.message === 'An active dispute already exists for this match.') {
      console.log('  ✓ Correctly blocked duplicate active dispute.');
    } else {
      throw err;
    }
  }

  // ---------------------------------------------------------------------------
  // TEST 6: Prevent same participant from submitting multiple disputes for the same match
  // ---------------------------------------------------------------------------
  console.log('[TEST 6] Allow only one dispute per eligible participant/registration per match');
  activeTx = buildTxMock({
    match: {
      id: 'match-1',
      status: MatchStatus.COMPLETED,
      playerOneRegistration: {
        id: 'reg-p1',
        playerProfile: { userId: 'user-p1' },
      },
      playerTwoRegistration: {
        id: 'reg-p2',
        playerProfile: { userId: 'user-p2' },
      },
    },
    tournament: {
      id: 'tour-1',
      status: TournamentStatus.LIVE,
    },
    disputes: [
      {
        id: 'disp-1',
        matchId: 'match-1',
        registrationId: 'reg-p1',
        status: DisputeStatus.REJECTED, // previous one was rejected
      }
    ]
  });

  try {
    await disputesService.submitDispute('match-1', { id: 'user-p1', role: 'PLAYER' } as any, { reason: 'Another dispute attempt' });
    throw new Error('Test 6 failed: allowed participant to submit multiple disputes');
  } catch (err: any) {
    if (err.message === 'You have already submitted a dispute for this match.') {
      console.log('  ✓ Correctly enforced limit of one dispute per participant.');
    } else {
      throw err;
    }
  }

  // ---------------------------------------------------------------------------
  // TEST 7: Allow team members to file disputes for their team registrations
  // ---------------------------------------------------------------------------
  console.log('[TEST 7] Allow team members to file disputes for team registrations');
  activeTx = buildTxMock({
    match: {
      id: 'match-1',
      status: MatchStatus.COMPLETED,
      playerOneRegistration: {
        id: 'reg-team-1',
        teamId: 'team-1',
      },
      playerTwoRegistration: {
        id: 'reg-team-2',
        teamId: 'team-2',
      },
    },
    tournament: {
      id: 'tour-1',
      status: TournamentStatus.LIVE,
    },
    memberships: [
      { teamId: 'team-1', userId: 'user-captain-1' }
    ]
  });

  const teamDispute = await disputesService.submitDispute('match-1', { id: 'user-captain-1', role: 'PLAYER' } as any, { reason: 'Team reported wrong results' });
  if (teamDispute && teamDispute.registrationId === 'reg-team-1') {
    console.log('  ✓ Correctly resolved team membership and created team dispute.');
  } else {
    throw new Error('Test 7 failed: team dispute creation failed');
  }

  // ---------------------------------------------------------------------------
  // TEST 8: Verify only tournament organizer or admin can resolve/reject disputes
  // ---------------------------------------------------------------------------
  console.log('[TEST 8] Enforce organizer or admin role on resolution/rejection');
  activeTx = buildTxMock({
    match: {
      id: 'match-1',
      status: MatchStatus.COMPLETED,
    },
    tournament: {
      id: 'tour-1',
      organizerProfileId: 'org-1',
      status: TournamentStatus.LIVE,
    },
    disputes: [
      {
        id: 'disp-1',
        matchId: 'match-1',
        registrationId: 'reg-p1',
        status: DisputeStatus.OPEN,
        match: {
          bracket: {
            tournament: {
              id: 'tour-1',
              organizerProfileId: 'org-1',
            }
          }
        }
      }
    ]
  });

  // Try as normal player (should fail)
  try {
    await disputesService.resolveDispute('disp-1', { id: 'user-p1', role: 'PLAYER' } as any, { resolutionNotes: 'Resolved' });
    throw new Error('Test 8 failed: allowed normal player to resolve dispute');
  } catch (err: any) {
    if (err.message.includes('Only tournament organizers or administrators')) {
      console.log('  ✓ Correctly rejected non-organizer resolution.');
    } else {
      throw err;
    }
  }

  // Try as tournament organizer (should pass)
  const resolved = await disputesService.resolveDispute('disp-1', { id: 'user-org', role: 'PLAYER' } as any, { resolutionNotes: 'Correct scores applied' });
  if (resolved && resolved.status === DisputeStatus.RESOLVED) {
    console.log('  ✓ Successfully allowed tournament organizer to resolve dispute.');
  } else {
    throw new Error('Test 8 failed: organizer resolution failed');
  }

  // Try as system admin (should pass)
  // reset status to OPEN
  activeTx.matchDispute.update({ where: { id: 'disp-1' }, data: { status: DisputeStatus.OPEN } });
  const rejectedByAdmin = await disputesService.rejectDispute('disp-1', { id: 'user-admin', role: 'ADMIN' } as any, { resolutionNotes: 'Invalid evidence' });
  if (rejectedByAdmin && rejectedByAdmin.status === DisputeStatus.REJECTED) {
    console.log('  ✓ Successfully allowed system administrator to reject dispute.');
  } else {
    throw new Error('Test 8 failed: admin rejection failed');
  }

  // ---------------------------------------------------------------------------
  // TEST 9: Lock score modification when dispute is active
  // ---------------------------------------------------------------------------
  console.log('[TEST 9] Verify Match Completion service locks score edits during active dispute');
  
  const mockSwissStandingsService: any = { updateStandings: async () => {} };
  const mockRoundRobinStandingsService: any = { updateStandings: async () => {} };

  const matchCompletionService = new MatchCompletionService(
    dummyPrisma as any,
    mockSwissStandingsService,
    mockRoundRobinStandingsService,
  );

  // Helper to trigger cb
  (matchCompletionService as any).prisma = {
    $transaction: async (cb: any) => {
      return cb(activeTx);
    }
  };

  activeTx = buildTxMock({
    match: {
      id: 'match-1',
      status: MatchStatus.PENDING,
      playerOneRegistrationId: 'reg-p1',
      playerTwoRegistrationId: 'reg-p2',
    },
    tournament: {
      id: 'tour-1',
      organizerProfileId: 'org-1',
      status: TournamentStatus.LIVE,
      ruleSet: { matchFormat: 'BO1' },
    },
    disputes: [
      {
        id: 'disp-1',
        matchId: 'match-1',
        registrationId: 'reg-p1',
        status: DisputeStatus.UNDER_REVIEW, // active dispute!
      }
    ]
  });

  try {
    await matchCompletionService.completeMatch('match-1', 1, 0, 'user-org');
    throw new Error('Test 9 failed: allowed score modification during active dispute');
  } catch (err: any) {
    if (err.message.includes('Cannot modify scores for a match with an active dispute')) {
      console.log('  ✓ Match Completion service correctly blocked score modification during active dispute.');
    } else {
      throw err;
    }
  }

  console.log('================================================================');
  console.log('ALL MATCH DISPUTES TESTS PASSED SUCCESSFULLY! ✓');
  console.log('================================================================');
}

runTests().catch(err => {
  console.error('❌ Dispute verification failed:', err);
  process.exit(1);
});
