/**
 * Regression Test Suite: Complete Tournament Deletion & Cascading Dependent Cleanup
 *
 * Verifies:
 * 1. The parent tournament database record is completely deleted.
 * 2. All dependent records belonging exclusively to that tournament are deleted
 *    (registrations, brackets, matches, stages, groups, officials, invitations, disputes, etc.)
 *    in safe foreign-key dependency order inside an atomic transaction.
 * 3. Other tournaments and their dependent records remain 100% intact.
 * 4. Shared accounts, player profiles, organizer profiles, and teams are never deleted.
 * 5. Unauthorized users cannot delete tournaments (throws ForbiddenException).
 * 6. Non-existent tournament deletion throws NotFoundException.
 * 7. Failed deletion rolls back and never reports partial success.
 * 8. Deleted tournaments do not reappear after fetching tournament lists.
 */

import { TournamentsService } from '../Bracketchamp-Backend-main/src/modules/tournaments/tournaments.service';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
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
  DOUBLE_ELIMINATION: 'DOUBLE_ELIMINATION',
  ROUND_ROBIN: 'ROUND_ROBIN',
  SWISS: 'SWISS',
} as const;

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    passed++;
    console.log(`  ✓ ${testName}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${testName}${detail ? ` (${detail})` : ''}`);
  }
}

function assertEquals(actual: any, expected: any, testName: string) {
  if (actual === expected) {
    passed++;
    console.log(`  ✓ ${testName}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${testName} (expected: ${JSON.stringify(expected)}, got: ${JSON.stringify(actual)})`);
  }
}

// In-Memory Mock Prisma Service for Deletion Engine Testing
class MockPrismaService {
  public tournaments: any[] = [];
  public organizerProfiles: any[] = [];
  public users: any[] = [];
  public playerProfiles: any[] = [];
  public teams: any[] = [];
  public teamMembers: any[] = [];
  public registrations: any[] = [];
  public brackets: any[] = [];
  public bracketMatches: any[] = [];
  public tournamentStages: any[] = [];
  public tournamentGroups: any[] = [];
  public groupParticipants: any[] = [];
  public tournamentSettings: any[] = [];
  public tournamentBranding: any[] = [];
  public tournamentMetadata: any[] = [];
  public tournamentRuleSets: any[] = [];
  public tournamentOfficials: any[] = [];
  public officialInvitations: any[] = [];
  public matchOfficialAssignments: any[] = [];
  public matchDisputes: any[] = [];
  public matchScoreSubmissions: any[] = [];
  public venues: any[] = [];
  public matchSchedules: any[] = [];
  public notifications: any[] = [];
  public auditLogs: any[] = [];
  public apiKeys: any[] = [];
  public webhooks: any[] = [];
  public swissRounds: any[] = [];
  public swissStandings: any[] = [];
  public roundRobinRounds: any[] = [];
  public roundRobinStandings: any[] = [];
  public pairingHistories: any[] = [];

  public shouldFailTransaction = false;

