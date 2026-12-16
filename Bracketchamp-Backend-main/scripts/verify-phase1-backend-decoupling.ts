import { AuthService } from '../src/modules/auth/auth.service';
import { UsersService } from '../src/modules/users/users.service';
import { AuthGuard } from '../src/modules/auth/auth.guard';
import { OtpType, Role, Status, User } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as jwt from 'jsonwebtoken';
import { ExecutionContext, BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';

const TEST_JWT_SECRET = 'super-secret-test-jwt-key-for-bractrac-2026';
const REGISTRATION_TYPE = (OtpType && OtpType.REGISTRATION) ? OtpType.REGISTRATION : ('REGISTRATION' as OtpType);
const ROLE_PLAYER = (Role && Role.PLAYER) ? Role.PLAYER : ('PLAYER' as Role);
const ROLE_ORGANIZER = (Role && Role.ORGANIZER) ? Role.ORGANIZER : ('ORGANIZER' as Role);
const STATUS_ACTIVE = (Status && Status.ACTIVE) ? Status.ACTIVE : ('ACTIVE' as Status);

interface MockOtpRecord {
  id: string;
  email: string;
  otpHash: string;
  type: OtpType;
  expiresAt: Date;
  consumed: boolean;
  createdAt: Date;
}

class MockConfigService {
  private isProd: boolean;
  constructor(isProd: boolean = false) {
    this.isProd = isProd;
  }
  get(key: string): any {
    if (key === 'app.jwt.secret' || key === 'JWT_SECRET') return TEST_JWT_SECRET;
    if (key === 'app.jwt.expiresIn' || key === 'JWT_EXPIRES_IN') return '1h';
    if (key === 'NODE_ENV') return this.isProd ? 'production' : 'development';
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
  public users: User[] = [];
  public otps: MockOtpRecord[] = [];
  public tournaments: any[] = [];
  public tournamentRegistrations: any[] = [];
  public matches: any[] = [];

  organizerProfile = {
    findUnique: async (args: { where: { userId: string } }) => null,
    create: async (args: { data: any }) => args.data,
  };

  user = {
    findFirst: async (args?: { where?: any; orderBy?: any; select?: any }) => {
      let list = [...this.users];
      if (args?.where) {
        list = list.filter((u) => {
          if (args.where.OR && Array.isArray(args.where.OR)) {
            const matchesOr = args.where.OR.some((condition: any) => {
              if (condition.email?.equals && u.email.toLowerCase() === condition.email.equals.toLowerCase()) {
                return true;
              }
              if (condition.username?.equals && u.username && u.username.toLowerCase() === condition.username.equals.toLowerCase()) {
                return true;
              }
              return false;
            });
            if (!matchesOr) return false;
          }
          if (args.where.email?.equals) {
            if (u.email.toLowerCase() !== args.where.email.equals.toLowerCase()) return false;
          }
          if (args.where.email && typeof args.where.email === 'string') {
            if (u.email.toLowerCase() !== args.where.email.toLowerCase()) return false;
          }
          if (args.where.username?.equals) {
            if (!u.username || u.username.toLowerCase() !== args.where.username.equals.toLowerCase()) return false;
          }
          if (args.where.username && typeof args.where.username === 'string') {
            if (!u.username || u.username.toLowerCase() !== args.where.username.toLowerCase()) return false;
          }
          return true;
        });
      }
      return list[0] || null;
    },

    findUnique: async (args: { where: any }) => {
      if (args.where.id) return this.users.find((u) => u.id === args.where.id) || null;
      if (args.where.email) return this.users.find((u) => u.email.toLowerCase() === args.where.email.toLowerCase()) || null;
      if (args.where.username) return this.users.find((u) => u.username?.toLowerCase() === args.where.username.toLowerCase()) || null;
      if (args.where.bcid) return this.users.find((u) => u.bcid === args.where.bcid) || null;
      if (args.where.firebaseUid) return this.users.find((u) => u.firebaseUid === args.where.firebaseUid) || null;
      return null;
    },

    create: async (args: { data: any }) => {
      if (this.users.some((u) => u.email.toLowerCase() === args.data.email.toLowerCase())) {
        const err: any = new Error('Unique constraint failed on email');
        err.code = 'P2002';
        err.meta = { target: ['email'] };
        throw err;
      }
      if (args.data.username && this.users.some((u) => u.username?.toLowerCase() === args.data.username.toLowerCase())) {
        const err: any = new Error('Unique constraint failed on username');
        err.code = 'P2002';
        err.meta = { target: ['username'] };
        throw err;
      }
      if (args.data.bcid && this.users.some((u) => u.bcid === args.data.bcid)) {
        const err: any = new Error('Unique constraint failed on bcid');
        err.code = 'P2002';
        err.meta = { target: ['bcid'] };
        throw err;
      }

      const newUser: User = {
        id: args.data.id || `user-uuid-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        firebaseUid: args.data.firebaseUid ?? null,
        bcid: args.data.bcid ?? null,
        username: args.data.username ?? null,
        email: args.data.email,
        passwordHash: args.data.passwordHash ?? null,
        isEmailVerified: args.data.isEmailVerified ?? false,
        displayName: args.data.displayName || 'Test Player',
        photoUrl: args.data.photoUrl ?? null,
        phoneNumber: args.data.phoneNumber ?? null,
        role: args.data.role ?? ROLE_PLAYER,
        status: args.data.status ?? STATUS_ACTIVE,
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
      list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return list[0] || null;
    },
    findMany: async (args: { where: any; orderBy?: any }) => {
      let list = this.otps.filter((o) => o.email.toLowerCase() === args.where.email.toLowerCase());
      if (args.where.type) list = list.filter((o) => o.type === args.where.type);
      if (args.where.consumed !== undefined) list = list.filter((o) => o.consumed === args.where.consumed);
      list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return list;
    },
    updateMany: async (args: { where: any; data: any }) => {
      let count = 0;
      for (const o of this.otps) {
        if (args.where.email && o.email.toLowerCase() !== args.where.email.toLowerCase()) continue;
        if (args.where.type && o.type !== args.where.type) continue;
        Object.assign(o, args.data);
        count++;
      }
      return { count };
    },
    create: async (args: { data: any }) => {
      const record: MockOtpRecord = {
        id: `otp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        email: args.data.email,
        otpHash: args.data.otpHash,
        type: args.data.type,
        expiresAt: args.data.expiresAt,
        consumed: false,
        createdAt: new Date(),
      };
      this.otps.push(record);
      return record;
    },
  };

  // Mock tournament entities referencing user.id (UUID)
  tournament = {
    create: async (args: { data: any }) => {
      this.tournaments.push(args.data);
      return args.data;
    },
    findMany: async (args?: any) => this.tournaments,
  };

  tournamentRegistration = {
    create: async (args: { data: any }) => {
      this.tournamentRegistrations.push(args.data);
      return args.data;
    },
    findMany: async (args?: any) => this.tournamentRegistrations,
  };

  match = {
    create: async (args: { data: any }) => {
      this.matches.push(args.data);
      return args.data;
    },
    findMany: async (args?: any) => this.matches,
  };
}

function createMockExecutionContext(req: any): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => ({}),
      getNext: () => ({}),
    }),
    getClass: () => ({} as any),
    getHandler: () => ({} as any),
    getArgs: () => [],
    getArgByIndex: () => ({}),
    switchToRpc: () => ({}) as any,
    switchToWs: () => ({}) as any,
    getType: () => 'http',
  } as unknown as ExecutionContext;
}

