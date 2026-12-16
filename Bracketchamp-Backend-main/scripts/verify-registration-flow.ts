import { AuthService } from '../src/modules/auth/auth.service';
import { UsersService } from '../src/modules/users/users.service';
import { OtpType, Role, Status, User } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const REGISTRATION_TYPE = (OtpType && OtpType.REGISTRATION) ? OtpType.REGISTRATION : ('REGISTRATION' as OtpType);
const ROLE_PLAYER = (Role && Role.PLAYER) ? Role.PLAYER : ('PLAYER' as Role);
const STATUS_ACTIVE = (Status && Status.ACTIVE) ? Status.ACTIVE : ('ACTIVE' as Status);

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
      // Unique constraints check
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
        id: `user-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        firebaseUid: args.data.firebaseUid ?? null,
        bcid: args.data.bcid ?? null,
        username: args.data.username ?? null,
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
      Object.assign(user, args.data);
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
  async signAsync(payload: any) {
    return `jwt.${Buffer.from(JSON.stringify(payload)).toString('base64')}.sig`;
  }
  async verifyAsync(token: string) {
    return { sub: 'mock-user' };
  }
}

async function runTests() {
  console.log('====================================================');
  console.log('STARTING NATIVE REGISTRATION FLOW TEST SUITE');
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

  // 1. Valid registration succeeds with required username
  console.log('\n--- 1. Valid Registration ---');
  const regResult = await authService.register({
    email: 'Champion@BracketChamp.com ',
    username: 'tournament_king',
    password: 'SuperSecretPassword123!',
    displayName: 'Tournament King',
    phoneNumber: '+19876543210',
  });

  assert(regResult.user !== undefined && regResult.user.id !== undefined, 'Valid registration succeeds');
  assert(regResult.user.email === 'champion@bracketchamp.com', 'Email is normalized (trimmed, lowercased)');
  assert(regResult.user.username === 'tournament_king', 'Username is set and preserved');
  assert(regResult.user.displayName === 'Tournament King', 'Display name is preserved');
  assert(regResult.user.phoneNumber === '+19876543210', 'Phone number is preserved');

  // 2. Password is stored only as bcrypt hash
  console.log('\n--- 2. Password Hashing Security ---');
  const createdDbUser = mockPrisma.users.find((u) => u.email === 'champion@bracketchamp.com');
  assert(createdDbUser !== undefined, 'User is stored in database');
  assert(
    createdDbUser?.passwordHash !== null &&
      (createdDbUser?.passwordHash?.startsWith('$2b$') || createdDbUser?.passwordHash?.startsWith('$2a$')),
    'Password is stored strictly as a bcrypt hash ($2b$...)',
  );
  assert(createdDbUser?.passwordHash !== 'SuperSecretPassword123!', 'Plaintext password is NEVER stored in database');
  const passMatches = await bcrypt.compare('SuperSecretPassword123!', createdDbUser!.passwordHash!);
  assert(passMatches === true, 'Stored bcrypt hash verifies against original password');

  // 3. Firebase UID Independence
  console.log('\n--- 3. Firebase UID Independence ---');
  assert(createdDbUser?.firebaseUid === null, 'firebaseUid remains null for native user');

  // 4. Initial Verification Status
  console.log('\n--- 4. Initial Verification Status ---');
  assert(createdDbUser?.isEmailVerified === false, 'isEmailVerified starts false');
  assert(regResult.user.isEmailVerified === false, 'Sanitized response reflects isEmailVerified = false');

  // 5. BCID Decoupling - New users have bcid = null
  console.log('\n--- 5. BCID Decoupling (bcid = null) ---');
  assert(regResult.user.bcid === null, 'New registered user response has bcid = null');
  assert(createdDbUser?.bcid === null, 'New registered user database record has bcid = null');

  // 6. REGISTRATION OTP is created
  console.log('\n--- 6. REGISTRATION OTP Creation ---');
  const storedOtp = mockPrisma.otps.find((o) => o.email === 'champion@bracketchamp.com');
  assert(storedOtp !== undefined, 'REGISTRATION OTP record is created in database');
  assert(storedOtp?.type === REGISTRATION_TYPE, 'OTP type is REGISTRATION');
  assert(storedOtp?.consumed === false, 'OTP starts unconsumed');
  assert(storedOtp?.otpHash.startsWith('$2b$'), 'OTP is stored as bcrypt hash in database');

  // 7. Development response contains devOtp
  console.log('\n--- 7. Development Response devOtp ---');
  assert(
    typeof regResult.devOtp === 'string' && regResult.devOtp.length === 6,
    `Development response contains 6-digit devOtp (${regResult.devOtp})`,
  );

  // 8. Production response does not contain devOtp
  console.log('\n--- 8. Production Response Safety ---');
  mockConfig.setEnv('production');
  process.env.NODE_ENV = 'production';

  const prodRegResult = await authService.register({
    email: 'player2@bracketchamp.com',
    username: 'player_two',
    password: 'AnotherSecurePassword456!',
    displayName: 'Player Two',
  });

  assert(prodRegResult.devOtp === undefined, 'Production response does NOT contain devOtp');
  assert(prodRegResult.user.email === 'player2@bracketchamp.com', 'Production user is registered properly');
  assert(prodRegResult.user.bcid === null, 'Production user also has bcid = null');
  const prodStoredOtp = mockPrisma.otps.find((o) => o.email === 'player2@bracketchamp.com');
  assert(prodStoredOtp?.otpHash.startsWith('$2b$'), 'Production OTP hash is stored in DB');

  // 9. Duplicate email and duplicate username prevention
  console.log('\n--- 9. Duplicate Email and Username Prevention ---');
  let duplicateBlocked = false;
  try {
    await authService.register({
      email: 'champion@bracketchamp.com',
      username: 'unique_user_xyz',
      password: 'SomeOtherPassword999!',
    });
  } catch (err: any) {
    duplicateBlocked = true;
    assert(err.status === 409 || err.message.includes('already exists'), `Duplicate email rejected: ${err.message}`);
  }
  assert(duplicateBlocked === true, 'Duplicate native registration email is rejected');

  let duplicateUsernameBlocked = false;
  try {
    await authService.register({
      email: 'brand_new_email@bracketchamp.com',
      username: 'TOURNAMENT_KING', // case-insensitive collision
      password: 'SomeOtherPassword999!',
    });
  } catch (err: any) {
    duplicateUsernameBlocked = true;
    assert(err.status === 409 || err.message.includes('already exists'), `Duplicate username rejected: ${err.message}`);
  }
  assert(duplicateUsernameBlocked === true, 'Duplicate username is rejected case-insensitively');

  let missingUsernameBlocked = false;
  try {
    await authService.register({
      email: 'no_username@bracketchamp.com',
      username: '',
      password: 'SomeOtherPassword999!',
    });
  } catch (err: any) {
    missingUsernameBlocked = true;
    assert(err.status === 400 || err.message.includes('required'), `Missing username rejected: ${err.message}`);
  }
  assert(missingUsernameBlocked === true, 'Registration without username is rejected');

  // 10. Existing Firebase user with same email is not duplicated or overwritten
  console.log('\n--- 10. Existing Firebase User Protection ---');
  // Seed a Firebase user
  mockPrisma.users.push({
    id: 'firebase-user-uuid-123',
    firebaseUid: 'firebase_auth_uid_xyz',
    bcid: 'BC999',
    email: 'existing.firebase@bracketchamp.com',
    passwordHash: null,
    isEmailVerified: true,
    displayName: 'Firebase Gamer',
    photoUrl: 'https://example.com/pic.jpg',
    phoneNumber: null,
    role: ROLE_PLAYER,
    status: STATUS_ACTIVE,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastLoginAt: new Date(),
  });

  let fbDuplicateBlocked = false;
  try {
    await authService.register({
      email: 'existing.firebase@bracketchamp.com',
      password: 'AttemptOverwritePass!',
    });
  } catch (err: any) {
    fbDuplicateBlocked = true;
    assert(err.status === 409 || err.message.includes('already exists'), `Firebase duplicate attempt rejected: ${err.message}`);
  }
  assert(fbDuplicateBlocked === true, 'Registration with email matching existing Firebase user is rejected');

  // Ensure Firebase user was not modified
  const fbUser = mockPrisma.users.find((u) => u.firebaseUid === 'firebase_auth_uid_xyz');
  assert(fbUser?.passwordHash === null, 'Existing Firebase user passwordHash was NOT overwritten');
  assert(fbUser?.firebaseUid === 'firebase_auth_uid_xyz', 'Existing Firebase user UID was NOT overwritten');

  // 11. Password/hash are never returned
  console.log('\n--- 11. Response Sanitization ---');
  assert((regResult as any).password === undefined, 'Plaintext password is not in root response');
  assert((regResult as any).passwordHash === undefined, 'Password hash is not in root response');
  assert((regResult.user as any).password === undefined, 'Plaintext password is not in user object');
  assert((regResult.user as any).passwordHash === undefined, 'Password hash is not in user object');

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
