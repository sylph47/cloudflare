import { AuthService } from '../src/modules/auth/auth.service';
import { UsersService } from '../src/modules/users/users.service';
import { EmailService } from '../src/modules/email/email.service';
import { OtpType, Role, Status, User } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const REGISTRATION_TYPE = (OtpType && OtpType.REGISTRATION) ? OtpType.REGISTRATION : ('REGISTRATION' as OtpType);
const PASSWORD_RESET_TYPE = (OtpType && OtpType.PASSWORD_RESET) ? OtpType.PASSWORD_RESET : ('PASSWORD_RESET' as OtpType);
const ROLE_PLAYER = (Role && Role.PLAYER) ? Role.PLAYER : ('PLAYER' as Role);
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
  constructor(
    private env: string = 'development',
    private resendApiKey: string = 're_mock_test_key_12345',
    private resendFromEmail: string = 'onboarding@resend.dev',
  ) {}

  get(key: string): any {
    if (key === 'NODE_ENV' || key === 'app.env') return this.env;
    if (key === 'JWT_SECRET' || key === 'app.jwt.secret') return 'test_secret_32_chars_long_key_12';
    if (key === 'RESEND_API_KEY' || key === 'app.resend.apiKey') return this.resendApiKey;
    if (key === 'RESEND_FROM_EMAIL' || key === 'app.resend.fromEmail') return this.resendFromEmail;
    return null;
  }

  setEnv(env: string) {
    this.env = env;
  }

  setApiKey(key: string) {
    this.resendApiKey = key;
  }

  setFromEmail(email: string) {
    this.resendFromEmail = email;
  }
}

class MockJwtService {
  async signAsync(payload: any) {
    return `jwt.${Buffer.from(JSON.stringify(payload)).toString('base64')}.sig`;
  }
  async verifyAsync() {
    return { sub: 'mock-user' };
  }
}

interface DispatchedEmail {
  from: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
}

class MockResend {
  public dispatched: DispatchedEmail[] = [];
  public shouldFail: boolean = false;
  public failWithApiError: boolean = false;

  emails = {
    send: async (payload: any) => {
      if (this.shouldFail) {
        throw new Error('Network connection timeout to api.resend.com');
      }
      if (this.failWithApiError) {
        return {
          data: null,
          error: {
            name: 'validation_error',
            message: 'Sender domain is not verified.',
          },
        };
      }
      this.dispatched.push(payload);
      return {
        data: { id: `email_${Date.now()}_${Math.random().toString(36).substr(2, 6)}` },
        error: null,
      };
    },
  };
}

