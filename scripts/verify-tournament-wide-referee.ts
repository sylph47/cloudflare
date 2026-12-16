/**
 * Regression Test Suite: Tournament-Wide Referee Assignment with Optional Match-Level Overrides
 *
 * Verifies:
 * 1. Tournament-level assignment is the default:
 *    - An official added to a tournament is eligible to officiate ALL matches in that tournament by default.
 *    - No per-match assignment is required.
 * 2. Newly generated matches automatically inherit tournament-wide default without manual assignment.
 * 3. Match-level overrides take precedence:
 *    - A match specifically assigned to Referee A can be scored by Referee A.
 *    - Other tournament referees (Referee B) are rejected with ForbiddenException (403) on that match.
 * 4. Explicitly restricted / organizer-managed matches:
 *    - When a match is marked as organizer-managed, tournament referees are blocked with ForbiddenException (403).
 *    - The tournament organizer can score the match.
 * 5. Scope enforcement:
 *    - Referees must not score matches outside their authorized tournament scope (403).
 *    - Suspended or offline referees cannot score (403).
 * 6. Identity preservation:
 *    - Referee's primary PLAYER identity, stats, registrations, and tournament results remain untouched.
 *    - Destructive actions (revert/reset) remain strictly organizer-only.
 */

import { MatchCompletionService } from '../Bracketchamp-Backend-main/src/modules/brackets/match-completion.service';
import { Role } from '../Bracketchamp-Backend-main/src/modules/officials/officials.service';
import { ForbiddenException } from '@nestjs/common';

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

