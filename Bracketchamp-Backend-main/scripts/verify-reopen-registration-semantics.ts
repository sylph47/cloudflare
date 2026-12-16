import assert from 'assert';
import { TournamentsService } from '../src/modules/tournaments/tournaments.service';
import { RegistrationsService } from '../src/modules/registrations/registrations.service';
import { BracketsService } from '../src/modules/brackets/brackets.service';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { TeamsService } from '../src/modules/teams/teams.service';
import {
  TournamentStatus,
  TournamentFormat,
  RegistrationStatus,
  ParticipantType,
  InvitationStatus,
} from '@prisma/client';

console.log('===================================================================');
console.log('VERIFYING REOPEN REGISTRATION BACKEND SEMANTICS (STEP 24I)');
console.log('===================================================================');

class MockPrismaService {
  public tournaments: any[] = [];
  public users: any[] = [];
  public playerProfiles: any[] = [];
  public organizerProfiles: any[] = [];
  public tournamentSettingsList: any[] = [];
  public registrations: any[] = [];
  public tournamentRuleSets: any[] = [];
  public brackets: any[] = [];
  public bracketMatches: any[] = [];
  public notifications: any[] = [];
  public teams: any[] = [];
  public teamMembers: any[] = [];

  tournament = {
    findUnique: async (args: any) => {
      const t = this.tournaments.find((x) => x.id === args.where.id);
      if (!t) return null;
      const res = { ...t };
      if (args.include?.settings) {
        res.settings = this.tournamentSettingsList.find((s) => s.tournamentId === t.id) || t.settings || null;
      }
      if (args.include?.organizerProfile) {
        res.organizerProfile = this.organizerProfiles.find((o) => o.id === t.organizerProfileId) || null;
      }
      if (args.include?.ruleSet) {
        res.ruleSet = this.tournamentRuleSets.find((rs) => rs.tournamentId === t.id) || null;
      }
      if (args.include?.bracket) {
        res.bracket = this.brackets.find((b) => b.tournamentId === t.id) || null;
      }
      if (args.include?.registrations) {
        res.registrations = this.registrations.filter((r) => r.tournamentId === t.id);
      }
      return res;
    },
    update: async (args: any) => {
      const t = this.tournaments.find((x) => x.id === args.where.id);
      if (!t) throw new Error('Tournament not found');
      if (args.data.status) t.status = args.data.status;

      let settingsRecord = this.tournamentSettingsList.find((s) => s.tournamentId === t.id);
      if (!settingsRecord) {
        settingsRecord = { tournamentId: t.id, ...(t.settings || {}) };
        this.tournamentSettingsList.push(settingsRecord);
      }

      const settingsUpdate = args.data.settings?.upsert?.update || args.data.settings?.update;
      if (settingsUpdate) {
        Object.assign(settingsRecord, settingsUpdate);
        t.settings = settingsRecord;
      }

      return this.tournament.findUnique(args);
    },
    findMany: async () => this.tournaments,
  };

  tournamentSettings = {
    findUnique: async (args: any) => {
      return this.tournamentSettingsList.find((s) => s.tournamentId === args.where.tournamentId) || null;
    },
  };

