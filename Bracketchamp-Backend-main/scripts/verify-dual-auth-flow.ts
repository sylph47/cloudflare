import { AuthGuard } from '../src/modules/auth/auth.guard';
import { OptionalAuthGuard } from '../src/modules/auth/optional-auth.guard';
import { AuthService, NativeJwtPayload } from '../src/modules/auth/auth.service';
import { UsersService } from '../src/modules/users/users.service';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Role, Status, User } from '@prisma/client';
import * as jwt from 'jsonwebtoken';

const ROLE_PLAYER = (Role && Role.PLAYER) ? Role.PLAYER : ('PLAYER' as Role);
const STATUS_ACTIVE = (Status && Status.ACTIVE) ? Status.ACTIVE : ('ACTIVE' as Status);
const STATUS_SUSPENDED = (Status && Status.SUSPENDED) ? Status.SUSPENDED : ('SUSPENDED' as Status);
const STATUS_DELETED = (Status && Status.DELETED) ? Status.DELETED : ('DELETED' as Status);

const TEST_JWT_SECRET = 'test_secret_32_chars_long_key_12';

class MockPrismaService {
  public users: User[] = [];

  user = {
    findUnique: async (args: { where: any }) => {
      if (args.where.id) return this.users.find((u) => u.id === args.where.id) || null;
      if (args.where.firebaseUid) return this.users.find((u) => u.firebaseUid === args.where.firebaseUid) || null;
      if (args.where.bcid) return this.users.find((u) => u.bcid === args.where.bcid) || null;
      if (args.where.email) return this.users.find((u) => u.email.toLowerCase() === args.where.email.toLowerCase()) || null;
      return null;
    },
    create: async (args: { data: any }) => {
      const newUser: User = {
        id: args.data.id || `user-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        firebaseUid: args.data.firebaseUid ?? null,
        bcid: args.data.bcid || `BC${Math.floor(100000 + Math.random() * 900000)}`,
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
}

class MockConfigService {
  get(key: string): any {
    if (key === 'NODE_ENV' || key === 'app.env') return 'development';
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
    url: req.url || '/api/v1/tournaments',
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

async function runTests() {
  console.log('====================================================');
  console.log('STARTING DUAL AUTHENTICATION GUARDS TEST SUITE');
  console.log('====================================================');

  const mockPrisma = new MockPrismaService();
  const mockConfig = new MockConfigService();
  const mockJwt = new MockJwtService();
  const usersService = new UsersService(mockPrisma as any);
  const authService = new AuthService(mockJwt as any, mockConfig as any, mockPrisma as any, usersService);
  authService.onModuleInit();

  // Set up mock Firebase ID tokens handler inside authService
  const validFirebaseTokens: Record<string, { uid: string; email: string; name?: string }> = {};
  (authService as any).verifyIdToken = async (token: string) => {
    if (validFirebaseTokens[token]) {
      return validFirebaseTokens[token];
    }
    throw new UnauthorizedException('Invalid Firebase ID Token');
  };

  const authGuard = new AuthGuard(authService, usersService);
  const optionalAuthGuard = new OptionalAuthGuard(authService, usersService);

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

  // Seed test users
  const activeNativeUser = await mockPrisma.user.create({
    data: {
      id: 'native-uuid-001',
      firebaseUid: null,
      bcid: 'BC000101',
      email: 'active.native@bracketchamp.com',
      passwordHash: '$2b$10$mockPasswordHash123',
      isEmailVerified: true,
      displayName: 'Active Native',
      role: ROLE_PLAYER,
      status: STATUS_ACTIVE,
    },
  });

  const suspendedNativeUser = await mockPrisma.user.create({
    data: {
      id: 'native-uuid-suspended',
      firebaseUid: null,
      bcid: 'BC000102',
      email: 'suspended.native@bracketchamp.com',
      passwordHash: '$2b$10$mockPasswordHash123',
      isEmailVerified: true,
      displayName: 'Suspended Native',
      role: ROLE_PLAYER,
      status: STATUS_SUSPENDED,
    },
  });

  const deletedNativeUser = await mockPrisma.user.create({
    data: {
      id: 'native-uuid-deleted',
      firebaseUid: null,
      bcid: 'BC000103',
      email: 'deleted.native@bracketchamp.com',
      passwordHash: '$2b$10$mockPasswordHash123',
      isEmailVerified: true,
      displayName: 'Deleted Native',
      role: ROLE_PLAYER,
      status: STATUS_DELETED,
    },
  });

  const activeFirebaseUser = await mockPrisma.user.create({
    data: {
      id: 'fb-uuid-001',
      firebaseUid: 'firebase_uid_active',
      bcid: 'BC000201',
      email: 'active.firebase@bracketchamp.com',
      passwordHash: null,
      isEmailVerified: true,
      displayName: 'Active Firebase User',
      role: ROLE_PLAYER,
      status: STATUS_ACTIVE,
    },
  });

  const suspendedFirebaseUser = await mockPrisma.user.create({
    data: {
      id: 'fb-uuid-suspended',
      firebaseUid: 'firebase_uid_suspended',
      bcid: 'BC000202',
      email: 'suspended.firebase@bracketchamp.com',
      passwordHash: null,
      isEmailVerified: true,
      displayName: 'Suspended Firebase User',
      role: ROLE_PLAYER,
      status: STATUS_SUSPENDED,
    },
  });

  // Generate tokens
  const validNativeToken = await authService.createAccessToken(activeNativeUser);
  const suspendedNativeToken = await authService.createAccessToken(suspendedNativeUser);
  const deletedNativeToken = await authService.createAccessToken(deletedNativeUser);
  
  // Non-existent native token (valid signature, non-existent sub)
  const nonExistentNativeToken = jwt.sign(
    { sub: 'non-existent-uuid', email: 'ghost@bracketchamp.com', role: ROLE_PLAYER, bcid: 'BC999999' },
    TEST_JWT_SECRET,
    { expiresIn: '1d' }
  );

  // Expired native token
  const expiredNativeToken = jwt.sign(
    { sub: activeNativeUser.id, email: activeNativeUser.email, role: activeNativeUser.role, bcid: activeNativeUser.bcid },
    TEST_JWT_SECRET,
    { expiresIn: '-1s' }
  );

  // Firebase tokens
  const validFbTokenActive = 'fb_token_active_valid_123';
  validFirebaseTokens[validFbTokenActive] = {
    uid: 'firebase_uid_active',
    email: 'active.firebase@bracketchamp.com',
    name: 'Active Firebase User',
  };

  const validFbTokenUnsynced = 'fb_token_unsynced_new_user_456';
  validFirebaseTokens[validFbTokenUnsynced] = {
    uid: 'firebase_uid_brand_new_unsynced',
    email: 'new.unsynced@bracketchamp.com',
    name: 'Brand New Social User',
  };

  const validFbTokenSuspended = 'fb_token_suspended_789';
  validFirebaseTokens[validFbTokenSuspended] = {
    uid: 'firebase_uid_suspended',
    email: 'suspended.firebase@bracketchamp.com',
  };

  console.log('\n--- 1. Valid Native JWT Authentication ---');
  const { context: ctx1, request: req1 } = createMockExecutionContext({
    headers: { authorization: `Bearer ${validNativeToken}` },
  });
  const res1 = await authGuard.canActivate(ctx1);
  assert(res1 === true, 'Valid native JWT authenticates successfully');
  assert(req1.user !== undefined && req1.user.id === activeNativeUser.id, 'Native JWT loads user by JWT payload.sub');
  assert(req1.user.firebaseUid === null, 'Native JWT does not require Firebase UID');
  assert(req1.user.email === 'active.native@bracketchamp.com', 'Native JWT populates request.user');
  assert(req1.firebaseUser === undefined, 'Native JWT does not populate request.firebaseUser');

  console.log('\n--- 2. Non-existent and Expired Native JWT ---');
  const { context: ctx2 } = createMockExecutionContext({
    headers: { authorization: `Bearer ${nonExistentNativeToken}` },
  });
  let nonExistentRejected = false;
  try {
    await authGuard.canActivate(ctx2);
  } catch (err: any) {
    nonExistentRejected = true;
    assert(err.status === 401, `Non-existent native user rejected: ${err.message}`);
  }
  assert(nonExistentRejected === true, 'Non-existent native JWT user is rejected with 401');

  const { context: ctx3 } = createMockExecutionContext({
    headers: { authorization: `Bearer ${expiredNativeToken}` },
  });
  let expiredRejected = false;
  try {
    await authGuard.canActivate(ctx3);
  } catch (err: any) {
    expiredRejected = true;
    assert(err.status === 401, `Expired native JWT rejected: ${err.message}`);
  }
  assert(expiredRejected === true, 'Expired native JWT is rejected with 401');

  console.log('\n--- 3. Fallback to Firebase Verification ---');
  const { context: ctx4, request: req4 } = createMockExecutionContext({
    headers: { authorization: `Bearer ${validFbTokenActive}` },
  });
  const res4 = await authGuard.canActivate(ctx4);
  assert(res4 === true, 'Invalid native JWT falls back to Firebase and succeeds');
  assert(req4.firebaseUser !== undefined && req4.firebaseUser.uid === 'firebase_uid_active', 'Firebase token populates request.firebaseUser');
  assert(req4.user !== undefined && req4.user.id === activeFirebaseUser.id, 'Firebase token loads user by firebaseUid');
  assert(req4.user.firebaseUid === 'firebase_uid_active', 'Firebase user attached to request.user');

  console.log('\n--- 4. Firebase User Without Local DB Record (/auth/sync) ---');
  // Allowed on /auth/sync
  const { context: ctxSync, request: reqSync } = createMockExecutionContext({
    headers: { authorization: `Bearer ${validFbTokenUnsynced}` },
    url: '/api/v1/auth/sync',
  });
  const resSync = await authGuard.canActivate(ctxSync);
  assert(resSync === true, 'Firebase user without local DB record is allowed for /auth/sync');
  assert(reqSync.firebaseUser.uid === 'firebase_uid_brand_new_unsynced', 'request.firebaseUser populated on /auth/sync');
  assert(reqSync.user === null, 'request.user is null on /auth/sync before DB synchronization');

  // Rejected on normal endpoints
  const { context: ctxNormal } = createMockExecutionContext({
    headers: { authorization: `Bearer ${validFbTokenUnsynced}` },
    url: '/api/v1/tournaments',
  });
  let unsyncedRejected = false;
  try {
    await authGuard.canActivate(ctxNormal);
  } catch (err: any) {
    unsyncedRejected = true;
    assert(err.status === 401 && err.message.includes('/auth/sync'), `Unsynced user rejected on protected endpoint: ${err.message}`);
  }
  assert(unsyncedRejected === true, 'Firebase user without local DB record is rejected on normal protected endpoints');

  console.log('\n--- 5. Account Status Restrictions (Suspended/Deleted) ---');
  // Suspended native user
  const { context: ctxSuspendedNat } = createMockExecutionContext({
    headers: { authorization: `Bearer ${suspendedNativeToken}` },
  });
  let suspendedNatRejected = false;
  try {
    await authGuard.canActivate(ctxSuspendedNat);
  } catch (err: any) {
    suspendedNatRejected = true;
    assert(err.status === 401 && err.message.includes('suspended or deactivated'), `Suspended native user rejected: ${err.message}`);
  }
  assert(suspendedNatRejected === true, 'Suspended native user is rejected');

  // Deleted native user
  const { context: ctxDeletedNat } = createMockExecutionContext({
    headers: { authorization: `Bearer ${deletedNativeToken}` },
  });
  let deletedNatRejected = false;
  try {
    await authGuard.canActivate(ctxDeletedNat);
  } catch (err: any) {
    deletedNatRejected = true;
    assert(err.status === 401 && err.message.includes('suspended or deactivated'), `Deleted native user rejected: ${err.message}`);
  }
  assert(deletedNatRejected === true, 'Deleted native user is rejected');

  // Suspended Firebase user
  const { context: ctxSuspendedFb } = createMockExecutionContext({
    headers: { authorization: `Bearer ${validFbTokenSuspended}` },
  });
  let suspendedFbRejected = false;
  try {
    await authGuard.canActivate(ctxSuspendedFb);
  } catch (err: any) {
    suspendedFbRejected = true;
    assert(err.status === 401 && err.message.includes('suspended or deactivated'), `Suspended Firebase user rejected: ${err.message}`);
  }
  assert(suspendedFbRejected === true, 'Suspended Firebase user behavior remains compatible with existing guard');

  console.log('\n--- 6. Invalid Token for Both Systems ---');
  const { context: ctxGarbage } = createMockExecutionContext({
    headers: { authorization: 'Bearer completely_garbage_token_xyz' },
  });
  let garbageRejected = false;
  try {
    await authGuard.canActivate(ctxGarbage);
  } catch (err: any) {
    garbageRejected = true;
    assert(err.status === 401, `Invalid token for both systems rejected: ${err.message}`);
  }
  assert(garbageRejected === true, 'Invalid token for both systems is rejected with 401');

  // Missing Authorization header
  const { context: ctxMissing } = createMockExecutionContext({
    headers: {},
  });
  let missingRejected = false;
  try {
    await authGuard.canActivate(ctxMissing);
  } catch (err: any) {
    missingRejected = true;
    assert(err.status === 401, `Missing Authorization header rejected: ${err.message}`);
  }
  assert(missingRejected === true, 'Missing Authorization header is rejected');

  console.log('\n--- 7. OptionalAuthGuard Verification ---');
  // No token -> returns true, request.user remains undefined
  const { context: optCtxNoToken, request: optReqNoToken } = createMockExecutionContext({
    headers: {},
  });
  const optRes1 = await optionalAuthGuard.canActivate(optCtxNoToken);
  assert(optRes1 === true, 'OptionalAuthGuard with no token returns true');
  assert(optReqNoToken.user === undefined, 'request.user remains undefined when no token provided');

  // Valid native JWT -> populates request.user, returns true
  const { context: optCtxNative, request: optReqNative } = createMockExecutionContext({
    headers: { authorization: `Bearer ${validNativeToken}` },
  });
  const optRes2 = await optionalAuthGuard.canActivate(optCtxNative);
  assert(optRes2 === true, 'OptionalAuthGuard with valid native JWT returns true');
  assert(optReqNative.user !== undefined && optReqNative.user.id === activeNativeUser.id, 'OptionalAuthGuard populates request.user with native user');

  // Valid Firebase token -> populates request.user and request.firebaseUser, returns true
  const { context: optCtxFb, request: optReqFb } = createMockExecutionContext({
    headers: { authorization: `Bearer ${validFbTokenActive}` },
  });
  const optRes3 = await optionalAuthGuard.canActivate(optCtxFb);
  assert(optRes3 === true, 'OptionalAuthGuard with valid Firebase token returns true');
  assert(optReqFb.user !== undefined && optReqFb.user.id === activeFirebaseUser.id, 'OptionalAuthGuard populates request.user with Firebase user');
  assert(optReqFb.firebaseUser !== undefined && optReqFb.firebaseUser.uid === 'firebase_uid_active', 'OptionalAuthGuard populates request.firebaseUser');

  // Invalid/expired token -> returns true without throwing, user remains undefined
  const { context: optCtxInvalid, request: optReqInvalid } = createMockExecutionContext({
    headers: { authorization: 'Bearer invalid_or_expired_token' },
  });
  const optRes4 = await optionalAuthGuard.canActivate(optCtxInvalid);
  assert(optRes4 === true, 'OptionalAuthGuard with invalid token returns true without throwing');
  assert(optReqInvalid.user === undefined, 'request.user remains undefined for invalid token');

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