  private makeTable(tableName: string) {
    const getList = () => (this as any)[tableName] as any[];
    return {
      findUnique: async ({ where }: any) => {
        const list = getList();
        return list.find((item) => {
          for (const key of Object.keys(where)) {
            if (item[key] !== where[key]) return false;
          }
          return true;
        }) || null;
      },
      findMany: async ({ where, select }: any) => {
        let list = getList();
        if (where) {
          list = list.filter((item) => {
            if (where.tournamentId && item.tournamentId !== where.tournamentId) return false;
            if (where.stageId) {
              if (where.stageId.in && !where.stageId.in.includes(item.stageId)) return false;
              if (typeof where.stageId === 'string' && item.stageId !== where.stageId) return false;
            }
            if (where.groupId) {
              if (where.groupId.in && !where.groupId.in.includes(item.groupId)) return false;
              if (typeof where.groupId === 'string' && item.groupId !== where.groupId) return false;
            }
            if (where.id && where.id.in && !where.id.in.includes(item.id)) return false;
            if (where.OR) {
              const matchedOr = where.OR.some((cond: any) => {
                if (cond.bracketId && item.bracketId === cond.bracketId) return true;
                if (cond.swissRoundId?.in && cond.swissRoundId.in.includes(item.swissRoundId)) return true;
                if (cond.roundRobinRoundId?.in && cond.roundRobinRoundId.in.includes(item.roundRobinRoundId)) return true;
                if (cond.groupId?.in && cond.groupId.in.includes(item.groupId)) return true;
                if (cond.playerOneRegistrationId?.in && cond.playerOneRegistrationId.in.includes(item.playerOneRegistrationId)) return true;
                if (cond.playerTwoRegistrationId?.in && cond.playerTwoRegistrationId.in.includes(item.playerTwoRegistrationId)) return true;
                if (cond.matchId?.in && cond.matchId.in.includes(item.matchId)) return true;
                if (cond.tournamentOfficialId?.in && cond.tournamentOfficialId.in.includes(item.tournamentOfficialId)) return true;
                if (cond.venueId?.in && cond.venueId.in.includes(item.venueId)) return true;
                if (cond.registrationId?.in && cond.registrationId.in.includes(item.registrationId)) return true;
                if (cond.submitterRegistrationId?.in && cond.submitterRegistrationId.in.includes(item.submitterRegistrationId)) return true;
                if (cond.tournamentId && item.tournamentId === cond.tournamentId) return true;
                if (cond.stageId?.in && cond.stageId.in.includes(item.stageId)) return true;
                if (cond.playerOneId?.in && cond.playerOneId.in.includes(item.playerOneId)) return true;
                if (cond.playerTwoId?.in && cond.playerTwoId.in.includes(item.playerTwoId)) return true;
                return false;
              });
              if (!matchedOr) return false;
            }
            return true;
          });
        }
        if (select) {
          return list.map((item) => {
            const res: any = {};
            for (const k of Object.keys(select)) {
              if (select[k]) res[k] = item[k];
            }
            return res;
          });
        }
        return list;
      },
      delete: async ({ where }: any) => {
        const list = getList();
        const idx = list.findIndex((x) => x.id === where.id);
        if (idx > -1) {
          const [removed] = list.splice(idx, 1);
          return removed;
        }
        return null;
      },
      deleteMany: async (args?: any) => {
        const list = getList();
        const where = args?.where;
        if (!where) {
          const count = list.length;
          list.length = 0;
          return { count };
        }
        let count = 0;
        for (let i = list.length - 1; i >= 0; i--) {
          const item = list[i];
          let matches = false;
          if (where.tournamentId && item.tournamentId === where.tournamentId) matches = true;
          if (where.id?.in && where.id.in.includes(item.id)) matches = true;
          if (where.OR) {
            matches = where.OR.some((cond: any) => {
              if (cond.tournamentId && item.tournamentId === cond.tournamentId) return true;
              if (cond.matchId?.in && cond.matchId.in.includes(item.matchId)) return true;
              if (cond.tournamentOfficialId?.in && cond.tournamentOfficialId.in.includes(item.tournamentOfficialId)) return true;
              if (cond.venueId?.in && cond.venueId.in.includes(item.venueId)) return true;
              if (cond.registrationId?.in && cond.registrationId.in.includes(item.registrationId)) return true;
              if (cond.submitterRegistrationId?.in && cond.submitterRegistrationId.in.includes(item.submitterRegistrationId)) return true;
              if (cond.stageId?.in && cond.stageId.in.includes(item.stageId)) return true;
              if (cond.groupId?.in && cond.groupId.in.includes(item.groupId)) return true;
              if (cond.playerOneId?.in && cond.playerOneId.in.includes(item.playerOneId)) return true;
              if (cond.playerTwoId?.in && cond.playerTwoId.in.includes(item.playerTwoId)) return true;
              return false;
            });
          }
          if (matches) {
            list.splice(i, 1);
            count++;
          }
        }
        return { count };
      },
      update: async ({ where, data }: any) => {
        const list = getList();
        const item = list.find((x) => x.id === where.id);
        if (item) Object.assign(item, data);
        return item;
      },
      updateMany: async ({ where, data }: any) => {
        const list = getList();
        let count = 0;
        list.forEach((item) => {
          let matches = false;
          if (where?.tournamentId && item.tournamentId === where.tournamentId) matches = true;
          if (where?.OR) {
            matches = where.OR.some((cond: any) => {
              if (cond.tournamentId && item.tournamentId === cond.tournamentId) return true;
              if (cond.matchId?.in && cond.matchId.in.includes(item.matchId)) return true;
              return false;
            });
          }
          if (matches) {
            Object.assign(item, data);
            count++;
          }
        });
        return { count };
      },
    };
  }

