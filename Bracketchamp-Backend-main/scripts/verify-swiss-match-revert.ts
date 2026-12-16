import { MatchCompletionService } from '../src/modules/brackets/match-completion.service';
import { SwissStandingsService } from '../src/modules/swiss/swiss-standings.service';
import { SwissTieBreakerService } from '../src/modules/swiss/swiss-tiebreaker.service';
import { SwissRoundService } from '../src/modules/swiss/swiss-round.service';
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

const SwissRoundStatus = {
  PENDING: 'PENDING',
  LIVE: 'LIVE',
  COMPLETED: 'COMPLETED',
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

async function runSwissReversionTests() {
  console.log('================================================================');
  console.log('STEP 29B — VERIFY SWISS MATCH RESET / REVERSION REGRESSION SUITE');
  console.log('================================================================');

  // Comprehensive in-memory mock database
  let db: Record<string, any> = {
    matches: {},
    tournaments: {},
    stages: {},
    swissRounds: {},
    pairingHistory: {},
    swissStandings: {},
    organizers: {},
    users: {},
    registrations: {},
    disputes: {},
    ruleSets: {},
    scoreSubmissions: {},
    logs: [],
  };

  const createMockTx = () => ({
    bracketMatch: {
      findUnique: async ({ where, include }: any) => {
        const m = db.matches[where.id];
        if (!m) return null;
        const res = { ...m };
        if (include?.swissRound) {
          res.swissRound = db.swissRounds[m.swissRoundId];
          if (res.swissRound && include.swissRound.include?.stage) {
            res.swissRound.stage = db.stages[res.swissRound.stageId];
            if (res.swissRound.stage && include.swissRound.include.stage.include?.tournament) {
              res.swissRound.stage.tournament = db.tournaments[res.swissRound.stage.tournamentId];
              if (res.swissRound.stage.tournament && include.swissRound.include.stage.include.tournament.include?.ruleSet) {
                res.swissRound.stage.tournament.ruleSet = db.ruleSets[res.swissRound.stage.tournament.id];
              }
              if (res.swissRound.stage.tournament && include.swissRound.include.stage.include.tournament.include?.organizerProfile) {
                res.swissRound.stage.tournament.organizerProfile = db.organizers[res.swissRound.stage.tournament.organizerProfileId];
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
          if (where.swissRound?.stageId) {
            const sr = db.swissRounds[m.swissRoundId];
            if (!sr || sr.stageId !== where.swissRound.stageId) match = false;
          }
          if (where.swissRound?.roundNumber?.gt !== undefined) {
            const sr = db.swissRounds[m.swissRoundId];
            if (!sr || !(sr.roundNumber > where.swissRound.roundNumber.gt)) match = false;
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
          if (where?.swissRoundId && m.swissRoundId !== where.swissRoundId) match = false;
          if (where?.swissRound?.stageId) {
            const sr = db.swissRounds[m.swissRoundId];
            if (!sr || sr.stageId !== where.swissRound.stageId) match = false;
          }
          if (where?.status && m.status !== where.status) match = false;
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
          let match = true;
          if (where.tournamentId && s.tournamentId !== where.tournamentId) match = false;
          if (where.format && s.format !== where.format) match = false;
          if (match) return s;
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
    swissRound: {
      findUnique: async ({ where }: any) => {
        if (where.stageId_roundNumber) {
          for (const r of Object.values(db.swissRounds) as any[]) {
            if (r.stageId === where.stageId_roundNumber.stageId && r.roundNumber === where.stageId_roundNumber.roundNumber) {
              return r;
            }
          }
          return null;
        }
        return db.swissRounds[where.id] || null;
      },
      findMany: async ({ where, orderBy }: any) => {
        let results = Object.values(db.swissRounds).filter((r: any) => {
          if (where?.stageId && r.stageId !== where.stageId) return false;
          return true;
        });
        if (orderBy?.roundNumber === 'desc') {
          results.sort((a: any, b: any) => b.roundNumber - a.roundNumber);
        }
        return results;
      },
      create: async ({ data }: any) => {
        const id = data.id || `sr-${Date.now()}-${Math.random()}`;
        const newSr = { id, ...data };
        db.swissRounds[id] = newSr;
        return newSr;
      },
      update: async ({ where, data }: any) => {
        const r = db.swissRounds[where.id];
        if (r) Object.assign(r, data);
        return r;
      },
    },
    pairingHistory: {
      findFirst: async ({ where }: any) => {
        for (const p of Object.values(db.pairingHistory) as any[]) {
          if (where.stageId && p.stageId !== where.stageId) continue;
          if (where.roundNumber && p.roundNumber !== where.roundNumber) continue;
          if (where.OR) {
            const matchesOr = where.OR.some(
              (cond: any) =>
                cond.playerOneId === p.playerOneId && cond.playerTwoId === p.playerTwoId
            );
            if (!matchesOr) continue;
          }
          return p;
        }
        return null;
      },
      findMany: async ({ where }: any) => {
        return Object.values(db.pairingHistory).filter((p: any) => {
          if (where?.stageId && p.stageId !== where.stageId) return false;
          if (where?.roundNumber && p.roundNumber !== where.roundNumber) return false;
          if (where?.isBye !== undefined && p.isBye !== where.isBye) return false;
          return true;
        });
      },
      update: async ({ where, data }: any) => {
        const p = db.pairingHistory[where.id];
        if (!p) throw new Error(`Pairing ${where.id} not found`);
        Object.assign(p, data);
        return p;
      },
      create: async ({ data }: any) => {
        const id = data.id || `ph-${Date.now()}-${Math.random()}`;
        const newPh = { id, ...data };
        db.pairingHistory[id] = newPh;
        return newPh;
      },
    },
    swissStanding: {
      findUnique: async ({ where }: any) => {
        if (where.stageId_registrationId) {
          for (const s of Object.values(db.swissStandings) as any[]) {
            if (s.stageId === where.stageId_registrationId.stageId && s.registrationId === where.stageId_registrationId.registrationId) {
              return s;
            }
          }
          return null;
        }
        return db.swissStandings[where.id] || null;
      },
      findMany: async ({ where, include, orderBy }: any) => {
        let results = Object.values(db.swissStandings).filter((s: any) => {
          if (where?.stageId && s.stageId !== where.stageId) return false;
          return true;
        });
        if (include?.registration) {
          results = results.map((s: any) => ({
            ...s,
            registration: db.registrations[s.registrationId],
          }));
        }
        if (orderBy?.[0]?.currentRank === 'asc') {
          results.sort((a: any, b: any) => a.currentRank - b.currentRank);
        }
        return results;
      },
      update: async ({ where, data }: any) => {
        const s = db.swissStandings[where.id];
        if (!s) throw new Error(`Standing ${where.id} not found`);
        Object.assign(s, data);
        return s;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const s of Object.values(db.swissStandings) as any[]) {
          if (where.stageId && s.stageId !== where.stageId) continue;
          if (where.registrationId && s.registrationId !== where.registrationId) continue;
          Object.assign(s, data);
          count++;
        }
        return { count };
      },
      upsert: async ({ where, create, update }: any) => {
        for (const s of Object.values(db.swissStandings) as any[]) {
          if (s.stageId === where.stageId_registrationId.stageId && s.registrationId === where.stageId_registrationId.registrationId) {
            Object.assign(s, update);
            return s;
          }
        }
        const id = `ss-${Date.now()}-${Math.random()}`;
        const newStanding = { id, ...create };
        db.swissStandings[id] = newStanding;
        return newStanding;
      },
    },
    organizerProfile: {
      findUnique: async ({ where }: any) => {
        return db.organizers[where.id] || null;
      },
    },
    user: {
      findUnique: async ({ where }: any) => {
        return db.users[where.id] || null;
      },
    },
    registration: {
      findUnique: async ({ where, include }: any) => {
        const r = db.registrations[where.id];
        if (!r) return null;
        const res = { ...r };
        if (include?.playerProfile) {
          res.playerProfile = res.playerProfile || { userId: r.userId };
        }
        return res;
      },
      findMany: async ({ where, include }: any) => {
        let results = Object.values(db.registrations).filter((r: any) => {
          if (where?.tournamentId && r.tournamentId !== where.tournamentId) return false;
          if (where?.status && r.status !== where.status) return false;
          return true;
        });
        if (include?.playerProfile) {
          results = results.map((r: any) => ({
            ...r,
            playerProfile: r.playerProfile || { userId: r.userId },
          }));
        }
        return results;
      },
      count: async () => 0,
    },
    matchDispute: {
      findFirst: async ({ where }: any) => {
        return db.disputes[where.matchId] || null;
      },
    },
    matchScoreSubmission: {
      create: async ({ data, include }: any) => {
        const id = `sub-${Date.now()}-${Math.random()}`;
        const newSub = { id, ...data };
        db.scoreSubmissions[id] = newSub;
        const res = { ...newSub };
        if (include?.submitterRegistration) {
          res.submitterRegistration = db.registrations[data.submitterRegistrationId];
          if (res.submitterRegistration && include.submitterRegistration.include?.playerProfile) {
            res.submitterRegistration.playerProfile = { userId: res.submitterRegistration.userId };
          }
        }
        return res;
      },
      findFirst: async ({ where }: any) => {
        for (const s of Object.values(db.scoreSubmissions) as any[]) {
          if (where.matchId && s.matchId !== where.matchId) continue;
          if (where.submitterRegistrationId && s.submitterRegistrationId !== where.submitterRegistrationId) continue;
          if (where.status && s.status !== where.status) continue;
          return s;
        }
        return null;
      },
      findUnique: async ({ where, include }: any) => {
        const s = db.scoreSubmissions[where.id];
        if (!s) return null;
        const res = { ...s };
        if (include?.submitterRegistration) {
          res.submitterRegistration = db.registrations[s.submitterRegistrationId];
          if (res.submitterRegistration && include.submitterRegistration.include?.playerProfile) {
            res.submitterRegistration.playerProfile = { userId: res.submitterRegistration.userId };
          }
        }
        return res;
      },
      update: async ({ where, data }: any) => {
        const s = db.scoreSubmissions[where.id];
        if (!s) throw new Error(`Submission ${where.id} not found`);
        Object.assign(s, data);
        return s;
      },
    },
  });

  const mockPrisma: any = {
    ...createMockTx(),
    $transaction: async (cb: any) => cb(createMockTx()),
  };

  const tieBreakerService = new SwissTieBreakerService(mockPrisma);
  const swissStandingsService = new SwissStandingsService(mockPrisma, tieBreakerService);
  const notificationsService: any = { notify: async () => {}, create: async () => {} };
  const auditLogsService: any = { recordLog: async () => {}, logAction: async () => {} };
  const cacheService: any = { invalidateTournament: async () => {} };
  const configService: any = { get: () => 10 };

  const matchCompletionService = new MatchCompletionService(
    mockPrisma,
    swissStandingsService,
    { updateStandings: async () => {} } as any,
    notificationsService,
    auditLogsService,
    cacheService,
  );

  const swissRoundService = new SwissRoundService(
    mockPrisma,
    swissStandingsService,
    tieBreakerService,
    cacheService,
    configService,
  );

  const setupSwissEnvironment = (allowDraws: boolean = false) => {
    db = {
      matches: {},
      tournaments: {},
      stages: {},
      swissRounds: {},
      pairingHistory: {},
      swissStandings: {},
      organizers: {},
      users: {},
      registrations: {},
      disputes: {},
      ruleSets: {},
      scoreSubmissions: {},
      logs: [],
    };

    db.users['user-org'] = { id: 'user-org', role: 'ORGANIZER' };
    db.users['user-admin'] = { id: 'user-admin', role: 'ADMIN' };
    db.users['user-p1'] = { id: 'user-p1', role: 'PLAYER' };
    db.users['user-p2'] = { id: 'user-p2', role: 'PLAYER' };
    db.users['user-p3'] = { id: 'user-p3', role: 'PLAYER' };
    db.users['user-p4'] = { id: 'user-p4', role: 'PLAYER' };

    db.organizers['org-1'] = { id: 'org-1', userId: 'user-org' };

    db.ruleSets['tour-swiss'] = {
      id: 'rs-1',
      matchFormat: allowDraws ? 'BO2' : 'BO1',
      allowDraws,
      swissRounds: 3,
      swissWinPoints: 1.0,
      swissDrawPoints: 0.5,
      swissLossPoints: 0.0,
      swissByePoints: 1.0,
      scoreReporting: 'BOTH_PLAYERS',
      requireScreenshotEvidence: false,
    };

    db.tournaments['tour-swiss'] = {
      id: 'tour-swiss',
      name: 'Swiss Masters',
      gameTitle: 'Chess',
      format: TournamentFormat.SWISS,
      status: TournamentStatus.LIVE,
      organizerProfileId: 'org-1',
    };

    db.stages['stage-swiss'] = {
      id: 'stage-swiss',
      tournamentId: 'tour-swiss',
      name: 'Swiss Stage',
      format: TournamentFormat.SWISS,
      status: TournamentStatus.LIVE,
    };

    db.swissRounds['sr-1'] = {
      id: 'sr-1',
      stageId: 'stage-swiss',
      roundNumber: 1,
      status: SwissRoundStatus.LIVE,
    };

    // 4 Players
    ['reg-p1', 'reg-p2', 'reg-p3', 'reg-p4'].forEach((id, idx) => {
      const uId = `user-p${idx + 1}`;
      db.registrations[id] = {
        id,
        tournamentId: 'tour-swiss',
        userId: uId,
        status: 'APPROVED',
        seed: idx + 1,
        playerProfile: { userId: uId, displayName: `Player ${idx + 1}` },
      };
      db.swissStandings[`ss-${id}`] = {
        id: `ss-${id}`,
        stageId: 'stage-swiss',
        registrationId: id,
        wins: 0,
        losses: 0,
        draws: 0,
        points: 0.0,
        buchholz: 0.0,
        medianBuchholz: 0.0,
        sonnebornBerger: 0.0,
        currentRank: idx + 1,
        scoreGroup: 0.0,
      };
    });

    // Match 1: P1 vs P2
    db.matches['match-1'] = {
      id: 'match-1',
      swissRoundId: 'sr-1',
      round: 1,
      matchNumber: 1,
      playerOneRegistrationId: 'reg-p1',
      playerTwoRegistrationId: 'reg-p2',
      status: MatchStatus.READY,
      playerOneScore: 0,
      playerTwoScore: 0,
      winnerRegistrationId: null,
      completedAt: null,
    };
    db.pairingHistory['pair-1'] = {
      id: 'pair-1',
      stageId: 'stage-swiss',
      roundNumber: 1,
      playerOneId: 'reg-p1',
      playerTwoId: 'reg-p2',
      winnerId: null,
      isBye: false,
      standingsProcessedAt: null,
    };

    // Match 2: P3 vs P4
    db.matches['match-2'] = {
      id: 'match-2',
      swissRoundId: 'sr-1',
      round: 1,
      matchNumber: 2,
      playerOneRegistrationId: 'reg-p3',
      playerTwoRegistrationId: 'reg-p4',
      status: MatchStatus.READY,
      playerOneScore: 0,
      playerTwoScore: 0,
      winnerRegistrationId: null,
      completedAt: null,
    };
    db.pairingHistory['pair-2'] = {
      id: 'pair-2',
      stageId: 'stage-swiss',
      roundNumber: 1,
      playerOneId: 'reg-p3',
      playerTwoId: 'reg-p4',
      winnerId: null,
      isBye: false,
      standingsProcessedAt: null,
    };
  };

  // ---------------------------------------------------------------------------
  // TEST 1: Complete Swiss match → standings correct
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 1] Complete Swiss Match 1 (reg-p1 beats reg-p2 1-0)');
  setupSwissEnvironment();
  await matchCompletionService.completeMatch('match-1', 1, 0, 'user-org', 'A');

  const m1After = db.matches['match-1'];
  if (m1After.status !== MatchStatus.COMPLETED || m1After.winnerRegistrationId !== 'reg-p1') {
    throw new Error(`TEST 1 Failed: match-1 status should be COMPLETED, winner reg-p1. Got ${m1After.status}, ${m1After.winnerRegistrationId}`);
  }
  const sP1 = db.swissStandings['ss-reg-p1'];
  const sP2 = db.swissStandings['ss-reg-p2'];
  if (sP1.wins !== 1 || sP1.points !== 1.0 || sP2.losses !== 1 || sP2.points !== 0.0) {
    throw new Error(`TEST 1 Failed: Standings incorrect. P1: ${JSON.stringify(sP1)}, P2: ${JSON.stringify(sP2)}`);
  }
  const pair1After = db.pairingHistory['pair-1'];
  if (!pair1After.standingsProcessedAt || pair1After.winnerId !== 'reg-p1') {
    throw new Error(`TEST 1 Failed: PairingHistory standingsProcessedAt or winnerId not populated`);
  }
  console.log('  ✓ Match completed, status is COMPLETED, winner is reg-p1');
  console.log(`  ✓ Standings: P1 = ${sP1.points} pts (${sP1.wins}W-${sP1.losses}L), P2 = ${sP2.points} pts (${sP2.wins}W-${sP2.losses}L)`);
  console.log('  ✓ PairingHistory standingsProcessedAt is correctly populated');

  // ---------------------------------------------------------------------------
  // TEST 2: Reset completed Swiss match → reset succeeds and its contribution disappears
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 2] Reset completed Swiss Match 1');
  await matchCompletionService.revertMatch('match-1', 'user-org');

  const m1Reset = db.matches['match-1'];
  if (m1Reset.status !== MatchStatus.READY || m1Reset.winnerRegistrationId !== null || m1Reset.playerOneScore !== 0 || m1Reset.playerTwoScore !== 0) {
    throw new Error(`TEST 2 Failed: match-1 was not reset properly. Got ${JSON.stringify(m1Reset)}`);
  }
  const sP1Reset = db.swissStandings['ss-reg-p1'];
  const sP2Reset = db.swissStandings['ss-reg-p2'];
  if (sP1Reset.wins !== 0 || sP1Reset.points !== 0.0 || sP2Reset.losses !== 0 || sP2Reset.points !== 0.0) {
    throw new Error(`TEST 2 Failed: Standings not reset to 0. P1: ${JSON.stringify(sP1Reset)}, P2: ${JSON.stringify(sP2Reset)}`);
  }
  const pair1Reset = db.pairingHistory['pair-1'];
  if (pair1Reset.standingsProcessedAt !== null || pair1Reset.winnerId !== null) {
    throw new Error(`TEST 2 Failed: PairingHistory standingsProcessedAt was not cleared to null`);
  }
  console.log('  ✓ Reset succeeded without duplicate-update exception');
  console.log('  ✓ Match status reverted to READY, scores cleared to 0-0, winner cleared');
  console.log('  ✓ Standings reverted cleanly (P1: 0 pts, P2: 0 pts)');
  console.log('  ✓ PairingHistory standingsProcessedAt and winnerId safely nullified');

  // ---------------------------------------------------------------------------
  // TEST 3: Complete another Swiss match → reset the first match → second match's standings remain intact
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 3] Complete Match 1 and Match 2, then reset Match 1');
  setupSwissEnvironment();
  await matchCompletionService.completeMatch('match-1', 1, 0, 'user-org', 'A');
  await matchCompletionService.completeMatch('match-2', 1, 0, 'user-org', 'A'); // P3 beats P4

  let sP3 = db.swissStandings['ss-reg-p3'];
  let sP4 = db.swissStandings['ss-reg-p4'];
  if (sP3.points !== 1.0 || sP4.points !== 0.0) {
    throw new Error(`TEST 3 Setup Failed: P3 should have 1 pt, P4 0 pts`);
  }

  // Now reset Match 1 only
  await matchCompletionService.revertMatch('match-1', 'user-org');

  const sP1AfterM1Reset = db.swissStandings['ss-reg-p1'];
  const sP2AfterM1Reset = db.swissStandings['ss-reg-p2'];
  sP3 = db.swissStandings['ss-reg-p3'];
  sP4 = db.swissStandings['ss-reg-p4'];

  if (sP1AfterM1Reset.points !== 0.0 || sP1AfterM1Reset.wins !== 0) {
    throw new Error(`TEST 3 Failed: P1 points should be 0 after reset`);
  }
  if (sP2AfterM1Reset.points !== 0.0 || sP2AfterM1Reset.losses !== 0) {
    throw new Error(`TEST 3 Failed: P2 losses should be 0 after reset`);
  }
  if (sP3.points !== 1.0 || sP3.wins !== 1) {
    throw new Error(`TEST 3 Failed: P3 standings were damaged by resetting Match 1! Got ${JSON.stringify(sP3)}`);
  }
  if (sP4.points !== 0.0 || sP4.losses !== 1) {
    throw new Error(`TEST 3 Failed: P4 standings were damaged by resetting Match 1! Got ${JSON.stringify(sP4)}`);
  }
  console.log('  ✓ Match 1 reset cleanly, P1 and P2 returned to 0');
  console.log('  ✓ Match 2 standings remained 100% intact (P3: 1 pt 1W, P4: 0 pt 1L)');

  // ---------------------------------------------------------------------------
  // TEST 4: Reset match → submit corrected result → standings reflect only corrected result once
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 4] Reset Match 1 and submit corrected score (P2 wins instead)');
  // P2 beats P1 0-1
  await matchCompletionService.completeMatch('match-1', 0, 1, 'user-org', 'B');

  const sP1Corrected = db.swissStandings['ss-reg-p1'];
  const sP2Corrected = db.swissStandings['ss-reg-p2'];

  if (sP2Corrected.wins !== 1 || sP2Corrected.points !== 1.0) {
    throw new Error(`TEST 4 Failed: P2 should have 1 win and 1.0 pt, got ${JSON.stringify(sP2Corrected)}`);
  }
  if (sP1Corrected.losses !== 1 || sP1Corrected.points !== 0.0) {
    throw new Error(`TEST 4 Failed: P1 should have 1 loss and 0.0 pt, got ${JSON.stringify(sP1Corrected)}`);
  }
  if (!db.pairingHistory['pair-1'].standingsProcessedAt || db.pairingHistory['pair-1'].winnerId !== 'reg-p2') {
    throw new Error('TEST 4 Failed: pairingHistory not updated with new winner');
  }
  console.log('  ✓ Resubmission of corrected result succeeded without error');
  console.log(`  ✓ Standings reflect corrected result: P2 = ${sP2Corrected.points} pts, P1 = ${sP1Corrected.points} pts`);
  console.log('  ✓ No double-counting occurred');

  // ---------------------------------------------------------------------------
  // TEST 5: Reset same match twice / retry behavior does not corrupt standings
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 5] Reset same match twice (idempotency & rejection check)');
  setupSwissEnvironment();
  await matchCompletionService.completeMatch('match-1', 1, 0, 'user-org', 'A');
  await matchCompletionService.revertMatch('match-1', 'user-org');

  let resetTwiceFailed = false;
  try {
    await matchCompletionService.revertMatch('match-1', 'user-org');
  } catch (err: any) {
    resetTwiceFailed = true;
    if (err.message.includes('not completed and cannot be reset/reverted')) {
      console.log('  ✓ Second reset correctly rejected because match is not completed');
    } else {
      throw err;
    }
  }
  if (!resetTwiceFailed) {
    throw new Error('TEST 5 Failed: Resetting an already-reset match should throw BadRequestException');
  }

  // Also test direct recalculateStageStandings idempotency
  await swissStandingsService.recalculateStageStandings('stage-swiss');
  const sP1Twice = db.swissStandings['ss-reg-p1'];
  if (sP1Twice.points !== 0.0 || sP1Twice.wins !== 0) {
    throw new Error('TEST 5 Failed: Multiple recalculations corrupted standings');
  }
  console.log('  ✓ Standings remain completely uncorrupted after duplicate reset attempts');

  // ---------------------------------------------------------------------------
  // TEST 6: Draw handling remains correct if Swiss allows draws
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 6] Draw handling with allowDraws = true');
  setupSwissEnvironment(true); // allowDraws = true
  await matchCompletionService.completeMatch('match-1', 0, 0, 'user-org', 'draw');

  let sP1Draw = db.swissStandings['ss-reg-p1'];
  let sP2Draw = db.swissStandings['ss-reg-p2'];
  if (sP1Draw.draws !== 1 || sP1Draw.points !== 0.5 || sP2Draw.draws !== 1 || sP2Draw.points !== 0.5) {
    throw new Error(`TEST 6 Failed: Draw points incorrect. P1: ${JSON.stringify(sP1Draw)}, P2: ${JSON.stringify(sP2Draw)}`);
  }
  console.log(`  ✓ Draw recorded correctly: P1 = ${sP1Draw.points} pts (1 draw), P2 = ${sP2Draw.points} pts (1 draw)`);

  // Now reset the draw match
  await matchCompletionService.revertMatch('match-1', 'user-org');
  sP1Draw = db.swissStandings['ss-reg-p1'];
  sP2Draw = db.swissStandings['ss-reg-p2'];
  if (sP1Draw.draws !== 0 || sP1Draw.points !== 0.0 || sP2Draw.draws !== 0 || sP2Draw.points !== 0.0) {
    throw new Error(`TEST 6 Failed: Draw was not cleanly reverted. P1: ${JSON.stringify(sP1Draw)}`);
  }
  console.log('  ✓ Draw was cleanly reverted, points and draws returned to 0');

  // ---------------------------------------------------------------------------
  // TEST 7: Buchholz, Median Buchholz, Sonneborn-Berger and currentRank are recalculated
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 7] Tie-breakers recalculation after reset');
  setupSwissEnvironment(false);
  // Complete both matches in round 1
  await matchCompletionService.completeMatch('match-1', 1, 0, 'user-org', 'A'); // P1 (1pt) beat P2 (0pt)
  await matchCompletionService.completeMatch('match-2', 1, 0, 'user-org', 'A'); // P3 (1pt) beat P4 (0pt)

  // In Round 1:
  // P1 played P2 (0 pts) -> Buchholz = 0, SB = 0
  // P2 played P1 (1 pt) -> Buchholz = 1, SB = 0
  let tbP2 = db.swissStandings['ss-reg-p2'];
  if (tbP2.buchholz !== 1.0) {
    throw new Error(`TEST 7 Failed: P2 Buchholz should be 1.0 (from P1's 1 point), got ${tbP2.buchholz}`);
  }
  console.log(`  ✓ Pre-reset: P2 Buchholz is ${tbP2.buchholz} (derived from P1's 1.0 point)`);

  // Reset Match 1
  await matchCompletionService.revertMatch('match-1', 'user-org');

  tbP2 = db.swissStandings['ss-reg-p2'];
  let tbP1 = db.swissStandings['ss-reg-p1'];

  // Because Match 1 is reset, P1 has 0 points and pairing is uncompleted, P2 Buchholz drops to 0!
  if (tbP2.buchholz !== 0.0 || tbP1.buchholz !== 0.0) {
    throw new Error(`TEST 7 Failed: After Match 1 reset, Buchholz should be 0.0, got P2: ${tbP2.buchholz}, P1: ${tbP1.buchholz}`);
  }
  console.log('  ✓ Post-reset: P2 and P1 Buchholz cleanly recalculated to 0.0');

  // P3 and P4 (from match 2) still have their Buchholz intact
  const tbP4 = db.swissStandings['ss-reg-p4'];
  if (tbP4.buchholz !== 1.0) {
    throw new Error(`TEST 7 Failed: P4 Buchholz should still be 1.0 from P3, got ${tbP4.buchholz}`);
  }
  console.log('  ✓ Unrelated match tie-breakers (P4 Buchholz = 1.0) remain intact');

  // ---------------------------------------------------------------------------
  // TEST 8: Next Swiss round cannot be generated while a required match is reset/incomplete
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 8] generateNextRound blocked when match is reset/incomplete');
  // Match 1 is currently reset (READY), Match 2 is COMPLETED
  let genNextRoundBlocked = false;
  try {
    await swissRoundService.generateNextRound('tour-swiss', 'user-org');
  } catch (err: any) {
    genNextRoundBlocked = true;
    if (err.message.includes('Previous round is incomplete') || err.message.includes('Standings are not current')) {
      console.log(`  ✓ generateNextRound correctly rejected with: "${err.message}"`);
    } else {
      throw err;
    }
  }
  if (!genNextRoundBlocked) {
    throw new Error('TEST 8 Failed: generateNextRound should have been blocked while Match 1 was reset');
  }

  // Now complete Match 1 again, and verify generateNextRound can proceed
  await matchCompletionService.completeMatch('match-1', 1, 0, 'user-org', 'A');
  const r2Result = await swissRoundService.generateNextRound('tour-swiss', 'user-org');
  if (!r2Result || r2Result.swissRound.roundNumber !== 2) {
    throw new Error('TEST 8 Failed: After re-completing Match 1, Round 2 generation should succeed');
  }
  console.log('  ✓ After re-completing Match 1, Round 2 generation succeeded cleanly');

  // ---------------------------------------------------------------------------
  // TEST 9: Authorization checks: non-organizer participant cannot reset match
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 9] Authorization check on match reset');
  // Attempt to reset as player user-p1
  let authBlocked = false;
  try {
    await matchCompletionService.revertMatch('match-1', 'user-p1');
  } catch (err: any) {
    authBlocked = true;
    if (err.message.includes('Only the tournament organizer')) {
      console.log(`  ✓ Non-organizer participant reset rejected with: "${err.message}"`);
    } else {
      throw err;
    }
  }
  if (!authBlocked) {
    throw new Error('TEST 9 Failed: Participant should not be allowed to reset a match');
  }

  // Attempt to reset as admin user-admin
  await matchCompletionService.revertMatch('match-1', 'user-admin');
  console.log('  ✓ Admin reset succeeded as expected');

  // ---------------------------------------------------------------------------
  // TEST 10: Player pending submission flow remains unchanged
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 10] Player pending submission flow integrity');
  setupSwissEnvironment(false);

  // Player 1 submits score 1-0
  const subResult = await matchCompletionService.submitPlayerScore(
    'match-1',
    { playerOneScore: 1, playerTwoScore: 0, winnerAOrB: 'A' },
    db.users['user-p1'] as User,
  );

  if (subResult.status !== 'PENDING') {
    throw new Error(`TEST 10 Failed: Submission status should be PENDING, got ${subResult.status}`);
  }
  // Verify match is still READY, not completed
  if (db.matches['match-1'].status !== MatchStatus.READY) {
    throw new Error('TEST 10 Failed: Match should remain READY after player submission');
  }
  // Verify standings are still 0
  if (db.swissStandings['ss-reg-p1'].points !== 0.0) {
    throw new Error('TEST 10 Failed: Standings should not update from pending submission');
  }
  console.log('  ✓ Player submission created with status PENDING');
  console.log('  ✓ Match remains READY, standings remain 0.0');

  // Organizer approves submission
  const subId = subResult.submission.id;
  const approveResult = await matchCompletionService.approveScoreSubmission('match-1', subId, db.users['user-org'] as User);
  if (approveResult.submission.status !== ScoreSubmissionStatus.APPROVED) {
    throw new Error('TEST 10 Failed: Submission status should be APPROVED');
  }
  if (db.matches['match-1'].status !== MatchStatus.COMPLETED) {
    throw new Error('TEST 10 Failed: Match should be COMPLETED after approval');
  }
  if (db.swissStandings['ss-reg-p1'].points !== 1.0) {
    throw new Error('TEST 10 Failed: Standings should reflect approved result (1.0 pt)');
  }
  console.log('  ✓ Organizer approval completed match and updated Swiss standings authoritatively');

  console.log('\n================================================================');
  console.log('ALL 10 SWISS REVERSION TESTS PASSED SUCCESSFULLY!');
  console.log('================================================================\n');
}

runSwissReversionTests().catch((err) => {
  console.error('SWISS REVERSION SUITE FAILED:', err);
  process.exit(1);
});