  registration = {
    findMany: async (args: any) => {
      let regs = this.registrations.filter((r) => r.tournamentId === args.where?.tournamentId);
      if (args.where?.status) {
        regs = regs.filter((r) => r.status === args.where.status);
      }
      return regs;
    },
    count: async (args: any) => {
      return this.registrations.filter(
        (r) => r.tournamentId === args.where.tournamentId && 
          (args.where.status?.in ? args.where.status.in.includes(r.status) : r.status === args.where.status)
      ).length;
    },
    findFirst: async (args: any) => {
      return this.registrations.find(
        (r) => r.tournamentId === args.where.tournamentId && r.playerProfileId === args.where.playerProfileId
      ) || null;
    },
    create: async (args: any) => {
      const newReg = {
        id: `reg-${Date.now()}-${Math.random()}`,
        ...args.data,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      this.registrations.push(newReg);
      return newReg;
    },
  };

  bracket = {
    updateMany: async () => ({ count: 0 }),
  };

  tournamentStage = {
    deleteMany: async () => ({ count: 0 }),
  };

  playerProfile = {
    findUnique: async (args: any) => {
      return this.playerProfiles.find((p) => p.userId === args.where.userId || p.id === args.where.id) || null;
    },
    create: async (args: any) => {
      const p = { id: `profile-${Date.now()}`, ...args.data };
      this.playerProfiles.push(p);
      return p;
    },
  };

  user = {
    findUnique: async (args: any) => {
      return this.users.find((u) => u.id === args.where.id) || null;
    },
  };
}

async function runTests() {
  const mockPrisma = new MockPrismaService();
  const bracketsService = new BracketsService(mockPrisma as any);
  const notificationsService = new NotificationsService(mockPrisma as any);
  const mockAuditLogsService = { recordLog: async () => {} };
  const mockWebhooksService = { trigger: () => ({ catch: () => {} }) };
  const mockCacheService = { invalidateTournament: async () => {} };

  const tournamentsService = new TournamentsService(
    mockPrisma as any,
    null as any, // roundRobinFixtureService
    null as any, // roundRobinStandingsService
    bracketsService,
    mockAuditLogsService as any,
    mockWebhooksService as any,
    mockCacheService as any,
    null as any // configService
  );
  const teamsService = new TeamsService(mockPrisma as any, notificationsService);
  const mockNotificationsService = { notify: async () => {} };
  const registrationsService = new RegistrationsService(
    mockPrisma as any,
    mockNotificationsService as any,
    mockAuditLogsService as any,
    mockCacheService as any
  );

  const orgUser = { id: 'org-1', email: 'org@test.com' };
  const orgProfile = { id: 'org-profile-1', userId: orgUser.id };
  mockPrisma.users.push(orgUser);
  mockPrisma.organizerProfiles.push(orgProfile);

  const playerUser = { id: 'player-1', email: 'player@test.com' };
  const playerProfile = { id: 'player-profile-1', userId: playerUser.id, displayName: 'Player One' };
  mockPrisma.users.push(playerUser);
  mockPrisma.playerProfiles.push(playerProfile);

  const pastDate = new Date(Date.now() - 3600000); // 1 hour ago
  const futureDate = new Date(Date.now() + 86400000); // 24 hours in future

  // ---------------------------------------------------------------------------
  // CASE 1: status=CLOSED, registrationEnd=past -> reopen
  // EXPECTED: status=OPEN, registrationEnd=null, isRegistrationOpen=true, canRegister=true, registrationCloseReason=null
  // ---------------------------------------------------------------------------
  console.log('\n--- CASE 1: Reopen with expired past registrationEnd ---');
  const tCase1 = {
    id: 't-case-1',
    name: 'Tournament Case 1',
    status: TournamentStatus.REGISTRATION_CLOSED,
    organizerProfileId: orgProfile.id,
    format: TournamentFormat.SINGLE_ELIMINATION,
    settings: {
      tournamentId: 't-case-1',
      registrationEnd: pastDate,
      maxParticipants: null,
      minParticipants: 2,
      allowSoloPlayers: true,
      allowTeams: false,
      allowLateRegistration: false,
    },
  };
  mockPrisma.tournaments.push(tCase1);
  mockPrisma.tournamentSettingsList.push({ ...tCase1.settings });

  const reopenResult1 = await tournamentsService.update('t-case-1', orgUser.id, {
    status: TournamentStatus.REGISTRATION_OPEN,
  });

  assert.strictEqual(reopenResult1.status, TournamentStatus.REGISTRATION_OPEN, 'status must be REGISTRATION_OPEN');
  assert.strictEqual(reopenResult1.settings.registrationEnd, null, 'expired registrationEnd must be cleared to null');
  assert.strictEqual(reopenResult1.isRegistrationOpen, true, 'isRegistrationOpen must be true');
  assert.strictEqual(reopenResult1.canRegister, true, 'canRegister must be true');
  assert.strictEqual(reopenResult1.registrationCloseReason, null, 'registrationCloseReason must be null');
  console.log('  ✓ PASSED: Case 1 - Expired past registrationEnd successfully cleared to null, registration open and eligible');

  // ---------------------------------------------------------------------------
  // CASE 2: status=CLOSED, registrationEnd=future -> reopen
  // EXPECTED: status=OPEN, future registrationEnd preserved, isRegistrationOpen=true, canRegister=true
  // ---------------------------------------------------------------------------
  console.log('\n--- CASE 2: Reopen with future registrationEnd ---');
  const tCase2 = {
    id: 't-case-2',
    name: 'Tournament Case 2',
    status: TournamentStatus.REGISTRATION_CLOSED,
    organizerProfileId: orgProfile.id,
    format: TournamentFormat.SINGLE_ELIMINATION,
    settings: {
      tournamentId: 't-case-2',
      registrationEnd: futureDate,
      maxParticipants: null,
      minParticipants: 2,
      allowSoloPlayers: true,
      allowTeams: false,
      allowLateRegistration: false,
    },
  };
  mockPrisma.tournaments.push(tCase2);
  mockPrisma.tournamentSettingsList.push({ ...tCase2.settings });

  const reopenResult2 = await tournamentsService.update('t-case-2', orgUser.id, {
    status: TournamentStatus.REGISTRATION_OPEN,
  });

  assert.strictEqual(reopenResult2.status, TournamentStatus.REGISTRATION_OPEN, 'status must be REGISTRATION_OPEN');
  assert(reopenResult2.settings.registrationEnd !== null, 'future registrationEnd must NOT be cleared');
  assert.strictEqual(
    new Date(reopenResult2.settings.registrationEnd).getTime(),
    futureDate.getTime(),
    'future registrationEnd must be preserved exact value'
  );
  assert.strictEqual(reopenResult2.isRegistrationOpen, true, 'isRegistrationOpen must be true');
  assert.strictEqual(reopenResult2.canRegister, true, 'canRegister must be true');
  console.log('  ✓ PASSED: Case 2 - Future registrationEnd preserved, registration open and eligible');

  // ---------------------------------------------------------------------------
  // CASE 3: status=CLOSED, registrationEnd=past -> Extend Registration with explicit future date
  // EXPECTED: status=OPEN, explicit future date preserved, isRegistrationOpen=true
  // ---------------------------------------------------------------------------
  console.log('\n--- CASE 3: Extend Registration with explicit future date ---');
  const newExplicitFutureDate = new Date(Date.now() + 172800000); // 48 hours in future
  const tCase3 = {
    id: 't-case-3',
    name: 'Tournament Case 3',
    status: TournamentStatus.REGISTRATION_CLOSED,
    organizerProfileId: orgProfile.id,
    format: TournamentFormat.SINGLE_ELIMINATION,
    settings: {
      tournamentId: 't-case-3',
      registrationEnd: pastDate,
      maxParticipants: null,
      minParticipants: 2,
      allowSoloPlayers: true,
      allowTeams: false,
      allowLateRegistration: false,
    },
  };
  mockPrisma.tournaments.push(tCase3);
  mockPrisma.tournamentSettingsList.push({ ...tCase3.settings });

  const extendResult3 = await tournamentsService.update('t-case-3', orgUser.id, {
    status: TournamentStatus.REGISTRATION_OPEN,
    settings: {
      registrationEnd: newExplicitFutureDate.toISOString(),
    },
  });

  assert.strictEqual(extendResult3.status, TournamentStatus.REGISTRATION_OPEN, 'status must be REGISTRATION_OPEN');
  assert(extendResult3.settings.registrationEnd !== null, 'explicit future date must not be null');
  assert.strictEqual(
    new Date(extendResult3.settings.registrationEnd).getTime(),
    newExplicitFutureDate.getTime(),
    'explicit future date must match provided date'
  );
  assert.strictEqual(extendResult3.isRegistrationOpen, true, 'isRegistrationOpen must be true');
  console.log('  ✓ PASSED: Case 3 - Explicit future registrationEnd preserved, registration open');

  // ---------------------------------------------------------------------------
  // CASE 4: status=OPEN, registrationEnd=past -> close
  // EXPECTED: status=CLOSED, registrationEnd unchanged
  // ---------------------------------------------------------------------------
  console.log('\n--- CASE 4: Close Registration does NOT clear or modify registrationEnd ---');
  const tCase4 = {
    id: 't-case-4',
    name: 'Tournament Case 4',
    status: TournamentStatus.REGISTRATION_OPEN,
    organizerProfileId: orgProfile.id,
    format: TournamentFormat.SINGLE_ELIMINATION,
    settings: {
      tournamentId: 't-case-4',
      registrationEnd: pastDate,
      maxParticipants: null,
      minParticipants: 2,
      allowSoloPlayers: true,
      allowTeams: false,
      allowLateRegistration: false,
    },
  };
  mockPrisma.tournaments.push(tCase4);
  mockPrisma.tournamentSettingsList.push({ ...tCase4.settings });

  const closeResult4 = await tournamentsService.update('t-case-4', orgUser.id, {
    status: TournamentStatus.REGISTRATION_CLOSED,
  });

  assert.strictEqual(closeResult4.status, TournamentStatus.REGISTRATION_CLOSED, 'status must be REGISTRATION_CLOSED');
  assert.strictEqual(
    new Date(closeResult4.settings.registrationEnd).getTime(),
    pastDate.getTime(),
    'registrationEnd must be completely unchanged by Close Registration'
  );
  console.log('  ✓ PASSED: Case 4 - Close Registration leaves registrationEnd intact');

  // ---------------------------------------------------------------------------
  // CASE 5: status=OPEN, registrationEnd=null -> registration attempt
  // EXPECTED: normal registration eligibility succeeds when capacity/other rules permit
  // ---------------------------------------------------------------------------
  console.log('\n--- CASE 5: Registration attempt when registrationEnd=null ---');
  const tCase5 = {
    id: 't-case-5',
    name: 'Tournament Case 5',
    status: TournamentStatus.REGISTRATION_OPEN,
    organizerProfileId: orgProfile.id,
    format: TournamentFormat.SINGLE_ELIMINATION,
    settings: {
      tournamentId: 't-case-5',
      registrationEnd: null,
      maxParticipants: 10,
      minParticipants: 2,
      allowSoloPlayers: true,
      allowTeams: false,
      allowLateRegistration: false,
    },
  };
  mockPrisma.tournaments.push(tCase5);
  mockPrisma.tournamentSettingsList.push({ ...tCase5.settings });

  const regAttempt5 = await registrationsService.registerPlayer('t-case-5', playerUser.id, {});
  assert(regAttempt5 && regAttempt5.id, 'Registration must succeed when registrationEnd is null');
  console.log('  ✓ PASSED: Case 5 - Solo player registration succeeds when registrationEnd=null');

  // ---------------------------------------------------------------------------
  // CASE 6: status=OPEN, registrationEnd=past -> registration attempt after reopen
  // EXPECTED: must NOT return "Registration has closed for this tournament."
  // ---------------------------------------------------------------------------
  console.log('\n--- CASE 6: Registration attempt after reopen from expired deadline ---');
  const player2 = { id: 'player-2', email: 'p2@test.com' };
  const p2Profile = { id: 'profile-2', userId: player2.id, displayName: 'Player Two' };
  mockPrisma.users.push(player2);
  mockPrisma.playerProfiles.push(p2Profile);

  const tCase6 = {
    id: 't-case-6',
    name: 'Tournament Case 6',
    status: TournamentStatus.REGISTRATION_CLOSED,
    organizerProfileId: orgProfile.id,
    format: TournamentFormat.SINGLE_ELIMINATION,
    settings: {
      tournamentId: 't-case-6',
      registrationEnd: pastDate, // expired!
      maxParticipants: null,
      minParticipants: 2,
      allowSoloPlayers: true,
      allowTeams: false,
      allowLateRegistration: false,
    },
  };
  mockPrisma.tournaments.push(tCase6);
  mockPrisma.tournamentSettingsList.push({ ...tCase6.settings });

  // Before reopen: attempt should fail because status is CLOSED and deadline is past
  await assert.rejects(
    async () => {
      await registrationsService.registerPlayer('t-case-6', player2.id, {});
    },
    (err: any) => {
      assert(err.message.includes('Registration has closed for this tournament.'));
      return true;
    },
    'Registration must be rejected before reopen'
  );

  // Now organizer reopens tournament:
  await tournamentsService.update('t-case-6', orgUser.id, {
    status: TournamentStatus.REGISTRATION_OPEN,
  });

  // After reopen: attempt MUST succeed!
  const regSuccess6 = await registrationsService.registerPlayer('t-case-6', player2.id, {});
  assert(regSuccess6 && regSuccess6.id, 'Registration must succeed after reopen');
  console.log('  ✓ PASSED: Case 6 - Registration successfully accepted after Reopen Registration (expired deadline cleared)');

  console.log('\n===================================================================');
  console.log('ALL 6 END-TO-END CONTRACT SCENARIOS VERIFIED SUCCESSFULLY');
  console.log('===================================================================');
}

runTests().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