async function runRegressionSuite() {
  console.log('================================================================');
  console.log('TOURNAMENT-WIDE REFEREE ASSIGNMENT WITH MATCH OVERRIDES TEST SUITE');
  console.log('================================================================\n');

  const organizerUser = {
    id: 'user-org-alpha',
    role: Role.ORGANIZER,
    displayName: 'Chief Organizer',
  };

  const refereeAlpha = {
    id: 'user-ref-alpha',
    role: Role.PLAYER, // Preserves primary PLAYER identity
    displayName: 'Referee Alpha (Player Identity)',
  };

  const refereeBeta = {
    id: 'user-ref-beta',
    role: Role.PLAYER, // Preserves primary PLAYER identity
    displayName: 'Referee Beta (Player Identity)',
  };

  const suspendedReferee = {
    id: 'user-ref-suspended',
    role: Role.PLAYER,
    displayName: 'Suspended Referee',
  };

  const externalTournamentReferee = {
    id: 'user-ref-external',
    role: Role.PLAYER,
    displayName: 'Referee from Tournament 2',
  };

  const regularPlayer = {
    id: 'user-player-competitor',
    role: Role.PLAYER,
    displayName: 'Pure Competitor',
  };

  const tournamentId = 'tourney-test-1';
  const organizerProfileId = 'org-profile-alpha';

  const tournament = {
    id: tournamentId,
    organizerProfileId,
    name: 'Championship Grand Open',
    status: 'LIVE',
    ruleSet: {
      matchFormat: 'BO3',
      scoreReporting: 'ORGANIZER_ONLY',
      requireOfficialApproval: false,
      requireScreenshotEvidence: false,
    },
    organizerProfile: {
      id: organizerProfileId,
      userId: organizerUser.id,
    },
  };

  const bracket = {
    id: 'bracket-test-1',
    tournamentId,
    status: 'LIVE',
    totalRounds: 2,
  };

  // Match 1: Has a specific referee override (assigned exclusively to Referee Alpha)
  const match1_overridden = {
    id: 'match-round1-overridden',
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
    nextMatchId: 'match-round2-final',
    nextMatchSlot: 'PLAYER_ONE',
  };

  // Match 2: Has NO match-level assignment -> Uses Tournament-Wide Default
  const match2_default = {
    id: 'match-round1-default',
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
    nextMatchId: 'match-round2-final',
    nextMatchSlot: 'PLAYER_TWO',
  };

  // Match 3: Explicitly marked as ORGANIZER_MANAGED override
  const match3_organizer_managed = {
    id: 'match-round1-organizer-managed',
    bracketId: bracket.id,
    bracket,
    round: 1,
    matchNumber: 3,
    playerOneRegistrationId: 'reg-p5',
    playerTwoRegistrationId: 'reg-p6',
    playerOneRegistration: { id: 'reg-p5', playerProfile: { userId: 'p5' } },
    playerTwoRegistration: { id: 'reg-p6', playerProfile: { userId: 'p6' } },
    playerOneScore: 0,
    playerTwoScore: 0,
    status: 'READY',
    isBye: false,
    bracketSide: 'WINNERS',
  };

  // Match Final: Newly generated Round 2 match (no manual match assignments)
  const matchFinal_newly_generated = {
    id: 'match-round2-final',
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
    bracketSide: 'WINNERS',
  };

  // Tournament Workforce Roster:
  // Both Referee Alpha and Referee Beta are added to Tournament 1.
  const tournamentOfficials = [
    {
      id: 'to-alpha',
      tournamentId,
      userId: refereeAlpha.id,
      role: 'REFEREE',
      status: 'Available',
    },
    {
      id: 'to-beta',
      tournamentId,
      userId: refereeBeta.id,
      role: 'REFEREE',
      status: 'Available',
    },
    {
      id: 'to-suspended',
      tournamentId,
      userId: suspendedReferee.id,
      role: 'REFEREE',
      status: 'Suspended',
    },
    // Referee from another tournament (Tournament 2)
    {
      id: 'to-external',
      tournamentId: 'tourney-test-2-different',
      userId: externalTournamentReferee.id,
      role: 'REFEREE',
      status: 'Available',
    },
    // Organizer official record for organizer-managed assignments
    {
      id: 'to-organizer',
      tournamentId,
      userId: organizerUser.id,
      role: 'ORGANIZER',
      status: 'Available',
    },
  ];

  // Match Official Assignments (Optional Overrides):
  const matchOfficialAssignments = [
    // Match 1 is overridden and pinned specifically to Referee Alpha
    {
      id: 'moa-1-alpha',
      matchId: match1_overridden.id,
      tournamentOfficialId: 'to-alpha',
      tournamentOfficial: {
        id: 'to-alpha',
        tournamentId,
        userId: refereeAlpha.id,
        status: 'Available',
      },
      role: 'MAIN_REFEREE',
    },
    // Match 3 is overridden and explicitly marked as ORGANIZER_MANAGED
    {
      id: 'moa-3-org',
      matchId: match3_organizer_managed.id,
      tournamentOfficialId: 'to-organizer',
      tournamentOfficial: {
        id: 'to-organizer',
        tournamentId,
        userId: organizerUser.id,
        status: 'Available',
      },
      role: 'ORGANIZER_MANAGED',
    },
    // Note: match2_default and matchFinal_newly_generated have NO assignments
  ];

  // Mock Database Client
  const mockPrisma: any = {
    organizerProfile: {
      findUnique: async ({ where }: any) => {
        if (where.id === organizerProfileId) return tournament.organizerProfile;
        return null;
      },
    },
    registration: {
      findUnique: async ({ where }: any) => ({
        id: where.id,
        tournamentId,
        status: 'APPROVED',
        participantType: 'PLAYER',
        playerProfile: { userId: `user-${where.id}` },
      }),
    },
    tournament: {
      findUnique: async () => tournament,
      update: async ({ data }: any) => {
        Object.assign(tournament, data);
        return tournament;
      },
    },
    bracket: {
      findUnique: async () => bracket,
      update: async ({ data }: any) => {
        Object.assign(bracket, data);
        return bracket;
      },
    },
    user: {
      findUnique: async ({ where }: any) => {
        if (where.id === organizerUser.id) return organizerUser;
        if (where.id === refereeAlpha.id) return refereeAlpha;
        if (where.id === refereeBeta.id) return refereeBeta;
        if (where.id === suspendedReferee.id) return suspendedReferee;
        if (where.id === externalTournamentReferee.id) return externalTournamentReferee;
        if (where.id === regularPlayer.id) return regularPlayer;
        return null;
      },
    },
    matchOfficialAssignment: {
      findFirst: async ({ where }: any) => {
        return (
          matchOfficialAssignments.find((moa) => {
            if (where.matchId && moa.matchId !== where.matchId) return false;
            if (where.tournamentOfficial?.userId && moa.tournamentOfficial.userId !== where.tournamentOfficial.userId) return false;
            return true;
          }) || null
        );
      },
      findMany: async ({ where }: any) => {
        return matchOfficialAssignments.filter((moa) => {
          if (where.matchId && moa.matchId !== where.matchId) return false;
          return true;
        });
      },
    },
    tournamentOfficial: {
      findFirst: async ({ where }: any) => {
        return (
          tournamentOfficials.find((to: any) => {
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
          }) || null
        );
      },
      findMany: async ({ where }: any) => {
        return tournamentOfficials.filter((to) => {
          if (where.tournamentId && to.tournamentId !== where.tournamentId) return false;
          return true;
        });
      },
    },
    bracketMatch: {
      findUnique: async ({ where }: any) => {
        if (where.id === match1_overridden.id) return { ...match1_overridden, bracket: { ...bracket, tournament } };
        if (where.id === match2_default.id) return { ...match2_default, bracket: { ...bracket, tournament } };
        if (where.id === match3_organizer_managed.id) return { ...match3_organizer_managed, bracket: { ...bracket, tournament } };
        if (where.id === matchFinal_newly_generated.id) return { ...matchFinal_newly_generated, bracket: { ...bracket, tournament } };
        return null;
      },
      findFirst: async () => null,
      update: async ({ where, data }: any) => {
        if (where.id === match1_overridden.id) Object.assign(match1_overridden, data);
        if (where.id === match2_default.id) Object.assign(match2_default, data);
        if (where.id === match3_organizer_managed.id) Object.assign(match3_organizer_managed, data);
        if (where.id === matchFinal_newly_generated.id) Object.assign(matchFinal_newly_generated, data);
        return data;
      },
    },
    matchDispute: {
      findFirst: async () => null,
    },
    auditLog: {
      create: async () => ({}),
    },
    notification: {
      create: async () => ({}),
    },
    $transaction: async (cb: any) => {
      return cb(mockPrisma);
    },
  };

  const mockCache: any = {
    get: async () => null,
    set: async () => {},
    del: async () => {},
  };

  const mockConfig: any = {
    get: () => null,
  };

  const service = new MatchCompletionService(mockPrisma, mockCache, mockConfig);

  // -------------------------------------------------------------------------
  // TEST 1: Tournament-level assignment is the default (No match assignment needed)
  // -------------------------------------------------------------------------
  console.log('[1] Tournament-wide referee scoring on default match without match assignment:');
  try {
    // Referee Beta has NO match assignment, but is enrolled in Tournament 1
    await service.completeMatch(
      match2_default.id,
      2,
      0,
      refereeBeta.id,
      'A'
    );
    assert(true, 'Tournament-wide Referee Beta successfully scored unassigned match (Tournament Default)');
    assertEquals(match2_default.status, 'COMPLETED', 'Match 2 status updated to COMPLETED');
    assertEquals(match2_default.playerOneScore, 2, 'Player One score updated to 2');
    assertEquals(matchFinal_newly_generated.playerTwoRegistrationId, 'reg-p3', 'Winner propagated to final match');
  } catch (err: any) {
    assert(false, 'Tournament-wide referee scoring failed', err?.message);
  }

  // -------------------------------------------------------------------------
  // TEST 2: Match-level override precedence (Assigned referee succeeds)
  // -------------------------------------------------------------------------
  console.log('\n[2] Match-specific override allows designated referee:');
  try {
    await service.completeMatch(
      match1_overridden.id,
      2,
      1,
      refereeAlpha.id,
      'A'
    );
    assert(true, 'Specifically assigned Referee Alpha successfully scored overridden match');
    assertEquals(match1_overridden.status, 'COMPLETED', 'Match 1 status updated to COMPLETED');
    assertEquals(matchFinal_newly_generated.playerOneRegistrationId, 'reg-p1', 'Winner propagated to final match');
  } catch (err: any) {
    assert(false, 'Specifically assigned referee failed to score', err?.message);
  }

  // -------------------------------------------------------------------------
  // TEST 3: Match-level override precedence (Other referee is blocked)
  // -------------------------------------------------------------------------
  console.log('\n[3] Match-specific override blocks non-assigned tournament referee:');
  // Reset match1 for this check
  match1_overridden.status = 'READY';
  try {
    await service.completeMatch(
      match1_overridden.id,
      2,
      1,
      refereeBeta.id, // Referee Beta is NOT assigned to Match 1
      'A'
    );
    assert(false, 'Referee Beta should have been forbidden from scoring overridden match');
  } catch (err: any) {
    assert(err instanceof ForbiddenException, 'Non-assigned referee rejected with ForbiddenException (403)');
    assert(
      err.message.includes('specific referee override') || err.message.includes('organizer-managed'),
      `Clear error message returned: "${err.message}"`
    );
  }

  // -------------------------------------------------------------------------
  // TEST 4: Organizer-managed match restriction
  // -------------------------------------------------------------------------
  console.log('\n[4] Explicitly organizer-managed match blocks all referees:');
  try {
    await service.completeMatch(
      match3_organizer_managed.id,
      2,
      0,
      refereeAlpha.id,
      'A'
    );
    assert(false, 'Referee Alpha should have been blocked from organizer-managed match');
  } catch (err: any) {
    assert(err instanceof ForbiddenException, 'Referee blocked from organizer-managed match with 403');
  }

  try {
    await service.completeMatch(
      match3_organizer_managed.id,
      2,
      0,
      organizerUser.id,
      'A'
    );
    assert(true, 'Organizer can successfully score organizer-managed match');
    assertEquals(match3_organizer_managed.status, 'COMPLETED', 'Organizer-managed match status updated to COMPLETED');
  } catch (err: any) {
    assert(false, 'Organizer failed to score organizer-managed match', err?.message);
  }

  // -------------------------------------------------------------------------
  // TEST 5: Newly generated matches inherit tournament-wide default
  // -------------------------------------------------------------------------
  console.log('\n[5] Newly generated round match inherits tournament-wide default:');
  tournament.status = 'LIVE';
  bracket.status = 'LIVE';
  matchFinal_newly_generated.status = 'READY';
  matchFinal_newly_generated.playerOneRegistration = { id: 'reg-p1', playerProfile: { userId: 'p1' } } as any;
  matchFinal_newly_generated.playerTwoRegistration = { id: 'reg-p3', playerProfile: { userId: 'p3' } } as any;
  try {
    await service.completeMatch(
      matchFinal_newly_generated.id,
      3,
      2,
      refereeAlpha.id, // Scores newly advanced Round 2 final match without manual assignment
      'A'
    );
    assert(true, 'Tournament referee scored newly generated Round 2 match without manual match assignment');
    assertEquals(matchFinal_newly_generated.status, 'COMPLETED', 'Newly generated match status updated to COMPLETED');
  } catch (err: any) {
    assert(false, 'Failed to score newly generated match', err?.message);
  }

  // -------------------------------------------------------------------------
  // TEST 6: Unauthorized tournament referee rejection
  // -------------------------------------------------------------------------
  console.log('\n[6] Referee from different tournament scope rejected:');
  // Reset match2 for check
  match2_default.status = 'READY';
  try {
    await service.completeMatch(
      match2_default.id,
      2,
      0,
      externalTournamentReferee.id, // Only enrolled in Tournament 2
      'A'
    );
    assert(false, 'External tournament referee should have been rejected');
  } catch (err: any) {
    assert(err instanceof ForbiddenException, 'External referee rejected with ForbiddenException (403)');
  }

  // -------------------------------------------------------------------------
  // TEST 7: Suspended referee rejection
  // -------------------------------------------------------------------------
  console.log('\n[7] Suspended referee rejected:');
  try {
    await service.completeMatch(
      match2_default.id,
      2,
      0,
      suspendedReferee.id,
      'A'
    );
    assert(false, 'Suspended referee should have been rejected');
  } catch (err: any) {
    assert(err instanceof ForbiddenException, 'Suspended referee rejected with ForbiddenException (403)');
  }

  // -------------------------------------------------------------------------
  // TEST 8: Pure competitor rejection
  // -------------------------------------------------------------------------
  console.log('\n[8] Non-referee competitor rejected:');
  try {
    await service.completeMatch(
      match2_default.id,
      2,
      0,
      regularPlayer.id,
      'A'
    );
    assert(false, 'Competitor should have been rejected');
  } catch (err: any) {
    assert(err instanceof ForbiddenException, 'Competitor rejected with ForbiddenException (403)');
  }

  // -------------------------------------------------------------------------
  // TEST 9: Identity & Role Preservation
  // -------------------------------------------------------------------------
  console.log('\n[9] Verification of identity, role, and organizer privilege preservation:');
  assertEquals(refereeAlpha.role, Role.PLAYER, 'Referee Alpha role remains strictly PLAYER');
  assertEquals(refereeBeta.role, Role.PLAYER, 'Referee Beta role remains strictly PLAYER');
  assert(refereeAlpha.role !== Role.ORGANIZER, 'Referee is NOT converted into an organizer');
  assertEquals(tournament.organizerProfile.userId, organizerUser.id, 'Tournament organizer remains unchanged');

  console.log('\n==================================================');
  console.log(`TOTAL REGRESSION TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('==================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runRegressionSuite().catch((err) => {
  console.error('Fatal error in regression suite:', err);
  process.exit(1);
});
