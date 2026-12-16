import { AuthService } from '../src/modules/auth/auth.service';
import { UsersService } from '../src/modules/users/users.service';
import { OtpType, Role, Status, User } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const REGISTRATION_TYPE = (OtpType && OtpType.REGISTRATION) ? OtpType.REGISTRATION : ('REGISTRATION' as OtpType);
const ROLE_PLAYER = (Role && Role.PLAYER) ? Role.PLAYER : ('PLAYER' as Role);
const STATUS_ACTIVE = (Status && Status.ACTIVE) ? Status.ACTIVE : ('ACTIVE' as Status);
const STATUS_SUSPENDED = (Status && Status.SUSPENDED) ? Status.SUSPENDED : ('SUSPENDED' as Status);
const STATUS_DELETED = (Status && Status.DELETED) ? Status.DELETED : ('DELETED' as Status);

// In-memory mock storage for database
interface MockOtpRecord {
  id: string;
  email: string;
  otpHash: string;
  type: OtpType;
  expiresAt: Date;
  consumed: boolean;
  createdAt: Date;
}

class MockPrismaService {
  public users: User[] = [];
  public otps: MockOtpRecord[] = [];

  organizerProfile = {
    findUnique: async () => null,
    create: async () => ({}),
  };

  user = {
    findFirst: async (args?: { where?: any; orderBy?: any; select?: any }) => {
      let filtered = [...this.users];
      if (args?.where) {
        filtered = filtered.filter((u) => {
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
      if (args?.orderBy?.bcid === 'desc') {
        filtered.sort((a, b) => b.bcid.localeCompare(a.bcid, undefined, { numeric: true }));
      }
      return filtered[0] || null;
    },

    findUnique: async (args: { where: any }) => {
      if (args.where.id) return this.users.find((u) => u.id === args.where.id) || null;
      if (args.where.firebaseUid) return this.users.find((u) => u.firebaseUid === args.where.firebaseUid) || null;
      if (args.where.bcid) return this.users.find((u) => u.bcid === args.where.bcid) || null;
      if (args.where.username) return this.users.find((u) => u.username?.toLowerCase() === args.where.username.toLowerCase()) || null;
      if (args.where.email) return this.users.find((u) => u.email.toLowerCase() === args.where.email.toLowerCase()) || null;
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
      if (this.users.some((u) => u.bcid === args.data.bcid)) {
        const err: any = new Error('Unique constraint failed on bcid');
        err.code = 'P2002';
        err.meta = { target: ['bcid'] };
        throw err;
      }

      const newUser: User = {
        id: `user-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        firebaseUid: args.data.firebaseUid ?? null,
        bcid: args.data.bcid,
        username: args.data.username ?? args.data.bcid.toLowerCase(),
        email: args.data.email,
        passwordHash: args.data.passwordHash ?? null,
        isEmailVerified: args.data.isEmailVerified ?? false,
        displayName: args.data.displayName,
        photoUrl: args.data.photoUrl ?? null,
        phoneNumber: args.data.phoneNumber ?? null,
        role: args.data.role ?? ROLE_PLAYER,
        status: args.data.status ?? STATUS_ACTIVE,
        createdAt: new Date(),
        updatedAt: new Date(),
        lastLoginAt: args.data.lastLoginAt ?? new Date(),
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
      const filtered = this.otps.filter((r) => {
        if (args.where.email && r.email !== args.where.email) return false;
        if (args.where.type && r.type !== args.where.type) return false;
        if (args.where.createdAt?.gt && !(r.createdAt > args.where.createdAt.gt)) return false;
        if (args.where.consumed !== undefined && r.consumed !== args.where.consumed) return false;
        return true;
      });
      if (args.orderBy?.createdAt === 'desc') {
        filtered.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      }
      return filtered[0] || null;
    },

    findMany: async (args: { where: any; orderBy?: any }) => {
      const filtered = this.otps.filter((r) => {
        if (args.where.email && r.email !== args.where.email) return false;
        if (args.where.type && r.type !== args.where.type) return false;
        if (args.where.consumed !== undefined && r.consumed !== args.where.consumed) return false;
        if (args.where.expiresAt?.gt && !(r.expiresAt > args.where.expiresAt.gt)) return false;
        return true;
      });
      if (args.orderBy?.createdAt === 'desc') {
        filtered.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      }
      return filtered;
    },

    updateMany: async (args: { where: any; data: any }) => {
      let count = 0;
      for (const r of this.otps) {
        let match = true;
        if (args.where.id && r.id !== args.where.id) match = false;
        if (args.where.email && r.email !== args.where.email) match = false;
        if (args.where.type && r.type !== args.where.type) match = false;
        if (args.where.consumed !== undefined && r.consumed !== args.where.consumed) match = false;

        if (match) {
          Object.assign(r, args.data);
          count++;
        }
      }
      return { count };
    },

    create: async (args: { data: any }) => {
      const newRecord: MockOtpRecord = {
        id: `otp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        email: args.data.email,
        otpHash: args.data.otpHash,
        type: args.data.type,
        expiresAt: args.data.expiresAt,
        consumed: args.data.consumed ?? false,
        createdAt: new Date(),
      };
      this.otps.push(newRecord);
      return newRecord;
    },
  };
}

class MockConfigService {
  constructor(private env: string = 'development') {}
  get(key: string): any {
    if (key === 'NODE_ENV' || key === 'app.env') return this.env;
    if (key === 'JWT_SECRET' || key === 'app.jwt.secret') return 'test_secret_32_chars_long_key_12';
    return null;
  }
  setEnv(env: string) {
    this.env = env;
  }
}

class MockJwtService {
  public lastSignedPayload: any = null;
  async signAsync(payload: any) {
    this.lastSignedPayload = payload;
    return `jwt.${Buffer.from(JSON.stringify(payload)).toString('base64')}.mock_sig`;
  }
  async verifyAsync(token: string) {
    return { sub: 'mock-user' };
  }
}

async function runTests() {
  console.log('====================================================');
  console.log('STARTING NATIVE LOGIN FLOW TEST SUITE');
  console.log('====================================================');

  const mockPrisma = new MockPrismaService();
  const mockConfig = new MockConfigService('development');
  const mockJwt = new MockJwtService();
  const usersService = new UsersService(mockPrisma as any);
  const authService = new AuthService(mockJwt as any, mockConfig as any, mockPrisma as any, usersService);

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

  // Set up a verified native user
  const rawPassword = 'StrongPassword123!';
  const hashedPassword = await bcrypt.hash(rawPassword, 10);
  const verifiedUser = await mockPrisma.user.create({
    data: {
      bcid: 'BC000001',
      email: 'gamer.pro@bracketchamp.com',
      passwordHash: hashedPassword,
      isEmailVerified: true,
      displayName: 'Gamer Pro',
      role: ROLE_PLAYER,
      status: STATUS_ACTIVE,
      lastLoginAt: new Date(Date.now() - 3600000), // 1 hour ago
    },
  });

  // 1. Verified native user can log in with correct password
  console.log('\n--- 1. Verified User Login ---');
  const loginResult = await authService.login({
    email: 'gamer.pro@bracketchamp.com',
    password: rawPassword,
  });

  assert(loginResult.message === 'Login successful.', 'Verified native user can log in successfully');
  assert(loginResult.user.email === 'gamer.pro@bracketchamp.com', 'Returned user email matches');
  assert(loginResult.user.isEmailVerified === true, 'Returned user is verified');

  // 2. Email normalization during login
  console.log('\n--- 2. Email Normalization ---');
  const normalizedLogin = await authService.login({
    email: '  GaMeR.PrO@BracketChamp.com  ',
    password: rawPassword,
  });
  assert(normalizedLogin.message === 'Login successful.', 'Whitespace-padded and uppercase email normalizes properly');

  // 3. Incorrect password fails
  console.log('\n--- 3. Incorrect Password Rejection ---');
  let wrongPassBlocked = false;
  let wrongPassMsg = '';
  try {
    await authService.login({
      email: 'gamer.pro@bracketchamp.com',
      password: 'WrongPassword!',
    });
  } catch (err: any) {
    wrongPassBlocked = true;
    wrongPassMsg = err.message;
    assert(err.status === 401, `Incorrect password returns 401 Unauthorized: ${err.message}`);
  }
  assert(wrongPassBlocked === true, 'Incorrect password fails login');

  // 4. Unknown email fails with identical generic authentication error
  console.log('\n--- 4. Unknown Email Rejection ---');
  let unknownEmailBlocked = false;
  let unknownEmailMsg = '';
  try {
    await authService.login({
      email: 'nonexistent@bracketchamp.com',
      password: rawPassword,
    });
  } catch (err: any) {
    unknownEmailBlocked = true;
    unknownEmailMsg = err.message;
    assert(err.status === 401, `Unknown email returns 401 Unauthorized: ${err.message}`);
  }
  assert(unknownEmailBlocked === true, 'Unknown email fails login');
  assert(
    wrongPassMsg === unknownEmailMsg && wrongPassMsg === 'Invalid email or password.',
    `Identical generic error message for both non-existent user and wrong password: "${wrongPassMsg}"`,
  );

  // 5. Unverified user cannot log in
  console.log('\n--- 5. Unverified Email Prevention ---');
  await mockPrisma.user.create({
    data: {
      bcid: 'BC000002',
      email: 'unverified@bracketchamp.com',
      passwordHash: hashedPassword,
      isEmailVerified: false,
      displayName: 'Unverified Player',
      role: ROLE_PLAYER,
      status: STATUS_ACTIVE,
    },
  });

  let unverifiedBlocked = false;
  try {
    await authService.login({
      email: 'unverified@bracketchamp.com',
      password: rawPassword,
    });
  } catch (err: any) {
    unverifiedBlocked = true;
    assert(
      err.status === 401 && err.message.includes('verify your email'),
      `Unverified account returns verification-required error: "${err.message}"`,
    );
  }
  assert(unverifiedBlocked === true, 'Unverified user cannot log in');

  // 6. Suspended user cannot log in
  console.log('\n--- 6. Suspended User Prevention ---');
  await mockPrisma.user.create({
    data: {
      bcid: 'BC000003',
      email: 'suspended@bracketchamp.com',
      passwordHash: hashedPassword,
      isEmailVerified: true,
      displayName: 'Suspended Player',
      role: ROLE_PLAYER,
      status: STATUS_SUSPENDED,
    },
  });

  let suspendedBlocked = false;
  try {
    await authService.login({
      email: 'suspended@bracketchamp.com',
      password: rawPassword,
    });
  } catch (err: any) {
    suspendedBlocked = true;
    assert(
      err.status === 401 && err.message.includes('suspended or deactivated'),
      `Suspended user rejected with account status error: "${err.message}"`,
    );
  }
  assert(suspendedBlocked === true, 'Suspended user cannot log in');

  // 7. Deleted user cannot log in
  console.log('\n--- 7. Deleted User Prevention ---');
  await mockPrisma.user.create({
    data: {
      bcid: 'BC000004',
      email: 'deleted@bracketchamp.com',
      passwordHash: hashedPassword,
      isEmailVerified: true,
      displayName: 'Deleted Player',
      role: ROLE_PLAYER,
      status: STATUS_DELETED,
    },
  });

  let deletedBlocked = false;
  try {
    await authService.login({
      email: 'deleted@bracketchamp.com',
      password: rawPassword,
    });
  } catch (err: any) {
    deletedBlocked = true;
    assert(
      err.status === 401 && err.message.includes('suspended or deactivated'),
      `Deleted user rejected with account status error: "${err.message}"`,
    );
  }
  assert(deletedBlocked === true, 'Deleted user cannot log in');

  // 8. Firebase-only user cannot use native password login
  console.log('\n--- 8. Firebase User Protection ---');
  await mockPrisma.user.create({
    data: {
      bcid: 'BC000005',
      firebaseUid: 'firebase_social_uid_123',
      email: 'social@bracketchamp.com',
      passwordHash: null,
      isEmailVerified: true,
      displayName: 'Social Player',
      role: ROLE_PLAYER,
      status: STATUS_ACTIVE,
    },
  });

  let firebaseLoginBlocked = false;
  try {
    await authService.login({
      email: 'social@bracketchamp.com',
      password: rawPassword,
    });
  } catch (err: any) {
    firebaseLoginBlocked = true;
    assert(
      err.status === 401 && err.message === 'Invalid email or password.',
      `Firebase-only user rejected with safe generic error: "${err.message}"`,
    );
  }
  assert(firebaseLoginBlocked === true, 'Firebase-only user cannot log in via native password route');

  // Verify Firebase user properties remain unchanged
  const fbUser = mockPrisma.users.find((u) => u.email === 'social@bracketchamp.com');
  assert(fbUser?.firebaseUid === 'firebase_social_uid_123', 'Firebase UID was not modified');
  assert(fbUser?.passwordHash === null, 'Firebase user passwordHash remains null');

  // 9. Successful login updates lastLoginAt
  console.log('\n--- 9. lastLoginAt Update ---');
  const userBeforeLogin = mockPrisma.users.find((u) => u.id === verifiedUser.id);
  const oldLoginTime = userBeforeLogin!.lastLoginAt;
  await new Promise((resolve) => setTimeout(resolve, 50));
  await authService.login({
    email: 'gamer.pro@bracketchamp.com',
    password: rawPassword,
  });
  const userAfterLogin = mockPrisma.users.find((u) => u.id === verifiedUser.id);
  assert(
    userAfterLogin!.lastLoginAt.getTime() > oldLoginTime.getTime(),
    'Successful login updates user lastLoginAt timestamp',
  );

  // 10. Native JWT generation
  console.log('\n--- 10. Native JWT Generation ---');
  assert(
    typeof loginResult.accessToken === 'string' && loginResult.accessToken.startsWith('jwt.'),
    'Valid native JWT access token returned',
  );

  // 11. Password hash is never returned
  console.log('\n--- 11. Password Hash Sanitization ---');
  assert((loginResult as any).password === undefined, 'No password in root response');
  assert((loginResult as any).passwordHash === undefined, 'No passwordHash in root response');
  assert((loginResult.user as any).password === undefined, 'No password in user object');
  assert((loginResult.user as any).passwordHash === undefined, 'No passwordHash in user object');

  // 12. JWT payload does not contain sensitive data
  console.log('\n--- 12. JWT Payload Verification ---');
  const payload = mockJwt.lastSignedPayload;
  assert(payload !== null, 'JWT payload captured');
  assert(payload.sub === verifiedUser.id, 'JWT sub contains user ID');
  assert(payload.email === verifiedUser.email, 'JWT email contains user email');
  assert(payload.role === verifiedUser.role, 'JWT role contains user role');
  assert(payload.bcid === verifiedUser.bcid, 'JWT bcid contains user bcid');
  assert(payload.password === undefined, 'JWT payload does not contain password');
  assert(payload.passwordHash === undefined, 'JWT payload does not contain passwordHash');
  assert(payload.otp === undefined, 'JWT payload does not contain OTP');

  // --- NEW USERNAME LOGIN CAPABILITY TESTS ---

  // 13. Login using canonical `identifier` field with email
  console.log('\n--- 13. Canonical Identifier Login (Email) ---');
  const canonicalEmailLogin = await authService.login({
    identifier: 'gamer.pro@bracketchamp.com',
    password: rawPassword,
  });
  assert(canonicalEmailLogin.message === 'Login successful.', 'Login via canonical identifier (email) succeeds');
  assert(canonicalEmailLogin.user.email === 'gamer.pro@bracketchamp.com', 'Canonical email login returns correct user');

  // 14. Create user with explicit custom username and test username login
  console.log('\n--- 14. Custom Username Login ---');
  const userWithCustomUsername = await mockPrisma.user.create({
    data: {
      bcid: 'BC000006',
      username: 'progamer_99',
      email: 'custom.user@bracketchamp.com',
      passwordHash: hashedPassword,
      isEmailVerified: true,
      displayName: 'Pro Gamer 99',
      role: ROLE_PLAYER,
      status: STATUS_ACTIVE,
    },
  });

  // Login via canonical `identifier` with username
  const usernameLoginResult = await authService.login({
    identifier: 'progamer_99',
    password: rawPassword,
  });
  assert(usernameLoginResult.message === 'Login successful.', 'Login via canonical identifier (username) succeeds');
  assert(usernameLoginResult.user.username === 'progamer_99', 'Returned user includes correct username');
  assert(usernameLoginResult.user.id === userWithCustomUsername.id, 'Resolved to correct user by username');

  // 15. Login via client `username` field (Android app payload compatibility)
  console.log('\n--- 15. Android Client Compatibility (username field) ---');
  const androidLoginResult = await authService.login({
    username: 'progamer_99',
    password: rawPassword,
  });
  assert(androidLoginResult.message === 'Login successful.', 'Login via { username, password } payload succeeds');
  assert(androidLoginResult.user.id === userWithCustomUsername.id, 'Resolved to correct user with username field');

  // 16. Login via legacy `email` field containing username (SaaS input box compatibility)
  console.log('\n--- 16. SaaS Client Compatibility (email field holding username) ---');
  const legacyEmailFieldHoldingUsername = await authService.login({
    email: 'progamer_99',
    password: rawPassword,
  });
  assert(legacyEmailFieldHoldingUsername.message === 'Login successful.', 'Login via { email: "username", password } payload succeeds');
  assert(legacyEmailFieldHoldingUsername.user.id === userWithCustomUsername.id, 'Resolved to correct user when username entered into email field');

  // 17. Case-insensitive username login
  console.log('\n--- 17. Case-Insensitive Username Login ---');
  const caseInsensitiveUsernameLogin = await authService.login({
    identifier: '  ProGAMER_99  ',
    password: rawPassword,
  });
  assert(caseInsensitiveUsernameLogin.message === 'Login successful.', 'Case-insensitive and whitespace-padded username login succeeds');
  assert(caseInsensitiveUsernameLogin.user.id === userWithCustomUsername.id, 'Resolved to correct user regardless of username casing');

  // 18. Default fallback username (bcid lowercase) login for legacy users
  console.log('\n--- 18. Legacy User BCID Username Fallback Login ---');
  // verifiedUser had bcid: 'BC000001', so default username is 'bc000001'
  const bcidUsernameLogin = await authService.login({
    identifier: 'bc000001',
    password: rawPassword,
  });
  assert(bcidUsernameLogin.message === 'Login successful.', 'Legacy user can log in with default lowercased BCID handle');
  assert(bcidUsernameLogin.user.id === verifiedUser.id, 'Resolved legacy user correctly by fallback BCID handle');

  // 19. Non-existent username rejection with safe generic error
  console.log('\n--- 19. Unknown Username Rejection ---');
  let unknownUsernameBlocked = false;
  try {
    await authService.login({
      identifier: 'totally_nonexistent_user',
      password: rawPassword,
    });
  } catch (err: any) {
    unknownUsernameBlocked = true;
    assert(err.status === 401 && err.message === 'Invalid email or password.', 'Unknown username rejected with identical 401 generic error');
  }
  assert(unknownUsernameBlocked === true, 'Unknown username fails authentication');

  // 20. Missing identifier rejection
  console.log('\n--- 20. Missing Identifier Rejection ---');
  let missingIdentifierBlocked = false;
  try {
    await authService.login({
      password: rawPassword,
    } as any);
  } catch (err: any) {
    missingIdentifierBlocked = true;
    assert(err.status === 400 && err.message.includes('required'), 'Missing identifier returns 400 Bad Request');
  }
  assert(missingIdentifierBlocked === true, 'Login without identifier fails validation');

  // 21. Verify JWT payload contains username when present
  console.log('\n--- 21. JWT Username Claim Verification ---');
  await authService.login({
    identifier: 'progamer_99',
    password: rawPassword,
  });
  const userJwtPayload = mockJwt.lastSignedPayload;
  assert(userJwtPayload.username === 'progamer_99', 'JWT payload contains username claim');

  console.log('\n====================================================');
  console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Test run error:', err);
  process.exit(1);
});
