import {
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { RegistrationsService, Role, ParticipantType, RegistrationStatus, InvitationStatus } from '../src/modules/registrations/registrations.service';
import { TeamsService } from '../src/modules/teams/teams.service';
import { TournamentsService } from '../src/modules/tournaments/tournaments.service';

const TournamentStatus = {
  DRAFT: 'DRAFT',
  PUBLISHED: 'PUBLISHED',
  REGISTRATION_OPEN: 'REGISTRATION_OPEN',
  REGISTRATION_CLOSED: 'REGISTRATION_CLOSED',
  LIVE: 'LIVE',
  COMPLETED: 'COMPLETED',
  ARCHIVED: 'ARCHIVED',
} as const;

const TournamentFormat = {
  SINGLE_ELIMINATION: 'SINGLE_ELIMINATION',
} as const;

const TeamMemberRole = {
  CAPTAIN: 'CAPTAIN',
  CO_CAPTAIN: 'CO_CAPTAIN',
  PLAYER: 'PLAYER',
} as const;

class MockPrismaService {
  public tournaments: any[] = [];
  public users: any[] = [];
  public playerProfiles: any[] = [];
  public organizerProfiles: any[] = [];
  public teams: any[] = [];
  public teamMembers: any[] = [];
  public registrations: any[] = [];
  public tournamentOfficials: any[] = [];

  private matchRegistrationWhere(r: any, where: any = {}) {
    if (where.id && r.id !== where.id) return false;
    if (where.tournamentId && r.tournamentId !== where.tournamentId) return false;
    if (where.teamId && typeof where.teamId === 'string' && r.teamId !== where.teamId) return false;
    if (where.teamId?.not !== undefined && where.teamId.not !== null && r.teamId === where.teamId.not) return false;
    if (where.teamId?.not === null && r.teamId === null) return false;
    if (where.playerProfileId && typeof where.playerProfileId === 'string' && r.playerProfileId !== where.playerProfileId) return false;
    if (where.playerProfileId?.in && !where.playerProfileId.in.includes(r.playerProfileId)) return false;
    if (where.participantType && r.participantType !== where.participantType) return false;
    if (where.status?.in && !where.status.in.includes(r.status)) return false;
    if (where.status && typeof where.status === 'string' && r.status !== where.status) return false;
    return true;
  }

  private hydrateTournament(t: any, include: any = {}) {
    if (!t) return null;
    const res = { ...t };
    if (include?.settings) res.settings = t.settings || null;
    if (include?.organizerProfile) {
      res.organizerProfile = this.organizerProfiles.find((o) => o.id === t.organizerProfileId) || null;
    }
    if (include?.officials) {
      res.officials = this.tournamentOfficials
        .filter((o) => o.tournamentId === t.id)
        .map((o) => ({
          ...o,
          user: this.users.find((u) => u.id === o.userId) || null,
        }));
    }
    if (include?.registrations) {
      res.registrations = this.registrations
        .filter((r) => r.tournamentId === t.id)
        .map((r) => ({
          ...r,
          playerProfile: this.playerProfiles.find((p) => p.id === r.playerProfileId) || null,
        }));
    }
    return res;
  }

  tournament = {
    findUnique: async (args: any) => {
      const t = this.tournaments.find((x) => x.id === args.where.id);
      return this.hydrateTournament(t, args.include);
    },
    findFirst: async (args: any) => {
      const t = this.tournaments.find((x) => {
        if (args.where?.OR) {
          return args.where.OR.some((cond: any) => (cond.id && x.id === cond.id) || (cond.slug && x.slug === cond.slug));
        }
        if (args.where?.slug) return x.slug === args.where.slug;
        if (args.where?.id) return x.id === args.where.id;
        return false;
      });
      return this.hydrateTournament(t, args.include);
    },
  };

  user = {
    findUnique: async (args: any) => {
      const u = this.users.find((x) => (args.where.id && x.id === args.where.id) || (args.where.email && x.email === args.where.email)) || null;
      if (!u) return null;
      const res = { ...u };
      if (args.include?.playerProfile) {
        res.playerProfile = this.playerProfiles.find((p) => p.userId === u.id) || null;
      }
      return res;
    },
    create: async (args: any) => {
      const u = { id: `00000000-0000-4000-8000-${String(this.users.length + 1).padStart(12, '0')}`, ...args.data };
      if (u.playerProfile?.create) {
        const pp = {
          id: `00000000-0000-4000-9000-${String(this.playerProfiles.length + 1).padStart(12, '0')}`,
          userId: u.id,
          ...u.playerProfile.create,
        };
        this.playerProfiles.push(pp);
        u.playerProfile = pp;
      }
      this.users.push(u);
      return u;
    },
  };

  playerProfile = {
    findUnique: async (args: any) => {
      if (args.where.id) return this.playerProfiles.find((p) => p.id === args.where.id) || null;
      if (args.where.userId) return this.playerProfiles.find((p) => p.userId === args.where.userId) || null;
      return null;
    },
    findFirst: async (args: any) => {
      const p = this.playerProfiles.find((x) => {
        if (args.where?.OR) {
          return args.where.OR.some((cond: any) => (cond.id && x.id === cond.id) || (cond.userId && x.userId === cond.userId));
        }
        if (args.where?.displayName) return x.displayName === args.where.displayName;
        return false;
      });
      return p || null;
    },
    findMany: async (args: any) => {
      return this.playerProfiles
        .filter((p) => !args.where?.id?.in || args.where.id.in.includes(p.id))
        .map((p) => ({
          ...p,
          user: args.include?.user ? this.users.find((u) => u.id === p.userId) || null : undefined,
        }));
    },
    create: async (args: any) => {
      const p = { id: `00000000-0000-4000-9000-${String(this.playerProfiles.length + 1).padStart(12, '0')}`, ...args.data };
      this.playerProfiles.push(p);
      return p;
    },
  };

  organizerProfile = {
    findUnique: async (args: any) => {
      if (args.where.userId) return this.organizerProfiles.find((o) => o.userId === args.where.userId) || null;
      if (args.where.id) return this.organizerProfiles.find((o) => o.id === args.where.id) || null;
      return null;
    },
  };

  public officialFindUniqueCalls: Array<{ tournamentId: string; userId: string }> = [];

  tournamentOfficial = {
    findUnique: async (args: any) => {
      if (args.where?.tournamentId_userId) {
        const { tournamentId, userId } = args.where.tournamentId_userId;
        this.officialFindUniqueCalls.push({ tournamentId, userId });
        const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        if (!uuidRe.test(String(tournamentId)) || !uuidRe.test(String(userId))) {
          const err: any = new Error(
            `Invalid \`prisma.tournamentOfficial.findUnique()\` invocation: Inconsistent column data: invalid UUID`
          );
          err.code = 'P2023';
          throw err;
        }
        return this.tournamentOfficials.find((o) => o.tournamentId === tournamentId && o.userId === userId) || null;
      }
      return null;
    },
  };

  team = {
    findUnique: async (args: any) => {
      const team = this.teams.find((t) => t.id === args.where.id);
      if (!team) return null;
      const res = { ...team };
      if (args.include?.ownerPlayerProfile) {
        res.ownerPlayerProfile = this.playerProfiles.find((p) => p.id === team.ownerPlayerProfileId) || null;
      }
      if (args.include?.members) {
        let members = this.teamMembers.filter((m) => m.teamId === team.id);
        if (args.include.members.where?.status) {
          members = members.filter((m) => m.status === args.include.members.where.status);
        }
        res.members = members.map((m) => ({
          ...m,
          playerProfile: this.playerProfiles.find((p) => p.id === m.playerProfileId) || null,
        }));
      }
      return res;
    },
    findFirst: async (args: any) => {
      let team: any = null;
      if (args.where?.id) {
        team = this.teams.find((t) => t.id === args.where.id);
      } else if (args.where?.OR) {
        team = this.teams.find((t) =>
          args.where.OR.some(
            (cond: any) =>
              (cond.name?.equals && t.name.toLowerCase() === cond.name.equals.toLowerCase()) ||
              (cond.tag?.equals && t.tag.toLowerCase() === cond.tag.equals.toLowerCase())
          )
        );
      }
      return team ? { ...team } : null;
    },
    findMany: async (args: any) => {
      return this.teams.filter((t) => {
        if (args.where?.ownerPlayerProfileId && t.ownerPlayerProfileId !== args.where.ownerPlayerProfileId) return false;
        if (args.where?.id?.in && !args.where.id.in.includes(t.id)) return false;
        return true;
      });
    },
    create: async (args: any) => {
      const t = { id: `00000000-0000-4000-a000-${String(this.teams.length + 1).padStart(12, '0')}`, ...args.data };
      this.teams.push(t);
      return t;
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
        if (args.where?.teamId?.in && !args.where.teamId.in.includes(m.teamId)) return false;
        if (args.where?.playerProfileId && m.playerProfileId !== args.where.playerProfileId) return false;
        if (args.where?.status && m.status !== args.where.status) return false;
        return true;
      }) || null;
    },
    findMany: async (args: any) => {
      return this.teamMembers.filter((m) => {
        if (args.where?.playerProfileId && m.playerProfileId !== args.where.playerProfileId) return false;
        if (args.where?.teamId?.in && !args.where.teamId.in.includes(m.teamId)) return false;
        if (args.where?.teamId && typeof args.where.teamId === 'string' && m.teamId !== args.where.teamId) return false;
        if (args.where?.status && m.status !== args.where.status) return false;
        return true;
      });
    },
    create: async (args: any) => {
      const m = { id: `00000000-0000-4000-b000-${String(this.teamMembers.length + 1).padStart(12, '0')}`, ...args.data };
      this.teamMembers.push(m);
      return m;
    },
    update: async (args: any) => {
      const m = this.teamMembers.find((x) => x.id === args.where.id);
      if (!m) throw new Error('Not found');
      Object.assign(m, args.data);
      return m;
    },
  };

  registration = {
    count: async (args: any) => {
      return this.registrations.filter((r) => this.matchRegistrationWhere(r, args.where)).length;
    },
    findUnique: async (args: any) => {
      const reg = this.registrations.find((r) => r.id === args.where.id);
      if (!reg) return null;
      const res = { ...reg };
      if (args.include?.tournament) {
        const t = this.tournaments.find((x) => x.id === reg.tournamentId);
        res.tournament = this.hydrateTournament(t, args.include.tournament.include || {});
      }
      if (args.include?.playerProfile) {
        res.playerProfile = this.playerProfiles.find((p) => p.id === reg.playerProfileId) || null;
      }
      return res;
    },
    findFirst: async (args: any) => {
      const reg = this.registrations.find((r) => this.matchRegistrationWhere(r, args.where)) || null;
      if (!reg) return null;
      const res = { ...reg };
      if (args.include?.playerProfile) {
        res.playerProfile = this.playerProfiles.find((p) => p.id === reg.playerProfileId) || null;
      }
      return res;
    },
    findMany: async (args: any) => {
      return this.registrations
        .filter((r) => this.matchRegistrationWhere(r, args.where))
        .map((r) => {
          const copy = { ...r };
          if (args.include?.playerProfile) {
            copy.playerProfile = this.playerProfiles.find((p) => p.id === r.playerProfileId) || null;
          }
          if (args.include?.tournament) {
            const t = this.tournaments.find((x) => x.id === r.tournamentId);
            copy.tournament = this.hydrateTournament(t, args.include.tournament.include || {});
          }
          return copy;
        });
    },
    create: async (args: any) => {
      const reg = { id: `00000000-0000-4000-c000-${String(this.registrations.length + 1).padStart(12, '0')}`, ...args.data };
      this.registrations.push(reg);
      const copy = { ...reg };
      if (args.include?.playerProfile) {
        copy.playerProfile = this.playerProfiles.find((p) => p.id === reg.playerProfileId) || null;
      }
      return copy;
    },
    update: async (args: any) => {
      const reg = this.registrations.find((x) => x.id === args.where.id);
      if (!reg) throw new Error('Registration not found');
      Object.assign(reg, args.data);
      const copy = { ...reg };
      if (args.include?.playerProfile) {
        copy.playerProfile = this.playerProfiles.find((p) => p.id === reg.playerProfileId) || null;
      }
      return copy;
    },
    deleteMany: async (args: any) => {
      const before = this.registrations.length;
      const notIn = args.where?.id?.notIn || [];
      this.registrations = this.registrations.filter((r) => {
        if (args.where?.tournamentId && r.tournamentId !== args.where.tournamentId) return true;
        if (notIn.includes(r.id)) return true;
        const pp = this.playerProfiles.find((p) => p.id === r.playerProfileId);
        const u = pp ? this.users.find((x) => x.id === pp.userId) : null;
        if (u?.email?.includes('@bracketchamp.internal')) return false;
        return true;
      });
      return { count: before - this.registrations.length };
    },
    updateMany: async () => ({ count: 0 }),
  };

  $transaction = async (fn: any) => fn(this);
}