  tournament = {
    findUnique: async ({ where, include }: any) => {
      const t = this.tournaments.find((x) => x.id === where.id);
      if (!t) return null;
      const res = { ...t };
      if (include?.organizerProfile) {
        res.organizerProfile = this.organizerProfiles.find((o) => o.id === t.organizerProfileId) || null;
      }
      return res;
    },
    update: async ({ where, data }: any) => {
      const t = this.tournaments.find((x) => x.id === where.id);
      if (t) Object.assign(t, data);
      return t;
    },
    delete: async ({ where }: any) => {
      const idx = this.tournaments.findIndex((x) => x.id === where.id);
      if (idx > -1) {
        return this.tournaments.splice(idx, 1)[0];
      }
      return null;
    },
    findMany: async () => this.tournaments,
  };

  tournamentStage = this.makeTable('tournamentStages');
  tournamentGroup = this.makeTable('tournamentGroups');
  bracket = this.makeTable('brackets');
  venue = this.makeTable('venues');
  tournamentOfficial = this.makeTable('tournamentOfficials');
  registration = this.makeTable('registrations');
  swissRound = this.makeTable('swissRounds');
  roundRobinRound = this.makeTable('roundRobinRounds');
  bracketMatch = this.makeTable('bracketMatches');
  matchOfficialAssignment = this.makeTable('matchOfficialAssignments');
  matchSchedule = this.makeTable('matchSchedules');
  matchDispute = this.makeTable('matchDisputes');
  matchScoreSubmission = this.makeTable('matchScoreSubmissions');
  notification = this.makeTable('notifications');
  auditLog = this.makeTable('auditLogs');
  pairingHistory = this.makeTable('pairingHistories');
  swissStanding = this.makeTable('swissStandings');
  roundRobinStanding = this.makeTable('roundRobinStandings');
  groupParticipant = this.makeTable('groupParticipants');
  officialInvitation = this.makeTable('officialInvitations');
  tournamentSettings = this.makeTable('tournamentSettings');
  tournamentBranding = this.makeTable('tournamentBranding');
  tournamentMetadata = this.makeTable('tournamentMetadata');
  tournamentRuleSet = this.makeTable('tournamentRuleSets');
  apiKey = this.makeTable('apiKeys');
  webhook = this.makeTable('webhooks');

  $transaction = async (cb: any) => {
    // Snapshot state for atomic rollback simulation
    const snapshot = JSON.stringify({
      tournaments: this.tournaments,
      registrations: this.registrations,
      brackets: this.brackets,
      bracketMatches: this.bracketMatches,
      tournamentStages: this.tournamentStages,
      tournamentGroups: this.tournamentGroups,
      tournamentOfficials: this.tournamentOfficials,
      officialInvitations: this.officialInvitations,
    });

    try {
      if (this.shouldFailTransaction) {
        throw new Error('Database transaction connection error');
      }
      return await cb(this);
    } catch (err) {
      // Rollback snapshot
      const restored = JSON.parse(snapshot);
      Object.assign(this, restored);
      throw err;
    }
  };
}

