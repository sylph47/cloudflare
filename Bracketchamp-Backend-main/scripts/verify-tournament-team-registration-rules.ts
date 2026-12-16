import { RegistrationsService } from '../src/modules/registrations/registrations.service';
import { TeamsService } from '../src/modules/teams/teams.service';
import {
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import {
  ParticipantType,
  RegistrationStatus,
  InvitationStatus,
  TeamMemberRole,
  TournamentStatus,
} from '@prisma/client';

// Mock in-memory database to test the actual business logic of both services
class MockPrismaService {
  public tournaments: any[] = [];
  public users: any[] = [];
  public playerProfiles: any[] = [];
  public organizerProfiles: any[] = [];
  public teams: any[] = [];
  public teamMembers: any[] = [];
  public registrations: any[] = [];

  tournament = {
    findUnique: async (args: any) => {
      const t = this.tournaments.find((x) => x.id === args.where.id);
      if (!t) return null;
      const res = { ...t };
      if (args.include?.settings) {
        res.settings = t.settings;
      }
      return res;
    },
  };

  user = {
    findUnique: async (args: any) => {
      return this.users.find((u) => u.id === args.where.id) || null;
    },
  };

  playerProfile = {
    findUnique: async (args: any) => {
      if (args.where.id) {
        return this.playerProfiles.find((p) => p.id === args.where.id) || null;
      }
      if (args.where.userId) {
        return this.playerProfiles.find((p) => p.userId === args.where.userId) || null;
      }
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
        res.members = members.map((m) => {
          const mCopy = { ...m };
          if (args.include.members.include?.playerProfile) {
            mCopy.playerProfile = this.playerProfiles.find((p) => p.id === m.playerProfileId);
          }
          return mCopy;
        });
      }
      return res;
    },
    findFirst: async (args: any) => {
      let team: any = null;
      if (args.where.id) {
        team = this.teams.find((t) => t.id === args.where.id);
      } else if (args.where.OR) {
        team = this.teams.find((t) =>
          args.where.OR.some(
            (cond: any) =>
              (cond.name?.equals && t.name.toLowerCase() === cond.name.equals.toLowerCase()) ||
              (cond.tag?.equals && t.tag.toLowerCase() === cond.tag.equals.toLowerCase())
          )
        );
      }
      if (!team) return null;
      const res = { ...team };
      if (args.include?.ownerPlayerProfile) {
        res.ownerPlayerProfile = this.playerProfiles.find((p) => p.id === team.ownerPlayerProfileId);
      }
      return res;
    },
    findMany: async (args: any) => {
      return this.teams;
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
        if (args.where.playerProfileId?.in && !args.where.playerProfileId.in.includes(m.playerProfileId)) return false;
        if (args.where.playerProfileId && typeof args.where.playerProfileId === 'string' && m.playerProfileId !== args.where.playerProfileId) return false;
        if (args.where.status && m.status !== args.where.status) return false;
        return true;
      }) || null;
    },
    findMany: async (args: any) => {
      return this.teamMembers;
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
  };

  registration = {
    findUnique: async (args: any) => {
      const reg = this.registrations.find((r) => r.id === args.where.id);
      if (!reg) return null;
      const res = { ...reg };
      if (args.include?.tournament) {
        const t = this.tournaments.find((x) => x.id === reg.tournamentId);
        res.tournament = { ...t };
      }
      return res;
    },
    findFirst: async (args: any) => {
      return this.registrations.find((r) => {
        if (args.where.tournamentId && r.tournamentId !== args.where.tournamentId) return false;
        if (args.where.teamId && typeof args.where.teamId === 'string' && r.teamId !== args.where.teamId) return false;
        if (args.where.teamId?.not && r.teamId === args.where.teamId.not) return false;
        if (args.where.playerProfileId && r.playerProfileId !== args.where.playerProfileId) return false;
        if (args.where.playerProfileId?.in && !args.where.playerProfileId.in.includes(r.playerProfileId)) return false;
        if (args.where.participantType && r.participantType !== args.where.participantType) return false;
        if (args.where.status?.in && !args.where.status.in.includes(r.status)) return false;
        return true;
      }) || null;
    },
    findMany: async (args: any) => {
      return this.registrations.filter((r) => {
        if (args.where?.tournamentId && r.tournamentId !== args.where.tournamentId) return false;
        if (args.where?.teamId && typeof args.where.teamId === 'string' && r.teamId !== args.where.teamId) return false;
        if (args.where?.teamId?.not && r.teamId === args.where.teamId.not) return false;
        if (args.where?.status?.in && !args.where.status.in.includes(r.status)) return false;
        return true;
      }).map((r) => {
        const copy = { ...r };
        if (args.include?.tournament) {
          const t = this.tournaments.find((x) => x.id === r.tournamentId);
          copy.tournament = { ...t };
        }
        return copy;
      });
    },
    count: async () => this.registrations.length,
    create: async (args: any) => {
      const reg = { id: `reg-${Date.now()}-${Math.random()}`, ...args.data };
      this.registrations.push(reg);
      return reg;
    },
    update: async (args: any) => {
      const reg = this.registrations.find((x) => x.id === args.where.id);
      if (!reg) throw new Error('Not found');
      Object.assign(reg, args.data);
      return reg;
    },
  };

  $transaction = async (fn: any) => fn(this);
}

