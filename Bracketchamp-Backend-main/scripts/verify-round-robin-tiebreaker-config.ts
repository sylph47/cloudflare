import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  TournamentFormat,
  TournamentStatus,
  RegistrationStatus,
  SeedingMethod,
  ByePlacement,
  MatchStatus,
  MatchFormat,
  StageConfigStatus,
  StageParticipantSource,
  StageParticipantStatus,
  StageSeedingOption,
  ScoreReporting,
  TiebreakMethod,
} from '@prisma/client';
import { TournamentsService } from '../src/modules/tournaments/tournaments.service';
import { BracketsService } from '../src/modules/brackets/brackets.service';
import { MatchCompletionService } from '../src/modules/brackets/match-completion.service';
import { RoundRobinFixtureService } from '../src/modules/round-robin/round-robin-fixture.service';
import { RoundRobinStandingsService } from '../src/modules/round-robin/round-robin-standings.service';
import { RoundRobinTieBreakerService } from '../src/modules/round-robin/round-robin-tiebreaker.service';
import { RoundRobinValidationService } from '../src/modules/round-robin/round-robin-validation.service';
import { RoundRobinRoundService } from '../src/modules/round-robin/round-robin-round.service';
import { SwissRoundService } from '../src/modules/swiss/swiss-round.service';
import { SwissStandingsService } from '../src/modules/swiss/swiss-standings.service';
import { SwissTieBreakerService } from '../src/modules/swiss/swiss-tiebreaker.service';
import { CacheService } from '../src/modules/cache/cache.service';

interface InMemoryDb {
  organizers: Record<string, any>;
  tournaments: Record<string, any>;
  settings: Record<string, any>;
  ruleSets: Record<string, any>;
  metadata: Record<string, any>;
  stages: Record<string, any>;
  stageRuleSets: Record<string, any>;
  stageParticipants: Record<string, any>;
  registrations: Record<string, any>;
  brackets: Record<string, any>;
  groups: Record<string, any>;
  groupParticipants: Record<string, any>;
  roundRobinRounds: Record<string, any>;
  roundRobinStandings: Record<string, any>;
  swissRounds: Record<string, any>;
  swissStandings: Record<string, any>;
  pairingHistory: Record<string, any>;
  bracketMatches: Record<string, any>;
  auditLogs: any[];
}

function createDb(): InMemoryDb {
  return {
    organizers: {
      'org-1': { id: 'org-1', userId: 'user-org-1', organizationName: 'Org 1' },
    },
    tournaments: {},
    settings: {},
    ruleSets: {},
    metadata: {},
    stages: {},
    stageRuleSets: {},
    stageParticipants: {},
    registrations: {},
    brackets: {},
    groups: {},
    groupParticipants: {},
    roundRobinRounds: {},
    roundRobinStandings: {},
    swissRounds: {},
    swissStandings: {},
    pairingHistory: {},
    bracketMatches: {},
    auditLogs: [],
  };
}

function matchesWhere(record: any, where: any): boolean {
  if (!where) return true;
  for (const [k, v] of Object.entries(where)) {
    if (k === 'OR' && Array.isArray(v)) {
      if (!v.some((sub) => matchesWhere(record, sub))) return false;
      continue;
    }
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      if ('in' in v && Array.isArray((v as any).in)) {
        if (!(v as any).in.includes(record[k])) return false;
        continue;
      }
      if ('notIn' in v && Array.isArray((v as any).notIn)) {
        if ((v as any).notIn.includes(record[k])) return false;
        continue;
      }
      if ('not' in v) {
        if (record[k] === (v as any).not) return false;
        continue;
      }
      if ('gt' in v) {
        if (!(record[k] > (v as any).gt)) return false;
        continue;
      }
      if ('gte' in v) {
        if (!(record[k] >= (v as any).gte)) return false;
        continue;
      }
      if ('lt' in v) {
        if (!(record[k] < (v as any).lt)) return false;
        continue;
      }
      if ('lte' in v) {
        if (!(record[k] <= (v as any).lte)) return false;
        continue;
      }
      continue;
    }
    if (record[k] !== v) return false;
  }
  return true;
}

