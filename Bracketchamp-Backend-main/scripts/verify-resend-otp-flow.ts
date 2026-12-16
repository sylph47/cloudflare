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
  console.log('STARTING RESEND REGISTRATION OTP TEST SUITE');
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

  // Register an initial user
  const regResult = await authService.register({
    email: 'resend.player@bracketchamp.com',
    password: 'Password123!',
    displayName: 'Resend Player',
  });
  const firstOtp = regResult.devOtp!;
  assert(firstOtp !== undefined, 'Initial registration generated first OTP');

  // 1. Unverified native user can request a new OTP
  console.log('\n--- 1. Unverified User OTP Resend (Cooldown Handling) ---');
  // Make the first OTP older than 30 seconds to bypass cooldown
  const firstOtpRecord = mockPrisma.otps.find((o) => o.email === 'resend.player@bracketchamp.com')!;
  firstOtpRecord.createdAt = new Date(Date.now() - 35000); // 35 seconds ago

  const resendResult = await authService.resendRegistrationOtp({
    email: 'resend.player@bracketchamp.com',
  });

  assert(resendResult.message === 'Verification code sent successfully.', 'Resend request succeeded');
  assert(resendResult.devOtp !== undefined, 'New devOtp is returned in development');
  const secondOtp = resendResult.devOtp!;

  // 2. New OTP is generated
  console.log('\n--- 2. New OTP Generated ---');
  assert(typeof secondOtp === 'string' && /^\d{6}$/.test(secondOtp), 'New OTP is a 6-digit numeric string');

  // 3. Previous OTP becomes unusable (consumed: true)
  console.log('\n--- 3. Invalidation of Previous OTP ---');
  assert(firstOtpRecord.consumed === true, 'Previous OTP record was marked consumed');

  // Attempting to verify the old OTP should now fail
  let oldOtpVerifyFailed = false;
  try {
    await authService.verifyRegistrationOtp({
      email: 'resend.player@bracketchamp.com',
      otp: firstOtp,
    });
  } catch (err: any) {
    oldOtpVerifyFailed = true;
    assert(err.status === 400, `Old OTP verification rejected: ${err.message}`);
  }
  assert(oldOtpVerifyFailed === true, 'Previous OTP cannot be verified after resend');

  // 4. New OTP stored only as bcrypt hash
  console.log('\n--- 4. New OTP Stored as Bcrypt Hash ---');
  const activeOtpRecord = mockPrisma.otps.find((o) => o.email === 'resend.player@bracketchamp.com' && !o.consumed)!;
  assert(activeOtpRecord !== undefined, 'Active OTP record exists');
  assert(activeOtpRecord.otpHash.startsWith('$2b$'), 'New OTP is stored strictly as a bcrypt hash ($2b$...)');
  assert(!JSON.stringify(activeOtpRecord).includes(secondOtp), 'Plaintext new OTP is never stored in DB record');

  // 5. New OTP expires after 10 minutes
  console.log('\n--- 5. 10-Minute Expiration ---');
  const diffMs = activeOtpRecord.expiresAt.getTime() - activeOtpRecord.createdAt.getTime();
  assert(Math.abs(diffMs - 10 * 60 * 1000) < 2000, 'New OTP expiration is set to 10 minutes');

  // 6. 30-Second cooldown is enforced
  console.log('\n--- 6. 30-Second Cooldown Enforcement ---');
  let cooldownBlocked = false;
  let cooldownMsg = '';
  try {
    await authService.resendRegistrationOtp({
      email: 'resend.player@bracketchamp.com',
    });
  } catch (err: any) {
    cooldownBlocked = true;
    cooldownMsg = err.message;
    assert(err.status === 400, `Immediate resend rejected: ${err.message}`);
  }
  assert(cooldownBlocked === true, 'Immediate resend within 30 seconds is blocked');
  assert(cooldownMsg.includes('wait 30 seconds'), 'Cooldown message informs user to wait 30 seconds');

  // 7. Verified user cannot request registration OTP
  console.log('\n--- 7. Verified User Rejection ---');
  // First verify this user with the new second OTP
  await authService.verifyRegistrationOtp({
    email: 'resend.player@bracketchamp.com',
    otp: secondOtp,
  });

  let verifiedUserResendBlocked = false;
  try {
    await authService.resendRegistrationOtp({
      email: 'resend.player@bracketchamp.com',
    });
  } catch (err: any) {
    verifiedUserResendBlocked = true;
    assert(
      err.status === 400 && err.message.includes('already verified'),
      `Verified user rejected: "${err.message}"`,
    );
  }
  assert(verifiedUserResendBlocked === true, 'Verified user cannot request registration OTP');

  // 8. Unknown email handled safely
  console.log('\n--- 8. Unknown Email Safety ---');
  let unknownEmailBlocked = false;
  try {
    await authService.resendRegistrationOtp({
      email: 'ghost@bracketchamp.com',
    });
  } catch (err: any) {
    unknownEmailBlocked = true;
    assert(err.status === 400, `Unknown email safely rejected: ${err.message}`);
  }
  assert(unknownEmailBlocked === true, 'Unknown email rejected with BadRequestException');

  // 9. PASSWORD_RESET cannot be requested through this endpoint
  console.log('\n--- 9. Cross-type Prevention ---');
  // Register an unverified user
  await authService.register({
    email: 'player2@bracketchamp.com',
    password: 'Password123!',
    displayName: 'Player 2',
  });
  // Fast forward createdAt
  mockPrisma.otps.find((o) => o.email === 'player2@bracketchamp.com')!.createdAt = new Date(Date.now() - 35000);

  let invalidTypeBlocked = false;
  try {
    await authService.resendRegistrationOtp({
      email: 'player2@bracketchamp.com',
      type: PASSWORD_RESET_TYPE,
    });
  } catch (err: any) {
    invalidTypeBlocked = true;
    assert(
      err.status === 400 && err.message.includes('Invalid OTP type'),
      `PASSWORD_RESET type rejected: ${err.message}`,
    );
  }
  assert(invalidTypeBlocked === true, 'PASSWORD_RESET type is blocked on resend-otp endpoint');

  // 10. Development response contains devOtp
  console.log('\n--- 10. Development Response devOtp ---');
  assert(resendResult.devOtp !== undefined, 'Development response contains devOtp property');

  // 11. Production response does not contain devOtp
  console.log('\n--- 11. Production Response Safety ---');
  mockConfig.setEnv('production');
  const prodResend = await authService.resendRegistrationOtp({
    email: 'player2@bracketchamp.com',
  });
  assert(prodResend.message === 'Verification code sent successfully.', 'Production resend succeeds');
  assert(prodResend.devOtp === undefined, 'Production response does NOT contain devOtp');
  assert(!('password' in prodResend), 'No password in response');
  assert(!('passwordHash' in prodResend), 'No passwordHash in response');
  assert(!('otpHash' in prodResend), 'No otpHash in response');

  // 12. Firebase user records remain unchanged
  console.log('\n--- 12. Firebase User Compatibility ---');
  await mockPrisma.user.create({
    data: {
      bcid: 'BC000099',
      firebaseUid: 'firebase_unverified_player',
      email: 'firebase.player@bracketchamp.com',
      passwordHash: null,
      isEmailVerified: false,
      displayName: 'Firebase Player',
      role: ROLE_PLAYER,
      status: STATUS_ACTIVE,
    },
  });

  const fbResend = await authService.resendRegistrationOtp({
    email: 'firebase.player@bracketchamp.com',
  });
  assert(fbResend.message === 'Verification code sent successfully.', 'Resend for unverified Firebase user succeeds');
  const fbUserAfter = mockPrisma.users.find((u) => u.email === 'firebase.player@bracketchamp.com');
  assert(fbUserAfter?.firebaseUid === 'firebase_unverified_player', 'Firebase UID remains unchanged');
  assert(fbUserAfter?.passwordHash === null, 'Firebase passwordHash remains null');
  assert(fbUserAfter?.bcid === 'BC000099', 'BCID remains unchanged');
  assert(mockPrisma.users.filter((u) => u.email === 'firebase.player@bracketchamp.com').length === 1, 'No duplicate account created');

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