async function runTests() {
  console.log('====================================================');
  console.log('STARTING RESEND EMAIL DELIVERY VERIFICATION SUITE');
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

  const mockPrisma = new MockPrismaService();
  const mockConfig = new MockConfigService('development', 're_mock_key', 'onboarding@resend.dev');
  const mockJwt = new MockJwtService();
  const usersService = new UsersService(mockPrisma as any);
  const emailService = new EmailService(mockConfig as any);
  const mockResend = new MockResend();
  emailService.setClient(mockResend as any);

  const authService = new AuthService(mockJwt as any, mockConfig as any, mockPrisma as any, usersService, emailService);

  // --- 1. Email Service Template Verification ---
  console.log('\n--- 1. Email Template & Metadata Structure ---');
  await emailService.sendRegistrationOtp('player1@example.com', '654321');
  assert(mockResend.dispatched.length === 1, 'sendRegistrationOtp dispatches exactly 1 email');
  const regEmail = mockResend.dispatched[0];
  assert(regEmail.to[0] === 'player1@example.com', 'Recipient is normalized and matched');
  assert(regEmail.from === 'onboarding@resend.dev', 'Sender matches configured RESEND_FROM_EMAIL');
  assert(regEmail.subject.includes('BracTrac'), 'Subject mentions BracTrac');
  assert(regEmail.text.includes('654321'), 'Plain text contains the exact 6-digit OTP');
  assert(regEmail.text.includes('10 minutes'), 'Plain text mentions 10-minute validity');
  assert(regEmail.text.toLowerCase().includes('not share'), 'Plain text warns not to share code');
  assert(regEmail.html.includes('654321'), 'HTML contains the exact 6-digit OTP');
  assert(regEmail.html.includes('BracTrac'), 'HTML mentions BracTrac');

  await emailService.sendPasswordResetOtp('player2@example.com', '123456');
  assert(mockResend.dispatched.length === 2, 'sendPasswordResetOtp dispatches exactly 1 email');
  const resetEmail = mockResend.dispatched[1];
  assert(resetEmail.to[0] === 'player2@example.com', 'Password reset recipient matched');
  assert(resetEmail.subject.toLowerCase().includes('password reset'), 'Subject mentions password reset');
  assert(resetEmail.text.includes('123456'), 'Plain text contains the password reset OTP');
  assert(resetEmail.text.includes('10 minutes'), 'Plain text mentions 10-minute validity');
  assert(resetEmail.text.toLowerCase().includes('not share'), 'Plain text warns not to share code');

  // --- 2. Registration Flow Dispatches Email with Exact OTP ---
  console.log('\n--- 2. Native Registration Triggers Email with Exact Generated OTP ---');
  mockResend.dispatched = [];
  const regResult = await authService.register({
    email: 'newuser@bractrac.com',
    password: 'SecurePassword123!',
    displayName: 'New Champion',
  });

  assert(mockResend.dispatched.length === 1, 'authService.register triggers exactly 1 email');
  const regDispatched = mockResend.dispatched[0];
  assert(regDispatched.to[0] === 'newuser@bractrac.com', 'Registration email sent to registered address');
  
  // Verify that the OTP sent in the email matches the hash in database
  const createdOtpInDb = mockPrisma.otps.find((o) => o.email === 'newuser@bractrac.com');
  assert(createdOtpInDb !== undefined, 'OTP record saved in database');
  
  // Extract OTP sent in email text
  const matchOtp = regDispatched.text.match(/verification code is:\s*(\d{6})/);
  assert(matchOtp !== null, 'Email text contains 6-digit numeric pattern');
  const emailedOtp = matchOtp![1];
  const isHashMatching = await bcrypt.compare(emailedOtp, createdOtpInDb!.otpHash);
  assert(isHashMatching === true, 'Exact OTP sent via email matches bcrypt hash stored in DB');
  assert(regResult.devOtp === emailedOtp, 'devOtp returned in development matches the emailed OTP');

  // --- 3. Resend OTP Dispatches Email with Newly Generated OTP ---
  console.log('\n--- 3. Resend Registration OTP Triggers Email with New OTP ---');
  mockResend.dispatched = [];
  // Fast forward time to bypass 30s cooldown
  const latestOtp = mockPrisma.otps.find((o) => o.email === 'newuser@bractrac.com' && !o.consumed);
  if (latestOtp) {
    latestOtp.createdAt = new Date(Date.now() - 35000);
  }

  const resendResult = await authService.resendRegistrationOtp({
    email: 'newuser@bractrac.com',
    type: REGISTRATION_TYPE,
  });

  assert(mockResend.dispatched.length === 1, 'resendRegistrationOtp triggers 1 email');
  const resendDispatched = mockResend.dispatched[0];
  const resendOtpMatch = resendDispatched.text.match(/verification code is:\s*(\d{6})/);
  assert(resendOtpMatch !== null, 'Resend email text contains 6-digit numeric OTP');
  const resendEmailedOtp = resendOtpMatch![1];
  assert(resendResult.devOtp === resendEmailedOtp, 'Resend devOtp matches new emailed OTP');

  // Verify old OTP was invalidated in DB
  const unconsumedOtps = mockPrisma.otps.filter((o) => o.email === 'newuser@bractrac.com' && !o.consumed);
  assert(unconsumedOtps.length === 1, 'Only 1 unconsumed OTP remains active after resend');

  // --- 4. Forgot Password Triggers Email for Native Accounts ---
  console.log('\n--- 4. Forgot Password Triggers Email for Native Accounts ---');
  mockResend.dispatched = [];
  // Bypass cooldown on previous OTP
  const activeResetOtp = mockPrisma.otps.find((o) => o.email === 'newuser@bractrac.com' && !o.consumed);
  if (activeResetOtp) {
    activeResetOtp.createdAt = new Date(Date.now() - 35000);
  }

  const forgotResult = await authService.forgotPassword({
    email: 'newuser@bractrac.com',
  });

  assert(mockResend.dispatched.length === 1, 'forgotPassword triggers 1 email for native account');
  const forgotDispatched = mockResend.dispatched[0];
  const forgotOtpMatch = forgotDispatched.text.match(/password reset verification code is:\s*(\d{6})/);
  assert(forgotOtpMatch !== null, 'Password reset email contains 6-digit code');
  const forgotEmailedOtp = forgotOtpMatch![1];
  assert(forgotResult.devOtp === forgotEmailedOtp, 'devOtp matches password reset code in email');

  // --- 5. Forgot Password Does NOT Trigger Email for Non-Existent or Social-Only Accounts ---
  console.log('\n--- 5. Forgot Password Email Suppression for Social / Unknown Accounts ---');
  mockResend.dispatched = [];
  
  // Non-existent user
  const unknownResult = await authService.forgotPassword({
    email: 'nonexistent@bractrac.com',
  });
  assert(mockResend.dispatched.length === 0, 'No email dispatched for unknown user');
  assert(unknownResult.devOtp === undefined, 'devOtp is undefined for unknown user');

  // Firebase/social-only user (passwordHash is null)
  const socialUser: User = {
    id: 'social-user-123',
    firebaseUid: 'firebase-uid-abc',
    bcid: 'BC123999',
    email: 'social@bractrac.com',
    passwordHash: null,
    isEmailVerified: true,
    displayName: 'Social User',
    photoUrl: null,
    phoneNumber: null,
    role: ROLE_PLAYER,
    status: STATUS_ACTIVE,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastLoginAt: new Date(),
  };
  mockPrisma.users.push(socialUser);

  const socialForgotResult = await authService.forgotPassword({
    email: 'social@bractrac.com',
  });
  assert(mockResend.dispatched.length === 0, 'No email dispatched for Firebase-only / social account');
  assert(socialForgotResult.devOtp === undefined, 'devOtp is undefined for social account');

  // --- 6. Error Handling & Provider Shielding ---
  console.log('\n--- 6. Error Handling & Provider Shielding ---');
  // When Resend API returns an error
  mockResend.failWithApiError = true;
  mockResend.shouldFail = false;

  let apiErrorCaught = false;
  let apiErrorMessage = '';
  try {
    await emailService.sendRegistrationOtp('errortest@bractrac.com', '999999');
  } catch (err: any) {
    apiErrorCaught = true;
    apiErrorMessage = err.message;
  }
  assert(apiErrorCaught === true, 'Throws exception when Resend API returns error');
  assert(!apiErrorMessage.includes('re_mock_key'), 'Does not leak API key');
  assert(!apiErrorMessage.includes('validation_error'), 'Does not leak internal provider error details');
  assert(apiErrorMessage.toLowerCase().includes('failed to deliver verification email'), 'Returns clean client-safe error message');

  // When Resend network fails
  mockResend.failWithApiError = false;
  mockResend.shouldFail = true;

  let networkErrorCaught = false;
  let networkErrorMessage = '';
  try {
    await emailService.sendRegistrationOtp('errortest2@bractrac.com', '888888');
  } catch (err: any) {
    networkErrorCaught = true;
    networkErrorMessage = err.message;
  }
  assert(networkErrorCaught === true, 'Throws exception when Resend encounters network failure');
  assert(!networkErrorMessage.includes('timeout to api.resend.com'), 'Does not leak network endpoint details');
  assert(networkErrorMessage.toLowerCase().includes('failed to deliver verification email'), 'Returns clean client-safe error message');

  // --- 7. Production Mode Safety Checks ---
  console.log('\n--- 7. Production Mode Safety Checks ---');
  mockResend.shouldFail = false;
  mockResend.failWithApiError = false;
  mockResend.dispatched = [];

  const prodConfig = new MockConfigService('production', 're_mock_prod_key', 'noreply@bractrac.com');
  const prodEmailService = new EmailService(prodConfig as any);
  prodEmailService.setClient(mockResend as any);
  const prodAuthService = new AuthService(mockJwt as any, prodConfig as any, mockPrisma as any, usersService, prodEmailService);

  const prodRegResult = await prodAuthService.register({
    email: 'produser@bractrac.com',
    password: 'SuperProdPassword123!',
    displayName: 'Production User',
  });

  assert(mockResend.dispatched.length === 1, 'Dispatches email in production');
  assert(mockResend.dispatched[0].from === 'noreply@bractrac.com', 'Production sender email used');
  assert(prodRegResult.devOtp === undefined, 'devOtp is strictly omitted from production response');

  // Production without RESEND_API_KEY throws InternalServerErrorException
  const unconfiguredProdConfig = new MockConfigService('production', '', 'onboarding@resend.dev');
  const unconfiguredProdEmailService = new EmailService(unconfiguredProdConfig as any);
  unconfiguredProdEmailService.setClient(null);

  let unconfiguredErrorCaught = false;
  try {
    await unconfiguredProdEmailService.sendRegistrationOtp('test@bractrac.com', '111222');
  } catch (err: any) {
    unconfiguredErrorCaught = true;
  }
  assert(unconfiguredErrorCaught === true, 'Missing RESEND_API_KEY in production throws InternalServerErrorException');

  // Non-production without RESEND_API_KEY gracefully skips without error
  const unconfiguredDevConfig = new MockConfigService('development', '', 'onboarding@resend.dev');
  const unconfiguredDevEmailService = new EmailService(unconfiguredDevConfig as any);
  unconfiguredDevEmailService.setClient(null);

  let devErrorCaught = false;
  try {
    await unconfiguredDevEmailService.sendRegistrationOtp('test@bractrac.com', '111222');
  } catch (err: any) {
    devErrorCaught = true;
  }
  assert(devErrorCaught === false, 'Missing RESEND_API_KEY in development gracefully skips delivery');

  console.log('\n====================================================');
  console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal error running tests:', err);
  process.exit(1);
});
