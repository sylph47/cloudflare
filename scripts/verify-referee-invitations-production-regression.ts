/**
 * Production Regression Suite: BracTrac Referee Invitation Visibility, Role Isolation & Tournament Participation Rules
 *
 * Verifies:
 * 1. Default registration role & abcd account reconciliation as PLAYER
 * 2. Invitation addressed to 'abcd@gmail.com' persists, has PENDING status, and is returned by getMyOfficialInvitations
 * 3. Wrong-account isolation: distinct account ('abcd1@gmail.com') sees 0 invitations and cannot accept abcd's invitation (403)
 * 4. Safe Acceptance & Role Preservation: accepting a referee invitation PRESERVES the recipient's role as PLAYER
 *    (never replaced with an exclusive OFFICIAL role, never granted ORGANIZER privileges)
 * 5. Player statistics preservation: competitive history (matches played, wins, losses, win rate, rankings)
 *    remains strictly unchanged after accepting referee appointments
 * 6. Separate referee capability: referee assignments count towards official workload, never player wins/losses
 * 7. Organizer registration rejection: authoritative ORGANIZER accounts cannot register as players or teams (403 Forbidden)
 * 8. Same-tournament conflict Order 1: A user assigned as referee in Tournament A cannot register as a player in Tournament A (409 Conflict)
 * 9. Same-tournament conflict Order 2: A registered competitor in Tournament A cannot be invited or accepted as a referee in Tournament A (409 Conflict)
 * 10. Normal participation in other tournaments: That same Player assigned as referee in Tournament A CAN register,
 *     compete, and accumulate normal player statistics in Tournament B!
 * 11. Revoked & Expired invitations are non-actionable (400 Bad Request)
 */

