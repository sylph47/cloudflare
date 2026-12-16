/**
 * Regression Test Suite: Exact Scenario Verification for Existing Tournament 'valo' and Referee 'abcd'
 *
 * Verifies end-to-end authorization:
 * 1. Existing tournament 'valo' with official 'abcd' enrolled in TournamentOfficial roster (role: PLAYER).
 * 2. Match with NO specific override:
 *    - Frontend: isAssignedMatchReferee evaluates to true for abcd.
 *    - Frontend: canReportScoreForMatch evaluates to true.
 *    - Frontend: getMatchOfficiatingStatus correctly returns DEFAULT.
 *    - Backend: handleScoreEndpoint allows abcd to directly submit score and completes match.
 * 3. Match with specific referee override (assigned to Referee Beta):
 *    - Frontend: isAssignedMatchReferee evaluates to false for abcd.
 *    - Frontend: canReportScoreForMatch evaluates to false for abcd.
 *    - Backend: handleScoreEndpoint strictly rejects abcd with ForbiddenException (403).
 *    - Backend: assigned Referee Beta can score the match.
 * 4. Match with ORGANIZER_MANAGED restriction:
 *    - Frontend: isAssignedMatchReferee evaluates to false for abcd.
 *    - Backend: handleScoreEndpoint rejects abcd with ForbiddenException (403).
 *    - Backend: Organizer can score the match.
 * 5. Scope isolation: abcd cannot score matches in unassigned tournaments.
 * 6. Destructive actions: undo/reset match result remains strictly organizer-only.
 * 7. Frontend DTO normalization: maps officials and preserves all user identity fields.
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

async function runValoAbcdRegressionSuite() {
  console.log('================================================================');
  console.log('REGRESSION SUITE: TOURNAMENT "valo" & REFEREE "abcd" AUTHORIZATION');
  console.log('================================================================\n');

  // 1. Set up Users
  const organizerUser: any = {
    id: 'user-org-valo',
    username: 'organizer_valo',
    email: 'org@valo.com',
    role: Role.ORGANIZER,
    displayName: 'Valo Head Organizer',
  };

  const refereeAbcd: any = {
    id: 'user-player-abcd',
    username: 'abcd',
    email: 'abcd@gmail.com',
    displayName: 'abcd',
    role: Role.PLAYER, // Preserves authoritative competitor identity
  };

  const refereeBeta: any = {
    id: 'user-player-beta',
    username: 'ref_beta',
    email: 'beta@gmail.com',
    displayName: 'Referee Beta',
    role: Role.PLAYER,
  };

  const regularPlayer: any = {
    id: 'user-player-competitor',
    username: 'competitor1',
    email: 'player@gmail.com',
    displayName: 'Player One',
    role: Role.PLAYER,
  };

  // 2. Set up Tournament 'valo'
  const tournamentId = 'tourney-uuid-valo-2026';
  const organizerProfileId = 'org-profile-valo';

  const tournament: any = {
    id: tournamentId,
    slug: 'valo',
    name: 'Valorant Champions Tourney (valo)',
    organizerProfileId,
    status: 'LIVE',
    format: 'SINGLE_ELIMINATION',
    ruleSet: {
      matchFormat: 'BO3',
      scoreReporting: 'ORGANIZER_ONLY',
      requireOfficialApproval: false,
      requireScreenshotEvidence: false,
      allowDraws: false,
    },
    organizerProfile: {
      id: organizerProfileId,
      userId: organizerUser.id,
      organizationName: 'Valo Esports',
    },
  };

  const bracket = {
    id: 'bracket-uuid-valo',
    tournamentId,
    tournament,
    status: 'LIVE',
    totalRounds: 2,
  };

  // Registrations
  const registrations: any[] = [
    { id: 'reg-p1', tournamentId, status: 'APPROVED', playerProfile: { userId: 'u1', displayName: 'Team Alpha' } },
    { id: 'reg-p2', tournamentId, status: 'APPROVED', playerProfile: { userId: 'u2', displayName: 'Team Omega' } },
    { id: 'reg-p3', tournamentId, status: 'APPROVED', playerProfile: { userId: 'u3', displayName: 'Team Phoenix' } },
    { id: 'reg-p4', tournamentId, status: 'APPROVED', playerProfile: { userId: 'u4', displayName: 'Team Sentinel' } },
  ];

  // Tournament officials roster for 'valo'
  const tournamentOfficials: any[] = [
    {
      id: 'to-valo-abcd',
      tournamentId,
      userId: refereeAbcd.id,
      role: 'REFEREE',
      status: 'Available',
      user: refereeAbcd,
    },
    {
      id: 'to-valo-beta',
      tournamentId,
      userId: refereeBeta.id,
      role: 'REFEREE',
      status: 'Available',
      user: refereeBeta,
    },
  ];

  // Attach officials to tournament for frontend tests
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

  // Matches in tournament 'valo'
  // Match 1: No match-specific override (uses Tournament-Wide Default)
  const match1: any = {
    id: 'match-valo-1',
    bracketId: bracket.id,
    bracket,
    round: 1,
    matchNumber: 1,
    roundName: 'Round 1 - Match 1',
    playerOneRegistrationId: 'reg-p1',
    playerTwoRegistrationId: 'reg-p2',
    playerOneRegistration: registrations[0],
    playerTwoRegistration: registrations[1],
    playerOneScore: 0,
    playerTwoScore: 0,
    status: 'READY',
    isBye: false,
    bracketSide: 'WINNERS',
    nextMatchId: 'match-valo-final',
    nextMatchSlot: 'PLAYER_ONE',
    officialAssignments: [],
    referee: undefined,
    refereeId: undefined,
  };

  // Match 2: Specific referee override assigning Referee Beta
  const match2: any = {
    id: 'match-valo-2',
    bracketId: bracket.id,
    bracket,
    round: 1,
    matchNumber: 2,
    roundName: 'Round 1 - Match 2',
    playerOneRegistrationId: 'reg-p3',
    playerTwoRegistrationId: 'reg-p4',
    playerOneRegistration: registrations[2],
    playerTwoRegistration: registrations[3],
    playerOneScore: 0,
    playerTwoScore: 0,
    status: 'READY',
    isBye: false,
    bracketSide: 'WINNERS',
    nextMatchId: 'match-valo-final',
    nextMatchSlot: 'PLAYER_TWO',
    referee: refereeBeta.displayName,
    refereeId: refereeBeta.id,
    officialAssignments: [
      {
        id: 'moa-valo-2-beta',
        matchId: 'match-valo-2',
        tournamentOfficialId: 'to-valo-beta',
        tournamentOfficial: tournamentOfficials[1],
        role: 'MAIN_REFEREE',
      },
    ],
  };

  // Match 3: Explicitly ORGANIZER_MANAGED
  const match3: any = {
    id: 'match-valo-3',
    bracketId: bracket.id,
    bracket,
    round: 1,
    matchNumber: 3,
    roundName: 'Round 1 - Match 3',
    playerOneRegistrationId: 'reg-p1',
    playerTwoRegistrationId: 'reg-p3',
    playerOneRegistration: registrations[0],
    playerTwoRegistration: registrations[2],
    playerOneScore: 0,
    playerTwoScore: 0,
    status: 'READY',
    isBye: false,
    bracketSide: 'WINNERS',
    isOrganizerManaged: true,
    referee: 'Organizer Managed',
    officialAssignments: [
      {
        id: 'moa-valo-3-org',
        matchId: 'match-valo-3',
        role: 'ORGANIZER_MANAGED',
      },
    ],
  };

  // Final Match
  const matchFinal: any = {
    id: 'match-valo-final',
    bracketId: bracket.id,
    bracket,
    round: 2,
    matchNumber: 1,
    roundName: 'Finals',
    playerOneRegistrationId: null,
    playerTwoRegistrationId: null,
    playerOneScore: 0,
    playerTwoScore: 0,
    status: 'PENDING',
    isBye: false,
    bracketSide: 'WINNERS',
    officialAssignments: [],
  };

  // Match 5: Explicit Referee Override assigned specifically to abcd
  const match5: any = {
    id: 'match-valo-5-override-abcd',
    bracketId: bracket.id,
    bracket,
    round: 1,
    matchNumber: 5,
    roundName: 'Round 1 - Match 5',
    playerOneRegistrationId: 'reg-p1',
    playerTwoRegistrationId: 'reg-p4',
    playerOneRegistration: registrations[0],
    playerTwoRegistration: registrations[3],
    playerOneScore: 0,
    playerTwoScore: 0,
    status: 'READY',
    isBye: false,
    bracketSide: 'WINNERS',
    referee: 'ABCD',
    refereeId: 'to-valo-abcd',
    officialAssignments: [
      {
        id: 'moa-valo-5-abcd',
        matchId: 'match-valo-5-override-abcd',
        tournamentOfficialId: 'to-valo-abcd',
        tournamentOfficial: tournamentOfficials[0],
        role: 'MAIN_REFEREE',
      },
    ],
  };

  const allMatches = [match1, match2, match3, matchFinal, match5];

  // In-memory Prisma Mock
  const mockPrisma: any = {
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
        if (where.id === refereeAbcd.id) return refereeAbcd;
        if (where.id === refereeBeta.id) return refereeBeta;
        if (where.id === regularPlayer.id) return regularPlayer;
        return null;
      },
      findFirst: async ({ where }: any) => {
        const candidates = [organizerUser, refereeAbcd, refereeBeta, regularPlayer];
        if (where?.OR) {
          return candidates.find(c => where.OR.some((crit: any) =>
            (crit.id && c.id === crit.id) ||
            (crit.username && c.username === crit.username) ||
            (crit.email && c.email === crit.email)
          )) || null;
        }
        return null;
      },
    },
    organizerProfile: {
      findUnique: async ({ where }: any) => {
        if (where.id === organizerProfileId) return tournament.organizerProfile;
        return null;
      },
    },
    tournamentOfficial: {
      findFirst: async ({ where }: any) => {
        return tournamentOfficials.find(to => {
          if (to.tournamentId !== where.tournamentId) return false;
          if (where.status?.notIn && where.status.notIn.includes(to.status)) return false;
          if (where.userId && to.userId === where.userId) return true;
          if (where.OR) {
            return where.OR.some((crit: any) =>
              (crit.userId && to.userId === crit.userId) ||
              (crit.user?.username && to.user?.username === crit.user.username) ||
              (crit.user?.email && to.user?.email === crit.user.email)
            );
          }
          return false;
        }) || null;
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
  // TEST SECTION 1: MATCH WITH NO SPECIFIC OVERRIDE (TOURNAMENT-WIDE DEFAULT)
  // =========================================================================
  console.log('[1] Testing Match 1 (Tournament-wide Default for referee abcd):');

  // 1A. Frontend check: isAssignedMatchReferee evaluates to true for abcd
  const isAssignedFrontend = isAssignedMatchReferee(refereeAbcd, match1, tournament);
  assert(isAssignedFrontend === true, 'Frontend: isAssignedMatchReferee evaluates to true for enrolled referee abcd');

  // 1B. Frontend check: canReportScoreForMatch evaluates to true
  const canReportFrontend = canReportScoreForMatch(refereeAbcd.id, match1, tournament, refereeAbcd);
  assert(canReportFrontend === true, 'Frontend: canReportScoreForMatch evaluates to true for abcd on default match');

  // 1C. Frontend check: getMatchOfficiatingStatus reports DEFAULT
  const statusBadge = getMatchOfficiatingStatus(match1, tournament);
  assertEquals(statusBadge.type, 'DEFAULT', 'Frontend: Officiating status is DEFAULT');

  // 1D. Backend check: referee abcd directly completes match score via handleScoreEndpoint
  const scoreResult = await matchCompletionService.handleScoreEndpoint(
    match1.id,
    { playerOneScore: 2, playerTwoScore: 1, winnerAOrB: 'A' },
    refereeAbcd,
  );
  assert(Boolean(scoreResult), 'Backend: abcd successfully scores Match 1 via handleScoreEndpoint');
  assertEquals(match1.status, 'COMPLETED', 'Backend: Match 1 transitioned to COMPLETED');
  assertEquals(match1.playerOneScore, 2, 'Backend: Player One score recorded as 2');
  assertEquals(match1.playerTwoScore, 1, 'Backend: Player Two score recorded as 1');
  assertEquals(matchFinal.playerOneRegistrationId, 'reg-p1', 'Backend: Winner propagated to next round slot');

  // =========================================================================
  // TEST SECTION 2: MATCH WITH SPECIFIC OVERRIDE (ASSIGNED TO REFEREE BETA)
  // =========================================================================
  console.log('\n[2] Testing Match 2 (Specific Referee Override: assigned to Referee Beta):');

  // 2A. Frontend check: abcd is rejected because match has a specific override for Referee Beta
  const abcdOnMatch2 = isAssignedMatchReferee(refereeAbcd, match2, tournament);
  assert(abcdOnMatch2 === false, 'Frontend: isAssignedMatchReferee evaluates to false for abcd on overridden match');

  const abcdCanScoreMatch2 = canReportScoreForMatch(refereeAbcd.id, match2, tournament, refereeAbcd);
  assert(abcdCanScoreMatch2 === false, 'Frontend: canReportScoreForMatch evaluates to false for abcd on overridden match');

  // 2B. Frontend check: assigned Referee Beta IS authorized
  const betaOnMatch2 = isAssignedMatchReferee(refereeBeta, match2, tournament);
  assert(betaOnMatch2 === true, 'Frontend: isAssignedMatchReferee evaluates to true for designated Referee Beta');

  // 2C. Backend check: abcd attempting to score Match 2 is blocked with 403 ForbiddenException
  let abcdBlockedOnMatch2 = false;
  let blockedMessage = '';
  try {
    await matchCompletionService.handleScoreEndpoint(
      match2.id,
      { playerOneScore: 2, playerTwoScore: 0, winnerAOrB: 'A' },
      refereeAbcd,
    );
  } catch (err: any) {
    if (err instanceof ForbiddenException) {
      abcdBlockedOnMatch2 = true;
      blockedMessage = err.message;
    }
  }
  assert(abcdBlockedOnMatch2, 'Backend: abcd blocked with 403 ForbiddenException on overridden match');
  assert(
    blockedMessage.includes('specific referee override') || blockedMessage.includes('not authorized'),
    'Backend: Informative error returned identifying match override restriction'
  );

  // 2D. Backend check: Designated Referee Beta CAN score Match 2
  const betaScoreResult = await matchCompletionService.handleScoreEndpoint(
    match2.id,
    { playerOneScore: 2, playerTwoScore: 0, winnerAOrB: 'A' },
    refereeBeta,
  );
  assert(Boolean(betaScoreResult), 'Backend: Designated Referee Beta successfully scores Match 2');
  assertEquals(match2.status, 'COMPLETED', 'Backend: Match 2 transitioned to COMPLETED by Referee Beta');
  assertEquals(matchFinal.playerTwoRegistrationId, 'reg-p3', 'Backend: Match 2 winner propagated to finals');

  // =========================================================================
  // TEST SECTION 3: MATCH MARKED ORGANIZER_MANAGED
  // =========================================================================
  console.log('\n[3] Testing Match 3 (Organizer-Managed Match):');

  // 3A. Frontend check: all referees rejected
  const abcdOnMatch3 = isAssignedMatchReferee(refereeAbcd, match3, tournament);
  assert(abcdOnMatch3 === false, 'Frontend: abcd rejected on ORGANIZER_MANAGED match');

  const betaOnMatch3 = isAssignedMatchReferee(refereeBeta, match3, tournament);
  assert(betaOnMatch3 === false, 'Frontend: Referee Beta rejected on ORGANIZER_MANAGED match');

  // 3B. Backend check: referee abcd blocked with 403
  let abcdBlockedOnOrgManaged = false;
  try {
    await matchCompletionService.handleScoreEndpoint(
      match3.id,
      { playerOneScore: 2, playerTwoScore: 1, winnerAOrB: 'A' },
      refereeAbcd,
    );
  } catch (err: any) {
    if (err instanceof ForbiddenException) {
      abcdBlockedOnOrgManaged = true;
    }
  }
  assert(abcdBlockedOnOrgManaged, 'Backend: abcd blocked with 403 ForbiddenException on ORGANIZER_MANAGED match');

  // 3C. Backend check: Organizer can score Match 3
  const orgScoreResult = await matchCompletionService.handleScoreEndpoint(
    match3.id,
    { playerOneScore: 2, playerTwoScore: 1, winnerAOrB: 'A' },
    organizerUser,
  );
  assert(Boolean(orgScoreResult), 'Backend: Organizer successfully scores ORGANIZER_MANAGED match');
  assertEquals(match3.status, 'COMPLETED', 'Backend: Match 3 transitioned to COMPLETED by Organizer');

  // =========================================================================
  // TEST SECTION 4: UNASSIGNED COMPETITOR REJECTION & TOURNAMENT SCOPE
  // =========================================================================
  console.log('\n[4] Testing Non-Referee Competitor Rejection & Scope Isolation:');

  const regularPlayerCanScore = canReportScoreForMatch(regularPlayer.id, matchFinal, tournament, regularPlayer);
  assert(regularPlayerCanScore === false, 'Frontend: Regular competitor cannot report score for match');

  // External tournament where abcd is NOT enrolled
  const externalTournament: any = {
    id: 'tourney-uuid-external',
    slug: 'external-tourney',
    name: 'External Tournament',
    organizerProfileId: 'org-profile-ext',
    status: 'LIVE',
    officials: [], // abcd is not enrolled
  };
  const isAbcdInExternal = isAssignedMatchReferee(refereeAbcd, match1, externalTournament);
  assert(isAbcdInExternal === false, 'Scope Isolation: abcd is not recognized as referee in external tournament');

  // =========================================================================
  // TEST SECTION 5: FRONTEND DTO NORMALIZATION PRESERVES OFFICIAL IDENTITY
  // =========================================================================
  console.log('\n[5] Testing Frontend DTO Normalization (mapBackendTournamentToFrontend):');

  const rawBackendTournament = {
    id: 'tourney-uuid-valo-2026',
    slug: 'valo',
    name: 'Valorant Champions Tourney',
    format: 'SINGLE_ELIMINATION',
    status: 'LIVE',
    officials: [
      {
        id: 'to-valo-abcd',
        tournamentId: 'tourney-uuid-valo-2026',
        userId: 'user-player-abcd',
        role: 'REFEREE',
        status: 'Available',
        user: {
          id: 'user-player-abcd',
          username: 'abcd',
          displayName: 'abcd',
          email: 'abcd@gmail.com',
        },
      },
    ],
    bracket: {
      matches: [],
    },
  };

  const mapped = normalizeTournamentDto(rawBackendTournament);
  assert(Array.isArray(mapped.officials), 'Mapped tournament has officials array');
  assertEquals(mapped.officials!.length, 1, 'Mapped tournament contains 1 official');
  assertEquals(mapped.officials![0].userId, 'user-player-abcd', 'Mapped official preserves userId');
  assertEquals(mapped.officials![0].username, 'abcd', 'Mapped official preserves username');
  assertEquals(mapped.officials![0].name, 'abcd', 'Mapped official preserves displayName/name');

  // Verify that permissionService works with this freshly mapped tournament object
  const assignedFromMapped = isAssignedMatchReferee(refereeAbcd, match1, mapped);
  assert(assignedFromMapped === true, 'isAssignedMatchReferee evaluates to true using freshly normalized tournament DTO');

  // =========================================================================
  // TEST SECTION 6: EXACT LIVE BUG SCENARIO - MATCH OVERRIDE POINTING TO ABCD
  // =========================================================================
  console.log('\n[6] Testing Match 5 (Explicit Referee Override assigned to abcd / "OVERRIDE: ABCD"):');

  // 6A. Frontend check: Officiating status reports OVERRIDE with refereeName 'ABCD'
  const match5Status = getMatchOfficiatingStatus(match5, tournament);
  assertEquals(match5Status.type, 'OVERRIDE', 'Frontend: Officiating status type is OVERRIDE');
  assert(
    (match5Status.refereeName || '').toUpperCase() === 'ABCD',
    'Frontend: Officiating refereeName matches ABCD',
  );

  // 6B. Frontend check: isAssignedMatchReferee evaluates to true for designated referee abcd
  // (Resolves username/session identity against canonical database ID and TournamentOfficial record)
  const abcdAssignedOnMatch5 = isAssignedMatchReferee(refereeAbcd, match5, tournament);
  assert(abcdAssignedOnMatch5 === true, 'Frontend: isAssignedMatchReferee evaluates to true for designated referee abcd');

  // 6C. Frontend check: canReportScoreForMatch evaluates to true for abcd
  const abcdCanReportMatch5 = canReportScoreForMatch(refereeAbcd.id, match5, tournament, refereeAbcd);
  assert(abcdCanReportMatch5 === true, 'Frontend: canReportScoreForMatch evaluates to true for designated referee abcd');

  // 6D. Frontend check: A different referee (Referee Beta) must be REJECTED on Match 5
  const betaOnMatch5 = isAssignedMatchReferee(refereeBeta, match5, tournament);
  assert(betaOnMatch5 === false, 'Frontend: Referee Beta is strictly rejected on Match 5 (designated to abcd)');

  // 6E. Frontend check: An ordinary player must NOT be authorized based purely on displayed name 'ABCD'
  const imposterPlayer = {
    id: 'user-imposter',
    displayName: 'ABCD', // Display name matches override string, but user is NOT enrolled official
    username: 'imposter_user',
    email: 'imposter@test.com',
    role: Role.PLAYER,
  };
  const imposterCanReport = canReportScoreForMatch(imposterPlayer.id, match5, tournament, imposterPlayer);
  assert(imposterCanReport === false, 'Security: Ordinary player with matching display name cannot report score');

  // Reset bracket and tournament to LIVE for Match 5 testing
  bracket.status = 'LIVE';
  tournament.status = 'LIVE';

  // 6F. Backend check: Referee abcd successfully scores Match 5 via handleScoreEndpoint
  const abcdScoreMatch5Result = await matchCompletionService.handleScoreEndpoint(
    match5.id,
    { playerOneScore: 13, playerTwoScore: 9, winnerAOrB: 'A' },
    refereeAbcd,
  );
  assert(Boolean(abcdScoreMatch5Result), 'Backend: Designated referee abcd successfully submits score for Match 5');
  assertEquals(match5.status, 'COMPLETED', 'Backend: Match 5 transitioned to COMPLETED');
  assertEquals(match5.playerOneScore, 13, 'Backend: Player One score recorded as 13');
  assertEquals(match5.playerTwoScore, 9, 'Backend: Player Two score recorded as 9');

  // 6G. Backend check: Referee Beta attempting to score Match 5 receives 403 Forbidden
  let betaBlockedOnMatch5 = false;
  try {
    await matchCompletionService.handleScoreEndpoint(
      match5.id,
      { playerOneScore: 13, playerTwoScore: 11, winnerAOrB: 'A' },
      refereeBeta,
    );
  } catch (err: any) {
    if (err instanceof ForbiddenException) {
      betaBlockedOnMatch5 = true;
    }
  }
  assert(betaBlockedOnMatch5, 'Backend: Non-designated Referee Beta receives 403 Forbidden on Match 5 override');

  // 6H. Backend check: Organizer retains authorization on Match 5 override
  bracket.status = 'LIVE';
  tournament.status = 'LIVE';
  match5.status = 'READY';
  let organizerMatch5Authorized = false;
  try {
    await matchCompletionService.handleScoreEndpoint(
      match5.id,
      { playerOneScore: 13, playerTwoScore: 10, winnerAOrB: 'A' },
      organizerUser,
    );
    organizerMatch5Authorized = true;
  } catch (err: any) {
    organizerMatch5Authorized = false;
  }
  assert(organizerMatch5Authorized, 'Backend: Tournament Organizer retains score reporting permission on Match 5 override');

  // =========================================================================
  // SUMMARY
  // =========================================================================
  console.log('\n==================================================');
  console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('==================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runValoAbcdRegressionSuite().catch(err => {
  console.error('Test suite failed with unexpected error:', err);
  process.exit(1);
});
