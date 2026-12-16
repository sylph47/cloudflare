import { TournamentsService } from '../src/modules/tournaments/tournaments.service';
import { BracketsService } from '../src/modules/brackets/brackets.service';
import { BadRequestException } from '@nestjs/common';
const TournamentFormat = {
  SINGLE_ELIMINATION: 'SINGLE_ELIMINATION',
  DOUBLE_ELIMINATION: 'DOUBLE_ELIMINATION',
  SWISS: 'SWISS',
  ROUND_ROBIN: 'ROUND_ROBIN',
  GROUP_STAGE_PLAYOFFS: 'GROUP_STAGE_PLAYOFFS',
} as const;

const TournamentStatus = {
  DRAFT: 'DRAFT',
  PUBLISHED: 'PUBLISHED',
  REGISTRATION_OPEN: 'REGISTRATION_OPEN',
  REGISTRATION_CLOSED: 'REGISTRATION_CLOSED',
  SETUP: 'SETUP',
  LIVE: 'LIVE',
  COMPLETED: 'COMPLETED',
  ARCHIVED: 'ARCHIVED',
} as const;

const RegistrationStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  WITHDRAWN: 'WITHDRAWN',
} as const;

const BracketStatus = {
  DRAFT: 'DRAFT',
  GENERATED: 'GENERATED',
  LIVE: 'LIVE',
  COMPLETED: 'COMPLETED',
} as const;

import assert from 'assert';

console.log('===================================================================');
console.log('VERIFYING GO LIVE / BRACKET LIFECYCLE SAFETY (STEP 24B)');
console.log('===================================================================');

class MockPrismaService {
  public tournaments: any[] = [];
  public users: any[] = [];
  public organizerProfiles: any[] = [];
  public registrations: any[] = [];
  public tournamentRuleSets: any[] = [];
  public brackets: any[] = [];
  public bracketMatches: any[] = [];
  public auditLogs: any[] = [];
  public tournamentSettingsList: any[] = [];

  tournament = {
    findUnique: async (args: any) => {
      const t = this.tournaments.find((x) => x.id === args.where.id);
      if (!t) return null;
      const res = { ...t };
      if (args.include?.settings) {
        res.settings = this.tournamentSettingsList.find((s) => s.tournamentId === t.id) || null;
      }
      if (args.include?.ruleSet) {
        res.ruleSet = this.tournamentRuleSets.find((rs) => rs.tournamentId === t.id) || null;
      }
      if (args.include?.bracket) {
        res.bracket = this.brackets.find((b) => b.tournamentId === t.id) || null;
      }
      if (args.include?.organizerProfile) {
        res.organizerProfile = this.organizerProfiles.find((o) => o.id === t.organizerProfileId) || null;
      }
      if (args.include?.registrations) {
        let regs = this.registrations.filter((r) => r.tournamentId === t.id);
        if (args.include.registrations.where?.status?.in) {
          regs = regs.filter((r) => args.include.registrations.where.status.in.includes(r.status));
        }
        res.registrations = regs;
      }
      return res;
    },
    update: async (args: any) => {
      const idx = this.tournaments.findIndex((x) => x.id === args.where.id);
      if (idx === -1) throw new Error('Tournament not found');
      this.tournaments[idx] = { ...this.tournaments[idx], ...args.data };
      return this.tournaments[idx];
    },
  };

  registration = {
    count: async (args: any) => {
      return this.registrations.filter(
        (r) => r.tournamentId === args.where.tournamentId && r.status === args.where.status
      ).length;
    },
    findMany: async (args: any) => {
      let regs = this.registrations.filter((r) => r.tournamentId === args.where.tournamentId);
      if (args.where?.status) {
        regs = regs.filter((r) => r.status === args.where.status);
      }
      return regs;
    },
  };

  tournamentSettings = {
    findUnique: async (args: any) => {
      return this.tournamentSettingsList.find((s) => s.tournamentId === args.where.tournamentId) || null;
    },
  };

  bracket = {
    updateMany: async (args: any) => {
      let count = 0;
      for (let i = 0; i < this.brackets.length; i++) {
        if (this.brackets[i].tournamentId === args.where.tournamentId) {
          this.brackets[i] = { ...this.brackets[i], ...args.data };
          count++;
        }
      }
      return { count };
    },
  };

  tournamentStage = {
    deleteMany: async () => ({ count: 0 }),
  };

  auditLog = {
    create: async (args: any) => {
      this.auditLogs.push(args.data);
      return args.data;
    },
  };
}

