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
  console.log('STARTING NATIVE FORGOT PASSWORD TEST SUITE');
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

  // Create a verified native user with password
  const hashedPassword = await bcrypt.hash('SecurePassword123!', 10);
  await mockPrisma.user.create({
    data: {
      bcid: 'BC000001',
      email: 'native.champion@bracketchamp.com',
      passwordHash: hashedPassword,
      isEmailVerified: true,
      displayName: 'Native Champion',
      role: ROLE_PLAYER,
      status: STATUS_ACTIVE,
    },
  });

  // 1. Existing native account receives PASSWORD_RESET OTP
  console.log('\n--- 1. Native Account Forgot Password Request ---');
  const forgotResult = await authService.forgotPassword({
    email: 'native.champion@bracketchamp.com',
  });

  assert(
    forgotResult.message === 'If an account exists for this email, a password reset code has been generated.',
    'Generic confirmation message returned',
  );
  assert(forgotResult.devOtp !== undefined, 'devOtp returned in development mode');
  const firstResetOtp = forgotResult.devOtp!;

  // 2. OTP is six numeric digits
  console.log('\n--- 2. Six-Digit Numeric OTP ---');
  assert(typeof firstResetOtp === 'string' && /^\d{6}$/.test(firstResetOtp), 'Reset OTP is a 6-digit numeric string');

  // 3. OTP is stored only as bcrypt hash
  console.log('\n--- 3. Bcrypt Hash Storage ---');
  const resetOtpRecord = mockPrisma.otps.find(
    (o) => o.email === 'native.champion@bracketchamp.com' && o.type === PASSWORD_RESET_TYPE,
  );
  assert(resetOtpRecord !== undefined, 'PASSWORD_RESET OTP record exists in DB');
  assert(resetOtpRecord?.otpHash.startsWith('$2b$'), 'OTP is stored strictly as a bcrypt hash');
  assert(!JSON.stringify(resetOtpRecord).includes(firstResetOtp), 'Raw OTP is never persisted in database');

  // 4. OTP has 10-minute expiry
  console.log('\n--- 4. 10-Minute Expiry ---');
  const diffMs = resetOtpRecord!.expiresAt.getTime() - resetOtpRecord!.createdAt.getTime();
  assert(Math.abs(diffMs - 10 * 60 * 1000) < 2000, 'OTP expiry is set to 10 minutes');

  // 5. 30-Second cooldown works
  console.log('\n--- 5. 30-Second Cooldown Enforcement ---');
  let cooldownBlocked = false;
  try {
    await authService.forgotPassword({
      email: 'native.champion@bracketchamp.com',
    });
  } catch (err: any) {
    cooldownBlocked = true;
    assert(err.status === 400 && err.message.includes('wait 30 seconds'), `Cooldown active: ${err.message}`);
  }
  assert(cooldownBlocked === true, 'Rapid forgot-password request within 30 seconds is blocked');

  // 6. Previous reset OTP is invalidated upon new OTP request
  console.log('\n--- 6. Invalidation of Previous Reset OTP ---');
  // Age the previous record by 35 seconds to bypass cooldown
  resetOtpRecord!.createdAt = new Date(Date.now() - 35000);

  const secondForgotResult = await authService.forgotPassword({
    email: 'native.champion@bracketchamp.com',
  });
  assert(resetOtpRecord!.consumed === true, 'Previous PASSWORD_RESET OTP record is marked consumed');
  assert(secondForgotResult.devOtp !== undefined, 'New devOtp issued on subsequent request');
  assert(secondForgotResult.devOtp !== firstResetOtp, 'New OTP code is uniquely generated');

  // 7. Nonexistent email gets the same generic response
  console.log('\n--- 7. Nonexistent Email Enumeration Protection ---');
  const nonexistentResult = await authService.forgotPassword({
    email: 'does.not.exist@bracketchamp.com',
  });
  assert(
    nonexistentResult.message === 'If an account exists for this email, a password reset code has been generated.',
    'Nonexistent email receives identical generic message',
  );
  assert(nonexistentResult.devOtp === undefined, 'No devOtp returned for non-existent email');
  assert(nonexistentResult.expiresAt === undefined, 'No expiresAt returned for non-existent email');

  // Ensure no OTP record was written for non-existent email
  const ghostOtp = mockPrisma.otps.find((o) => o.email === 'does.not.exist@bracketchamp.com');
  assert(ghostOtp === undefined, 'No database OTP record created for nonexistent email');

  // 8. Firebase-only account does not get a native password created or modified
  console.log('\n--- 8. Firebase-only User Protection ---');
  await mockPrisma.user.create({
    data: {
      bcid: 'BC000088',
      firebaseUid: 'firebase_google_sso_uid',
      email: 'social.gamer@bracketchamp.com',
      passwordHash: null,
      isEmailVerified: true,
      displayName: 'Social Gamer',
      role: ROLE_PLAYER,
      status: STATUS_ACTIVE,
    },
  });

  const fbForgotResult = await authService.forgotPassword({
    email: 'social.gamer@bracketchamp.com',
  });
  assert(
    fbForgotResult.message === 'If an account exists for this email, a password reset code has been generated.',
    'Firebase user receives identical generic response',
  );
  assert(fbForgotResult.devOtp === undefined, 'No devOtp returned for Firebase-only user');

  const fbUser = mockPrisma.users.find((u) => u.email === 'social.gamer@bracketchamp.com');
  assert(fbUser?.passwordHash === null, 'No password or passwordHash created for Firebase user');
  assert(fbUser?.firebaseUid === 'firebase_google_sso_uid', 'Firebase UID remains unchanged');
  assert(fbUser?.bcid === 'BC000088', 'BCID remains unchanged');

  const fbOtp = mockPrisma.otps.find((o) => o.email === 'social.gamer@bracketchamp.com');
  assert(fbOtp === undefined, 'No OTP generated for Firebase-only user');

  // 9. Production response does not contain devOtp
  console.log('\n--- 9. Production Safety ---');
  mockConfig.setEnv('production');
  // Age previous OTP to bypass cooldown
  const activeOtp = mockPrisma.otps.find(
    (o) => o.email === 'native.champion@bracketchamp.com' && !o.consumed,
  )!;
  activeOtp.createdAt = new Date(Date.now() - 35000);

  const prodResult = await authService.forgotPassword({
    email: 'native.champion@bracketchamp.com',
  });
  assert(prodResult.devOtp === undefined, 'Production response does NOT contain devOtp');
  assert(
    prodResult.message === 'If an account exists for this email, a password reset code has been generated.',
    'Production returns clean generic message',
  );
  assert(!('password' in prodResult), 'No password in response');
  assert(!('passwordHash' in prodResult), 'No passwordHash in response');
  assert(!('otpHash' in prodResult), 'No otpHash in response');

  // 10. REGISTRATION OTP is not created by this endpoint
  console.log('\n--- 10. OTP Type Validation ---');
  const allChampionOtps = mockPrisma.otps.filter((o) => o.email === 'native.champion@bracketchamp.com');
  const registrationOtps = allChampionOtps.filter((o) => o.type === REGISTRATION_TYPE);
  const resetOtps = allChampionOtps.filter((o) => o.type === PASSWORD_RESET_TYPE);
  assert(registrationOtps.length === 0, 'Zero REGISTRATION OTPs created by forgot-password');
  assert(resetOtps.length > 0, 'All created OTPs have type PASSWORD_RESET');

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
