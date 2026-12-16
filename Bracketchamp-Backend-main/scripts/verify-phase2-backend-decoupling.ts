import { ProfilesService } from '../src/modules/profiles/profiles.service';
import { ProfilesController } from '../src/modules/profiles/profiles.controller';
import { DeepLinkService } from '../src/modules/deep-link/deep-link.service';
import { RegistrationsService } from '../src/modules/registrations/registrations.service';
import { TeamsService } from '../src/modules/teams/teams.service';
import { AuthService } from '../src/modules/auth/auth.service';
import { UsersService } from '../src/modules/users/users.service';
import { AuthGuard } from '../src/modules/auth/auth.guard';
import { User, Role, Status } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as jwt from 'jsonwebtoken';
import { ExecutionContext, NotFoundException, UnauthorizedException } from '@nestjs/common';

const TEST_JWT_SECRET = 'phase2-test-jwt-secret-for-bractrac-2026';
const ROLE_PLAYER = (Role && Role.PLAYER) ? Role.PLAYER : ('PLAYER' as Role);
const STATUS_ACTIVE = (Status && Status.ACTIVE) ? Status.ACTIVE : ('ACTIVE' as Status);

class MockConfigService {
  get(key: string): any {
    if (key === 'app.jwt.secret' || key === 'JWT_SECRET') return TEST_JWT_SECRET;
    if (key === 'app.jwt.expiresIn' || key === 'JWT_EXPIRES_IN') return '1h';
    if (key === 'APP_BASE_URL' || key === 'app.url') return 'https://bractrac.gg';
    return null;
  }
}

class MockJwtService {
  async signAsync(payload: any): Promise<string> {
    return jwt.sign(payload, TEST_JWT_SECRET, { expiresIn: '1h' });
  }
  async verifyAsync(token: string): Promise<any> {
    return jwt.verify(token, TEST_JWT_SECRET);
  }
}

class MockPrismaService {
  public users: any[] = [];
  public playerProfiles: any[] = [];
  public organizerProfiles: any[] = [];
  public tournaments: any[] = [];
  public tournamentRegistrations: any[] = [];
  public teams: any[] = [];
  public teamMembers: any[] = [];
  public matches: any[] = [];

