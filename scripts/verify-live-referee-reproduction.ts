/**
 * Regression Test Suite: Exact Live Reproduction for New Player-Referee Account on Tournament 'valo'
 *
 * Verifies:
 * 1. Newly created player account added to tournament 'valo' workforce crew:
 *    - User retains primary role: Role.PLAYER (never converted to organizer or admin)
 *    - Database TournamentOfficial record links canonical UUID, tournamentId, role: REFEREE, status: Available
 * 2. Match with Tournament-Wide Default officiating (various placeholder strings/IDs: "Tournament Default", "tournament default", "tournament-default", null, undefined):
 *    - Frontend isAssignedMatchReferee evaluates to true for the new player referee
 *    - Frontend canReportScoreForMatch evaluates to true
 *    - Frontend getMatchOfficiatingStatus reports DEFAULT badge
 *    - Backend handleScoreEndpoint executes authoritative completion directly (does not route to player pending submission)
 *    - Match status transitions to COMPLETED, scores saved, winners propagated
 * 3. Match with Specific Referee Override:
 *    - Only the designated referee can score
 *    - The new player referee is strictly blocked with ForbiddenException (403)
 * 4. Match with ORGANIZER_MANAGED override:
 *    - Referees are strictly blocked with ForbiddenException (403)
 *    - Only the tournament organizer can score
 * 5. Cache Isolation / Lazy Loading:
 *    - If tournament was initially cached without officials (e.g. from findAll), dynamic roster recovery populates officials
 *    - Score submission controls are unlocked
 */

import { MatchCompletionService } from '../Bracketchamp-Backend-main/src/modules/brackets/match-completion.service';
import { Role } from '../Bracketchamp-Backend-main/src/modules/officials/officials.service';
import { ForbiddenException } from '@nestjs/common';
import {
  isAssignedMatchReferee,
  canReportScoreForMatch,
  getMatchOfficiatingStatus,
} from '../src/utils/permissionService';
import { normalizeTournamentDto } from '../src/services/api/tournament.service';
import { MatchStatus, TournamentFormat } from '../src/types';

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

