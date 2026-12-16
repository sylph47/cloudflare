/**
 * Backend Match Officials System Verification Suite
 *
 * Validates:
 * 1. Tournament officials retrieval (GET /tournaments/:id/officials)
 * 2. Empty state handling (returns [] without fallback or error)
 * 3. Organizer authorization and tournament isolation (ForbiddenException on non-owner)
 * 4. Private tournament visibility protection (Unauthorized / Forbidden)
 * 5. Adding tournament official (POST /tournaments/:id/officials)
 * 6. Duplicate prevention (ConflictException on duplicate assignment)
 * 7. Match official assignment persistence (POST /matches/:id/officials)
 * 8. Live match status escalation (status -> Busy)
 * 9. Match official unassignment (DELETE /matches/:id/officials)
 * 10. Tournament official removal (DELETE /tournaments/:id/officials/:officialId)
 */

import {
  OfficialsService,
  Role,
  TournamentVisibility,
  MatchStatus,
} from '../src/modules/officials/officials.service';
import { User } from '@prisma/client';

const TournamentStatus = {
  DRAFT: 'DRAFT',
  PUBLISHED: 'PUBLISHED',
  REGISTRATION_OPEN: 'REGISTRATION_OPEN',
  REGISTRATION_CLOSED: 'REGISTRATION_CLOSED',
  LIVE: 'LIVE',
  COMPLETED: 'COMPLETED',
  ARCHIVED: 'ARCHIVED',
} as const;
import {
  NotFoundException,
  ForbiddenException,
  ConflictException,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';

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
  console.log('STARTING BACKEND OFFICIALS INTEGRATION & AUTHORIZATION SUITE');
  console.log('================================================================\n');

  // Setup Mock Database State
  let mockDb: {
    tournaments: any[];
    users: any[];
    tournamentOfficials: any[];
    matches: any[];
    matchAssignments: any[];
  } = {
    tournaments: [],
    users: [],
    tournamentOfficials: [],
    matches: [],
    matchAssignments: [],
  };

  function resetMockDb() {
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

    const officialUser1: any = {
      id: 'user-off-1',
      firebaseUid: 'fb-off-1',
      bcid: 'BC-OFF1',
      username: 'ref_elena',
      email: 'elena@referee.org',
      passwordHash: 'hash',
      isEmailVerified: true,
      displayName: 'Elena Rostova',
      photoUrl: 'https://cdn.example.com/elena.jpg',
      phoneNumber: null,
      role: Role.OFFICIAL,
      status: 'ACTIVE' as any,
      createdAt: new Date(),
      updatedAt: new Date(),
      lastLoginAt: new Date(),
      officialProfile: {
        id: 'prof-off-1',
        userId: 'user-off-1',
        certification: 'International',
        experience: '5 years Tier-1 events',
        bio: 'Senior Head Referee',
        verified: true,
      },
    };

    const officialUser2: any = {
      id: 'user-off-2',
      firebaseUid: 'fb-off-2',
      bcid: 'BC-OFF2',
      username: 'ref_taro',
      email: 'taro@referee.org',
      passwordHash: 'hash',
      isEmailVerified: true,
      displayName: 'Taro Tanaka',
      photoUrl: null,
      phoneNumber: null,
      role: Role.OFFICIAL,
      status: 'ACTIVE' as any,
      createdAt: new Date(),
      updatedAt: new Date(),
      lastLoginAt: new Date(),
      officialProfile: {
        id: 'prof-off-2',
        userId: 'user-off-2',
        certification: 'National',
        experience: '3 years esports official',
        bio: 'Regional Tournament Referee',
        verified: false,
      },
    };

    const tournamentPublic: any = {
      id: 'tourney-pub-100',
      organizerProfileId: 'org-prof-1',
      organizerProfile: { id: 'org-prof-1', userId: 'user-org-1' },
      name: 'Spring Open Championship 2026',
      slug: 'spring-open-2026',
      gameTitle: 'Valorant',
      visibility: TournamentVisibility.PUBLIC,
      status: TournamentStatus.LIVE,
    };

    const tournamentPrivate: any = {
      id: 'tourney-priv-200',
      organizerProfileId: 'org-prof-1',
      organizerProfile: { id: 'org-prof-1', userId: 'user-org-1' },
      name: 'Private Invitational 2026',
      slug: 'private-invitational-2026',
      gameTitle: 'Counter-Strike 2',
      visibility: TournamentVisibility.PRIVATE,
      status: TournamentStatus.LIVE,
    };

    const match1: any = {
      id: 'match-uuid-1',
      round: 1,
      matchNumber: 1,
      status: MatchStatus.SCHEDULED,
      bracket: {
        id: 'bracket-1',
        tournament: tournamentPublic,
      },
      officialAssignments: [],
    };

    const matchLive: any = {
      id: 'match-uuid-live',
      round: 2,
      matchNumber: 1,
      status: MatchStatus.LIVE,
      bracket: {
        id: 'bracket-1',
        tournament: tournamentPublic,
      },
      officialAssignments: [],
    };

    mockDb = {
      tournaments: [tournamentPublic, tournamentPrivate],
      users: [organizerUser, imposterUser, officialUser1, officialUser2],
      tournamentOfficials: [],
      matches: [match1, matchLive],
      matchAssignments: [],
    };
  }

  // Build Mock Prisma
  const mockPrisma: any = {
    tournament: {
      findUnique: async ({ where }: any) => {
        return mockDb.tournaments.find(t => t.id === where.id) || null;
      },
    },
    user: {
      findUnique: async ({ where }: any) => {
        return mockDb.users.find(u => u.id === where.id) || null;
      },
      findFirst: async ({ where }: any) => {
        if (where.OR) {
          for (const cond of where.OR) {
            const found = mockDb.users.find(u =>
              (cond.id && u.id === cond.id) ||
              (cond.username && u.username === cond.username) ||
              (cond.displayName && u.displayName === cond.displayName)
            );
            if (found) return found;
          }
        }
        return null;
      },
      findMany: async ({ where }: any) => {
        return mockDb.users.filter(u => u.role === Role.OFFICIAL || u.officialProfile);
      },
    },
    tournamentOfficial: {
      findMany: async ({ where }: any) => {
        return mockDb.tournamentOfficials
          .filter(to => to.tournamentId === where.tournamentId)
          .map(to => {
            const user = mockDb.users.find(u => u.id === to.userId);
            const assignments = mockDb.matchAssignments
              .filter(ma => ma.tournamentOfficialId === to.id)
              .map(ma => ({
                ...ma,
                match: mockDb.matches.find(m => m.id === ma.matchId),
              }));
            return {
              ...to,
              user,
              matchAssignments: assignments,
            };
          });
      },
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
        const found = mockDb.tournamentOfficials.find(to => {
          if (to.tournamentId !== where.tournamentId) return false;
          if (where.OR) {
            return where.OR.some((cond: any) =>
              (cond.id && to.id === cond.id) || (cond.userId && to.userId === cond.userId)
            );
          }
          return true;
        });
        if (!found) return null;
        const user = mockDb.users.find(u => u.id === found.userId);
        return { ...found, user };
      },
      create: async ({ data }: any) => {
        const id = `to-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
        const record = {
          id,
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        mockDb.tournamentOfficials.push(record);
        const user = mockDb.users.find(u => u.id === record.userId);
        return {
          ...record,
          user,
          matchAssignments: [],
        };
      },
      update: async ({ where, data }: any) => {
        const idx = mockDb.tournamentOfficials.findIndex(to => to.id === where.id);
        if (idx !== -1) {
          mockDb.tournamentOfficials[idx] = { ...mockDb.tournamentOfficials[idx], ...data, updatedAt: new Date() };
          return mockDb.tournamentOfficials[idx];
        }
        return null;
      },
      delete: async ({ where }: any) => {
        const idx = mockDb.tournamentOfficials.findIndex(to => to.id === where.id);
        if (idx !== -1) {
          const deleted = mockDb.tournamentOfficials.splice(idx, 1)[0];
          mockDb.matchAssignments = mockDb.matchAssignments.filter(ma => ma.tournamentOfficialId !== deleted.id);
          return deleted;
        }
        return null;
      },
    },
    bracketMatch: {
      findUnique: async ({ where }: any) => {
        return mockDb.matches.find(m => m.id === where.id) || null;
      },
    },
    matchOfficialAssignment: {
      findFirst: async ({ where }: any) => {
        return mockDb.matchAssignments.find(ma => {
          if (ma.matchId !== where.matchId) return false;
          if (where.OR) {
            return where.OR.some((cond: any) =>
              cond.tournamentOfficialId && ma.tournamentOfficialId === cond.tournamentOfficialId
            );
          }
          return true;
        }) || null;
      },
      upsert: async ({ where, create, update }: any) => {
        const matchId = where.matchId_tournamentOfficialId.matchId;
        const tournamentOfficialId = where.matchId_tournamentOfficialId.tournamentOfficialId;
        const idx = mockDb.matchAssignments.findIndex(
          ma => ma.matchId === matchId && ma.tournamentOfficialId === tournamentOfficialId
        );
        if (idx !== -1) {
          mockDb.matchAssignments[idx] = { ...mockDb.matchAssignments[idx], ...update };
          return mockDb.matchAssignments[idx];
        }
        const newAssignment = {
          id: `asgn-${Date.now()}`,
          matchId,
          tournamentOfficialId,
          ...create,
          assignedAt: new Date(),
        };
        mockDb.matchAssignments.push(newAssignment);
        return newAssignment;
      },
      delete: async ({ where }: any) => {
        const idx = mockDb.matchAssignments.findIndex(ma => ma.id === where.id);
        if (idx !== -1) {
          return mockDb.matchAssignments.splice(idx, 1)[0];
        }
        return null;
      },
      deleteMany: async ({ where }: any) => {
        const initialCount = mockDb.matchAssignments.length;
        mockDb.matchAssignments = mockDb.matchAssignments.filter(ma => ma.matchId !== where.matchId);
        return { count: initialCount - mockDb.matchAssignments.length };
      },
    },
  };

  const service = new OfficialsService(mockPrisma as any);

  // --- TEST 1: EMPTY STATE & RETRIEVAL (GET /tournaments/:id/officials) ---
  console.log('[1] Testing Empty State & Retrieval Contract:');
  {
    resetMockDb();

    // Query empty tournament
    const emptyResult = await service.getTournamentOfficials('tourney-pub-100');
    assert(Array.isArray(emptyResult), 'getTournamentOfficials returns an array');
    assertEquals(emptyResult.length, 0, 'Initial tournament officials list is strictly empty [] (200 OK)');

    // Tournament not found throws NotFoundException
    let notFoundCaught = false;
    try {
      await service.getTournamentOfficials('non-existent-tourney');
    } catch (err: any) {
      notFoundCaught = err instanceof NotFoundException;
    }
    assert(notFoundCaught, 'Non-existent tournament throws NotFoundException (404)');

    // Empty string tournament ID throws BadRequestException
    let badReqCaught = false;
    try {
      await service.getTournamentOfficials('');
    } catch (err: any) {
      badReqCaught = err instanceof BadRequestException;
    }
    assert(badReqCaught, 'Empty tournamentId parameter throws BadRequestException (400)');
  }

  // --- TEST 2: AUTHORIZATION & PRIVATE TOURNAMENT ISOLATION ---
  console.log('\n[2] Testing Authorization & Private Tournament Protection:');
  {
    resetMockDb();
    const organizer = mockDb.users[0];
    const imposter = mockDb.users[1];

    // Anonymous request to private tournament -> UnauthorizedException
    let unauthCaught = false;
    try {
      await service.getTournamentOfficials('tourney-priv-200');
    } catch (err: any) {
      unauthCaught = err instanceof UnauthorizedException;
    }
    assert(unauthCaught, 'Anonymous access to private tournament officials throws UnauthorizedException (401)');

    // Unauthorized user access to private tournament -> ForbiddenException
    let forbiddenCaught = false;
    try {
      await service.getTournamentOfficials('tourney-priv-200', imposter);
    } catch (err: any) {
      forbiddenCaught = err instanceof ForbiddenException;
    }
    assert(forbiddenCaught, 'Unauthorized user access to private tournament officials throws ForbiddenException (403)');

    // Legitimate organizer access to private tournament -> Success
    const privResult = await service.getTournamentOfficials('tourney-priv-200', organizer);
    assert(Array.isArray(privResult), 'Legitimate organizer can view private tournament officials');
    assertEquals(privResult.length, 0, 'Private tournament returns legitimate empty array [] for organizer');
  }

  // --- TEST 3: ADDING TOURNAMENT OFFICIAL (POST /tournaments/:id/officials) ---
  console.log('\n[3] Testing Adding Officials to Tournament Roster:');
  {
    resetMockDb();
    const organizer = mockDb.users[0];
    const imposter = mockDb.users[1];

    // Imposter cannot add official to organizer tournament
    let imposterForbidden = false;
    try {
      await service.addTournamentOfficial('tourney-pub-100', imposter, {
        userId: 'user-off-1',
        role: 'REFEREE',
      });
    } catch (err: any) {
      imposterForbidden = err instanceof ForbiddenException;
    }
    assert(imposterForbidden, 'Imposter adding official to tournament throws ForbiddenException (403)');

    // Organizer adds real official Elena Rostova
    const added = await service.addTournamentOfficial('tourney-pub-100', organizer, {
      userId: 'user-off-1',
      role: 'REFEREE',
    });

    assertEquals(added.name, 'Elena Rostova', 'Added official preserves real user name');
    assertEquals(added.userId, 'user-off-1', 'Added official preserves real user UUID');
    assertEquals(added.certificationLevel, 'International', 'Maps official certification level from OfficialProfile');
    assertEquals(added.status, 'Available', 'Initial official status is Available');
    assertEquals(added.performanceRating, 0, 'Performance rating is 0 (unrated, never fabricated)');

    // ConflictException on duplicate assignment
    let conflictCaught = false;
    try {
      await service.addTournamentOfficial('tourney-pub-100', organizer, {
        userId: 'user-off-1',
      });
    } catch (err: any) {
      conflictCaught = err instanceof ConflictException;
    }
    assert(conflictCaught, 'Adding the same official again throws ConflictException (409)');

    // Query tournament officials again: exactly 1 official present
    const officialsList = await service.getTournamentOfficials('tourney-pub-100');
    assertEquals(officialsList.length, 1, 'Tournament now has exactly 1 official in workforce hub');
    assertEquals(officialsList[0].name, 'Elena Rostova', 'Retrieved official matches added record');
  }

  // --- TEST 4: PERSISTING MATCH OFFICIAL ASSIGNMENTS (POST /matches/:id/officials) ---
  console.log('\n[4] Testing Match Official Assignment Persistence:');
  {
    const organizer = mockDb.users[0];
    const imposter = mockDb.users[1];

    // Imposter cannot assign official to match
    let imposterForbidden = false;
    try {
      await service.assignMatchOfficial('match-uuid-1', imposter, {
        officialId: 'user-off-1',
        role: 'MAIN_REFEREE',
      });
    } catch (err: any) {
      imposterForbidden = err instanceof ForbiddenException;
    }
    assert(imposterForbidden, 'Imposter assigning match official throws ForbiddenException (403)');

    // Organizer assigns Elena to match-uuid-1
    const assignResult = await service.assignMatchOfficial('match-uuid-1', organizer, {
      officialId: 'user-off-1',
      role: 'MAIN_REFEREE',
    });

    assert(assignResult.success, 'Match assignment succeeds');
    assertEquals(assignResult.officialName, 'Elena Rostova', 'Assignment references Elena Rostova');
    assertEquals(assignResult.matchId, 'match-uuid-1', 'Assignment links to target match ID');

    // Assigning to a LIVE match escalates official status to Busy
    const liveAssignResult = await service.assignMatchOfficial('match-uuid-live', organizer, {
      officialId: 'user-off-1',
      role: 'MAIN_REFEREE',
    });
    assert(liveAssignResult.success, 'Assigned to live match');

    // Retrieve tournament officials: status is now Busy and matchesToday is 2
    const officials = await service.getTournamentOfficials('tourney-pub-100');
    assertEquals(officials[0].status, 'Busy', 'Official status escalated to Busy while assigned to live match');
    assertEquals(officials[0].matchesToday, 2, 'matchesToday reflects the 2 assigned matches');
  }

  // --- TEST 5: UNASSIGNING & REMOVING OFFICIALS ---
  console.log('\n[5] Testing Match Unassignment & Roster Removal:');
  {
    const organizer = mockDb.users[0];
    const imposter = mockDb.users[1];

    // Imposter cannot unassign official from match
    let imposterForbidden = false;
    try {
      await service.unassignMatchOfficial('match-uuid-1', imposter, 'user-off-1');
    } catch (err: any) {
      imposterForbidden = err instanceof ForbiddenException;
    }
    assert(imposterForbidden, 'Imposter unassigning match throws ForbiddenException (403)');

    // Organizer unassigns from match-uuid-1
    const unassignResult = await service.unassignMatchOfficial('match-uuid-1', organizer);
    assert(unassignResult.success, 'Match unassignment succeeded');

    // Organizer removes Elena from tournament workforce
    const removeResult = await service.removeTournamentOfficial('tourney-pub-100', 'user-off-1', organizer);
    assert(removeResult.success, 'Official removed from tournament roster');

    // Verify tournament officials list is back to empty
    const remaining = await service.getTournamentOfficials('tourney-pub-100');
    assertEquals(remaining.length, 0, 'Tournament workforce list is empty after removal');
  }

  console.log('\n==================================================');
  console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('==================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
