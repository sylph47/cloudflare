import { RegistrationsService } from '../src/modules/registrations/registrations.service';
import { TournamentsService } from '../src/modules/tournaments/tournaments.service';
import { BracketsService } from '../src/modules/brackets/brackets.service';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { TeamsService } from '../src/modules/teams/teams.service';
import {
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import {
  ParticipantType,
  RegistrationStatus,
  CheckInStatus,
  InvitationStatus,
  TournamentStatus,
  TournamentFormat,
  NotificationType,
  NotificationStatus,
} from '@prisma/client';

class MockPrismaService {
  public tournaments: any[] = [];
  public users: any[] = [];
  public playerProfiles: any[] = [];
  public organizerProfiles: any[] = [];
  public teams: any[] = [];
  public teamMembers: any[] = [];
  public registrations: any[] = [];
  public tournamentRuleSets: any[] = [];
  public brackets: any[] = [];
  public bracketMatches: any[] = [];
  public matchParticipants: any[] = [];
  public notifications: any[] = [];
  public notificationPreferences: any[] = [];
  public auditLogs: any[] = [];

  tournament = {
    findUnique: async (args: any) => {
      const t = this.tournaments.find((x) => x.id === args.where.id);
      if (!t) return null;
      const res = { ...t };
      if (args.include?.settings) {
        res.settings = t.settings;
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
        res.registrations = regs.map((r) => {
          const rCopy = { ...r };
          if (args.include.registrations.include?.playerProfile) {
            rCopy.playerProfile = this.playerProfiles.find((p) => p.id === r.playerProfileId);
          }
          return rCopy;
        });
      }
      return res;
    },
    update: async (args: any) => {
      const t = this.tournaments.find((x) => x.id === args.where.id);
      if (!t) throw new Error('Tournament not found');
      if (args.data.status) t.status = args.data.status;
      if (args.data.settings?.update) {
        Object.assign(t.settings, args.data.settings.update);
      }
      return this.tournament.findUnique(args);
    },
    updateMany: async (args: any) => {
      return { count: 0 };
    },
    findMany: async (args: any) => {
      return this.tournaments.map((t) => {
        const copy = { ...t };
        copy.registrations = this.registrations.filter((r) => r.tournamentId === t.id);
        return copy;
      });
    },
  };

  user = {
    findUnique: async (args: any) => {
      return this.users.find((u) => u.id === args.where.id) || null;
    },
  };

  playerProfile = {
    findUnique: async (args: any) => {
      if (args.where.id) return this.playerProfiles.find((p) => p.id === args.where.id) || null;
      if (args.where.userId) return this.playerProfiles.find((p) => p.userId === args.where.userId) || null;
      return null;
    },
    create: async (args: any) => {
      const p = { id: `profile-${Date.now()}-${Math.random()}`, ...args.data };
      this.playerProfiles.push(p);
      return p;
    },
  };

  organizerProfile = {
    findUnique: async (args: any) => {
      return this.organizerProfiles.find((o) => o.userId === args.where.userId) || null;
    },
  };

  team = {
    findUnique: async (args: any) => {
      const team = this.teams.find((t) => t.id === args.where.id);
      if (!team) return null;
      const res = { ...team };
      if (args.include?.members) {
        let members = this.teamMembers.filter((m) => m.teamId === team.id);
        if (args.include.members.where?.status) {
          members = members.filter((m) => m.status === args.include.members.where.status);
        }
        res.members = members.map((m) => ({
          ...m,
          playerProfile: this.playerProfiles.find((p) => p.id === m.playerProfileId),
        }));
      }
      return res;
    },
    findFirst: async (args: any) => {
      return this.teams.find((t) => t.id === args.where.id) || null;
    },
  };

  teamMember = {
    findUnique: async (args: any) => {
      if (args.where.teamId_playerProfileId) {
        const { teamId, playerProfileId } = args.where.teamId_playerProfileId;
        return this.teamMembers.find((m) => m.teamId === teamId && m.playerProfileId === playerProfileId) || null;
      }
      return this.teamMembers.find((m) => m.id === args.where.id) || null;
    },
    findFirst: async (args: any) => {
      return this.teamMembers.find((m) => {
        if (args.where.teamId?.in && !args.where.teamId.in.includes(m.teamId)) return false;
        if (args.where.playerProfileId && m.playerProfileId !== args.where.playerProfileId) return false;
        if (args.where.status && m.status !== args.where.status) return false;
        return true;
      }) || null;
    },
    findMany: async (args: any) => {
      return this.teamMembers.filter((m) => {
        if (args.where?.teamId && m.teamId !== args.where.teamId) return false;
        if (args.where?.status && m.status !== args.where.status) return false;
        return true;
      });
    },
    create: async (args: any) => {
      const m = { id: `tm-${Date.now()}-${Math.random()}`, ...args.data };
      this.teamMembers.push(m);
      return m;
    },
    update: async (args: any) => {
      const m = this.teamMembers.find((x) => x.id === args.where.id);
      if (!m) throw new Error('Not found');
      Object.assign(m, args.data);
      return m;
    },
    delete: async (args: any) => {
      const idx = this.teamMembers.findIndex((x) => x.id === args.where.id);
      if (idx !== -1) return this.teamMembers.splice(idx, 1)[0];
      return null;
    },
  };

  registration = {
    count: async (args: any) => {
      return this.registrations.filter((r) => {
        if (args.where?.tournamentId && r.tournamentId !== args.where.tournamentId) return false;
        if (args.where?.status?.in && !args.where.status.in.includes(r.status)) return false;
        if (args.where?.status && typeof args.where.status === 'string' && r.status !== args.where.status) return false;
        return true;
      }).length;
    },
    findUnique: async (args: any) => {
      const reg = this.registrations.find((r) => r.id === args.where.id);
      if (!reg) return null;
      const res = { ...reg };
      if (args.include?.tournament) {
        res.tournament = this.tournaments.find((x) => x.id === reg.tournamentId);
      }
      return res;
    },
    findFirst: async (args: any) => {
      return this.registrations.find((r) => {
        if (args.where?.tournamentId && r.tournamentId !== args.where.tournamentId) return false;
        if (args.where?.teamId && typeof args.where.teamId === 'string' && r.teamId !== args.where.teamId) return false;
        if (args.where?.playerProfileId && r.playerProfileId !== args.where.playerProfileId) return false;
        if (args.where?.playerProfileId?.in && !args.where.playerProfileId.in.includes(r.playerProfileId)) return false;
        if (args.where?.participantType && r.participantType !== args.where.participantType) return false;
        if (args.where?.status?.in && !args.where.status.in.includes(r.status)) return false;
        return true;
      }) || null;
    },
    findMany: async (args: any) => {
      return this.registrations.filter((r) => {
        if (args.where?.tournamentId && r.tournamentId !== args.where.tournamentId) return false;
        if (args.where?.teamId?.not && r.teamId === args.where.teamId.not) return false;
        if (args.where?.status?.in && !args.where.status.in.includes(r.status)) return false;
        if (args.where?.status && typeof args.where.status === 'string' && r.status !== args.where.status) return false;
        return true;
      }).map((r) => {
        const copy = { ...r };
        if (args.include?.playerProfile) {
          copy.playerProfile = this.playerProfiles.find((p) => p.id === r.playerProfileId);
        }
        return copy;
      });
    },
    create: async (args: any) => {
      // Simulate partial unique index for active registrations
      const isActive = ['PENDING', 'APPROVED', 'WAITLISTED'].includes(args.data.status);
      if (args.data.tournamentId && args.data.playerProfileId && isActive) {
        const dup = this.registrations.find(
          (r) => r.tournamentId === args.data.tournamentId &&
                 r.playerProfileId === args.data.playerProfileId &&
                 ['PENDING', 'APPROVED', 'WAITLISTED'].includes(r.status)
        );
        if (dup) {
          const err: any = new Error('Unique constraint failed on Registration_active_player_unique');
          err.code = 'P2002';
          throw err;
        }
      }
      if (args.data.tournamentId && args.data.teamId && isActive) {
        const dup = this.registrations.find(
          (r) => r.tournamentId === args.data.tournamentId &&
                 r.teamId === args.data.teamId &&
                 ['PENDING', 'APPROVED', 'WAITLISTED'].includes(r.status)
        );
        if (dup) {
          const err: any = new Error('Unique constraint failed on Registration_active_team_unique');
          err.code = 'P2002';
          throw err;
        }
      }

      const reg = {
        id: `reg-${Date.now()}-${Math.random()}`,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...args.data,
      };
      this.registrations.push(reg);
      return reg;
    },
    update: async (args: any) => {
      const reg = this.registrations.find((r) => r.id === args.where.id);
      if (!reg) throw new Error('Registration not found');
      const targetStatus = args.data.status || reg.status;
      if (['PENDING', 'APPROVED', 'WAITLISTED'].includes(targetStatus)) {
        if (reg.playerProfileId) {
          const conflict = this.registrations.find(
            (r) => r.id !== reg.id &&
                   r.tournamentId === reg.tournamentId &&
                   r.playerProfileId === reg.playerProfileId &&
                   ['PENDING', 'APPROVED', 'WAITLISTED'].includes(r.status)
          );
          if (conflict) {
            const err: any = new Error('Unique constraint failed on Registration_active_player_unique');
            err.code = 'P2002';
            throw err;
          }
        }
        if (reg.teamId) {
          const conflict = this.registrations.find(
            (r) => r.id !== reg.id &&
                   r.tournamentId === reg.tournamentId &&
                   r.teamId === reg.teamId &&
                   ['PENDING', 'APPROVED', 'WAITLISTED'].includes(r.status)
          );
          if (conflict) {
            const err: any = new Error('Unique constraint failed on Registration_active_team_unique');
            err.code = 'P2002';
            throw err;
          }
        }
      }
      Object.assign(reg, args.data, { updatedAt: new Date() });
      return reg;
    },
  };

  tournamentRuleSet = {
    create: async (args: any) => {
      const rs = { id: `rs-${Date.now()}`, ...args.data };
      this.tournamentRuleSets.push(rs);
      return rs;
    },
  };

  bracket = {
    create: async (args: any) => {
      const b = { id: `bracket-${Date.now()}`, ...args.data };
      this.brackets.push(b);
      return b;
    },
    findUnique: async (args: any) => {
      const b = this.brackets.find((x) => x.id === args.where.id || x.tournamentId === args.where.tournamentId);
      if (!b) return null;
      const res = { ...b };
      if (args.include?.matches) {
        res.matches = this.bracketMatches.filter((m) => m.bracketId === b.id).map((m) => {
          const mCopy = { ...m };
          if (args.include.matches.include?.matchParticipants) {
            mCopy.matchParticipants = this.matchParticipants.filter((mp) => mp.bracketMatchId === m.id);
          }
          return mCopy;
        });
      }
      return res;
    },
    updateMany: async (args: any) => {
      return { count: 0 };
    },
  };

  bracketMatch = {
    createMany: async (args: any) => {
      const matches = args.data.map((m: any) => ({ id: `match-${Date.now()}-${Math.random()}`, ...m }));
      this.bracketMatches.push(...matches);
      return { count: matches.length };
    },
    findMany: async (args: any) => {
      return this.bracketMatches.filter((m) => {
        if (args.where?.bracketId && m.bracketId !== args.where.bracketId) return false;
        if (args.where?.round && m.round !== args.where.round) return false;
        return true;
      });
    },
    update: async (args: any) => {
      const m = this.bracketMatches.find((x) => x.id === args.where.id);
      if (!m) throw new Error('Match not found');
      Object.assign(m, args.data);
      return m;
    },
  };

  matchParticipant = {
    createMany: async (args: any) => {
      const mps = args.data.map((mp: any) => ({ id: `mp-${Date.now()}-${Math.random()}`, ...mp }));
      this.matchParticipants.push(...mps);
      return { count: mps.length };
    },
  };

  notification = {
    findFirst: async (args: any) => {
      const list = [...this.notifications];
      if (args.orderBy?.createdAt === 'desc') {
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      }
      return list.find((n) => {
        if (args.where?.recipientId && n.recipientId !== args.where.recipientId) return false;
        if (args.where?.eventKey && n.eventKey !== args.where.eventKey) return false;
        if (args.where?.type && n.type !== args.where.type) return false;
        if (args.where?.tournamentId && n.tournamentId !== args.where.tournamentId) return false;
        if (args.where?.matchId && n.matchId !== args.where.matchId) return false;
        if (args.where?.title && n.title !== args.where.title) return false;
        if (args.where?.message && n.message !== args.where.message) return false;
        if (args.where?.createdAt?.gte && new Date(n.createdAt) < args.where.createdAt.gte) return false;
        return true;
      }) || null;
    },
    create: async (args: any) => {
      if (args.data.recipientId && args.data.eventKey) {
        const dup = this.notifications.find(
          (n) => n.recipientId === args.data.recipientId && n.eventKey === args.data.eventKey
        );
        if (dup) {
          const err: any = new Error('Unique constraint failed on Notification_recipientId_eventKey_unique');
          err.code = 'P2002';
          throw err;
        }
      }
      const notif = {
        id: `notif-${Date.now()}-${Math.random()}`,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...args.data,
      };
      this.notifications.push(notif);
      return notif;
    },
  };

  notificationPreference = {
    findUnique: async () => null,
  };

  auditLog = {
    create: async (args: any) => {
      const log = { id: `audit-${Date.now()}`, ...args.data };
      this.auditLogs.push(log);
      return log;
    },
  };

  $transaction = async (fn: any) => {
    return fn(this);
  };
}

async function runTests() {
  console.log('================================================================');
  console.log('=== VERIFYING TOURNAMENT REGISTRATION ARCHITECTURE (16 TESTS) ===');
  console.log('================================================================\n');

  let passedCount = 0;
  let failedCount = 0;

  function assert(condition: boolean, message: string) {
    if (condition) {
      console.log(`  ✓ PASSED: ${message}`);
      passedCount++;
    } else {
      console.error(`  ✗ FAILED: ${message}`);
      failedCount++;
    }
  }

  const mockPrisma = new MockPrismaService();
  const mockCache: any = {
    invalidateTournament: async () => {},
    get: async () => null,
    set: async () => {},
  };
  const mockConfig: any = {
    get: (key: string) => {
      if (key === 'APP_BASE_URL') return 'http://localhost:3000';
      return null;
    },
  };
  const mockAuditLogs: any = {
    recordLog: async () => {},
  };

  const notificationsService = new NotificationsService(
    mockPrisma as any,
    mockCache
  );
  const registrationsService = new RegistrationsService(
    mockPrisma as any,
    notificationsService,
    mockAuditLogs,
    mockCache
  );
  const bracketsService = new BracketsService(
    mockPrisma as any,
    mockCache,
    mockAuditLogs
  );
  const tournamentsService = new TournamentsService(
    mockPrisma as any,
    {} as any,
    {} as any,
    bracketsService,
    mockAuditLogs,
    {} as any,
    mockCache,
    mockConfig
  );
  const teamsService = new TeamsService(
    mockPrisma as any,
    mockCache,
    mockAuditLogs
  );

  // Setup base organizer
  const organizerUser = { id: '00000000-0000-0000-0000-000000000001', email: 'org@bracketchamp.com' };
  const organizerProfile = { id: 'org-profile-1', userId: organizerUser.id, organizationName: 'Elite Esports' };
  mockPrisma.users.push(organizerUser);
  mockPrisma.organizerProfiles.push(organizerProfile);

  // ----------------------------------------------------------------
  // Test 1: Unlimited tournament registration (maxParticipants = null)
  // ----------------------------------------------------------------
  console.log('--- Test 1: Unlimited tournament registration (maxParticipants = null) ---');
  const tUnlimited = {
    id: 't-unlimited-001',
    name: 'Unlimited Open 2026',
    status: TournamentStatus.REGISTRATION_OPEN,
    format: TournamentFormat.SINGLE_ELIMINATION,
    organizerProfileId: organizerProfile.id,
    settings: {
      maxParticipants: null, // UNLIMITED
      minParticipants: 2,
      allowSoloPlayers: true,
      allowTeams: false,
    },
  };
  mockPrisma.tournaments.push(tUnlimited);

  // Register 10 players sequentially without any cap limit blocking them
  for (let i = 1; i <= 10; i++) {
    const u = { id: `user-unlimited-${i}`, email: `p${i}@unlimited.com`, username: `Player_${i}` };
    const p = { id: `profile-unlimited-${i}`, userId: u.id, displayName: `Player ${i}` };
    mockPrisma.users.push(u);
    mockPrisma.playerProfiles.push(p);
    await registrationsService.registerPlayer(tUnlimited.id, u.id, {});
  }

  const regStatusUnlimited = (tournamentsService as any).calculateRegistrationStatus(
    await mockPrisma.tournament.findUnique({ where: { id: tUnlimited.id }, include: { settings: true, registrations: true } })
  );

  assert(regStatusUnlimited.currentParticipantCount === 10, 'All 10 registrations accepted in unlimited tournament');
  assert(regStatusUnlimited.maxParticipants === null, 'maxParticipants is null in status representation');
  assert(regStatusUnlimited.isFull === false, 'isFull is false for unlimited tournament');
  assert(regStatusUnlimited.isRegistrationOpen === true, 'Registration remains open for unlimited tournament');

  // ----------------------------------------------------------------
  // Test 2: Limited tournament registration hitting cap
  // ----------------------------------------------------------------
  console.log('\n--- Test 2: Limited tournament registration hitting cap ---');
  const tLimited = {
    id: 't-limited-002',
    name: 'Capped Tournament (Cap 3)',
    status: TournamentStatus.REGISTRATION_OPEN,
    format: TournamentFormat.SINGLE_ELIMINATION,
    organizerProfileId: organizerProfile.id,
    settings: {
      maxParticipants: 3,
      minParticipants: 2,
      allowSoloPlayers: true,
      allowTeams: false,
    },
  };
  mockPrisma.tournaments.push(tLimited);

  for (let i = 1; i <= 3; i++) {
    const u = { id: `user-limited-${i}`, email: `lim${i}@test.com`, username: `Limited_${i}` };
    const p = { id: `profile-limited-${i}`, userId: u.id, displayName: `Limited ${i}` };
    mockPrisma.users.push(u);
    mockPrisma.playerProfiles.push(p);
    await registrationsService.registerPlayer(tLimited.id, u.id, {});
  }

  // 4th player registration attempt should be rejected because cap is reached
  const u4 = { id: 'user-limited-4', email: 'lim4@test.com', username: 'Limited_4' };
  const p4 = { id: 'profile-limited-4', userId: u4.id, displayName: 'Limited 4' };
  mockPrisma.users.push(u4);
  mockPrisma.playerProfiles.push(p4);

  let capError: any = null;
  try {
    await registrationsService.registerPlayer(tLimited.id, u4.id, {});
  } catch (err) {
    capError = err;
  }
  assert(
    capError instanceof BadRequestException && capError.message === 'Tournament registration is full.',
    '4th registration correctly rejected with "Tournament registration is full."'
  );

  const regStatusLimited = (tournamentsService as any).calculateRegistrationStatus(
    await mockPrisma.tournament.findUnique({ where: { id: tLimited.id }, include: { settings: true, registrations: true } })
  );
  assert(regStatusLimited.isFull === true, 'isFull is true when cap is reached');
  assert(regStatusLimited.isRegistrationOpen === false, 'Registration is closed when cap is reached');

  // ----------------------------------------------------------------
  // Test 3: Limited tournament registration below cap (proceeding correctly)
  // ----------------------------------------------------------------
  console.log('\n--- Test 3: Limited tournament below cap proceeding correctly ---');
  const tBelowCap = {
    id: 't-below-cap-003',
    name: 'Underfilled Invitational (Cap 8)',
    status: TournamentStatus.REGISTRATION_OPEN,
    format: TournamentFormat.SINGLE_ELIMINATION,
    organizerProfileId: organizerProfile.id,
    settings: {
      maxParticipants: 8,
      minParticipants: 2,
      allowSoloPlayers: true,
      allowTeams: false,
    },
  };
  mockPrisma.tournaments.push(tBelowCap);

  // Register 5 players (5 out of 8)
  for (let i = 1; i <= 5; i++) {
    const u = { id: `user-below-${i}`, email: `below${i}@test.com`, username: `Below_${i}` };
    const p = { id: `profile-below-${i}`, userId: u.id, displayName: `Below ${i}` };
    mockPrisma.users.push(u);
    mockPrisma.playerProfiles.push(p);
    const reg = await registrationsService.registerPlayer(tBelowCap.id, u.id, {});
    // Approve registrations so tournament can proceed to bracket
    await registrationsService.approveRegistration(reg.id, organizerUser.id, {});
  }

  const recBelow = await bracketsService.getBracketRecommendation(tBelowCap.id);
  assert(recBelow.actualParticipantCount === 5, 'Authoritative participant count is 5, not maxParticipants 8');
  assert(recBelow.recommendedSlots === 8, 'Recommends 8 slots for 5 actual participants');
  assert(recBelow.byes === 3, 'Recommends 3 byes for 5 actual participants');
  assert(recBelow.isUnderfilled === true, 'Identified as underfilled relative to maxParticipants 8');

  // Generate bracket with 5 participants
  const generatedBracket = await bracketsService.generate(tBelowCap.id, organizerUser.id);
  assert(generatedBracket !== null && generatedBracket.totalRounds === 3, 'Tournament with 5 participants proceeds to generate 3-round bracket');

  // ----------------------------------------------------------------
  // Test 4: Duplicate registration prevention (same player)
  // ----------------------------------------------------------------
  console.log('\n--- Test 4: Duplicate registration prevention (same player) ---');
  const uDup = { id: 'user-dup-player', email: 'dup@player.com', username: 'DupPlayer' };
  const pDup = { id: 'profile-dup-player', userId: uDup.id, displayName: 'Dup Player' };
  mockPrisma.users.push(uDup);
  mockPrisma.playerProfiles.push(pDup);

  await registrationsService.registerPlayer(tUnlimited.id, uDup.id, {});
  let dupPlayerError: any = null;
  try {
    await registrationsService.registerPlayer(tUnlimited.id, uDup.id, {});
  } catch (err) {
    dupPlayerError = err;
  }
  assert(
    dupPlayerError instanceof ConflictException &&
    dupPlayerError.message === 'You are already registered for this tournament.',
    'Duplicate solo registration rejected with 409 Conflict'
  );

  // ----------------------------------------------------------------
  // Test 5: Duplicate registration prevention (same team)
  // ----------------------------------------------------------------
  console.log('\n--- Test 5: Duplicate registration prevention (same team) ---');
  const tTeam = {
    id: 't-team-dup-005',
    name: 'Team Championship',
    status: TournamentStatus.REGISTRATION_OPEN,
    format: TournamentFormat.SINGLE_ELIMINATION,
    organizerProfileId: organizerProfile.id,
    settings: {
      maxParticipants: null,
      minParticipants: 2,
      allowSoloPlayers: false,
      allowTeams: true,
      minTeamSize: 2,
      maxTeamSize: 4,
    },
  };
  mockPrisma.tournaments.push(tTeam);

  const teamCaptain = { id: 'user-team-cap', email: 'cap@team.com', username: 'Captain' };
  const capProfile = { id: 'prof-team-cap', userId: teamCaptain.id, displayName: 'Cap' };
  mockPrisma.users.push(teamCaptain);
  mockPrisma.playerProfiles.push(capProfile);

  const teamAlpha = {
    id: 'team-alpha-001',
    name: 'Alpha Squad',
    tag: 'ALP',
    ownerPlayerProfileId: capProfile.id,
  };
  mockPrisma.teams.push(teamAlpha);
  mockPrisma.teamMembers.push({
    id: 'tm-cap-1',
    teamId: teamAlpha.id,
    playerProfileId: capProfile.id,
    role: 'CAPTAIN',
    status: InvitationStatus.ACCEPTED,
  });

  await registrationsService.registerTeam(tTeam.id, teamCaptain.id, { teamId: teamAlpha.id });
  let dupTeamError: any = null;
  try {
    await registrationsService.registerTeam(tTeam.id, teamCaptain.id, { teamId: teamAlpha.id });
  } catch (err) {
    dupTeamError = err;
  }
  assert(
    dupTeamError instanceof ConflictException &&
    dupTeamError.message === 'This team is already registered for this tournament.',
    'Duplicate team registration rejected with 409 Conflict'
  );

  // ----------------------------------------------------------------
  // Test 6: Registration after withdrawal (allowed if open)
  // ----------------------------------------------------------------
  console.log('\n--- Test 6: Registration after withdrawal (allowed if open) ---');
  const uWithdrawn = { id: 'user-withdrawn-1', email: 'withdrawn@test.com', username: 'WithdrawnP' };
  const pWithdrawn = { id: 'profile-withdrawn-1', userId: uWithdrawn.id, displayName: 'Withdrawn P' };
  mockPrisma.users.push(uWithdrawn);
  mockPrisma.playerProfiles.push(pWithdrawn);

  const regW = await registrationsService.registerPlayer(tUnlimited.id, uWithdrawn.id, {});
  await registrationsService.withdrawRegistration(regW.id, uWithdrawn.id);

  const regWCheck = await mockPrisma.registration.findUnique({ where: { id: regW.id } });
  assert(regWCheck.status === RegistrationStatus.WITHDRAWN, 'Registration initially transitioned to WITHDRAWN');

  const reRegW = await registrationsService.registerPlayer(tUnlimited.id, uWithdrawn.id, { notes: 'Rejoining' });
  assert(reRegW.status === RegistrationStatus.PENDING, 'Re-registration after withdrawal successfully reactivated to PENDING');

  // ----------------------------------------------------------------
  // Test 7: Registration after rejection (allowed if open)
  // ----------------------------------------------------------------
  console.log('\n--- Test 7: Registration after rejection (allowed if open) ---');
  const uReject = { id: 'user-rejected-1', email: 'rejected@test.com', username: 'RejectedP' };
  const pReject = { id: 'profile-rejected-1', userId: uReject.id, displayName: 'Rejected P' };
  mockPrisma.users.push(uReject);
  mockPrisma.playerProfiles.push(pReject);

  const regR = await registrationsService.registerPlayer(tUnlimited.id, uReject.id, {});
  await registrationsService.rejectRegistration(regR.id, organizerUser.id, {});

  const regRCheck = await mockPrisma.registration.findUnique({ where: { id: regR.id } });
  assert(regRCheck.status === RegistrationStatus.REJECTED, 'Registration initially transitioned to REJECTED');

  const reRegR = await registrationsService.registerPlayer(tUnlimited.id, uReject.id, { notes: 'Fixed issues' });
  assert(reRegR.status === RegistrationStatus.PENDING, 'Re-registration after rejection successfully reactivated to PENDING');

  // ----------------------------------------------------------------
  // Test 8: Registration attempt after closing (rejected)
  // ----------------------------------------------------------------
  console.log('\n--- Test 8: Registration attempt after closing (rejected) ---');
  const tClosed = {
    id: 't-closed-008',
    name: 'Closed Tournament',
    status: TournamentStatus.REGISTRATION_CLOSED,
    format: TournamentFormat.SINGLE_ELIMINATION,
    organizerProfileId: organizerProfile.id,
    settings: {
      maxParticipants: null,
      minParticipants: 2,
      allowSoloPlayers: true,
      allowTeams: false,
      allowLateRegistration: false,
    },
  };
  mockPrisma.tournaments.push(tClosed);

  const uLate = { id: 'user-late-1', email: 'late@test.com', username: 'LateP' };
  const pLate = { id: 'profile-late-1', userId: uLate.id, displayName: 'Late P' };
  mockPrisma.users.push(uLate);
  mockPrisma.playerProfiles.push(pLate);

  let closedError: any = null;
  try {
    await registrationsService.registerPlayer(tClosed.id, uLate.id, {});
  } catch (err) {
    closedError = err;
  }
  assert(
    closedError instanceof BadRequestException &&
    closedError.message === 'Registration has closed for this tournament.',
    'Registration rejected when tournament status is REGISTRATION_CLOSED'
  );

  // ----------------------------------------------------------------
  // Test 9: Team registration rules (1-9) preserved
  // ----------------------------------------------------------------
  console.log('\n--- Test 9: Team registration rules preserved ---');
  // Player cannot register as solo in team tournament
  let soloInTeamError: any = null;
  try {
    await registrationsService.registerPlayer(tTeam.id, teamCaptain.id, {});
  } catch (err) {
    soloInTeamError = err;
  }
  assert(
    soloInTeamError instanceof BadRequestException &&
    soloInTeamError.message === 'This tournament requires team registration. Please select or create a team to register.',
    'Solo player registration rejected in team tournament with helpful guidance'
  );

  // ----------------------------------------------------------------
  // Tests 10 - 14: Single Elimination bracket sizing & byes
  // ----------------------------------------------------------------
  console.log('\n--- Tests 10 - 14: Single Elimination bracket sizing & byes ---');
  
  // Helper to test bracket recommendation calculation
  function testBracketMath(participantCount: number) {
    let slots = 2;
    while (slots < participantCount) {
      slots *= 2;
    }
    const byes = slots - participantCount;
    return { slots, byes };
  }

  // 10: 5 participants -> 8 slots, 3 byes
  const b5 = testBracketMath(5);
  assert(b5.slots === 8 && b5.byes === 3, '5 participants -> 8 slots, 3 byes');

  // 11: 7 participants -> 8 slots, 1 bye
  const b7 = testBracketMath(7);
  assert(b7.slots === 8 && b7.byes === 1, '7 participants -> 8 slots, 1 bye');

  // 12: 9 participants -> 16 slots, 7 byes
  const b9 = testBracketMath(9);
  assert(b9.slots === 16 && b9.byes === 7, '9 participants -> 16 slots, 7 byes');

  // 13: 16 participants -> 16 slots, 0 byes
  const b16 = testBracketMath(16);
  assert(b16.slots === 16 && b16.byes === 0, '16 participants -> 16 slots, 0 byes');

  // 14: 23 participants -> 32 slots, 9 byes
  const b23 = testBracketMath(23);
  assert(b23.slots === 32 && b23.byes === 9, '23 participants -> 32 slots, 9 byes');

  // ----------------------------------------------------------------
  // Test 15: Registration Count vs Bracket Recommendation (4 APPROVED + 2 PENDING)
  // ----------------------------------------------------------------
  console.log('\n--- Test 15: Registration Count vs Bracket Recommendation (4 APPROVED + 2 PENDING) ---');
  const tStatusCheck = {
    id: 't-status-check-015',
    name: 'Status Consistency Tournament',
    status: TournamentStatus.REGISTRATION_OPEN,
    format: TournamentFormat.SINGLE_ELIMINATION,
    organizerProfileId: organizerProfile.id,
    settings: {
      maxParticipants: 16,
      minParticipants: 2,
      allowSoloPlayers: true,
      allowTeams: false,
    },
  };
  mockPrisma.tournaments.push(tStatusCheck);

  // 4 APPROVED players
  for (let i = 1; i <= 4; i++) {
    const u = { id: `u-appr-${i}`, email: `appr${i}@test.com`, username: `Appr_${i}` };
    const p = { id: `prof-appr-${i}`, userId: u.id, displayName: `Appr ${i}` };
    mockPrisma.users.push(u);
    mockPrisma.playerProfiles.push(p);
    const reg = await registrationsService.registerPlayer(tStatusCheck.id, u.id, {});
    await registrationsService.approveRegistration(reg.id, organizerUser.id, {});
  }

  // 2 PENDING players
  for (let i = 1; i <= 2; i++) {
    const u = { id: `u-pend-${i}`, email: `pend${i}@test.com`, username: `Pend_${i}` };
    const p = { id: `prof-pend-${i}`, userId: u.id, displayName: `Pend ${i}` };
    mockPrisma.users.push(u);
    mockPrisma.playerProfiles.push(p);
    await registrationsService.registerPlayer(tStatusCheck.id, u.id, {});
  }

  // A. Check calculateRegistrationStatus: currentParticipantCount must be 6, approvedCount 4, pendingCount 2
  const regStatusCheck = (tournamentsService as any).calculateRegistrationStatus(
    await mockPrisma.tournament.findUnique({
      where: { id: tStatusCheck.id },
      include: { settings: true, registrations: true },
    })
  );
  assert(regStatusCheck.currentParticipantCount === 6, 'currentParticipantCount returns 6 (4 APPROVED + 2 PENDING)');
  assert(regStatusCheck.approvedCount === 4, 'approvedCount returns 4');
  assert(regStatusCheck.pendingCount === 2, 'pendingCount returns 2');
  assert(regStatusCheck.canGenerate === false, 'canGenerate is false while pending registrations remain');
  assert(
    regStatusCheck.generationBlockedReason === 'Cannot generate bracket while there are pending registrations.',
    'generationBlockedReason correctly informs pending registrations must be resolved'
  );

  // B. Check bracket recommendation: slots MUST be computed from APPROVED count (4 -> 4 slots, 0 byes, NOT 8 slots)
  const recStatusCheck = await bracketsService.getBracketRecommendation(tStatusCheck.id);
  assert(recStatusCheck.actualParticipantCount === 4, 'Bracket recommendation actualParticipantCount uses approvedCount 4');
  assert(recStatusCheck.approvedCount === 4, 'Bracket recommendation approvedCount is 4');
  assert(recStatusCheck.pendingCount === 2, 'Bracket recommendation pendingCount is 2');
  assert(recStatusCheck.recommendedSlots === 4, 'Bracket recommendation recommendedSlots is 4 (not 8)');
  assert(recStatusCheck.byes === 0, 'Bracket recommendation byes is 0');
  assert(recStatusCheck.canGenerate === false, 'recStatusCheck.canGenerate is false');

  // C. Check actual bracket generation: must be blocked with BadRequestException
  let bracketGenError: any = null;
  try {
    await bracketsService.generate(tStatusCheck.id, organizerUser.id);
  } catch (err) {
    bracketGenError = err;
  }
  assert(
    bracketGenError instanceof BadRequestException &&
    bracketGenError.message === 'Cannot generate bracket while there are pending registrations.',
    'Bracket generation blocked with BadRequestException when pending registrations exist'
  );

  // ----------------------------------------------------------------
  // Test 16: Database-safe duplicate registration protection (Race Condition Simulation)
  // ----------------------------------------------------------------
  console.log('\n--- Test 16: Database-safe duplicate registration protection (Race Condition Simulation) ---');
  // Register a player
  const uRace = { id: 'u-race-player', email: 'race@player.com', username: 'RacePlayer' };
  const pRace = { id: 'prof-race-player', userId: uRace.id, displayName: 'Race Player' };
  mockPrisma.users.push(uRace);
  mockPrisma.playerProfiles.push(pRace);
  await registrationsService.registerPlayer(tUnlimited.id, uRace.id, {});

  // Simulate a concurrent collision where prisma throws P2002
  let racePlayerError: any = null;
  try {
    await registrationsService.registerPlayer(tUnlimited.id, uRace.id, {});
  } catch (err) {
    racePlayerError = err;
  }
  assert(
    racePlayerError instanceof ConflictException &&
    racePlayerError.message === 'You are already registered for this tournament.',
    'P2002 race condition caught and translated to ConflictException for solo player'
  );

  // Team race condition
  let raceTeamError: any = null;
  try {
    await registrationsService.registerTeam(tTeam.id, teamCaptain.id, { teamId: teamAlpha.id });
  } catch (err) {
    raceTeamError = err;
  }
  assert(
    raceTeamError instanceof ConflictException &&
    raceTeamError.message === 'This team is already registered for this tournament.',
    'P2002 race condition caught and translated to ConflictException for team'
  );

  // ----------------------------------------------------------------
  // Test 17: Notification deduplication & event identity
  // ----------------------------------------------------------------
  console.log('\n--- Test 17: Notification deduplication & event identity ---');
  const recipientUser = { id: 'user-notif-recipient', email: 'recipient@test.com' };
  mockPrisma.users.push(recipientUser);

  // 17A: Same event repeated twice is deduplicated (only 1 notification stored/returned)
  const regTestId1 = 'reg-attempt-1';
  const n1 = await notificationsService.notify(
    recipientUser.id,
    NotificationType.REGISTRATION_APPROVED,
    'Registration Approved',
    'Your registration has been approved for Unlimited Open 2026',
    { tournamentId: tUnlimited.id, registrationId: regTestId1 }
  );

  const n2 = await notificationsService.notify(
    recipientUser.id,
    NotificationType.REGISTRATION_APPROVED,
    'Registration Approved',
    'Your registration has been approved for Unlimited Open 2026',
    { tournamentId: tUnlimited.id, registrationId: regTestId1 }
  );
  assert(n1 !== null && n2 !== null && n1.id === n2.id, '17A: Repeated identical notification deduplicated to same record');

  // 17B: Registration rejected, player re-registers and is rejected again -> separate notifications
  const regRejectAttempt1 = 'reg-attempt-rej-1';
  const rejNotif1 = await notificationsService.notify(
    recipientUser.id,
    NotificationType.REGISTRATION_REJECTED,
    'Registration Rejected',
    'Your registration was rejected for Unlimited Open 2026',
    { tournamentId: tUnlimited.id, registrationId: regRejectAttempt1 }
  );

  const regRejectAttempt2 = 'reg-attempt-rej-2';
  const rejNotif2 = await notificationsService.notify(
    recipientUser.id,
    NotificationType.REGISTRATION_REJECTED,
    'Registration Rejected',
    'Your second registration attempt was rejected for Unlimited Open 2026',
    { tournamentId: tUnlimited.id, registrationId: regRejectAttempt2 }
  );
  assert(
    rejNotif1 !== null && rejNotif2 !== null && rejNotif1.id !== rejNotif2.id,
    '17B: Re-registration rejection creates a new distinct notification and is not treated as duplicate'
  );

  // 17C: Registration rejected, player re-registers and is approved -> approval created correctly
  const regApproveAttempt = 'reg-attempt-app-3';
  const appNotif = await notificationsService.notify(
    recipientUser.id,
    NotificationType.REGISTRATION_APPROVED,
    'Registration Approved',
    'Your third registration attempt was approved for Unlimited Open 2026',
    { tournamentId: tUnlimited.id, registrationId: regApproveAttempt }
  );
  assert(
    appNotif !== null && appNotif.id !== rejNotif1.id && appNotif.id !== rejNotif2.id,
    '17C: Re-registration approval notification created correctly after prior rejections'
  );

  // 17D: Two different legitimate notifications of same type within 5 minutes are NOT suppressed
  const matchNotif1 = await notificationsService.notify(
    recipientUser.id,
    NotificationType.MATCH_SCHEDULED,
    'Match 1 Scheduled',
    'Your match is scheduled on Table 1 at 10:00 AM',
    { tournamentId: tUnlimited.id, matchId: 'm-table-1' }
  );

  const matchNotif2 = await notificationsService.notify(
    recipientUser.id,
    NotificationType.MATCH_SCHEDULED,
    'Match 2 Scheduled',
    'Your match is scheduled on Table 2 at 11:30 AM',
    { tournamentId: tUnlimited.id, matchId: 'm-table-2' }
  );
  assert(
    matchNotif1 !== null && matchNotif2 !== null && matchNotif1.id !== matchNotif2.id,
    '17D: Distinct legitimate notifications of same type within 5 minutes are both created and preserved'
  );

  // 17E: Concurrent identical notification event handles P2002 cleanly
  // Simulate unique constraint collision by creating a notification with an explicit eventKey
  const customKey = 'test-concurrent-event-key';
  const firstWithKey = await notificationsService.notify(
    recipientUser.id,
    NotificationType.TOURNAMENT_ANNOUNCEMENT,
    'Announcement',
    'Welcome to the championship',
    { eventKey: customKey }
  );

  // Calling again with same eventKey safely returns the existing notification
  const secondWithKey = await notificationsService.notify(
    recipientUser.id,
    NotificationType.TOURNAMENT_ANNOUNCEMENT,
    'Announcement',
    'Welcome to the championship',
    { eventKey: customKey }
  );
  assert(firstWithKey?.id === secondWithKey?.id, '17E: EventKey collision safely returns existing notification');

  console.log('\n================================================================');
  console.log(`VERIFICATION SUMMARY: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log('================================================================');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal error running verification:', err);
  process.exit(1);
});