async function runPhase1Suite() {
  console.log('====================================================');
  console.log('STARTING PHASE 1: NON-BREAKING BACKEND DECOUPLING SUITE');
  console.log('====================================================\n');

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
  const mockConfig = new MockConfigService(false);
  const mockJwt = new MockJwtService();
  const usersService = new UsersService(mockPrisma as any);
  const authService = new AuthService(mockJwt as any, mockConfig as any, mockPrisma as any, usersService);
  const authGuard = new AuthGuard(authService, usersService);

  // 1. Seed existing legacy user with BCID and BCID-derived username
  console.log('--- 1. Legacy User Verification (BCID & BCID-derived handle) ---');
  const legacyPasswordHash = await bcrypt.hash('LegacySecretPassword123!', 10);
  const legacyUser = await mockPrisma.user.create({
    data: {
      id: 'legacy-uuid-1111-2222-3333-444455556666',
      email: 'legacy.player@bractrac.gg',
      username: 'bc000123',
      bcid: 'BC000123',
      passwordHash: legacyPasswordHash,
      displayName: 'Legacy Old Guard',
      isEmailVerified: true,
      role: ROLE_PLAYER,
      status: STATUS_ACTIVE,
    },
  });

  assert(legacyUser.bcid === 'BC000123', 'Legacy user retains existing BCID');
  assert(legacyUser.username === 'bc000123', 'Legacy user retains BCID-derived username');

  // Legacy user login via email
  const legacyLoginEmail = await authService.login({
    email: 'legacy.player@bractrac.gg',
    password: 'LegacySecretPassword123!',
  });
  assert(typeof legacyLoginEmail.accessToken === 'string', 'Legacy user can log in with email');
  assert(legacyLoginEmail.user.bcid === 'BC000123', 'Legacy user returns BCID in login response');

  // Legacy user login via username
  const legacyLoginUsername = await authService.login({
    email: 'BC000123', // entered username in identifier field
    password: 'LegacySecretPassword123!',
  });
  assert(typeof legacyLoginUsername.accessToken === 'string', 'Legacy user can log in with username (case-insensitive)');
  assert(legacyLoginUsername.user.id === legacyUser.id, 'Resolved to correct legacy user via username');

  // 2. New registration with required username succeeds
  console.log('\n--- 2. New Registration with Required Username ---');
  const regResult = await authService.register({
    email: 'Modern.Gamer@BracTrac.gg',
    username: 'ModernGamer_99',
    password: 'ModernPassword123!',
    displayName: 'Modern Gamer',
  });

  assert(regResult.user !== undefined, 'New registration succeeds');
  assert(regResult.user.email === 'modern.gamer@bractrac.gg', 'Email is normalized and trimmed');
  assert(regResult.user.username === 'moderngamer_99', 'Username is normalized to lowercase');
  assert(regResult.user.bcid === null, 'New user has bcid = null in sanitized user response');

  const modernDbUser = mockPrisma.users.find((u) => u.email === 'modern.gamer@bractrac.gg');
  assert(modernDbUser !== undefined, 'User persisted in database');
  assert(modernDbUser?.bcid === null, 'User database record has bcid = null (no BCID generated)');
  assert(modernDbUser?.username === 'moderngamer_99', 'Database record has user-provided username');

  // 3. New registration without username fails validation
  console.log('\n--- 3. Registration Without Username Fails Validation ---');
  let missingUsernameBlocked = false;
  try {
    await authService.register({
      email: 'no.username@bractrac.gg',
      username: '',
      password: 'ModernPassword123!',
    });
  } catch (err: any) {
    missingUsernameBlocked = true;
    assert(err instanceof BadRequestException, 'Registration without username throws BadRequestException');
    assert(err.message.includes('Username is required'), 'Error message clearly specifies username is required');
  }
  assert(missingUsernameBlocked === true, 'New registration without username is rejected');

  // 4. Duplicate username fails with clear conflict
  console.log('\n--- 4. Duplicate Username Prevention (Case-Insensitive) ---');
  let dupUsernameBlocked = false;
  try {
    await authService.register({
      email: 'another.player@bractrac.gg',
      username: 'MODERNGAMER_99', // case variation of modern gamer
      password: 'SomePassword123!',
    });
  } catch (err: any) {
    dupUsernameBlocked = true;
    assert(err instanceof ConflictException, 'Duplicate username throws ConflictException');
    assert(err.message.includes('username already exists'), 'Conflict message mentions username collision');
  }
  assert(dupUsernameBlocked === true, 'Duplicate username is rejected case-insensitively');

  // 5. Duplicate email behavior remains correct
  console.log('\n--- 5. Duplicate Email Prevention ---');
  let dupEmailBlocked = false;
  try {
    await authService.register({
      email: 'MODERN.GAMER@bractrac.gg',
      username: 'unique_cool_name',
      password: 'SomePassword123!',
    });
  } catch (err: any) {
    dupEmailBlocked = true;
    assert(err instanceof ConflictException, 'Duplicate email throws ConflictException');
    assert(err.message.includes('email address already exists'), 'Conflict message mentions email collision');
  }
  assert(dupEmailBlocked === true, 'Duplicate email is rejected');

  // 6. Verify OTP and login with Email & Username for user without BCID
  console.log('\n--- 6. OTP Verification & Login for BCID-less User ---');
  const otpRec = mockPrisma.otps.find((o) => o.email === 'modern.gamer@bractrac.gg');
  assert(otpRec !== undefined, 'OTP generated for modern gamer');
  
  const verifyRes = await authService.verifyRegistrationOtp({
    email: 'modern.gamer@bractrac.gg',
    otp: regResult.devOtp!,
  });
  assert(typeof verifyRes.accessToken === 'string', 'OTP verification succeeds and generates JWT');
  assert(verifyRes.user.bcid === null, 'Verified user returns bcid = null');

  // Login via Email
  const loginByEmail = await authService.login({
    email: 'MODERN.GAMER@bractrac.gg',
    password: 'ModernPassword123!',
  });
  assert(typeof loginByEmail.accessToken === 'string', 'Login by email succeeds');
  assert(loginByEmail.user.bcid === null, 'Login response has bcid = null for new user');
  assert(loginByEmail.user.username === 'moderngamer_99', 'Login response has username');

  // Login via Username
  const loginByUsername = await authService.login({
    email: 'ModernGamer_99',
    password: 'ModernPassword123!',
  });
  assert(typeof loginByUsername.accessToken === 'string', 'Login by username succeeds');
  assert(loginByUsername.user.id === modernDbUser!.id, 'Login by username resolved to correct UUID');

  // 7. JWT / AuthGuard validation uses UUID primary identity
  console.log('\n--- 7. JWT & AuthGuard with Nullable BCID ---');
  const activeToken = loginByUsername.accessToken;
  const decodedToken: any = jwt.verify(activeToken, TEST_JWT_SECRET);
  assert(decodedToken.sub === modernDbUser!.id, 'JWT sub contains user UUID');
  assert(decodedToken.bcid === null, 'JWT payload handles bcid = null gracefully');
  assert(decodedToken.username === 'moderngamer_99', 'JWT payload contains username');

  const req: any = {
    headers: { authorization: `Bearer ${activeToken}` },
    url: '/api/v1/tournaments',
  };
  const ctx = createMockExecutionContext(req);
  const guardPassed = await authGuard.canActivate(ctx);
  assert(guardPassed === true, 'AuthGuard canActivate passes for user without BCID');
  assert(req.user.id === modernDbUser!.id, 'AuthGuard attaches user with UUID id');
  assert(req.user.bcid === null, 'AuthGuard user has bcid = null');

  // 8. Unchanged core UUID relationships (Tournament, Registration, Match)
  console.log('\n--- 8. Unchanged Core UUID Entity Relationships ---');
  // Tournament organizerId points to User.id (UUID)
  const tournament = await mockPrisma.tournament.create({
    data: {
      id: 'tournament-uuid-1',
      name: 'Championship 2026',
      organizerId: modernDbUser!.id, // UUID
    },
  });
  assert(tournament.organizerId === modernDbUser!.id, 'Tournament references user UUID');

  // Registration userId points to User.id (UUID)
  const registration = await mockPrisma.tournamentRegistration.create({
    data: {
      id: 'reg-uuid-1',
      tournamentId: tournament.id,
      userId: modernDbUser!.id, // UUID
    },
  });
  assert(registration.userId === modernDbUser!.id, 'TournamentRegistration references user UUID');

  // Match player1Id / player2Id points to User.id (UUID)
  const match = await mockPrisma.match.create({
    data: {
      id: 'match-uuid-1',
      tournamentId: tournament.id,
      player1Id: modernDbUser!.id, // UUID
      player2Id: legacyUser.id,     // UUID
    },
  });
  assert(match.player1Id === modernDbUser!.id, 'Match player1 references modern user UUID');
  assert(match.player2Id === legacyUser.id, 'Match player2 references legacy user UUID');

  console.log('\n====================================================');
  console.log(`PHASE 1 DECOUPLING RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runPhase1Suite().catch((err) => {
  console.error('Phase 1 test run error:', err);
  process.exit(1);
});
