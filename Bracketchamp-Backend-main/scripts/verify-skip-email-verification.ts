import { AuthService, NativeJwtPayload } from '../src/modules/auth/auth.service';
import { UsersService } from '../src/modules/users/users.service';
import { EmailService } from '../src/modules/email/email.service';
import { AuthGuard } from '../src/modules/auth/auth.guard';
import { UnauthorizedException, BadRequestException, ConflictException } from '@nestjs/common';
import { Role, Status, OtpType, User } from '@prisma/client';
import * as jwt from 'jsonwebtoken';
import * as bcrypt from 'bcrypt';

const ROLE_PLAYER = (Role && Role.PLAYER) ? Role.PLAYER : ('PLAYER' as Role);
const STATUS_ACTIVE = (Status && Status.ACTIVE) ? Status.ACTIVE : ('ACTIVE' as Status);
const OTP_REGISTRATION = (OtpType && OtpType.REGISTRATION) ? OtpType.REGISTRATION : ('REGISTRATION' as OtpType);

const TEST_JWT_SECRET = 'super_secure_jwt_test_secret_key_12345';

interface StoredOtp {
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
  public otps: StoredOtp[] = [];

  user = {
    findUnique: async (args: { where: any }) => {
      if (args.where.id) return this.users.find((u) => u.id === args.where.id) || null;
      if (args.where.firebaseUid) return this.users.find((u) => u.firebaseUid === args.where.firebaseUid) || null;
      if (args.where.bcid) return this.users.find((u) => u.bcid === args.where.bcid) || null;
      if (args.where.email) return this.users.find((u) => u.email.toLowerCase() === args.where.email.toLowerCase()) || null;
      return null;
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
      const newUser: User = {
        id: args.data.id || `user-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        firebaseUid: args.data.firebaseUid ?? null,
        bcid: args.data.bcid || `BC${Math.floor(100000 + Math.random() * 900000)}`,
        email: args.data.email,
        passwordHash: args.data.passwordHash ?? null,
        displayName: args.data.displayName,
        photoUrl: args.data.photoUrl ?? null,
        phoneNumber: args.data.phoneNumber ?? null,
        role: args.data.role || ROLE_PLAYER,
        status: args.data.status || STATUS_ACTIVE,
        isEmailVerified: args.data.isEmailVerified ?? false,
        lastLoginAt: args.data.lastLoginAt || new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      this.users.push(newUser);
      return newUser;
    },
    update: async (args: { where: any; data: any }) => {
      const idx = this.users.findIndex((u) => u.id === args.where.id);
      if (idx === -1) throw new Error('User not found');
      this.users[idx] = {
        ...this.users[idx],
        ...args.data,
        updatedAt: new Date(),
      };
      return this.users[idx];
    },
  };

  otpVerification = {
    findFirst: async (args: { where: any; orderBy?: any }) => {
      let filtered = this.otps.filter((o) => o.email.toLowerCase() === args.where.email.toLowerCase() && o.type === args.where.type);
      if (args.where.createdAt?.gt) {
        filtered = filtered.filter((o) => o.createdAt > args.where.createdAt.gt);
      }
      return filtered[0] || null;
    },
    findMany: async (args: { where: any; orderBy?: any }) => {
      return this.otps.filter((o) => {
        let match = o.email.toLowerCase() === args.where.email.toLowerCase();
        if (args.where.type) match = match && o.type === args.where.type;
        if (args.where.consumed !== undefined) match = match && o.consumed === args.where.consumed;
        if (args.where.expiresAt?.gt) match = match && o.expiresAt > args.where.expiresAt.gt;
        return match;
      });
    },
    create: async (args: { data: any }) => {
      const newOtp: StoredOtp = {
        id: `otp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        email: args.data.email,
        otpHash: args.data.otpHash,
        type: args.data.type,
        expiresAt: args.data.expiresAt,
        consumed: args.data.consumed ?? false,
        createdAt: new Date(),
      };
      this.otps.push(newOtp);
      return newOtp;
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
}

class MockConfigService {
  constructor(private readonly skipVerification: boolean) {}

  get(key: string): any {
    if (key === 'app.auth.skipEmailVerification' || key === 'SKIP_EMAIL_VERIFICATION') {
      return this.skipVerification;
    }
    if (key === 'app.jwt.secret' || key === 'JWT_SECRET') {
      return TEST_JWT_SECRET;
    }
    if (key === 'app.env' || key === 'NODE_ENV') {
      return 'development';
    }
    if (key === 'app.resend.apiKey' || key === 'RESEND_API_KEY') {
      return 're_test_api_key_12345';
    }
    if (key === 'app.resend.fromEmail' || key === 'RESEND_FROM_EMAIL') {
      return 'BracTrac <noreply@bractrac.gg>';
    }
    return undefined;
  }
}

class MockJwtService {
  async signAsync(payload: any): Promise<string> {
    return jwt.sign(payload, TEST_JWT_SECRET, { expiresIn: '7d' });
  }

  async verifyAsync<T extends object>(token: string, options?: any): Promise<T> {
    return jwt.verify(token, options?.secret || TEST_JWT_SECRET) as unknown as T;
  }
}

class MockEmailService {
  public dispatchedEmails: Array<{ to: string; otp: string }> = [];

  async sendRegistrationOtp(to: string, otp: string): Promise<any> {
    this.dispatchedEmails.push({ to, otp });
    return { id: 'mock-email-id' };
  }

  async sendPasswordResetOtp(to: string, otp: string): Promise<any> {
    this.dispatchedEmails.push({ to, otp });
    return { id: 'mock-email-id' };
  }
}

async function runSkipEmailVerificationSuite() {
  console.log('====================================================');
  console.log('STARTING SKIP_EMAIL_VERIFICATION BYPASS TEST SUITE');
  console.log('====================================================');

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

  // ==========================================
  // SCENARIO 1: SKIP_EMAIL_VERIFICATION = TRUE (Bypass Active)
  // ==========================================
  console.log('\n--- 1. Testing with SKIP_EMAIL_VERIFICATION=true ---');
  const mockPrismaBypass = new MockPrismaService();
  const mockConfigBypass = new MockConfigService(true);
  const mockJwt = new MockJwtService();
  const mockEmailBypass = new MockEmailService();
  const usersServiceBypass = new UsersService(mockPrismaBypass as any);
  const authServiceBypass = new AuthService(
    mockJwt as any,
    mockConfigBypass as any,
    mockPrismaBypass as any,
    usersServiceBypass,
    mockEmailBypass as any,
  );
  authServiceBypass.onModuleInit();

  const registerBypassPayload = {
    email: 'Instant.Hero@BracTrac.gg',
    password: 'Password1234!',
    displayName: 'Instant Hero',
    phoneNumber: '+15559876543',
  };

  const bypassRegisterResponse = await authServiceBypass.register(registerBypassPayload);

  assert(bypassRegisterResponse.message === 'Registration successful.', 'Register returns clean success message');
  assert(bypassRegisterResponse.user.isEmailVerified === true, 'User isEmailVerified is immediately true in register response');
  assert(bypassRegisterResponse.user.email === 'instant.hero@bractrac.gg', 'Email is normalized');
  assert(bypassRegisterResponse.user.displayName === 'Instant Hero', 'DisplayName is preserved');

  // Verify database state
  const dbUserBypass = await usersServiceBypass.findByEmail('instant.hero@bractrac.gg');
  assert(dbUserBypass !== null, 'User created in database');
  assert(dbUserBypass?.isEmailVerified === true, 'User isEmailVerified is true in database');

  // Verify NO OTP and NO Email was sent
  const otpsInDb = await mockPrismaBypass.otpVerification.findMany({ where: { email: 'instant.hero@bractrac.gg' } });
  assert(otpsInDb.length === 0, 'No OTP records created in database when bypass is enabled');
  assert(mockEmailBypass.dispatchedEmails.length === 0, 'No registration emails dispatched via Resend when bypass is enabled');

  // Verify IMMEDIATE LOGIN works without OTP
  const loginResponse = await authServiceBypass.login({
    email: 'instant.hero@bractrac.gg',
    password: 'Password1234!',
  });

  assert(typeof loginResponse.accessToken === 'string', 'Immediate login succeeds and returns access token');
  assert(loginResponse.user.email === 'instant.hero@bractrac.gg', 'Login user email matches');
  assert(loginResponse.user.isEmailVerified === true, 'Login user isEmailVerified is true');

  // Verify AuthGuard accepts token
  const authGuardBypass = new AuthGuard(authServiceBypass, usersServiceBypass);
  const mockReq: any = {
    headers: { authorization: `Bearer ${loginResponse.accessToken}` },
    path: '/tournaments',
  };
  const mockContext: any = {
    switchToHttp: () => ({
      getRequest: () => mockReq,
    }),
  };

  const guardResult = await authGuardBypass.canActivate(mockContext);
  assert(guardResult === true, 'AuthGuard canActivate returns true for native JWT from immediate login');
  assert(mockReq.user.email === 'instant.hero@bractrac.gg', 'AuthGuard populates request.user');

  // ==========================================
  // SCENARIO 2: SKIP_EMAIL_VERIFICATION = FALSE (Default Production Behavior)
  // ==========================================
  console.log('\n--- 2. Testing with SKIP_EMAIL_VERIFICATION=false (Default) ---');
  const mockPrismaStandard = new MockPrismaService();
  const mockConfigStandard = new MockConfigService(false);
  const mockEmailStandard = new MockEmailService();
  const usersServiceStandard = new UsersService(mockPrismaStandard as any);
  const authServiceStandard = new AuthService(
    mockJwt as any,
    mockConfigStandard as any,
    mockPrismaStandard as any,
    usersServiceStandard,
    mockEmailStandard as any,
  );
  authServiceStandard.onModuleInit();

  const registerStandardPayload = {
    email: 'Standard.Player@BracTrac.gg',
    password: 'StandardPassword123!',
    displayName: 'Standard Player',
  };

  const standardRegisterResponse = await authServiceStandard.register(registerStandardPayload);

  assert(standardRegisterResponse.user.isEmailVerified === false, 'Standard register sets isEmailVerified to false');
  assert(mockPrismaStandard.otps.length === 1, 'Standard register generates exactly 1 OTP record in database');
  assert(mockEmailStandard.dispatchedEmails.length === 1, 'Standard register sends registration email via Resend');

  // Verify login is BLOCKED before email verification
  let loginBlocked = false;
  try {
    await authServiceStandard.login({
      email: 'standard.player@bractrac.gg',
      password: 'StandardPassword123!',
    });
  } catch (err: any) {
    loginBlocked = true;
    assert(err instanceof UnauthorizedException, 'Login throws UnauthorizedException for unverified user');
    assert(err.message === 'Please verify your email address before logging in.', 'Login returns verification requirement message');
  }
  assert(loginBlocked === true, 'Unverified user cannot log in when bypass is disabled');

  // Verify OTP verification activates account
  const otpCode = standardRegisterResponse.devOtp!;
  const verifyResult = await authServiceStandard.verifyRegistrationOtp({
    email: 'standard.player@bractrac.gg',
    otp: otpCode,
  });
  assert(verifyResult.user.isEmailVerified === true, 'verifyRegistrationOtp activates account');

  const standardLoginResponse = await authServiceStandard.login({
    email: 'standard.player@bractrac.gg',
    password: 'StandardPassword123!',
  });
  assert(typeof standardLoginResponse.accessToken === 'string', 'Login succeeds after OTP verification');

  console.log('====================================================');
  console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runSkipEmailVerificationSuite().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