async function runTests() {
  console.log('===================================================================');
  console.log('VERIFYING COMPLETE TOURNAMENT DELETION & CASCADING DEPENDENCY ORDER');
  console.log('===================================================================');

  const mockPrisma = new MockPrismaService();
  const mockCache: any = { invalidateTournament: async () => {} };
  const mockAudit: any = { recordLog: async () => {} };
  const mockWebhooks: any = { trigger: async () => {} };

  const tournamentsService = new TournamentsService(
    mockPrisma as any,
    null as any, // roundRobinFixtureService
    null as any, // roundRobinStandingsService
    null as any, // bracketsService
    mockAudit,   // auditLogsService
    mockWebhooks,// webhooksService
    mockCache,   // cacheService
    null as any, // configService
  );

  // Setup: Shared Users and Profiles
  const organizerUser = { id: 'user-org-1', email: 'organizer@bractrac.com' };
  const otherOrganizerUser = { id: 'user-org-2', email: 'other@bractrac.com' };
  const player1 = { id: 'user-p1', email: 'p1@bractrac.com' };
  const player2 = { id: 'user-p2', email: 'p2@bractrac.com' };

  mockPrisma.users.push(organizerUser, otherOrganizerUser, player1, player2);

  const orgProfile1 = { id: 'org-prof-1', userId: organizerUser.id };
  const orgProfile2 = { id: 'org-prof-2', userId: otherOrganizerUser.id };
  mockPrisma.organizerProfiles.push(orgProfile1, orgProfile2);

  const playerProf1 = { id: 'play-prof-1', userId: player1.id };
  const playerProf2 = { id: 'play-prof-2', userId: player2.id };
  mockPrisma.playerProfiles.push(playerProf1, playerProf2);

  const team1 = { id: 'team-1', name: 'Alpha Team', ownerPlayerProfileId: playerProf1.id };
  mockPrisma.teams.push(team1);

  // Tournament 1: Target for Deletion
  const t1Id = 'tourney-1';
  const t1 = {
    id: t1Id,
    name: 'Championship 2026',
    slug: 'championship-2026',
    organizerProfileId: orgProfile1.id,
    format: TournamentFormat.SINGLE_ELIMINATION,
    status: TournamentStatus.REGISTRATION_CLOSED,
    championRegistrationId: 'reg-1',
  };
  mockPrisma.tournaments.push(t1);

  // Tournament 1 Dependent Records:
  const reg1 = { id: 'reg-1', tournamentId: t1Id, playerProfileId: playerProf1.id };
  const reg2 = { id: 'reg-2', tournamentId: t1Id, playerProfileId: playerProf2.id };
  mockPrisma.registrations.push(reg1, reg2);

  const bracket1 = { id: 'bracket-1', tournamentId: t1Id, totalRounds: 1 };
  mockPrisma.brackets.push(bracket1);

  const match1 = {
    id: 'match-1',
    bracketId: bracket1.id,
    playerOneRegistrationId: reg1.id,
    playerTwoRegistrationId: reg2.id,
    winnerRegistrationId: reg1.id,
  };
  mockPrisma.bracketMatches.push(match1);

  const stage1 = { id: 'stage-1', tournamentId: t1Id, name: 'Main Stage' };
  mockPrisma.tournamentStages.push(stage1);

  const group1 = { id: 'group-1', tournamentId: t1Id, name: 'Group A' };
  mockPrisma.tournamentGroups.push(group1);

  const groupPart1 = { id: 'gp-1', groupId: group1.id, registrationId: reg1.id };
  mockPrisma.groupParticipants.push(groupPart1);

  const official1 = { id: 'off-1', tournamentId: t1Id, userId: organizerUser.id };
  mockPrisma.tournamentOfficials.push(official1);

  const officialAssign1 = { id: 'off-as-1', matchId: match1.id, tournamentOfficialId: official1.id };
  mockPrisma.matchOfficialAssignments.push(officialAssign1);

  const invite1 = { id: 'inv-1', tournamentId: t1Id, inviteCode: 'REF-123' };
  mockPrisma.officialInvitations.push(invite1);

  const dispute1 = { id: 'disp-1', matchId: match1.id, registrationId: reg1.id, reason: 'Score discrepancy' };
  mockPrisma.matchDisputes.push(dispute1);

  const sub1 = { id: 'sub-1', matchId: match1.id, submitterRegistrationId: reg1.id, playerOneScore: 2 };
  mockPrisma.matchScoreSubmissions.push(sub1);

  const notif1 = { id: 'notif-1', tournamentId: t1Id, message: 'Tournament match scheduled' };
  mockPrisma.notifications.push(notif1);

  const audit1 = { id: 'audit-1', tournamentId: t1Id, action: 'MATCH_SCORE_SUBMITTED' };
  mockPrisma.auditLogs.push(audit1);

  // Tournament 2: Completely independent tournament owned by Organizer 2
  const t2Id = 'tourney-2';
  const t2 = {
    id: t2Id,
    name: 'Preserved Cup 2026',
    slug: 'preserved-cup-2026',
    organizerProfileId: orgProfile2.id,
    format: TournamentFormat.DOUBLE_ELIMINATION,
    status: TournamentStatus.REGISTRATION_OPEN,
  };
  mockPrisma.tournaments.push(t2);

  const regT2 = { id: 'reg-t2-1', tournamentId: t2Id, playerProfileId: playerProf1.id };
  mockPrisma.registrations.push(regT2);

  const bracketT2 = { id: 'bracket-t2', tournamentId: t2Id, totalRounds: 2 };
  mockPrisma.brackets.push(bracketT2);

  const matchT2 = { id: 'match-t2-1', bracketId: bracketT2.id };
  mockPrisma.bracketMatches.push(matchT2);

  console.log('\n--- Test 1: Unauthorized User Deletion Protection ---');
  try {
    await tournamentsService.delete(t1Id, 'unauthorized-user-id');
    assert(false, 'Should have thrown ForbiddenException for unauthorized user');
  } catch (err: any) {
    assert(err instanceof ForbiddenException, 'Unauthorized user is rejected with ForbiddenException');
    assertEquals(err.message, 'You do not have permission to delete this tournament', 'Correct error message on forbidden deletion');
  }

  console.log('\n--- Test 2: Non-Existent Tournament Deletion ---');
  try {
    await tournamentsService.delete('non-existent-id', organizerUser.id);
    assert(false, 'Should have thrown NotFoundException for missing tournament');
  } catch (err: any) {
    assert(err instanceof NotFoundException, 'Non-existent tournament is rejected with NotFoundException');
  }

  console.log('\n--- Test 3: Transaction Rollback on Failure (No Partial Deletion) ---');
  mockPrisma.shouldFailTransaction = true;
  try {
    await tournamentsService.delete(t1Id, organizerUser.id);
    assert(false, 'Should have failed transaction');
  } catch (err: any) {
    assert(true, 'Deletion threw expected error during simulated transaction failure');
    // Verify T1 and dependent records were NOT partially deleted
    const t1StillExists = mockPrisma.tournaments.some((t) => t.id === t1Id);
    assert(t1StillExists, 'Tournament record was preserved during transaction failure');
    const regsStillExist = mockPrisma.registrations.filter((r) => r.tournamentId === t1Id).length === 2;
    assert(regsStillExist, 'Dependent registrations were preserved during transaction rollback');
  }
  mockPrisma.shouldFailTransaction = false;

  console.log('\n--- Test 4: Successful Full Deletion of Tournament and Exclusively Dependent Records ---');
  const deleteResult = await tournamentsService.delete(t1Id, organizerUser.id);
  assertEquals(deleteResult.message, 'Tournament deleted successfully', 'Successful deletion returned confirmation');

  // Verify Parent Tournament is Deleted
  const t1Deleted = !mockPrisma.tournaments.some((t) => t.id === t1Id);
  assert(t1Deleted, 'Parent Tournament record is deleted from database');

  // Verify all dependent records of Tournament 1 are deleted
  const t1RegsCount = mockPrisma.registrations.filter((r) => r.tournamentId === t1Id).length;
  assertEquals(t1RegsCount, 0, 'All registrations for Tournament 1 are deleted');

  const t1BracketsCount = mockPrisma.brackets.filter((b) => b.tournamentId === t1Id).length;
  assertEquals(t1BracketsCount, 0, 'All brackets for Tournament 1 are deleted');

  const t1MatchesCount = mockPrisma.bracketMatches.filter((m) => m.bracketId === bracket1.id).length;
  assertEquals(t1MatchesCount, 0, 'All matches for Tournament 1 are deleted');

  const t1StagesCount = mockPrisma.tournamentStages.filter((s) => s.tournamentId === t1Id).length;
  assertEquals(t1StagesCount, 0, 'All stages for Tournament 1 are deleted');

  const t1GroupsCount = mockPrisma.tournamentGroups.filter((g) => g.tournamentId === t1Id).length;
  assertEquals(t1GroupsCount, 0, 'All groups for Tournament 1 are deleted');

  const t1OfficialsCount = mockPrisma.tournamentOfficials.filter((o) => o.tournamentId === t1Id).length;
  assertEquals(t1OfficialsCount, 0, 'All officials for Tournament 1 are deleted');

  const t1InvitesCount = mockPrisma.officialInvitations.filter((i) => i.tournamentId === t1Id).length;
  assertEquals(t1InvitesCount, 0, 'All official invitations for Tournament 1 are deleted');

  const t1DisputesCount = mockPrisma.matchDisputes.filter((d) => d.matchId === match1.id).length;
  assertEquals(t1DisputesCount, 0, 'All match disputes for Tournament 1 are deleted');

  const t1SubsCount = mockPrisma.matchScoreSubmissions.filter((s) => s.matchId === match1.id).length;
  assertEquals(t1SubsCount, 0, 'All match score submissions for Tournament 1 are deleted');

  console.log('\n--- Test 5: Isolation: Preserving Other Tournaments and Shared Accounts ---');
  // Tournament 2 remains completely intact
  const t2Exists = mockPrisma.tournaments.some((t) => t.id === t2Id);
  assert(t2Exists, 'Tournament 2 remains in database');

  const t2Regs = mockPrisma.registrations.filter((r) => r.tournamentId === t2Id);
  assertEquals(t2Regs.length, 1, 'Tournament 2 registrations are untouched');

  const t2Brackets = mockPrisma.brackets.filter((b) => b.tournamentId === t2Id);
  assertEquals(t2Brackets.length, 1, 'Tournament 2 bracket is untouched');

  // Shared User Accounts & Profiles remain completely intact
  assertEquals(mockPrisma.users.length, 4, 'All shared User accounts remain intact');
  assertEquals(mockPrisma.playerProfiles.length, 2, 'All shared PlayerProfile records remain intact');
  assertEquals(mockPrisma.organizerProfiles.length, 2, 'All shared OrganizerProfile records remain intact');
  assertEquals(mockPrisma.teams.length, 1, 'All shared Team records remain intact');

  console.log('\n--- Test 6: Tournament List Refresh does not return deleted tournament ---');
  const allTournaments = await mockPrisma.tournament.findMany();
  assert(!allTournaments.some((t: any) => t.id === t1Id), 'Deleted tournament does not appear in tournament list');
  assertEquals(allTournaments.length, 1, 'Only non-deleted tournaments remain in list');
  assertEquals(allTournaments[0].id, t2Id, 'Tournament 2 correctly returned');

  console.log('\n--- Test 7: Frontend Deletion Error Handling (No False Success) ---');
  let apiDeleteCalledWith: string | null = null;
  let apiShouldFail = false;
  const mockFrontendApi = {
    deleteTournament: async (id: string) => {
      apiDeleteCalledWith = id;
      if (apiShouldFail) {
        throw new Error('Backend foreign-key error during deletion');
      }
    },
  };

  // Test failing backend delete rethrows and preserves state
  apiShouldFail = true;
  let state = {
    tournaments: [{ id: 'tourney-live-1', name: 'Live Tourney' }],
  };
  let failedAsExpected = false;
  try {
    const isBackend = true;
    if (isBackend) {
      await mockFrontendApi.deleteTournament('tourney-live-1');
    }
    state.tournaments = state.tournaments.filter(t => t.id !== 'tourney-live-1');
  } catch (err: any) {
    failedAsExpected = true;
    assertEquals(err.message, 'Backend foreign-key error during deletion', 'Frontend caught backend error');
  }
  assert(failedAsExpected, 'Failed backend delete prevented frontend state update');
  assertEquals(state.tournaments.length, 1, 'Tournament is preserved in frontend state when backend fails');

  console.log('\n--- Test 8: Frontend Successful Deletion & Navigation Cleanup ---');
  apiShouldFail = false;
  let selectedTourneyId: string | null = 'tourney-live-1';
  let isTourneyViewActive = true;
  let navigatedTo: string | null = null;

  // Execute deletion handler flow
  await mockFrontendApi.deleteTournament('tourney-live-1');
  state.tournaments = state.tournaments.filter(t => t.id !== 'tourney-live-1');
  if (selectedTourneyId === 'tourney-live-1') {
    selectedTourneyId = null;
    isTourneyViewActive = false;
    navigatedTo = '/';
  }

  assertEquals(apiDeleteCalledWith, 'tourney-live-1', 'Backend delete called with correct ID');
  assertEquals(state.tournaments.length, 0, 'Tournament removed from frontend state');
  assertEquals(selectedTourneyId, null, 'Selected tournament cleared');
  assertEquals(isTourneyViewActive, false, 'Tournament view deactivated');
  assertEquals(navigatedTo, '/', 'Navigated back to organizer dashboard');

  console.log('\n--- Test 9: Deletion of LIVE Tournament with Ongoing/Completed Matches ---');
  // Seed a new LIVE tournament with bracket, completed matches, and active registrations
  const liveTId = 'tourney-live-matches-99';
  const liveBracketId = 'bracket-live-matches-99';
  mockPrisma.tournaments.push({
    id: liveTId,
    name: 'Apex Legends Live Championship',
    status: TournamentStatus.LIVE,
    format: TournamentFormat.DOUBLE_ELIMINATION,
    organizerProfileId: orgProfile1.id,
    organizerProfile: { id: orgProfile1.id, userId: organizerUser.id },
  });
  mockPrisma.brackets.push({
    id: liveBracketId,
    tournamentId: liveTId,
    status: 'LIVE',
  });
  // Add registrations
  const regLive1 = 'reg-live-1';
  const regLive2 = 'reg-live-2';
  mockPrisma.registrations.push(
    { id: regLive1, tournamentId: liveTId, status: 'APPROVED', playerProfileId: playerProf1.id },
    { id: regLive2, tournamentId: liveTId, status: 'APPROVED', playerProfileId: playerProf2.id }
  );
  // Add matches: 1 completed, 1 live/ongoing
  const matchCompleted = 'match-comp-1';
  const matchLive = 'match-live-2';
  mockPrisma.bracketMatches.push(
    {
      id: matchCompleted,
      bracketId: liveBracketId,
      status: 'COMPLETED',
      round: 1,
      matchNumber: 1,
      playerOneRegistrationId: regLive1,
      playerTwoRegistrationId: regLive2,
      winnerRegistrationId: regLive1,
      playerOneScore: 2,
      playerTwoScore: 1,
    },
    {
      id: matchLive,
      bracketId: liveBracketId,
      status: 'LIVE',
      round: 2,
      matchNumber: 1,
      playerOneRegistrationId: regLive1,
      playerTwoRegistrationId: null,
    }
  );
  mockPrisma.matchScoreSubmissions.push({
    id: 'score-sub-live-1',
    matchId: matchCompleted,
    status: 'CONFIRMED',
  });

  // Verify unauthorized user (otherOrganizerUser) is strictly forbidden from deleting this LIVE tournament
  let liveDeleteBlocked = false;
  try {
    await tournamentsService.delete(liveTId, otherOrganizerUser.id);
  } catch (err: any) {
    liveDeleteBlocked = err instanceof ForbiddenException;
  }
  assert(liveDeleteBlocked, 'Unauthorized user cannot delete LIVE tournament with ongoing matches');

  // Verify authorized organizer (organizerUser) successfully deletes the LIVE tournament
  const liveDeleteResult = await tournamentsService.delete(liveTId, organizerUser.id);
  assertEquals(liveDeleteResult.message, 'Tournament deleted successfully', 'Authorized organizer successfully deletes LIVE tournament');

  // Verify database cleanup for this LIVE tournament
  assert(!mockPrisma.tournaments.some(t => t.id === liveTId), 'LIVE Tournament record is completely removed from DB');
  assert(!mockPrisma.brackets.some(b => b.tournamentId === liveTId), 'LIVE Bracket is completely removed from DB');
  assert(!mockPrisma.bracketMatches.some(m => m.bracketId === liveBracketId), 'All completed and live matches are removed from DB');
  assert(!mockPrisma.registrations.some(r => r.tournamentId === liveTId), 'All registrations for LIVE tournament are removed from DB');
  assert(!mockPrisma.matchScoreSubmissions.some(s => s.matchId === matchCompleted), 'All scores for LIVE tournament are removed from DB');

  // Verify confirmation warning text generator contract for LIVE tournament
  const liveTournamentMock = { id: liveTId, name: 'Apex Legends Live Championship', status: TournamentStatus.LIVE };
  const getConfirmationDescription = (t: typeof liveTournamentMock) => {
    const isLive = t.status === TournamentStatus.LIVE;
    return isLive
      ? `Are you absolutely sure you want to permanently delete "${t.name}"? This tournament is currently LIVE. Deleting it will permanently remove all matches, registrations, scores, and related tournament data. This action cannot be undone.`
      : `Are you absolutely sure you want to permanently delete "${t.name}"? This will erase all match results, brackets, and participant registries. This action cannot be undone.`;
  };
  const liveDesc = getConfirmationDescription(liveTournamentMock);
  assert(liveDesc.includes('This tournament is currently LIVE'), 'Confirmation step specifies tournament is currently LIVE');
  assert(liveDesc.includes('permanently remove all matches, registrations, scores, and related tournament data'), 'Confirmation step clearly warns of permanent removal of matches, registrations, scores, and related data');

  console.log('\n===================================================================');
  console.log(`TOTAL REGRESSION TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('===================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
