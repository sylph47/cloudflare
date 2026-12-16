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
  console.log('STARTING NATIVE RESET PASSWORD TEST SUITE');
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

  // Set up a verified native user with initial password
  const oldPassword = 'OldInitialPassword123!';
  const initialPasswordHash = await bcrypt.hash(oldPassword, 10);
  const user = await mockPrisma.user.create({
    data: {
      bcid: 'BC000001',
      email: 'reset.player@bracketchamp.com',
      passwordHash: initialPasswordHash,
      isEmailVerified: true,
      displayName: 'Reset Player',
      role: ROLE_PLAYER,
      status: STATUS_ACTIVE,
    },
  });

  // Verify that user can initially log in with old password
  const initialLogin = await authService.login({
    email: 'reset.player@bracketchamp.com',
    password: oldPassword,
  });
  assert(initialLogin.accessToken !== undefined, 'User can initially log in with old password');

  // Request password reset OTP
  const forgotResult = await authService.forgotPassword({
    email: 'reset.player@bracketchamp.com',
  });
  const resetOtp = forgotResult.devOtp!;
  assert(resetOtp !== undefined, 'PASSWORD_RESET OTP generated in development');

  // 1. Valid PASSWORD_RESET OTP resets password successfully
  console.log('\n--- 1. Successful Password Reset ---');
  const newPassword = 'BrandNewSecurePassword456!';
  const resetResult = await authService.resetPassword({
    email: 'reset.player@bracketchamp.com',
    otp: resetOtp,
    newPassword,
  });

  assert(
    resetResult.message === 'Password has been reset successfully. You may now log in with your new password.',
    'Password reset success response returned',
  );

  // 2. New password is stored as bcrypt hash
  console.log('\n--- 2. New Password Hashing Verification ---');
  const updatedUser = mockPrisma.users.find((u) => u.id === user.id)!;
  assert(updatedUser.passwordHash !== initialPasswordHash, 'Password hash in DB changed from old hash');
  assert(updatedUser.passwordHash!.startsWith('$2b$'), 'New password is stored strictly as bcrypt hash');
  assert(await bcrypt.compare(newPassword, updatedUser.passwordHash!), 'Bcrypt verifies against new password');
  assert(!JSON.stringify(updatedUser).includes(newPassword), 'Plaintext new password is not in user record');

  // 3. Old password no longer works
  console.log('\n--- 3. Old Password Rejection ---');
  let oldLoginFailed = false;
  try {
    await authService.login({
      email: 'reset.player@bracketchamp.com',
      password: oldPassword,
    });
  } catch (err: any) {
    oldLoginFailed = true;
    assert(err.status === 401, `Old password rejected: ${err.message}`);
  }
  assert(oldLoginFailed === true, 'Old password fails authentication');

  // 4. New password works through login
  console.log('\n--- 4. New Password Login Verification ---');
  const newLogin = await authService.login({
    email: 'reset.player@bracketchamp.com',
    password: newPassword,
  });
  assert(newLogin.accessToken !== undefined, 'User successfully logs in with new password');
  assert(newLogin.user.email === 'reset.player@bracketchamp.com', 'Login returned correct user profile');

  // 5. OTP is consumed after successful reset
  console.log('\n--- 5. OTP Marked Consumed ---');
  const consumedOtpRecord = mockPrisma.otps.find((o) => o.email === 'reset.player@bracketchamp.com')!;
  assert(consumedOtpRecord.consumed === true, 'OTP record marked consumed: true');

  // 6. Consumed OTP cannot be reused
  console.log('\n--- 6. Replay Attack Prevention (Consumed OTP) ---');
  let reuseFailed = false;
  try {
    await authService.resetPassword({
      email: 'reset.player@bracketchamp.com',
      otp: resetOtp,
      newPassword: 'AnotherPassword789!',
    });
  } catch (err: any) {
    reuseFailed = true;
    assert(err.status === 400 && err.message.includes('Invalid or expired'), `Consumed OTP rejected: ${err.message}`);
  }
  assert(reuseFailed === true, 'Consumed OTP cannot be reused to reset password');

  // 7. Expired OTP fails
  console.log('\n--- 7. Expired OTP Rejection ---');
  // Age previous record and issue a new OTP
  consumedOtpRecord.createdAt = new Date(Date.now() - 35000);
  const forgotExpired = await authService.forgotPassword({
    email: 'reset.player@bracketchamp.com',
  });
  const expiredOtp = forgotExpired.devOtp!;
  const expiredRecord = mockPrisma.otps.find((o) => o.email === 'reset.player@bracketchamp.com' && !o.consumed)!;
  // Manually expire it
  expiredRecord.expiresAt = new Date(Date.now() - 1000);

  let expiredFailed = false;
  try {
    await authService.resetPassword({
      email: 'reset.player@bracketchamp.com',
      otp: expiredOtp,
      newPassword: 'ExpiredPassword789!',
    });
  } catch (err: any) {
    expiredFailed = true;
    assert(err.status === 400, `Expired OTP rejected: ${err.message}`);
  }
  assert(expiredFailed === true, 'Expired OTP is rejected');

  // 8. Incorrect OTP fails
  console.log('\n--- 8. Incorrect OTP Code Rejection ---');
  // Age previous record and issue a fresh OTP
  expiredRecord.createdAt = new Date(Date.now() - 35000);
  const forgotFresh = await authService.forgotPassword({
    email: 'reset.player@bracketchamp.com',
  });
  const validOtp = forgotFresh.devOtp!;

  let wrongOtpFailed = false;
  try {
    await authService.resetPassword({
      email: 'reset.player@bracketchamp.com',
      otp: '000000', // Incorrect OTP
      newPassword: 'WrongOtpPassword789!',
    });
  } catch (err: any) {
    wrongOtpFailed = true;
    assert(err.status === 400, `Wrong OTP rejected: ${err.message}`);
  }
  assert(wrongOtpFailed === true, 'Incorrect OTP code is rejected');

  // 9. REGISTRATION OTP cannot reset a password
  console.log('\n--- 9. Cross-type OTP Protection ---');
  // Register a separate user to generate a REGISTRATION OTP
  const regResult = await authService.register({
    email: 'reg.only@bracketchamp.com',
    password: 'InitialPassword123!',
  });
  const regOtp = regResult.devOtp!;

  let crossTypeFailed = false;
  try {
    await authService.resetPassword({
      email: 'reg.only@bracketchamp.com',
      otp: regOtp,
      newPassword: 'CrossTypePassword123!',
    });
  } catch (err: any) {
    crossTypeFailed = true;
    assert(err.status === 400, `REGISTRATION OTP rejected for reset-password: ${err.message}`);
  }
  assert(crossTypeFailed === true, 'REGISTRATION OTP cannot be used for reset-password');

  // 10. Unknown email fails safely
  console.log('\n--- 10. Unknown Email Safety ---');
  let unknownEmailFailed = false;
  try {
    await authService.resetPassword({
      email: 'nonexistent@bracketchamp.com',
      otp: '123456',
      newPassword: 'SomePassword123!',
    });
  } catch (err: any) {
    unknownEmailFailed = true;
    assert(
      err.status === 400 && err.message.includes('Invalid email or verification code'),
      `Unknown email safe error: ${err.message}`,
    );
  }
  assert(unknownEmailFailed === true, 'Unknown email fails safely with 400 BadRequest');

  // 11. Firebase-only account is not converted into native authentication
  console.log('\n--- 11. Firebase User Protection ---');
  await mockPrisma.user.create({
    data: {
      bcid: 'BC000099',
      firebaseUid: 'firebase_protected_uid',
      email: 'firebase.only@bracketchamp.com',
      passwordHash: null,
      isEmailVerified: true,
      displayName: 'Firebase Social User',
      role: ROLE_PLAYER,
      status: STATUS_ACTIVE,
    },
  });

  let fbResetFailed = false;
  try {
    await authService.resetPassword({
      email: 'firebase.only@bracketchamp.com',
      otp: '123456',
      newPassword: 'AttackPassword123!',
    });
  } catch (err: any) {
    fbResetFailed = true;
    assert(err.status === 400, `Firebase-only user reset rejected: ${err.message}`);
  }
  assert(fbResetFailed === true, 'Firebase-only account cannot reset native password');

  // 12. firebaseUid remains unchanged
  console.log('\n--- 12. Firebase UID Invariance ---');
  const fbUserAfter = mockPrisma.users.find((u) => u.email === 'firebase.only@bracketchamp.com')!;
  assert(fbUserAfter.firebaseUid === 'firebase_protected_uid', 'Firebase UID remains unchanged');
  assert(fbUserAfter.passwordHash === null, 'Firebase user passwordHash remains null');
  assert(fbUserAfter.bcid === 'BC000099', 'BCID remains unchanged');

  // 13. passwordHash is never returned
  console.log('\n--- 13. Password and Hash Response Sanitization ---');
  assert(!('password' in resetResult), 'No password in response');
  assert(!('newPassword' in resetResult), 'No newPassword in response');
  assert(!('passwordHash' in resetResult), 'No passwordHash in response');
  assert(!('otp' in resetResult), 'No otp in response');
  assert(!('otpHash' in resetResult), 'No otpHash in response');
  assert(!('devOtp' in resetResult), 'No devOtp in response');

  // 14. Email verification status not modified automatically
  console.log('\n--- 14. Email Verification Invariance ---');
  // Register an unverified user
  const unverifiedUser = await mockPrisma.user.create({
    data: {
      bcid: 'BC000077',
      email: 'unverified.reset@bracketchamp.com',
      passwordHash: await bcrypt.hash('OldPass123!', 10),
      isEmailVerified: false,
      displayName: 'Unverified User',
      role: ROLE_PLAYER,
      status: STATUS_ACTIVE,
    },
  });
  const unverifiedForgot = await authService.forgotPassword({
    email: 'unverified.reset@bracketchamp.com',
  });
  await authService.resetPassword({
    email: 'unverified.reset@bracketchamp.com',
    otp: unverifiedForgot.devOtp!,
    newPassword: 'NewPass12345!',
  });
  const userAfterReset = mockPrisma.users.find((u) => u.id === unverifiedUser.id)!;
  assert(userAfterReset.isEmailVerified === false, 'isEmailVerified status is not automatically set to true by password reset');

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
