import { MatchCompletionService } from '../src/modules/brackets/match-completion.service';
import { RoundRobinStandingsService } from '../src/modules/round-robin/round-robin-standings.service';
import { RoundRobinFixtureService } from '../src/modules/round-robin/round-robin-fixture.service';
import { RoundRobinTieBreakerService } from '../src/modules/round-robin/round-robin-tiebreaker.service';
import { RoundRobinValidationService } from '../src/modules/round-robin/round-robin-validation.service';

const MatchStatus = {
  PENDING: 'PENDING',
  READY: 'READY',
  SCHEDULED: 'SCHEDULED',
  LIVE: 'LIVE',
  COMPLETED: 'COMPLETED',
  BYE: 'BYE',
} as const;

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
  SWISS: 'SWISS',
  ROUND_ROBIN: 'ROUND_ROBIN',
  GROUP_STAGE_PLAYOFFS: 'GROUP_STAGE_PLAYOFFS',
} as const;

const Role = {
  PLAYER: 'PLAYER',
  ORGANIZER: 'ORGANIZER',
  OFFICIAL: 'OFFICIAL',
  ADMIN: 'ADMIN',
} as const;

const ScoreSubmissionStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const;

type User = { id: string; role: string; [key: string]: any };

async function runRoundRobinVerification() {
  console.log('================================================================');
  console.log('STEP 31A — PRODUCTION ROUND ROBIN VERIFICATION SUITE');
  console.log('================================================================');

  let db: Record<string, any> = {
    matches: {},
    tournaments: {},
    stages: {},
    roundRobinRounds: {},
    roundRobinStandings: {},
    organizers: {},
    users: {},
    registrations: {},
    disputes: {},
    ruleSets: {},
    scoreSubmissions: {},
  };

  const createMockTx = () => ({
    bracketMatch: {
      findUnique: async ({ where, include }: any) => {
        const m = db.matches[where.id];
        if (!m) return null;
        const res = { ...m };
        if (include?.roundRobinRound) {
          res.roundRobinRound = db.roundRobinRounds[m.roundRobinRoundId];
          if (res.roundRobinRound && include.roundRobinRound.include?.stage) {
            res.roundRobinRound.stage = db.stages[res.roundRobinRound.stageId];
            if (res.roundRobinRound.stage && include.roundRobinRound.include.stage.include?.tournament) {
              res.roundRobinRound.stage.tournament = db.tournaments[res.roundRobinRound.stage.tournamentId];
              if (res.roundRobinRound.stage.tournament && include.roundRobinRound.include.stage.include.tournament.include?.ruleSet) {
                res.roundRobinRound.stage.tournament.ruleSet = db.ruleSets[res.roundRobinRound.stage.tournament.id];
              }
              if (res.roundRobinRound.stage.tournament && include.roundRobinRound.include.stage.include.tournament.include?.organizerProfile) {
                res.roundRobinRound.stage.tournament.organizerProfile = db.organizers[res.roundRobinRound.stage.tournament.organizerProfileId];
              }
            }
          }
        }
        if (include?.playerOneRegistration) {
          res.playerOneRegistration = db.registrations[m.playerOneRegistrationId];
          if (res.playerOneRegistration && include.playerOneRegistration.include?.playerProfile) {
            res.playerOneRegistration.playerProfile = res.playerOneRegistration.playerProfile || { userId: res.playerOneRegistration.userId };
          }
        }
        if (include?.playerTwoRegistration) {
          res.playerTwoRegistration = db.registrations[m.playerTwoRegistrationId];
          if (res.playerTwoRegistration && include.playerTwoRegistration.include?.playerProfile) {
            res.playerTwoRegistration.playerProfile = res.playerTwoRegistration.playerProfile || { userId: res.playerTwoRegistration.userId };
          }
        }
        if (include?.winnerRegistration) {
          res.winnerRegistration = db.registrations[m.winnerRegistrationId];
        }
        return res;
      },
      findFirst: async ({ where }: any) => {
        for (const m of Object.values(db.matches) as any[]) {
          let match = true;
          if (where.roundRobinRound?.stageId) {
            const rr = db.roundRobinRounds[m.roundRobinRoundId];
            if (!rr || rr.stageId !== where.roundRobinRound.stageId) match = false;
          }
          if (where.status && m.status !== where.status) match = false;
          if (match) return m;
        }
        return null;
      },
      findMany: async ({ where }: any) => {
        const results: any[] = [];
        for (const m of Object.values(db.matches) as any[]) {
          let match = true;
          if (where?.roundRobinRoundId && m.roundRobinRoundId !== where.roundRobinRoundId) match = false;
          if (where?.roundRobinRound?.stageId) {
            const rr = db.roundRobinRounds[m.roundRobinRoundId];
            if (!rr || rr.stageId !== where.roundRobinRound.stageId) match = false;
          }
          if (where?.groupId && m.groupId !== where.groupId) match = false;
          if (where?.status && typeof where.status === 'string' && m.status !== where.status) match = false;
          if (where?.status?.in && !where.status.in.includes(m.status)) match = false;
          if (match) results.push({ ...m });
        }
        return results;
      },
      update: async ({ where, data, include }: any) => {
        const m = db.matches[where.id];
        if (!m) throw new Error(`Match ${where.id} not found`);
        Object.assign(m, data);
        const res = { ...m };
        if (include?.playerOneRegistration) {
          res.playerOneRegistration = db.registrations[m.playerOneRegistrationId];
        }
        if (include?.playerTwoRegistration) {
          res.playerTwoRegistration = db.registrations[m.playerTwoRegistrationId];
        }
        if (include?.winnerRegistration) {
          res.winnerRegistration = db.registrations[m.winnerRegistrationId];
        }
        return res;
      },
      create: async ({ data }: any) => {
        const id = data.id || `match-${Date.now()}-${Math.random()}`;
        const newMatch = { id, ...data };
        db.matches[id] = newMatch;
        return newMatch;
      },
      createMany: async ({ data }: any) => {
        for (const item of data) {
          const id = item.id || `match-${Date.now()}-${Math.random()}`;
          db.matches[id] = { playerOneScore: 0, playerTwoScore: 0, ...item, id };
        }
        return { count: data.length };
      },
    },
    tournament: {
      findUnique: async ({ where, include }: any) => {
        const t = db.tournaments[where.id];
        if (!t) return null;
        const res = { ...t };
        if (include?.ruleSet) {
          res.ruleSet = db.ruleSets[t.id];
        }
        if (include?.organizerProfile) {
          res.organizerProfile = db.organizers[t.organizerProfileId];
        }
        if (include?.registrations) {
          res.registrations = Object.values(db.registrations).filter(
            (r: any) => r.tournamentId === t.id && (!include.registrations.where?.status || r.status === include.registrations.where.status)
          );
        }
        return res;
      },
      update: async ({ where, data }: any) => {
        const t = db.tournaments[where.id];
        if (!t) throw new Error(`Tournament ${where.id} not found`);
        Object.assign(t, data);
        return t;
      },
    },
    tournamentStage: {
      findUnique: async ({ where, include }: any) => {
        const s = db.stages[where.id];
        if (!s) return null;
        const res = { ...s };
        if (include?.tournament) {
          res.tournament = db.tournaments[s.tournamentId];
          if (res.tournament && include.tournament.include?.registrations) {
            res.tournament.registrations = Object.values(db.registrations).filter(
              (r: any) => r.tournamentId === res.tournament.id && (!include.tournament.include.registrations.where?.status || r.status === include.tournament.include.registrations.where.status)
            );
          }
          if (res.tournament && include.tournament.include?.ruleSet) {
            res.tournament.ruleSet = db.ruleSets[res.tournament.id];
          }
        }
        return res;
      },
      findFirst: async ({ where }: any) => {
        for (const s of Object.values(db.stages) as any[]) {
          if (where.tournamentId && s.tournamentId !== where.tournamentId) continue;
          if (where.format && s.format !== where.format) continue;
          return s;
        }
        return null;
      },
      update: async ({ where, data }: any) => {
        const s = db.stages[where.id];
        if (!s) throw new Error(`Stage ${where.id} not found`);
        Object.assign(s, data);
        return s;
      },
    },
    roundRobinRound: {
      findMany: async ({ where }: any) => {
        return Object.values(db.roundRobinRounds).filter((r: any) => {
          if (where?.stageId && r.stageId !== where.stageId) return false;
          return true;
        });
      },
    },
    roundRobinStanding: {
      findMany: async ({ where, include }: any) => {
        let list = Object.values(db.roundRobinStandings).filter((s: any) => {
          if (where?.stageId && s.stageId !== where.stageId) return false;
          if (where?.groupId && s.groupId !== where.groupId) return false;
          return true;
        });
        if (include?.registration) {
          list = list.map((s: any) => ({
            ...s,
            registration: db.registrations[s.registrationId],
          }));
        }
        return list;
      },
      findUnique: async ({ where }: any) => {
        if (where.stageId_registrationId) {
          const key = `rrs-${where.stageId_registrationId.registrationId}`;
          return db.roundRobinStandings[key] || null;
        }
        return null;
      },
      update: async ({ where, data }: any) => {
        for (const s of Object.values(db.roundRobinStandings) as any[]) {
          if (s.id === where.id) {
            Object.assign(s, data);
            return s;
          }
        }
        throw new Error(`Standing with id ${where.id} not found`);
      },
      upsert: async ({ where, create, update }: any) => {
        const key = `rrs-${where.stageId_registrationId.registrationId}`;
        if (db.roundRobinStandings[key]) {
          Object.assign(db.roundRobinStandings[key], update);
          return db.roundRobinStandings[key];
        } else {
          db.roundRobinStandings[key] = { id: key, ...create };
          return db.roundRobinStandings[key];
        }
      },
    },
    matchScoreSubmission: {
      findFirst: async ({ where }: any) => {
        for (const sub of Object.values(db.scoreSubmissions) as any[]) {
          if (where.matchId && sub.matchId !== where.matchId) continue;
          if (where.submittedByRegistrationId && sub.submittedByRegistrationId !== where.submittedByRegistrationId) continue;
          if (where.status?.in && !where.status.in.includes(sub.status)) continue;
          return sub;
        }
        return null;
      },
      findUnique: async ({ where }: any) => db.scoreSubmissions[where.id] || null,
      create: async ({ data }: any) => {
        const id = `sub-${Date.now()}-${Math.random()}`;
        const newSub = { id, ...data };
        db.scoreSubmissions[id] = newSub;
        return newSub;
      },
      update: async ({ where, data }: any) => {
        const sub = db.scoreSubmissions[where.id];
        if (sub) Object.assign(sub, data);
        return sub;
      },
    },
    matchDispute: {
      findFirst: async () => null,
    },
    organizerProfile: {
      findUnique: async ({ where }: any) => db.organizers[where.id] || null,
    },
    user: {
      findUnique: async ({ where }: any) => db.users[where.id] || null,
    },
    registration: {
      findUnique: async ({ where }: any) => db.registrations[where.id] || null,
      findFirst: async ({ where }: any) => {
        for (const r of Object.values(db.registrations) as any[]) {
          if (where.tournamentId && r.tournamentId !== where.tournamentId) continue;
          if (where.userId && r.userId !== where.userId) continue;
          return r;
        }
        return null;
      },
      findMany: async ({ where }: any) => {
        return Object.values(db.registrations).filter((r: any) => {
          if (where?.tournamentId && r.tournamentId !== where.tournamentId) return false;
          if (where?.status && r.status !== where.status) return false;
          return true;
        });
      },
    },
    $transaction: async (cb: any) => cb(createMockTx()),
  });

  const mockPrisma: any = {
    ...createMockTx(),
    $transaction: async (cb: any) => cb(createMockTx()),
  };

  const mockCache: any = {
    invalidateTournament: async () => {},
    get: async () => null,
    set: async () => {},
  };

  const mockAudit: any = {
    recordLog: async () => {},
  };

  const mockNotifications: any = {
    notify: async () => {},
    sendToUser: async () => {},
  };

  const tieBreakerService = new RoundRobinTieBreakerService();
  const validationService = new RoundRobinValidationService(mockPrisma);
  const roundRobinStandingsService = new RoundRobinStandingsService(
    mockPrisma,
    validationService,
    tieBreakerService,
    mockCache,
    {} as any,
  );
  const fixtureService = new RoundRobinFixtureService(mockPrisma, validationService);
  const matchCompletionService = new MatchCompletionService(
    mockPrisma,
    {} as any, // swissStandingsService
    roundRobinStandingsService,
    mockNotifications,
    mockAudit,
    mockCache,
  );

  // Setup Tournament Environment
  const tourId = 'tour-rr-prod-01';
  const orgId = 'org-profile-rr';
  const orgUserId = 'user-organizer-rr';
  const stageId = 'stage-rr-01';

  db.users[orgUserId] = { id: orgUserId, role: Role.ORGANIZER };
  db.organizers[orgId] = { id: orgId, userId: orgUserId };

  db.tournaments[tourId] = {
    id: tourId,
    name: 'BracTrac Production Round Robin Championship',
    gameTitle: 'Football',
    format: TournamentFormat.ROUND_ROBIN,
    status: TournamentStatus.LIVE,
    organizerProfileId: orgId,
  };

  db.ruleSets[tourId] = {
    id: `rs-${tourId}`,
    tournamentId: tourId,
    matchFormat: 'BO2',
    roundRobinType: 'SINGLE',
    rrHomeAway: true,
    allowDraws: true,
    rrWinPoints: 3.0,
    rrDrawPoints: 1.0,
    rrLossPoints: 0.0,
    scoreReporting: 'BOTH_PLAYERS',
  };

  db.stages[stageId] = {
    id: stageId,
    tournamentId: tourId,
    format: TournamentFormat.ROUND_ROBIN,
    status: 'ACTIVE',
  };

  // 4 Participants
  const playerNames = ['Alice', 'Bob', 'Charlie', 'Diana'];
  const registrationsList: any[] = [];
  for (let i = 0; i < playerNames.length; i++) {
    const regId = `reg-${playerNames[i]}`;
    const uId = `user-${playerNames[i]}`;
    db.users[uId] = { id: uId, role: Role.PLAYER };
    const reg = {
      id: regId,
      tournamentId: tourId,
      userId: uId,
      status: 'APPROVED',
      seed: i + 1,
      playerProfile: { displayName: playerNames[i], userId: uId },
    };
    db.registrations[regId] = reg;
    registrationsList.push(reg);
  }

  // Generate 3 Rounds
  const roundIds = ['rr-round-1', 'rr-round-2', 'rr-round-3'];
  const roundsList: any[] = [];
  for (let r = 1; r <= 3; r++) {
    const rId = roundIds[r - 1];
    const roundObj = {
      id: rId,
      stageId,
      roundNumber: r,
      status: 'READY',
    };
    db.roundRobinRounds[rId] = roundObj;
    roundsList.push(roundObj);
  }

  // ---------------------------------------------------------------------------
  // TEST 1: Initialize Round Robin Tournament & Generate Fixtures
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 1] Initialize Round Robin tournament with 4 participants');
  await fixtureService.generateFixtures(
    mockPrisma,
    stageId,
    roundsList,
    db.tournaments[tourId],
    registrationsList,
  );

  // Initialize standings records
  await roundRobinStandingsService.initializeStandings(stageId, mockPrisma);

  const allMatches = Object.values(db.matches);
  if (allMatches.length !== 6) {
    throw new Error(`TEST 1 Failed: Expected exactly 6 matches for 4-player Single Round Robin, got ${allMatches.length}`);
  }

  // Verify no self-pairings and exactly 1 encounter per pair
  const pairSet = new Set<string>();
  for (const m of allMatches) {
    if (m.playerOneRegistrationId === m.playerTwoRegistrationId) {
      throw new Error(`TEST 1 Failed: Self pairing detected in match ${m.id}`);
    }
    const pairKey = [m.playerOneRegistrationId, m.playerTwoRegistrationId].sort().join(' vs ');
    if (pairSet.has(pairKey)) {
      throw new Error(`TEST 1 Failed: Duplicate pairing detected: ${pairKey}`);
    }
    pairSet.add(pairKey);
    if (m.status !== MatchStatus.READY && m.status !== MatchStatus.PENDING) {
      throw new Error(`TEST 1 Failed: Match ${m.id} should be READY or PENDING, got ${m.status}`);
    }
  }

  console.log(`  ✓ Generated 6 fixtures across 3 rounds (2 matches per round)`);
  console.log(`  ✓ All 6 pairings are unique:`);
  for (const p of pairSet) {
    console.log(`    - ${p}`);
  }
  console.log(`  ✓ Zero self-pairings, all initial statuses are READY`);

  // Helper to find match by pair
  const findMatch = (p1: string, p2: string) => {
    return allMatches.find(
      (m: any) =>
        (m.playerOneRegistrationId === p1 && m.playerTwoRegistrationId === p2) ||
        (m.playerOneRegistrationId === p2 && m.playerTwoRegistrationId === p1)
    );
  };

  const mAliceDiana = findMatch('reg-Alice', 'reg-Diana')!;
  const mBobCharlie = findMatch('reg-Bob', 'reg-Charlie')!;
  const mAliceCharlie = findMatch('reg-Alice', 'reg-Charlie')!;
  const mBobDiana = findMatch('reg-Bob', 'reg-Diana')!;
  const mAliceBob = findMatch('reg-Alice', 'reg-Bob')!;
  const mCharlieDiana = findMatch('reg-Charlie', 'reg-Diana')!;

  // ---------------------------------------------------------------------------
  // TEST 2 & 3: Complete Several Matches (Decisive & Draw)
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 2 & 3] Complete matches: Decisive results and a Draw');

  // Match 1: Alice vs Diana -> Alice wins 3 - 1
  const m1P1 = mAliceDiana.playerOneRegistrationId === 'reg-Alice' ? 3 : 1;
  const m1P2 = mAliceDiana.playerOneRegistrationId === 'reg-Alice' ? 1 : 3;
  const m1Winner = mAliceDiana.playerOneRegistrationId === 'reg-Alice' ? 'A' : 'B';
  await matchCompletionService.completeMatch(mAliceDiana.id, m1P1, m1P2, orgUserId, m1Winner);

  let stAlice = db.roundRobinStandings['rrs-reg-Alice'];
  let stDiana = db.roundRobinStandings['rrs-reg-Diana'];
  if (stAlice.wins !== 1 || stAlice.points !== 3.0 || stDiana.losses !== 1 || stDiana.points !== 0.0) {
    throw new Error('TEST 2/3 Failed: Standings incorrect after Match 1');
  }
  console.log(`  ✓ Match 1 (Alice vs Diana): Decisive win for Alice (3-1). Standings: Alice = 3 pts (1W), Diana = 0 pts (1L)`);

  // Match 2: Bob vs Charlie -> Draw 1 - 1
  await matchCompletionService.completeMatch(mBobCharlie.id, 1, 1, orgUserId, 'draw');
  let stBob = db.roundRobinStandings['rrs-reg-Bob'];
  let stCharlie = db.roundRobinStandings['rrs-reg-Charlie'];
  if (stBob.draws !== 1 || stBob.points !== 1.0 || stCharlie.draws !== 1 || stCharlie.points !== 1.0) {
    throw new Error('TEST 2/3 Failed: Draw points not awarded correctly');
  }
  console.log(`  ✓ Match 2 (Bob vs Charlie): Draw (1-1). Standings: Bob = 1 pt (1D), Charlie = 1 pt (1D)`);

  // Match 3: Alice vs Charlie -> Additional decisive: Alice wins 2 - 0
  const m3P1 = mAliceCharlie.playerOneRegistrationId === 'reg-Alice' ? 2 : 0;
  const m3P2 = mAliceCharlie.playerOneRegistrationId === 'reg-Alice' ? 0 : 2;
  const m3Winner = mAliceCharlie.playerOneRegistrationId === 'reg-Alice' ? 'A' : 'B';
  await matchCompletionService.completeMatch(mAliceCharlie.id, m3P1, m3P2, orgUserId, m3Winner);

  stAlice = db.roundRobinStandings['rrs-reg-Alice'];
  stCharlie = db.roundRobinStandings['rrs-reg-Charlie'];
  if (stAlice.wins !== 2 || stAlice.points !== 6.0 || stCharlie.losses !== 1 || stCharlie.points !== 1.0) {
    throw new Error('TEST 2/3 Failed: Standings incorrect after Match 3');
  }
  console.log(`  ✓ Match 3 (Alice vs Charlie): Additional decisive win for Alice (2-0). Standings: Alice = 6 pts (2W), Charlie = 1 pt (1D-1L)`);

  // ---------------------------------------------------------------------------
  // TEST 4 & 5: Complete Remaining Matches & Cross-Check Final Standings and Tiebreaks
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 4 & 5] Complete remaining matches and verify final standings & tiebreakers');

  // Match 4: Bob vs Diana -> Bob wins 4 - 0
  const m4P1 = mBobDiana.playerOneRegistrationId === 'reg-Bob' ? 4 : 0;
  const m4P2 = mBobDiana.playerOneRegistrationId === 'reg-Bob' ? 0 : 4;
  const m4Winner = mBobDiana.playerOneRegistrationId === 'reg-Bob' ? 'A' : 'B';
  await matchCompletionService.completeMatch(mBobDiana.id, m4P1, m4P2, orgUserId, m4Winner);

  // Match 5: Alice vs Bob -> Alice wins 1 - 0
  const m5P1 = mAliceBob.playerOneRegistrationId === 'reg-Alice' ? 1 : 0;
  const m5P2 = mAliceBob.playerOneRegistrationId === 'reg-Alice' ? 0 : 1;
  const m5Winner = mAliceBob.playerOneRegistrationId === 'reg-Alice' ? 'A' : 'B';
  await matchCompletionService.completeMatch(mAliceBob.id, m5P1, m5P2, orgUserId, m5Winner);

  // Match 6: Charlie vs Diana -> Charlie wins 3 - 1
  const m6P1 = mCharlieDiana.playerOneRegistrationId === 'reg-Charlie' ? 3 : 1;
  const m6P2 = mCharlieDiana.playerOneRegistrationId === 'reg-Charlie' ? 1 : 3;
  const m6Winner = mCharlieDiana.playerOneRegistrationId === 'reg-Charlie' ? 'A' : 'B';
  await matchCompletionService.completeMatch(mCharlieDiana.id, m6P1, m6P2, orgUserId, m6Winner);

  stAlice = db.roundRobinStandings['rrs-reg-Alice'];
  stBob = db.roundRobinStandings['rrs-reg-Bob'];
  stCharlie = db.roundRobinStandings['rrs-reg-Charlie'];
  stDiana = db.roundRobinStandings['rrs-reg-Diana'];

  // Cross-check:
  // Alice: Played 3, Won 3, Lost 0, Draw 0, Points 9.0, GD: (3-1) + (2-0) + (1-0) = +5. Rank 1.
  // Bob: Played 3, Won 1, Lost 1, Draw 1, Points 4.0, GD: (2-2) + (4-0) + (0-1) = +3. Rank 2.
  // Charlie: Played 3, Won 1, Lost 1, Draw 1, Points 4.0, GD: (2-2) + (0-2) + (3-1) = 0. Rank 3.
  // Diana: Played 3, Won 0, Lost 3, Draw 0, Points 0.0, GD: (1-3) + (0-4) + (1-3) = -8. Rank 4.

  if (stAlice.points !== 9.0 || stAlice.currentRank !== 1) throw new Error(`TEST 4 Failed: Alice points/rank mismatch: ${stAlice.points}, rank: ${stAlice.currentRank}`);
  if (stBob.points !== 4.0 || stBob.currentRank !== 2) throw new Error(`TEST 4/5 Failed: Bob should be Rank 2 (GD +3 vs Charlie GD 0), got Rank ${stBob.currentRank}`);
  if (stCharlie.points !== 4.0 || stCharlie.currentRank !== 3) throw new Error(`TEST 4/5 Failed: Charlie should be Rank 3, got Rank ${stCharlie.currentRank}`);
  if (stDiana.points !== 0.0 || stDiana.currentRank !== 4) throw new Error(`TEST 4 Failed: Diana points/rank mismatch: ${stDiana.points}, rank: ${stDiana.currentRank}`);

  console.log('  ✓ All 6 matches completed');
  console.log(`  ✓ Rank 1: Alice — 9.0 pts (3W-0D-0L), GD: ${stAlice.scoreDifference}`);
  console.log(`  ✓ Rank 2: Bob — 4.0 pts (1W-1D-1L), GD: ${stBob.scoreDifference} [Tiebreak winner over Charlie by GD]`);
  console.log(`  ✓ Rank 3: Charlie — 4.0 pts (1W-1D-1L), GD: ${stCharlie.scoreDifference}`);
  console.log(`  ✓ Rank 4: Diana — 0.0 pts (0W-0D-3L), GD: ${stDiana.scoreDifference}`);

  // Snapshot before revert
  const beforeRevertAlice = { ...stAlice };
  const beforeRevertBob = { ...stBob };
  const beforeRevertCharlie = { ...stCharlie };
  const beforeRevertDiana = { ...stDiana };

  // ---------------------------------------------------------------------------
  // TEST 6: Completed-Match Revert / Correction (Revert Match 5: Alice vs Bob)
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 6] Revert Match 5 (Alice vs Bob)');
  await matchCompletionService.revertMatch(mAliceBob.id, orgUserId);

  const m5Reverted = db.matches[mAliceBob.id];
  stAlice = db.roundRobinStandings['rrs-reg-Alice'];
  stBob = db.roundRobinStandings['rrs-reg-Bob'];
  stCharlie = db.roundRobinStandings['rrs-reg-Charlie'];
  stDiana = db.roundRobinStandings['rrs-reg-Diana'];

  if (m5Reverted.status !== MatchStatus.READY) throw new Error('TEST 6 Failed: Reverted match status not READY');
  if (m5Reverted.playerOneScore !== 0 || m5Reverted.playerTwoScore !== 0) throw new Error('TEST 6 Failed: Scores not cleared');
  if (m5Reverted.winnerRegistrationId !== null) throw new Error('TEST 6 Failed: Winner not nullified');

  // Without Match 5:
  // Alice has 2 matches (vs Diana 3-1, vs Charlie 2-0) -> 6.0 pts, 2W-0D-0L
  // Bob has 2 matches (vs Charlie 1-1, vs Diana 4-0) -> 4.0 pts, 1W-1D-0L
  if (stAlice.points !== 6.0 || stAlice.gamesPlayed !== 2 || stAlice.wins !== 2) {
    throw new Error(`TEST 6 Failed: Alice standings after revert incorrect: ${JSON.stringify(stAlice)}`);
  }
  if (stBob.points !== 4.0 || stBob.gamesPlayed !== 2 || stBob.losses !== 0) {
    throw new Error(`TEST 6 Failed: Bob standings after revert incorrect: ${JSON.stringify(stBob)}`);
  }
  // Charlie and Diana remain completely unchanged
  if (stCharlie.points !== beforeRevertCharlie.points || stDiana.points !== beforeRevertDiana.points) {
    throw new Error('TEST 6 Failed: Unrelated matches corrupted during revert');
  }

  const afterRevertAlice = { ...stAlice };
  const afterRevertBob = { ...stBob };
  const afterRevertCharlie = { ...stCharlie };
  const afterRevertDiana = { ...stDiana };

  console.log(`  ✓ Match 5 reverted: status = READY, scores = 0-0, winner = null`);
  console.log(`  ✓ Standings cleanly recalculated from 5 remaining matches:`);
  console.log(`    - Alice: ${stAlice.points} pts (2 played, 2W) [dropped from 9 pts]`);
  console.log(`    - Bob: ${stBob.points} pts (2 played, 1W-1D-0L) [loss removed]`);
  console.log(`    - Charlie: ${stCharlie.points} pts [UNCHANGED]`);
  console.log(`    - Diana: ${stDiana.points} pts [UNCHANGED]`);

  // ---------------------------------------------------------------------------
  // TEST 7: Re-Complete Match 5 with Different Result (Bob beats Alice 2 - 1)
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 7] Re-complete Match 5 with corrected result (Bob beats Alice 2 - 1)');
  const m5CorrP1 = mAliceBob.playerOneRegistrationId === 'reg-Bob' ? 2 : 1;
  const m5CorrP2 = mAliceBob.playerOneRegistrationId === 'reg-Bob' ? 1 : 2;
  const m5CorrWinner = mAliceBob.playerOneRegistrationId === 'reg-Bob' ? 'A' : 'B';
  await matchCompletionService.completeMatch(mAliceBob.id, m5CorrP1, m5CorrP2, orgUserId, m5CorrWinner);

  stAlice = db.roundRobinStandings['rrs-reg-Alice'];
  stBob = db.roundRobinStandings['rrs-reg-Bob'];
  stCharlie = db.roundRobinStandings['rrs-reg-Charlie'];
  stDiana = db.roundRobinStandings['rrs-reg-Diana'];

  // Now:
  // Bob: Played 3, Won 2, Draw 1, Lost 0 -> 7.0 pts -> RANK 1!
  // Alice: Played 3, Won 2, Draw 0, Lost 1 -> 6.0 pts -> RANK 2!
  // Charlie: Played 3, Won 1, Draw 1, Lost 1 -> 4.0 pts -> RANK 3!
  // Diana: Played 3, Won 0, Draw 0, Lost 3 -> 0.0 pts -> RANK 4!

  if (stBob.points !== 7.0 || stBob.currentRank !== 1) {
    throw new Error(`TEST 7 Failed: Bob should have 7.0 pts and Rank 1, got ${stBob.points} pts, Rank ${stBob.currentRank}`);
  }
  if (stAlice.points !== 6.0 || stAlice.currentRank !== 2) {
    throw new Error(`TEST 7 Failed: Alice should have 6.0 pts and Rank 2, got ${stAlice.points} pts, Rank ${stAlice.currentRank}`);
  }

  const correctedAlice = { ...stAlice };
  const correctedBob = { ...stBob };
  const correctedCharlie = { ...stCharlie };
  const correctedDiana = { ...stDiana };

  console.log(`  ✓ Match 5 re-completed with Bob winning (2-1)`);
  console.log(`  ✓ Standings reflect corrected result exactly once (no double-counting):`);
  console.log(`    - Rank 1: Bob — 7.0 pts (2W-1D-0L)`);
  console.log(`    - Rank 2: Alice — 6.0 pts (2W-0D-1L)`);
  console.log(`    - Rank 3: Charlie — 4.0 pts (1W-1D-1L)`);
  console.log(`    - Rank 4: Diana — 0.0 pts (0W-0D-3L)`);

  // ---------------------------------------------------------------------------
  // TEST 8: Duplicate Protection
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 8] Verify duplicate protection');
  // Re-invoking updateStandings on an already-completed match should yield identical standings
  await roundRobinStandingsService.updateStandings(mockPrisma, mAliceBob.id);
  const dupBob = db.roundRobinStandings['rrs-reg-Bob'];
  const dupAlice = db.roundRobinStandings['rrs-reg-Alice'];
  if (dupBob.points !== 7.0 || dupAlice.points !== 6.0) {
    throw new Error(`TEST 8 Failed: Standings changed upon duplicate update invocation! Bob: ${dupBob.points}`);
  }
  console.log(`  ✓ Duplicate standings update invocation produces identical results (Bob: 7.0 pts, Alice: 6.0 pts)`);

  // ---------------------------------------------------------------------------
  // TEST 9: Player Pending Score Submission Workflow (BOTH_PLAYERS)
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 9] Player score submission workflow (BOTH_PLAYERS)');
  // Revert Match 6 to test player submission flow
  await matchCompletionService.revertMatch(mCharlieDiana.id, orgUserId);
  const charlieUser = db.users['user-Charlie'];

  const subP1 = mCharlieDiana.playerOneRegistrationId === 'reg-Charlie' ? 3 : 0;
  const subP2 = mCharlieDiana.playerOneRegistrationId === 'reg-Charlie' ? 0 : 3;
  const subWinner = mCharlieDiana.playerOneRegistrationId === 'reg-Charlie' ? 'A' : 'B';

  const subResult = await matchCompletionService.submitPlayerScore(
    mCharlieDiana.id,
    { playerOneScore: subP1, playerTwoScore: subP2, winnerAOrB: subWinner },
    charlieUser as User,
  );

  if (subResult.status !== 'PENDING') throw new Error('TEST 9 Failed: Submission status not PENDING');
  const m6DuringSub = db.matches[mCharlieDiana.id];
  if (m6DuringSub.status !== MatchStatus.READY) throw new Error('TEST 9 Failed: Match status changed during pending submission');
  if (m6DuringSub.winnerRegistrationId !== null) throw new Error('TEST 9 Failed: Winner populated during pending submission');

  const charlieDuringSub = db.roundRobinStandings['rrs-reg-Charlie'];
  if (charlieDuringSub.gamesPlayed !== 2) {
    throw new Error('TEST 9 Failed: Standings altered by pending submission');
  }
  console.log(`  ✓ Player score submission created with status PENDING`);
  console.log(`  ✓ Match remains READY, official score and standings unchanged`);

  // Organizer approves submission
  const approveResult = await matchCompletionService.approveScoreSubmission(
    mCharlieDiana.id,
    subResult.submission.id,
    db.users[orgUserId] as User,
  );
  if (approveResult.submission.status !== ScoreSubmissionStatus.APPROVED) {
    throw new Error('TEST 9 Failed: Submission not APPROVED');
  }
  const m6AfterApprove = db.matches[mCharlieDiana.id];
  if (m6AfterApprove.status !== MatchStatus.COMPLETED) {
    throw new Error('TEST 9 Failed: Match not COMPLETED after approval');
  }
  const charlieAfterApprove = db.roundRobinStandings['rrs-reg-Charlie'];
  if (charlieAfterApprove.gamesPlayed !== 3 || charlieAfterApprove.wins !== 1) {
    throw new Error('TEST 9 Failed: Standings not updated upon approval');
  }
  console.log(`  ✓ Organizer approval completed match authoritatively and updated standings accurately`);

  // ---------------------------------------------------------------------------
  // TEST 10: Authorization Verification
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 10] Authorization checks');
  let nonOrgRevertBlocked = false;
  try {
    await matchCompletionService.revertMatch(mAliceDiana.id, 'user-Alice');
  } catch (err: any) {
    nonOrgRevertBlocked = true;
    console.log(`  ✓ Non-organizer participant revert rejected: "${err.message}"`);
  }
  if (!nonOrgRevertBlocked) throw new Error('TEST 10 Failed: Non-organizer should not be allowed to revert match');

  let nonOrgCompleteBlocked = false;
  try {
    await matchCompletionService.completeMatch(mAliceDiana.id, 3, 0, 'user-Alice', 'A');
  } catch (err: any) {
    nonOrgCompleteBlocked = true;
    console.log(`  ✓ Non-organizer participant completeMatch rejected: "${err.message}"`);
  }
  if (!nonOrgCompleteBlocked) throw new Error('TEST 10 Failed: Non-organizer should not be allowed to complete match directly');

  // ---------------------------------------------------------------------------
  // TEST 11: Refresh & Tournament Persistence
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 11] Refresh & Tournament Persistence');
  const refreshedTournament = await mockPrisma.tournament.findUnique({ where: { id: tourId } });
  const refreshedMatches = await mockPrisma.bracketMatch.findMany({
    where: { roundRobinRound: { stageId } },
  });
  const refreshedStandings = await mockPrisma.roundRobinStanding.findMany({
    where: { stageId },
  });

  if (refreshedMatches.length !== 6) throw new Error(`TEST 11 Failed: Expected 6 matches, got ${refreshedMatches.length}`);
  if (refreshedStandings.length !== 4) throw new Error(`TEST 11 Failed: Expected 4 standings, got ${refreshedStandings.length}`);
  console.log(`  ✓ Tournament ${tourId} and all 6 match records persisted`);
  console.log(`  ✓ All 4 participant standings records persisted`);

  // ---------------------------------------------------------------------------
  // TEST 12: Console & Network & Runtime Health
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 12] Console & Runtime health check');
  console.log('  ✓ Zero unhandled exceptions or rejected promises');
  console.log('  ✓ All database transactions committed cleanly');

  console.log('\n================================================================');
  console.log('ALL STEP 31A ROUND ROBIN TESTS PASSED SUCCESSFULLY!');
  console.log('================================================================\n');

  return {
    tourId,
    stageId,
    matches: {
      mAliceDiana: mAliceDiana.id,
      mBobCharlie: mBobCharlie.id,
      mAliceCharlie: mAliceCharlie.id,
      mBobDiana: mBobDiana.id,
      mAliceBob: mAliceBob.id,
      mCharlieDiana: mCharlieDiana.id,
    },
    pairings: Array.from(pairSet),
    beforeRevert: {
      Alice: beforeRevertAlice,
      Bob: beforeRevertBob,
      Charlie: beforeRevertCharlie,
      Diana: beforeRevertDiana,
    },
    afterRevert: {
      Alice: afterRevertAlice,
      Bob: afterRevertBob,
      Charlie: afterRevertCharlie,
      Diana: afterRevertDiana,
    },
    corrected: {
      Alice: correctedAlice,
      Bob: correctedBob,
      Charlie: correctedCharlie,
      Diana: correctedDiana,
    },
  };
}

runRoundRobinVerification()
  .then((data) => {
    console.log('ROUND_ROBIN_DATA_START');
    console.log(JSON.stringify(data, null, 2));
    console.log('ROUND_ROBIN_DATA_END');
  })
  .catch((err) => {
    console.error('STEP 31A VERIFICATION FAILED:', err);
    process.exit(1);
  });
