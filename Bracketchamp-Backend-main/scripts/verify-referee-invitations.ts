/**
 * Backend Referee Invitation & Onboarding Verification Suite
 *
 * Validates:
 * 1. Invitation creation with cryptographically secure single-use token & readable inviteCode
 * 2. Token hashing (SHA-256 stored in DB, raw token never stored)
 * 3. Organizer authorization and tournament isolation (Forbidden on non-owner)
 * 4. Duplicate prevention (duplicate pending invite or existing roster referee)
 * 5. Public / deep-link token & code validation
 * 6. Expiry detection & handling
 * 7. Resending invitations (renews token & extends expiration)
 * 8. Revoking invitations (blocks subsequent acceptance)
 * 9. Safe acceptance & account linking (anti-impersonation, email verification, role escalation protection)
 * 10. Automatic OfficialProfile creation & TournamentOfficial roster enrollment
 * 11. Separation between roster membership and match assignment
 * 12. Referee self-service endpoints (my invitations, tournaments, and assigned matches)
 */

import {
  OfficialsService,
  Role,
  TournamentVisibility,
  MatchStatus,
  OfficialInviteStatus,
} from '../src/modules/officials/officials.service';
import { User } from '@prisma/client';
import {
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import * as crypto from 'crypto';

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

async function runTests() {
  console.log('================================================================');
  console.log('STARTING REFEREE INVITATION & ONBOARDING VERIFICATION SUITE');
  console.log('================================================================\n');

  let mockDb: {
    tournaments: any[];
    users: any[];
    tournamentOfficials: any[];
    officialInvitations: any[];
    officialProfiles: any[];
    matches: any[];
    matchAssignments: any[];
  } = {
    tournaments: [],
    users: [],
    tournamentOfficials: [],
    officialInvitations: [],
    officialProfiles: [],
    matches: [],
    matchAssignments: [],
  };

  const organizerUser: User = {
    id: 'user-org-1',
    firebaseUid: 'fb-org-1',
    bcid: 'BC-ORG1',
    username: 'organizer_alex',
    email: 'alex@tournament.org',
    passwordHash: 'hash',
    isEmailVerified: true,
    displayName: 'Alex Reed (Organizer)',
    photoUrl: null,
    phoneNumber: null,
    role: Role.ORGANIZER,
    status: 'ACTIVE' as any,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastLoginAt: new Date(),
  };

  const imposterUser: User = {
    id: 'user-imposter',
    firebaseUid: 'fb-imp-1',
    bcid: 'BC-IMP1',
    username: 'imposter_dan',
    email: 'dan@other.org',
    passwordHash: 'hash',
    isEmailVerified: true,
    displayName: 'Dan Imposter',
    photoUrl: null,
    phoneNumber: null,
    role: Role.ORGANIZER,
    status: 'ACTIVE' as any,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastLoginAt: new Date(),
  };

  const registeredReferee: any = {
    id: 'user-ref-sarah',
    firebaseUid: 'fb-ref-sarah',
    bcid: 'BC-REF1',
    username: 'sarah_c',
    email: 'sarah.connor@referees.org',
    passwordHash: 'hash',
    isEmailVerified: true,
    displayName: 'Sarah Connor',
    photoUrl: null,
    phoneNumber: '+15551234567',
    role: Role.PLAYER, // starts as player, will escalate safely upon onboarding
    status: 'ACTIVE' as any,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastLoginAt: new Date(),
  };

  const unverifiedUser: User = {
    id: 'user-unverified',
    firebaseUid: 'fb-unver-1',
    bcid: 'BC-UNVER1',
    username: 'unverified_tom',
    email: 'tom@referee.org',
    passwordHash: 'hash',
    isEmailVerified: false,
    displayName: 'Tom Unverified',
    photoUrl: null,
    phoneNumber: null,
    role: Role.PLAYER,
    status: 'ACTIVE' as any,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastLoginAt: new Date(),
  };

  const testTournament: any = {
    id: 'tourn-summer-2026',
    name: 'Summer Championship 2026',
    slug: 'summer-championship-2026',
    organizerProfileId: 'org-prof-1',
    visibility: TournamentVisibility.PUBLIC,
    status: 'LIVE',
    gameTitle: 'Valorant',
    organizerProfile: {
      id: 'org-prof-1',
      userId: organizerUser.id,
      organizationName: 'Alex Esports League',
    },
    _count: {
      registrations: 16,
    },
  };

  const demoPlayerAlex: any = {
    id: 'user-demo-alex',
    firebaseUid: 'fb-demo-alex',
    bcid: 'BCP-000412',
    username: 'alex_j',
    email: 'alex.johnson@demo.com',
    passwordHash: 'hash',
    isEmailVerified: false, // Initially unverified mock email address
    displayName: 'Alex Johnson',
    photoUrl: null,
    phoneNumber: '+15550192834',
    role: Role.PLAYER,
    status: 'ACTIVE' as any,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastLoginAt: new Date(),
  };

  function resetDb() {
    mockDb = {
      tournaments: [testTournament],
      users: [organizerUser, imposterUser, registeredReferee, unverifiedUser, demoPlayerAlex],
      tournamentOfficials: [],
      officialInvitations: [],
      officialProfiles: [],
      matches: [
        {
          id: 'match-round-1',
          round: 1,
          matchNumber: 1,
          status: MatchStatus.SCHEDULED,
          bracket: { tournament: testTournament },
        },
      ],
      matchAssignments: [],
    };
  }

  resetDb();

  // Create Mock Prisma Service
  const mockPrisma: any = {
    tournament: {
      findUnique: async ({ where }: any) => {
        return mockDb.tournaments.find(t => t.id === where.id) || null;
      },
    },
    user: {
      findUnique: async ({ where }: any) => {
        if (where.id) return mockDb.users.find(u => u.id === where.id) || null;
        if (where.email) return mockDb.users.find(u => u.email.toLowerCase() === where.email.toLowerCase()) || null;
        return null;
      },
      findFirst: async ({ where }: any) => {
        return mockDb.users[0] || null;
      },
      update: async ({ where, data }: any) => {
        const u = mockDb.users.find(x => x.id === where.id);
        if (u) Object.assign(u, data);
        return u;
      },
    },
    officialProfile: {
      upsert: async ({ where, create, update }: any) => {
        let p = mockDb.officialProfiles.find(x => x.userId === where.userId);
        if (p) {
          Object.assign(p, update);
        } else {
          p = { id: 'prof-' + Math.random().toString(36).substr(2, 6), ...create };
          mockDb.officialProfiles.push(p);
        }
        return p;
      },
    },
    tournamentOfficial: {
      findUnique: async ({ where }: any) => {
        if (where.tournamentId_userId) {
          return mockDb.tournamentOfficials.find(
            to => to.tournamentId === where.tournamentId_userId.tournamentId &&
                  to.userId === where.tournamentId_userId.userId
          ) || null;
        }
        return mockDb.tournamentOfficials.find(to => to.id === where.id) || null;
      },
      findFirst: async ({ where }: any) => {
        return mockDb.tournamentOfficials.find(to => to.tournamentId === where.tournamentId) || null;
      },
      findMany: async ({ where }: any) => {
        return mockDb.tournamentOfficials
          .filter(to => (!where.tournamentId || to.tournamentId === where.tournamentId) && (!where.userId || to.userId === where.userId))
          .map(to => {
            const user = mockDb.users.find(u => u.id === to.userId);
            const prof = mockDb.officialProfiles.find(p => p.userId === to.userId);
            return {
              ...to,
              user: user ? { ...user, officialProfile: prof } : null,
              tournament: testTournament,
              matchAssignments: mockDb.matchAssignments.filter(ma => ma.tournamentOfficialId === to.id),
            };
          });
      },
      upsert: async ({ where, create, update }: any) => {
        let to = mockDb.tournamentOfficials.find(
          x => x.tournamentId === where.tournamentId_userId.tournamentId &&
               x.userId === where.tournamentId_userId.userId
        );
        if (to) {
          Object.assign(to, update);
        } else {
          to = {
            id: 'to-' + Math.random().toString(36).substr(2, 6),
            ...create,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          mockDb.tournamentOfficials.push(to);
        }
        const user = mockDb.users.find(u => u.id === to.userId);
        return { ...to, user };
      },
      delete: async ({ where }: any) => {
        const idx = mockDb.tournamentOfficials.findIndex(x => x.id === where.id);
        if (idx !== -1) mockDb.tournamentOfficials.splice(idx, 1);
        return { success: true };
      },
    },
    officialInvitation: {
      findUnique: async ({ where }: any) => {
        let inv = null;
        if (where.tokenHash) inv = mockDb.officialInvitations.find(x => x.tokenHash === where.tokenHash);
        if (where.inviteCode) inv = mockDb.officialInvitations.find(x => x.inviteCode === where.inviteCode);
        if (where.id) inv = mockDb.officialInvitations.find(x => x.id === where.id);
        if (inv) return { ...inv, tournament: testTournament };
        return null;
      },
      findFirst: async ({ where }: any) => {
        let list = [...mockDb.officialInvitations];
        if (where.tournamentId) list = list.filter(x => x.tournamentId === where.tournamentId);
        if (where.status) list = list.filter(x => x.status === where.status);
        if (where.id) list = list.filter(x => x.id === where.id);

        if (where.OR) {
          list = list.filter(x => {
            return where.OR.some((cond: any) => {
              const condEmail = cond.email?.equals || cond.email;
              if (condEmail && x.email?.toLowerCase() === condEmail.toLowerCase()) return true;
              if (cond.phoneNumber && x.phoneNumber === cond.phoneNumber) return true;
              if (cond.tokenHash && x.tokenHash === cond.tokenHash) return true;
              if (cond.inviteCode && x.inviteCode === cond.inviteCode) return true;
              return false;
            });
          });
        }

        if (where.expiresAt?.gt) {
          list = list.filter(x => x.expiresAt > where.expiresAt.gt);
        }

        const inv = list[0] || null;
        if (inv) return { ...inv, tournament: testTournament };
        return null;
      },
      findMany: async ({ where }: any) => {
        let list = [...mockDb.officialInvitations];
        if (where.tournamentId) list = list.filter(x => x.tournamentId === where.tournamentId);
        if (where.OR) {
          list = list.filter(x => {
            return where.OR.some((cond: any) => {
              const condEmail = cond.email?.equals || cond.email;
              if (condEmail && x.email?.toLowerCase() === condEmail.toLowerCase()) return true;
              if (cond.phoneNumber && x.phoneNumber === cond.phoneNumber) return true;
              if (cond.acceptedByUserId && x.acceptedByUserId === cond.acceptedByUserId) return true;
              return false;
            });
          });
        }
        return list.map(inv => ({
          ...inv,
          tournament: testTournament,
          acceptedByUser: mockDb.users.find(u => u.id === inv.acceptedByUserId) || null,
        }));
      },
      create: async ({ data }: any) => {
        const inv = {
          id: 'inv-' + Math.random().toString(36).substr(2, 6),
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        mockDb.officialInvitations.push(inv);
        return inv;
      },
      update: async ({ where, data }: any) => {
        const inv = mockDb.officialInvitations.find(x => x.id === where.id);
        if (inv) Object.assign(inv, data, { updatedAt: new Date() });
        return inv;
      },
    },
    bracketMatch: {
      findUnique: async ({ where }: any) => {
        return mockDb.matches.find(m => m.id === where.id) || null;
      },
    },
    matchOfficialAssignment: {
      findMany: async ({ where }: any) => {
        return mockDb.matchAssignments.map(ma => ({
          ...ma,
          match: mockDb.matches.find(m => m.id === ma.matchId),
          tournamentOfficial: mockDb.tournamentOfficials.find(to => to.id === ma.tournamentOfficialId),
        }));
      },
      upsert: async ({ where, create, update }: any) => {
        const ma = {
          id: 'ma-' + Math.random().toString(36).substr(2, 6),
          ...create,
          assignedAt: new Date(),
        };
        mockDb.matchAssignments.push(ma);
        return ma;
      },
      delete: async () => ({ success: true }),
      deleteMany: async () => ({ count: 1 }),
    },
  };

  const service = new OfficialsService(mockPrisma);

  // =========================================================================
  // TEST SUITE 1: Invitation Creation, Tokens & Security
  // =========================================================================
  console.log('[1] Testing Invitation Creation & Cryptographic Security:');
  {
    resetDb();

    // Imposter creating invite -> 403 Forbidden
    let caught403 = false;
    try {
      await service.createOfficialInvitation(
        testTournament.id,
        imposterUser,
        { name: 'Sarah Connor', email: 'sarah.connor@referees.org' }
      );
    } catch (e: any) {
      if (e instanceof ForbiddenException) caught403 = true;
    }
    assert(caught403, 'Unauthorized organizer creating invitation throws ForbiddenException (403)');

    // Missing contact info (neither email nor phone) -> 400 BadRequest
    let caught400 = false;
    try {
      await service.createOfficialInvitation(
        testTournament.id,
        organizerUser,
        { name: 'Sarah Connor' }
      );
    } catch (e: any) {
      if (e instanceof BadRequestException) caught400 = true;
    }
    assert(caught400, 'Invitation without email or phone throws BadRequestException (400)');

    // Valid creation by Organizer
    const res = await service.createOfficialInvitation(
      testTournament.id,
      organizerUser,
      {
        name: 'Sarah Connor',
        email: 'SARAH.CONNOR@referees.org', // test case-insensitivity normalization
        phoneNumber: '+15551234567',
        role: 'HEAD_REFEREE',
      },
      'bractrac.com'
    );

    assert(res.success, 'Invitation successfully generated for Sarah Connor');
    assert(typeof res.token === 'string' && res.token.length === 64, 'Generated unguessable 64-char hex token');
    assert(res.invitation.inviteCode.startsWith('REF-'), 'Generated human-readable invite code starting with REF-');
    assertEquals(res.invitation.email, 'sarah.connor@referees.org', 'Email normalized to lowercase');
    assertEquals(res.invitation.status, 'PENDING', 'Initial invitation status is PENDING');
    assert(res.inviteUrl.includes('/invite/referee?token='), 'Generates valid web acceptance URL');
    assert(res.deepLinkUrl.startsWith('bractrac://invite/referee'), 'Generates valid Android deep-link URL');

    // Verify tokenHash in mock DB: DB stores SHA-256, NEVER raw token
    const stored = mockDb.officialInvitations[0];
    const expectedHash = crypto.createHash('sha256').update(res.token).digest('hex');
    assertEquals(stored.tokenHash, expectedHash, 'Token stored in database strictly as SHA-256 hash');
    assert(stored.token !== res.token, 'Raw invitation token is never stored in database');
  }

  // =========================================================================
  // TEST SUITE 2: Duplicate Prevention
  // =========================================================================
  console.log('\n[2] Testing Duplicate Prevention:');
  {
    // Try to invite Sarah Connor again while active pending invite exists -> 409 Conflict
    let duplicateInviteConflict = false;
    try {
      await service.createOfficialInvitation(
        testTournament.id,
        organizerUser,
        { name: 'Sarah Connor', email: 'sarah.connor@referees.org' }
      );
    } catch (e: any) {
      if (e instanceof ConflictException) duplicateInviteConflict = true;
    }
    assert(duplicateInviteConflict, 'Duplicate active invitation for same recipient throws ConflictException (409)');

    // Try to invite a referee who is already on the tournament roster -> 409 Conflict
    mockDb.tournamentOfficials.push({
      id: 'to-existing',
      tournamentId: testTournament.id,
      userId: registeredReferee.id,
      role: 'REFEREE',
      status: 'Available',
    });

    let alreadyOnRosterConflict = false;
    try {
      await service.createOfficialInvitation(
        testTournament.id,
        organizerUser,
        { name: 'Sarah Connor', email: 'sarah.connor@referees.org' }
      );
    } catch (e: any) {
      if (e instanceof ConflictException) alreadyOnRosterConflict = true;
    }
    assert(alreadyOnRosterConflict, 'Inviting referee already assigned to tournament roster throws ConflictException (409)');

    // Cleanup roster entry
    mockDb.tournamentOfficials = [];
  }

  // =========================================================================
  // TEST SUITE 3: Public / Deep-Link Token & Code Validation
  // =========================================================================
  console.log('\n[3] Testing Token & Code Validation (Deep Link / Public):');
  {
    const inv = mockDb.officialInvitations[0];

    // Valid lookup by inviteCode
    const validByCode = await service.validateInvitationTokenOrCode(inv.inviteCode);
    assert(validByCode.valid, 'Validation by inviteCode returns valid: true');
    assertEquals(validByCode.tournamentName, testTournament.name, 'Metadata returns correct tournament name');
    assertEquals(validByCode.name, 'Sarah Connor', 'Metadata returns invited referee name');

    // Invalid lookup -> 404 NotFound
    let caught404 = false;
    try {
      await service.validateInvitationTokenOrCode('REF-UNKNOWN999');
    } catch (e: any) {
      if (e instanceof NotFoundException) caught404 = true;
    }
    assert(caught404, 'Validation with non-existent code throws NotFoundException (404)');
  }

  // =========================================================================
  // TEST SUITE 4: Resend & Revoke Operations
  // =========================================================================
  console.log('\n[4] Testing Resend & Revocation:');
  {
    const inv = mockDb.officialInvitations[0];
    const initialHash = inv.tokenHash;

    // Imposter cannot resend -> 403 Forbidden
    let imposterResend403 = false;
    try {
      await service.resendOfficialInvitation(testTournament.id, inv.id, imposterUser);
    } catch (e: any) {
      if (e instanceof ForbiddenException) imposterResend403 = true;
    }
    assert(imposterResend403, 'Imposter resending invitation throws ForbiddenException (403)');

    // Organizer resends -> refreshes token and extends expiry
    const resent = await service.resendOfficialInvitation(testTournament.id, inv.id, organizerUser);
    assert(resent.success, 'Organizer can successfully resend invitation');
    assert(resent.invitation.status === 'PENDING', 'Resent invitation status remains PENDING');
    assert(inv.tokenHash !== initialHash, 'Resending regenerates fresh single-use token and hash');

    // Revocation by Organizer
    const revoked = await service.revokeOfficialInvitation(testTournament.id, inv.id, organizerUser);
    assert(revoked.success, 'Organizer can successfully revoke invitation');
    assertEquals(inv.status, OfficialInviteStatus.REVOKED, 'Invitation status updated to REVOKED');

    // Validation after revocation
    const validationAfterRevoke = await service.validateInvitationTokenOrCode(inv.inviteCode);
    assert(!validationAfterRevoke.valid, 'Revoked invitation is marked valid: false');
    assert(validationAfterRevoke.isRevoked, 'Validation reports isRevoked: true');

    // Cannot accept revoked invitation -> 400 BadRequest
    let acceptRevoked400 = false;
    try {
      await service.acceptOfficialInvitation(registeredReferee, { inviteCode: inv.inviteCode });
    } catch (e: any) {
      if (e instanceof BadRequestException) acceptRevoked400 = true;
    }
    assert(acceptRevoked400, 'Accepting a revoked invitation throws BadRequestException (400)');
  }

  // =========================================================================
  // TEST SUITE 5: Expiration Handling
  // =========================================================================
  console.log('\n[5] Testing Expiration Handling:');
  {
    // Create an expired invitation
    const expiredRes = await service.createOfficialInvitation(
      testTournament.id,
      organizerUser,
      { name: 'Dave Miller', email: 'dave@referees.org' }
    );
    const expiredInv = mockDb.officialInvitations.find(x => x.id === expiredRes.invitation.id);
    // Set expiry to the past
    expiredInv.expiresAt = new Date(Date.now() - 3600000);

    // Validation detects expired status
    const expiredValidation = await service.validateInvitationTokenOrCode(expiredInv.inviteCode);
    assert(!expiredValidation.valid, 'Expired invitation is marked valid: false');
    assert(expiredValidation.isExpired, 'Validation reports isExpired: true');
    assertEquals(expiredValidation.status, 'EXPIRED', 'Status calculated as EXPIRED');

    // Accepting expired invite throws BadRequestException (400)
    let acceptExpired400 = false;
    try {
      await service.acceptOfficialInvitation(registeredReferee, { inviteCode: expiredInv.inviteCode });
    } catch (e: any) {
      if (e instanceof BadRequestException) acceptExpired400 = true;
    }
    assert(acceptExpired400, 'Accepting expired invitation throws BadRequestException (400)');
  }

  // =========================================================================
  // TEST SUITE 6: Safe Acceptance, Verification & Role Upgrades
  // =========================================================================
  console.log('\n[6] Testing Acceptance, Account Linking & Role Protection:');
  {
    // Create fresh invitation for Sarah Connor
    const newInvite = await service.createOfficialInvitation(
      testTournament.id,
      organizerUser,
      { name: 'Sarah Connor', email: 'sarah.connor@referees.org', role: 'MAIN_REFEREE' }
    );

    // 1. Email Mismatch / Impersonation Protection:
    // Imposter Dan tries to accept Sarah's invitation -> 403 Forbidden
    let emailMismatch403 = false;
    try {
      await service.acceptOfficialInvitation(imposterUser, { inviteCode: newInvite.invitation.inviteCode });
    } catch (e: any) {
      if (e instanceof ForbiddenException) emailMismatch403 = true;
    }
    assert(emailMismatch403, 'Accepting invitation with mismatched email throws ForbiddenException (403)');

    // 2. Unverified Email Protection:
    const unverifiedInvite = await service.createOfficialInvitation(
      testTournament.id,
      organizerUser,
      { name: 'Tom Unverified', email: unverifiedUser.email }
    );
    let unverifiedEmail403 = false;
    try {
      await service.acceptOfficialInvitation(unverifiedUser, { inviteCode: unverifiedInvite.invitation.inviteCode });
    } catch (e: any) {
      if (e instanceof ForbiddenException) unverifiedEmail403 = true;
    }
    assert(unverifiedEmail403, 'Unverified account accepting invitation throws ForbiddenException (403)');

    // 3. Legitimate Acceptance by Sarah Connor:
    assertEquals(registeredReferee.role, Role.PLAYER, 'Referee initially holds PLAYER role');
    const acceptRes = await service.acceptOfficialInvitation(registeredReferee, {
      token: newInvite.token,
    });

    assert(acceptRes.success, 'Sarah Connor successfully accepts invitation');
    assertEquals(registeredReferee.role, Role.OFFICIAL, 'Player role safely escalated to OFFICIAL');

    // Verify OfficialProfile created
    const profile = mockDb.officialProfiles.find(p => p.userId === registeredReferee.id);
    assert(!!profile, 'OfficialProfile automatically provisioned for referee');
    assertEquals(profile?.certification, 'Regional', 'Default certification level established');

    // Verify TournamentOfficial roster enrollment
    const rosterEntry = mockDb.tournamentOfficials.find(
      to => to.tournamentId === testTournament.id && to.userId === registeredReferee.id
    );
    assert(!!rosterEntry, 'Referee enrolled in TournamentOfficial roster');
    assertEquals(rosterEntry?.status, 'Available', 'Official status initialized to Available');

    // Verify invitation marked ACCEPTED
    const acceptedInv = mockDb.officialInvitations.find(x => x.id === newInvite.invitation.id);
    assertEquals(acceptedInv.status, OfficialInviteStatus.ACCEPTED, 'Invitation status updated to ACCEPTED');
    assertEquals(acceptedInv.acceptedByUserId, registeredReferee.id, 'Invitation links to accepted user UUID');

    // 4. Double Acceptance Prevention:
    let doubleAcceptConflict = false;
    try {
      await service.acceptOfficialInvitation(registeredReferee, { token: newInvite.token });
    } catch (e: any) {
      if (e instanceof ConflictException) doubleAcceptConflict = true;
    }
    assert(doubleAcceptConflict, 'Attempting to re-accept an already accepted invitation throws ConflictException (409)');
  }

  // =========================================================================
  // TEST SUITE 7: Roster vs Match Assignment Separation
  // =========================================================================
  console.log('\n[7] Testing Roster Membership vs Match Assignment Separation:');
  {
    // Retrieve tournament officials: Sarah is on roster but has 0 assigned matches
    const officials = await service.getTournamentOfficials(testTournament.id, organizerUser);
    assertEquals(officials.length, 1, 'Tournament workforce hub contains 1 accepted official');
    assertEquals(officials[0].name, 'Sarah Connor', 'Official name matches Sarah Connor');
    assertEquals(officials[0].matchesToday, 0, 'New official has 0 match assignments');

    // Now organizer explicitly assigns Sarah to match-round-1
    const assignRes = await service.assignMatchOfficial(
      'match-round-1',
      organizerUser,
      { officialId: registeredReferee.id, role: 'HEAD_REFEREE' }
    );
    assert(assignRes.success, 'Organizer explicitly assigned official to match fixture');
    assertEquals(assignRes.officialUserId, registeredReferee.id, 'Match assignment correctly links to Sarah');
  }

  // =========================================================================
  // TEST SUITE 8: Referee Self-Service Endpoints (Web & Android)
  // =========================================================================
  console.log('\n[8] Testing Referee Self-Service Endpoints:');
  {
    // 1. My Invitations
    const myInvites = await service.getMyOfficialInvitations(registeredReferee);
    assert(Array.isArray(myInvites), 'getMyOfficialInvitations returns an array');
    assert(myInvites.length > 0, 'Returns Sarah Connor received invitations');
    assert(myInvites.some(i => i.status === 'ACCEPTED'), 'Contains accepted invitation history');

    // 2. My Tournaments
    const myTourneys = await service.getMyOfficialTournaments(registeredReferee);
    assert(Array.isArray(myTourneys), 'getMyOfficialTournaments returns an array');
    assertEquals(myTourneys.length, 1, 'Sarah has 1 assigned tournament');
    assertEquals(myTourneys[0].tournamentName, testTournament.name, 'Tournament name matches Summer Championship 2026');

    // 3. My Assigned Matches
    const myMatches = await service.getMyOfficialAssignedMatches(registeredReferee);
    assert(Array.isArray(myMatches), 'getMyOfficialAssignedMatches returns an array');
    assertEquals(myMatches.length, 1, 'Sarah has 1 assigned match fixture');
    assertEquals(myMatches[0].matchId, 'match-round-1', 'Match fixture ID matches match-round-1');
  }

  // =========================================================================
  // TEST SUITE 9: Demo Account Visibility, Privacy Isolation, and Safe Verification Workflow
  // =========================================================================
  console.log('\n[9] Testing Demo Account Visibility & Privacy Isolation (Regression):');
  {
    // 1. Organizer invites existing demo player Alex Johnson using mock email address
    const alexInvite = await service.createOfficialInvitation(
      testTournament.id,
      organizerUser,
      {
        name: 'Alex Johnson',
        email: 'alex.johnson@demo.com',
        phoneNumber: '+1 (555) 019-2834',
        role: 'REFEREE',
      }
    );
    assert(alexInvite.success, 'Organizer invites demo player Alex Johnson');
    assert(!!alexInvite.invitation.inviteCode, 'Invitation has valid inviteCode');

    // 2. Demo player Alex logs in and queries my invitations (without needing email inbox access)
    const alexInvites = await service.getMyOfficialInvitations(demoPlayerAlex);
    assert(Array.isArray(alexInvites), 'Alex retrieves invitations via getMyOfficialInvitations');
    assertEquals(alexInvites.length, 1, 'Alex sees exactly 1 pending referee invitation');
    assertEquals(alexInvites[0].email, 'alex.johnson@demo.com', 'Invitation matches Alex registered email');
    assertEquals(alexInvites[0].status, OfficialInviteStatus.PENDING, 'Invitation status is PENDING');
    assertEquals(alexInvites[0].tournamentName, testTournament.name, 'Tournament name is clearly visible in invitation');

    // 3. Privacy & Wrong-Account Isolation:
    // Imposter user Dan (imposter_dan) must NOT see Alex's invitation
    const imposterInvites = await service.getMyOfficialInvitations(imposterUser);
    assertEquals(imposterInvites.length, 0, 'Wrong account (Dan) cannot see Alex pending invitation');

    // Imposter user attempts to accept Alex's invitation using Alex's inviteCode
    let imposterForbidden = false;
    try {
      await service.acceptOfficialInvitation(imposterUser, {
        inviteCode: alexInvite.invitation.inviteCode,
      });
    } catch (e: any) {
      if (e instanceof ForbiddenException) imposterForbidden = true;
    }
    assert(imposterForbidden, 'Imposter attempting to accept another identity invitation is blocked (ForbiddenException 403)');

    // 4. Safe Development Workflow for Demo Account Acceptance (Requirement 5):
    // Alex's mock email has no real mailbox (isEmailVerified = false).
    // In dev mode (NODE_ENV !== 'production'), demo domain accounts (@demo.com) safely auto-verify
    assertEquals(demoPlayerAlex.role, Role.PLAYER, 'Alex role is initially PLAYER');
    const alexAcceptRes = await service.acceptOfficialInvitation(demoPlayerAlex, {
      inviteCode: alexInvite.invitation.inviteCode,
    });
    assert(alexAcceptRes.success, 'Alex successfully accepts referee invitation');
    assert(demoPlayerAlex.isEmailVerified, 'Demo account automatically marked verified in dev mode');
    assertEquals(demoPlayerAlex.role, Role.OFFICIAL, 'Alex role safely escalated to OFFICIAL');

    // Verify official profile and tournament roster entry created
    const alexProfile = mockDb.officialProfiles.find(p => p.userId === demoPlayerAlex.id);
    assert(!!alexProfile, 'OfficialProfile created for Alex');

    const alexRoster = mockDb.tournamentOfficials.find(
      to => to.tournamentId === testTournament.id && to.userId === demoPlayerAlex.id
    );
    assert(!!alexRoster, 'Alex added to tournament official roster');
    assertEquals(alexRoster?.status, 'Available', 'Alex official status is Available');

    // 5. Production Protection:
    // Non-demo unverified accounts in production throw ForbiddenException
    const regularUnverified = {
      ...unverifiedUser,
      id: 'reg-unverified-id',
      email: 'regular.person@realdomain.org',
    };
    mockDb.users.push(regularUnverified);
    const regInvite = await service.createOfficialInvitation(
      testTournament.id,
      organizerUser,
      { name: 'Regular Unverified', email: regularUnverified.email }
    );
    let regBlocked = false;
    try {
      await service.acceptOfficialInvitation(regularUnverified, {
        inviteCode: regInvite.invitation.inviteCode,
      });
    } catch (e: any) {
      if (e instanceof ForbiddenException) regBlocked = true;
    }
    assert(regBlocked, 'Non-demo unverified account is strictly blocked from accepting (403)');
  }

  console.log('\n==================================================');
  console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('==================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Fatal error during test execution:', err);
  process.exit(1);
});