async function runTests() {
  console.log('================================================================');
  console.log('VERIFYING TOURNAMENT OWNERSHIP & SELF-REGISTRATION PROTECTIONS');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, msg: string) {
    if (condition) {
      console.log(`  ✓ PASSED: ${msg}`);
      passed++;
    } else {
      console.error(`  ✗ FAILED: ${msg}`);
      failed++;
    }
  }

  async function expectThrows(fn: () => Promise<any>, ErrorClass: any, msg: string) {
    try {
      await fn();
      assert(false, `${msg} (expected ${ErrorClass.name}, but succeeded)`);
    } catch (err: any) {
      assert(err instanceof ErrorClass, `${msg} (got: ${err?.constructor?.name}: ${err?.message})`);
    }
  }

  const prisma = new MockPrismaService();
  const mockNotifications: any = { notify: async () => {} };
  const mockAuditLogs: any = { recordLog: async () => {} };
  const mockCache: any = {
    invalidateTournament: async () => {},
    wrap: async (_k: string, _ttl: number, fn: () => Promise<any>) => fn(),
  };
  const mockConfig: any = { get: (_k: string, d: any) => d };

  const regService = new RegistrationsService(prisma as any, mockNotifications, mockAuditLogs, mockCache);
  const teamsService = new TeamsService(prisma as any);
  const tournamentsService = new TournamentsService(
    prisma as any,
    null as any,
    null as any,
    null as any,
    mockAuditLogs,
    { trigger: () => ({ catch: () => {} }) } as any,
    mockCache,
    mockConfig
  );

  // Actors
  const ownerUser = { id: '11111111-1111-4111-8111-111111111111', email: 'owner@org.com', username: 'owner_org', displayName: 'Owner Org', role: Role.ORGANIZER };
  const otherOrgUser = { id: '22222222-2222-4222-8222-222222222222', email: 'otherorg@org.com', username: 'other_org', displayName: 'Other Org', role: Role.ORGANIZER };
  const playerUser = { id: '33333333-3333-4333-8333-333333333333', email: 'player@test.com', username: 'player_one', displayName: 'Player One', role: Role.PLAYER };
  const teammateUser = { id: '44444444-4444-4444-8444-444444444444', email: 'teammate@test.com', username: 'teammate', displayName: 'Teammate', role: Role.PLAYER };
  const officialUser = { id: '55555555-5555-4555-8555-555555555555', email: 'ref@test.com', username: 'ref_one', displayName: 'Ref One', role: Role.OFFICIAL };
  prisma.users.push(ownerUser, otherOrgUser, playerUser, teammateUser, officialUser);

  const ownerOrgProfile = { id: 'aaaa1111-1111-4111-8111-111111111111', userId: ownerUser.id, organizationName: 'Owner Org' };
  const otherOrgProfile = { id: 'aaaa2222-2222-4222-8222-222222222222', userId: otherOrgUser.id, organizationName: 'Other Org' };
  prisma.organizerProfiles.push(ownerOrgProfile, otherOrgProfile);

  const ownerPP = { id: 'bbbb1111-1111-4111-8111-111111111111', userId: ownerUser.id, displayName: 'Owner Player' };
  const otherOrgPP = { id: 'bbbb2222-2222-4222-8222-222222222222', userId: otherOrgUser.id, displayName: 'Other Org Player' };
  const playerPP = { id: 'bbbb3333-3333-4333-8333-333333333333', userId: playerUser.id, displayName: 'Player One' };
  const teammatePP = { id: 'bbbb4444-4444-4444-8444-444444444444', userId: teammateUser.id, displayName: 'Teammate' };
  const officialPP = { id: 'bbbb5555-5555-4555-8555-555555555555', userId: officialUser.id, displayName: 'Ref One' };
  prisma.playerProfiles.push(ownerPP, otherOrgPP, playerPP, teammatePP, officialPP);

  // Tournaments
  const soloTournament = {
    id: 'cccc1111-1111-4111-8111-111111111111',
    slug: 'owner-solo-open',
    name: 'Owner Solo Open',
    status: TournamentStatus.REGISTRATION_OPEN,
    format: TournamentFormat.SINGLE_ELIMINATION,
    organizerProfileId: ownerOrgProfile.id,
    settings: { allowSoloPlayers: true, allowTeams: false, maxParticipants: 16 },
  };
  const teamTournament = {
    id: 'cccc2222-2222-4222-8222-222222222222',
    slug: 'owner-team-open',
    name: 'Owner Team Open',
    status: TournamentStatus.REGISTRATION_OPEN,
    format: TournamentFormat.SINGLE_ELIMINATION,
    organizerProfileId: ownerOrgProfile.id,
    settings: { allowSoloPlayers: false, allowTeams: true, maxParticipants: 16 },
  };
  const thirdPartyTournament = {
    id: 'cccc3333-3333-4333-8333-333333333333',
    slug: 'third-party-open',
    name: 'Third Party Open',
    status: TournamentStatus.REGISTRATION_OPEN,
    format: TournamentFormat.SINGLE_ELIMINATION,
    organizerProfileId: ownerOrgProfile.id,
    settings: { allowSoloPlayers: true, allowTeams: true, maxParticipants: 16 },
  };
  prisma.tournaments.push(soloTournament, teamTournament, thirdPartyTournament);

  // Assign officialUser to soloTournament and teamTournament
  prisma.tournamentOfficials.push(
    { id: 'off-1', tournamentId: soloTournament.id, userId: officialUser.id },
    { id: 'off-2', tournamentId: teamTournament.id, userId: officialUser.id }
  );

  // Teams
  const teamCaptainedByOwner = {
    id: 'dddd1111-1111-4111-8111-111111111111',
    name: 'Owner Squad',
    tag: 'OWN',
    ownerPlayerProfileId: ownerPP.id,
    status: 'ACTIVE',
  };
  const teamWithOwnerMember = {
    id: 'dddd2222-2222-4222-8222-222222222222',
    name: 'Player Squad With Owner',
    tag: 'PWO',
    ownerPlayerProfileId: playerPP.id,
    status: 'ACTIVE',
  };
  const cleanPlayerTeam = {
    id: 'dddd3333-3333-4333-8333-333333333333',
    name: 'Clean Squad',
    tag: 'CLN',
    ownerPlayerProfileId: playerPP.id,
    status: 'ACTIVE',
  };
  const otherOrgTeam = {
    id: 'dddd4444-4444-4444-8444-444444444444',
    name: 'Other Org Squad',
    tag: 'OTH',
    ownerPlayerProfileId: otherOrgPP.id,
    status: 'ACTIVE',
  };
  const officialMemberTeam = {
    id: 'dddd5555-5555-4555-8555-555555555555',
    name: 'Official Squad',
    tag: 'OFC',
    ownerPlayerProfileId: teammatePP.id,
    status: 'ACTIVE',
  };
  prisma.teams.push(teamCaptainedByOwner, teamWithOwnerMember, cleanPlayerTeam, otherOrgTeam, officialMemberTeam);

  prisma.teamMembers.push(
    { id: 'tm-1', teamId: teamCaptainedByOwner.id, playerProfileId: ownerPP.id, role: TeamMemberRole.CAPTAIN, status: InvitationStatus.ACCEPTED },
    { id: 'tm-2', teamId: teamCaptainedByOwner.id, playerProfileId: teammatePP.id, role: TeamMemberRole.PLAYER, status: InvitationStatus.ACCEPTED },
    { id: 'tm-3', teamId: teamWithOwnerMember.id, playerProfileId: playerPP.id, role: TeamMemberRole.CAPTAIN, status: InvitationStatus.ACCEPTED },
    { id: 'tm-4', teamId: teamWithOwnerMember.id, playerProfileId: ownerPP.id, role: TeamMemberRole.PLAYER, status: InvitationStatus.ACCEPTED },
    { id: 'tm-5', teamId: cleanPlayerTeam.id, playerProfileId: playerPP.id, role: TeamMemberRole.CAPTAIN, status: InvitationStatus.ACCEPTED },
    { id: 'tm-6', teamId: otherOrgTeam.id, playerProfileId: otherOrgPP.id, role: TeamMemberRole.CAPTAIN, status: InvitationStatus.ACCEPTED },
    { id: 'tm-7', teamId: officialMemberTeam.id, playerProfileId: teammatePP.id, role: TeamMemberRole.CAPTAIN, status: InvitationStatus.ACCEPTED },
    { id: 'tm-8', teamId: officialMemberTeam.id, playerProfileId: officialPP.id, role: TeamMemberRole.PLAYER, status: InvitationStatus.ACCEPTED }
  );

  // ----------------------------------------------------------------
  // 1. Tournament owner solo registration rejected
  // ----------------------------------------------------------------
  console.log('--- Test 1: Tournament owner solo registration rejected ---');
  await expectThrows(
    () => regService.registerPlayer(soloTournament.id, ownerUser.id, {}),
    ForbiddenException,
    'Owner cannot solo register in own tournament'
  );

  // ----------------------------------------------------------------
  // 2. Tournament owner team registration rejected (submitter OR member/captain)
  // ----------------------------------------------------------------
  console.log('\n--- Test 2: Tournament owner team registration rejected ---');
  await expectThrows(
    () => regService.registerTeam(teamTournament.id, ownerUser.id, { teamId: teamCaptainedByOwner.id }),
    ForbiddenException,
    'Owner cannot submit team registration in own tournament'
  );
  await expectThrows(
    () => regService.registerTeam(teamTournament.id, teammateUser.id, { teamId: teamCaptainedByOwner.id }),
    ForbiddenException,
    'Teammate cannot register team captained by tournament owner'
  );
  await expectThrows(
    () => regService.registerTeam(teamTournament.id, playerUser.id, { teamId: teamWithOwnerMember.id }),
    ForbiddenException,
    'Captain cannot register team containing tournament owner as member'
  );

  // ----------------------------------------------------------------
  // 3. Organizer with PlayerProfile participates in third-party tournament
  // ----------------------------------------------------------------
  console.log('\n--- Test 3: Another organizer with Player profile participates in third-party tournament ---');
  const otherOrgSoloReg = await regService.registerPlayer(soloTournament.id, otherOrgUser.id, {});
  assert(Boolean(otherOrgSoloReg && otherOrgSoloReg.status === RegistrationStatus.PENDING), 'Another ORGANIZER with PlayerProfile can solo register in third-party tournament');

  const otherOrgTeamReg = await regService.registerTeam(teamTournament.id, otherOrgUser.id, { teamId: otherOrgTeam.id });
  assert(Boolean(otherOrgTeamReg && otherOrgTeamReg.status === RegistrationStatus.PENDING), 'Another ORGANIZER with PlayerProfile can register their team in third-party tournament');

  // Also test TeamsService.create for an ORGANIZER user with PlayerProfile
  const createdByOrg = await teamsService.create(otherOrgUser.id, { name: 'Dual Role Team', tag: 'DRT' });
  assert(Boolean(createdByOrg && createdByOrg.ownerPlayerProfileId === otherOrgPP.id), 'Another ORGANIZER with PlayerProfile can create and manage a player team');

  // ----------------------------------------------------------------
  // 4. Tournament owner rejected in syncRegistrations
  // ----------------------------------------------------------------
  console.log('\n--- Test 4: Tournament owner & officials rejected in syncRegistrations ---');
  const regCountBeforeSync = prisma.registrations.length;
  await expectThrows(
    () =>
      regService.syncRegistrations(soloTournament.id, ownerUser.id, [
        { id: playerPP.id, name: 'Player One', seed: 1 },
        { id: ownerUser.id, name: 'Owner Org', seed: 2 },
      ]),
    ForbiddenException,
    'syncRegistrations rejects tournament owner by userId without partial writes'
  );
  assert(prisma.registrations.length === regCountBeforeSync, 'No partial registrations created when syncRegistrations rejects owner');

  await expectThrows(
    () =>
      regService.syncRegistrations(soloTournament.id, ownerUser.id, [
        { id: ownerPP.id, name: 'Owner Player', seed: 1 },
      ]),
    ForbiddenException,
    'syncRegistrations rejects tournament owner by playerProfileId'
  );
  await expectThrows(
    () =>
      regService.syncRegistrations(soloTournament.id, ownerUser.id, [
        { email: ownerUser.email, name: 'Owner Org', seed: 1 },
      ]),
    ForbiddenException,
    'syncRegistrations rejects tournament owner by email'
  );
  await expectThrows(
    () =>
      regService.syncRegistrations(soloTournament.id, ownerUser.id, [
        { id: officialPP.id, name: 'Ref One', seed: 1 },
      ]),
    ConflictException,
    'syncRegistrations rejects assigned tournament official'
  );

  // Legitimate sync payload succeeds
  const syncedValid = await regService.syncRegistrations(thirdPartyTournament.id, ownerUser.id, [
    { id: playerPP.id, name: 'Player One', seed: 1 },
    { id: otherOrgPP.id, name: 'Other Org Player', seed: 2 },
  ]);
  assert(syncedValid.length === 2 && syncedValid.every((r) => r.status === RegistrationStatus.APPROVED), 'syncRegistrations succeeds for legitimate participants including another organizer');

  // ----------------------------------------------------------------
  // 4b. Quick-Fill temporary non-UUID participant ID regression checks
  // ----------------------------------------------------------------
  console.log('\n--- Test 4b: Quick-Fill temporary ID skips TournamentOfficial Prisma query without bypassing real officials ---');
  prisma.officialFindUniqueCalls = [];
  const syncedQuickFill = await regService.syncRegistrations(thirdPartyTournament.id, ownerUser.id, [
    { id: 'p-quick-123456-0', name: 'Player 1', displayName: 'Player 1', seed: 1, isTeam: false, isMock: true },
  ]);
  assert(
    syncedQuickFill.length === 1 && syncedQuickFill[0].status === RegistrationStatus.APPROVED,
    'syncRegistrations succeeds with temporary Quick-Fill ID "p-quick-123456-0"'
  );
  assert(
    !prisma.officialFindUniqueCalls.some((c) => c.userId === 'p-quick-123456-0'),
    'Temporary ID "p-quick-123456-0" does not trigger a TournamentOfficial Prisma query'
  );

  // Valid UUID directly passed as participant ID still performs official check
  prisma.officialFindUniqueCalls = [];
  await expectThrows(
    () =>
      regService.syncRegistrations(soloTournament.id, ownerUser.id, [
        { id: officialUser.id, name: 'Ref One', seed: 1 },
      ]),
    ConflictException,
    'Valid official userId UUID triggers TournamentOfficial lookup and is rejected'
  );
  assert(
    prisma.officialFindUniqueCalls.some(
      (c) => c.tournamentId === soloTournament.id && c.userId === officialUser.id
    ),
    'Valid UUID still executes TournamentOfficial.findUnique query'
  );

  // Temporary non-UUID p.id paired with a real assigned official email still blocks via resolved userId
  prisma.officialFindUniqueCalls = [];
  await expectThrows(
    () =>
      regService.syncRegistrations(soloTournament.id, ownerUser.id, [
        { id: 'p-quick-123456-0', email: officialUser.email, name: 'Ref One', seed: 1 },
      ]),
    ConflictException,
    'Temporary non-UUID ID paired with assigned official email does not bypass official protection'
  );
  assert(
    prisma.officialFindUniqueCalls.some(
      (c) => c.tournamentId === soloTournament.id && c.userId === officialUser.id
    ) && !prisma.officialFindUniqueCalls.some((c) => c.userId === 'p-quick-123456-0'),
    'Only resolved valid UUID officialUser.id queried TournamentOfficial.findUnique'
  );

  // Unrelated DB errors for valid UUIDs must NOT be swallowed
  const origOfficialFindUnique = prisma.tournamentOfficial.findUnique;
  prisma.tournamentOfficial.findUnique = async () => {
    throw new Error('Database connection lost');
  };
  try {
    let dbErrMsg = '';
    try {
      await regService.syncRegistrations(soloTournament.id, ownerUser.id, [
        { id: officialUser.id, name: 'Ref One', seed: 1 },
      ]);
    } catch (e: any) {
      dbErrMsg = e?.message || '';
    }
    assert(
      dbErrMsg === 'Database connection lost',
      'Unrelated database error in isAssignedTournamentOfficial is not swallowed'
    );
  } finally {
    prisma.tournamentOfficial.findUnique = origOfficialFindUnique;
  }

  // ----------------------------------------------------------------
  // 5. Team invite & accept prevent owner from joining competing team
  // ----------------------------------------------------------------
  console.log('\n--- Test 5: Team invite & accept prevent tournament owner from joining competing team ---');
  const cleanReg = await regService.registerTeam(teamTournament.id, playerUser.id, { teamId: cleanPlayerTeam.id });
  assert(Boolean(cleanReg), 'Clean team registered in teamTournament');

  await expectThrows(
    () => teamsService.inviteMember(cleanPlayerTeam.id, playerUser.id, { playerProfileId: ownerPP.id }),
    ForbiddenException,
    'inviteMember blocks inviting tournament owner to team registered in their own tournament'
  );

  // Simulate pre-existing pending invite before team registered, then owner tries acceptInvitation
  const preExistingInvite = {
    id: 'tm-pending-owner',
    teamId: cleanPlayerTeam.id,
    playerProfileId: ownerPP.id,
    role: TeamMemberRole.PLAYER,
    status: InvitationStatus.PENDING,
  };
  prisma.teamMembers.push(preExistingInvite);

  await expectThrows(
    () => teamsService.acceptInvitation(cleanPlayerTeam.id, ownerUser.id),
    ForbiddenException,
    'acceptInvitation blocks tournament owner from joining team registered in their own tournament'
  );
  prisma.teamMembers = prisma.teamMembers.filter((m) => m.id !== preExistingInvite.id);

  // ----------------------------------------------------------------
  // 6. Legitimate team invitations (including other organizer) succeed
  // ----------------------------------------------------------------
  console.log('\n--- Test 6: Legitimate team invitations succeed ---');
  const freshMemberUser = { id: '77777777-7777-4777-8777-777777777777', email: 'freshmember@test.com', role: Role.PLAYER };
  const freshMemberPP = { id: 'bbbb7777-7777-4777-8777-777777777777', userId: freshMemberUser.id, displayName: 'Fresh Member' };
  prisma.users.push(freshMemberUser);
  prisma.playerProfiles.push(freshMemberPP);

  await teamsService.inviteMember(cleanPlayerTeam.id, playerUser.id, { playerProfileId: freshMemberPP.id });
  const acceptedFreshMember = await teamsService.acceptInvitation(cleanPlayerTeam.id, freshMemberUser.id);
  assert(acceptedFreshMember.status === InvitationStatus.ACCEPTED, 'Fresh player can be invited and accept invitation to team registered in teamTournament');

  await teamsService.inviteMember(createdByOrg.id, otherOrgUser.id, { playerProfileId: teammatePP.id });
  const acceptedTeammate = await teamsService.acceptInvitation(createdByOrg.id, teammateUser.id);
  assert(acceptedTeammate.status === InvitationStatus.ACCEPTED, 'Other organizer team captain can invite teammate and teammate can accept');

  const thirdPartyTeam = await teamsService.create(teammateUser.id, { name: 'Third Party Squad', tag: 'TPS' });
  await teamsService.inviteMember(thirdPartyTeam.id, teammateUser.id, { playerProfileId: otherOrgPP.id });
  const acceptedOtherOrg = await teamsService.acceptInvitation(thirdPartyTeam.id, otherOrgUser.id);
  assert(acceptedOtherOrg.status === InvitationStatus.ACCEPTED, 'Other organizer with PlayerProfile can be invited and accept invitation to another team in non-conflicting tournament');

  // ----------------------------------------------------------------
  // 7. GET tournaments/:id (findOne / calculateRegistrationStatus)
  // ----------------------------------------------------------------
  console.log('\n--- Test 7: GET tournaments/:id registration eligibility & team detection ---');
  const anonView = await tournamentsService.findOne(teamTournament.id);
  assert(anonView.canRegister === true && anonView.registrationCloseReason === null, 'Anonymous view sees canRegister=true for open tournament');

  const ownerView = await tournamentsService.findOne(teamTournament.id, ownerUser.id);
  assert(ownerView.canRegister === false && ownerView.registrationCloseReason === 'TOURNAMENT_OWNER', 'Owner view sees canRegister=false and registrationCloseReason=TOURNAMENT_OWNER');

  const officialView = await tournamentsService.findOne(teamTournament.id, officialUser.id);
  assert(officialView.canRegister === false && officialView.registrationCloseReason === 'ASSIGNED_OFFICIAL', 'Assigned official view sees canRegister=false and registrationCloseReason=ASSIGNED_OFFICIAL');

  const teammateFreshView = await tournamentsService.findOne(teamTournament.id, teammateUser.id);
  assert(teammateFreshView.canRegister === true && teammateFreshView.registrationCloseReason === null, 'Unregistered eligible user sees canRegister=true');

  // Player One (captain) and Fresh Member (accepted member) are in cleanPlayerTeam (registered in teamTournament)
  const captainTeamView = await tournamentsService.findOne(teamTournament.id, playerUser.id);
  assert(
    captainTeamView.canRegister === false &&
      captainTeamView.registrationCloseReason === 'ALREADY_REGISTERED' &&
      captainTeamView.userRegistrationId === cleanReg.id,
    'Team captain sees canRegister=false and ALREADY_REGISTERED via TEAM registration'
  );

  const memberTeamView = await tournamentsService.findOne(teamTournament.id, freshMemberUser.id);
  assert(
    memberTeamView.canRegister === false &&
      memberTeamView.registrationCloseReason === 'ALREADY_REGISTERED' &&
      memberTeamView.userRegistrationId === cleanReg.id,
    'Team member sees canRegister=false and ALREADY_REGISTERED via TEAM registration'
  );

  const otherOrgTeamView = await tournamentsService.findOne(teamTournament.id, otherOrgUser.id);
  assert(
    otherOrgTeamView.canRegister === false &&
      otherOrgTeamView.registrationCloseReason === 'ALREADY_REGISTERED' &&
      otherOrgTeamView.userRegistrationId === otherOrgTeamReg.id,
    'Registered organizer (otherOrgTeam) sees canRegister=false and ALREADY_REGISTERED via TEAM registration'
  );

  // An unregistered organizer (create a 3rd organizer) viewing teamTournament gets canRegister=true
  const thirdOrgUser = { id: '66666666-6666-4666-8666-666666666666', email: 'org3@org.com', role: Role.ORGANIZER };
  prisma.users.push(thirdOrgUser);
  const thirdOrgView = await tournamentsService.findOne(teamTournament.id, thirdOrgUser.id);
  assert(thirdOrgView.canRegister === true && thirdOrgView.registrationCloseReason === null, 'Non-owner ORGANIZER user sees canRegister=true on open third-party tournament');

  // ----------------------------------------------------------------
  // 8. Assigned officials remain blocked across all registration & team entry points
  // ----------------------------------------------------------------
  console.log('\n--- Test 8: Assigned officials remain blocked ---');
  await expectThrows(
    () => regService.registerPlayer(soloTournament.id, officialUser.id, {}),
    ConflictException,
    'Assigned official blocked from registerPlayer'
  );
  await expectThrows(
    () => regService.registerTeam(teamTournament.id, teammateUser.id, { teamId: officialMemberTeam.id }),
    ConflictException,
    'Team with assigned official member blocked from registerTeam'
  );
  await expectThrows(
    () => teamsService.inviteMember(cleanPlayerTeam.id, playerUser.id, { playerProfileId: officialPP.id }),
    ConflictException,
    'Assigned official blocked from team inviteMember'
  );

  // ----------------------------------------------------------------
  // 9. approveRegistration blocks owner competitor & allows valid registrations
  // ----------------------------------------------------------------
  console.log('\n--- Test 9: approveRegistration guards & valid workflow ---');
  const approvedOtherOrgSolo = await regService.approveRegistration(otherOrgSoloReg.id, ownerUser.id, {});
  assert(approvedOtherOrgSolo.status === RegistrationStatus.APPROVED, 'Valid solo registration (another organizer) approved cleanly');

  // Inject an illegal pre-existing solo registration for the owner and verify approveRegistration blocks it
  const illegalOwnerSoloReg = {
    id: '00000000-0000-4000-c000-999999999991',
    tournamentId: soloTournament.id,
    participantType: ParticipantType.PLAYER,
    playerProfileId: ownerPP.id,
    status: RegistrationStatus.PENDING,
  };
  prisma.registrations.push(illegalOwnerSoloReg);
  await expectThrows(
    () => regService.approveRegistration(illegalOwnerSoloReg.id, ownerUser.id, {}),
    ForbiddenException,
    'approveRegistration rejects approving owner solo registration'
  );

  // Inject an illegal pre-existing team registration containing the owner and verify approveRegistration blocks it
  const illegalOwnerTeamReg = {
    id: '00000000-0000-4000-c000-999999999992',
    tournamentId: teamTournament.id,
    participantType: ParticipantType.TEAM,
    teamId: teamWithOwnerMember.id,
    status: RegistrationStatus.PENDING,
  };
  prisma.registrations.push(illegalOwnerTeamReg);
  await expectThrows(
    () => regService.approveRegistration(illegalOwnerTeamReg.id, ownerUser.id, {}),
    ForbiddenException,
    'approveRegistration rejects approving team registration containing tournament owner'
  );

  console.log('\n================================================================');
  console.log(`VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal error running verification:', err);
  process.exit(1);
});