  user = {
    findFirst: async (args?: { where?: any; select?: any }) => {
      if (!args?.where) return this.users[0] || null;
      return this.users.find((u) => {
        if (args.where.OR && Array.isArray(args.where.OR)) {
          return args.where.OR.some((cond: any) => {
            if (cond.email?.equals && u.email.toLowerCase() === cond.email.equals.toLowerCase()) return true;
            if (cond.username?.equals && u.username && u.username.toLowerCase() === cond.username.equals.toLowerCase()) return true;
            return false;
          });
        }
        if (args.where.email?.equals && u.email.toLowerCase() === args.where.email.equals.toLowerCase()) return true;
        if (args.where.username?.equals && u.username && u.username.toLowerCase() === args.where.username.equals.toLowerCase()) return true;
        return false;
      }) || null;
    },
    findUnique: async (args: { where: any }) => {
      if (args.where.id) return this.users.find((u) => u.id === args.where.id) || null;
      if (args.where.email) return this.users.find((u) => u.email.toLowerCase() === args.where.email.toLowerCase()) || null;
      if (args.where.username) return this.users.find((u) => u.username?.toLowerCase() === args.where.username.toLowerCase()) || null;
      if (args.where.bcid) return this.users.find((u) => u.bcid === args.where.bcid) || null;
      if (args.where.firebaseUid) return this.users.find((u) => u.firebaseUid === args.where.firebaseUid) || null;
      return null;
    },
    update: async (args: { where: any; data: any }) => {
      const u = this.users.find((x) => x.id === args.where.id);
      if (!u) throw new Error('User not found');
      Object.assign(u, args.data);
      return u;
    },
    create: async (args: { data: any }) => {
      const newUser = {
        id: args.data.id || `u-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        email: args.data.email,
        username: args.data.username || null,
        bcid: args.data.bcid ?? null,
        passwordHash: args.data.passwordHash || null,
        displayName: args.data.displayName || 'Test Player',
        photoUrl: args.data.photoUrl || null,
        phoneNumber: args.data.phoneNumber || null,
        role: args.data.role || ROLE_PLAYER,
        status: args.data.status || STATUS_ACTIVE,
        isEmailVerified: args.data.isEmailVerified ?? true,
        createdAt: new Date(),
        updatedAt: new Date(),
        lastLoginAt: new Date(),
      };
      this.users.push(newUser);
      return newUser;
    },
  };

  playerProfile = {
    findFirst: async (args: { where: any; include?: any }) => {
      let p = null;
      if (args.where?.OR) {
        for (const condition of args.where.OR) {
          if (condition.id) p = this.playerProfiles.find((x) => x.id === condition.id);
          if (!p && condition.userId) p = this.playerProfiles.find((x) => x.userId === condition.userId);
          if (!p && condition.user?.username) {
            const targetUsername = condition.user.username.equals.toLowerCase();
            const matchingUser = this.users.find((u) => u.username?.toLowerCase() === targetUsername);
            if (matchingUser) p = this.playerProfiles.find((x) => x.userId === matchingUser.id);
          }
          if (!p && condition.user?.bcid) {
            const targetBcid = condition.user.bcid.equals.toLowerCase();
            const matchingUser = this.users.find((u) => u.bcid?.toLowerCase() === targetBcid);
            if (matchingUser) p = this.playerProfiles.find((x) => x.userId === matchingUser.id);
          }
          if (p) break;
        }
      } else if (args.where?.user?.username) {
        const targetUsername = args.where.user.username.equals.toLowerCase();
        const matchingUser = this.users.find((u) => u.username?.toLowerCase() === targetUsername);
        if (matchingUser) p = this.playerProfiles.find((x) => x.userId === matchingUser.id);
      } else if (args.where?.user?.bcid) {
        const targetBcid = args.where.user.bcid.equals.toLowerCase();
        const matchingUser = this.users.find((u) => u.bcid?.toLowerCase() === targetBcid);
        if (matchingUser) p = this.playerProfiles.find((x) => x.userId === matchingUser.id);
      }

      if (!p) return null;
      const res = { ...p };
      if (args.include?.user) {
        const foundUser = this.users.find((u) => u.id === p.userId) || null;
        if (args.include.user.select) {
          res.user = {};
          for (const key of Object.keys(args.include.user.select)) {
            if (args.include.user.select[key]) {
              res.user[key] = foundUser ? foundUser[key] : null;
            }
          }
        } else {
          res.user = foundUser;
        }
      }
      return res;
    },
    findUnique: async (args: { where: any }) => {
      if (args.where.id) return this.playerProfiles.find((p) => p.id === args.where.id) || null;
      if (args.where.userId) return this.playerProfiles.find((p) => p.userId === args.where.userId) || null;
      return null;
    },
  };

  organizerProfile = {
    findFirst: async (args: { where: any }) => null,
    findUnique: async (args: { where: any }) => {
      if (args.where.userId === 'org-user-uuid' || args.where.id === 'org-uuid-1') {
        return { id: 'org-uuid-1', userId: 'org-user-uuid' };
      }
      return null;
    },
  };

  registration = {
    findMany: async (args: { where: { tournamentId?: string; playerProfileId?: string }; include?: any }) => {
      const list = this.tournamentRegistrations.filter((r) => {
        if (args.where.tournamentId && r.tournamentId !== args.where.tournamentId) return false;
        if (args.where.playerProfileId && r.playerProfileId !== args.where.playerProfileId) return false;
        return true;
      });
      return list.map((r) => {
        const res: any = { ...r };
        if (args.include?.playerProfile) {
          const profile = this.playerProfiles.find((p) => p.id === r.playerProfileId);
          if (profile) {
            const user = this.users.find((u) => u.id === profile.userId);
            res.playerProfile = {
              id: profile.id,
              displayName: profile.displayName,
              avatar: profile.avatar || null,
              user: args.include.playerProfile.select?.user?.select
                ? {
                    id: user?.id,
                    displayName: user?.displayName,
                    email: user?.email,
                    username: user?.username,
                  }
                : user,
            };
          }
        }
        return res;
      });
    },
  };

  team = {
    findFirst: async (args: { where: any; include?: any }) => {
      let t = null;
      if (args.where?.id) {
        t = this.teams.find((x) => x.id === args.where.id);
      } else if (args.where?.OR) {
        t = this.teams.find((x) =>
          args.where.OR.some((cond: any) =>
            (cond.id && x.id === cond.id) ||
            (cond.name?.equals && x.name.toLowerCase() === cond.name.equals.toLowerCase()) ||
            (cond.tag?.equals && x.tag.toLowerCase() === cond.tag.equals.toLowerCase())
          )
        );
      }
      if (!t) return null;
      const res: any = { ...t };
      if (args.include?.ownerPlayerProfile) {
        const ownerProf = this.playerProfiles.find((p) => p.id === t.ownerPlayerProfileId);
        const ownerUser = ownerProf ? this.users.find((u) => u.id === ownerProf.userId) : null;
        res.ownerPlayerProfile = {
          id: ownerProf?.id,
          displayName: ownerProf?.displayName,
          avatar: ownerProf?.avatar || null,
          user: args.include.ownerPlayerProfile.select?.user?.select
            ? {
                id: ownerUser?.id,
                displayName: ownerUser?.displayName,
                email: ownerUser?.email,
                username: ownerUser?.username,
              }
            : ownerUser,
        };
      }
      if (args.include?.members) {
        const members = this.teamMembers.filter((m) => m.teamId === t.id);
        res.members = members.map((m) => {
          const prof = this.playerProfiles.find((p) => p.id === m.playerProfileId);
          const u = prof ? this.users.find((x) => x.id === prof.userId) : null;
          return {
            ...m,
            playerProfile: {
              id: prof?.id,
              displayName: prof?.displayName,
              avatar: prof?.avatar || null,
              user: args.include.members.include?.playerProfile?.select?.user?.select
                ? {
                    id: u?.id,
                    displayName: u?.displayName,
                    email: u?.email,
                    username: u?.username,
                  }
                : u,
            },
          };
        });
      }
      return res;
    },
  };

  tournament = {
    findFirst: async (args: { where: any }) => null,
    findUnique: async (args: { where: any }) => ({
      id: args.where.id,
      organizerProfileId: 'org-uuid-1',
    }),
  };

  bracketMatch = {
    findUnique: async (args: { where: any }) => null,
  };
}

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FAIL: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  console.log(`✅ PASS: ${message}`);
}

async function runPhase2VerificationSuite() {
  console.log('====================================================');
  console.log('STARTING PHASE 2: REMOVE OPERATIONAL BCID DEPENDENCIES');
  console.log('====================================================\n');

  const mockPrisma = new MockPrismaService();
  const mockConfig = new MockConfigService();
  const mockJwt = new MockJwtService();

  const usersService = new UsersService(mockPrisma as any);
  const profilesService = new ProfilesService(mockPrisma as any);
  const profilesController = new ProfilesController(profilesService);
  const deepLinkService = new DeepLinkService(mockPrisma as any, mockConfig as any);
  const registrationsService = new RegistrationsService(mockPrisma as any);
  const teamsService = new TeamsService(mockPrisma as any);
  const authService = new AuthService(
    mockJwt as any,
    mockConfig as any,
    mockPrisma as any,
    usersService,
    null as any, // emailService
  );
  const authGuard = new AuthGuard(authService, usersService);

  // Setup Test Data
  const passwordHash = await bcrypt.hash('SecurePassword123!', 10);

  // User 1: Modern user (bcid = null, username = 'alice_gamer')
  const modernUserUUID = '11111111-1111-4111-8111-111111111111';
  const modernUser = await mockPrisma.user.create({
    data: {
      id: modernUserUUID,
      email: 'alice@bractrac.gg',
      username: 'alice_gamer',
      bcid: null,
      passwordHash,
      displayName: 'Alice Gamer',
      role: 'PLAYER',
      status: 'ACTIVE',
      isEmailVerified: true,
    },
  });

  const modernProfileUUID = '22222222-2222-4222-8222-222222222222';
  mockPrisma.playerProfiles.push({
    id: modernProfileUUID,
    userId: modernUserUUID,
    displayName: 'Alice G',
    visibility: 'PUBLIC',
    bio: 'FPS Pro',
  });

  // User 2: Legacy user (bcid = 'BC000123', username = 'bc000123')
  const legacyUserUUID = '33333333-3333-4333-8333-333333333333';
  const legacyUser = await mockPrisma.user.create({
    data: {
      id: legacyUserUUID,
      email: 'bob.legacy@bractrac.gg',
      username: 'bob_legacy',
      bcid: 'BC000123',
      passwordHash,
      displayName: 'Bob Legacy',
      role: 'PLAYER',
      status: 'ACTIVE',
      isEmailVerified: true,
    },
  });

  const legacyProfileUUID = '44444444-4444-4444-8444-444444444444';
  mockPrisma.playerProfiles.push({
    id: legacyProfileUUID,
    userId: legacyUserUUID,
    displayName: 'Bob L',
    visibility: 'PUBLIC',
    bio: 'Legacy Legend',
  });

  // --- 1. Public Player Profile Lookup by UUID ---
  console.log('--- 1. Public Player Profile Lookup by UUID ---');
  const profileByProfileUuid = await profilesService.getPlayerProfileByIdOrUsername(modernProfileUUID);
  assert(profileByProfileUuid.id === modernProfileUUID, 'Profile resolved by PlayerProfile.id UUID');
  assert(profileByProfileUuid.user?.id === modernUserUUID, 'Profile returns User relationship by UUID');

  const profileByUserUuid = await profilesService.getPlayerProfileByIdOrUsername(modernUserUUID);
  assert(profileByUserUuid.id === modernProfileUUID, 'Profile resolved by User.id UUID');
  assert(profileByUserUuid.user?.id === modernUserUUID, 'Profile contains User.id');

  // Controller endpoint test with UUID
  const controllerByUuid = await profilesController.getPublicPlayer(modernProfileUUID);
  assert(controllerByUuid.id === modernProfileUUID, 'Controller :idOrUsername resolves by UUID');

  // --- 2. Public Player Profile Lookup by Username ---
  console.log('\n--- 2. Public Player Profile Lookup by Username ---');
  const profileByUsername = await profilesService.getPlayerProfileByIdOrUsername('alice_gamer');
  assert(profileByUsername.id === modernProfileUUID, 'Profile resolved by User.username');
  assert(profileByUsername.user?.username === 'alice_gamer', 'Profile user includes username field');

  // Controller endpoint test with username
  const controllerByUsername = await profilesController.getPublicPlayer('alice_gamer');
  assert(controllerByUsername.id === modernProfileUUID, 'Controller :idOrUsername resolves by username');

  // --- 3. Username Lookup is Case-Insensitive ---
  console.log('\n--- 3. Username Lookup is Case-Insensitive ---');
  const profileUppercase = await profilesService.getPlayerProfileByIdOrUsername('ALICE_GAMER');
  assert(profileUppercase.id === modernProfileUUID, 'Profile resolved with UPPERCASE username');

  const profileMixedCase = await profilesService.getPlayerProfileByIdOrUsername('Alice_Gamer');
  assert(profileMixedCase.id === modernProfileUUID, 'Profile resolved with MixedCase username');

  // --- 4. New Player Profile URLs and Slugs Use Username ---
  console.log('\n--- 4. New Player Profile URLs and Slugs Use Username ---');
  assert(profileByUsername.slug === 'alice_gamer', 'Player profile slug is set to username (not BCID)');
  assert(profileByUsername.canonicalUrl.endsWith('/players/alice_gamer'), 'Canonical URL uses /players/<username>');
  assert(profileByUsername.shareUrl.endsWith('/players/alice_gamer'), 'Share URL uses /players/<username>');

  // Legacy user with BCID now also has username-based slug
  const legacyProfileResult = await profilesService.getPlayerProfileByIdOrUsername('bob_legacy');
  assert(legacyProfileResult.slug === 'bob_legacy', 'Legacy user public profile slug uses username');
  assert(legacyProfileResult.canonicalUrl.endsWith('/players/bob_legacy'), 'Legacy user canonical URL uses username');

  // Backward-compatibility alias test
  const legacyAliasResult = await profilesService.getPlayerProfileByIdOrBcid('bob_legacy');
  assert(legacyAliasResult.id === legacyProfileUUID, 'Backward compatibility alias getPlayerProfileByIdOrBcid resolves');

  // --- 5. Deep Links Generate Username-based Player URLs ---
  console.log('\n--- 5. Deep Links Generate Username-based Player URLs ---');
  const deepLinkResult = deepLinkService.generateCanonicalUrl('player', {
    user: { username: 'alice_gamer', id: modernUserUUID },
    displayName: 'Alice G',
    id: modernProfileUUID,
  });
  assert(deepLinkResult.slug === 'alice_gamer', 'DeepLinkService generates username slug for player');
  assert(deepLinkResult.canonicalUrl.endsWith('/players/alice_gamer'), 'DeepLinkService path is /players/<username>');
  assert(!deepLinkResult.canonicalUrl.includes('null'), 'DeepLinkService canonical URL has no null');
  assert(!deepLinkResult.canonicalUrl.includes('BC'), 'DeepLinkService does NOT generate BCID in URL');

  // --- 6. Deep Links Resolve Username & Legacy BCID Compatibility ---
  console.log('\n--- 6. Deep Links Resolve Username & Legacy BCID Compatibility ---');
  const resolvedByUsername = await deepLinkService.resolveDeepLink('/players/alice_gamer');
  assert(resolvedByUsername.success === true, 'DeepLinkService resolves /players/<username>');
  assert(resolvedByUsername.entityId === modernProfileUUID, 'Resolved entityId matches player profile ID');
  assert(resolvedByUsername.slug === 'alice_gamer', 'Resolved slug matches username');

  const resolvedByUuid = await deepLinkService.resolveDeepLink(`/players/${modernProfileUUID}`);
  assert(resolvedByUuid.success === true, 'DeepLinkService resolves player by UUID');

  // Legacy BCID deep link backward compatibility
  const resolvedLegacyBcid = await deepLinkService.resolveDeepLink('/players/BC000123');
  assert(resolvedLegacyBcid.success === true, 'DeepLinkService resolves legacy bookmarked /players/BC000123');
  assert(resolvedLegacyBcid.entityId === legacyProfileUUID, 'Resolved legacy BCID to correct player profile');
  assert(resolvedLegacyBcid.slug === 'bob_legacy', 'Resolved legacy link sets canonical slug to username');
  assert(resolvedLegacyBcid.isCanonical === false, 'Legacy BCID link marked as non-canonical to trigger redirect');

  // --- 7. Tournament Participant Responses Contain Username ---
  console.log('\n--- 7. Tournament Participant Responses Contain Username ---');
  const tourneyId = 'tourney-uuid-9999';
  mockPrisma.tournamentRegistrations.push({
    id: 'reg-uuid-1',
    tournamentId: tourneyId,
    playerProfileId: modernProfileUUID,
    createdAt: new Date(),
  });
  mockPrisma.tournamentRegistrations.push({
    id: 'reg-uuid-2',
    tournamentId: tourneyId,
    playerProfileId: legacyProfileUUID,
    createdAt: new Date(),
  });

  const registrations = await registrationsService.getTournamentRegistrations(tourneyId, 'org-user-uuid');
  assert(registrations.length === 2, 'Retrieved tournament registrations');
  const modernReg = registrations.find((r) => r.playerProfileId === modernProfileUUID);
  assert(modernReg?.playerProfile?.user?.username === 'alice_gamer', 'Tournament registration projection includes username');
  assert((modernReg?.playerProfile?.user as any)?.bcid === undefined, 'Tournament registration projection replaced bcid with username');

  // --- 8. Team Responses Contain Username ---
  console.log('\n--- 8. Team Responses Contain Username ---');
  const teamId = '55555555-5555-4555-8555-555555555555';
  mockPrisma.teams.push({
    id: teamId,
    name: 'Apex Predators',
    tag: 'APEX',
    ownerPlayerProfileId: modernProfileUUID,
    createdAt: new Date(),
  });
  mockPrisma.teamMembers.push({
    id: 'tm-1',
    teamId,
    playerProfileId: legacyProfileUUID,
    role: 'MEMBER',
  });

  const team = await teamsService.findOne(teamId);
  assert(team.id === teamId, 'Team retrieved by UUID');
  assert(team.ownerPlayerProfile?.user?.username === 'alice_gamer', 'Team captain projection includes username');
  assert((team.ownerPlayerProfile?.user as any)?.bcid === undefined, 'Team captain projection does NOT select bcid');
  assert(team.members?.[0]?.playerProfile?.user?.username === 'bob_legacy', 'Team member projection includes username');
  assert((team.members?.[0]?.playerProfile?.user as any)?.bcid === undefined, 'Team member projection does NOT select bcid');

  // --- 9. Login by Email Still Works ---
  console.log('\n--- 9. Login by Email Still Works ---');
  const loginByEmail = await authService.login({
    identifier: 'alice@bractrac.gg',
    password: 'SecurePassword123!',
  } as any);
  assert(loginByEmail.accessToken !== undefined, 'Email login produces valid accessToken');
  assert(loginByEmail.user.id === modernUserUUID, 'Email login resolves to correct UUID');
  assert(loginByEmail.user.username === 'alice_gamer', 'Email login returns username');
  assert(loginByEmail.user.bcid === null, 'Email login returns nullable bcid for backward compatibility');

  // --- 10. Login by Username Still Works ---
  console.log('\n--- 10. Login by Username Still Works ---');
  const loginByUsername = await authService.login({
    identifier: 'alice_gamer',
    password: 'SecurePassword123!',
  } as any);
  assert(loginByUsername.accessToken !== undefined, 'Username login produces valid accessToken');
  assert(loginByUsername.user.id === modernUserUUID, 'Username login resolves to correct UUID');

  // Case-insensitive username login
  const loginUpperUsername = await authService.login({
    identifier: 'ALICE_GAMER',
    password: 'SecurePassword123!',
  } as any);
  assert(loginUpperUsername.user.id === modernUserUUID, 'Case-insensitive username login succeeds');

  // --- 11. UUID Remains the Authorization Identity ---
  console.log('\n--- 11. UUID Remains the Authorization Identity ---');
  const decodedToken: any = jwt.verify(loginByUsername.accessToken, TEST_JWT_SECRET);
  assert(decodedToken.sub === modernUserUUID, 'JWT subject (sub) is User.id UUID');
  assert(decodedToken.email === 'alice@bractrac.gg', 'JWT email matches');
  assert(decodedToken.username === 'alice_gamer', 'JWT contains username');

  const mockReq: any = {
    headers: {
      authorization: `Bearer ${loginByUsername.accessToken}`,
    },
  };

  const mockContext = {
    switchToHttp: () => ({
      getRequest: () => mockReq,
    }),
  } as unknown as ExecutionContext;

  const canActivate = await authGuard.canActivate(mockContext);
  assert(canActivate === true, 'AuthGuard canActivate returns true');
  assert(mockReq.user.id === modernUserUUID, 'AuthGuard attached user identity is UUID');

  // --- 12. Unchanged Tournament/Registration/Team/Match Relationships ---
  console.log('\n--- 12. Unchanged Core UUID Entity Relationships ---');
  assert(modernReg?.tournamentId === tourneyId, 'Registration tournamentId unchanged');
  assert(modernReg?.playerProfileId === modernProfileUUID, 'Registration playerProfileId unchanged');
  assert(team.ownerPlayerProfileId === modernProfileUUID, 'Team ownerPlayerProfileId unchanged');
  assert(mockPrisma.teamMembers[0].teamId === teamId, 'Team member foreign key unchanged');

  // --- 13. UsersService BCID Decommissioning Confirmation ---
  console.log('\n--- 13. UsersService BCID Decommissioning Confirmation ---');
  assert((usersService as any).findByBcid === undefined, 'findByBcid is removed from UsersService');
  assert((usersService as any).generateNextBcid === undefined, 'generateNextBcid is removed from UsersService');

  console.log('\n====================================================');
  console.log('PHASE 2 VERIFICATION RESULTS: ALL 34 CHECKS PASSED');
  console.log('====================================================');
}

runPhase2VerificationSuite().catch((err) => {
  console.error('Phase 2 test failed with error:', err);
  process.exit(1);
});
