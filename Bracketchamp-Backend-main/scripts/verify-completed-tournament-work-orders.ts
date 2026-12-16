/**
 * Backend Verification Suite: Referee Work Orders After Tournament Completion
 *
 * Tests:
 * 1. Ongoing tournament with pending referee work orders & invitations.
 * 2. Completed / archived tournament with pending referee work orders & invitations (blocked/filtered).
 * 3. Completed tournament with previously completed referee assignments (preserved as history).
 * 4. Tournament completion status changing while referee session state is open.
 */

import {
  OfficialsService,
  Role,
  MatchStatus,
  OfficialInviteStatus,
} from '../src/modules/officials/officials.service';
import { User } from '@prisma/client';
import { BadRequestException } from '@nestjs/common';

let passed = 0;
let failed = 0;

function assert(condition: boolean, name: string, detail?: string) {
  if (condition) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${name}${detail ? ` (${detail})` : ''}`);
  }
}

function assertEquals(actual: any, expected: any, name: string) {
  if (actual === expected) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${name} (expected: ${JSON.stringify(expected)}, got: ${JSON.stringify(actual)})`);
  }
}

async function runTests() {
  console.log('======================================================================');
  console.log('REFEREE WORK ORDERS AFTER TOURNAMENT COMPLETION - BACKEND VERIFICATION');
  console.log('======================================================================\n');

  const organizerUser: User = {
    id: 'org-user-1',
    firebaseUid: 'fb-org-1',
    bcid: 'BC-ORG1',
    username: 'org_alex',
    email: 'org@demo.com',
    passwordHash: 'hash',
    isEmailVerified: true,
    displayName: 'Org Alex',
    photoUrl: null,
    phoneNumber: null,
    role: Role.ORGANIZER,
    status: 'ACTIVE' as any,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastLoginAt: new Date(),
  };

  const refUser: User = {
    id: 'ref-user-1',
    firebaseUid: 'fb-ref-1',
    bcid: 'BC-REF1',
    username: 'ref_casey',
    email: 'casey@referees.org',
    passwordHash: 'hash',
    isEmailVerified: true,
    displayName: 'Ref Casey',
    photoUrl: null,
    phoneNumber: '+15550001111',
    role: Role.PLAYER,
    status: 'ACTIVE' as any,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastLoginAt: new Date(),
  };

  const ongoingTournament: any = {
    id: 'tourn-ongoing',
    name: 'Ongoing Spring Open',
    gameTitle: 'Valorant',
    status: 'LIVE',
    visibility: 'PUBLIC',
    organizerProfileId: 'org-prof-1',
    organizerProfile: { id: 'org-prof-1', userId: organizerUser.id, organizationName: 'Org Esports' },
    _count: { registrations: 8 },
  };

  const completedTournament: any = {
    id: 'tourn-completed',
    name: 'Completed Winter Cup',
    gameTitle: 'Valorant',
    status: 'COMPLETED',
    visibility: 'PUBLIC',
    organizerProfileId: 'org-prof-1',
    organizerProfile: { id: 'org-prof-1', userId: organizerUser.id, organizationName: 'Org Esports' },
    _count: { registrations: 16 },
  };

  const db = {
    tournaments: [ongoingTournament, completedTournament],
    officialProfiles: [{ id: 'op-1', userId: refUser.id, certification: 'Pro', verified: true }],
    tournamentOfficials: [
      {
        id: 'to-ongoing',
        tournamentId: ongoingTournament.id,
        userId: refUser.id,
        role: 'REFEREE',
        status: 'Busy',
        createdAt: new Date(),
        tournament: ongoingTournament,
        user: refUser,
      },
      {
        id: 'to-completed',
        tournamentId: completedTournament.id,
        userId: refUser.id,
        role: 'REFEREE',
        status: 'Busy', // Stale Busy status left when tournament completed
        createdAt: new Date(),
        tournament: completedTournament,
        user: refUser,
      },
    ],
    matches: [
      {
        id: 'm-ongoing-live',
        round: 1,
        matchNumber: 1,
        status: MatchStatus.LIVE,
        player1Id: 'p1',
        player2Id: 'p2',
        bracket: { tournamentId: ongoingTournament.id, tournament: ongoingTournament },
      },
      {
        id: 'm-ongoing-ready',
        round: 1,
        matchNumber: 2,
        status: MatchStatus.READY,
        player1Id: 'p3',
        player2Id: 'p4',
        bracket: { tournamentId: ongoingTournament.id, tournament: ongoingTournament },
      },
      {
        id: 'm-comp-stale-ready',
        round: 2,
        matchNumber: 1,
        status: MatchStatus.READY, // Stale work order in completed tournament
        player1Id: 'p1',
        player2Id: 'p2',
        bracket: { tournamentId: completedTournament.id, tournament: completedTournament },
      },
      {
        id: 'm-comp-stale-swiss-pending',
        round: 2,
        matchNumber: 2,
        status: MatchStatus.PENDING, // Stale Swiss stage work order in completed tournament
        player1Id: 'p3',
        player2Id: 'p4',
        swissRound: { stage: { tournamentId: completedTournament.id, tournament: completedTournament } },
      },
      {
        id: 'm-comp-history',
        round: 1,
        matchNumber: 1,
        status: MatchStatus.COMPLETED, // Historical completed assignment
        player1Id: 'p1',
        player2Id: 'p2',
        bracket: { tournamentId: completedTournament.id, tournament: completedTournament },
      },
    ],
    matchAssignments: [] as any[],
    officialInvitations: [
      {
        id: 'inv-ongoing-pending',
        tournamentId: ongoingTournament.id,
        tournament: ongoingTournament,
        name: 'Ref Casey',
        email: refUser.email,
        phoneNumber: null,
        role: 'REFEREE',
        status: OfficialInviteStatus.PENDING,
        inviteCode: 'ONG-1111',
        tokenHash: 'hash-ong',
        expiresAt: new Date(Date.now() + 86400000),
        acceptedAt: null,
        acceptedByUserId: null,
        createdAt: new Date(),
      },
      {
        id: 'inv-comp-pending',
        tournamentId: completedTournament.id,
        tournament: completedTournament,
        name: 'Ref Casey',
        email: refUser.email,
        phoneNumber: null,
        role: 'REFEREE',
        status: OfficialInviteStatus.PENDING,
        inviteCode: 'CMP-2222',
        tokenHash: 'hash-cmp-pend',
        expiresAt: new Date(Date.now() + 86400000),
        acceptedAt: null,
        acceptedByUserId: null,
        createdAt: new Date(),
      },
      {
        id: 'inv-comp-accepted',
        tournamentId: completedTournament.id,
        tournament: completedTournament,
        name: 'Ref Casey',
        email: refUser.email,
        phoneNumber: null,
        role: 'REFEREE',
        status: OfficialInviteStatus.ACCEPTED,
        inviteCode: 'CMP-3333',
        tokenHash: 'hash-cmp-acc',
        expiresAt: new Date(Date.now() + 86400000),
        acceptedAt: new Date(Date.now() - 3600000),
        acceptedByUserId: refUser.id,
        createdAt: new Date(Date.now() - 7200000),
      },
    ],
  };

  db.matchAssignments = [
    {
      id: 'ma-1',
      matchId: 'm-ongoing-live',
      tournamentOfficialId: 'to-ongoing',
      role: 'MAIN_REFEREE',
      assignedAt: new Date(),
      match: db.matches[0],
      tournamentOfficial: db.tournamentOfficials[0],
    },
    {
      id: 'ma-2',
      matchId: 'm-ongoing-ready',
      tournamentOfficialId: 'to-ongoing',
      role: 'MAIN_REFEREE',
      assignedAt: new Date(),
      match: db.matches[1],
      tournamentOfficial: db.tournamentOfficials[0],
    },
    {
      id: 'ma-3',
      matchId: 'm-comp-stale-ready',
      tournamentOfficialId: 'to-completed',
      role: 'MAIN_REFEREE',
      assignedAt: new Date(),
      match: db.matches[2],
      tournamentOfficial: db.tournamentOfficials[1],
    },
    {
      id: 'ma-4',
      matchId: 'm-comp-stale-swiss-pending',
      tournamentOfficialId: 'to-completed',
      role: 'MAIN_REFEREE',
      assignedAt: new Date(),
      match: db.matches[3],
      tournamentOfficial: db.tournamentOfficials[1],
    },
    {
      id: 'ma-5',
      matchId: 'm-comp-history',
      tournamentOfficialId: 'to-completed',
      role: 'MAIN_REFEREE',
      assignedAt: new Date(),
      match: db.matches[4],
      tournamentOfficial: db.tournamentOfficials[1],
    },
  ];

  const mockPrisma: any = {
    tournament: {
      findUnique: async ({ where }: any) => {
        return db.tournaments.find((t) => t.id === where.id) || null;
      },
    },
    match: {
      findUnique: async ({ where }: any) => {
        return db.matches.find((m) => m.id === where.id) || null;
      },
    },
    bracketMatch: {
      findUnique: async ({ where }: any) => {
        return db.matches.find((m) => m.id === where.id) || null;
      },
    },
    tournamentOfficial: {
      findMany: async ({ where }: any) => {
        return db.tournamentOfficials
          .filter((to) => (!where?.userId || to.userId === where.userId) && (!where?.tournamentId || to.tournamentId === where.tournamentId))
          .map((to) => ({
            ...to,
            matchAssignments: db.matchAssignments.filter((ma) => ma.tournamentOfficialId === to.id),
          }));
      },
      findFirst: async ({ where }: any) => {
        return db.tournamentOfficials.find((to) => to.tournamentId === where.tournamentId && to.userId === where.userId) || null;
      },
    },
    matchOfficialAssignment: {
      findMany: async ({ where }: any) => {
        return db.matchAssignments.filter((ma) => {
          if (where?.tournamentOfficial?.userId && ma.tournamentOfficial.userId !== where.tournamentOfficial.userId) {
            return false;
          }
          if (where?.tournamentOfficial?.tournamentId && ma.tournamentOfficial.tournamentId !== where.tournamentOfficial.tournamentId) {
            return false;
          }
          return true;
        });
      },
    },
    officialInvitation: {
      findMany: async ({ where }: any) => {
        if (where?.OR) {
          const emailRule = where.OR.find((o: any) => o.email);
          const emailVal = emailRule?.email?.equals?.toLowerCase();
          return db.officialInvitations.filter(
            (inv) =>
              (emailVal && inv.email?.toLowerCase() === emailVal) ||
              inv.acceptedByUserId === refUser.id
          );
        }
        return db.officialInvitations.filter((inv) => (!where?.status || inv.status === where.status));
      },
      findUnique: async ({ where }: any) => {
        if (where?.inviteCode) return db.officialInvitations.find((inv) => inv.inviteCode === where.inviteCode) || null;
        if (where?.id) return db.officialInvitations.find((inv) => inv.id === where.id) || null;
        return null;
      },
      findFirst: async ({ where }: any) => {
        const orList = where?.OR || [];
        return (
          db.officialInvitations.find((inv) =>
            orList.some(
              (cond: any) =>
                (cond.inviteCode && inv.inviteCode === cond.inviteCode) ||
                (cond.tokenHash && inv.tokenHash === cond.tokenHash) ||
                (cond.id && inv.id === cond.id)
            )
          ) || null
        );
      },
    },
    registration: { findFirst: async () => null },
    teamMember: { findFirst: async () => null },
  };

  const service = new OfficialsService(mockPrisma);

  // Case 1 & Case 2 & Case 3 on getMyOfficialInvitations
  console.log('[1] Testing getMyOfficialInvitations across ongoing and completed tournaments...');
  const myInvites = await service.getMyOfficialInvitations(refUser);
  assert(myInvites.some((i) => i.id === 'inv-ongoing-pending'), 'Case 1: Pending invitation for ongoing tournament is returned');
  assert(!myInvites.some((i) => i.id === 'inv-comp-pending'), 'Case 2: Pending invitation for completed tournament is filtered out');
  assert(myInvites.some((i) => i.id === 'inv-comp-accepted'), 'Case 3: ACCEPTED historical invitation for completed tournament is preserved');

  // Validation & acceptance blocked for completed tournament invitation
  console.log('\n[2] Testing validateInvitationTokenOrCode and acceptOfficialInvitation on completed tournament...');
  const validationRes = await service.validateInvitationTokenOrCode('CMP-2222');
  assertEquals(validationRes.valid, false, 'Case 2: Pending invite validation returns valid=false for completed tournament');
  assertEquals(validationRes.isTournamentClosed, true, 'Case 2: validation returns isTournamentClosed=true');

  let acceptRejected = false;
  try {
    await service.acceptOfficialInvitation(refUser, { inviteCode: 'CMP-2222' });
  } catch (e: any) {
    if (e instanceof BadRequestException) acceptRejected = true;
  }
  assert(acceptRejected, 'Case 2: acceptOfficialInvitation rejects pending invite for completed tournament');

  // Assigning official to match or creating new invite blocked on completed tournament
  console.log('\n[3] Testing organizer write guards on completed tournament...');
  let assignRejected = false;
  try {
    await service.assignMatchOfficial('m-comp-stale-ready', organizerUser, {
      officialId: 'to-completed',
    });
  } catch (e: any) {
    if (e instanceof BadRequestException) assignRejected = true;
  }
  assert(assignRejected, 'Case 2: assignMatchOfficial rejects closed tournament');

  let createInviteRejected = false;
  try {
    await service.createOfficialInvitation(completedTournament.id, organizerUser, {
      name: 'New Ref',
      email: 'new@referees.org',
    });
  } catch (e: any) {
    if (e instanceof BadRequestException) createInviteRejected = true;
  }
  assert(createInviteRejected, 'Case 2: createOfficialInvitation rejects closed tournament');

  // getMyOfficialAssignedMatches
  console.log('\n[4] Testing getMyOfficialAssignedMatches...');
  const myMatches = await service.getMyOfficialAssignedMatches(refUser);
  assert(myMatches.some((m) => m.matchId === 'm-ongoing-live'), 'Case 1: Live match in ongoing tournament returned');
  assert(myMatches.some((m) => m.matchId === 'm-ongoing-ready'), 'Case 1: Ready match in ongoing tournament returned');
  assert(!myMatches.some((m) => m.matchId === 'm-comp-stale-ready'), 'Case 2: Stale READY match in completed tournament filtered out');
  assert(!myMatches.some((m) => m.matchId === 'm-comp-stale-swiss-pending'), 'Case 2: Stale PENDING Swiss match in completed tournament filtered out');
  assert(myMatches.some((m) => m.matchId === 'm-comp-history'), 'Case 3: Historical COMPLETED match in completed tournament preserved');

  // getMyOfficialTournaments & getTournamentOfficials
  console.log('\n[5] Testing getMyOfficialTournaments and getTournamentOfficials...');
  const myTournaments = await service.getMyOfficialTournaments(refUser);
  const ongoingSummary = myTournaments.find((t) => t.tournamentId === ongoingTournament.id)!;
  const completedSummary = myTournaments.find((t) => t.tournamentId === completedTournament.id)!;

  assertEquals(ongoingSummary.liveMatchesCount, 1, 'Case 1: Ongoing tournament liveMatchesCount is 1');
  assertEquals(ongoingSummary.pendingMatchesCount, 2, 'Case 1: Ongoing tournament pendingMatchesCount includes 1 LIVE + 1 READY = 2');
  assertEquals(ongoingSummary.officialStatus, 'Busy', 'Case 1: Ongoing officialStatus retains Busy');

  assertEquals(completedSummary.liveMatchesCount, 0, 'Case 2: Completed tournament liveMatchesCount is 0');
  assertEquals(completedSummary.pendingMatchesCount, 0, 'Case 2: Completed tournament pendingMatchesCount is 0');
  assertEquals(completedSummary.completedMatchesCount, 1, 'Case 3: Completed tournament completedMatchesCount preserves 1');
  assertEquals(completedSummary.officialStatus, 'Available', 'Case 2: Stale Busy cleared to Available on completed tournament');

  const compRoster = await service.getTournamentOfficials(completedTournament.id);
  assertEquals(compRoster[0].status, 'Available', 'Case 2: getTournamentOfficials clears Busy on completed tournament');
  assertEquals(compRoster[0].matchesToday, 0, 'Case 2: getTournamentOfficials clears matchesToday on completed tournament');
  assertEquals(compRoster[0].matchesOfficiated, 1, 'Case 3: getTournamentOfficials preserves matchesOfficiated=1');

  // Case 4: Tournament status transitions LIVE -> COMPLETED while session is active
  console.log('\n[6] Testing live transition of ongoing tournament to COMPLETED...');
  ongoingTournament.status = 'COMPLETED';

  const afterInvites = await service.getMyOfficialInvitations(refUser);
  const afterMatches = await service.getMyOfficialAssignedMatches(refUser);
  const afterTournaments = await service.getMyOfficialTournaments(refUser);
  const transitionedSummary = afterTournaments.find((t) => t.tournamentId === ongoingTournament.id)!;

  assert(!afterInvites.some((i) => i.id === 'inv-ongoing-pending'), 'Case 4: Previously pending invite disappears immediately on tournament completion');
  assert(!afterMatches.some((m) => m.tournamentId === ongoingTournament.id && m.status !== MatchStatus.COMPLETED), 'Case 4: Pending/live work orders disappear immediately on tournament completion');
  assertEquals(transitionedSummary.liveMatchesCount, 0, 'Case 4: Transitioned tournament liveMatchesCount drops to 0');
  assertEquals(transitionedSummary.pendingMatchesCount, 0, 'Case 4: Transitioned tournament pendingMatchesCount drops to 0');
  assertEquals(transitionedSummary.officialStatus, 'Available', 'Case 4: Transitioned tournament clears Busy status');

  console.log('\n======================================================================');
  console.log(`TOTAL ASSERTIONS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('======================================================================');
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
