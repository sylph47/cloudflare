import { AuthService, NativeJwtPayload } from '../src/modules/auth/auth.service';
import { UsersService } from '../src/modules/users/users.service';
import { AuthGuard } from '../src/modules/auth/auth.guard';
import { OptionalAuthGuard } from '../src/modules/auth/optional-auth.guard';
import { ExecutionContext, UnauthorizedException, BadRequestException, ConflictException } from '@nestjs/common';
import { Role, Status, OtpType, User } from '@prisma/client';
import * as jwt from 'jsonwebtoken';
import * as bcrypt from 'bcrypt';

const ROLE_PLAYER = (Role && Role.PLAYER) ? Role.PLAYER : ('PLAYER' as Role);
const ROLE_ORGANIZER = (Role && Role.ORGANIZER) ? Role.ORGANIZER : ('ORGANIZER' as Role);
const STATUS_ACTIVE = (Status && Status.ACTIVE) ? Status.ACTIVE : ('ACTIVE' as Status);
const STATUS_SUSPENDED = (Status && Status.SUSPENDED) ? Status.SUSPENDED : ('SUSPENDED' as Status);
const STATUS_DELETED = (Status && Status.DELETED) ? Status.DELETED : ('DELETED' as Status);

const OTP_REGISTRATION = (OtpType && OtpType.REGISTRATION) ? OtpType.REGISTRATION : ('REGISTRATION' as OtpType);
const OTP_PASSWORD_RESET = (OtpType && OtpType.PASSWORD_RESET) ? OtpType.PASSWORD_RESET : ('PASSWORD_RESET' as OtpType);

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
  public organizerProfiles: any[] = [];

  organizerProfile = {
    findUnique: async ({ where }: { where: any }) =>
      this.organizerProfiles.find((o) => (where.userId && o.userId === where.userId) || (where.id && o.id === where.id)) || null,
    create: async ({ data }: { data: any }) => {
      const profile = {
        id: `org-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      };
      this.organizerProfiles.push(profile);
      return profile;
    },
  };

  user = {
    findUnique: async (args: { where: any }) => {
      if (args.where.id) return this.users.find((u) => u.id === args.where.id) || null;
      if (args.where.firebaseUid) return this.users.find((u) => u.firebaseUid === args.where.firebaseUid) || null;
      if (args.where.bcid) return this.users.find((u) => u.bcid === args.where.bcid) || null;
      if (args.where.username) return this.users.find((u) => u.username?.toLowerCase() === args.where.username.toLowerCase()) || null;
      if (args.where.email) return this.users.find((u) => u.email.toLowerCase() === args.where.email.toLowerCase()) || null;
      return null;
    },
    findFirst: async (args: { where: any; select?: any; orderBy?: any }) => {
      let filtered = [...this.users];
      if (args.where?.OR && Array.isArray(args.where.OR)) {
        filtered = filtered.filter((u) => {
          return args.where.OR.some((condition: any) => {
            if (condition.email?.equals && u.email.toLowerCase() === condition.email.equals.toLowerCase()) {
              return true;
            }
            if (condition.username?.equals && u.username && u.username.toLowerCase() === condition.username.equals.toLowerCase()) {
              return true;
            }
            return false;
          });
        });
      }
      if (args.where?.email) {
        const target = typeof args.where.email === 'string' ? args.where.email : args.where.email.equals;
        filtered = filtered.filter((u) => u.email.toLowerCase() === target.toLowerCase());
      }
      if (args.where?.username) {
        const target = typeof args.where.username === 'string' ? args.where.username : args.where.username.equals;
        filtered = filtered.filter((u) => u.username && u.username.toLowerCase() === target.toLowerCase());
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
        bcid: args.data.bcid ?? null,
        username: args.data.username ?? null,
        email: args.data.email,
        passwordHash: args.data.passwordHash ?? null,
        isEmailVerified: args.data.isEmailVerified ?? false,
        displayName: args.data.displayName || 'Test User',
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
      const record: StoredOtp = {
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
}

class MockConfigService {
  constructor(private readonly isProd: boolean = false) {}
  get(key: string): any {
    if (key === 'NODE_ENV' || key === 'app.env') return this.isProd ? 'production' : 'development';
    if (key === 'JWT_SECRET' || key === 'app.jwt.secret') return TEST_JWT_SECRET;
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
    url: req.url || '/api/v1/auth/me',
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

async function runAudit() {
  console.log('====================================================');
  console.log('STARTING AUTHENTICATION API CONTRACT AUDIT SUITE');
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
  const mockConfigDev = new MockConfigService(false);
  const mockJwt = new MockJwtService();
  const usersService = new UsersService(mockPrisma as any);
  const authService = new AuthService(mockJwt as any, mockConfigDev as any, mockPrisma as any, usersService);
  authService.onModuleInit();

  // Mock Firebase verifier
  const validFirebaseTokens: Record<string, { uid: string; email: string; name?: string }> = {};
  (authService as any).verifyIdToken = async (token: string) => {
    if (validFirebaseTokens[token]) {
      return validFirebaseTokens[token];
    }
    throw new UnauthorizedException('Invalid Firebase ID Token');
  };

  const authGuard = new AuthGuard(authService, usersService);
  const optionalAuthGuard = new OptionalAuthGuard(authService, usersService);

  console.log('--- 1. POST /api/v1/auth/register Contract Audit ---');
  const regPayload = {
    email: 'Champion.Player@BracTrac.gg',
    username: 'champion_one',
    password: 'SuperSecurePassword123!',
    displayName: 'Champion One',
    phoneNumber: '+15551234567',
  };

  const regResponse = await authService.register(regPayload);
  assert(typeof regResponse.message === 'string', 'Register returns message string');
  assert(regResponse.user !== undefined, 'Register returns user object');
  assert(regResponse.user.email === 'champion.player@bractrac.gg', 'Register normalizes email');
  assert(regResponse.user.username === 'champion_one', 'Register sets username');
  assert(regResponse.user.displayName === 'Champion One', 'Register preserves displayName');
  assert(regResponse.user.phoneNumber === '+15551234567', 'Register preserves phoneNumber');
  assert(regResponse.user.isEmailVerified === false, 'Register sets isEmailVerified to false');
  assert(regResponse.user.role === 'PLAYER', 'Register defaults role to PLAYER');
  assert(regResponse.user.status === 'ACTIVE', 'Register defaults status to ACTIVE');
  assert(regResponse.user.bcid === null, 'Register assigns bcid = null for new users');
  assert(regResponse.expiresAt instanceof Date, 'Register returns valid expiresAt Date');
  assert(typeof regResponse.devOtp === 'string' && regResponse.devOtp.length === 6, 'Register returns 6-digit devOtp in development');
  assert((regResponse as any).password === undefined, 'Register does not leak password at root');
  assert((regResponse as any).passwordHash === undefined, 'Register does not leak passwordHash at root');
  assert((regResponse.user as any).password === undefined, 'Register does not leak password in user');
  assert((regResponse.user as any).passwordHash === undefined, 'Register does not leak passwordHash in user');

  // Verify duplicate email rejection
  let duplicateRejected = false;
  try {
    await authService.register(regPayload);
  } catch (err: any) {
    duplicateRejected = true;
    assert(err instanceof ConflictException, 'Duplicate registration throws ConflictException');
    assert(err.message === 'An account with this email address already exists.', 'Duplicate returns exact conflict message');
  }
  assert(duplicateRejected === true, 'Duplicate registration is rejected');

  console.log('\n--- 2. POST /api/v1/auth/verify-otp Contract Audit ---');
  const storedRegOtp = regResponse.devOtp!;
  
  // Test invalid OTP rejection
  let invalidOtpRejected = false;
  try {
    await authService.verifyRegistrationOtp({
      email: 'champion.player@bractrac.gg',
      otp: '000000',
    });
  } catch (err: any) {
    invalidOtpRejected = true;
    assert(err instanceof BadRequestException, 'Invalid OTP throws BadRequestException');
  }
  assert(invalidOtpRejected === true, 'Invalid OTP is rejected');

  // Test valid OTP verification
  const verifyResponse = await authService.verifyRegistrationOtp({
    email: 'champion.player@bractrac.gg',
    otp: storedRegOtp,
  });
  assert(typeof verifyResponse.message === 'string', 'Verify OTP returns success message');
  assert(typeof verifyResponse.accessToken === 'string', 'Verify OTP returns accessToken JWT string');
  assert(verifyResponse.user.isEmailVerified === true, 'Verify OTP marks isEmailVerified = true');
  assert(verifyResponse.user.email === 'champion.player@bractrac.gg', 'Verify OTP returns correct user email');
  assert((verifyResponse.user as any).password === undefined, 'Verify OTP does not leak password');
  assert((verifyResponse.user as any).passwordHash === undefined, 'Verify OTP does not leak passwordHash');

  // Test consumed OTP replay rejection
  let replayRejected = false;
  try {
    await authService.verifyRegistrationOtp({
      email: 'champion.player@bractrac.gg',
      otp: storedRegOtp,
    });
  } catch (err: any) {
    replayRejected = true;
    assert(err instanceof BadRequestException, 'Replay consumed OTP throws BadRequestException');
  }
  assert(replayRejected === true, 'Consumed OTP replay is rejected');

  console.log('\n--- 3. POST /api/v1/auth/resend-otp Contract Audit ---');
  // Register a secondary unverified user for resend testing
  const unverifiedUserPayload = {
    email: 'unverified.player@bractrac.gg',
    username: 'unverified_player',
    password: 'SecurePassword456!',
    displayName: 'Unverified Player',
  };
  const regUnverified = await authService.register(unverifiedUserPayload);
  const firstOtp = regUnverified.devOtp!;

  // Test immediate resend (blocked by 30s cooldown)
  let cooldownBlocked = false;
  try {
    await authService.resendRegistrationOtp({ email: 'unverified.player@bractrac.gg' });
  } catch (err: any) {
    cooldownBlocked = true;
    assert(err instanceof BadRequestException, 'Immediate resend throws BadRequestException');
    assert(err.message.includes('Please wait'), 'Cooldown error informs user of wait time');
  }
  assert(cooldownBlocked === true, 'Immediate resend within cooldown is blocked');

  // Advance OTP timestamp to simulate passing cooldown
  mockPrisma.otps.forEach((o) => {
    o.createdAt = new Date(Date.now() - 35000);
  });

  const resendResponse = await authService.resendRegistrationOtp({ email: 'unverified.player@bractrac.gg' });
  assert(typeof resendResponse.message === 'string', 'Resend returns success message');
  assert(resendResponse.expiresAt instanceof Date, 'Resend returns expiresAt');
  assert(typeof resendResponse.devOtp === 'string', 'Resend returns new devOtp');
  assert(resendResponse.devOtp !== firstOtp, 'Resend generates fresh new OTP');

  // Verify previous OTP was invalidated
  let oldOtpRejected = false;
  try {
    await authService.verifyRegistrationOtp({
      email: 'unverified.player@bractrac.gg',
      otp: firstOtp,
    });
  } catch (err: any) {
    oldOtpRejected = true;
    assert(err instanceof BadRequestException, 'Old OTP invalidated upon resend');
  }
  assert(oldOtpRejected === true, 'Previous OTP is invalidated upon resend');

  // Verify resend rejection for already verified user
  let verifiedResendRejected = false;
  try {
    await authService.resendRegistrationOtp({ email: 'champion.player@bractrac.gg' });
  } catch (err: any) {
    verifiedResendRejected = true;
    assert(err instanceof BadRequestException && err.message.includes('already verified'), 'Resend on verified email rejected');
  }
  assert(verifiedResendRejected === true, 'Resend on verified email is rejected');

  console.log('\n--- 4. POST /api/v1/auth/login Contract Audit ---');
  // Login with correct credentials
  const loginResponse = await authService.login({
    email: 'Champion.Player@BracTrac.gg',
    password: 'SuperSecurePassword123!',
  });
  assert(typeof loginResponse.message === 'string', 'Login returns message');
  assert(typeof loginResponse.accessToken === 'string', 'Login returns accessToken');
  assert(loginResponse.user.email === 'champion.player@bractrac.gg', 'Login returns user email');
  assert(loginResponse.user.isEmailVerified === true, 'Login user isEmailVerified is true');
  assert((loginResponse as any).password === undefined, 'Login does not leak password at root');
  assert((loginResponse as any).passwordHash === undefined, 'Login does not leak passwordHash at root');
  assert((loginResponse.user as any).password === undefined, 'Login does not leak password in user');
  assert((loginResponse.user as any).passwordHash === undefined, 'Login does not leak passwordHash in user');

  // Wrong password rejection
  let wrongPassRejected = false;
  try {
    await authService.login({
      email: 'champion.player@bractrac.gg',
      password: 'WrongPassword!',
    });
  } catch (err: any) {
    wrongPassRejected = true;
    assert(err instanceof UnauthorizedException, 'Wrong password throws UnauthorizedException');
    assert(err.message === 'Invalid email or password.', 'Generic error message for wrong password');
  }
  assert(wrongPassRejected === true, 'Wrong password is rejected');

  // Unverified account login rejection
  let unverifiedLoginRejected = false;
  try {
    await authService.login({
      email: 'unverified.player@bractrac.gg',
      password: 'SecurePassword456!',
    });
  } catch (err: any) {
    unverifiedLoginRejected = true;
    assert(err instanceof UnauthorizedException, 'Unverified account throws UnauthorizedException');
    assert(err.message === 'Please verify your email address before logging in.', 'Clear prompt for email verification');
  }
  assert(unverifiedLoginRejected === true, 'Unverified login is rejected');

  console.log('\n--- 5. POST /api/v1/auth/forgot-password Contract Audit ---');
  mockPrisma.otps.forEach((o) => {
    o.createdAt = new Date(Date.now() - 35000);
  });

  const forgotResponse = await authService.forgotPassword({
    email: 'champion.player@bractrac.gg',
  });
  assert(typeof forgotResponse.message === 'string', 'Forgot password returns confirmation message');
  assert(typeof forgotResponse.devOtp === 'string' && forgotResponse.devOtp.length === 6, 'Forgot password returns 6-digit devOtp in dev');
  assert(forgotResponse.expiresAt instanceof Date, 'Forgot password returns expiresAt');

  // Anti-enumeration test for non-existent user
  const nonExistentForgot = await authService.forgotPassword({
    email: 'nonexistent.ghost@bractrac.gg',
  });
  assert(nonExistentForgot.message === forgotResponse.message, 'Non-existent email returns identical generic message');
  assert(nonExistentForgot.devOtp === undefined, 'Non-existent email never returns devOtp');
  assert(nonExistentForgot.expiresAt === undefined, 'Non-existent email never returns expiresAt');

  console.log('\n--- 6. POST /api/v1/auth/reset-password Contract Audit ---');
  const resetOtp = forgotResponse.devOtp!;

  // Test resetting password
  const resetResponse = await authService.resetPassword({
    email: 'champion.player@bractrac.gg',
    otp: resetOtp,
    newPassword: 'BrandNewSecurePassword789!',
  });
  assert(typeof resetResponse.message === 'string', 'Reset password returns success message');

  // Old password should fail now
  let oldPassFailed = false;
  try {
    await authService.login({
      email: 'champion.player@bractrac.gg',
      password: 'SuperSecurePassword123!',
    });
  } catch (err: any) {
    oldPassFailed = true;
    assert(err instanceof UnauthorizedException, 'Old password fails after reset');
  }
  assert(oldPassFailed === true, 'Old password fails authentication');

  // New password should succeed now
  const newPassLogin = await authService.login({
    email: 'champion.player@bractrac.gg',
    password: 'BrandNewSecurePassword789!',
  });
  assert(typeof newPassLogin.accessToken === 'string', 'New password logs in successfully');
  const activeNativeJwt = newPassLogin.accessToken;

  console.log('\n--- 7. Native JWT Token Payload Audit ---');
  const decodedNativeJwt: any = jwt.verify(activeNativeJwt, TEST_JWT_SECRET);
  assert(decodedNativeJwt.sub !== undefined, 'JWT payload contains sub');
  assert(decodedNativeJwt.email === 'champion.player@bractrac.gg', 'JWT payload contains email');
  assert(decodedNativeJwt.role === 'PLAYER', 'JWT payload contains role');
  assert(decodedNativeJwt.bcid === null || typeof decodedNativeJwt.bcid === 'string', 'JWT payload contains nullable bcid claim');
  assert(decodedNativeJwt.password === undefined, 'JWT payload does not contain password');
  assert(decodedNativeJwt.passwordHash === undefined, 'JWT payload does not contain passwordHash');
  assert(decodedNativeJwt.otp === undefined, 'JWT payload does not contain otp');

  console.log('\n--- 8. GET /api/v1/auth/me Contract & Guard Audit ---');
  // With Native JWT
  const { context: meCtxNative, request: meReqNative } = createMockExecutionContext({
    headers: { authorization: `Bearer ${activeNativeJwt}` },
    url: '/api/v1/auth/me',
  });
  const meGuardRes1 = await authGuard.canActivate(meCtxNative);
  assert(meGuardRes1 === true, 'AuthGuard passes for valid native JWT');
  assert(meReqNative.user !== undefined && meReqNative.user.email === 'champion.player@bractrac.gg', 'AuthGuard attaches native user');
  
  const meResultNative = meReqNative.user;
  assert(meResultNative.email === 'champion.player@bractrac.gg', 'GET /auth/me returns local user profile');
  assert(meResultNative.bcid === decodedNativeJwt.bcid, 'GET /auth/me matches user BCID');

  // With Firebase Token
  const fbTokenActive = 'fb_token_me_test_123';
  validFirebaseTokens[fbTokenActive] = {
    uid: 'firebase_user_uid_999',
    email: 'firebase.champion@bractrac.gg',
    name: 'Firebase Champion',
  };
  await mockPrisma.user.create({
    data: {
      id: 'fb-user-uuid-999',
      firebaseUid: 'firebase_user_uid_999',
      bcid: 'BC000999',
      email: 'firebase.champion@bractrac.gg',
      passwordHash: null,
      isEmailVerified: true,
      displayName: 'Firebase Champion',
      role: ROLE_ORGANIZER,
      status: STATUS_ACTIVE,
    },
  });

  const { context: meCtxFb, request: meReqFb } = createMockExecutionContext({
    headers: { authorization: `Bearer ${fbTokenActive}` },
    url: '/api/v1/auth/me',
  });
  const meGuardRes2 = await authGuard.canActivate(meCtxFb);
  assert(meGuardRes2 === true, 'AuthGuard passes for valid Firebase token');
  assert(meReqFb.user !== undefined && meReqFb.user.firebaseUid === 'firebase_user_uid_999', 'AuthGuard attaches Firebase user');
  const meResultFb = meReqFb.user;
  assert(meResultFb.firebaseUid === 'firebase_user_uid_999', 'GET /auth/me returns Firebase user record');

  console.log('\n--- 9. POST /api/v1/auth/sync Contract & Guard Audit ---');
  const fbTokenNew = 'fb_token_new_unsynced_888';
  validFirebaseTokens[fbTokenNew] = {
    uid: 'firebase_new_user_uid_888',
    email: 'social.new@bractrac.gg',
    name: 'Social New Player',
  };

  const { context: syncCtx, request: syncReq } = createMockExecutionContext({
    headers: { authorization: `Bearer ${fbTokenNew}` },
    url: '/api/v1/auth/sync',
  });
  const syncGuardRes = await authGuard.canActivate(syncCtx);
  assert(syncGuardRes === true, 'AuthGuard allows unsynchronized Firebase user on /auth/sync');
  assert(syncReq.firebaseUser !== undefined && syncReq.firebaseUser.uid === 'firebase_new_user_uid_888', 'request.firebaseUser is set');

  const syncedUser = await usersService.createOrSyncUser({
    firebaseUid: syncReq.firebaseUser.uid,
    email: syncReq.firebaseUser.email,
    displayName: 'Social Star',
    phoneNumber: '+19998887777',
  });
  assert(syncedUser.firebaseUid === 'firebase_new_user_uid_888', 'syncUser sets correct firebaseUid');
  assert(syncedUser.email === 'social.new@bractrac.gg', 'syncUser sets correct email');
  assert(syncedUser.displayName === 'Social Star', 'syncUser respects custom displayName');
  assert(syncedUser.phoneNumber === '+19998887777', 'syncUser respects custom phoneNumber');
  assert(syncedUser.bcid === null, 'syncUser sets bcid = null');
  assert(syncedUser.passwordHash === null, 'syncUser leaves passwordHash null');

  console.log('\n--- 10. Production Safety Audit ---');
  const prodConfig = new MockConfigService(true);
  const prodAuthService = new AuthService(mockJwt as any, prodConfig as any, mockPrisma as any, usersService);

  mockPrisma.otps.forEach((o) => {
    o.createdAt = new Date(Date.now() - 35000);
  });

  const prodReg = await prodAuthService.register({
    email: 'prod.player@bractrac.gg',
    username: 'prod_player',
    password: 'ProdSecurePassword123!',
  });
  assert(prodReg.devOtp === undefined, 'Production register NEVER includes devOtp');
  assert(prodReg.user !== undefined, 'Production register includes user profile');

  const prodForgot = await prodAuthService.forgotPassword({
    email: 'prod.player@bractrac.gg',
  });
  assert(prodForgot.devOtp === undefined, 'Production forgot-password NEVER includes devOtp');

  console.log('\n--- 11. Role Escalation Prevention & PLAYER/ORGANIZER Workflow Audit ---');
  const { ValidationPipe } = await import('@nestjs/common');
  const { RegisterDto } = await import('../src/modules/auth/dto/register.dto');
  const { AuthController, SyncUserDto } = await import('../src/modules/auth/auth.controller');
  const validationPipe = new ValidationPipe({
    whitelist: true,
    transform: true,
    forbidNonWhitelisted: true,
  });

  // 11a. RegisterDto rejects ADMIN and OFFICIAL at ValidationPipe boundary
  for (const blockedRole of ['ADMIN', 'OFFICIAL', 'admin']) {
    let dtoRejected = false;
    try {
      await validationPipe.transform(
        {
          email: `blocked.${blockedRole.toLowerCase()}@bractrac.gg`,
          username: `blocked_${blockedRole.toLowerCase()}`,
          password: 'SuperSecurePassword123!',
          role: blockedRole,
        },
        { type: 'body', metatype: RegisterDto },
      );
    } catch {
      dtoRejected = true;
    }
    assert(dtoRejected === true, `RegisterDto rejects role=${blockedRole}`);
  }

  // 11b. SyncUserDto rejects ADMIN and OFFICIAL at ValidationPipe boundary
  for (const blockedRole of ['ADMIN', 'OFFICIAL', 'admin']) {
    let syncDtoRejected = false;
    try {
      await validationPipe.transform(
        {
          displayName: 'Escalation Attempt',
          role: blockedRole,
        },
        { type: 'body', metatype: SyncUserDto },
      );
    } catch {
      syncDtoRejected = true;
    }
    assert(syncDtoRejected === true, `SyncUserDto rejects role=${blockedRole}`);
  }

  // 11c. AuthService.register rejects ADMIN/OFFICIAL even if called directly bypassing DTO pipe
  for (const blockedRole of [Role.ADMIN, Role.OFFICIAL]) {
    let svcRejected = false;
    try {
      await authService.register({
        email: `direct.${blockedRole.toLowerCase()}@bractrac.gg`,
        username: `direct_${blockedRole.toLowerCase()}`,
        password: 'SuperSecurePassword123!',
        role: blockedRole,
      });
    } catch (err: any) {
      svcRejected = err?.status === 403;
    }
    assert(svcRejected === true, `AuthService.register rejects direct role=${blockedRole} with 403 Forbidden`);
  }

  // 11d. AuthController.syncUser & UsersService.createOrSyncUser reject ADMIN/OFFICIAL
  const authController = new AuthController(authService, usersService, mockPrisma as any);
  for (const blockedRole of [Role.ADMIN, Role.OFFICIAL]) {
    let syncCtrlRejected = false;
    try {
      await authController.syncUser(
        {
          firebaseUser: {
            uid: `fb_escalate_${blockedRole}`,
            email: `fb.${blockedRole.toLowerCase()}@bractrac.gg`,
            name: 'Escalate User',
          },
        },
        { role: blockedRole },
      );
    } catch (err: any) {
      syncCtrlRejected = err?.status === 403;
    }
    assert(syncCtrlRejected === true, `AuthController.syncUser rejects role=${blockedRole} with 403 Forbidden`);
  }

  // 11e. Legitimate PLAYER & ORGANIZER registration + sync workflows remain intact
  const orgReg = await authService.register({
    email: 'valid.organizer@bractrac.gg',
    username: 'Valid_Organizer_01',
    password: 'OrgSecurePassword123!',
    displayName: 'Apex Org',
    role: ROLE_ORGANIZER,
  });
  assert(orgReg.user.role === 'ORGANIZER', 'Register preserves legitimate ORGANIZER role');
  assert(orgReg.user.username === 'valid_organizer_01', 'Register normalizes username to lowercase');
  assert(orgReg.user.bcid === null, 'Register preserves BCID deprecation (bcid = null)');

  const orgSynced = await authController.syncUser(
    {
      firebaseUser: {
        uid: 'fb_valid_org_uid_101',
        email: 'fb.organizer@bractrac.gg',
        name: 'FB Organizer',
      },
    },
    { role: ROLE_ORGANIZER, displayName: 'FB Org Studio' },
  );
  assert(orgSynced.role === 'ORGANIZER', 'AuthController.syncUser preserves legitimate ORGANIZER role');
  assert(orgSynced.bcid === null, 'AuthController.syncUser preserves BCID deprecation (bcid = null)');

  const playerToOrgSynced = await authController.syncUser(
    {
      firebaseUser: {
        uid: 'firebase_new_user_uid_888',
        email: 'social.new@bractrac.gg',
      },
    },
    { role: ROLE_ORGANIZER },
  );
  assert(playerToOrgSynced.role === 'ORGANIZER', 'AuthController.syncUser allows PLAYER -> ORGANIZER upgrade');

  console.log('\n====================================================');
  console.log(`CONTRACT AUDIT RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runAudit().catch((err) => {
  console.error('Audit run error:', err);
  process.exit(1);
});
