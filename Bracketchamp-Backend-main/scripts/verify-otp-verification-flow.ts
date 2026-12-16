import { AuthService } from '../src/modules/auth/auth.service';
import { UsersService } from '../src/modules/users/users.service';
import { OtpType, Role, Status, User } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const REGISTRATION_TYPE = (OtpType && OtpType.REGISTRATION) ? OtpType.REGISTRATION : ('REGISTRATION' as OtpType);
const PASSWORD_RESET_TYPE = (OtpType && OtpType.PASSWORD_RESET) ? OtpType.PASSWORD_RESET : ('PASSWORD_RESET' as OtpType);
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

  user = {
    findFirst: async (args?: { where?: any; orderBy?: any; select?: any }) => {
      let filtered = [...this.users];
      if (args?.where) {
        filtered = filtered.filter((u) => {
          if (args.where.email?.equals) {
            if (u.email.toLowerCase() !== args.where.email.equals.toLowerCase()) return false;
          }
          if (args.where.email && typeof args.where.email === 'string') {
            if (u.email.toLowerCase() !== args.where.email.toLowerCase()) return false;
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
  async signAsync(payload: any) {
    return `jwt.${Buffer.from(JSON.stringify(payload)).toString('base64')}.mock_sig`;
  }
  async verifyAsync(token: string) {
    return { sub: 'mock-user' };
  }
}

async function runTests() {
  console.log('====================================================');
  console.log('STARTING REGISTRATION OTP VERIFICATION TEST SUITE');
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

  // Set up a registered user with OTP
  const regResult = await authService.register({
    email: 'verify.test@bracketchamp.com',
    password: 'Password123!',
    displayName: 'Verification Tester',
  });

  const otpCode = regResult.devOtp!;
  assert(typeof otpCode === 'string' && otpCode.length === 6, 'Registration succeeded and devOtp obtained');

  // 1. Correct registration OTP verifies successfully
  console.log('\n--- 1. Correct OTP Verification ---');
  const verifyResult = await authService.verifyRegistrationOtp({
    email: 'verify.test@bracketchamp.com',
    otp: otpCode,
  });

  assert(verifyResult !== undefined && verifyResult.message.includes('successfully'), 'Correct OTP verifies successfully');

  // 2. User becomes isEmailVerified=true
  console.log('\n--- 2. isEmailVerified Status Update ---');
  const dbUser = mockPrisma.users.find((u) => u.email === 'verify.test@bracketchamp.com');
  assert(dbUser?.isEmailVerified === true, 'User record in DB updated with isEmailVerified = true');
  assert(verifyResult.user.isEmailVerified === true, 'Returned sanitized user reflects isEmailVerified = true');

  // 3. OTP becomes consumed
  console.log('\n--- 3. OTP Consumed Status ---');
  const dbOtp = mockPrisma.otps.find((o) => o.email === 'verify.test@bracketchamp.com');
  assert(dbOtp?.consumed === true, 'OTP is marked consumed in database');

  // 4. Native JWT is returned
  console.log('\n--- 4. Native JWT Generation ---');
  assert(typeof verifyResult.accessToken === 'string' && verifyResult.accessToken.startsWith('jwt.'), 'Native JWT access token returned');

  // 5. Returned user is sanitized
  console.log('\n--- 5. User Sanitization ---');
  assert((verifyResult as any).password === undefined, 'No password in root response');
  assert((verifyResult as any).passwordHash === undefined, 'No passwordHash in root response');
  assert((verifyResult.user as any).password === undefined, 'No password in user object');
  assert((verifyResult.user as any).passwordHash === undefined, 'No passwordHash in user object');
  assert((verifyResult as any).otp === undefined, 'No OTP code in response');
  assert(verifyResult.user.bcid === dbUser?.bcid, 'User BCID matches');
  assert(verifyResult.user.email === 'verify.test@bracketchamp.com', 'User email matches');

  // 6. Consumed OTP cannot be reused
  console.log('\n--- 6. Consumed OTP Replay Prevention ---');
  let replayBlocked = false;
  try {
    await authService.verifyRegistrationOtp({
      email: 'verify.test@bracketchamp.com',
      otp: otpCode,
    });
  } catch (err: any) {
    replayBlocked = true;
    assert(err.status === 400 || err.message.includes('Invalid or expired'), `Replay attempt rejected: ${err.message}`);
  }
  assert(replayBlocked === true, 'Consumed OTP cannot be reused');

  // 7. Incorrect OTP fails
  console.log('\n--- 7. Incorrect OTP Rejection ---');
  // Create another user
  const regUser2 = await authService.register({
    email: 'user2@bracketchamp.com',
    password: 'Password123!',
  });
  let wrongCodeBlocked = false;
  try {
    await authService.verifyRegistrationOtp({
      email: 'user2@bracketchamp.com',
      otp: '000000',
    });
  } catch (err: any) {
    wrongCodeBlocked = true;
    assert(err.status === 400 || err.message.includes('Invalid or expired'), `Incorrect OTP rejected: ${err.message}`);
  }
  assert(wrongCodeBlocked === true, 'Incorrect OTP code fails verification');

  // 8. Expired OTP fails
  console.log('\n--- 8. Expired OTP Rejection ---');
  const user2Otp = mockPrisma.otps.find((o) => o.email === 'user2@bracketchamp.com');
  user2Otp!.expiresAt = new Date(Date.now() - 5000); // Set to past

  let expiredBlocked = false;
  try {
    await authService.verifyRegistrationOtp({
      email: 'user2@bracketchamp.com',
      otp: regUser2.devOtp!,
    });
  } catch (err: any) {
    expiredBlocked = true;
    assert(err.status === 400 || err.message.includes('Invalid or expired'), `Expired OTP rejected: ${err.message}`);
  }
  assert(expiredBlocked === true, 'Expired OTP fails verification');

  // 9. PASSWORD_RESET OTP cannot be used for registration verification
  console.log('\n--- 9. Cross-type OTP Protection ---');
  // Create another user and an OTP with PASSWORD_RESET type
  const regUser3 = await authService.register({
    email: 'user3@bracketchamp.com',
    password: 'Password123!',
  });
  // Advance time and create PASSWORD_RESET OTP
  const lastOtp = mockPrisma.otps[mockPrisma.otps.length - 1];
  lastOtp.createdAt = new Date(Date.now() - 35000);
  const resetOtpResult = await authService.createOtp('user3@bracketchamp.com', PASSWORD_RESET_TYPE);

  let crossTypeBlocked = false;
  try {
    await authService.verifyRegistrationOtp({
      email: 'user3@bracketchamp.com',
      otp: resetOtpResult.devOtp!,
      type: PASSWORD_RESET_TYPE,
    });
  } catch (err: any) {
    crossTypeBlocked = true;
    assert(err.status === 400 && err.message.includes('Invalid OTP type'), `PASSWORD_RESET type rejected: ${err.message}`);
  }
  assert(crossTypeBlocked === true, 'PASSWORD_RESET OTP cannot be verified via registration verification');

  // 10. Unknown email fails safely
  console.log('\n--- 10. Unknown Email Safety ---');
  let unknownEmailBlocked = false;
  try {
    await authService.verifyRegistrationOtp({
      email: 'nonexistent.user@bracketchamp.com',
      otp: '123456',
    });
  } catch (err: any) {
    unknownEmailBlocked = true;
    assert(err.status === 400, `Unknown email rejected with safe 400: ${err.message}`);
  }
  assert(unknownEmailBlocked === true, 'Unknown email fails safely with 400 BadRequestException');

  // 11. Firebase users are not modified
  console.log('\n--- 11. Firebase Compatibility ---');
  mockPrisma.users.push({
    id: 'firebase-user-999',
    firebaseUid: 'firebase_auth_uid_stable',
    bcid: 'BC8888',
    email: 'firebase.user@bracketchamp.com',
    passwordHash: null,
    isEmailVerified: true,
    displayName: 'Firebase Champion',
    photoUrl: 'https://example.com/avatar.jpg',
    phoneNumber: null,
    role: ROLE_PLAYER,
    status: STATUS_ACTIVE,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastLoginAt: new Date(),
  });

  const fbUserBefore = mockPrisma.users.find((u) => u.firebaseUid === 'firebase_auth_uid_stable');
  let fbVerifyBlocked = false;
  try {
    await authService.verifyRegistrationOtp({
      email: 'firebase.user@bracketchamp.com',
      otp: '999999',
    });
  } catch (err: any) {
    fbVerifyBlocked = true;
  }
  assert(fbVerifyBlocked === true, 'Verification attempt on Firebase user without OTP fails');
  const fbUserAfter = mockPrisma.users.find((u) => u.firebaseUid === 'firebase_auth_uid_stable');
  assert(fbUserAfter?.firebaseUid === 'firebase_auth_uid_stable', 'Firebase UID remains intact');
  assert(fbUserAfter?.passwordHash === null, 'Firebase passwordHash remains null');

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