const mockNotificationsService: any = {
  createNotification: async () => {},
};
const mockAuditLogsService: any = {
  logAction: async () => {},
};
const mockCacheService: any = {
  invalidateTournament: async () => {},
};

async function runTests() {
  console.log('=== Verifying Tournament Team-Registration Rules ===\n');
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

  const prisma = new MockPrismaService();
  const regService = new RegistrationsService(
    prisma as any,
    mockNotificationsService,
    mockAuditLogsService,
    mockCacheService
  );
  const teamsService = new TeamsService(prisma as any);

  // Setup: Users & Player Profiles
  const userA = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', username: 'PlayerA', email: 'a@example.com' };
  const userB = { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', username: 'PlayerB', email: 'b@example.com' };
  const userC = { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', username: 'PlayerC', email: 'c@example.com' };
  prisma.users.push(userA, userB, userC);

  const profileA = { id: '11111111-1111-4111-8111-111111111111', userId: userA.id, displayName: 'Player A' };
  const profileB = { id: '22222222-2222-4222-8222-222222222222', userId: userB.id, displayName: 'Player B' };
  const profileC = { id: '33333333-3333-4333-8333-333333333333', userId: userC.id, displayName: 'Player C' };
  prisma.playerProfiles.push(profileA, profileB, profileC);

  // Tournament X: Team tournament, registration open
  const tournamentX = {
    id: '10000000-0000-4000-8000-000000000001',
    name: 'Championship X',
    status: TournamentStatus.REGISTRATION_OPEN,
    settings: {
      allowTeams: true,
      allowSoloPlayers: false,
      minTeamSize: 3,
      maxTeamSize: 5,
    },
  };
  // Tournament Y: Team tournament, registration open
  const tournamentY = {
    id: '10000000-0000-4000-8000-000000000002',
    name: 'Invitational Y',
    status: TournamentStatus.REGISTRATION_OPEN,
    settings: {
      allowTeams: true,
      allowSoloPlayers: false,
      minTeamSize: 3,
      maxTeamSize: 5,
    },
  };
  // Tournament Z: Registration closed / Roster locked
  const tournamentZ = {
    id: '10000000-0000-4000-8000-000000000003',
    name: 'Closed Tourney Z',
    status: TournamentStatus.REGISTRATION_CLOSED,
    settings: {
      allowTeams: true,
      allowSoloPlayers: false,
      minTeamSize: 3,
      maxTeamSize: 5,
    },
  };
  prisma.tournaments.push(tournamentX, tournamentY, tournamentZ);

  // Team 1: Captained by Player A, Player B is a member
  const team1 = {
    id: '20000000-0000-4000-8000-000000000001',
    name: 'Team Alpha',
    tag: 'ALP',
    ownerPlayerProfileId: profileA.id,
    status: 'ACTIVE',
  };
  // Team 2: Captained by Player C
  const team2 = {
    id: '20000000-0000-4000-8000-000000000002',
    name: 'Team Beta',
    tag: 'BET',
    ownerPlayerProfileId: profileC.id,
    status: 'ACTIVE',
  };
  prisma.teams.push(team1, team2);

  // Team 1 Members
  const tm1A = { id: '30000000-0000-4000-8000-000000000001', teamId: team1.id, playerProfileId: profileA.id, role: TeamMemberRole.CAPTAIN, status: InvitationStatus.ACCEPTED };
  const tm1B = { id: '30000000-0000-4000-8000-000000000002', teamId: team1.id, playerProfileId: profileB.id, role: TeamMemberRole.PLAYER, status: InvitationStatus.ACCEPTED };
  prisma.teamMembers.push(tm1A, tm1B);

  // Team 2 Members
  const tm2C = { id: '30000000-0000-4000-8000-000000000003', teamId: team2.id, playerProfileId: profileC.id, role: TeamMemberRole.CAPTAIN, status: InvitationStatus.ACCEPTED };
  prisma.teamMembers.push(tm2C);

  console.log('--- Test 1: Incomplete Teams Allowed At Initial Registration (Rule 3 & 4 & 9) ---');
  // Team 1 only has 2 members, but minTeamSize is 3. Initial registration must SUCCEED because incomplete teams are allowed while registration is open!
  try {
    const reg = await regService.registerTeam(tournamentX.id, userA.id, { teamId: team1.id });
    assert(!!reg && reg.status === RegistrationStatus.PENDING, 'Incomplete team (2/3 members) successfully registers during open registration');
  } catch (err: any) {
    assert(false, `Should allow incomplete team registration, got error: ${err.message}`);
  }

  console.log('\n--- Test 2: Solo registration in team-only tournament gives clear guidance ---');
  try {
    await regService.registerPlayer(tournamentX.id, userC.id);
    assert(false, 'Solo player should not register in team-only tournament');
  } catch (err: any) {
    assert(
      err instanceof BadRequestException &&
      err.message === 'This tournament requires team registration. Please select or create a team to register.',
      `Correct message returned: "${err.message}"`
    );
  }

  console.log('\n--- Test 3: One Team Per Tournament Rule (Rule 1 & Rule 6) ---');
  // Team 2 (Player C captain) also registers for Tournament X (incomplete team is allowed)
  try {
    const reg2 = await regService.registerTeam(tournamentX.id, userC.id, { teamId: team2.id });
    assert(!!reg2 && reg2.status === RegistrationStatus.PENDING, 'Team 2 registers for Tournament X as an incomplete team');
  } catch (err: any) {
    assert(false, `Team 2 should be able to register: ${err.message}`);
  }

  // Angle 1: Player A creates Team 4 (captained by A) and tries to register Team 4 in Tournament X (where A is already in Team 1)
  const team4 = {
    id: '20000000-0000-4000-8000-000000000004',
    name: 'Team Delta',
    tag: 'DEL',
    ownerPlayerProfileId: profileA.id,
    status: 'ACTIVE',
  };
  prisma.teams.push(team4);
  prisma.teamMembers.push({
    id: '30000000-0000-4000-8000-000000000005',
    teamId: team4.id,
    playerProfileId: profileA.id,
    role: TeamMemberRole.CAPTAIN,
    status: InvitationStatus.ACCEPTED,
  });

  try {
    await regService.registerTeam(tournamentX.id, userA.id, { teamId: team4.id });
    assert(false, 'Should reject Player A registering another team in Tournament X');
  } catch (err: any) {
    assert(
      err instanceof ConflictException &&
      err.message === 'You are already a member of another team in this tournament. Leave that team before joining another.',
      `Player A registering another team rejected with exact required message: "${err.message}"`
    );
  }

  // Angle 2: Team 2 (in Tournament X) invites Player B (who is in Team 1 for Tournament X)
  try {
    await teamsService.inviteMember(team2.id, userC.id, { playerProfileId: profileB.id });
    assert(false, 'Should reject inviting a player who is already registered with another team in Tournament X');
  } catch (err: any) {
    assert(
      err instanceof ConflictException &&
      err.message.includes('already a member of another team in tournament "Championship X"'),
      `Invite rejected with clear conflict: "${err.message}"`
    );
  }

  // Angle 3: Player B receives a pending invite to Team 2 and tries to accept it
  const pendingInvite = {
    id: '30000000-0000-4000-8000-000000000009',
    teamId: team2.id,
    playerProfileId: profileB.id,
    role: TeamMemberRole.PLAYER,
    status: InvitationStatus.PENDING,
  };
  prisma.teamMembers.push(pendingInvite);

  try {
    await teamsService.acceptInvitation(team2.id, userB.id);
    assert(false, 'Should reject accepting invite when player is already in Team 1 for Tournament X');
  } catch (err: any) {
    assert(
      err instanceof ConflictException &&
      err.message === 'You are already a member of another team in this tournament. Leave that team before joining another.',
      `Accept invite rejected with exact required message: "${err.message}"`
    );
  }
  // Remove pending invite
  prisma.teamMembers = prisma.teamMembers.filter((m) => m.id !== pendingInvite.id);

  console.log('\n--- Test 4: Cross-Tournament Membership Allowed (Rule 2) ---');
  // Team 3 (Player C captain) registers for Tournament Y (where Team 1 is NOT registered).
  const team3 = {
    id: '20000000-0000-4000-8000-000000000003',
    name: 'Team Gamma',
    tag: 'GAM',
    ownerPlayerProfileId: profileC.id,
    status: 'ACTIVE',
  };
  prisma.teams.push(team3);
  prisma.teamMembers.push({
    id: '30000000-0000-4000-8000-000000000004',
    teamId: team3.id,
    playerProfileId: profileC.id,
    role: TeamMemberRole.CAPTAIN,
    status: InvitationStatus.ACCEPTED,
  });

  try {
    const regY = await regService.registerTeam(tournamentY.id, userC.id, { teamId: team3.id });
    assert(!!regY, 'Team 3 successfully registers for Tournament Y');
  } catch (err: any) {
    assert(false, `Failed to register Team 3 for Tournament Y: ${err.message}`);
  }

  // Player B (member of Team 1 in Tournament X) can join Team 3 in Tournament Y!
  // A player MAY belong to different teams in different tournaments.
  try {
    await teamsService.inviteMember(team3.id, userC.id, { playerProfileId: profileB.id });
    assert(true, 'Player B successfully invited to Team 3 for Tournament Y');
    await teamsService.acceptInvitation(team3.id, userB.id);
    assert(true, 'Player B successfully accepted invitation to Team 3 for Tournament Y (Rule 2 satisfied)');
  } catch (err: any) {
    assert(false, `Should allow player to join different team in different tournament: ${err.message}`);
  }

  console.log('\n--- Test 5: Leave Team & Join Another In Same Tournament (Rule 7) ---');
  // In Tournament X: Player B is in Team 1. Player B leaves Team 1.
  try {
    await teamsService.leaveTeam(team1.id, userB.id);
    assert(true, 'Player B successfully left Team 1 while registration is open');
  } catch (err: any) {
    assert(false, `Failed to leave team: ${err.message}`);
  }

  // Now in Tournament X: Player B is no longer an active member of Team 1.
  // Team 2 can now invite Player B to join Team 2 in Tournament X, and Player B can accept!
  try {
    await teamsService.inviteMember(team2.id, userC.id, { playerProfileId: profileB.id });
    assert(true, 'Team 2 successfully invited Player B after Player B left Team 1');
    await teamsService.acceptInvitation(team2.id, userB.id);
    assert(true, 'Player B successfully accepted invite and joined Team 2 in Tournament X (Rule 7 satisfied)');
  } catch (err: any) {
    assert(false, `Player B should be able to join Team 2 after leaving Team 1: ${err.message}`);
  }

  console.log('\n--- Test 6: Roster Lock Enforcement (Rule 8) ---');
  // Team 2 registers in Tournament Z (which has status REGISTRATION_CLOSED).
  prisma.registrations.push({
    id: '10000000-0000-4000-8000-000000000099',
    tournamentId: tournamentZ.id,
    teamId: team2.id,
    participantType: ParticipantType.TEAM,
    status: RegistrationStatus.APPROVED,
  });

  // Attempting to remove or invite members when tournament is locked must be blocked
  try {
    await teamsService.removeMember(team2.id, userC.id, { playerProfileId: profileB.id });
    assert(false, 'Should block removing member when tournament roster is locked');
  } catch (err: any) {
    assert(
      err instanceof BadRequestException &&
      err.message.includes('roster changes are locked for tournament "Closed Tourney Z"'),
      `Roster lock enforced on remove: "${err.message}"`
    );
  }

  try {
    await teamsService.leaveTeam(team2.id, userB.id);
    assert(false, 'Should block leaving team when tournament roster is locked');
  } catch (err: any) {
    assert(
      err instanceof BadRequestException &&
      err.message.includes('roster changes are locked for tournament "Closed Tourney Z"'),
      `Roster lock enforced on leave: "${err.message}"`
    );
  }

  console.log('\n================================================================');
  console.log(`VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal error running tests:', err);
  process.exit(1);
});