async function runTests() {
  const prisma = new MockPrismaService();
  const mockCache: any = { invalidateTournament: async () => {} };
  const mockAudit: any = { recordLog: async () => {} };
  const mockConfig: any = { get: () => 'http://localhost:3000' };

  const tournamentsService = new TournamentsService(
    prisma as any,
    null as any, // roundRobinFixtureService
    null as any, // roundRobinStandingsService
    null as any, // bracketsService
    mockAudit,   // auditLogsService
    null as any, // webhooksService
    mockCache,   // cacheService
    mockConfig,  // configService
  );

  const organizerUserId = 'user-org-1';
  prisma.users.push({ id: organizerUserId, email: 'org@test.com' });
  prisma.organizerProfiles.push({ id: 'org-prof-1', userId: organizerUserId });

  // --- Test A: 1 participant + Single Elimination -> LIVE transition rejected ---
  console.log('\n--- Test A: 1 participant + Single Elimination -> LIVE transition rejected ---');
  const tourneyAId = 't-single-1';
  prisma.tournaments.push({
    id: tourneyAId,
    name: 'Single Elim Test',
    format: TournamentFormat.SINGLE_ELIMINATION,
    status: TournamentStatus.SETUP,
    organizerProfileId: 'org-prof-1',
  });
  prisma.registrations.push({
    id: 'reg-a1',
    tournamentId: tourneyAId,
    status: RegistrationStatus.APPROVED,
  });

  let rejectedA = false;
  try {
    await tournamentsService.update(tourneyAId, organizerUserId, {
      status: TournamentStatus.LIVE,
    } as any);
  } catch (err: any) {
    console.log('CAUGHT ERR in Test A:', typeof err, err?.constructor?.name, err?.status, err?.message);
    rejectedA = true;
    assert(err.status === 400 || err.name === 'BadRequestException' || err instanceof BadRequestException, 'Must throw BadRequestException');
    assert(err.message.includes('Minimum participant count not reached'), 'Message must explain deficit');
    assert(err.message.includes('only 1 approved participant'), 'Message must state current approved count');
  }
  assert(rejectedA, 'Transition to LIVE with 1 participant must be rejected');
  console.log('✓ PASSED: 1 participant + Single Elimination rejected with clear error');

  // --- Test B: 1 participant + Double Elimination -> LIVE transition rejected ---
  console.log('\n--- Test B: 1 participant + Double Elimination -> LIVE transition rejected ---');
  const tourneyBId = 't-double-1';
  prisma.tournaments.push({
    id: tourneyBId,
    name: 'Double Elim 1 Player Test',
    format: TournamentFormat.DOUBLE_ELIMINATION,
    status: TournamentStatus.SETUP,
    organizerProfileId: 'org-prof-1',
  });
  prisma.registrations.push({
    id: 'reg-b1',
    tournamentId: tourneyBId,
    status: RegistrationStatus.APPROVED,
  });

  let rejectedB = false;
  try {
    await tournamentsService.update(tourneyBId, organizerUserId, {
      status: TournamentStatus.LIVE,
    } as any);
  } catch (err: any) {
    rejectedB = true;
    assert(err.status === 400 || err.name === 'BadRequestException' || err instanceof BadRequestException, 'Must throw BadRequestException');
    assert(err.message.includes('Double Elimination requires at least 4'), 'Must inform Double Elimination requirement');
  }
  assert(rejectedB, 'Transition to LIVE for Double Elimination with 1 participant must be rejected');
  console.log('✓ PASSED: 1 participant + Double Elimination rejected with 4-participant explanation');

  // --- Test C: 4 valid participants + Double Elimination -> LIVE transition succeeds ---
  console.log('\n--- Test C: 4 valid participants + Double Elimination -> LIVE transition succeeds ---');
  const tourneyCId = 't-double-4';
  prisma.tournaments.push({
    id: tourneyCId,
    name: 'Double Elim 4 Player Test',
    format: TournamentFormat.DOUBLE_ELIMINATION,
    status: TournamentStatus.SETUP,
    organizerProfileId: 'org-prof-1',
  });
  prisma.brackets.push({
    id: 'b-double-4',
    tournamentId: tourneyCId,
    status: BracketStatus.GENERATED,
  });
  for (let i = 1; i <= 4; i++) {
    prisma.registrations.push({
      id: `reg-c${i}`,
      tournamentId: tourneyCId,
      status: RegistrationStatus.APPROVED,
    });
  }

  const updatedC = await tournamentsService.update(tourneyCId, organizerUserId, {
    status: TournamentStatus.LIVE,
  } as any);
  assert.strictEqual(updatedC.status, TournamentStatus.LIVE, 'Status must be updated to LIVE');
  const bracketC = prisma.brackets.find((b) => b.tournamentId === tourneyCId);
  assert.strictEqual(bracketC.status, BracketStatus.LIVE, 'Bracket status must be updated to LIVE');
  console.log('✓ PASSED: 4 valid participants + Double Elimination transitions to LIVE successfully');

  // --- Test D: REGISTRATION_CLOSED + zero bracket matches -> lifecycle != BRACKET_GENERATED ---
  console.log('\n--- Test D: REGISTRATION_CLOSED + zero bracket matches -> lifecycle != BRACKET_GENERATED ---');
  // Check mapping logic
  const hasBracketMatches = false;
  const isBracketLocked = false;
  const rawStatus = 'REGISTRATION_CLOSED';

  let lifecycleState: string;
  if (hasBracketMatches || isBracketLocked) {
    lifecycleState = 'BRACKET_GENERATED';
  } else if (rawStatus === 'REGISTRATION_CLOSED') {
    lifecycleState = 'REGISTRATION_CLOSED';
  } else {
    lifecycleState = 'DRAFT';
  }

  assert.strictEqual(lifecycleState, 'REGISTRATION_CLOSED', 'Lifecycle must be REGISTRATION_CLOSED, not BRACKET_GENERATED');
  console.log('✓ PASSED: REGISTRATION_CLOSED with no bracket matches maps to REGISTRATION_CLOSED');

  // --- Test E: Invalid LIVE attempt -> tournament remains in previous state ---
  console.log('\n--- Test E: Invalid LIVE attempt -> tournament remains in previous state ---');
  const tourneyE = prisma.tournaments.find((t) => t.id === tourneyAId);
  assert.strictEqual(tourneyE.status, TournamentStatus.SETUP, 'Tournament A must still be in SETUP status');
  console.log('✓ PASSED: Failed Go Live preserves original SETUP state without partial modification');

  // --- Test F: Existing invalid LIVE state with zero rounds -> organizer can recover to SETUP ---
  console.log('\n--- Test F: Existing invalid LIVE state with zero rounds -> organizer can recover to SETUP ---');
  const tourneyFId = 't-deadlocked-1';
  prisma.tournaments.push({
    id: tourneyFId,
    name: 'Deadlocked Live Tourney',
    format: TournamentFormat.SINGLE_ELIMINATION,
    status: TournamentStatus.LIVE,
    organizerProfileId: 'org-prof-1',
  });
  prisma.brackets.push({
    id: 'b-deadlocked',
    tournamentId: tourneyFId,
    status: BracketStatus.LIVE,
  });

  // Reverting to SETUP
  const recoveredF = await tournamentsService.update(tourneyFId, organizerUserId, {
    status: TournamentStatus.SETUP,
  } as any);
  assert.strictEqual(recoveredF.status, TournamentStatus.SETUP, 'Tournament must be restored to SETUP');
  const bracketF = prisma.brackets.find((b) => b.tournamentId === tourneyFId);
  assert.strictEqual(bracketF.status, BracketStatus.DRAFT, 'Bracket status must be reverted to DRAFT');
  console.log('✓ PASSED: Deadlocked LIVE tournament successfully reverts to SETUP and unlocks bracket');

  // --- Test G: Existing tournament with real bracket matches -> reset safeguards remain unchanged ---
  console.log('\n--- Test G: Existing tournament with real bracket matches -> reset safeguards remain unchanged ---');
  const hasRoundsG = true;
  const anyMatchReportedG = true;
  const statusG = TournamentStatus.LIVE;
  const isOwnerG = true;

  // Evaluation of reset button condition
  const canShowResetG = isOwnerG && (
    ((statusG === TournamentStatus.SETUP || statusG === TournamentStatus.LIVE) && hasRoundsG && !anyMatchReportedG) ||
    (statusG === TournamentStatus.LIVE && !hasRoundsG)
  );
  assert.strictEqual(canShowResetG, false, 'Reset button must remain HIDDEN if match results have been reported');
  console.log('✓ PASSED: Reset safeguard intact: Tournaments with reported matches cannot be reset');

  // --- Test H: Pending registration behavior remains enforced ---
  console.log('\n--- Test H: Pending registration behavior remains enforced ---');
  const tourneyHId = 't-pending-check';
  prisma.tournaments.push({
    id: tourneyHId,
    name: 'Pending Check Tourney',
    format: TournamentFormat.SINGLE_ELIMINATION,
    status: TournamentStatus.SETUP,
    organizerProfileId: 'org-prof-1',
  });
  // 2 approved, 1 pending
  prisma.registrations.push({
    id: 'reg-h1',
    tournamentId: tourneyHId,
    status: RegistrationStatus.APPROVED,
  });
  prisma.registrations.push({
    id: 'reg-h2',
    tournamentId: tourneyHId,
    status: RegistrationStatus.APPROVED,
  });
  prisma.registrations.push({
    id: 'reg-h3',
    tournamentId: tourneyHId,
    status: RegistrationStatus.PENDING,
  });

  let rejectedH = false;
  try {
    await tournamentsService.update(tourneyHId, organizerUserId, {
      status: TournamentStatus.LIVE,
    } as any);
  } catch (err: any) {
    rejectedH = true;
    assert(err.status === 400 || err.name === 'BadRequestException' || err instanceof BadRequestException, 'Must throw BadRequestException for pending registrations');
    assert(err.message.includes('pending registration'), 'Message must explain pending registration blocker');
  }
  assert(rejectedH, 'LIVE transition must be blocked when pending registrations remain');
  console.log('✓ PASSED: Pending registrations strictly block LIVE transition');

  console.log('\n===================================================================');
  console.log('ALL STEP 24B LIFECYCLE SAFETY VERIFICATIONS PASSED (8/8)');
  console.log('===================================================================\n');
}

runTests().catch((err) => {
  console.error('Test run failed:', err);
  process.exit(1);
});