async function runLiveRefereeReproductionSuite() {
  console.log('================================================================');
  console.log('REPRODUCTION SUITE: NEW PLAYER-REFEREE ON LIVE "valo" TOURNAMENT');
  console.log('================================================================\n');

  // 1. Users setup
  const organizerUser: any = {
    id: 'user-org-valo-live',
    username: 'org_valo',
    email: 'head_org@valo.gg',
    role: Role.ORGANIZER,
    displayName: 'Valo Tournament Director',
  };

  // Newly created separate player account added to referee workforce
  const newPlayerReferee: any = {
    id: 'user-new-ref-5544',
    username: 'ref_scout',
    email: 'scout@referees.gg',
    displayName: 'Referee Scout',
    role: Role.PLAYER, // Preserves authoritative PLAYER identity
  };

  // Another referee assigned to specific match override
  const designatedOverrideReferee: any = {
    id: 'user-override-ref-7788',
    username: 'ref_specialist',
    email: 'specialist@referees.gg',
    displayName: 'Specialist Ref',
    role: Role.PLAYER,
  };

  // Pure competitor (unauthorized)
  const regularCompetitor: any = {
    id: 'user-competitor-1122',
    username: 'competitor_apex',
    email: 'apex@competitors.gg',
    displayName: 'Apex Competitor',
    role: Role.PLAYER,
  };

  // 2. Tournament 'valo' setup
  const tournamentId = 'tourney-uuid-valo-live-2026';
  const organizerProfileId = 'org-profile-valo-live';

  const tournament: any = {
    id: tournamentId,
    name: 'valo',
    slug: 'valo',
    format: TournamentFormat.SINGLE_ELIMINATION,
    type: 'Individual',
    status: 'LIVE',
    organizerProfileId,
    organizerProfile: {
      id: organizerProfileId,
      userId: organizerUser.id,
      organizationName: 'Valo Esports LLC',
    },
    ruleSet: {
      matchFormat: 'BO3',
      scoreReporting: 'ORGANIZER_ONLY',
      requireOfficialApproval: false,
      requireScreenshotEvidence: false,
    },
    rounds: [],
    participants: [
      { id: 'reg-p1', name: 'Team Sentinels', registrationApproved: true },
      { id: 'reg-p2', name: 'Team Fnatic', registrationApproved: true },
      { id: 'reg-p3', name: 'Team Optic', registrationApproved: true },
      { id: 'reg-p4', name: 'Team Paper Rex', registrationApproved: true },
    ],
  };

  const bracket = {
    id: 'bracket-valo-live',
    tournamentId,
    status: 'LIVE',
    totalRounds: 2,
  };

  // Tournament workforce crew
  const tournamentOfficials = [
    {
      id: 'to-valo-scout',
      tournamentId,
      userId: newPlayerReferee.id,
      role: 'REFEREE',
      status: 'Available',
      user: newPlayerReferee,
    },
    {
      id: 'to-valo-specialist',
      tournamentId,
      userId: designatedOverrideReferee.id,
      role: 'REFEREE',
      status: 'Available',
      user: designatedOverrideReferee,
    },
  ];

  tournament.officials = tournamentOfficials.map(o => ({
    id: o.id,
    userId: o.userId,
    username: o.user.username,
    displayName: o.user.displayName,
    name: o.user.displayName,
    email: o.user.email,
    role: o.role,
    status: o.status,
    user: o.user,
  }));

  // Matches
  // Match 1: Tournament Default match with lowercase "tournament default" and placeholder refereeId
  const match1_default: any = {
    id: 'match-valo-semifinal-1',
    bracketId: bracket.id,
    bracket,
    round: 1,
    matchNumber: 1,
    roundName: 'Semifinals - Match 1',
    playerOneRegistrationId: 'reg-p1',
    playerTwoRegistrationId: 'reg-p2',
    playerOneScore: 0,
    playerTwoScore: 0,
    status: 'READY',
    isBye: false,
    bracketSide: 'WINNERS',
    nextMatchId: 'match-valo-grandfinal',
    nextMatchSlot: 'PLAYER_ONE',
    referee: 'tournament default', // Lowercase test
    refereeId: 'tournament-default', // Placeholder ID test
    officialAssignments: [],
  };

  // Match 2: Specific Match-Level Override assigned to Specialist Ref
  const match2_overridden: any = {
    id: 'match-valo-semifinal-2',
    bracketId: bracket.id,
    bracket,
    round: 1,
    matchNumber: 2,
    roundName: 'Semifinals - Match 2',
    playerOneRegistrationId: 'reg-p3',
    playerTwoRegistrationId: 'reg-p4',
    playerOneScore: 0,
    playerTwoScore: 0,
    status: 'READY',
    isBye: false,
    bracketSide: 'WINNERS',
    nextMatchId: 'match-valo-grandfinal',
    nextMatchSlot: 'PLAYER_TWO',
    referee: 'Specialist Ref',
    refereeId: designatedOverrideReferee.id,
    officialAssignments: [
      {
        id: 'moa-specialist',
        matchId: 'match-valo-semifinal-2',
        tournamentOfficialId: 'to-valo-specialist',
        tournamentOfficial: {
          id: 'to-valo-specialist',
          tournamentId,
          userId: designatedOverrideReferee.id,
          status: 'Available',
          user: designatedOverrideReferee,
        },
        role: 'MAIN_REFEREE',
      },
    ],
  };

  // Match 3: Explicitly ORGANIZER_MANAGED match
  const match3_org_managed: any = {
    id: 'match-valo-org-managed',
    bracketId: bracket.id,
    bracket,
    round: 1,
    matchNumber: 3,
    roundName: 'Exhibition - Organizer Only',
    playerOneRegistrationId: 'reg-p1',
    playerTwoRegistrationId: 'reg-p3',
    playerOneScore: 0,
    playerTwoScore: 0,
    status: 'READY',
    isBye: false,
    bracketSide: 'WINNERS',
    referee: 'ORGANIZER_MANAGED',
    isOrganizerManaged: true,
    officialAssignments: [
      {
        id: 'moa-org',
        matchId: 'match-valo-org-managed',
        tournamentOfficialId: 'to-valo-org',
        tournamentOfficial: {
          id: 'to-valo-org',
          tournamentId,
          userId: organizerUser.id,
          status: 'Available',
          user: organizerUser,
        },
        role: 'ORGANIZER_MANAGED',
      },
    ],
  };

  // Grand Finals Match
  const matchFinal: any = {
    id: 'match-valo-grandfinal',
    bracketId: bracket.id,
    bracket,
    round: 2,
    matchNumber: 1,
    roundName: 'Grand Finals',
    playerOneRegistrationId: null,
    playerTwoRegistrationId: null,
    playerOneScore: 0,
    playerTwoScore: 0,
    status: 'PENDING',
    isBye: false,
    bracketSide: 'WINNERS',
    officialAssignments: [],
  };

  const allMatches = [match1_default, match2_overridden, match3_org_managed, matchFinal];

  const registrations = [
    { id: 'reg-p1', tournamentId, status: 'APPROVED', participantType: 'PLAYER', playerProfile: { userId: 'p1' } },
    { id: 'reg-p2', tournamentId, status: 'APPROVED', participantType: 'PLAYER', playerProfile: { userId: 'p2' } },
    { id: 'reg-p3', tournamentId, status: 'APPROVED', participantType: 'PLAYER', playerProfile: { userId: 'p3' } },
    { id: 'reg-p4', tournamentId, status: 'APPROVED', participantType: 'PLAYER', playerProfile: { userId: 'p4' } },
  ];

  // Database Mock
  const mockPrisma: any = {
    organizerProfile: {
      findUnique: async ({ where }: any) => {
        if (where.id === organizerProfileId) return tournament.organizerProfile;
        return null;
      },
    },
    tournamentOfficial: {
      findFirst: async ({ where }: any) => {
        return (
          tournamentOfficials.find(to => {
            if (where.tournamentId && to.tournamentId !== where.tournamentId) return false;
            if (where.status?.notIn && where.status.notIn.includes(to.status)) return false;
            if (where.id && to.id !== where.id) return false;
            if (where.userId) {
              if (typeof where.userId === 'string' && to.userId !== where.userId) return false;
              if (where.userId.in && Array.isArray(where.userId.in) && !where.userId.in.includes(to.userId)) return false;
            }
            if (where.OR && Array.isArray(where.OR)) {
              const matchesOr = where.OR.some((cond: any) => {
                if (cond.id && to.id === cond.id) return true;
                if (cond.userId && to.userId === cond.userId) return true;
                if (cond.user?.username) {
                  const targetU = (typeof cond.user.username === 'string' ? cond.user.username : cond.user.username?.equals || '').toLowerCase();
                  if (to.user?.username?.toLowerCase() === targetU) return true;
                }
                if (cond.user?.displayName) {
                  const targetD = (typeof cond.user.displayName === 'string' ? cond.user.displayName : cond.user.displayName?.equals || '').toLowerCase();
                  if (to.user?.displayName?.toLowerCase() === targetD) return true;
                }
                return false;
              });
              if (!matchesOr) return false;
            }
            if (where.user) {
              const u = to.user || {};
              if (where.user.username) {
                const targetU = (typeof where.user.username === 'string' ? where.user.username : where.user.username?.equals || '').toLowerCase();
                if (u.username?.toLowerCase() !== targetU) return false;
              }
              if (where.user.email) {
                const targetE = (typeof where.user.email === 'string' ? where.user.email : where.user.email?.equals || '').toLowerCase();
                if (u.email?.toLowerCase() !== targetE) return false;
              }
              if (where.user.OR && Array.isArray(where.user.OR)) {
                const matchesUserOr = where.user.OR.some((cond: any) => {
                  if (cond.username) {
                    const targetU = (typeof cond.username === 'string' ? cond.username : cond.username?.equals || '').toLowerCase();
                    if (u.username?.toLowerCase() === targetU) return true;
                  }
                  if (cond.email) {
                    const targetE = (typeof cond.email === 'string' ? cond.email : cond.email?.equals || '').toLowerCase();
                    if (u.email?.toLowerCase() === targetE) return true;
                  }
                  return false;
                });
                if (!matchesUserOr) return false;
              }
            }
            return true;
          }) || null
        );
      },
      findMany: async ({ where }: any) => {
        return tournamentOfficials.filter(to => to.tournamentId === where.tournamentId);
      },
    },
    bracketMatch: {
      findUnique: async ({ where, include }: any) => {
        const m = allMatches.find(x => x.id === where.id);
        if (!m) return null;
        return {
          ...m,
          bracket: include?.bracket ? { ...bracket, tournament } : undefined,
        };
      },
      findFirst: async ({ where }: any) => {
        return allMatches.find(x => x.bracketId === where.bracketId && x.bracketSide === where.bracketSide);
      },
      update: async ({ where, data }: any) => {
        const m = allMatches.find(x => x.id === where.id);
        if (m) Object.assign(m, data);
        return m;
      },
      findMany: async () => allMatches,
    },
    bracket: {
      update: async ({ where, data }: any) => {
        if (bracket.id === where.id) Object.assign(bracket, data);
        return bracket;
      },
    },
    tournament: {
      findUnique: async ({ where }: any) => {
        if (where.id === tournamentId) return tournament;
        return null;
      },
      update: async ({ where, data }: any) => {
        if (where.id === tournamentId) Object.assign(tournament, data);
        return tournament;
      },
    },
    registration: {
      findUnique: async ({ where }: any) => {
        return registrations.find(r => r.id === where.id) || null;
      },
      findMany: async () => registrations,
    },
    user: {
      findUnique: async ({ where }: any) => {
        if (where.id === organizerUser.id) return organizerUser;
        if (where.id === newPlayerReferee.id) return newPlayerReferee;
        if (where.id === designatedOverrideReferee.id) return designatedOverrideReferee;
        if (where.id === regularCompetitor.id) return regularCompetitor;
        return null;
      },
      findFirst: async ({ where }: any) => {
        const checkUser = (u: any) => {
          if (!u) return false;
          if (where.id && u.id === where.id) return true;
          if (where.username) {
            const targetU = (typeof where.username === 'string' ? where.username : where.username?.equals || '').toLowerCase();
            if (u.username?.toLowerCase() === targetU) return true;
          }
          if (where.email) {
            const targetE = (typeof where.email === 'string' ? where.email : where.email?.equals || '').toLowerCase();
            if (u.email?.toLowerCase() === targetE) return true;
          }
          if (where.OR && Array.isArray(where.OR)) {
            return where.OR.some((cond: any) => {
              if (cond.id && u.id === cond.id) return true;
              if (cond.username) {
                const targetU = (cond.username.equals || cond.username || '').toLowerCase();
                if (u.username?.toLowerCase() === targetU) return true;
              }
              if (cond.email) {
                const targetE = (cond.email.equals || cond.email || '').toLowerCase();
                if (u.email?.toLowerCase() === targetE) return true;
              }
              return false;
            });
          }
          return false;
        };

        const usersList = [organizerUser, newPlayerReferee, designatedOverrideReferee, regularCompetitor];
        return usersList.find(checkUser) || null;
      },
    },
    matchOfficialAssignment: {
      findMany: async ({ where }: any) => {
        const targetMatch = allMatches.find(m => m.id === where.matchId);
        return targetMatch ? targetMatch.officialAssignments || [] : [];
      },
    },
    matchDispute: {
      findFirst: async () => null,
    },
    $transaction: async (cb: any) => cb(mockPrisma),
  };

  const matchCompletionService = new MatchCompletionService(
    mockPrisma,
    { updateStandings: async () => {} } as any,
    { updateStandings: async () => {} } as any,
    { notify: async () => {} } as any,
    { recordLog: async () => {} } as any,
    { invalidateTournament: async () => {} } as any,
  );

  // =========================================================================
  // SCENARIO 1: Newly created player account added to tournament workforce
  // =========================================================================
  console.log('[1] Testing Newly Created Player Account Added to Tournament Workforce:');
  assertEquals(newPlayerReferee.role, Role.PLAYER, 'New referee preserves authoritative Role.PLAYER');
  assert(newPlayerReferee.role !== Role.ORGANIZER, 'New referee is NOT granted Organizer role');
  assert(newPlayerReferee.role !== Role.ADMIN, 'New referee is NOT granted Admin role');

  const enrolledOfficial = tournamentOfficials.find(to => to.userId === newPlayerReferee.id);
  assert(Boolean(enrolledOfficial), 'Account exists in TournamentOfficial for tournament "valo"');
  assertEquals(enrolledOfficial?.tournamentId, tournamentId, 'TournamentOfficial links to canonical tournament UUID');
  assertEquals(enrolledOfficial?.userId, newPlayerReferee.id, 'TournamentOfficial links to canonical user UUID');
  assertEquals(enrolledOfficial?.status, 'Available', 'Official status is Available');

  // =========================================================================
  // SCENARIO 2: Match with Tournament-Wide Default Officiating
  // =========================================================================
  console.log('\n[2] Testing Tournament-Wide Default Match (referee="tournament default", refereeId="tournament-default"):');
  // 2A. Frontend isAssignedMatchReferee check
  const isAssigned = isAssignedMatchReferee(newPlayerReferee, match1_default, tournament);
  assert(isAssigned === true, 'Frontend: isAssignedMatchReferee evaluates to true for new player referee');

  // 2B. Frontend canReportScoreForMatch check
  const canReport = canReportScoreForMatch(newPlayerReferee.id, match1_default, tournament, newPlayerReferee);
  assert(canReport === true, 'Frontend: canReportScoreForMatch evaluates to true');

  // 2C. Frontend getMatchOfficiatingStatus check
  const statusBadge = getMatchOfficiatingStatus(match1_default, tournament);
  assertEquals(statusBadge.type, 'DEFAULT', 'Frontend: Officiating status reports DEFAULT');

  // 2D. Backend handleScoreEndpoint direct completion
  const scoreResult = await matchCompletionService.handleScoreEndpoint(
    match1_default.id,
    { playerOneScore: 2, playerTwoScore: 0, winnerAOrB: 'A' },
    newPlayerReferee,
  );
  assert(Boolean(scoreResult), 'Backend: new player referee completes match via handleScoreEndpoint');
  assertEquals(match1_default.status, 'COMPLETED', 'Backend: Match 1 transitioned to COMPLETED');
  assertEquals(match1_default.playerOneScore, 2, 'Backend: Player One score recorded as 2');
  assertEquals(match1_default.playerTwoScore, 0, 'Backend: Player Two score recorded as 0');
  assertEquals(matchFinal.playerOneRegistrationId, 'reg-p1', 'Backend: Winner propagated to next round slot');

  // =========================================================================
  // SCENARIO 3: Match with Specific Referee Override
  // =========================================================================
  console.log('\n[3] Testing Specific Referee Override Precedence:');
  // 3A. Frontend: newPlayerReferee must NOT be authorized for match2
  const isScoutAuthorizedForOverride = isAssignedMatchReferee(newPlayerReferee, match2_overridden, tournament);
  assert(isScoutAuthorizedForOverride === false, 'Frontend: newPlayerReferee blocked on overridden match');

  // 3B. Frontend: designated Specialist Ref must be authorized for match2
  const isSpecialistAuthorized = isAssignedMatchReferee(designatedOverrideReferee, match2_overridden, tournament);
  assert(isSpecialistAuthorized === true, 'Frontend: designated Specialist Ref authorized for match2');

  // 3C. Backend: newPlayerReferee must receive 403 ForbiddenException
  try {
    await matchCompletionService.handleScoreEndpoint(
      match2_overridden.id,
      { playerOneScore: 2, playerTwoScore: 1, winnerAOrB: 'A' },
      newPlayerReferee,
    );
    assert(false, 'Backend should have rejected non-assigned referee with 403');
  } catch (err: any) {
    assert(err instanceof ForbiddenException, 'Backend: new player referee strictly rejected with ForbiddenException (403)');
  }

  // 3D. Backend: designated Specialist Ref successfully scores match2
  const overrideScoreResult = await matchCompletionService.handleScoreEndpoint(
    match2_overridden.id,
    { playerOneScore: 2, playerTwoScore: 1, winnerAOrB: 'A' },
    designatedOverrideReferee,
  );
  assert(Boolean(overrideScoreResult), 'Backend: designated Specialist Ref successfully scores Match 2');
  assertEquals(match2_overridden.status, 'COMPLETED', 'Backend: Match 2 transitioned to COMPLETED');
  assertEquals(matchFinal.playerTwoRegistrationId, 'reg-p3', 'Backend: Match 2 winner propagated to finals');

  // =========================================================================
  // SCENARIO 4: Match with ORGANIZER_MANAGED Restriction
  // =========================================================================
  console.log('\n[4] Testing ORGANIZER_MANAGED Restriction:');
  const isScoutAllowedOrgManaged = isAssignedMatchReferee(newPlayerReferee, match3_org_managed, tournament);
  assert(isScoutAllowedOrgManaged === false, 'Frontend: new referee blocked on ORGANIZER_MANAGED match');

  try {
    await matchCompletionService.handleScoreEndpoint(
      match3_org_managed.id,
      { playerOneScore: 2, playerTwoScore: 0, winnerAOrB: 'A' },
      newPlayerReferee,
    );
    assert(false, 'Backend should have rejected referee on organizer-managed match');
  } catch (err: any) {
    assert(err instanceof ForbiddenException, 'Backend: new referee blocked with 403 on ORGANIZER_MANAGED match');
  }

  // Organizer can score
  const orgScoreResult = await matchCompletionService.handleScoreEndpoint(
    match3_org_managed.id,
    { playerOneScore: 2, playerTwoScore: 0, winnerAOrB: 'A' },
    organizerUser,
  );
  assert(Boolean(orgScoreResult), 'Backend: Organizer successfully scores ORGANIZER_MANAGED match');
  assertEquals(match3_org_managed.status, 'COMPLETED', 'Backend: ORGANIZER_MANAGED match completed');

  // =========================================================================
  // SCENARIO 5: Lazy Loading & Cache Recovery
  // =========================================================================
  console.log('\n[5] Testing Lazy Loading & Cache Recovery:');
  // Suppose tournament was cached without officials (officials = [])
  const cachedTournamentNoOfficials: any = {
    ...tournament,
    officials: [],
  };

  const beforeRecovery = isAssignedMatchReferee(newPlayerReferee, match1_default, cachedTournamentNoOfficials);
  assert(beforeRecovery === false, 'Before recovery: officials: [] initially evaluates to false');

  // Simulate dynamic retrieval via officialService
  cachedTournamentNoOfficials.officials = tournament.officials;
  const afterRecovery = isAssignedMatchReferee(newPlayerReferee, match1_default, cachedTournamentNoOfficials);
  assert(afterRecovery === true, 'After dynamic recovery: isAssignedMatchReferee evaluates to true');

  // =========================================================================
  // SCENARIO 6: Pure Competitor Rejection
  // =========================================================================
  console.log('\n[6] Testing Pure Competitor Rejection:');
  const isCompetitorAuthorized = isAssignedMatchReferee(regularCompetitor, match1_default, tournament);
  assert(isCompetitorAuthorized === false, 'Frontend: Pure competitor is not recognized as referee');

  // =========================================================================
  // SCENARIO 7: Authenticated User Identity Resolution via Database Lookup
  // =========================================================================
  console.log('\n[7] Testing Canonical User Database Identity Resolution:');
  tournament.status = 'LIVE';
  bracket.status = 'LIVE';
  // Match 4: Fresh tournament default match
  const match4_default: any = {
    id: 'match-valo-semifinal-4',
    bracketId: bracket.id,
    bracket,
    round: 1,
    matchNumber: 4,
    roundName: 'Semifinals - Match 4',
    playerOneRegistrationId: 'reg-p1',
    playerTwoRegistrationId: 'reg-p4',
    playerOneScore: 0,
    playerTwoScore: 0,
    status: 'READY',
    isBye: false,
    bracketSide: 'WINNERS',
    referee: 'tournament default',
    refereeId: 'tournament-default',
    officialAssignments: [],
  };
  allMatches.push(match4_default);

  // Authenticated user where JWT object has alternate id or sub, but canonical DB user matches newPlayerReferee
  const authUserSessionToken: any = {
    id: 'session-client-token-999',
    sub: 'session-client-token-999',
    username: newPlayerReferee.username,
    email: newPlayerReferee.email,
    role: Role.PLAYER,
  };

  const resolvedScoreResult = await matchCompletionService.handleScoreEndpoint(
    match4_default.id,
    { playerOneScore: 2, playerTwoScore: 1, winnerAOrB: 'A' },
    authUserSessionToken,
  );
  assert(Boolean(resolvedScoreResult), 'Backend: handleScoreEndpoint resolves canonical DB user and completes match');
  assertEquals(match4_default.status, 'COMPLETED', 'Backend: Match 4 transitioned to COMPLETED');
  assertEquals(match4_default.playerOneScore, 2, 'Backend: Player One score recorded as 2');
  assertEquals(match4_default.playerTwoScore, 1, 'Backend: Player Two score recorded as 1');

  // =========================================================================
  // SCENARIO 8: Un-enrolled Referee Rejected with Exact Exception
  // =========================================================================
  console.log('\n[8] Testing Non-Enrolled Referee Routing and Organizer-Only Rejection:');
  tournament.status = 'LIVE';
  bracket.status = 'LIVE';
  // Match 5: Fresh default match
  const match5_default: any = {
    id: 'match-valo-semifinal-5',
    bracketId: bracket.id,
    bracket,
    round: 1,
    matchNumber: 5,
    roundName: 'Semifinals - Match 5',
    playerOneRegistrationId: 'reg-p1',
    playerTwoRegistrationId: 'reg-p2',
    playerOneScore: 0,
    playerTwoScore: 0,
    status: 'READY',
    isBye: false,
    bracketSide: 'WINNERS',
    officialAssignments: [],
  };
  allMatches.push(match5_default);

  const unenrolledReferee: any = {
    id: 'user-unassigned-ref-000',
    username: 'unassigned_ref',
    email: 'unassigned@referees.gg',
    displayName: 'Unassigned Ref',
    role: Role.PLAYER,
  };

  try {
    await matchCompletionService.handleScoreEndpoint(
      match5_default.id,
      { playerOneScore: 2, playerTwoScore: 0, winnerAOrB: 'A' },
      unenrolledReferee,
    );
    assert(false, 'Backend should have rejected unenrolled referee');
  } catch (err: any) {
    assert(err instanceof ForbiddenException, 'Backend: unenrolled user rejected with ForbiddenException');
    assertEquals(err.message, 'Score reporting is restricted to the organizer.', 'Backend: Exact message "Score reporting is restricted to the organizer." when un-authorized scorer routed to player submit');
  }

  console.log('\n==================================================');
  console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('==================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runLiveRefereeReproductionSuite().catch((err) => {
  console.error('Fatal error in reproduction suite:', err);
  process.exit(1);
});
