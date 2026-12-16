/**
 * Backend Match Scoring Authorization & Referee Assignment Verification Suite
 *
 * Verifies:
 * 1. Allow an authenticated referee to enter and submit scores for a match when explicitly assigned.
 * 2. Keep organizer scoring permissions unchanged.
 * 3. Do not grant scoring permissions to referees for matches they are NOT assigned to.
 * 4. Enforce authorization in backend API (ForbiddenException for unauthorized users).
 * 5. Preserve user's primary PLAYER identity and role separation.
 * 6. Follow match result workflow, validation, and bracket progression.
 */

import { MatchCompletionService } from '../Bracketchamp-Backend-main/src/modules/brackets/match-completion.service';
import { Role } from '../Bracketchamp-Backend-main/src/modules/officials/officials.service';
import { ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    passed++;
    console.log(`  ✓ ${testName}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${testName}${detail ? ` (${detail})` : ''}`);
  }
}

function assertEquals(actual: any, expected: any, testName: string) {
  if (actual === expected) {
    passed++;
    console.log(`  ✓ ${testName}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${testName} (expected: ${JSON.stringify(expected)}, got: ${JSON.stringify(actual)})`);
  }
}

async function runScoringTests() {
  console.log('================================================================');
  console.log('STARTING REFEREE MATCH SCORING PERMISSIONS VERIFICATION SUITE');
  console.log('================================================================\n');

  // Set up in-memory mock state
  const organizerUser = {
    id: 'user-org-1',
    role: Role.ORGANIZER,
    displayName: 'Tournament Organizer'
  };

  const assignedRefPlayer = {
    id: 'user-ref-player-1',
    role: Role.PLAYER, // Crucial: role is PLAYER, preserving competitor identity
    displayName: 'Assigned Referee (Player)'
  };

  const unassignedRefPlayer = {
    id: 'user-ref-player-2',
    role: Role.PLAYER,
    displayName: 'Unassigned Referee (Player)'
  };

  const regularPlayer = {
    id: 'user-player-3',
    role: Role.PLAYER,
    displayName: 'Regular Competitor'
  };

  const tournamentId = 'tourney-uuid-1';
  const organizerProfileId = 'org-profile-1';

  const tournament = {
    id: tournamentId,
    organizerProfileId,
    status: 'LIVE',
    ruleSet: {
      matchFormat: 'BO3',
      scoreReporting: 'ORGANIZER_ONLY',
      requireOfficialApproval: false,
      requireScreenshotEvidence: false,
    },
    organizerProfile: {
      id: organizerProfileId,
      userId: organizerUser.id
    }
  };

  const bracket = {
    id: 'bracket-uuid-1',
    tournamentId,
    status: 'LIVE',
    totalRounds: 2
  };

  const match1 = {
    id: 'match-uuid-1',
    bracketId: bracket.id,
    bracket,
    round: 1,
    matchNumber: 1,
    playerOneRegistrationId: 'reg-p1',
    playerTwoRegistrationId: 'reg-p2',
    playerOneRegistration: { id: 'reg-p1', playerProfile: { userId: 'p1' } },
    playerTwoRegistration: { id: 'reg-p2', playerProfile: { userId: 'p2' } },
    playerOneScore: 0,
    playerTwoScore: 0,
    status: 'READY',
    isBye: false,
    bracketSide: 'WINNERS',
    nextMatchId: 'match-uuid-final',
    nextMatchSlot: 'PLAYER_ONE'
  };

  const match2 = {
    id: 'match-uuid-2',
    bracketId: bracket.id,
    bracket,
    round: 1,
    matchNumber: 2,
    playerOneRegistrationId: 'reg-p3',
    playerTwoRegistrationId: 'reg-p4',
    playerOneRegistration: { id: 'reg-p3', playerProfile: { userId: 'p3' } },
    playerTwoRegistration: { id: 'reg-p4', playerProfile: { userId: 'p4' } },
    playerOneScore: 0,
    playerTwoScore: 0,
    status: 'READY',
    isBye: false,
    bracketSide: 'WINNERS',
    nextMatchId: 'match-uuid-final',
    nextMatchSlot: 'PLAYER_TWO'
  };

  const match3 = {
    id: 'match-uuid-3',
    bracketId: bracket.id,
    bracket,
    round: 1,
    matchNumber: 3,
    playerOneRegistrationId: 'reg-p1',
    playerTwoRegistrationId: 'reg-p2',
    playerOneRegistration: { id: 'reg-p1', playerProfile: { userId: 'p1' } },
    playerTwoRegistration: { id: 'reg-p2', playerProfile: { userId: 'p2' } },
    playerOneScore: 0,
    playerTwoScore: 0,
    status: 'READY',
    isBye: false,
    bracketSide: 'WINNERS'
  };

  const bracket2 = {
    id: 'bracket-uuid-2',
    tournamentId,
    status: 'LIVE',
    totalRounds: 1
  };

  const match4 = {
    id: 'match-uuid-4',
    bracketId: bracket2.id,
    bracket: bracket2,
    round: 1,
    matchNumber: 1,
    playerOneRegistrationId: 'reg-p3',
    playerTwoRegistrationId: 'reg-p4',
    playerOneRegistration: { id: 'reg-p3', playerProfile: { userId: 'p3' } },
    playerTwoRegistration: { id: 'reg-p4', playerProfile: { userId: 'p4' } },
    playerOneScore: 0,
    playerTwoScore: 0,
    status: 'READY',
    isBye: false,
    bracketSide: 'WINNERS'
  };

  const finalMatch = {
    id: 'match-uuid-final',
    bracketId: bracket.id,
    bracket,
    round: 2,
    matchNumber: 1,
    playerOneRegistrationId: null as any,
    playerTwoRegistrationId: null as any,
    playerOneScore: 0,
    playerTwoScore: 0,
    status: 'PENDING',
    isBye: false,
    bracketSide: 'WINNERS'
  };

  // Official enrollments on tournament
  const tournamentOfficials = [
    {
      id: 'to-1',
      tournamentId,
      userId: assignedRefPlayer.id,
      role: 'REFEREE',
      status: 'Available'
    },
    {
      id: 'to-2',
      tournamentId,
      userId: unassignedRefPlayer.id,
      role: 'REFEREE',
      status: 'Available'
    }
  ];

  // Match official assignment: assignedRefPlayer is assigned to match1 and match3
  const matchOfficialAssignments = [
    {
      id: 'moa-1',
      matchId: match1.id,
      tournamentOfficialId: 'to-1',
      tournamentOfficial: {
        id: 'to-1',
        tournamentId,
        userId: assignedRefPlayer.id
      },
      role: 'MAIN_REFEREE'
    },
    {
      id: 'moa-3',
      matchId: match3.id,
      tournamentOfficialId: 'to-1',
      tournamentOfficial: {
        id: 'to-1',
        tournamentId,
        userId: assignedRefPlayer.id
      },
      role: 'MAIN_REFEREE'
    }
  ];

  // Create mock Prisma service that simulates the transactions
  const mockPrisma: any = {
    organizerProfile: {
      findUnique: async ({ where }: any) => {
        if (where.id === organizerProfileId) return tournament.organizerProfile;
        return null;
      }
    },
    registration: {
      findUnique: async ({ where }: any) => {
        return {
          id: where.id,
          tournamentId,
          status: 'APPROVED',
          participantType: 'PLAYER',
          playerProfile: { userId: where.id === 'reg-p1' ? 'p1' : where.id === 'reg-p2' ? 'p2' : where.id === 'reg-p3' ? 'p3' : 'p4' }
        };
      }
    },
    tournament: {
      findUnique: async () => tournament,
      update: async ({ data }: any) => {
        Object.assign(tournament, data);
        return tournament;
      }
    },
    bracket: {
      findUnique: async () => bracket,
      update: async ({ data }: any) => {
        Object.assign(bracket, data);
        return bracket;
      }
    },
    user: {
      findUnique: async ({ where }: any) => {
        if (where.id === organizerUser.id) return organizerUser;
        if (where.id === assignedRefPlayer.id) return assignedRefPlayer;
        if (where.id === unassignedRefPlayer.id) return unassignedRefPlayer;
        if (where.id === regularPlayer.id) return regularPlayer;
        return null;
      },
      findFirst: async ({ where }: any) => {
        const users = [organizerUser, assignedRefPlayer, unassignedRefPlayer, regularPlayer];
        if (where.id) return users.find(u => u.id === where.id) || null;
        if (where.OR && Array.isArray(where.OR)) {
          return users.find(u => {
            return where.OR.some((cond: any) => {
              if (cond.id && u.id === cond.id) return true;
              if (cond.username && u.username === cond.username) return true;
              if (cond.email && u.email === cond.email) return true;
              return false;
            });
          }) || null;
        }
        return null;
      }
    },
    matchOfficialAssignment: {
      findFirst: async ({ where }: any) => {
        return matchOfficialAssignments.find(moa => {
          if (where.matchId && moa.matchId !== where.matchId) return false;
          if (where.tournamentOfficial?.userId && moa.tournamentOfficial.userId !== where.tournamentOfficial.userId) return false;
          return true;
        }) || null;
      },
      findMany: async ({ where }: any) => {
        return matchOfficialAssignments.filter(moa => {
          if (where.matchId && moa.matchId !== where.matchId) return false;
          return true;
        });
      }
    },
    tournamentOfficial: {
      findFirst: async ({ where }: any) => {
        return tournamentOfficials.find((to: any) => {
          if (where.tournamentId && to.tournamentId !== where.tournamentId) return false;
          if (where.status?.notIn && where.status.notIn.includes(to.status)) return false;
          if (where.userId) {
            if (typeof where.userId === 'string' && to.userId !== where.userId) return false;
            if (where.userId.in && Array.isArray(where.userId.in) && !where.userId.in.includes(to.userId)) return false;
          }
          if (where.OR && Array.isArray(where.OR)) {
            const matchesOr = where.OR.some((condition: any) => {
              if (condition.userId && condition.userId === to.userId) return true;
              if (condition.user?.username && to.user?.username === condition.user.username) return true;
              if (condition.user?.email && to.user?.email === condition.user.email) return true;
              return false;
            });
            if (!matchesOr) return false;
          }
          return true;
        }) || null;
      },
      findMany: async ({ where }: any) => {
        return tournamentOfficials.filter(to => {
          if (where.tournamentId && to.tournamentId !== where.tournamentId) return false;
          return true;
        });
      }
    },
    bracketMatch: {
      findUnique: async ({ where }: any) => {
        if (where.id === match1.id) return { ...match1, bracket: { ...bracket, tournament } };
        if (where.id === match2.id) return { ...match2, bracket: { ...bracket, tournament } };
        if (where.id === match3.id) return { ...match3, bracket: { ...bracket, tournament } };
        if (where.id === match4.id) return { ...match4, bracket: { ...bracket2, tournament } };
        if (where.id === finalMatch.id) return { ...finalMatch, bracket: { ...bracket, tournament } };
        return null;
      },
      findFirst: async () => null,
      update: async ({ where, data }: any) => {
        if (where.id === match1.id) {
          Object.assign(match1, data);
          return match1;
        }
        if (where.id === match2.id) {
          Object.assign(match2, data);
          return match2;
        }
        if (where.id === match3.id) {
          Object.assign(match3, data);
          return match3;
        }
        if (where.id === match4.id) {
          Object.assign(match4, data);
          return match4;
        }
        if (where.id === finalMatch.id) {
          Object.assign(finalMatch, data);
          return finalMatch;
        }
        return data;
      }
    },
    matchDispute: {
      findFirst: async () => null
    },
    auditLog: {
      create: async () => ({})
    },
    notification: {
      create: async () => ({})
    },
    $transaction: async (cb: any) => {
      // Pass the mock Prisma as the transaction client tx
      return cb(mockPrisma);
    }
  };

  const mockCache: any = {
    get: async () => null,
    set: async () => {},
    del: async () => {}
  };

  const mockConfig: any = {
    get: (key: string) => null
  };

  const service = new MatchCompletionService(mockPrisma, mockCache, mockConfig);

  console.log('[1] Testing Authorized Score Reporting by Explicitly Assigned Referee:');
  try {
    const result = await service.completeMatch(
      match1.id,
      2,
      1,
      assignedRefPlayer.id,
      'A'
    );
    assert(true, 'Assigned referee successfully completed the match');
    assertEquals(match1.status, 'COMPLETED', 'Match status updated to COMPLETED');
    assertEquals(match1.playerOneScore, 2, 'Player One score updated to 2');
    assertEquals(match1.playerTwoScore, 1, 'Player Two score updated to 1');
    assertEquals(finalMatch.playerOneRegistrationId, 'reg-p1', 'Winner was propagated to next round slot');
  } catch (err: any) {
    assert(false, 'Assigned referee score completion threw an error', err?.message);
  }

  console.log('\n[2] Testing Tournament Default Scoring & Match Override Precedence:');
  // 2a. Tournament-wide referee scoring on match2 (No match assignment required)
  try {
    await service.completeMatch(
      match2.id, // match2 has NO match-level assignment
      2,
      0,
      unassignedRefPlayer.id, // Enrolled in tournament officials -> eligible by default!
      'A'
    );
    assert(true, 'Tournament referee successfully completed score via tournament-wide default');
    assertEquals(match2.status, 'COMPLETED', 'Match 2 status updated to COMPLETED by tournament default referee');
  } catch (err: any) {
    assert(false, 'Tournament default referee should have been allowed to score', err?.message);
  }

  // 2b. Rejection when a match has a specific referee override (match1 is assigned to assignedRefPlayer)
  match1.status = 'READY'; // reset for override check
  try {
    await service.completeMatch(
      match1.id, // match1 has match-level override for assignedRefPlayer
      2,
      1,
      unassignedRefPlayer.id, // unassignedRefPlayer should be rejected on match1!
      'A'
    );
    assert(false, 'Unassigned referee should have been rejected with ForbiddenException on overridden match');
  } catch (err: any) {
    assert(err instanceof ForbiddenException, 'Non-assigned referee is rejected with ForbiddenException (403) on overridden match');
  }

  console.log('\n[3] Testing Organizer Scoring Permissions Unchanged:');
  match2.status = 'READY';
  try {
    const result = await service.completeMatch(
      match2.id,
      2,
      0,
      organizerUser.id,
      'A'
    );
    assert(true, 'Tournament Organizer can successfully complete matches without explicit referee assignment');
    assertEquals(match2.status, 'COMPLETED', 'Match 2 status updated to COMPLETED');
    assertEquals(finalMatch.playerTwoRegistrationId, 'reg-p3', 'Match 2 winner propagated to final match');
  } catch (err: any) {
    assert(false, 'Organizer score completion failed', err?.message);
  }

  console.log('\n[4] Testing Regular Competitor Rejection from Direct Match Completion:');
  try {
    await service.completeMatch(
      match2.id,
      1,
      2,
      regularPlayer.id,
      'B'
    );
    assert(false, 'Regular competitor should be forbidden from direct match completion');
  } catch (err: any) {
    assert(err instanceof ForbiddenException, 'Regular competitor is rejected with ForbiddenException (403)');
  }

  console.log('\n[5] Testing handleScoreEndpoint Routing:');
  // When an assigned referee calls handleScoreEndpoint on match3
  try {
    const res = await service.handleScoreEndpoint(
      match3.id,
      { scoreA: 2, scoreB: 1, winnerAOrB: 'A' },
      assignedRefPlayer as any
    );
    assert(true, 'handleScoreEndpoint allows assigned referee to directly complete score');
    assertEquals(match3.status, 'COMPLETED', 'Match 3 status updated to COMPLETED by referee');
  } catch (err: any) {
    assert(false, 'handleScoreEndpoint failed for assigned referee', err?.message);
  }

  // When organizer calls handleScoreEndpoint on match4
  try {
    tournament.status = 'LIVE';
    const res = await service.handleScoreEndpoint(
      match4.id,
      { scoreA: 2, scoreB: 0, winnerAOrB: 'A' },
      organizerUser as any
    );
    assert(true, 'handleScoreEndpoint allows organizer to directly complete score');
    assertEquals(match4.status, 'COMPLETED', 'Match 4 status updated to COMPLETED by organizer');
  } catch (err: any) {
    assert(false, 'handleScoreEndpoint failed for organizer', err?.message);
  }

  console.log('\n[6] Testing Identity & Role Preservation:');
  assertEquals(assignedRefPlayer.role, Role.PLAYER, 'Referee role remains strictly PLAYER');
  assert(assignedRefPlayer.role !== Role.ORGANIZER, 'Referee is NOT converted into an organizer');
  assertEquals(tournament.organizerProfile.userId, organizerUser.id, 'Tournament organizer remains unchanged');

  console.log('\n==================================================');
  console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('==================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runScoringTests().catch(err => {
  console.error('Fatal error during verification:', err);
  process.exit(1);
});
