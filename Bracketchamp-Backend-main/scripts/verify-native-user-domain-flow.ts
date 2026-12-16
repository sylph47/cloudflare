import { AuthService, NativeJwtPayload } from '../src/modules/auth/auth.service';
import { UsersService } from '../src/modules/users/users.service';
import { EmailService } from '../src/modules/email/email.service';
import { ProfilesService } from '../src/modules/profiles/profiles.service';
import { TournamentsService } from '../src/modules/tournaments/tournaments.service';
import { RegistrationsService } from '../src/modules/registrations/registrations.service';
import { TeamsService } from '../src/modules/teams/teams.service';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { AuthGuard } from '../src/modules/auth/auth.guard';
import { OptionalAuthGuard } from '../src/modules/auth/optional-auth.guard';
import { ExecutionContext, UnauthorizedException, BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import {
  Role,
  Status,
  OtpType,
  User,
  PlayerProfile,
  OrganizerProfile,
  TournamentFormat,
  TournamentType,
  TournamentStatus,
  RegistrationStatus,
  ParticipantType,
  TeamMemberRole,
  InvitationStatus,
  NotificationType,
  NotificationStatus,
} from '@prisma/client';
import * as jwt from 'jsonwebtoken';
import * as bcrypt from 'bcrypt';

const TEST_JWT_SECRET = 'super_secure_jwt_test_secret_key_12345';

class MockPrismaService {
  public users: any[] = [];
  public otps: any[] = [];
  public playerProfiles: any[] = [];
  public organizerProfiles: any[] = [];
  public officialProfiles: any[] = [];
  public tournaments: any[] = [];
  public tournamentSettings: any[] = [];
  public tournamentRules: any[] = [];
  public registrations: any[] = [];
  public teams: any[] = [];
  public teamMembers: any[] = [];
  public notifications: any[] = [];
  public notificationPreferences: any[] = [];
  public auditLogs: any[] = [];

  user = {
    findUnique: async (args: { where: any; include?: any }) => {
      let u = null;
      if (args.where.id) u = this.users.find((x) => x.id === args.where.id) || null;
      else if (args.where.firebaseUid) u = this.users.find((x) => x.firebaseUid === args.where.firebaseUid) || null;
      else if (args.where.bcid) u = this.users.find((x) => x.bcid === args.where.bcid) || null;
      else if (args.where.email) u = this.users.find((x) => x.email.toLowerCase() === args.where.email.toLowerCase()) || null;

      if (!u) return null;
      const res = { ...u };
      if (args.include?.playerProfile) {
        res.playerProfile = this.playerProfiles.find((p) => p.userId === u.id) || null;
      }
      if (args.include?.organizerProfile) {
        res.organizerProfile = this.organizerProfiles.find((p) => p.userId === u.id) || null;
      }
      if (args.include?.officialProfile) {
        res.officialProfile = this.officialProfiles.find((p) => p.userId === u.id) || null;
      }
      return res;
    },
    findFirst: async (args: { where: any; select?: any; orderBy?: any }) => {
      let filtered = [...this.users];
      if (args.where?.email) {
        const target = typeof args.where.email === 'string' ? args.where.email : args.where.email.equals;
        filtered = filtered.filter((u) => u.email.toLowerCase() === target.toLowerCase());
      }
      if (args.orderBy?.bcid === 'desc') {
        filtered.sort((a, b) => (b.bcid > a.bcid ? 1 : -1));
      }
      return filtered[0] || null;
    },
    create: async (args: { data: any }) => {
      const newUser: any = {
        id: args.data.id || `user-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        firebaseUid: args.data.firebaseUid ?? null,
        bcid: args.data.bcid || `BC${Math.floor(100000 + Math.random() * 900000)}`,
        email: args.data.email,
        passwordHash: args.data.passwordHash ?? null,
        isEmailVerified: args.data.isEmailVerified ?? false,
        displayName: args.data.displayName || 'Test User',
        photoUrl: args.data.photoUrl ?? null,
        phoneNumber: args.data.phoneNumber ?? null,
        role: args.data.role ?? 'PLAYER',
        status: args.data.status ?? 'ACTIVE',
        createdAt: new Date(),
        updatedAt: new Date(),
        lastLoginAt: new Date(),
      };
      this.users.push(newUser);
      return newUser;
    },
    update: async (args: { where: any; data: any }) => {
      const user = this.users.find((u) => u.id === args.where.id);
      if (!user) throw new Error('User not found');
      Object.assign(user, args.data, { updatedAt: new Date() });
      return user;
    },
  };

  otpVerification = {
    findFirst: async (args: { where: any; orderBy?: any }) => {
      let list = this.otps.filter((o) => o.email.toLowerCase() === args.where.email.toLowerCase());
      if (args.where.type) list = list.filter((o) => o.type === args.where.type);
      if (args.where.consumed !== undefined) list = list.filter((o) => o.consumed === args.where.consumed);
      if (args.where.createdAt?.gt) list = list.filter((o) => o.createdAt > args.where.createdAt.gt);
      if (args.where.expiresAt?.gt) list = list.filter((o) => o.expiresAt > args.where.expiresAt.gt);
      list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return list[0] || null;
    },
    findMany: async (args: { where: any; orderBy?: any }) => {
      let list = this.otps.filter((o) => o.email.toLowerCase() === args.where.email.toLowerCase());
      if (args.where.type) list = list.filter((o) => o.type === args.where.type);
      if (args.where.consumed !== undefined) list = list.filter((o) => o.consumed === args.where.consumed);
      if (args.where.expiresAt?.gt) list = list.filter((o) => o.expiresAt > args.where.expiresAt.gt);
      list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return list;
    },
    create: async (args: { data: any }) => {
      const record = {
        id: `otp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        email: args.data.email,
        otpHash: args.data.otpHash,
        type: args.data.type,
        expiresAt: args.data.expiresAt,
        consumed: args.data.consumed ?? false,
        createdAt: new Date(),
      };
      this.otps.push(record);
      return record;
    },
    updateMany: async (args: { where: any; data: any }) => {
      let count = 0;
      for (const otp of this.otps) {
        let match = true;
        if (args.where.id && otp.id !== args.where.id) match = false;
        if (args.where.email && otp.email.toLowerCase() !== args.where.email.toLowerCase()) match = false;
        if (args.where.type && otp.type !== args.where.type) match = false;
        if (args.where.consumed !== undefined && otp.consumed !== args.where.consumed) match = false;
        if (match) {
          Object.assign(otp, args.data);
          count++;
        }
      }
      return { count };
    },
  };

  playerProfile = {
    findUnique: async (args: { where: any }) => {
      if (args.where.userId) return this.playerProfiles.find((p) => p.userId === args.where.userId) || null;
      if (args.where.id) return this.playerProfiles.find((p) => p.id === args.where.id) || null;
      return null;
    },
    findFirst: async (args: { where: any; include?: any }) => {
      let p = null;
      if (args.where?.OR) {
        for (const condition of args.where.OR) {
          if (condition.id) p = this.playerProfiles.find((x) => x.id === condition.id);
          if (!p && condition.userId) p = this.playerProfiles.find((x) => x.userId === condition.userId);
          if (p) break;
        }
      } else if (args.where?.user?.bcid) {
        const u = this.users.find((x) => x.bcid.toLowerCase() === args.where.user.bcid.equals.toLowerCase());
        if (u) p = this.playerProfiles.find((x) => x.userId === u.id);
      }
      if (!p) return null;
      const res = { ...p };
      if (args.include?.user) {
        res.user = this.users.find((u) => u.id === p.userId) || null;
      }
      return res;
    },
    create: async (args: { data: any }) => {
      const profile = {
        id: `player-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        userId: args.data.userId,
        displayName: args.data.displayName,
        avatar: args.data.avatar ?? null,
        country: args.data.country ?? null,
        state: args.data.state ?? null,
        city: args.data.city ?? null,
        bio: args.data.bio ?? null,
        favoriteGames: args.data.favoriteGames ?? [],
        preferredPlatforms: args.data.preferredPlatforms ?? [],
        visibility: args.data.visibility ?? 'PUBLIC',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      this.playerProfiles.push(profile);
      return profile;
    },
    update: async (args: { where: any; data: any }) => {
      const p = this.playerProfiles.find((x) => x.userId === args.where.userId || x.id === args.where.id);
      if (!p) throw new Error('Player profile not found');
      Object.assign(p, args.data, { updatedAt: new Date() });
      return p;
    },
  };

  organizerProfile = {
    findUnique: async (args: { where: any }) => {
      if (args.where.userId) return this.organizerProfiles.find((p) => p.userId === args.where.userId) || null;
      if (args.where.id) return this.organizerProfiles.find((p) => p.id === args.where.id) || null;
      return null;
    },
    create: async (args: { data: any }) => {
      const profile = {
        id: `org-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        userId: args.data.userId,
        organizationName: args.data.organizationName,
        organizationLogo: args.data.organizationLogo ?? null,
        website: args.data.website ?? null,
        description: args.data.description ?? null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      this.organizerProfiles.push(profile);
      return profile;
    },
    update: async (args: { where: any; data: any }) => {
      const p = this.organizerProfiles.find((x) => x.userId === args.where.userId);
      if (!p) throw new Error('Organizer profile not found');
      Object.assign(p, args.data, { updatedAt: new Date() });
      return p;
    },
  };

  officialProfile = {
    findUnique: async (args: { where: any }) => {
      if (args.where.userId) return this.officialProfiles.find((p) => p.userId === args.where.userId) || null;
      return null;
    },
    create: async (args: { data: any }) => {
      const profile = {
        id: `off-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        userId: args.data.userId,
        certification: args.data.certification ?? null,
        experience: args.data.experience ?? null,
        bio: args.data.bio ?? null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      this.officialProfiles.push(profile);
      return profile;
    },
  };

  tournament = {
    findUnique: async (args: { where: any; include?: any }) => {
      let t = null;
      if (args.where.id) t = this.tournaments.find((x) => x.id === args.where.id) || null;
      else if (args.where.slug) t = this.tournaments.find((x) => x.slug === args.where.slug) || null;
      if (!t) return null;
      const res = { ...t };
      if (args.include?.settings) {
        res.settings = this.tournamentSettings.find((s) => s.tournamentId === t.id) || null;
      }
      if (args.include?.organizerProfile) {
        res.organizerProfile = this.organizerProfiles.find((o) => o.id === t.organizerProfileId) || null;
      }
      return res;
    },
    findMany: async (args: { where?: any; include?: any }) => {
      let list = [...this.tournaments];
      if (args?.where?.status) {
        list = list.filter((x) => x.status === args.where.status);
      }
      return list;
    },
    create: async (args: { data: any }) => {
      const t = {
        id: `tourney-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        name: args.data.name,
        slug: args.data.slug,
        organizerProfileId: args.data.organizerProfileId,
        format: args.data.format || 'SINGLE_ELIMINATION',
        type: args.data.type || 'SOLO',
        status: args.data.status || 'REGISTRATION_OPEN',
        visibility: args.data.visibility || 'PUBLIC',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      this.tournaments.push(t);
      if (args.data.settings?.create) {
        const s = {
          id: `setting-${Date.now()}`,
          tournamentId: t.id,
          ...args.data.settings.create,
        };
        this.tournamentSettings.push(s);
      }
      return t;
    },
  };

  registration = {
    findUnique: async (args: { where: any }) => {
      return this.registrations.find((r) => r.id === args.where.id) || null;
    },
    findFirst: async (args: { where: any }) => {
      let list = [...this.registrations];
      if (args.where.tournamentId) list = list.filter((r) => r.tournamentId === args.where.tournamentId);
      if (args.where.playerProfileId) list = list.filter((r) => r.playerProfileId === args.where.playerProfileId);
      if (args.where.teamId) list = list.filter((r) => r.teamId === args.where.teamId);
      return list[0] || null;
    },
    findMany: async (args: { where?: any; include?: any }) => {
      let list = [...this.registrations];
      if (args?.where?.tournamentId) list = list.filter((r) => r.tournamentId === args.where.tournamentId);
      if (args?.where?.playerProfileId) list = list.filter((r) => r.playerProfileId === args.where.playerProfileId);
      return list;
    },
    create: async (args: { data: any }) => {
      const reg = {
        id: `reg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        tournamentId: args.data.tournamentId,
        playerProfileId: args.data.playerProfileId ?? null,
        teamId: args.data.teamId ?? null,
        type: args.data.type || ParticipantType.PLAYER,
        status: args.data.status || RegistrationStatus.APPROVED,
        checkInStatus: args.data.checkInStatus || 'PENDING',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      this.registrations.push(reg);
      return reg;
    },
    update: async (args: { where: any; data: any }) => {
      const r = this.registrations.find((x) => x.id === args.where.id);
      if (!r) throw new Error('Registration not found');
      Object.assign(r, args.data, { updatedAt: new Date() });
      return r;
    },
  };

  team = {
    findUnique: async (args: { where: any; include?: any }) => {
      const t = this.teams.find((x) => x.id === args.where.id || x.tag === args.where.tag) || null;
      if (!t) return null;
      const res = { ...t };
      if (args.include?.members) {
        res.members = this.teamMembers.filter((m) => m.teamId === t.id);
      }
      return res;
    },
    findFirst: async (args: { where: any }) => {
      let list = [...this.teams];
      if (args.where.name) list = list.filter((t) => t.name.toLowerCase() === args.where.name.toLowerCase());
      if (args.where.tag) list = list.filter((t) => t.tag.toLowerCase() === args.where.tag.toLowerCase());
      return list[0] || null;
    },
    findMany: async (args?: any) => {
      return this.teams;
    },
    create: async (args: { data: any }) => {
      const team = {
        id: `team-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        name: args.data.name,
        tag: args.data.tag,
        logo: args.data.logo ?? null,
        description: args.data.description ?? null,
        ownerPlayerProfileId: args.data.ownerPlayerProfileId,
        status: 'ACTIVE',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      this.teams.push(team);
      return team;
    },
  };

  teamMember = {
    findFirst: async (args: { where: any }) => {
      let list = [...this.teamMembers];
      if (args.where.teamId) list = list.filter((m) => m.teamId === args.where.teamId);
      if (args.where.playerProfileId) list = list.filter((m) => m.playerProfileId === args.where.playerProfileId);
      if (args.where.playerProfile?.userId) {
        const prof = this.playerProfiles.find((p) => p.userId === args.where.playerProfile.userId);
        list = list.filter((m) => m.playerProfileId === prof?.id);
      }
      return list[0] || null;
    },
    create: async (args: { data: any }) => {
      const member = {
        id: `member-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        teamId: args.data.teamId,
        playerProfileId: args.data.playerProfileId,
        role: args.data.role || TeamMemberRole.PLAYER,
        status: args.data.status || InvitationStatus.ACCEPTED,
        joinedAt: args.data.joinedAt || new Date(),
      };
      this.teamMembers.push(member);
      return member;
    },
  };

  notification = {
    findFirst: async (args: { where: any }) => {
      return this.notifications.find((n) => n.recipientId === args.where.recipientId && n.title === args.where.title) || null;
    },
    findMany: async (args: { where: any; orderBy?: any }) => {
      return this.notifications.filter((n) => n.recipientId === args.where.recipientId);
    },
    create: async (args: { data: any }) => {
      const notif = {
        id: `notif-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        recipientId: args.data.recipientId,
        type: args.data.type,
        title: args.data.title,
        message: args.data.message,
        tournamentId: args.data.tournamentId ?? null,
        matchId: args.data.matchId ?? null,
        status: args.data.status || NotificationStatus.SENT,
        read: false,
        createdAt: new Date(),
      };
      this.notifications.push(notif);
      return notif;
    },
    update: async (args: { where: any; data: any }) => {
      const n = this.notifications.find((x) => x.id === args.where.id);
      if (!n) throw new Error('Notification not found');
      Object.assign(n, args.data);
      return n;
    },
  };

  notificationPreference = {
    findUnique: async (args: { where: any }) => {
      if (args.where.userId_eventType) {
        return (
          this.notificationPreferences.find(
            (p) => p.userId === args.where.userId_eventType.userId && p.eventType === args.where.userId_eventType.eventType
          ) || null
        );
      }
      return null;
    },
  };

  auditLog = {
    create: async (args: { data: any }) => {
      this.auditLogs.push(args.data);
      return args.data;
    },
  };

  $transaction = async (fn: any) => {
    return fn(this);
  };
}

class MockConfigService {
  get(key: string): any {
    if (key === 'NODE_ENV') return 'development';
    if (key === 'JWT_SECRET') return TEST_JWT_SECRET;
    return null;
  }
}

class MockJwtService {
  async signAsync(payload: any, options?: any) {
    return jwt.sign(payload, TEST_JWT_SECRET, { expiresIn: options?.expiresIn || '1d' });
  }
  async verifyAsync(token: string, options?: any) {
    return jwt.verify(token, options?.secret || TEST_JWT_SECRET);
  }
}

function createMockExecutionContext(req: { headers?: Record<string, string>; url?: string; user?: any; firebaseUser?: any }): {
  context: ExecutionContext;
  request: any;
} {
  const request = {
    headers: req.headers || {},
    url: req.url || '/api/v1/profile/me',
    user: req.user,
    firebaseUser: req.firebaseUser,
  };

  const context = {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => ({}),
      getNext: () => ({}),
    }),
  } as unknown as ExecutionContext;

  return { context, request };
}

async function runDomainFlowAudit() {
  console.log('======================================================================');
  console.log('NATIVE USER LIFECYCLE & DOMAIN INTEGRATION COMPREHENSIVE VERIFICATION');
  console.log('======================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string) {
    if (condition) {
      console.log(`✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${testName}`);
      failed++;
    }
  }

  const mockPrisma = new MockPrismaService();
  const mockConfig = new MockConfigService();
  const mockJwt = new MockJwtService();
  const usersService = new UsersService(mockPrisma as any);
  const emailService = new EmailService(mockConfig as any);
  const authService = new AuthService(mockJwt as any, mockConfig as any, mockPrisma as any, usersService, emailService);
  authService.onModuleInit();

  const authGuard = new AuthGuard(authService, usersService);
  const optionalAuthGuard = new OptionalAuthGuard(authService, usersService);

  const profilesService = new ProfilesService(mockPrisma as any);
  const notificationsService = new NotificationsService(mockPrisma as any, { triggerWebhook: async () => {} } as any, { invalidateTournament: async () => {} } as any);
  const registrationsService = new RegistrationsService(
    mockPrisma as any,
    notificationsService,
    { logAction: async () => {} } as any,
    { invalidateTournament: async () => {} } as any
  );
  const teamsService = new TeamsService(mockPrisma as any);

  // 1. REGISTER NATIVE USER
  console.log('--- 1. Native User Registration ---');
  const regResult = await authService.register({
    email: 'kratos.champion@bractrac.gg',
    password: 'GodOfWarPassword2026!',
    displayName: 'Kratos of Sparta',
    phoneNumber: '+14155552671',
  });
  assert(regResult.user !== undefined, 'Register created native user in memory');
  assert(regResult.user.email === 'kratos.champion@bractrac.gg', 'Email normalized correctly');
  assert(regResult.user.isEmailVerified === false, 'User is initially unverified');
  const dbUser = await mockPrisma.user.findUnique({ where: { id: regResult.user.id } });
  assert(dbUser.firebaseUid === null, 'Native user has firebaseUid = null in database');
  assert(typeof regResult.devOtp === 'string', 'Development OTP received');

  // 2. VERIFY REGISTRATION OTP
  console.log('\n--- 2. Native User Email Verification ---');
  const verifyResult = await authService.verifyRegistrationOtp({
    email: 'kratos.champion@bractrac.gg',
    otp: regResult.devOtp!,
  });
  assert(verifyResult.user.isEmailVerified === true, 'User email verified successfully');
  assert(typeof verifyResult.accessToken === 'string', 'Received Native JWT token');
  const nativeAccessToken = verifyResult.accessToken;

  // 3. LOGIN WITH NATIVE CREDENTIALS
  console.log('\n--- 3. Native User Login ---');
  const loginResult = await authService.login({
    email: 'kratos.champion@bractrac.gg',
    password: 'GodOfWarPassword2026!',
  });
  assert(typeof loginResult.accessToken === 'string', 'Login returns valid native JWT');
  assert(loginResult.user.email === 'kratos.champion@bractrac.gg', 'Login user matches');

  // 4. AUTH GUARD POPULATES request.user WITH NATIVE USER
  console.log('\n--- 4. AuthGuard with Native JWT ---');
  const { context: ctxMe, request: reqMe } = createMockExecutionContext({
    headers: { authorization: `Bearer ${nativeAccessToken}` },
    url: '/api/v1/auth/me',
  });
  const canActivateMe = await authGuard.canActivate(ctxMe);
  assert(canActivateMe === true, 'AuthGuard canActivate returns true for native JWT');
  assert(reqMe.user !== undefined, 'request.user is populated');
  assert(reqMe.user.id === regResult.user.id, 'request.user.id matches local PostgreSQL User ID');
  assert(reqMe.user.firebaseUid === null, 'request.user.firebaseUid remains null (no Firebase required)');

  // 5. PROFILE MODULE: INITIAL PROFILES CHECK
  console.log('\n--- 5. Player Profiles: Initial State (Lazy Creation Architecture) ---');
  const initialProfiles = await profilesService.getUserProfiles(reqMe.user.id);
  assert(initialProfiles.player === null, 'PlayerProfile is initially null as expected by design');
  assert(initialProfiles.organizer === null, 'OrganizerProfile is initially null as expected by design');
  assert(initialProfiles.official === null, 'OfficialProfile is initially null as expected by design');

  // 6. CREATE PLAYER PROFILE USING NATIVE IDENTITY
  console.log('\n--- 6. Create Player Profile ---');
  const createdPlayerProfile = await profilesService.createPlayerProfile(reqMe.user.id, {
    displayName: 'GhostOfSparta',
    country: 'GR',
    state: 'Sparta',
    city: 'Sparta',
    bio: 'Champion of Mount Olympus',
    favoriteGames: ['God of War', 'Tekken 8', 'Street Fighter 6'],
    preferredPlatforms: ['PlayStation 5', 'PC'],
    visibility: 'PUBLIC',
  });
  assert(createdPlayerProfile.userId === reqMe.user.id, 'PlayerProfile links directly to User.id');
  assert(createdPlayerProfile.displayName === 'GhostOfSparta', 'PlayerProfile displayName preserved');

  // Lookup profile by BCID
  const publicPlayerByBcid = await profilesService.getPlayerProfileByIdOrBcid(reqMe.user.bcid);
  assert(publicPlayerByBcid.displayName === 'GhostOfSparta', 'Public profile resolved via user BCID');
  assert(publicPlayerByBcid.user?.displayName === 'Kratos of Sparta', 'Public profile includes User relations');

  // 7. TEAMS MODULE: CREATE AND MANAGE TEAM
  console.log('\n--- 7. Teams Engine: Create and Manage Team ---');
  const createdTeam = await teamsService.create(reqMe.user.id, {
    name: 'Olympus Champions',
    tag: 'OLYM',
    description: 'The supreme tournament contenders',
  });
  assert(createdTeam.name === 'Olympus Champions', 'Team created successfully');
  assert(createdTeam.tag === 'OLYM', 'Team tag set correctly');
  assert(createdTeam.ownerPlayerProfileId === createdPlayerProfile.id, 'Team owner links to PlayerProfile');

  // Verify Team Captain Membership
  const captainMembership = await mockPrisma.teamMember.findFirst({
    where: { teamId: createdTeam.id, playerProfileId: createdPlayerProfile.id },
  });
  assert(captainMembership !== null && captainMembership.role === TeamMemberRole.CAPTAIN, 'Native user automatically assigned Captain role');

  // 8. CREATE ORGANIZER PROFILE & TOURNAMENT
  console.log('\n--- 8. Organizer Profile & Tournament Creation ---');
  const organizerUserResult = await authService.register({
    email: 'organizer.zeus@bractrac.gg',
    password: 'ZeusSupremePassword2026!',
    displayName: 'Lord Zeus',
  });
  await authService.verifyRegistrationOtp({
    email: 'organizer.zeus@bractrac.gg',
    otp: organizerUserResult.devOtp!,
  });

  const createdOrgProfile = await profilesService.createOrganizerProfile(organizerUserResult.user.id, {
    organizationName: 'Olympus Esports Federation',
    website: 'https://olympus.esports.gg',
    description: 'Premier fighting game tournaments',
  });
  assert(createdOrgProfile.userId === organizerUserResult.user.id, 'OrganizerProfile links to Organizer User.id');

  // Create Tournament
  const testTournament = await mockPrisma.tournament.create({
    data: {
      name: 'Olympus Tekken Championship 2026',
      slug: 'olympus-tekken-2026',
      organizerProfileId: createdOrgProfile.id,
      format: TournamentFormat.SINGLE_ELIMINATION,
      type: TournamentType.SOLO,
      status: TournamentStatus.REGISTRATION_OPEN,
      settings: {
        create: {
          checkInRequired: true,
          allowLateRegistration: false,
          registrationEnd: new Date(Date.now() + 86400000),
        },
      },
    },
  });
  assert(testTournament.slug === 'olympus-tekken-2026', 'Tournament created by native organizer user');

  // 9. TOURNAMENT REGISTRATION WITH NATIVE PLAYER
  console.log('\n--- 9. Tournament Registration with Native Player ---');
  const registration = await registrationsService.registerPlayer(testTournament.id, reqMe.user.id, {} as any);
  assert(registration.tournamentId === testTournament.id, 'Registration links to Tournament');
  assert(registration.playerProfileId === createdPlayerProfile.id, 'Registration links to PlayerProfile');
  assert(registration.status === RegistrationStatus.PENDING, 'Registration status is initialized as PENDING');

  // 10. NOTIFICATIONS MODULE WITH NATIVE USER
  console.log('\n--- 10. Notifications Engine for Native User ---');
  const sentNotification = await notificationsService.notify(
    reqMe.user.id,
    NotificationType.MATCH_SCHEDULED,
    'Welcome to Olympus Tekken Championship!',
    'Your registration has been approved. Prepare for battle.',
    { tournamentId: testTournament.id }
  );
  assert(sentNotification !== null, 'Notification created for native user');
  assert(sentNotification?.recipientId === reqMe.user.id, 'Notification recipient matches native User.id');

  const userNotifications = await notificationsService.listNotifications(reqMe.user.id);
  assert(userNotifications.length === 1, 'Native user retrieves persisted notifications');
  assert(userNotifications[0].title === 'Welcome to Olympus Tekken Championship!', 'Notification content matches');

  // 11. FIREBASE COMPATIBILITY REGRESSION TEST
  console.log('\n--- 11. Firebase Social Sign-In Regression Audit ---');
  const fbSyncedUser = await usersService.createOrSyncUser({
    firebaseUid: 'firebase_athena_uid_777',
    email: 'athena.warrior@bractrac.gg',
    displayName: 'Goddess Athena',
  });
  assert(fbSyncedUser.firebaseUid === 'firebase_athena_uid_777', 'Firebase user synced with firebaseUid');
  assert(fbSyncedUser.passwordHash === null, 'Firebase user has null passwordHash');

  const athenaProfile = await profilesService.createPlayerProfile(fbSyncedUser.id, {
    displayName: 'AthenaWisdom',
    visibility: 'PUBLIC',
  });
  assert(athenaProfile.userId === fbSyncedUser.id, 'Firebase user creates PlayerProfile cleanly');

  console.log('\n======================================================================');
  console.log(`DOMAIN INTEGRATION AUDIT RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('======================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runDomainFlowAudit().catch((err) => {
  console.error('Audit run failure:', err);
  process.exit(1);
});