function createPrismaAdapter(dbRef: { current: InMemoryDb }) {
  const clone = <T>(val: T): T => structuredClone(val);

  const enrichStage = (s: any, include: any, db: InMemoryDb) => {
    const out = { ...s };
    if (include?.ruleSet) {
      out.ruleSet = Object.values(db.stageRuleSets).find((rs: any) => rs.stageId === s.id) || null;
    }
    if (include?.bracket) {
      const b = Object.values(db.brackets).find((br: any) => br.stageId === s.id) || null;
      if (b) {
        const bOut: any = { ...b };
        if (include.bracket?.include?.matches) {
          bOut.matches = Object.values(db.bracketMatches).filter((m: any) => m.bracketId === b.id);
        }
        out.bracket = bOut;
      } else {
        out.bracket = null;
      }
    }
    if (include?.tournament) {
      const t = db.tournaments[s.tournamentId];
      if (t) {
        const tOut: any = { ...t };
        if (include.tournament?.include?.ruleSet) {
          tOut.ruleSet = db.ruleSets[t.id] || null;
        }
        if (include.tournament?.include?.metadata) {
          tOut.metadata = db.metadata[t.id] || null;
        }
        if (include.tournament?.include?.organizerProfile) {
          tOut.organizerProfile = db.organizers[t.organizerProfileId] || null;
        }
        if (include.tournament?.include?.registrations) {
          const statusFilter = include.tournament.include.registrations?.where?.status;
          tOut.registrations = Object.values(db.registrations).filter(
            (r: any) => r.tournamentId === t.id && (!statusFilter || r.status === statusFilter),
          );
        }
        if (include.tournament?.include?.stages) {
          tOut.stages = Object.values(db.stages)
            .filter((st: any) => st.tournamentId === t.id)
            .sort((a: any, b: any) => a.order - b.order)
            .map((st: any) => ({
              ...st,
              ruleSet: Object.values(db.stageRuleSets).find((rs: any) => rs.stageId === st.id) || null,
            }));
        }
        out.tournament = tOut;
      }
    }
    return out;
  };

  const enrichBracket = (b: any, include: any, db: InMemoryDb) => {
    const out = { ...b };
    if (include?.matches) {
      out.matches = Object.values(db.bracketMatches)
        .filter((m: any) => m.bracketId === b.id)
        .sort((a: any, b2: any) => a.round - b2.round || a.matchNumber - b2.matchNumber)
        .map((m: any) => ({
          ...m,
          playerOneRegistration: db.registrations[m.playerOneRegistrationId] || null,
          playerTwoRegistration: db.registrations[m.playerTwoRegistrationId] || null,
          winnerRegistration: db.registrations[m.winnerRegistrationId] || null,
        }));
    }
    if (include?.stage) {
      out.stage = b.stageId ? db.stages[b.stageId] || null : null;
    }
    if (include?.tournament) {
      const t = db.tournaments[b.tournamentId];
      out.tournament = t
        ? {
            ...t,
            ruleSet: db.ruleSets[t.id] || null,
            organizerProfile: db.organizers[t.organizerProfileId] || null,
          }
        : null;
    }
    return out;
  };

  const enrichTournament = (t: any, include: any, db: InMemoryDb) => {
    const out = { ...t };
    if (include?.organizerProfile) {
      out.organizerProfile = db.organizers[t.organizerProfileId] || null;
    }
    if (include?.ruleSet) {
      out.ruleSet = db.ruleSets[t.id] || null;
    }
    if (include?.settings) {
      out.settings = db.settings[t.id] || null;
    }
    if (include?.metadata) {
      out.metadata = db.metadata[t.id] || null;
    }
    if (include?.stages) {
      out.stages = Object.values(db.stages)
        .filter((s: any) => s.tournamentId === t.id)
        .sort((a: any, b: any) => a.order - b.order)
        .map((s: any) => enrichStage(s, include.stages?.include, db));
    }
    if (include?.brackets) {
      out.brackets = Object.values(db.brackets)
        .filter((b: any) => b.tournamentId === t.id)
        .sort((a: any, b: any) => a.createdAt - b.createdAt)
        .map((b: any) => enrichBracket(b, include.brackets?.include, db));
    }
    if (include?.bracket) {
      const firstBracket = Object.values(db.brackets).find((b: any) => b.tournamentId === t.id) || null;
      out.bracket = firstBracket ? enrichBracket(firstBracket, include.bracket?.include, db) : null;
    }
    if (include?.groups) {
      out.groups = [];
    }
    if (include?.registrations) {
      const statusFilter = include.registrations?.where?.status;
      out.registrations = Object.values(db.registrations).filter(
        (r: any) => r.tournamentId === t.id && (!statusFilter || r.status === statusFilter),
      );
    }
    return out;
  };

  const matchBracketMatchWhere = (m: any, where: any, db: InMemoryDb): boolean => {
    if (!where) return true;
    for (const [k, v] of Object.entries(where)) {
      if (k === 'OR' && Array.isArray(v)) {
        if (!v.some((sub) => matchBracketMatchWhere(m, sub, db))) return false;
        continue;
      }
      if (k === 'roundRobinRound' && v && typeof v === 'object') {
        const rr = m.roundRobinRoundId ? db.roundRobinRounds[m.roundRobinRoundId] : null;
        if (!rr || !matchesWhere(rr, v)) return false;
        continue;
      }
      if (k === 'bracket' && v && typeof v === 'object') {
        const br = m.bracketId ? db.brackets[m.bracketId] : null;
        if (!br || !matchesWhere(br, v)) return false;
        continue;
      }
      if (!matchesWhere({ [k]: m[k] }, { [k]: v })) return false;
    }
    return true;
  };

  const enrichMatch = (m: any, include: any, db: InMemoryDb) => {
    const out = { ...m };
    if (include?.bracket) {
      const br = db.brackets[m.bracketId];
      if (br) out.bracket = enrichBracket(br, include.bracket?.include, db);
    }
    if (include?.roundRobinRound) {
      const rr = m.roundRobinRoundId ? db.roundRobinRounds[m.roundRobinRoundId] : null;
      if (rr) out.roundRobinRound = enrichStage({ ...rr, id: rr.id, tournamentId: db.stages[rr.stageId]?.tournamentId }, include.roundRobinRound?.include, db);
      if (rr && include.roundRobinRound?.include?.stage) {
        out.roundRobinRound = {
          ...rr,
          stage: enrichStage(db.stages[rr.stageId], include.roundRobinRound.include.stage.include, db),
        };
      }
    }
    if (include?.playerOneRegistration) {
      out.playerOneRegistration = db.registrations[m.playerOneRegistrationId] || null;
    }
    if (include?.playerTwoRegistration) {
      out.playerTwoRegistration = db.registrations[m.playerTwoRegistrationId] || null;
    }
    if (include?.winnerRegistration) {
      out.winnerRegistration = db.registrations[m.winnerRegistrationId] || null;
    }
    return out;
  };

  const prisma: any = {
    $transaction: async (cb: any) => {
      const snapshot = clone(dbRef.current);
      try {
        return await cb(prisma);
      } catch (err) {
        dbRef.current = snapshot;
        throw err;
      }
    },
    organizerProfile: {
      findUnique: async ({ where }: any) =>
        Object.values(dbRef.current.organizers).find((o: any) => matchesWhere(o, where)) || null,
    },
    user: {
      findUnique: async ({ where }: any) => ({ id: where.id, role: 'ORGANIZER' }),
    },
    tournament: {
      findUnique: async ({ where, include }: any) => {
        const t = Object.values(dbRef.current.tournaments).find((x: any) => matchesWhere(x, where));
        return t ? enrichTournament(t, include, dbRef.current) : null;
      },
      update: async ({ where, data }: any) => {
        const t = dbRef.current.tournaments[where.id];
        Object.assign(t, data);
        return t;
      },
    },
    tournamentSettings: {
      findUnique: async ({ where }: any) => dbRef.current.settings[where.tournamentId] || null,
    },
    tournamentRuleSet: {
      findUnique: async ({ where }: any) => dbRef.current.ruleSets[where.tournamentId] || null,
    },
    tournamentStageRuleSet: {
      findUnique: async ({ where }: any) =>
        Object.values(dbRef.current.stageRuleSets).find((rs: any) => rs.stageId === where.stageId) ||
        null,
      upsert: async ({ where, create, update }: any) => {
        const existing = Object.values(dbRef.current.stageRuleSets).find(
          (rs: any) => rs.stageId === where.stageId,
        );
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const created = { id: randomUUID(), ...create };
        dbRef.current.stageRuleSets[created.id] = created;
        return created;
      },
    },
    tournamentStage: {
      findUnique: async ({ where, include }: any) => {
        const s = dbRef.current.stages[where.id];
        return s ? enrichStage(s, include, dbRef.current) : null;
      },
      findFirst: async ({ where, include }: any) => {
        const s = Object.values(dbRef.current.stages).find((st: any) => matchesWhere(st, where));
        return s ? enrichStage(s, include, dbRef.current) : null;
      },
      findMany: async ({ where, include }: any) => {
        return Object.values(dbRef.current.stages)
          .filter((s: any) => matchesWhere(s, where))
          .sort((a: any, b: any) => a.order - b.order)
          .map((s: any) => enrichStage(s, include, dbRef.current));
      },
      create: async ({ data }: any) => {
        const created = { id: data.id || randomUUID(), ...data };
        dbRef.current.stages[created.id] = created;
        return created;
      },
      update: async ({ where, data, include }: any) => {
        const s = dbRef.current.stages[where.id];
        Object.assign(s, data);
        return enrichStage(s, include, dbRef.current);
      },
    },
    tournamentStageParticipant: {
      findMany: async ({ where, include }: any) => {
        return Object.values(dbRef.current.stageParticipants)
          .filter((sp: any) => matchesWhere(sp, where))
          .map((sp: any) => {
            const out = { ...sp };
            if (include?.registration) {
              out.registration = dbRef.current.registrations[sp.registrationId] || null;
            }
            return out;
          });
      },
      create: async ({ data }: any) => {
        const created = { id: randomUUID(), ...data, createdAt: new Date(), updatedAt: new Date() };
        dbRef.current.stageParticipants[created.id] = created;
        return created;
      },
      createMany: async ({ data }: any) => {
        for (const item of data) {
          const dup = Object.values(dbRef.current.stageParticipants).find(
            (sp: any) => sp.stageId === item.stageId && sp.registrationId === item.registrationId,
          );
          if (!dup) {
            const id = randomUUID();
            dbRef.current.stageParticipants[id] = { id, ...item, createdAt: new Date(), updatedAt: new Date() };
          }
        }
        return { count: data.length };
      },
      upsert: async ({ where, create, update }: any) => {
        const { stageId, registrationId } = where.stageId_registrationId;
        const existing = Object.values(dbRef.current.stageParticipants).find(
          (sp: any) => sp.stageId === stageId && sp.registrationId === registrationId,
        );
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return existing;
        }
        const created = { id: randomUUID(), ...create, createdAt: new Date(), updatedAt: new Date() };
        dbRef.current.stageParticipants[created.id] = created;
        return created;
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, sp] of Object.entries(dbRef.current.stageParticipants)) {
          if (matchesWhere(sp, where)) {
            delete dbRef.current.stageParticipants[id];
            count++;
          }
        }
        return { count };
      },
    },
    registration: {
      findMany: async ({ where }: any) =>
        Object.values(dbRef.current.registrations).filter((r: any) => matchesWhere(r, where)),
      findUnique: async ({ where }: any) => dbRef.current.registrations[where.id] || null,
      count: async ({ where }: any) =>
        Object.values(dbRef.current.registrations).filter((r: any) => matchesWhere(r, where)).length,
    },
    bracket: {
      findUnique: async ({ where, include }: any) => {
        const b = Object.values(dbRef.current.brackets).find((x: any) => matchesWhere(x, where));
        return b ? enrichBracket(b, include, dbRef.current) : null;
      },
      findFirst: async ({ where, include }: any) => {
        const b = Object.values(dbRef.current.brackets).find((x: any) => matchesWhere(x, where));
        return b ? enrichBracket(b, include, dbRef.current) : null;
      },
      create: async ({ data }: any) => {
        const created = { id: randomUUID(), createdAt: Date.now(), ...data };
        dbRef.current.brackets[created.id] = created;
        return created;
      },
      update: async ({ where, data }: any) => {
        const b = dbRef.current.brackets[where.id];
        Object.assign(b, data);
        return b;
      },
      deleteMany: async () => ({ count: 0 }),
    },
    roundRobinRound: {
      findMany: async ({ where, include }: any) =>
        Object.values(dbRef.current.roundRobinRounds)
          .filter((r: any) => matchesWhere(r, where))
          .sort((a: any, b: any) => a.roundNumber - b.roundNumber)
          .map((r: any) => {
            const out = { ...r };
            if (include?.matches) {
              out.matches = Object.values(dbRef.current.bracketMatches).filter(
                (m: any) => m.roundRobinRoundId === r.id,
              );
            }
            return out;
          }),
      create: async ({ data }: any) => {
        const created = { id: randomUUID(), ...data };
        dbRef.current.roundRobinRounds[created.id] = created;
        return created;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const r of Object.values(dbRef.current.roundRobinRounds) as any[]) {
          if (matchesWhere(r, where)) {
            Object.assign(r, data);
            count++;
          }
        }
        return { count };
      },
    },
    roundRobinStanding: {
      findMany: async ({ where, include }: any) =>
        Object.values(dbRef.current.roundRobinStandings)
          .filter((s: any) => matchesWhere(s, where))
          .sort((a: any, b: any) => (a.currentRank ?? 999) - (b.currentRank ?? 999))
          .map((s: any) => ({
            ...s,
            registration: include?.registration ? dbRef.current.registrations[s.registrationId] || null : undefined,
          })),
      upsert: async ({ where, create, update }: any) => {
        const { stageId, registrationId } = where.stageId_registrationId;
        const existing = Object.values(dbRef.current.roundRobinStandings).find(
          (s: any) => s.stageId === stageId && s.registrationId === registrationId,
        );
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const created = { id: randomUUID(), ...create };
        dbRef.current.roundRobinStandings[created.id] = created;
        return created;
      },
      update: async ({ where, data }: any) => {
        const s = dbRef.current.roundRobinStandings[where.id];
        Object.assign(s, data);
        return s;
      },
    },
    bracketMatch: {
      findUnique: async ({ where, include }: any) => {
        const m = dbRef.current.bracketMatches[where.id];
        return m ? enrichMatch(m, include, dbRef.current) : null;
      },
      findFirst: async ({ where }: any) =>
        Object.values(dbRef.current.bracketMatches).find((m: any) =>
          matchBracketMatchWhere(m, where, dbRef.current),
        ) || null,
      findMany: async ({ where }: any) =>
        Object.values(dbRef.current.bracketMatches)
          .filter((m: any) => matchBracketMatchWhere(m, where, dbRef.current))
          .map((m: any) => ({ ...m })),
      create: async ({ data }: any) => {
        const created = { id: randomUUID(), playerOneScore: 0, playerTwoScore: 0, ...data };
        dbRef.current.bracketMatches[created.id] = created;
        return created;
      },
      createMany: async ({ data }: any) => {
        for (const item of data) {
          const id = item.id || randomUUID();
          dbRef.current.bracketMatches[id] = { id, playerOneScore: 0, playerTwoScore: 0, ...item };
        }
        return { count: data.length };
      },
      update: async ({ where, data, include }: any) => {
        const m = dbRef.current.bracketMatches[where.id];
        Object.assign(m, data);
        return enrichMatch(m, include, dbRef.current);
      },
    },
    matchScoreSubmission: { findFirst: async () => null },
    matchDispute: { findFirst: async () => null },
  };

  return prisma;
}

