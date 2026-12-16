import { MatchCompletionService } from '../src/modules/brackets/match-completion.service';
import { MatchStatus, BracketStatus, TournamentStatus, TournamentFormat, NextMatchSlot, BracketSide } from '@prisma/client';

async function runTests() {
  console.log('================================================================');
  console.log('STARTING MATCH UNDO / REVERT VERIFICATION');
  console.log('================================================================');

  let db: Record<string, any> = {
    matches: {},
    tournaments: {},
    brackets: {},
    organizers: {},
    registrations: {},
    disputes: {},
    logs: [],
  };

  const createMockTx = () => ({
    bracketMatch: {
      findUnique: async ({ where, include }: any) => {
        const m = db.matches[where.id];
        if (!m) return null;
        const res = { ...m };
        if (include?.bracket) {
          res.bracket = db.brackets[m.bracketId];
          if (res.bracket && include.bracket.include?.tournament) {
            res.bracket.tournament = db.tournaments[res.bracket.tournamentId];
          }
        }
        if (include?.playerOneRegistration) {
          res.playerOneRegistration = db.registrations[m.playerOneRegistrationId];
        }
        if (include?.playerTwoRegistration) {
          res.playerTwoRegistration = db.registrations[m.playerTwoRegistrationId];
        }
        if (include?.winnerRegistration) {
          res.winnerRegistration = db.registrations[m.winnerRegistrationId];
        }
        return res;
      },
      findFirst: async ({ where }: any) => {
        for (const m of Object.values(db.matches) as any[]) {
          let match = true;
          if (where.bracketId && m.bracketId !== where.bracketId) match = false;
          if (where.bracketSide && m.bracketSide !== where.bracketSide) match = false;
          if (where.isGrandFinalReset !== undefined && m.isGrandFinalReset !== where.isGrandFinalReset) match = false;
          if (where.status && m.status !== where.status) match = false;
          if (match) return m;
        }
        return null;
      },
      update: async ({ where, data }: any) => {
        const m = db.matches[where.id];
        if (!m) throw new Error(`Match ${where.id} not found`);
        Object.assign(m, data);
        return m;
      },
      delete: async ({ where }: any) => {
        delete db.matches[where.id];
        return { id: where.id };
      },
      create: async ({ data }: any) => {
        const id = data.id || `match-${Date.now()}-${Math.random()}`;
        const newMatch = { id, ...data };
        db.matches[id] = newMatch;
        return newMatch;
      }
    },
    tournament: {
      findUnique: async ({ where }: any) => {
        return db.tournaments[where.id] || null;
      },
      update: async ({ where, data }: any) => {
        const t = db.tournaments[where.id];
        if (!t) throw new Error(`Tournament ${where.id} not found`);
        Object.assign(t, data);
        return t;
      }
    },
    bracket: {
      findUnique: async ({ where }: any) => {
        return db.brackets[where.id] || null;
      },
      update: async ({ where, data }: any) => {
        const b = db.brackets[where.id];
        if (!b) throw new Error(`Bracket ${where.id} not found`);
        Object.assign(b, data);
        return b;
      }
    },
    organizerProfile: {
      findUnique: async ({ where }: any) => {
        return db.organizers[where.id] || null;
      }
    },
    registration: {
      findUnique: async ({ where }: any) => {
        return db.registrations[where.id] || null;
      }
    },
    matchDispute: {
      findFirst: async ({ where }: any) => {
        return db.disputes[where.matchId] || null;
      }
    }
  });

  const mockPrisma: any = {
    $transaction: async (cb: any) => {
      return cb(createMockTx());
    }
  };

  const mockSwissStandings: any = {
    updateStandings: async () => {}
  };
  const mockRoundRobinStandings: any = {
    updateStandings: async () => {}
  };
  const mockNotifications: any = {
    create: async () => {}
  };
  const mockAuditLogs: any = {
    recordLog: async () => {},
    logAction: async () => {}
  };
  const mockCache: any = {
    invalidateTournament: async () => {}
  };

  const service = new MatchCompletionService(
    mockPrisma,
    mockSwissStandings,
    mockRoundRobinStandings,
    mockNotifications,
    mockAuditLogs,
    mockCache
  );

  // Setup initial mock DB
  const setupDb = () => {
    db = {
      tournaments: {
        'tour-1': {
          id: 'tour-1',
          format: TournamentFormat.SINGLE_ELIMINATION,
          status: TournamentStatus.LIVE,
          organizerProfileId: 'org-1',
          championRegistrationId: null,
          ruleSet: { matchFormat: 'BO1', allowDraws: false }
        }
      },
      organizers: {
        'org-1': {
          id: 'org-1',
          userId: 'user-organizer'
        }
      },
      brackets: {
        'bracket-1': {
          id: 'bracket-1',
          tournamentId: 'tour-1',
          status: BracketStatus.LIVE
        }
      },
      registrations: {
        'reg-1': { id: 'reg-1', tournamentId: 'tour-1', status: 'APPROVED' },
        'reg-2': { id: 'reg-2', tournamentId: 'tour-1', status: 'APPROVED' },
        'reg-3': { id: 'reg-3', tournamentId: 'tour-1', status: 'APPROVED' },
        'reg-4': { id: 'reg-4', tournamentId: 'tour-1', status: 'APPROVED' },
      },
      matches: {
        'match-semis-1': {
          id: 'match-semis-1',
          bracketId: 'bracket-1',
          round: 1,
          matchNumber: 1,
          playerOneRegistrationId: 'reg-1',
          playerTwoRegistrationId: 'reg-2',
          nextMatchId: 'match-final',
          nextMatchSlot: NextMatchSlot.PLAYER_ONE,
          status: MatchStatus.READY,
          playerOneScore: 0,
          playerTwoScore: 0,
          winnerRegistrationId: null,
          isGrandFinalReset: false,
          bracketSide: BracketSide.WINNERS
        },
        'match-semis-2': {
          id: 'match-semis-2',
          bracketId: 'bracket-1',
          round: 1,
          matchNumber: 2,
          playerOneRegistrationId: 'reg-3',
          playerTwoRegistrationId: 'reg-4',
          nextMatchId: 'match-final',
          nextMatchSlot: NextMatchSlot.PLAYER_TWO,
          status: MatchStatus.READY,
          playerOneScore: 0,
          playerTwoScore: 0,
          winnerRegistrationId: null,
          isGrandFinalReset: false,
          bracketSide: BracketSide.WINNERS
        },
        'match-final': {
          id: 'match-final',
          bracketId: 'bracket-1',
          round: 2,
          matchNumber: 1,
          playerOneRegistrationId: null,
          playerTwoRegistrationId: null,
          nextMatchId: null,
          nextMatchSlot: null,
          status: MatchStatus.PENDING,
          playerOneScore: 0,
          playerTwoScore: 0,
          winnerRegistrationId: null,
          isGrandFinalReset: false,
          bracketSide: BracketSide.WINNERS
        }
      },
      disputes: {},
      logs: []
    };
  };

  // ---------------------------------------------------------------------------
  // TEST 1: Complete Semis 1 (Player 1 wins), verify propagation to Finals
  // ---------------------------------------------------------------------------
  setupDb();
  console.log('[TEST 1] Complete Semifinal 1 (reg-1 wins vs reg-2)');
  await service.completeMatch('match-semis-1', 2, 0, 'user-organizer', 'A');
  
  if (db.matches['match-semis-1'].status !== MatchStatus.COMPLETED) {
    throw new Error('Semis 1 should be COMPLETED');
  }
  if (db.matches['match-semis-1'].winnerRegistrationId !== 'reg-1') {
    throw new Error('Winner should be reg-1');
  }
  if (db.matches['match-final'].playerOneRegistrationId !== 'reg-1') {
    throw new Error('Finals playerOne should be reg-1');
  }
  if (db.matches['match-final'].status !== MatchStatus.PENDING) {
    throw new Error('Finals should still be PENDING (waiting for semis 2)');
  }
  console.log('  ✓ Match completed and winner propagated to next match.');

  // ---------------------------------------------------------------------------
  // TEST 2: Undo / Revert Semis 1
  // ---------------------------------------------------------------------------
  console.log('[TEST 2] Revert Semifinal 1 match result');
  await service.revertMatch('match-semis-1', 'user-organizer');

  if (db.matches['match-semis-1'].status !== MatchStatus.READY) {
    throw new Error(`Semis 1 status should be READY, was ${db.matches['match-semis-1'].status}`);
  }
  if (db.matches['match-semis-1'].winnerRegistrationId !== null) {
    throw new Error('Semis 1 winnerRegistrationId should be null');
  }
  if (db.matches['match-semis-1'].playerOneScore !== 0 || db.matches['match-semis-1'].playerTwoScore !== 0) {
    throw new Error('Semis 1 scores should be reset to 0');
  }
  if (db.matches['match-final'].playerOneRegistrationId !== null) {
    throw new Error('Finals playerOne should be cleared to null');
  }
  console.log('  ✓ Match result reverted, scores cleared, downstream slot cleared.');

  // ---------------------------------------------------------------------------
  // TEST 3: Submit different winner (Player 2 wins vs Player 1)
  // ---------------------------------------------------------------------------
  console.log('[TEST 3] Re-submit different winner (reg-2 wins vs reg-1)');
  await service.completeMatch('match-semis-1', 1, 2, 'user-organizer', 'B');

  if (db.matches['match-semis-1'].status !== MatchStatus.COMPLETED) {
    throw new Error('Semis 1 should be COMPLETED again');
  }
  if (db.matches['match-semis-1'].winnerRegistrationId !== 'reg-2') {
    throw new Error('Winner should now be reg-2');
  }
  if (db.matches['match-final'].playerOneRegistrationId !== 'reg-2') {
    throw new Error('Finals playerOne should now be reg-2');
  }
  console.log('  ✓ New winner (reg-2) submitted and successfully propagated.');

  // ---------------------------------------------------------------------------
  // TEST 4: Prevent undo if downstream match is already completed
  // ---------------------------------------------------------------------------
  console.log('[TEST 4] Prevent undo if downstream match is already completed');
  // Complete semis 2
  await service.completeMatch('match-semis-2', 2, 0, 'user-organizer', 'A');
  // Complete final match
  await service.completeMatch('match-final', 2, 1, 'user-organizer', 'A');

  if (db.tournaments['tour-1'].status !== TournamentStatus.COMPLETED) {
    throw new Error('Tournament should be COMPLETED');
  }

  // Attempting to undo semis 1 now should fail because final is completed!
  try {
    await service.revertMatch('match-semis-1', 'user-organizer');
    throw new Error('Should have thrown error because downstream match is completed');
  } catch (err: any) {
    if (err.message.includes('downstream match')) {
      console.log('  ✓ Correctly prevented resetting match with completed downstream match.');
    } else {
      throw err;
    }
  }

  // ---------------------------------------------------------------------------
  // TEST 5: Revert Grand Final match -> Reverts Tournament Completion
  // ---------------------------------------------------------------------------
  console.log('[TEST 5] Revert Final match -> Reverts Tournament Completion');
  await service.revertMatch('match-final', 'user-organizer');

  if (db.matches['match-final'].status !== MatchStatus.READY) {
    throw new Error(`Final match status should be READY, was ${db.matches['match-final'].status}`);
  }
  if (db.tournaments['tour-1'].status !== TournamentStatus.LIVE) {
    throw new Error(`Tournament status should be LIVE, was ${db.tournaments['tour-1'].status}`);
  }
  if (db.tournaments['tour-1'].championRegistrationId !== null) {
    throw new Error('Tournament champion should be null');
  }
  console.log('  ✓ Final match reverted, tournament status reverted to LIVE, champion cleared.');

  // ---------------------------------------------------------------------------
  // TEST 6: Unauthorized user cannot revert match
  // ---------------------------------------------------------------------------
  console.log('[TEST 6] Unauthorized user cannot revert match');
  try {
    await service.revertMatch('match-semis-2', 'malicious-user');
    throw new Error('Should have thrown ForbiddenException');
  } catch (err: any) {
    if (err.status === 403 || err.message.includes('Only the tournament organizer')) {
      console.log('  ✓ Correctly rejected unauthorized revert request.');
    } else {
      throw err;
    }
  }

  console.log('================================================================');
  console.log('ALL MATCH UNDO / REVERT VERIFICATION TESTS PASSED SUCCESSFULLY! 🎉');
  console.log('================================================================');
}

runTests().catch(err => {
  console.error('❌ Verification failed with error:', err);
  process.exit(1);
});