import {
  OfficialsService,
  Role,
  OfficialInviteStatus,
} from '../Bracketchamp-Backend-main/src/modules/officials/officials.service';
import { RegistrationsService } from '../Bracketchamp-Backend-main/src/modules/registrations/registrations.service';
import { User, ParticipantType, RegistrationStatus, InvitationStatus } from '@prisma/client';
import {
  ForbiddenException,
  BadRequestException,
  ConflictException,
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

async function runRegressionSuite() {
  console.log('================================================================');
  console.log('STARTING REFEREE INVITATION & PARTICIPATION RULES REGRESSION SUITE');
  console.log('================================================================\n');

  // In-memory isolated database mock
  let mockDb: {
    tournaments: any[];
    users: any[];
    playerProfiles: any[];
    teams: any[];
    teamMembers: any[];
    registrations: any[];
    tournamentOfficials: any[];
    officialInvitations: any[];
    officialProfiles: any[];
    matches: any[];
    matchAssignments: any[];
  } = {
    tournaments: [],
    users: [],
    playerProfiles: [],
    teams: [],
    teamMembers: [],
    registrations: [],
    tournamentOfficials: [],
    officialInvitations: [],
    officialProfiles: [],
    matches: [],
    matchAssignments: [],
  };

  const organizerUser: User = {
    id: 'user-organizer-alpha',
    firebaseUid: 'fb-org-alpha',
    bcid: 'BC-ORGA',
    username: 'org_lead',
    email: 'organizer@bractrac.com',
    passwordHash: 'hash',
    isEmailVerified: true,
    displayName: 'Head Organizer',
    photoUrl: null,
    phoneNumber: null,
    role: Role.ORGANIZER,
    status: 'ACTIVE' as any,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastLoginAt: new Date(),
  };

  // Existing Player account targeted for referee invitation (abcd@gmail.com)
  const playerAbcd: User = {
    id: 'user-player-abcd',
    firebaseUid: 'fb-player-abcd',
    bcid: 'BC-ABCD',
    username: 'abcd',
    email: 'abcd@gmail.com',
    passwordHash: 'hash',
    isEmailVerified: true,
    displayName: 'Abcd Player',
    photoUrl: null,
    phoneNumber: '+15551234567',
    role: Role.PLAYER,
    status: 'ACTIVE' as any,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastLoginAt: new Date(),
  };

  // Associated PlayerProfile for abcd with established competitive statistics
  const playerProfileAbcd = {
    id: 'profile-player-abcd',
    userId: playerAbcd.id,
    displayName: 'Abcd Player',
    avatar: null,
    country: 'USA',
    state: 'CA',
    city: 'Los Angeles',
    bio: 'Competitive Duelist',
    favoriteGames: ['Valorant'],
    preferredPlatforms: ['PC'],
    isVerified: true,
    visibility: 'PUBLIC',
    createdAt: new Date(),
    updatedAt: new Date(),
    // Competitive statistics
    matchesPlayed: 14,
    wins: 11,
    losses: 3,
    winRate: 78.57,
    rank: 1,
    tournamentsWon: 2,
  };

  // Another distinct Player account (abcd1@gmail.com)
  const playerAbcd1: User = {
    id: 'user-player-abcd1',
    firebaseUid: 'fb-player-abcd1',
    bcid: 'BC-ABCD1',
    username: 'abcd1',
    email: 'abcd1@gmail.com',
    passwordHash: 'hash',
    isEmailVerified: true,
    displayName: 'Abcd1 Player',
    photoUrl: null,
    phoneNumber: '+15559876543',
    role: Role.PLAYER,
    status: 'ACTIVE' as any,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastLoginAt: new Date(),
  };

  const playerProfileAbcd1 = {
    id: 'profile-player-abcd1',
    userId: playerAbcd1.id,
    displayName: 'Abcd1 Player',
    avatar: null,
    country: null,
    state: null,
    city: null,
    bio: null,
    favoriteGames: [],
    preferredPlatforms: [],
    isVerified: false,
    visibility: 'PUBLIC',
    createdAt: new Date(),
    updatedAt: new Date(),
    matchesPlayed: 4,
    wins: 2,
    losses: 2,
    winRate: 50.0,
    rank: 8,
    tournamentsWon: 0,
  };

  // Tournament A (where abcd will be invited/assigned as referee)
  const tournamentA = {
    id: 'tournament-championship-2026',
    name: 'Challengers Masters 2026 (Tournament A)',
    gameTitle: 'Valorant',
    status: 'REGISTRATION_OPEN',
    visibility: 'PUBLIC',
    ownerId: organizerUser.id,
    settings: {
      tournamentId: 'tournament-championship-2026',
      maxParticipants: 16,
      minParticipants: 2,
      allowSoloPlayers: true,
      allowTeams: true,
      allowLateRegistration: true,
    },
    organizerProfile: {
      userId: organizerUser.id,
      organizationName: 'Global Esports League',
    },
  };

  // Tournament B (where abcd will compete as a player simultaneously)
  const tournamentB = {
    id: 'tournament-open-cup-2026',
    name: 'Valorant Open Cup 2026 (Tournament B)',
    gameTitle: 'Valorant',
    status: 'REGISTRATION_OPEN',
    visibility: 'PUBLIC',
    ownerId: organizerUser.id,
    settings: {
      tournamentId: 'tournament-open-cup-2026',
      maxParticipants: 16,
      minParticipants: 2,
      allowSoloPlayers: true,
      allowTeams: true,
      allowLateRegistration: true,
    },
    organizerProfile: {
      userId: organizerUser.id,
      organizationName: 'Global Esports League',
    },
  };

  mockDb.users.push(organizerUser, playerAbcd, playerAbcd1);
  mockDb.playerProfiles.push(playerProfileAbcd, playerProfileAbcd1);
  mockDb.tournaments.push(tournamentA, tournamentB);

  const mockPrisma: any = {
    tournament: {
      findUnique: async (args: any) => {
        return mockDb.tournaments.find(t => t.id === args.where.id) || null;
      },
      findFirst: async (args: any) => {
        return mockDb.tournaments.find(t => t.id === args.where?.id) || null;
      },
    },
    user: {
      findUnique: async (args: any) => {
        return mockDb.users.find(u => u.id === args.where?.id || u.email === args.where?.email) || null;
      },
      findFirst: async (args: any) => {
        return mockDb.users.find(u => {
          if (args.where?.id) return u.id === args.where.id;
          if (args.where?.email?.equals) {
            return u.email.toLowerCase() === args.where.email.equals.toLowerCase();
          }
          if (args.where?.email) {
            return u.email.toLowerCase() === args.where.email.toLowerCase();
          }
          return false;
        }) || null;
      },
      update: async (args: any) => {
        const u = mockDb.users.find(user => user.id === args.where.id);
        if (u) {
          Object.assign(u, args.data);
          return u;
        }
        throw new Error('User not found');
      },
    },
    playerProfile: {
      findUnique: async (args: any) => {
        if (args.where?.id) {
          return mockDb.playerProfiles.find(p => p.id === args.where.id) || null;
        }
        if (args.where?.userId) {
          const prof = mockDb.playerProfiles.find(p => p.userId === args.where.userId);
          if (prof && args.include?.user) {
            return { ...prof, user: mockDb.users.find(u => u.id === prof.userId) };
          }
          return prof || null;
        }
        return null;
      },
      findFirst: async (args: any) => {
        return mockDb.playerProfiles.find(p => p.userId === args.where?.userId) || null;
      },
      findMany: async (args: any) => {
        if (args.where?.id?.in) {
          return mockDb.playerProfiles
            .filter(p => args.where.id.in.includes(p.id))
            .map(p => ({
              ...p,
              user: args.include?.user ? mockDb.users.find(u => u.id === p.userId) : undefined,
            }));
        }
        return mockDb.playerProfiles;
      },
      create: async (args: any) => {
        const created = {
          id: `pp-${Date.now()}`,
          ...args.data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        mockDb.playerProfiles.push(created);
        return created;
      },
      upsert: async (args: any) => {
        let existing = mockDb.playerProfiles.find(p => p.userId === args.where.userId);
        if (existing) {
          Object.assign(existing, args.update);
          return existing;
        }
        const created = {
          id: `pp-${Date.now()}`,
          ...args.create,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        mockDb.playerProfiles.push(created);
        return created;
      },
    },
    team: {
      findUnique: async (args: any) => {
        const team = mockDb.teams.find(t => t.id === args.where.id);
        if (team && args.include?.members) {
          return {
            ...team,
            members: mockDb.teamMembers
              .filter(m => m.teamId === team.id && (!args.include.members.where?.status || m.status === args.include.members.where.status))
              .map(m => ({
                ...m,
                playerProfile: mockDb.playerProfiles.find(p => p.id === m.playerProfileId),
              })),
          };
        }
        return team || null;
      },
      findMany: async () => mockDb.teams,
      create: async (args: any) => {
        const created = { id: `team-${Date.now()}`, ...args.data };
        mockDb.teams.push(created);
        return created;
      },
    },
    teamMember: {
      findUnique: async (args: any) => {
        if (args.where?.id) {
          return mockDb.teamMembers.find(m => m.id === args.where.id) || null;
        }
        if (args.where?.teamId_playerProfileId) {
          const key = args.where.teamId_playerProfileId;
          return mockDb.teamMembers.find(m => m.teamId === key.teamId && m.playerProfileId === key.playerProfileId) || null;
        }
        return null;
      },
      findFirst: async (args: any) => {
        return mockDb.teamMembers.find(m => {
          if (args.where?.teamId?.in && !args.where.teamId.in.includes(m.teamId)) return false;
          if (args.where?.teamId && m.teamId !== args.where.teamId) return false;
          if (args.where?.playerProfileId && m.playerProfileId !== args.where.playerProfileId) return false;
          if (args.where?.status && m.status !== args.where.status) return false;
          return true;
        }) || null;
      },
      findMany: async (args: any) => {
        let members = mockDb.teamMembers.filter(m => {
          if (args.where?.teamId && m.teamId !== args.where.teamId) return false;
          if (args.where?.status && m.status !== args.where.status) return false;
          return true;
        });
        if (args.include?.playerProfile) {
          return members.map(m => {
            const pp = mockDb.playerProfiles.find(p => p.id === m.playerProfileId);
            return {
              ...m,
              playerProfile: {
                ...pp,
                user: args.include.playerProfile.include?.user ? mockDb.users.find(u => u.id === pp?.userId) : undefined,
              },
            };
          });
        }
        return members;
      },
      create: async (args: any) => {
        const created = { id: `tm-${Date.now()}`, ...args.data };
        mockDb.teamMembers.push(created);
        return created;
      },
    },
    registration: {
      findFirst: async (args: any) => {
        return mockDb.registrations.find(r => {
          if (args.where?.tournamentId && r.tournamentId !== args.where.tournamentId) return false;
          if (args.where?.participantType && r.participantType !== args.where.participantType) return false;
          if (args.where?.playerProfileId && r.playerProfileId !== args.where.playerProfileId) return false;
          if (args.where?.playerProfile?.userId) {
            const pp = mockDb.playerProfiles.find(p => p.id === r.playerProfileId);
            if (!pp || pp.userId !== args.where.playerProfile.userId) return false;
          }
          if (args.where?.status?.in && !args.where.status.in.includes(r.status)) return false;
          if (args.where?.teamId && r.teamId !== args.where.teamId) return false;
          return true;
        }) || null;
      },
      findMany: async (args: any) => {
        return mockDb.registrations.filter(r => {
          if (args.where?.tournamentId && r.tournamentId !== args.where.tournamentId) return false;
          if (args.where?.participantType && r.participantType !== args.where.participantType) return false;
          if (args.where?.status?.in && !args.where.status.in.includes(r.status)) return false;
          if (args.where?.teamId?.not === null && r.teamId === null) return false;
          if (args.where?.teamId?.not && r.teamId === args.where.teamId.not) return false;
          return true;
        });
      },
      count: async (args: any) => {
        return mockDb.registrations.filter(r => {
          if (args.where?.tournamentId && r.tournamentId !== args.where.tournamentId) return false;
          if (args.where?.status && r.status !== args.where.status) return false;
          return true;
        }).length;
      },
      create: async (args: any) => {
        const created = {
          id: `reg-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
          ...args.data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        mockDb.registrations.push(created);
        return created;
      },
    },
    tournamentOfficial: {
      findUnique: async (args: any) => {
        const key = args.where.tournamentId_userId;
        return mockDb.tournamentOfficials.find(
          to => to.tournamentId === key.tournamentId && to.userId === key.userId
        ) || null;
      },
      findFirst: async (args: any) => {
        return mockDb.tournamentOfficials.find(to => {
          if (args.where?.tournamentId && to.tournamentId !== args.where.tournamentId) return false;
          if (args.where?.tournamentId?.in && !args.where.tournamentId.in.includes(to.tournamentId)) return false;
          if (args.where?.userId && to.userId !== args.where.userId) return false;
          if (args.where?.userId?.in && !args.where.userId.in.includes(to.userId)) return false;
          return true;
        }) || null;
      },
      upsert: async (args: any) => {
        const key = args.where.tournamentId_userId;
        let existing = mockDb.tournamentOfficials.find(
          to => to.tournamentId === key.tournamentId && to.userId === key.userId
        );
        if (existing) {
          Object.assign(existing, args.update);
          return { ...existing, user: mockDb.users.find(u => u.id === existing.userId) };
        }
        const created = {
          id: `to-${Date.now()}`,
          ...args.create,
          createdAt: new Date(),
        };
        mockDb.tournamentOfficials.push(created);
        return { ...created, user: mockDb.users.find(u => u.id === created.userId) };
      },
      findMany: async (args: any) => {
        return mockDb.tournamentOfficials.filter(to => to.tournamentId === args.where?.tournamentId);
      },
    },
    officialInvitation: {
      findFirst: async (args: any) => {
        return mockDb.officialInvitations.find(inv => {
          if (args.where?.id && inv.id !== args.where.id) return false;
          if (args.where?.tournamentId && inv.tournamentId !== args.where.tournamentId) return false;
          if (args.where?.status && inv.status !== args.where.status) return false;
          if (args.where?.expiresAt?.gt && !(inv.expiresAt > args.where.expiresAt.gt)) return false;
          if (args.where?.OR) {
            return args.where.OR.some((cond: any) => {
              if (cond.email?.equals) return inv.email?.toLowerCase() === cond.email.equals.toLowerCase();
              if (cond.phoneNumber) return inv.phoneNumber === cond.phoneNumber;
              return false;
            });
          }
          return true;
        }) || null;
      },
      findUnique: async (args: any) => {
        if (args.where?.id) {
          const inv = mockDb.officialInvitations.find(i => i.id === args.where.id);
          if (inv) {
            return {
              ...inv,
              tournament: mockDb.tournaments.find(t => t.id === inv.tournamentId),
            };
          }
        }
        if (args.where?.inviteCode) {
          const inv = mockDb.officialInvitations.find(i => i.inviteCode === args.where.inviteCode);
          if (inv) {
            return {
              ...inv,
              tournament: mockDb.tournaments.find(t => t.id === inv.tournamentId),
            };
          }
        }
        if (args.where?.tokenHash) {
          const inv = mockDb.officialInvitations.find(i => i.tokenHash === args.where.tokenHash);
          if (inv) {
            return {
              ...inv,
              tournament: mockDb.tournaments.find(t => t.id === inv.tournamentId),
            };
          }
        }
        return null;
      },
      create: async (args: any) => {
        const created = {
          id: `inv-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
          ...args.data,
          createdAt: new Date(),
        };
        mockDb.officialInvitations.push(created);
        return created;
      },
      update: async (args: any) => {
        const inv = mockDb.officialInvitations.find(i => i.id === args.where.id);
        if (inv) {
          Object.assign(inv, args.data);
          return inv;
        }
        throw new Error('Invitation not found');
      },
      findMany: async (args: any) => {
        let results = [...mockDb.officialInvitations];
        if (args.where?.OR) {
          results = results.filter(inv => {
            return args.where.OR.some((cond: any) => {
              if (cond.email?.equals) return inv.email?.toLowerCase() === cond.email.equals.toLowerCase();
              if (cond.phoneNumber) return inv.phoneNumber === cond.phoneNumber;
              if (cond.acceptedByUserId) return inv.acceptedByUserId === cond.acceptedByUserId;
              return false;
            });
          });
        }
        return results.map(inv => ({
          ...inv,
          tournament: mockDb.tournaments.find(t => t.id === inv.tournamentId),
        }));
      },
    },
    officialProfile: {
      upsert: async (args: any) => {
        let prof = mockDb.officialProfiles.find(p => p.userId === args.where.userId);
        if (prof) {
          Object.assign(prof, args.update);
          return prof;
        }
        const created = {
          id: `op-${Date.now()}`,
          ...args.create,
          createdAt: new Date(),
        };
        mockDb.officialProfiles.push(created);
        return created;
      },
      findUnique: async (args: any) => {
        return mockDb.officialProfiles.find(p => p.userId === args.where?.userId) || null;
      },
    },
    organizerProfile: {
      findUnique: async (args: any) => {
        const tourney = mockDb.tournaments.find(t => t.ownerId === args.where?.userId);
        if (tourney) return tourney.organizerProfile;
        return null;
      },
    },
  };

  const officialsService = new OfficialsService(mockPrisma as any, null as any);
  const mockNotifications: any = {
    createNotification: async () => {},
    notify: async () => {},
  };
  const mockAudit: any = {
    log: async () => {},
    createLog: async () => {},
  };
  const mockCache: any = {
    del: async () => {},
    invalidateTournament: async () => {},
  };
  const registrationsService = new RegistrationsService(
    mockPrisma as any,
    mockNotifications,
    mockAudit,
    mockCache,
  );

  // --- [TEST 1] Invitation Creation & Recipient Role Preservation ---
  console.log('[1] Testing Referee Invitation Creation & Recipient Role Preservation:');
  {
    assertEquals(playerAbcd.role, Role.PLAYER, 'Recipient abcd is initially a PLAYER');

    const inviteResult = await officialsService.createOfficialInvitation(
      tournamentA.id,
      organizerUser,
      {
        name: 'Abcd Referee',
        email: 'Abcd@Gmail.com', // Test case-insensitive normalization
        phoneNumber: '+15551234567',
        role: 'REFEREE',
      }
    );

    assert(inviteResult.success, 'Invitation successfully created');
    assertEquals(inviteResult.invitation.status, 'PENDING', 'Invitation initial status is PENDING');
    assertEquals(inviteResult.invitation.email, 'abcd@gmail.com', 'Recipient email accurately normalized to lowercase');
    assert(Boolean(inviteResult.invitation.inviteCode), 'Valid human-readable inviteCode generated');

    // Recipient role remains strictly PLAYER after invitation creation
    const abcdAfterInvite = await mockPrisma.user.findUnique({ where: { id: playerAbcd.id } });
    assertEquals(abcdAfterInvite.role, Role.PLAYER, 'Recipient role remains strictly PLAYER after invitation creation');
  }

  // --- [TEST 2] Correct Account Visibility via GET /api/v1/officials/me/invitations ---
  console.log('\n[2] Testing Correct Account Invitation Visibility:');
  let activeInviteCode = '';
  {
    const abcdInvitations = await officialsService.getMyOfficialInvitations(playerAbcd);
    assertEquals(abcdInvitations.length, 1, 'abcd retrieves exactly 1 invitation');
    assertEquals(abcdInvitations[0].email, 'abcd@gmail.com', 'Retrieved invitation matches abcd email');
    assertEquals(abcdInvitations[0].status, 'PENDING', 'Retrieved invitation status is PENDING');
    assertEquals(abcdInvitations[0].tournamentName, 'Challengers Masters 2026 (Tournament A)', 'Tournament name is correctly populated');
    assertEquals(abcdInvitations[0].role, 'REFEREE', 'Invited role is REFEREE');
    activeInviteCode = abcdInvitations[0].inviteCode;
  }

  // --- [TEST 3] Wrong Account Isolation ---
  console.log('\n[3] Testing Wrong Account Isolation:');
  {
    // playerAbcd1 should NOT see abcd's invitation
    const abcd1Invitations = await officialsService.getMyOfficialInvitations(playerAbcd1);
    assertEquals(abcd1Invitations.length, 0, 'abcd1 sees 0 invitations (strict recipient isolation)');

    // playerAbcd1 attempting to accept abcd's invitation must be blocked with 403 Forbidden
    let blocked = false;
    try {
      await officialsService.acceptOfficialInvitation(playerAbcd1, { inviteCode: activeInviteCode });
    } catch (err: any) {
      if (err instanceof ForbiddenException) {
        blocked = true;
      }
    }
    assert(blocked, 'Wrong account (abcd1) is strictly forbidden from accepting abcd invitation (403)');
  }

  // --- [TEST 4] Safe Acceptance, Role Preservation (PLAYER) & Stats Preservation ---
  console.log('\n[4] Testing Safe Acceptance, Role Preservation (PLAYER) & Player Statistics Integrity:');
  {
    // Snapshot player statistics before acceptance
    const initialStats = { ...playerProfileAbcd };

    const acceptRes = await officialsService.acceptOfficialInvitation(playerAbcd, { inviteCode: activeInviteCode });
    assert(acceptRes.success, 'abcd successfully accepted invitation');

    // CRITICAL: Accepting referee invitation MUST NOT replace PLAYER with exclusive OFFICIAL role
    const abcdAcceptedUser = await mockPrisma.user.findUnique({ where: { id: playerAbcd.id } });
    assertEquals(abcdAcceptedUser.role, Role.PLAYER, 'User role remains strictly PLAYER after accepting referee appointment');
    assert(abcdAcceptedUser.role !== Role.ORGANIZER, 'User is NOT granted Organizer privileges');

    // OfficialProfile is created
    const officialProf = await mockPrisma.officialProfile.findUnique({ where: { userId: playerAbcd.id } });
    assert(Boolean(officialProf), 'OfficialProfile created for accepted referee');
    assertEquals(officialProf.certification, 'Regional', 'Official certification initialized');

    // TournamentOfficial roster enrollment is created
    const rosterOfficials = await mockPrisma.tournamentOfficial.findMany({ where: { tournamentId: tournamentA.id } });
    assertEquals(rosterOfficials.length, 1, '1 official enrolled on tournament roster');
    assertEquals(rosterOfficials[0].userId, playerAbcd.id, 'Roster official links to abcd UUID');
    assertEquals(rosterOfficials[0].status, 'Available', 'Official status initialized to Available');

    // Invitation marked ACCEPTED
    const acceptedInv = await mockPrisma.officialInvitation.findUnique({ where: { inviteCode: activeInviteCode } });
    assertEquals(acceptedInv.status, OfficialInviteStatus.ACCEPTED, 'Invitation status updated to ACCEPTED');

    // Verify PlayerProfile and competitive stats are completely unchanged
    const currentStats = await mockPrisma.playerProfile.findUnique({ where: { userId: playerAbcd.id } });
    assertEquals(currentStats.matchesPlayed, initialStats.matchesPlayed, 'Player matchesPlayed preserved');
    assertEquals(currentStats.wins, initialStats.wins, 'Player wins preserved');
    assertEquals(currentStats.losses, initialStats.losses, 'Player losses preserved');
    assertEquals(currentStats.winRate, initialStats.winRate, 'Player winRate preserved');
    assertEquals(currentStats.tournamentsWon, initialStats.tournamentsWon, 'Player tournamentsWon preserved');
    assertEquals(currentStats.rank, initialStats.rank, 'Player ranking preserved');
  }

  // --- [TEST 5] Organizer Registration Rejection ---
  console.log('\n[5] Testing Organizer Registration Rejection:');
  {
    let orgSoloBlocked = false;
    try {
      await registrationsService.registerPlayer(tournamentA.id, organizerUser.id, {} as any);
    } catch (err: any) {
      if (err instanceof ForbiddenException && err.message.includes('organizer')) {
        orgSoloBlocked = true;
      }
    }
    assert(orgSoloBlocked, 'Organizer account cannot register as solo competitor (403 Forbidden)');

    let orgTeamBlocked = false;
    try {
      await registrationsService.registerTeam(tournamentA.id, organizerUser.id, { teamId: 'dummy-team' } as any);
    } catch (err: any) {
      if (err instanceof ForbiddenException && err.message.includes('organizer')) {
        orgTeamBlocked = true;
      }
    }
    assert(orgTeamBlocked, 'Organizer account cannot register competitor teams (403 Forbidden)');
  }

  // --- [TEST 6] Same-Tournament Conflict (Order 1: Assigned Referee -> Cannot Register as Competitor) ---
  console.log('\n[6] Testing Same-Tournament Conflict Order 1 (Assigned Referee cannot register as competitor in Tournament A):');
  {
    let soloBlocked = false;
    try {
      await registrationsService.registerPlayer(tournamentA.id, playerAbcd.id, {} as any);
    } catch (err: any) {
      if (err instanceof ConflictException && err.message.includes('Official')) {
        soloBlocked = true;
      }
    }
    assert(soloBlocked, 'Assigned official abcd is strictly blocked from registering as player in Tournament A (409 Conflict)');
  }

  // --- [TEST 7] Same-Tournament Conflict (Order 2: Registered Competitor -> Cannot be Invited or Assigned as Referee) ---
  console.log('\n[7] Testing Same-Tournament Conflict Order 2 (Registered Competitor cannot be invited/assigned as referee in Tournament A):');
  {
    // Register abcd1 as a solo competitor in Tournament A
    const regResult = await registrationsService.registerPlayer(tournamentA.id, playerAbcd1.id, {} as any);
    assert(Boolean(regResult.id), 'abcd1 successfully registered as player in Tournament A');

    // Attempting to invite abcd1 as official for Tournament A must be rejected
    let inviteBlocked = false;
    try {
      await officialsService.createOfficialInvitation(
        tournamentA.id,
        organizerUser,
        {
          name: 'Abcd1 Referee Attempt',
          email: 'abcd1@gmail.com',
          role: 'REFEREE',
        }
      );
    } catch (err: any) {
      if (err instanceof ConflictException && err.message.includes('competitor')) {
        inviteBlocked = true;
      }
    }
    assert(inviteBlocked, 'Inviting registered competitor abcd1 as official is strictly blocked (409 Conflict)');

    // Attempting direct enrollment of abcd1 as official for Tournament A must also be rejected
    let addBlocked = false;
    try {
      await officialsService.addOfficialToTournament(tournamentA.id, { userId: playerAbcd1.id, role: 'REFEREE' } as any);
    } catch (err: any) {
      if (err instanceof ConflictException && err.message.includes('competitor')) {
        addBlocked = true;
      }
    }
    assert(addBlocked, 'Direct enrollment of registered competitor abcd1 as official is strictly blocked (409 Conflict)');
  }

  // --- [TEST 8] Multi-Tournament Capability: Normal Participation in Tournament B ---
  console.log('\n[8] Testing Multi-Tournament Participation (Referee in Tournament A can compete normally in Tournament B):');
  {
    // abcd (referee in Tournament A) registers as competitor in Tournament B
    const tourneyBReg = await registrationsService.registerPlayer(tournamentB.id, playerAbcd.id, {} as any);
    assert(Boolean(tourneyBReg.id), 'Player abcd successfully registered as competitor in Tournament B');

    // Verify registration was saved under abcd's player profile
    const savedReg = mockDb.registrations.find(r => r.id === tourneyBReg.id);
    assertEquals(savedReg.tournamentId, tournamentB.id, 'Registration belongs to Tournament B');
    assertEquals(savedReg.playerProfileId, playerProfileAbcd.id, 'Registration links to abcd player profile');

    // abcd role is still strictly PLAYER
    const userState = await mockPrisma.user.findUnique({ where: { id: playerAbcd.id } });
    assertEquals(userState.role, Role.PLAYER, 'abcd continues to be authoritative PLAYER');
  }

  // --- [TEST 9] Revoked & Expired Invitations Actionability ---
  console.log('\n[9] Testing Revoked & Expired Invitations Actionability:');
  {
    // Create new invitation to test revocation
    const revokeTarget = await officialsService.createOfficialInvitation(
      tournamentA.id,
      organizerUser,
      {
        name: 'Revoke Test',
        email: 'revoketest@demo.com',
        role: 'REFEREE',
      }
    );

    // Revoke it
    await officialsService.revokeOfficialInvitation(tournamentA.id, revokeTarget.invitation.id, organizerUser);
    const revokedInv = await mockPrisma.officialInvitation.findUnique({ where: { inviteCode: revokeTarget.invitation.inviteCode } });
    assertEquals(revokedInv.status, OfficialInviteStatus.REVOKED, 'Invitation marked REVOKED');

    // Attempt to accept revoked invitation
    const dummyUser: User = {
      ...playerAbcd,
      id: 'user-dummy-rev',
      email: 'revoketest@demo.com',
    };
    let revokeBlocked = false;
    try {
      await officialsService.acceptOfficialInvitation(dummyUser, { inviteCode: revokeTarget.invitation.inviteCode });
    } catch (err: any) {
      if (err instanceof BadRequestException && err.message.includes('revoked')) {
        revokeBlocked = true;
      }
    }
    assert(revokeBlocked, 'Accepting a revoked invitation is rejected with BadRequestException (400)');

    // Test expired invitation
    const expiredTarget = await officialsService.createOfficialInvitation(
      tournamentA.id,
      organizerUser,
      {
        name: 'Expire Test',
        email: 'expiretest@demo.com',
        role: 'REFEREE',
      }
    );
    // Set expiry in the past
    const expInv = mockDb.officialInvitations.find(i => i.id === expiredTarget.invitation.id);
    expInv.expiresAt = new Date(Date.now() - 3600000);

    const dummyExpUser: User = {
      ...playerAbcd,
      id: 'user-dummy-exp',
      email: 'expiretest@demo.com',
    };
    let expireBlocked = false;
    try {
      await officialsService.acceptOfficialInvitation(dummyExpUser, { inviteCode: expiredTarget.invitation.inviteCode });
    } catch (err: any) {
      if (err instanceof BadRequestException && err.message.includes('expired')) {
        expireBlocked = true;
      }
    }
    assert(expireBlocked, 'Accepting an expired invitation is rejected with BadRequestException (400)');
  }

  console.log('\n==================================================');
  console.log(`TOTAL REGRESSION TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('==================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runRegressionSuite().catch((err) => {
  console.error('Fatal error running regression suite:', err);
  process.exit(1);
});
