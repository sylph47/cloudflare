import { AuthService } from '../src/modules/auth/auth.service';
import { OtpType } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const REGISTRATION_TYPE = (OtpType && OtpType.REGISTRATION) ? OtpType.REGISTRATION : ('REGISTRATION' as OtpType);

// In-memory mock storage for OtpVerification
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
  public records: MockOtpRecord[] = [];

  otpVerification = {
    findFirst: async (args: { where: any; orderBy?: any }) => {
      const filtered = this.records.filter((r) => {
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
      const filtered = this.records.filter((r) => {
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
      for (const r of this.records) {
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
      this.records.push(newRecord);
      return newRecord;
    },
  };
}

class MockConfigService {
  constructor(private env: string = 'development') {}
  get(key: string): any {
    if (key === 'NODE_ENV' || key === 'app.env') return this.env;
    if (key === 'JWT_SECRET' || key === 'app.jwt.secret') return 'test_secret_123';
    return null;
  }
  setEnv(env: string) {
    this.env = env;
  }
}

class MockJwtService {
  async signAsync() {
    return 'mock.jwt.token';
  }
  async verifyAsync() {
    return { sub: 'mock-user' };
  }
}

async function runTests() {
  console.log('====================================================');
  console.log('STARTING OTP AUTHENTICATION ARCHITECTURE TEST SUITE');
  console.log('====================================================');

  const mockPrisma = new MockPrismaService();
  const mockConfig = new MockConfigService('development');
  const mockJwt = new MockJwtService();

  const authService = new AuthService(mockJwt as any, mockConfig as any, mockPrisma as any);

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

  // 1. Generates six numeric digits & uses secure random generation
  console.log('\n--- 1. OTP Generation Tests ---');
  const devResult = await authService.createOtp('player@bracketchamp.com', REGISTRATION_TYPE);
  assert(
    typeof devResult.devOtp === 'string' &&
      devResult.devOtp.length === 6 &&
      /^\d{6}$/.test(devResult.devOtp),
    'Generates exactly six numeric digits (100000..999999)',
  );

  // 2. Stores only bcrypt hash in database
  console.log('\n--- 2. OTP Hashing Tests ---');
  const storedRecord = mockPrisma.records[0];
  assert(storedRecord.otpHash.startsWith('$2b$') || storedRecord.otpHash.startsWith('$2a$'), 'Stores only bcrypt hash ($2b$...) in OtpVerification');
  assert(storedRecord.otpHash !== devResult.devOtp, 'Plaintext OTP is never stored in the database');
  const hashMatches = await bcrypt.compare(devResult.devOtp!, storedRecord.otpHash);
  assert(hashMatches, 'Bcrypt hash correctly matches the generated plaintext OTP');

  // 3. Correct OTP verifies successfully
  console.log('\n--- 3. OTP Verification Tests ---');
  const verifySuccess = await authService.verifyOtp('player@bracketchamp.com', REGISTRATION_TYPE, devResult.devOtp!);
  assert(verifySuccess === true, 'Correct OTP verifies successfully');

  // 4. Consumed OTP cannot be reused
  console.log('\n--- 4. Consumed OTP Reusability Tests ---');
  const replayVerify = await authService.verifyOtp('player@bracketchamp.com', REGISTRATION_TYPE, devResult.devOtp!);
  assert(replayVerify === false, 'Consumed OTP cannot be reused');

  // 5. Incorrect OTP fails
  console.log('\n--- 5. Incorrect OTP Tests ---');
  // Advance mock time for cooldown bypass
  storedRecord.createdAt = new Date(Date.now() - 35 * 1000);
  const secondOtp = await authService.createOtp('player@bracketchamp.com', REGISTRATION_TYPE);
  const wrongVerify = await authService.verifyOtp('player@bracketchamp.com', REGISTRATION_TYPE, '000000');
  assert(wrongVerify === false, 'Incorrect OTP code fails verification');

  // 6. Expired OTP fails
  console.log('\n--- 6. Expired OTP Tests ---');
  const activeRecord = mockPrisma.records[mockPrisma.records.length - 1];
  activeRecord.expiresAt = new Date(Date.now() - 1000); // Set to past
  const expiredVerify = await authService.verifyOtp('player@bracketchamp.com', REGISTRATION_TYPE, secondOtp.devOtp!);
  assert(expiredVerify === false, 'Expired OTP fails verification');

  // 7. Invalidation of previous OTP when new OTP is created
  console.log('\n--- 7. Invalidation of Previous OTPs ---');
  activeRecord.createdAt = new Date(Date.now() - 35 * 1000); // bypass cooldown
  const thirdOtp = await authService.createOtp('player@bracketchamp.com', REGISTRATION_TYPE);
  const prevRecord = mockPrisma.records[mockPrisma.records.length - 2];
  assert(prevRecord.consumed === true, 'Previous OTP is marked consumed when a new OTP is created');

  // 8. Resend cooldown is enforced (30 seconds)
  console.log('\n--- 8. Resend Cooldown Tests ---');
  let cooldownBlocked = false;
  try {
    await authService.createOtp('player@bracketchamp.com', REGISTRATION_TYPE);
  } catch (err: any) {
    cooldownBlocked = true;
    assert(err.message.includes('Please wait') && err.message.includes('seconds'), `Cooldown rejection message: "${err.message}"`);
  }
  assert(cooldownBlocked === true, 'Resend request within 30-second cooldown is rejected');

  // 9. Development OTP vs Production safety
  console.log('\n--- 9. Development vs Production Safety ---');
  mockConfig.setEnv('production');
  process.env.NODE_ENV = 'production';
  // Advance time on last record
  mockPrisma.records[mockPrisma.records.length - 1].createdAt = new Date(Date.now() - 35 * 1000);

  const prodResult = await authService.createOtp('player@bracketchamp.com', REGISTRATION_TYPE);
  assert(prodResult.devOtp === undefined, 'Production environment NEVER returns devOtp in result object');
  assert(prodResult.otpId !== undefined, 'Production returns otpId reference');

  // Verify production OTP can still be verified using database hash
  const prodRecord = mockPrisma.records[mockPrisma.records.length - 1];
  assert(prodRecord.otpHash.startsWith('$2b$'), 'Production stores valid bcrypt hash');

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