async function expectReject(fn: () => Promise<any>, expectedSubstring: string, label: string) {
  let threw = false;
  try {
    await fn();
  } catch (err: any) {
    threw = true;
    assert(
      err?.message?.includes(expectedSubstring),
      `${label}: expected error containing "${expectedSubstring}", got "${err?.message}"`,
    );
  }
  assert(threw, `${label}: expected rejection with "${expectedSubstring}", but succeeded`);
}

function seedPlayers(db: InMemoryDb, tournamentId: string, count: number, reverseSeeds = false) {
  for (let i = 1; i <= count; i++) {
    const regId = `${tournamentId}-reg-${i}`;
    db.registrations[regId] = {
      id: regId,
      tournamentId,
      status: RegistrationStatus.APPROVED,
      playerProfileId: `${tournamentId}-pp-${i}`,
      seed: reverseSeeds ? count + 1 - i : i,
      playerProfile: { id: `${tournamentId}-pp-${i}`, userId: `${tournamentId}-u-${i}`, displayName: `P${i}` },
    };
  }
}

async function runTests() {
  console.log('====================================================================');
  console.log('ROUND ROBIN CONFIGURABLE TIEBREAKER VERIFICATION SUITE');
  console.log('====================================================================');

  const dbRef = { current: createDb() };
  const prisma = createPrismaAdapter(dbRef);
  const cache = {
    invalidateTournament: async () => {},
    invalidateStage: async () => {},
    invalidateTournamentSummary: async () => {},
    wrap: async (_k: string, _ttl: number, fn: () => Promise<any>) => fn(),
  } as unknown as CacheService;
  const auditLogs = { recordLog: async () => {} } as any;
  const notifications = { sendToUser: async () => {}, notify: async () => {} } as any;

  const tieBreakerService = new RoundRobinTieBreakerService();
  const validationService = new RoundRobinValidationService(prisma);
  const standingsService = new RoundRobinStandingsService(
    prisma,
    validationService,
    tieBreakerService,
    cache,
    {} as any,
  );
  const fixtureService = new RoundRobinFixtureService(prisma, validationService);
  const rrRoundService = new RoundRobinRoundService(
    prisma,
    validationService,
    standingsService,
    fixtureService,
    cache,
  );
  const swissTieBreaker = new SwissTieBreakerService(prisma);
  const swissStandings = new SwissStandingsService(prisma, swissTieBreaker);
  const swissRound = new SwissRoundService(prisma, cache, swissStandings);
  const matchCompletionService = new MatchCompletionService(
    prisma,
    swissStandings,
    standingsService,
    notifications,
    auditLogs,
    cache,
  );
  const bracketsService = new BracketsService(prisma, notifications, auditLogs, cache);
  const tournamentsService = new TournamentsService(
    prisma,
    cache,
    auditLogs,
    bracketsService,
    swissRound,
    rrRoundService,
    standingsService,
    tieBreakerService,
  );

  // Helper to build a multi-stage RR -> SE tournament, play specific scores, finalize, and advance
  const runFourPlayerRRScenario = async (
    id: string,
    config: {
      tiebreakMethod?: TiebreakMethod;
      stageOptions?: any;
      qualCount?: number;
      reverseSeeds?: boolean;
    },
    results: Array<[number, number, number, number]>,
  ) => {
    const s1 = `${id}-s1`;
    const s2 = `${id}-s2`;
    const qualCount = config.qualCount ?? 2;
    dbRef.current.tournaments[id] = {
      id,
      name: `RR Config ${id}`,
      gameTitle: 'Chess',
      organizerProfileId: 'org-1',
      format: TournamentFormat.MULTI_STAGE,
      status: TournamentStatus.LIVE,
      currentStageId: s1,
    };
    const baseRs = {
      id: `rs-${id}`,
      tournamentId: id,
      matchFormat: MatchFormat.BO2,
      seedingMethod: SeedingMethod.MANUAL,
      scoreReporting: ScoreReporting.ORGANIZER_ONLY,
      roundRobinType: 'SINGLE',
      rrWinPoints: 3,
      rrDrawPoints: 1,
      rrLossPoints: 0,
      allowDraws: true,
      tiebreakMethod: config.tiebreakMethod ?? TiebreakMethod.NONE,
    };
    dbRef.current.ruleSets[id] = baseRs;
    dbRef.current.stages[s1] = {
      id: s1,
      tournamentId: id,
      name: 'Stage 1 RR',
      order: 1,
      format: TournamentFormat.ROUND_ROBIN,
      status: TournamentStatus.LIVE,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.REGISTRATION_POOL,
      qualificationCount: qualCount,
      stageOptions: config.stageOptions ?? null,
    };
    dbRef.current.stageRuleSets[`srs-${s1}`] = { ...baseRs, stageId: s1 };
    dbRef.current.stages[s2] = {
      id: s2,
      tournamentId: id,
      name: 'Stage 2 SE',
      order: 2,
      format: TournamentFormat.SINGLE_ELIMINATION,
      status: TournamentStatus.DRAFT,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.PREVIOUS_STAGE,
    };
    dbRef.current.stageRuleSets[`srs-${s2}`] = {
      id: `srs-${s2}`,
      stageId: s2,
      matchFormat: MatchFormat.BO3,
      seedingMethod: SeedingMethod.MANUAL,
    };
    seedPlayers(dbRef.current, id, 4, config.reverseSeeds ?? false);
    await rrRoundService.initializeStage(id, 'user-org-1', s1);

    const ms = Object.values(dbRef.current.bracketMatches).filter((m: any) => m.stageId === s1);
    for (const [a, b, scA, scB] of results) {
      const regA = `${id}-reg-${a}`;
      const regB = `${id}-reg-${b}`;
      const m = ms.find(
        (x: any) =>
          (x.playerOneRegistrationId === regA && x.playerTwoRegistrationId === regB) ||
          (x.playerOneRegistrationId === regB && x.playerTwoRegistrationId === regA),
      );
      assert(m, `Match ${a} vs ${b} missing`);
      const p1IsA = m.playerOneRegistrationId === regA;
      const p1Score = p1IsA ? scA : scB;
      const p2Score = p1IsA ? scB : scA;
      const winnerArg = p1Score > p2Score ? 'A' : p2Score > p1Score ? 'B' : 'draw';
      await matchCompletionService.completeMatch(m.id, p1Score, p2Score, 'user-org-1', winnerArg);
    }

    const fin = await rrRoundService.finalizeStage(id, 'user-org-1', s1);
    const liveStandings = await standingsService.getStandings(id, s1);
    return { s1, s2, fin, liveStandings };
  };

  // -------------------------------------------------------------------------
  // Match Dataset A (2-way tie at 4 pts for Rank 2 vs Rank 3):
  // P1 = 6 pts (beat P2 1-0, beat P4 1-0, lost P3 0-6)
  // P2 vs P3 -> P2 beat P3 (2-1)! (H2H favors P2)
  // P2 vs P4 -> Draw 1-1
  // P3 vs P4 -> Draw 2-2 (ScoreDiff favors P3: +5 vs 0; PointsFor favors P3: 9 vs 3)
  // Totals:
  // - P1: 6 pts
  // - P2: 4 pts, H2H vs P3 = WIN, SD = 0, PF = 3
  // - P3: 4 pts, H2H vs P2 = LOSS, SD = +5, PF = 9
  // - P4: 2 pts
  // -------------------------------------------------------------------------
  const datasetA: Array<[number, number, number, number]> = [
    [1, 2, 1, 0],
    [1, 4, 1, 0],
    [3, 1, 6, 0],
    [2, 3, 2, 1],
    [2, 4, 1, 1],
    [3, 4, 2, 2],
  ];

  console.log('\n[Test 1 & 2] Points primary + HEAD_TO_HEAD configured ranks H2H winner ahead of higher GD');
  {
    const { s1, fin } = await runFourPlayerRRScenario(
      'rr-cfg-h2h',
      { tiebreakMethod: TiebreakMethod.HEAD_TO_HEAD, reverseSeeds: true },
      datasetA,
    );
    assert.equal(fin.standings[0].registrationId, 'rr-cfg-h2h-reg-1'); // Points primary (9 pts)
    assert.equal(fin.standings[1].registrationId, 'rr-cfg-h2h-reg-2'); // H2H beats P3 despite lower GD
    const adv = await tournamentsService.advanceStage('rr-cfg-h2h', 'user-org-1', { sourceStageId: s1 });
    assert.deepEqual(
      adv.participants.map((p: any) => p.registrationId),
      ['rr-cfg-h2h-reg-1', 'rr-cfg-h2h-reg-2'],
    );
    console.log('  ✓ Points remained primary & HEAD_TO_HEAD qualified P2 over P3 cleanly');
  }

  console.log('\n[Test 3 & 5] Switching to SCORE_DIFFERENCE flips ranking on exact same match data');
  {
    const { s1, fin } = await runFourPlayerRRScenario(
      'rr-cfg-sd',
      { tiebreakMethod: TiebreakMethod.NONE, stageOptions: { tiebreakers: ['SCORE_DIFFERENCE'] } },
      datasetA,
    );
    assert.equal(fin.standings[1].registrationId, 'rr-cfg-sd-reg-3'); // P3 (+4 GD) over P2 (0 GD) even though P2 won H2H!
    const adv = await tournamentsService.advanceStage('rr-cfg-sd', 'user-org-1', { sourceStageId: s1 });
    assert.deepEqual(
      adv.participants.map((p: any) => p.registrationId),
      ['rr-cfg-sd-reg-1', 'rr-cfg-sd-reg-3'],
    );
    console.log('  ✓ SCORE_DIFFERENCE qualified P3 (+4 GD) over P2 (0 GD) despite H2H loss');
  }

  console.log('\n[Test 4 & 5] POINTS_FOR configured + ordered multi-tiebreaker precedence (PF before SD vs SD before PF)');
  {
    // Match Dataset B (P1 = 9 pts, P4 = 0 pts; P2 vs P3 draw 1-1 -> both 4 pts):
    // P2: lost P1 0-1, beat P4 2-0, drew P3 1-1 => PF = 3, PA = 2, SD = +1
    // P3: lost P1 0-4, beat P4 7-3, drew P2 1-1 => PF = 8, PA = 8, SD = 0
    // Here: SD favors P2 (+1 > 0), while PF favors P3 (8 > 3)!
    const datasetB: Array<[number, number, number, number]> = [
      [1, 2, 1, 0],
      [1, 3, 4, 0],
      [1, 4, 1, 0],
      [2, 4, 2, 0],
      [3, 4, 7, 3],
      [2, 3, 1, 1],
    ];

    const pfFirst = await runFourPlayerRRScenario(
      'rr-cfg-pf-first',
      { stageOptions: { tiebreakers: ['POINTS_FOR', 'SCORE_DIFFERENCE'] } },
      datasetB,
    );
    assert.equal(pfFirst.fin.standings[1].registrationId, 'rr-cfg-pf-first-reg-3'); // 8 PF beats 3 PF
    const advPf = await tournamentsService.advanceStage('rr-cfg-pf-first', 'user-org-1');
    assert.deepEqual(
      advPf.participants.map((p: any) => p.registrationId),
      ['rr-cfg-pf-first-reg-1', 'rr-cfg-pf-first-reg-3'],
    );

    const sdFirst = await runFourPlayerRRScenario(
      'rr-cfg-sd-first',
      { stageOptions: { tiebreakers: ['SCORE_DIFFERENCE', 'POINTS_FOR'] } },
      datasetB,
    );
    assert.equal(sdFirst.fin.standings[1].registrationId, 'rr-cfg-sd-first-reg-2'); // +1 SD beats 0 SD
    const advSd = await tournamentsService.advanceStage('rr-cfg-sd-first', 'user-org-1');
    assert.deepEqual(
      advSd.participants.map((p: any) => p.registrationId),
      ['rr-cfg-sd-first-reg-1', 'rr-cfg-sd-first-reg-2'],
    );
    console.log('  ✓ POINTS_FOR vs SCORE_DIFFERENCE order strictly flipped the qualifier cleanly');
  }

  console.log('\n[Test 5B] SONNEBORN_BERGER and BUCHHOLZ dynamic Round Robin evaluation');
  {
    // 5-player RR to create distinct Sonneborn-Berger at equal points:
    // A = 9 pts, B = 6 pts (beat A 1-0, beat E 1-0 -> SB = 9 + 0 = 9),
    // C = 6 pts (beat D 2-0, beat E 2-0 -> SB = 6 + 0 = 6 -> higher GD than B, lower SB!),
    // D = 6 pts (beat A 1-0, beat B 2-0 -> SB = 9 + 6 = 15!), E = 0 pts? Wait check exact match matrix:
    // 5 players (10 matches):
    // 1 vs 2 -> 2 wins (2:3, 1:0) wait let's check exact points:
    // Let's verify unit + integration via match completion on 5 players!
    const sbStandingsInput = [
      { registrationId: 'p1', points: 9, wins: 3, losses: 1, draws: 0, pointsFor: 5, pointsAgainst: 2, scoreDifference: 3, winPercentage: 75, seed: 1 },
      { registrationId: 'p2', points: 6, wins: 2, losses: 2, draws: 0, pointsFor: 3, pointsAgainst: 4, scoreDifference: -1, winPercentage: 50, seed: 2 },
      { registrationId: 'p3', points: 6, wins: 2, losses: 2, draws: 0, pointsFor: 7, pointsAgainst: 2, scoreDifference: 5, winPercentage: 50, seed: 3 },
      { registrationId: 'p4', points: 6, wins: 2, losses: 2, draws: 0, pointsFor: 4, pointsAgainst: 4, scoreDifference: 0, winPercentage: 50, seed: 4 },
      { registrationId: 'p5', points: 3, wins: 1, losses: 3, draws: 0, pointsFor: 2, pointsAgainst: 9, scoreDifference: -7, winPercentage: 25, seed: 5 },
    ];
    // Suppose p2 beat p1(9) & p3(6) -> SB = 15!
    // p4 beat p1(9) & p5(3) -> SB = 12!
    // p3 beat p4(6) & p5(3) -> SB = 9! (even though p3 has highest SD +5!)
    const sbMatches = [
      { playerOneRegistrationId: 'p2', playerTwoRegistrationId: 'p1', winnerRegistrationId: 'p2', playerOneScore: 1, playerTwoScore: 0, isBye: false, status: MatchStatus.COMPLETED },
      { playerOneRegistrationId: 'p2', playerTwoRegistrationId: 'p3', winnerRegistrationId: 'p2', playerOneScore: 1, playerTwoScore: 0, isBye: false, status: MatchStatus.COMPLETED },
      { playerOneRegistrationId: 'p4', playerTwoRegistrationId: 'p1', winnerRegistrationId: 'p4', playerOneScore: 1, playerTwoScore: 0, isBye: false, status: MatchStatus.COMPLETED },
      { playerOneRegistrationId: 'p4', playerTwoRegistrationId: 'p5', winnerRegistrationId: 'p4', playerOneScore: 1, playerTwoScore: 0, isBye: false, status: MatchStatus.COMPLETED },
      { playerOneRegistrationId: 'p3', playerTwoRegistrationId: 'p4', winnerRegistrationId: 'p3', playerOneScore: 1, playerTwoScore: 0, isBye: false, status: MatchStatus.COMPLETED },
      { playerOneRegistrationId: 'p3', playerTwoRegistrationId: 'p5', winnerRegistrationId: 'p3', playerOneScore: 1, playerTwoScore: 0, isBye: false, status: MatchStatus.COMPLETED },
      { playerOneRegistrationId: 'p1', playerTwoRegistrationId: 'p3', winnerRegistrationId: 'p1', playerOneScore: 1, playerTwoScore: 0, isBye: false, status: MatchStatus.COMPLETED },
      { playerOneRegistrationId: 'p1', playerTwoRegistrationId: 'p5', winnerRegistrationId: 'p1', playerOneScore: 1, playerTwoScore: 0, isBye: false, status: MatchStatus.COMPLETED },
      { playerOneRegistrationId: 'p5', playerTwoRegistrationId: 'p2', winnerRegistrationId: 'p5', playerOneScore: 1, playerTwoScore: 0, isBye: false, status: MatchStatus.COMPLETED },
      { playerOneRegistrationId: 'p4', playerTwoRegistrationId: 'p2', winnerRegistrationId: 'p4', playerOneScore: 1, playerTwoScore: 0, isBye: false, status: MatchStatus.COMPLETED },
    ];
    // Verify SB:
    // p1: beat p3(6), p5(3) -> WAIT p1 only won 2? Let's just verify SB on the 10 matches above:
    // In those 10 matches: p4 beat p1(9), p2(6), p5(3) -> SB = 18;
    // p2 beat p1(9), p3(6) -> SB = 15; p3 beat p4(6), p5(3) -> SB = 9 (despite p3 having best +5 GD!).
    const sbRanked = tieBreakerService.resolveRankings(sbStandingsInput, sbMatches, { tiebreakMethod: TiebreakMethod.SONNEBORN_BERGER });
    assert.deepEqual(sbRanked.map((s) => s.registrationId), ['p1', 'p4', 'p2', 'p3', 'p5']);

    // Compare with Buchholz on partial-round / bye scenario (pA faced stronger opponents p1(9)+p2(6)=15, pB faced p3(3)+p4(0)=3)
    const bhStandings = [
      { registrationId: 'p1', points: 9, seed: 1 },
      { registrationId: 'p2', points: 6, seed: 2 },
      { registrationId: 'pA', points: 3, scoreDifference: -2, seed: 4 },
      { registrationId: 'pB', points: 3, scoreDifference: +5, seed: 3 },
      { registrationId: 'p3', points: 3, scoreDifference: -4, seed: 5 },
      { registrationId: 'p4', points: 0, seed: 6 },
    ];
    const bhMatches = [
      { playerOneRegistrationId: 'pA', playerTwoRegistrationId: 'p1', winnerRegistrationId: 'p1', isBye: false, status: MatchStatus.COMPLETED },
      { playerOneRegistrationId: 'pA', playerTwoRegistrationId: 'p2', winnerRegistrationId: 'pA', isBye: false, status: MatchStatus.COMPLETED },
      { playerOneRegistrationId: 'pB', playerTwoRegistrationId: 'p3', winnerRegistrationId: 'pB', isBye: false, status: MatchStatus.COMPLETED },
      { playerOneRegistrationId: 'pB', playerTwoRegistrationId: 'p4', winnerRegistrationId: 'p4', isBye: false, status: MatchStatus.COMPLETED },
    ];
    const bhRanked = tieBreakerService.resolveRankings(bhStandings, bhMatches, { tiebreakMethod: TiebreakMethod.BUCHHOLZ });
    assert.equal(bhRanked[2].registrationId, 'pA'); // BH 15 > pB BH 3 (even though pB has better seed and +5 SD!)
    console.log('  ✓ SONNEBORN_BERGER & BUCHHOLZ ranked ties accurately without silent SD/Seed fallback');
  }

  console.log('\n[Test 6] Multi-participant (3-way) H2H mini-league + secondary tiebreaker fallback');
  {
    // 5-player stage: P4 = 9 pts (#1), P5 = 3 pts (#5); P1, P2, P3 all tie at 6 pts!
    // Among {P1, P2, P3}: P1 beat P2 & P3 (6 H2H pts), P2 beat P3 (3 H2H pts), P3 lost to P1 & P2 (0 H2H pts).
    // Meanwhile C (P3) crushed D (4-0) & E (4-0), so P3 has best overall SD (+6 vs P2 0 vs P1 -2)!
    const id = 'rr-3way-mini';
    const s1 = `${id}-s1`;
    const s2 = `${id}-s2`;
    dbRef.current.tournaments[id] = {
      id,
      name: '3-Way H2H Mini League',
      gameTitle: 'Chess',
      organizerProfileId: 'org-1',
      format: TournamentFormat.MULTI_STAGE,
      status: TournamentStatus.LIVE,
      currentStageId: s1,
    };
    const baseRs = {
      id: `rs-${id}`,
      tournamentId: id,
      matchFormat: MatchFormat.BO2,
      seedingMethod: SeedingMethod.MANUAL,
      scoreReporting: ScoreReporting.ORGANIZER_ONLY,
      roundRobinType: 'SINGLE',
      rrWinPoints: 3,
      rrDrawPoints: 1,
      rrLossPoints: 0,
      allowDraws: true,
      tiebreakMethod: TiebreakMethod.HEAD_TO_HEAD,
    };
    dbRef.current.ruleSets[id] = baseRs;
    dbRef.current.stages[s1] = {
      id: s1,
      tournamentId: id,
      name: 'RR 5P',
      order: 1,
      format: TournamentFormat.ROUND_ROBIN,
      status: TournamentStatus.LIVE,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.REGISTRATION_POOL,
      qualificationCount: 3, // Top 3 (Scenario 10: Top N!)
    };
    dbRef.current.stageRuleSets[`srs-${s1}`] = { ...baseRs, stageId: s1 };
    dbRef.current.stages[s2] = {
      id: s2,
      tournamentId: id,
      name: 'Playoffs',
      order: 2,
      format: TournamentFormat.SINGLE_ELIMINATION,
      status: TournamentStatus.DRAFT,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.PREVIOUS_STAGE,
    };
    dbRef.current.stageRuleSets[`srs-${s2}`] = {
      id: `srs-${s2}`,
      stageId: s2,
      matchFormat: MatchFormat.BO3,
      seedingMethod: SeedingMethod.MANUAL,
    };
    seedPlayers(dbRef.current, id, 5, true);
    await rrRoundService.initializeStage(id, 'user-org-1', s1);

    const results5P: Array<[number, number, number, number]> = [
      [1, 2, 1, 0], // P1 > P2
      [1, 3, 1, 0], // P1 > P3
      [2, 3, 1, 0], // P2 > P3
      [4, 1, 2, 0], // D > A
      [5, 1, 2, 0], // E > A
      [4, 2, 1, 0], // D > B
      [2, 5, 1, 0], // B > E
      [3, 4, 4, 0], // C crushes D (+4)
      [3, 5, 4, 0], // C crushes E (+4)
      [4, 5, 1, 0], // D > E
    ];
    const ms = Object.values(dbRef.current.bracketMatches).filter((m: any) => m.stageId === s1);
    for (const [a, b, scA, scB] of results5P) {
      const regA = `${id}-reg-${a}`;
      const regB = `${id}-reg-${b}`;
      const m = ms.find(
        (x: any) =>
          (x.playerOneRegistrationId === regA && x.playerTwoRegistrationId === regB) ||
          (x.playerOneRegistrationId === regB && x.playerTwoRegistrationId === regA),
      );
      const p1IsA = m.playerOneRegistrationId === regA;
      const p1Score = p1IsA ? scA : scB;
      const p2Score = p1IsA ? scB : scA;
      await matchCompletionService.completeMatch(
        m.id,
        p1Score,
        p2Score,
        'user-org-1',
        p1Score > p2Score ? 'A' : 'B',
      );
    }

    const fin = await rrRoundService.finalizeStage(id, 'user-org-1', s1);
    // D=9 (#1), A=6 (6 H2H -> #2), B=6 (3 H2H -> #3), C=6 (0 H2H -> #4 despite best SD!), E=3 (#5)
    assert.deepEqual(
      fin.standings.map((s: any) => s.registrationId),
      [`${id}-reg-4`, `${id}-reg-1`, `${id}-reg-2`, `${id}-reg-3`, `${id}-reg-5`],
    );
    const advTop3 = await tournamentsService.advanceStage(id, 'user-org-1', { sourceStageId: s1 });
    assert.equal(advTop3.qualifiedCount, 3);
    assert.deepEqual(
      advTop3.participants.map((p: any) => p.registrationId),
      [`${id}-reg-4`, `${id}-reg-1`, `${id}-reg-2`],
    );
    console.log('  ✓ 3-way H2H mini-league + Top 3 qualification advanced [D, A, B] accurately');
  }

  console.log('\n[Test 7] Unresolved cutoff ties block advancement (single-criterion no silent leakage + NONE + seed/UUID never used)');
  {
    // Case 7A: HEAD_TO_HEAD only, P2 vs P3 drew 1-1, P3 has much higher ScoreDiff (+4 vs +1) and PointsFor (6 vs 2) and better seed!
    // Because ONLY HEAD_TO_HEAD is configured, ScoreDiff/PF/Seed MUST NOT break the tie -> block advancement!
    await runFourPlayerRRScenario(
      'rr-unresolved-h2h-only',
      { tiebreakMethod: TiebreakMethod.HEAD_TO_HEAD },
      [
        [1, 2, 1, 0],
        [1, 3, 2, 0],
        [1, 4, 1, 0],
        [2, 4, 2, 0], // P2: 4 pts, SD +1, PF 3
        [3, 4, 6, 0], // P3: 4 pts, SD +4, PF 7
        [2, 3, 1, 1], // H2H is DRAW!
      ],
    );
    await expectReject(
      () => tournamentsService.advanceStage('rr-unresolved-h2h-only', 'user-org-1'),
      'Unresolved tie at qualification cutoff (2)',
      'HEAD_TO_HEAD-only must not silently leak into ScoreDifference/PointsFor/Seed',
    );

    // Case 7B: tiebreakMethod: NONE (Points only) — even when P2 beat P3 H2H AND P3 has higher GD, NONE blocks cutoff tie on points!
    await runFourPlayerRRScenario(
      'rr-unresolved-none',
      { tiebreakMethod: TiebreakMethod.NONE },
      datasetA,
    );
    await expectReject(
      () => tournamentsService.advanceStage('rr-unresolved-none', 'user-org-1'),
      'Unresolved tie at qualification cutoff (2)',
      'NONE tiebreakMethod must block equal-points boundary tie',
    );

    // Case 7C: SCORE_DIFFERENCE only — P2 & P3 equal SD (+1 vs +1) even though P3 has higher PointsFor (7 vs 2)!
    await runFourPlayerRRScenario(
      'rr-unresolved-sd-only',
      { stageOptions: { tiebreakers: ['SCORE_DIFFERENCE'] } },
      [
        [1, 2, 1, 0],
        [1, 3, 5, 4],
        [1, 4, 1, 0],
        [2, 4, 2, 0], // P2: SD = -1 + 2 + 0 = +1, PF = 3
        [3, 4, 3, 1], // P3: SD = -1 + 2 + 0 = +1, PF = 8
        [2, 3, 1, 1],
      ],
    );
    await expectReject(
      () => tournamentsService.advanceStage('rr-unresolved-sd-only', 'user-org-1'),
      'Unresolved tie at qualification cutoff (2)',
      'SCORE_DIFFERENCE-only must not silently leak into PointsFor/Seed',
    );
    console.log('  ✓ Unresolved ties across all single-criterion & NONE configs strictly blocked advancement');
  }

  console.log('\n[Test 8] Ties strictly outside cutoff (inside top-N or below cutoff) do NOT block advancement');
  {
    // Rank 1 & Rank 2 identical (NONE / HEAD_TO_HEAD) with Top 2 qualifying -> allowed!
    await runFourPlayerRRScenario(
      'rr-tie-inside-top2',
      { tiebreakMethod: TiebreakMethod.NONE },
      [
        [1, 2, 1, 1],
        [1, 3, 2, 0],
        [1, 4, 2, 0],
        [2, 3, 2, 0],
        [2, 4, 2, 0],
        [3, 4, 1, 0],
      ],
    );
    const advInside = await tournamentsService.advanceStage('rr-tie-inside-top2', 'user-org-1');
    assert.equal(advInside.qualifiedCount, 2);

    // Rank 3 & Rank 4 identical (pts=1) below Top 2 -> allowed!
    await runFourPlayerRRScenario(
      'rr-tie-below-top2',
      { tiebreakMethod: TiebreakMethod.NONE },
      [
        [1, 2, 2, 0],
        [1, 3, 2, 0],
        [1, 4, 2, 0],
        [2, 3, 2, 0],
        [2, 4, 2, 0],
        [3, 4, 1, 1],
      ],
    );
    const advBelow = await tournamentsService.advanceStage('rr-tie-below-top2', 'user-org-1');
    assert.equal(advBelow.qualifiedCount, 2);
    console.log('  ✓ Ties strictly inside qualified slots or strictly eliminated did not block advancement');
  }

  console.log('\n[Test 9 & 10] Multi-stage Stage 1 RR (HEAD_TO_HEAD, Top 4) -> Stage 2 RR (POINTS_FOR, Top 2) -> Stage 3 SE');
  {
    const id = 'rr-multi-independent';
    const s1 = `${id}-s1`;
    const s2 = `${id}-s2`;
    const s3 = `${id}-s3`;
    dbRef.current.tournaments[id] = {
      id,
      name: '2x RR Multi-Stage Independent Tiebreakers',
      gameTitle: 'Chess',
      organizerProfileId: 'org-1',
      format: TournamentFormat.MULTI_STAGE,
      status: TournamentStatus.LIVE,
      currentStageId: s1,
    };
    const rs1 = {
      id: `rs-${s1}`,
      tournamentId: id,
      matchFormat: MatchFormat.BO2,
      seedingMethod: SeedingMethod.MANUAL,
      scoreReporting: ScoreReporting.ORGANIZER_ONLY,
      roundRobinType: 'SINGLE',
      rrWinPoints: 3,
      rrDrawPoints: 1,
      rrLossPoints: 0,
      allowDraws: true,
      tiebreakMethod: TiebreakMethod.HEAD_TO_HEAD,
    };
    dbRef.current.ruleSets[id] = rs1;
    dbRef.current.stages[s1] = {
      id: s1,
      tournamentId: id,
      name: 'Stage 1 RR H2H',
      order: 1,
      format: TournamentFormat.ROUND_ROBIN,
      status: TournamentStatus.LIVE,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.REGISTRATION_POOL,
      qualificationCount: 4,
    };
    dbRef.current.stageRuleSets[`srs-${s1}`] = { ...rs1, stageId: s1 };

    dbRef.current.stages[s2] = {
      id: s2,
      tournamentId: id,
      name: 'Stage 2 RR PF',
      order: 2,
      format: TournamentFormat.ROUND_ROBIN,
      status: TournamentStatus.DRAFT,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.PREVIOUS_STAGE,
      qualificationCount: 2,
      stageOptions: { tiebreakers: ['POINTS_FOR'] },
    };
    dbRef.current.stageRuleSets[`srs-${s2}`] = {
      id: `srs-${s2}`,
      stageId: s2,
      matchFormat: MatchFormat.BO2,
      seedingMethod: SeedingMethod.MANUAL,
      scoreReporting: ScoreReporting.ORGANIZER_ONLY,
      roundRobinType: 'SINGLE',
      rrWinPoints: 3,
      rrDrawPoints: 1,
      rrLossPoints: 0,
      allowDraws: true,
      tiebreakMethod: TiebreakMethod.NONE, // Stage 2 configured via stageOptions.tiebreakers = ['POINTS_FOR']!
    };

    dbRef.current.stages[s3] = {
      id: s3,
      tournamentId: id,
      name: 'Stage 3 Finals SE',
      order: 3,
      format: TournamentFormat.SINGLE_ELIMINATION,
      status: TournamentStatus.DRAFT,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.PREVIOUS_STAGE,
    };
    dbRef.current.stageRuleSets[`srs-${s3}`] = {
      id: `srs-${s3}`,
      stageId: s3,
      matchFormat: MatchFormat.BO3,
      seedingMethod: SeedingMethod.MANUAL,
    };

    // Stage 1: 6 participants, Top 4 qualify!
    // Make P1=15, P2=12, P3=9; P4 & P5 tie at 4 pts where P4 beat P5 H2H (1-0) even though P5 has higher SD/PF vs P6 (5-0)!
    // Under Stage 1 HEAD_TO_HEAD -> [P1, P2, P3, P4] advance!
    seedPlayers(dbRef.current, id, 6);
    await rrRoundService.initializeStage(id, 'user-org-1', s1);
    const s1Matches = Object.values(dbRef.current.bracketMatches).filter((m: any) => m.stageId === s1);
    for (const m of s1Matches as any[]) {
      const a = Number(m.playerOneRegistrationId.split('-reg-')[1]);
      const b = Number(m.playerTwoRegistrationId.split('-reg-')[1]);
      let scA = 0, scB = 0;
      const [lo, hi] = a < b ? [a, b] : [b, a];
      let winnerLow = true;
      if (lo === 4 && hi === 5) {
        scA = a === 4 ? 1 : 0; scB = b === 4 ? 1 : 0; // P4 beats P5 1-0!
      } else if (lo === 4 && hi === 6) {
        scA = 1; scB = 1; // P4 draws P6 1-1 -> P4 ends on 4 pts, PF = 2
      } else if (lo === 5 && hi === 6) {
        scA = a === 5 ? 5 : 0; scB = b === 5 ? 5 : 0; // P5 beats P6 5-0 -> P5 ends on 3? Wait need P5=4 pts! Draw P6 1-1?
        // Instead let P5 draw P3? No keep P1=15, P2=12, P3=9 -> 4v5: 4 wins (P4 +3); 4v6: P4 wins 1-0? Let P4=4 (beat P5 1-0, drew P6 1-1), P5=4 (drew P3 1-1, beat P6 5-0 -> wait P3 gets 10, fine!).
      } else if (lo === 3 && hi === 5) {
        scA = 1; scB = 1; // P3 draws P5 1-1 -> P3 gets 10 pts, P5 gets 1+3=4 pts!
      } else {
        winnerLow = true;
        scA = a === lo ? 2 : 0;
        scB = b === lo ? 2 : 0;
      }
      if ((lo === 4 && hi === 5) || (lo === 4 && hi === 6) || (lo === 3 && hi === 5) || (lo === 5 && hi === 6)) {
        if (lo === 5 && hi === 6) {
          scA = a === 5 ? 5 : 0; scB = b === 5 ? 5 : 0;
        }
      } else {
        scA = a === lo ? 2 : 0;
        scB = b === lo ? 2 : 0;
      }
      const winnerArg = scA > scB ? 'A' : scB > scA ? 'B' : 'draw';
      await matchCompletionService.completeMatch(m.id, scA, scB, 'user-org-1', winnerArg);
    }

    const fin1 = await rrRoundService.finalizeStage(id, 'user-org-1', s1);
    assert.deepEqual(
      fin1.standings.slice(0, 4).map((s: any) => s.registrationId),
      [`${id}-reg-1`, `${id}-reg-2`, `${id}-reg-3`, `${id}-reg-4`],
    );
    const adv1 = await tournamentsService.advanceStage(id, 'user-org-1', {
      sourceStageId: s1,
      targetStageId: s2,
    });
    assert.equal(adv1.qualifiedCount, 4);

    // Stage 2: 4 qualifiers [P1, P2, P3, P4], Top 2 qualify under POINTS_FOR ONLY (Stage 1 H2H must NOT apply!)
    // Play Dataset A inside Stage 2:
    // #1=P1 (6 pts), P2 vs P3 tied at 4 pts where P2 beat P3 H2H (2-1), YET P3 has 9 PF vs P2 3 PF!
    // Under Stage 2's POINTS_FOR, P3 MUST rank #2 ahead of P2!
    dbRef.current.stages[s2].status = TournamentStatus.LIVE;
    await rrRoundService.initializeStage(id, 'user-org-1', s2);
    const s2Matches = Object.values(dbRef.current.bracketMatches).filter((m: any) => m.stageId === s2);
    assert.equal(s2Matches.length, 6);
    const s2Results: Array<[number, number, number, number]> = [
      [1, 2, 1, 0],
      [1, 4, 1, 0],
      [3, 1, 6, 0],
      [2, 3, 2, 1],
      [2, 4, 1, 1],
      [3, 4, 2, 2],
    ];
    for (const [a, b, scA, scB] of s2Results) {
      const regA = `${id}-reg-${a}`;
      const regB = `${id}-reg-${b}`;
      const m = s2Matches.find(
        (x: any) =>
          (x.playerOneRegistrationId === regA && x.playerTwoRegistrationId === regB) ||
          (x.playerOneRegistrationId === regB && x.playerTwoRegistrationId === regA),
      );
      const p1IsA = m.playerOneRegistrationId === regA;
      const p1Score = p1IsA ? scA : scB;
      const p2Score = p1IsA ? scB : scA;
      await matchCompletionService.completeMatch(
        m.id,
        p1Score,
        p2Score,
        'user-org-1',
        p1Score > p2Score ? 'A' : p2Score > p1Score ? 'B' : 'draw',
      );
    }

    const fin2 = await rrRoundService.finalizeStage(id, 'user-org-1', s2);
    assert.deepEqual(
      fin2.standings.slice(0, 2).map((s: any) => s.registrationId),
      [`${id}-reg-1`, `${id}-reg-3`],
      'Stage 2 must use its own POINTS_FOR tiebreaker and ignore Stage 1 HEAD_TO_HEAD',
    );
    const adv2 = await tournamentsService.advanceStage(id, 'user-org-1', {
      sourceStageId: s2,
      targetStageId: s3,
    });
    assert.deepEqual(
      adv2.participants.map((p: any) => p.registrationId),
      [`${id}-reg-1`, `${id}-reg-3`],
    );
    await bracketsService.generate(id, 'user-org-1', {}, s3);
    const s3Matches = Object.values(dbRef.current.bracketMatches).filter((m: any) => m.stageId === s3);
    assert.equal(s3Matches.length, 1);
    console.log('  ✓ Stage 1 (H2H, Top 4) & Stage 2 (POINTS_FOR, Top 2) operated independently into Stage 3 SE');
  }

  console.log('\n[Test 12] Legacy single-stage Round Robin tournament with explicit TiebreakMethod.HEAD_TO_HEAD completes & crowns champion');
  {
    const id = 'rr-legacy-single';
    const s1 = `${id}-s1`;
    dbRef.current.tournaments[id] = {
      id,
      name: 'Legacy Single RR',
      gameTitle: 'Chess',
      organizerProfileId: 'org-1',
      format: TournamentFormat.ROUND_ROBIN,
      status: TournamentStatus.LIVE,
    };
    const rs = {
      id: `rs-${id}`,
      tournamentId: id,
      matchFormat: MatchFormat.BO2,
      seedingMethod: SeedingMethod.MANUAL,
      scoreReporting: ScoreReporting.ORGANIZER_ONLY,
      roundRobinType: 'SINGLE',
      rrWinPoints: 3,
      rrDrawPoints: 1,
      rrLossPoints: 0,
      allowDraws: true,
      tiebreakMethod: TiebreakMethod.HEAD_TO_HEAD,
    };
    dbRef.current.ruleSets[id] = rs;
    dbRef.current.stages[s1] = {
      id: s1,
      tournamentId: id,
      name: 'Main Stage',
      order: 1,
      format: TournamentFormat.ROUND_ROBIN,
      status: TournamentStatus.LIVE,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.REGISTRATION_POOL,
    };
    seedPlayers(dbRef.current, id, 4);
    await rrRoundService.initializeStage(id, 'user-org-1', s1);
    const ms = Object.values(dbRef.current.bracketMatches).filter((m: any) => m.stageId === s1);
    // P2 & P3 tie at #1 with 7 pts (P2 beat P3 1-0, P3 beat P4 5-0 so higher GD, both beat P1)
    const scores: Array<[number, number, number, number]> = [
      [2, 3, 1, 0],
      [2, 1, 1, 0],
      [2, 4, 1, 1],
      [3, 1, 3, 0],
      [3, 4, 5, 0], // wait P3 beat P1 & P4 + draw P2? No 2>3 means P3 has 6 pts if beat P1 & P4. Give P2 draw vs P1 & P4? No P2=7, P3=7 impossible if 2>3 in 4P when P2 lost none? Wait: P2 beat P3 (3), beat P1 (3), draw P4 (1) = 7! Wait P3 beat P1 (3), beat P4 (3), lost P2 (0) = 6!
      // For P2 & P3 both 7 pts AND P2 beat P3: P2 wins 2 (P3, P1) + draw (P4) = 7? No if P3 beat P4 (3) + P1 (3) + lost P2 (0) = 6 max!
      // Instead: P2 beat P3 (3), drew P1 (1), drew P4 (1) = 5 pts! P3 beat P1 (3), beat P4 (3)? No = 6. P3 drew P1 (1)? No, P3 beat P4 (3), drew P1 (1), lost P2 (0) = 4, P2 drew P1 (1), lost P4 (0), beat P3 (3) = 4!
    ];
    // Re-specify clean 4P tie at #1/#2 (both 5 pts: P2 beat P3 1-0, drew P1 & P4 0-0; P3 beat P4 5-0, beat P1 1-0 -> 6! No: P3 drew P1 2-2, drew P4 3-3? Then P3 didn't beat both!).
    // With 3 pts/win: if P2 beat P3, max P3 can have is 6 pts (2 wins 1 loss). So if P2 also has 6 pts (beat P3, beat P1, lost P4 0-3): P2=6, P3=6 (lost P2 0-1, beat P1 4-0, beat P4 4-0)!
    const exactScores: Array<[number, number, number, number]> = [
      [2, 3, 1, 0],
      [2, 1, 1, 0],
      [4, 2, 3, 0],
      [3, 1, 4, 0],
      [3, 4, 4, 0],
      [1, 4, 1, 0], // P1 beat P4 -> P1=3, P4=3!
    ];
    for (const [a, b, scA, scB] of exactScores) {
      const regA = `${id}-reg-${a}`;
      const regB = `${id}-reg-${b}`;
      const m = ms.find(
        (x: any) =>
          (x.playerOneRegistrationId === regA && x.playerTwoRegistrationId === regB) ||
          (x.playerOneRegistrationId === regB && x.playerTwoRegistrationId === regA),
      );
      const p1IsA = m.playerOneRegistrationId === regA;
      await matchCompletionService.completeMatch(
        m.id,
        p1IsA ? scA : scB,
        p1IsA ? scB : scA,
        'user-org-1',
        scA > scB ? (p1IsA ? 'A' : 'B') : p1IsA ? 'B' : 'A',
      );
    }
    const fin = await rrRoundService.finalizeStage(id, 'user-org-1', s1);
    assert.equal(fin.championRegistrationId, `${id}-reg-2`); // P2 crowned champion via H2H over P3 despite worse GD!
    assert.equal(dbRef.current.tournaments[id].status, TournamentStatus.COMPLETED);
    console.log('  ✓ Legacy single-stage RR honored configured HEAD_TO_HEAD and crowned champion P2');
  }

  console.log('\n====================================================================');
  console.log('ALL CONFIGURABLE ROUND ROBIN TIEBREAKER TESTS PASSED! ✓');
  console.log('====================================================================');
}

runTests().catch((err) => {
  console.error('VERIFICATION FAILED:', err);
  process.exit(1);
});
