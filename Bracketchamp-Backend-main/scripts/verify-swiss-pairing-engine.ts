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
  SwissRoundStatus,
  SwissPairingMethod,
} from '@prisma/client';
import { TournamentsService } from '../src/modules/tournaments/tournaments.service';
import { BracketsService } from '../src/modules/brackets/brackets.service';
import { MatchCompletionService } from '../src/modules/brackets/match-completion.service';
import { RoundRobinFixtureService } from '../src/modules/round-robin/round-robin-fixture.service';
import { RoundRobinStandingsService } from '../src/modules/round-robin/round-robin-standings.service';
import { RoundRobinTieBreakerService } from '../src/modules/round-robin/round-robin-tiebreaker.service';
import { RoundRobinValidationService } from '../src/modules/round-robin/round-robin-validation.service';
import { SwissRoundService } from '../src/modules/swiss/swiss-round.service';
import { SwissStandingsService } from '../src/modules/swiss/swiss-standings.service';
import { SwissTieBreakerService } from '../src/modules/swiss/swiss-tiebreaker.service';
import { SwissPairingService } from '../src/modules/swiss/swiss-pairing.service';
import { CacheService } from '../src/modules/cache/cache.service';

interface InMemoryDb {
  organizers: Record<string, any>;
  tournaments: Record<string, any>;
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
          tOut.ruleSet = Object.values(db.ruleSets).find((rs: any) => rs.tournamentId === t.id) || null;
        }
        if (include.tournament?.include?.organizerProfile) {
          tOut.organizerProfile = db.organizers[t.organizerProfileId] || null;
        }
        if (include.tournament?.include?.stages) {
          tOut.stages = Object.values(db.stages)
            .filter((st: any) => st.tournamentId === t.id)
            .sort((a: any, b: any) => a.order - b.order);
        }
        out.tournament = tOut;
      }
    }
    return out;
  };

  const enrichTournament = (t: any, include: any, db: InMemoryDb) => {
    const out = { ...t };
    if (include?.organizerProfile) out.organizerProfile = db.organizers[t.organizerProfileId] || null;
    if (include?.ruleSet) out.ruleSet = Object.values(db.ruleSets).find((rs: any) => rs.tournamentId === t.id) || null;
    if (include?.metadata) out.metadata = Object.values(db.metadata).find((m: any) => m.tournamentId === t.id) || null;
    if (include?.stages) {
      const stageInclude = typeof include.stages === 'object' ? include.stages.include : undefined;
      out.stages = Object.values(db.stages)
        .filter((s: any) => s.tournamentId === t.id)
        .sort((a: any, b: any) => a.order - b.order)
        .map((s: any) => enrichStage(s, stageInclude, db));
    }
    if (include?.registrations) {
      out.registrations = Object.values(db.registrations).filter((r: any) => r.tournamentId === t.id);
    }
    return out;
  };

  const buildClient = (db: InMemoryDb): any => ({
    $transaction: async (fn: (tx: any) => Promise<any>) => {
      const snapshot = clone(db);
      const txClient = buildClient(snapshot);
      const res = await fn(txClient);
      for (const k of Object.keys(db) as (keyof InMemoryDb)[]) {
        (db as any)[k] = (snapshot as any)[k];
      }
      return res;
    },
    tournament: {
      findUnique: async ({ where, include }: any) => {
        const found = where?.id
          ? db.tournaments[where.id]
          : Object.values(db.tournaments).find((t: any) => matchesWhere(t, where));
        return found ? clone(enrichTournament(found, include, db)) : null;
      },
      update: async ({ where, data }: any) => {
        const t = db.tournaments[where.id];
        Object.assign(t, data);
        return clone(t);
      },
    },
    organizerProfile: {
      findUnique: async ({ where }: any) => {
        const found = db.organizers[where.id];
        return found ? clone(found) : null;
      },
    },
    tournamentStage: {
      findUnique: async ({ where, include }: any) => {
        const found = db.stages[where.id];
        return found ? clone(enrichStage(found, include, db)) : null;
      },
      findFirst: async ({ where, include }: any) => {
        const found = Object.values(db.stages).find((s: any) => matchesWhere(s, where));
        return found ? clone(enrichStage(found, include, db)) : null;
      },
      findMany: async ({ where, orderBy, include }: any) => {
        let rows = Object.values(db.stages).filter((s: any) => matchesWhere(s, where));
        if (orderBy?.order) {
          rows.sort((a: any, b: any) => (orderBy.order === 'desc' ? b.order - a.order : a.order - b.order));
        }
        return rows.map((s: any) => clone(enrichStage(s, include, db)));
      },
      create: async ({ data }: any) => {
        const id = data.id || `stage-${randomUUID()}`;
        const row = { id, ...data };
        db.stages[id] = row;
        return clone(row);
      },
      update: async ({ where, data }: any) => {
        const row = db.stages[where.id];
        Object.assign(row, data);
        return clone(row);
      },
    },
    tournamentStageParticipant: {
      findMany: async ({ where, include, orderBy }: any) => {
        let rows = Object.values(db.stageParticipants).filter((sp: any) => matchesWhere(sp, where));
        if (Array.isArray(orderBy)) {
          rows.sort((a: any, b: any) => {
            for (const o of orderBy) {
              if (o.seed) {
                const sa = a.seed ?? Infinity;
                const sb = b.seed ?? Infinity;
                if (sa !== sb) return sa - sb;
              }
              if (o.sourceRank) {
                const ra = a.sourceRank ?? Infinity;
                const rb = b.sourceRank ?? Infinity;
                if (ra !== rb) return ra - rb;
              }
            }
            return 0;
          });
        }
        return rows.map((sp: any) => {
          const out = { ...sp };
          if (include?.registration) {
            out.registration = db.registrations[sp.registrationId]
              ? clone(db.registrations[sp.registrationId])
              : null;
          }
          return clone(out);
        });
      },
      create: async ({ data }: any) => {
        const id = data.id || `sp-${randomUUID()}`;
        const row = { id, createdAt: new Date(), updatedAt: new Date(), ...data };
        db.stageParticipants[id] = row;
        return clone(row);
      },
      upsert: async ({ where, update, create }: any) => {
        const key = where?.stageId_registrationId;
        const existing: any = Object.values(db.stageParticipants).find(
          (sp: any) => sp.stageId === key.stageId && sp.registrationId === key.registrationId,
        );
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return clone(existing);
        }
        const id = create.id || `sp-${randomUUID()}`;
        const created = { id, createdAt: new Date(), updatedAt: new Date(), ...create };
        db.stageParticipants[id] = created;
        return clone(created);
      },
      createMany: async ({ data }: any) => {
        let count = 0;
        for (const item of data) {
          const dup = Object.values(db.stageParticipants).find(
            (sp: any) => sp.stageId === item.stageId && sp.registrationId === item.registrationId,
          );
          if (dup) continue;
          const id = item.id || `sp-${randomUUID()}`;
          db.stageParticipants[id] = { id, createdAt: new Date(), updatedAt: new Date(), ...item };
          count++;
        }
        return { count };
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [k, v] of Object.entries(db.stageParticipants)) {
          if (matchesWhere(v, where)) {
            delete db.stageParticipants[k];
            count++;
          }
        }
        return { count };
      },
    },
    registration: {
      findUnique: async ({ where }: any) => {
        const found = db.registrations[where.id];
        return found ? clone(found) : null;
      },
      findMany: async ({ where }: any) => {
        const rows = Object.values(db.registrations).filter((r: any) => matchesWhere(r, where));
        return rows.map((r: any) => clone(r));
      },
      count: async ({ where }: any) =>
        Object.values(db.registrations).filter((r: any) => matchesWhere(r, where)).length,
    },
    tournamentGroup: {
      findMany: async () => [],
      findFirst: async () => null,
      count: async () => 0,
      deleteMany: async () => ({ count: 0 }),
    },
    roundRobinStanding: {
      findMany: async () => [],
      deleteMany: async () => ({ count: 0 }),
    },
    roundRobinRound: {
      findMany: async () => [],
      deleteMany: async () => ({ count: 0 }),
    },
    swissRound: {
      findUnique: async ({ where, include }: any) => {
        let found: any = null;
        if (where?.id) {
          found = db.swissRounds[where.id];
        } else if (where?.stageId_roundNumber) {
          found = Object.values(db.swissRounds).find(
            (r: any) =>
              r.stageId === where.stageId_roundNumber.stageId &&
              r.roundNumber === where.stageId_roundNumber.roundNumber,
          );
        }
        if (!found) return null;
        const out: any = { ...found };
        if (include?.stage) out.stage = enrichStage(db.stages[found.stageId], include.stage.include, db);
        return clone(out);
      },
      findMany: async ({ where, orderBy, include }: any) => {
        let rows = Object.values(db.swissRounds).filter((r: any) => matchesWhere(r, where));
        if (orderBy?.roundNumber) {
          rows.sort((a: any, b: any) =>
            orderBy.roundNumber === 'desc' ? b.roundNumber - a.roundNumber : a.roundNumber - b.roundNumber,
          );
        }
        return rows.map((r: any) => {
          const out: any = { ...r };
          if (include?.matches) {
            out.matches = Object.values(db.bracketMatches)
              .filter((m: any) => m.swissRoundId === r.id)
              .map((m: any) => clone(m));
          }
          return clone(out);
        });
      },
      create: async ({ data }: any) => {
        const dup = Object.values(db.swissRounds).find(
          (r: any) => r.stageId === data.stageId && r.roundNumber === data.roundNumber,
        );
        if (dup) {
          const err: any = new Error('Unique constraint failed on (stageId, roundNumber)');
          err.code = 'P2002';
          throw err;
        }
        const id = data.id || `sr-${randomUUID()}`;
        const row = { id, ...data };
        db.swissRounds[id] = row;
        return clone(row);
      },
      update: async ({ where, data }: any) => {
        const row = db.swissRounds[where.id];
        Object.assign(row, data);
        return clone(row);
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [k, v] of Object.entries(db.swissRounds)) {
          if (matchesWhere(v, where)) {
            delete db.swissRounds[k];
            count++;
          }
        }
        return { count };
      },
    },
    swissStanding: {
      findUnique: async ({ where }: any) => {
        if (where?.id) return db.swissStandings[where.id] ? clone(db.swissStandings[where.id]) : null;
        if (where?.stageId_registrationId) {
          const found = Object.values(db.swissStandings).find(
            (s: any) =>
              s.stageId === where.stageId_registrationId.stageId &&
              s.registrationId === where.stageId_registrationId.registrationId,
          );
          return found ? clone(found) : null;
        }
        return null;
      },
      findMany: async ({ where, include, orderBy }: any) => {
        let rows = Object.values(db.swissStandings).filter((s: any) => matchesWhere(s, where));
        if (Array.isArray(orderBy)) {
          rows.sort((a: any, b: any) => {
            for (const o of orderBy) {
              if (o.points) {
                const diff = o.points === 'desc' ? b.points - a.points : a.points - b.points;
                if (diff !== 0) return diff;
              }
              if (o.wins) {
                const diff = o.wins === 'desc' ? b.wins - a.wins : a.wins - b.wins;
                if (diff !== 0) return diff;
              }
              if (o.currentRank) {
                const diff =
                  o.currentRank === 'desc'
                    ? b.currentRank - a.currentRank
                    : a.currentRank - b.currentRank;
                if (diff !== 0) return diff;
              }
            }
            return 0;
          });
        }
        return rows.map((s: any) => {
          const out: any = { ...s };
          if (include?.registration) {
            out.registration = db.registrations[s.registrationId]
              ? clone(db.registrations[s.registrationId])
              : null;
          }
          return clone(out);
        });
      },
      count: async ({ where }: any) =>
        Object.values(db.swissStandings).filter((s: any) => matchesWhere(s, where)).length,
      create: async ({ data }: any) => {
        const id = data.id || `ss-${randomUUID()}`;
        const row = {
          id,
          buchholz: 0,
          medianBuchholz: 0,
          sonnebornBerger: 0,
          ...data,
        };
        db.swissStandings[id] = row;
        return clone(row);
      },
      update: async ({ where, data }: any) => {
        const row = db.swissStandings[where.id];
        Object.assign(row, data);
        return clone(row);
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [k, v] of Object.entries(db.swissStandings)) {
          if (matchesWhere(v, where)) {
            delete db.swissStandings[k];
            count++;
          }
        }
        return { count };
      },
    },
    pairingHistory: {
      findFirst: async ({ where }: any) => {
        const found = Object.values(db.pairingHistory).find((p: any) => matchesWhere(p, where));
        return found ? clone(found) : null;
      },
      findMany: async ({ where }: any) => {
        const rows = Object.values(db.pairingHistory).filter((p: any) => matchesWhere(p, where));
        return rows.map((p: any) => clone(p));
      },
      count: async ({ where }: any) =>
        Object.values(db.pairingHistory).filter((p: any) => matchesWhere(p, where)).length,
      create: async ({ data }: any) => {
        const id = data.id || `ph-${randomUUID()}`;
        const row = {
          id,
          standingsProcessedAt: null,
          isBye: false,
          winnerId: null,
          ...data,
        };
        db.pairingHistory[id] = row;
        return clone(row);
      },
      update: async ({ where, data }: any) => {
        const row = db.pairingHistory[where.id];
        Object.assign(row, data);
        return clone(row);
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [k, v] of Object.entries(db.pairingHistory)) {
          if (matchesWhere(v, where)) {
            delete db.pairingHistory[k];
            count++;
          }
        }
        return { count };
      },
    },
    bracket: {
      findFirst: async ({ where, include }: any) => {
        const found = Object.values(db.brackets).find((b: any) => matchesWhere(b, where));
        if (!found) return null;
        const out: any = { ...found };
        if (include?.matches) {
          out.matches = Object.values(db.bracketMatches)
            .filter((m: any) => m.bracketId === found.id)
            .sort((a: any, b: any) => a.round - b.round || a.matchNumber - b.matchNumber);
        }
        return clone(out);
      },
      findUnique: async ({ where, include }: any) => {
        const found = db.brackets[where.id];
        if (!found) return null;
        const out: any = { ...found };
        if (include?.matches) {
          out.matches = Object.values(db.bracketMatches)
            .filter((m: any) => m.bracketId === found.id)
            .sort((a: any, b: any) => a.round - b.round || a.matchNumber - b.matchNumber);
        }
        return clone(out);
      },
      findMany: async ({ where, include }: any) => {
        const rows = Object.values(db.brackets).filter((b: any) => matchesWhere(b, where));
        return rows.map((b: any) => {
          const out: any = { ...b };
          if (include?.matches) {
            out.matches = Object.values(db.bracketMatches)
              .filter((m: any) => m.bracketId === b.id)
              .sort((a: any, b2: any) => a.round - b2.round || a.matchNumber - b2.matchNumber);
          }
          return clone(out);
        });
      },
      create: async ({ data }: any) => {
        const id = data.id || `br-${randomUUID()}`;
        const row = { id, ...data };
        db.brackets[id] = row;
        return clone(row);
      },
      update: async ({ where, data }: any) => {
        const row = db.brackets[where.id];
        Object.assign(row, data);
        return clone(row);
      },
      count: async ({ where }: any) =>
        Object.values(db.brackets).filter((b: any) => matchesWhere(b, where)).length,
    },
    bracketMatch: {
      findUnique: async ({ where, include }: any) => {
        const m = db.bracketMatches[where.id];
        if (!m) return null;
        const out: any = { ...m };
        if (include?.swissRound && m.swissRoundId) {
          const sr = db.swissRounds[m.swissRoundId];
          out.swissRound = sr
            ? {
                ...sr,
                stage: enrichStage(db.stages[sr.stageId], include.swissRound.include?.stage?.include, db),
              }
            : null;
        }
        if (include?.stage && m.stageId) {
          out.stage = enrichStage(db.stages[m.stageId], include.stage.include, db);
        }
        if (include?.bracket && m.bracketId) {
          const b = db.brackets[m.bracketId];
          out.bracket = b
            ? {
                ...b,
                tournament: include.bracket.include?.tournament
                  ? enrichTournament(db.tournaments[b.tournamentId], include.bracket.include.tournament.include, db)
                  : undefined,
              }
            : null;
        }
        return clone(out);
      },
      findMany: async ({ where }: any) => {
        const matchesMatchWhere = (m: any, clause: any): boolean => {
          if (!clause) return true;
          for (const [k, v] of Object.entries(clause)) {
            if (k === 'OR' && Array.isArray(v)) {
              if (!v.some((sub) => matchesMatchWhere(m, sub))) return false;
              continue;
            }
            if (k === 'swissRound' && v && typeof v === 'object') {
              const sr = db.swissRounds[m.swissRoundId];
              if (!sr || !matchesWhere(sr, v)) return false;
              continue;
            }
            if (k === 'bracket' && v && typeof v === 'object') {
              const br = db.brackets[m.bracketId];
              if (!br || !matchesWhere(br, v)) return false;
              continue;
            }
            if (!matchesWhere({ [k]: m[k] }, { [k]: v })) return false;
          }
          return true;
        };
        const rows = Object.values(db.bracketMatches)
          .filter((m: any) => matchesMatchWhere(m, where))
          .sort((a: any, b: any) => a.round - b.round || a.matchNumber - b.matchNumber);
        return rows.map((m: any) => clone(m));
      },
      count: async ({ where }: any) =>
        Object.values(db.bracketMatches).filter((m: any) => matchesWhere(m, where)).length,
      create: async ({ data }: any) => {
        const id = data.id || `m-${randomUUID()}`;
        const row = { id, isBye: false, outcomeType: 'NORMAL', ...data };
        db.bracketMatches[id] = row;
        return clone(row);
      },
      createMany: async ({ data }: any) => {
        for (const item of data) {
          const id = item.id || `m-${randomUUID()}`;
          db.bracketMatches[id] = { id, isBye: false, outcomeType: 'NORMAL', ...item };
        }
        return { count: data.length };
      },
      update: async ({ where, data }: any) => {
        const row = db.bracketMatches[where.id];
        Object.assign(row, data);
        return clone(row);
      },
    },
    matchScoreSubmission: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    matchDispute: {
      findFirst: async () => null,
      updateMany: async () => ({ count: 0 }),
    },
  });

  return buildClient(dbRef.current);
}

function createRegs(
  db: InMemoryDb,
  tournamentId: string,
  count: number,
  prefix = 'p',
): any[] {
  const regs: any[] = [];
  for (let i = 1; i <= count; i++) {
    const id = `${prefix}-${String(i).padStart(2, '0')}`;
    const reg = {
      id,
      tournamentId,
      status: RegistrationStatus.APPROVED,
      seed: i,
      createdAt: new Date(1700000000000 + i * 1000),
      playerProfile: {
        id: `pp-${id}`,
        userId: `user-${id}`,
        displayName: `Player ${String(i).padStart(2, '0')}`,
        isVerified: false,
      },
    };
    db.registrations[id] = reg;
    regs.push(reg);
  }
  return regs;
}

function createServices(dbRef: { current: InMemoryDb }) {
  const prisma = createPrismaAdapter(dbRef);
  const cacheMap = new Map<string, any>();
  const cacheManager: any = {
    get: async (k: string) => cacheMap.get(k),
    set: async (k: string, v: any) => cacheMap.set(k, v),
    del: async (k: string) => cacheMap.delete(k),
    store: { keys: async () => Array.from(cacheMap.keys()) },
  };
  const cacheService = new CacheService(cacheManager);
  const configService: any = { get: (_k: string, d?: any) => d };
  const auditLogsService: any = {
    recordLog: async (...args: any[]) => {
      dbRef.current.auditLogs.push(args);
    },
  };
  const webhooksService: any = { triggerEvent: async () => {} };

  const validationService = new RoundRobinValidationService(prisma);
  const rrTieBreakerService = new RoundRobinTieBreakerService();
  const fixtureService = new RoundRobinFixtureService(prisma, validationService);
  const rrStandingsService = new RoundRobinStandingsService(
    prisma,
    validationService,
    rrTieBreakerService,
    cacheService,
    configService,
  );
  const swissTieBreakerService = new SwissTieBreakerService(prisma);
  const swissStandingsService = new SwissStandingsService(prisma, swissTieBreakerService);
  const swissPairingService = new SwissPairingService(prisma);
  const swissRoundService = new SwissRoundService(
    prisma,
    swissStandingsService,
    swissTieBreakerService,
    cacheService,
    configService,
    swissPairingService,
  );
  const bracketsService = new BracketsService(prisma, cacheService, configService);
  const tournamentsService = new TournamentsService(
    prisma,
    fixtureService,
    rrStandingsService,
    bracketsService,
    auditLogsService,
    webhooksService,
    cacheService,
    configService,
    undefined,
    rrTieBreakerService,
  );
  const dummyNotificationsService: any = {
    notify: async () => {},
    create: async () => {},
    sendNotification: async () => {},
  };
  const matchCompletionService = new MatchCompletionService(
    prisma,
    swissStandingsService,
    rrStandingsService,
    dummyNotificationsService,
    auditLogsService,
    cacheService,
  );

  return {
    prisma,
    cacheService,
    swissTieBreakerService,
    swissStandingsService,
    swissPairingService,
    swissRoundService,
    bracketsService,
    tournamentsService,
    matchCompletionService,
  };
}

function getSeedNum(regId: string): number {
  const m = regId.match(/(\d+)$/);
  return m ? Number(m[1]) : 999;
}

function canonicalPair(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

async function completeRound(
  dbRef: { current: InMemoryDb },
  matchCompletionService: MatchCompletionService,
  roundId: string,
  stageId: string,
  decider?: (m: any) => 'A' | 'B' | 'draw',
) {
  const matches = Object.values(dbRef.current.bracketMatches)
    .filter((m: any) => m.swissRoundId === roundId)
    .sort((a: any, b: any) => a.matchNumber - b.matchNumber);

  for (const m of matches) {
    if (m.status === MatchStatus.COMPLETED || m.status === MatchStatus.BYE) continue;
    const winScore = m.matchFormat === MatchFormat.BO2 ? 2 : 1;
    let choice: 'A' | 'B' | 'draw' = decider ? decider(m) : getSeedNum(m.playerOneRegistrationId) < getSeedNum(m.playerTwoRegistrationId) ? 'A' : 'B';
    if (choice === 'draw') {
      await matchCompletionService.completeMatch(m.id, 1, 1, 'user-org-1', 'draw', undefined, undefined, undefined, stageId);
    } else if (choice === 'A') {
      await matchCompletionService.completeMatch(m.id, winScore, 0, 'user-org-1', 'A', undefined, undefined, undefined, stageId);
    } else {
      await matchCompletionService.completeMatch(m.id, 0, winScore, 'user-org-1', 'B', undefined, undefined, undefined, stageId);
    }
  }
}

function setupSingleSwissTournament(
  db: InMemoryDb,
  opts: {
    tournamentId: string;
    playerCount: number;
    swissRounds: number;
    allowDraws?: boolean;
    allowRematches?: boolean;
    pairingMethod?: SwissPairingMethod;
    byePlacement?: ByePlacement;
    winPts?: number;
    drawPts?: number;
    lossPts?: number;
    byePts?: number;
    prefix?: string;
  },
) {
  const {
    tournamentId,
    playerCount,
    swissRounds,
    allowDraws = false,
    allowRematches = false,
    pairingMethod = SwissPairingMethod.DUTCH,
    byePlacement = ByePlacement.BOTTOM_SEED,
    winPts = 1.0,
    drawPts = 0.5,
    lossPts = 0.0,
    byePts = 1.0,
    prefix = `${tournamentId}-p`,
  } = opts;
  const stageId = `${tournamentId}-s1`;

  db.tournaments[tournamentId] = {
    id: tournamentId,
    name: `Swiss ${tournamentId}`,
    format: TournamentFormat.SWISS,
    status: TournamentStatus.REGISTRATION_CLOSED,
    organizerProfileId: 'org-1',
    championRegistrationId: null,
  };
  const ruleSet = {
    id: `rs-${tournamentId}`,
    tournamentId,
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.MANUAL,
    scoreReporting: ScoreReporting.ORGANIZER_ONLY,
    byePlacement,
    allowDraws,
    allowRematches,
    swissRounds,
    swissWinPoints: winPts,
    swissDrawPoints: drawPts,
    swissLossPoints: lossPts,
    swissByePoints: byePts,
    swissPairingMethod: pairingMethod,
  };
  db.ruleSets[tournamentId] = ruleSet;
  db.stages[stageId] = {
    id: stageId,
    tournamentId,
    name: 'Swiss Stage',
    order: 1,
    format: TournamentFormat.SWISS,
    status: TournamentStatus.DRAFT,
    configStatus: StageConfigStatus.CONFIGURED,
    participantSource: StageParticipantSource.TOURNAMENT_REGISTRATIONS,
  };
  db.stageRuleSets[stageId] = { ...ruleSet, id: `srs-${stageId}`, stageId };
  const regs = createRegs(db, tournamentId, playerCount, prefix);
  return { stageId, regs };
}

async function runTests() {
  console.log('================================================================');
  console.log('STARTING COMPLETE SWISS PAIRING ENGINE VERIFICATION');
  console.log('================================================================');

  // ---------------------------------------------------------------------------
  // TEST 1: 8-player Dutch Swiss across 3 rounds — Winners vs Winners (Top Half vs Bottom Half),
  // Losers vs Losers, Zero Rematches, Score Separation & Final Standings
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 1] 8-player Dutch Swiss across 3 rounds (Top-Half vs Bottom-Half + zero rematches)');
  {
    const dbRef = { current: createDb() };
    const {
      swissRoundService,
      swissStandingsService,
      matchCompletionService,
    } = createServices(dbRef);
    const tid = 't-8p-dutch';
    const { stageId } = setupSingleSwissTournament(dbRef.current, {
      tournamentId: tid,
      playerCount: 8,
      swissRounds: 3,
      pairingMethod: SwissPairingMethod.DUTCH,
      prefix: 'd8',
    });

    const seenPairs = new Set<string>();

    // Round 1: Top Half [1,2,3,4] vs Bottom Half [5,6,7,8]
    const r1 = await swissRoundService.generateRoundOne(tid, 'user-org-1', stageId);
    assert.equal(r1.matches.length, 4);
    assert.equal(r1.bye, null);
    const r1Pairs = r1.matches.map((m: any) => [m.playerOneRegistrationId, m.playerTwoRegistrationId]);
    assert.deepEqual(
      r1Pairs,
      [
        ['d8-01', 'd8-05'],
        ['d8-02', 'd8-06'],
        ['d8-03', 'd8-07'],
        ['d8-04', 'd8-08'],
      ],
      'Round 1 must pair Top Half vs Bottom Half (1v5, 2v6, 3v7, 4v8)',
    );
    for (const [a, b] of r1Pairs) seenPairs.add(canonicalPair(a, b));

    // Top seeds 1,2,3,4 win -> 1.0 pt; 5,6,7,8 lose -> 0.0 pt
    await completeRound(dbRef, matchCompletionService, r1.swissRound.id, stageId, () => 'A');

    // Round 2: Winners [1,2,3,4] (1.0 pt) -> DUTCH pairs 1v3 & 2v4 (NOT 1v2!)
    //          Losers  [5,6,7,8] (0.0 pt) -> DUTCH pairs 5v7 & 6v8 (NOT 5v6!)
    const r2 = await swissRoundService.generateNextRound(tid, 'user-org-1', stageId);
    assert.equal(r2.matches.length, 4);
    const r2Pairs = r2.matches.map((m: any) => [m.playerOneRegistrationId, m.playerTwoRegistrationId]);
    assert.deepEqual(
      r2Pairs,
      [
        ['d8-01', 'd8-03'],
        ['d8-02', 'd8-04'],
        ['d8-05', 'd8-07'],
        ['d8-06', 'd8-08'],
      ],
      'Round 2 Dutch pairing must pair 1v3, 2v4 among winners and 5v7, 6v8 among losers',
    );
    for (const [a, b] of r2Pairs) {
      const key = canonicalPair(a, b);
      assert.ok(!seenPairs.has(key), `Round 2 must not repeat ${key}`);
      seenPairs.add(key);
    }

    // Complete Round 2: 1 beats 3, 2 beats 4, 5 beats 7, 6 beats 8
    await completeRound(dbRef, matchCompletionService, r2.swissRound.id, stageId, () => 'A');

    // Round 3:
    //  2.0 pts: [1, 2] -> 1v2 (top winners meet!)
    //  1.0 pts: [3, 4, 5, 6] -> Top Half [3, 4] vs Bottom Half [5, 6] -> 3v5, 4v6
    //  0.0 pts: [7, 8] -> 7v8
    const r3 = await swissRoundService.generateNextRound(tid, 'user-org-1', stageId);
    assert.equal(r3.matches.length, 4);
    const r3Pairs = r3.matches.map((m: any) => [m.playerOneRegistrationId, m.playerTwoRegistrationId]);
    // Verify score separation: 1v2 in 2.0 bracket, 7v8 in 0.0 bracket, 1.0 bracket strictly separated
    const pair0 = r3Pairs[0];
    assert.deepEqual(pair0.sort(), ['d8-01', 'd8-02'], 'Undefeated 2.0 leaders must face each other in Round 3');
    const lastPair = r3Pairs[r3Pairs.length - 1];
    assert.deepEqual(lastPair.sort(), ['d8-07', 'd8-08'], '0.0 group must face each other in Round 3');
    const midIds = [...r3Pairs[1], ...r3Pairs[2]].sort();
    assert.deepEqual(midIds, ['d8-03', 'd8-04', 'd8-05', 'd8-06'], '1.0 group must pair within 1.0 bracket');
    for (const [a, b] of r3Pairs) {
      const key = canonicalPair(a, b);
      assert.ok(!seenPairs.has(key), `Round 3 must not repeat ${key}`);
      seenPairs.add(key);
    }

    await completeRound(dbRef, matchCompletionService, r3.swissRound.id, stageId, (m) =>
      getSeedNum(m.playerOneRegistrationId) < getSeedNum(m.playerTwoRegistrationId) ? 'A' : 'B',
    );
    const fin = await swissRoundService.finalizeStage(tid, 'user-org-1', stageId);
    assert.equal(fin.standings[0].registrationId, 'd8-01');
    assert.equal(fin.standings[0].points, 3);
    assert.equal(fin.championRegistrationId, 'd8-01');
    assert.equal(dbRef.current.tournaments[tid].status, TournamentStatus.COMPLETED);

    // Also verify SwissStandings tiebreakers & rank consistency
    const storedStandings = await swissRoundService.getStandings(tid, stageId);
    assert.equal(storedStandings[0].currentRank, 1);
    assert.ok(storedStandings[0].buchholz > 0, 'Buchholz must be calculated for champion');
    console.log('  ✓ 8-player 3-round Dutch Swiss: exact Top-Half vs Bottom-Half brackets, score separation & zero rematches');
  }

  // ---------------------------------------------------------------------------
  // TEST 2: Tiebreaker Ordering Governs Within Score Group + Rematch Avoidance & Floaters
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 2] Tiebreaker ordering inside score groups & rematch-avoidance floater backtracking');
  {
    const dbRef = { current: createDb() };
    const { swissPairingService } = createServices(dbRef);

    // 4 tied players at 1.0 pt where Buchholz distinguishes them (opposite order to seed!):
    // If compareStandings ignored tiebreakers, A (seed 1, BH=0.5) & B (seed 2, BH=1.0) would sit top half.
    // With tiebreakers, C (BH=3.0) > D (BH=2.0) > B (BH=1.0) > A (BH=0.5) -> C pairs B and D pairs A!
    const standings = [
      { registrationId: 'pA', points: 1, wins: 1, buchholz: 0.5, medianBuchholz: 0.5, sonnebornBerger: 0.5, registration: { id: 'pA', seed: 1 } },
      { registrationId: 'pB', points: 1, wins: 1, buchholz: 1.0, medianBuchholz: 1.0, sonnebornBerger: 1.0, registration: { id: 'pB', seed: 2 } },
      { registrationId: 'pC', points: 1, wins: 1, buchholz: 3.0, medianBuchholz: 3.0, sonnebornBerger: 3.0, registration: { id: 'pC', seed: 3 } },
      { registrationId: 'pD', points: 1, wins: 1, buchholz: 2.0, medianBuchholz: 2.0, sonnebornBerger: 2.0, registration: { id: 'pD', seed: 4 } },
    ];
    const res = swissPairingService.computeNextRoundPairings(standings, [], {
      pairingMethod: SwissPairingMethod.DUTCH,
      allowRematches: false,
    });
    assert.deepEqual(
      res.pairings.map(([x, y]) => [x.registrationId, y.registrationId]),
      [
        ['pC', 'pB'],
        ['pD', 'pA'],
      ],
      'Score group ordering must respect Buchholz tiebreakers before seed',
    );

    // Rematch trap requiring floater backtracking:
    // Score 2.0 has 2 players [X1, X2] who ALREADY played each other;
    // Score 1.0 has 4 players [Y1, Y2, Y3, Y4] where X1 played Y1, and X2 played Y2.
    // Rematch-free pairing MUST float X1 & X2 into Score 1.0 (numFloaters = 2) and pair X1 vs Y2/Y3/Y4, X2 vs Y1/Y3/Y4!
    const trapStandings = [
      { registrationId: 'X1', points: 2, wins: 2, buchholz: 4, medianBuchholz: 2, sonnebornBerger: 4, registration: { id: 'X1', seed: 1 } },
      { registrationId: 'X2', points: 2, wins: 2, buchholz: 3, medianBuchholz: 2, sonnebornBerger: 3, registration: { id: 'X2', seed: 2 } },
      { registrationId: 'Y1', points: 1, wins: 1, buchholz: 3, medianBuchholz: 1, sonnebornBerger: 1, registration: { id: 'Y1', seed: 3 } },
      { registrationId: 'Y2', points: 1, wins: 1, buchholz: 2, medianBuchholz: 1, sonnebornBerger: 1, registration: { id: 'Y2', seed: 4 } },
      { registrationId: 'Y3', points: 1, wins: 1, buchholz: 1, medianBuchholz: 1, sonnebornBerger: 1, registration: { id: 'Y3', seed: 5 } },
      { registrationId: 'Y4', points: 1, wins: 1, buchholz: 0, medianBuchholz: 1, sonnebornBerger: 0, registration: { id: 'Y4', seed: 6 } },
    ];
    const histories = [
      { playerOneId: 'X1', playerTwoId: 'X2', isBye: false },
      { playerOneId: 'X1', playerTwoId: 'Y1', isBye: false },
      { playerOneId: 'X2', playerTwoId: 'Y2', isBye: false },
    ];
    const trapRes = swissPairingService.computeNextRoundPairings(trapStandings, histories, {
      pairingMethod: SwissPairingMethod.DUTCH,
      allowRematches: false,
    });
    assert.equal(trapRes.pairings.length, 3);
    assert.equal(trapRes.usedRematchFallback, false);
    const historySet = new Set(histories.map((h) => canonicalPair(h.playerOneId, h.playerTwoId)));
    for (const [p1, p2] of trapRes.pairings) {
      assert.ok(
        !historySet.has(canonicalPair(p1.registrationId, p2.registrationId)),
        `Floater backtracking must avoid rematch (${p1.registrationId} vs ${p2.registrationId})`,
      );
    }

    // Complete-graph exhaustion: 4 players, 3 rounds completed (everyone played everyone else):
    // allowRematches: false must reject; allowRematches: true must cleanly fall back with minimum rematches.
    const k4Standings = trapStandings.slice(0, 4);
    const k4Histories = [
      { playerOneId: 'X1', playerTwoId: 'X2', isBye: false },
      { playerOneId: 'X1', playerTwoId: 'Y1', isBye: false },
      { playerOneId: 'X1', playerTwoId: 'Y2', isBye: false },
      { playerOneId: 'X2', playerTwoId: 'Y1', isBye: false },
      { playerOneId: 'X2', playerTwoId: 'Y2', isBye: false },
      { playerOneId: 'Y1', playerTwoId: 'Y2', isBye: false },
    ];
    assert.throws(
      () =>
        swissPairingService.computeNextRoundPairings(k4Standings, k4Histories, {
          pairingMethod: SwissPairingMethod.DUTCH,
          allowRematches: false,
        }),
      /without rematches/,
    );
    const fallbackRes = swissPairingService.computeNextRoundPairings(k4Standings, k4Histories, {
      pairingMethod: SwissPairingMethod.DUTCH,
      allowRematches: true,
    });
    assert.equal(fallbackRes.pairings.length, 2);
    assert.equal(fallbackRes.usedRematchFallback, true);
    console.log('  ✓ Tiebreaker ordering, floater backtracking, rematch rejection & allowRematches fallback verified');
  }

  // ---------------------------------------------------------------------------
  // TEST 3: Odd Participant Counts (5 & 7 players) — BYE Handling & No Repeated BYEs
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 3] Odd participant counts (5 players / 3 rounds & 7 players / 4 rounds) with non-repeated BYEs');
  {
    const dbRef = { current: createDb() };
    const { swissRoundService, matchCompletionService, swissPairingService } = createServices(dbRef);
    const tid = 't-odd-7p';
    const { stageId } = setupSingleSwissTournament(dbRef.current, {
      tournamentId: tid,
      playerCount: 7,
      swissRounds: 4,
      byePlacement: ByePlacement.BOTTOM_SEED,
      prefix: 'o7',
    });

    const byeRecipients: string[] = [];
    const r1 = await swissRoundService.generateRoundOne(tid, 'user-org-1', stageId);
    assert.equal(r1.matches.length, 3);
    assert.ok(r1.bye?.participantId, 'Round 1 must assign 1 BYE for 7 players');
    assert.equal(r1.bye.participantId, 'o7-07', 'BOTTOM_SEED BYE must go to seed 7 in Round 1');
    byeRecipients.push(r1.bye.participantId);
    await completeRound(dbRef, matchCompletionService, r1.swissRound.id, stageId);

    for (let round = 2; round <= 4; round++) {
      const rn = await swissRoundService.generateNextRound(tid, 'user-org-1', stageId);
      assert.equal(rn.matches.length, 3);
      assert.ok(rn.bye?.participantId, `Round ${round} must assign 1 BYE`);
      assert.ok(
        !byeRecipients.includes(rn.bye.participantId),
        `Player ${rn.bye.participantId} must NOT receive a repeated BYE across ${round} rounds`,
      );
      byeRecipients.push(rn.bye.participantId);
      await completeRound(dbRef, matchCompletionService, rn.swissRound.id, stageId);
    }

    assert.equal(new Set(byeRecipients).size, 4, 'All 4 BYEs across 4 rounds must go to distinct players');
    const fin = await swissRoundService.finalizeStage(tid, 'user-org-1', stageId);
    assert.equal(fin.standings.length, 7);

    // Also test BYE Feasibility Backtracking:
    // 5 players [A, B, C, D, E] sorted rank 1..5, NONE have received a BYE except E already had 0?
    // Suppose only E can't play anyone? Better: A has already played B & C, B has played A & C, D has played B.
    //Wait: if E (rank 5) gets BYE, remaining is [A, B, C, D]: A already played B & C -> remaining unplayed for A is only D.
    // Suppose B already played C AND D -> in [A,B,C,D], B has played A, C, and D -> B has NO valid partner if E gets BYE!
    // Giving BYE to B (second lowest eligible? wait D hasn't played A, C, E! Give BYE to B leaves [A,C,D,E] where A-D & C-E pair!)
    const byeTrapStandings = [
      { registrationId: 'P1', points: 2, wins: 2, buchholz: 3, medianBuchholz: 2, sonnebornBerger: 3, registration: { id: 'P1', seed: 1 } },
      { registrationId: 'P2', points: 1, wins: 1, buchholz: 3, medianBuchholz: 2, sonnebornBerger: 1, registration: { id: 'P2', seed: 2 } },
      { registrationId: 'P3', points: 1, wins: 1, buchholz: 2, medianBuchholz: 1, sonnebornBerger: 1, registration: { id: 'P3', seed: 3 } },
      { registrationId: 'P4', points: 1, wins: 1, buchholz: 1, medianBuchholz: 1, sonnebornBerger: 1, registration: { id: 'P4', seed: 4 } },
      { registrationId: 'P5', points: 0, wins: 0, buchholz: 2, medianBuchholz: 1, sonnebornBerger: 0, registration: { id: 'P5', seed: 5 } },
    ];
    // Suppose P2 has already played ALL of P1, P3, P4, P5 (4 games impossible without 5 rounds, OR P1,P3,P4 with P5 absent when P5 took BYE):
    // Specifically: P2 already played P1, P3, P4! Only P5 is unplayed by P2!
    // So if naive greedy gave BYE to P5 (lowest ranked), P2 would have 0 legal opponents among {P1, P3, P4}!
    // Our BYE-feasibility search skips P5 and selects P4 (next lowest non-BYE recipient) -> {P1,P2,P3,P5} pairs P2 vs P5 and P1 vs P3 cleanly!
    const byeTrapHistory = [
      { playerOneId: 'P2', playerTwoId: 'P1', isBye: false },
      { playerOneId: 'P2', playerTwoId: 'P3', isBye: false },
      { playerOneId: 'P2', playerTwoId: 'P4', isBye: false },
    ];
    const byeTrapRes = swissPairingService.computeNextRoundPairings(byeTrapStandings, byeTrapHistory, {
      pairingMethod: SwissPairingMethod.DUTCH,
      allowRematches: false,
    });
    assert.notEqual(
      byeTrapRes.byeStanding?.registrationId,
      'P5',
      'BYE feasibility backtracking must skip greedy P5 BYE when it strands P2 with no legal partner',
    );
    assert.equal(byeTrapRes.byeStanding?.registrationId, 'P4');
    console.log('  ✓ Odd participant counts (7p/4r), unique non-repeated BYEs & BYE-feasibility backtracking verified');
  }

  // ---------------------------------------------------------------------------
  // TEST 4: BracketsService.generate (pre-created PENDING rounds) -> SwissRoundService.generateNextRound
  // Integration + Custom Scoring With Draws + BracketId Linking
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 4] BracketsService.generate -> SwissRoundService.generateNextRound (pre-created PENDING rounds + draws)');
  {
    const dbRef = { current: createDb() };
    const {
      bracketsService,
      swissRoundService,
      matchCompletionService,
    } = createServices(dbRef);
    const tid = 't-brackets-init';
    const stageId = 't-brackets-init-s1';

    dbRef.current.tournaments[tid] = {
      id: tid,
      name: 'Multi-Stage Swiss Via BracketsService',
      gameTitle: 'Chess',
      format: TournamentFormat.MULTI_STAGE,
      status: TournamentStatus.REGISTRATION_CLOSED,
      organizerProfileId: 'org-1',
    };
    const ruleSet = {
      id: `rs-${tid}`,
      tournamentId: tid,
      matchFormat: MatchFormat.BO2,
      seedingMethod: SeedingMethod.MANUAL,
      scoreReporting: ScoreReporting.ORGANIZER_ONLY,
      byePlacement: ByePlacement.BOTTOM_SEED,
      allowDraws: true,
      allowRematches: false,
      swissRounds: 3,
      swissWinPoints: 3.0,
      swissDrawPoints: 1.0,
      swissLossPoints: 0.0,
      swissByePoints: 3.0,
      swissPairingMethod: SwissPairingMethod.DUTCH,
    };
    dbRef.current.ruleSets[tid] = ruleSet;
    dbRef.current.stages[stageId] = {
      id: stageId,
      tournamentId: tid,
      name: 'Swiss Stage 1',
      order: 1,
      format: TournamentFormat.SWISS,
      status: TournamentStatus.DRAFT,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.TOURNAMENT_REGISTRATIONS,
      qualificationCount: 4,
    };
    dbRef.current.stageRuleSets[stageId] = { ...ruleSet, id: `srs-${stageId}`, stageId };
    createRegs(dbRef.current, tid, 6, 'br6');

    const generated = await bracketsService.generate(tid, 'user-org-1', undefined, stageId);
    assert.ok(generated.id, 'BracketsService.generate created Bracket');
    assert.equal(generated.matches.length, 3, 'Round 1 generated 3 matches for 6 players');
    const preRounds = await dbRef.current.swissRounds;
    assert.equal(Object.keys(preRounds).length, 3, 'BracketsService pre-created Rounds 1 (LIVE) and 2,3 (PENDING)');

    const r1Matches = Object.values(dbRef.current.bracketMatches).filter((m: any) => m.round === 1);
    const r1Id = r1Matches[0].swissRoundId;
    // Complete Round 1 with one draw (match 2) -> scores: 3.0 (2 players), 1.0 (2 players), 0.0 (2 players)
    await completeRound(dbRef, matchCompletionService, r1Id, stageId, (m) =>
      m.matchNumber === 2 ? 'draw' : 'A',
    );

    // Must promote PENDING Round 2 -> LIVE instead of crashing on PENDING Round 3!
    const r2 = await swissRoundService.generateNextRound(tid, 'user-org-1', stageId);
    assert.equal(r2.swissRound.roundNumber, 2, 'generateNextRound must ignore PENDING Rounds 2..3 and activate Round 2');
    assert.equal(r2.matches.length, 3);
    for (const m of r2.matches) {
      assert.equal(m.bracketId, generated.id, 'Round 2 matches must attach stage bracketId');
    }

    await completeRound(dbRef, matchCompletionService, r2.swissRound.id, stageId);
    const r3 = await swissRoundService.generateNextRound(tid, 'user-org-1', stageId);
    assert.equal(r3.swissRound.roundNumber, 3);
    await completeRound(dbRef, matchCompletionService, r3.swissRound.id, stageId);

    // Calling generateNextRound a 4th time must reject cleanly (exceeds swissRounds = 3)
    await assert.rejects(
      () => swissRoundService.generateNextRound(tid, 'user-org-1', stageId),
      /exceeds the maximum configured Swiss rounds/,
    );

    const fin = await swissRoundService.finalizeStage(tid, 'user-org-1', stageId);
    assert.equal(fin.standings.length, 6);
    console.log('  ✓ BracketsService pre-created PENDING rounds, draw scoring (3/1/0), bracketId & finalization verified');
  }

  // ---------------------------------------------------------------------------
  // TEST 5: Organiser Top 2 & Top 4 Advancement, Cutoff Tie Rejection & Single-Stage Regression
  // ---------------------------------------------------------------------------
  console.log('\n[TEST 5] Multi-stage Top 2 & Top 4 qualification, tie rejection & single-stage regression');
  {
    // Subtest A: 12-player Swiss Stage 1 -> Top 4 Single Elimination Stage 2
    const dbRef = { current: createDb() };
    const {
      swissRoundService,
      matchCompletionService,
      tournamentsService,
      bracketsService,
    } = createServices(dbRef);
    const tid = 't-top4-qual';
    const s1Id = `${tid}-s1`;
    const s2Id = `${tid}-s2`;

    dbRef.current.tournaments[tid] = {
      id: tid,
      name: 'Swiss Top 4 Playoffs',
      format: TournamentFormat.MULTI_STAGE,
      status: TournamentStatus.REGISTRATION_CLOSED,
      organizerProfileId: 'org-1',
    };
    const rs1 = {
      id: `rs-${s1Id}`,
      tournamentId: tid,
      matchFormat: MatchFormat.BO1,
      seedingMethod: SeedingMethod.MANUAL,
      scoreReporting: ScoreReporting.ORGANIZER_ONLY,
      byePlacement: ByePlacement.BOTTOM_SEED,
      allowDraws: false,
      allowRematches: false,
      swissRounds: 4,
      swissWinPoints: 1.0,
      swissDrawPoints: 0.5,
      swissLossPoints: 0.0,
      swissByePoints: 1.0,
      swissPairingMethod: SwissPairingMethod.DUTCH,
    };
    dbRef.current.ruleSets[tid] = rs1;
    dbRef.current.stages[s1Id] = {
      id: s1Id,
      tournamentId: tid,
      name: 'Swiss Qualifiers',
      order: 1,
      format: TournamentFormat.SWISS,
      status: TournamentStatus.DRAFT,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.TOURNAMENT_REGISTRATIONS,
      qualificationCount: 4,
    };
    dbRef.current.stageRuleSets[s1Id] = { ...rs1, id: `srs-${s1Id}`, stageId: s1Id };
    dbRef.current.stages[s2Id] = {
      id: s2Id,
      tournamentId: tid,
      name: 'Top 4 Finals',
      order: 2,
      format: TournamentFormat.SINGLE_ELIMINATION,
      status: TournamentStatus.DRAFT,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.PREVIOUS_STAGE,
      stageSeeding: StageSeedingOption.FROM_PREVIOUS_STANDINGS,
    };
    dbRef.current.stageRuleSets[s2Id] = {
      ...rs1,
      id: `srs-${s2Id}`,
      stageId: s2Id,
      matchFormat: MatchFormat.BO5,
    };
    createRegs(dbRef.current, tid, 12, 'q12');

    const r1 = await swissRoundService.generateRoundOne(tid, 'user-org-1', s1Id);
    await completeRound(dbRef, matchCompletionService, r1.swissRound.id, s1Id);
    for (let r = 2; r <= 4; r++) {
      const rn = await swissRoundService.generateNextRound(tid, 'user-org-1', s1Id);
      // Verify no rematch ever occurs across all 4 rounds of 12 players
      await completeRound(dbRef, matchCompletionService, rn.swissRound.id, s1Id, (m) => {
        const s1 = getSeedNum(m.playerOneRegistrationId);
        const s2 = getSeedNum(m.playerTwoRegistrationId);
        // Deterministic strength with small R4 upset so Top 4 cutoff (rank 4 vs 5) is strictly resolved
        if (m.round === 4 && m.matchNumber === 4) return s1 < s2 ? 'B' : 'A';
        return s1 < s2 ? 'A' : 'B';
      });
    }

    const fin = await swissRoundService.finalizeStage(tid, 'user-org-1', s1Id);
    const adv = await tournamentsService.advanceStage(tid, 'user-org-1', {
      sourceStageId: s1Id,
      targetStageId: s2Id,
    });
    assert.equal(adv.qualifiedCount, 4);
    assert.deepEqual(
      adv.participants.map((p: any) => p.registrationId),
      fin.standings.slice(0, 4).map((s: any) => s.registrationId),
      'AdvanceStage must transfer exact top 4 ranked Swiss finalists',
    );
    const s2Bracket = await bracketsService.generate(tid, 'user-org-1', undefined, s2Id);
    assert.equal(s2Bracket.matches.length, 3, 'Top 4 Single Elimination must generate exactly 3 matches (SF+Final)');

    // Verify all 4 rounds had zero duplicate pairings
    const allPairings = Object.values(dbRef.current.pairingHistory).filter((p: any) => !p.isBye);
    const uniqueSet = new Set(allPairings.map((p: any) => canonicalPair(p.playerOneId, p.playerTwoId)));
    assert.equal(uniqueSet.size, allPairings.length, '12-player 4-round Swiss must have zero rematches');

    // Verify SwissPairingMethod.RANDOM still stays within score groups and avoids rematches
    const { swissPairingService } = createServices(dbRef);
    const randStandings = [
      { registrationId: 'r1', points: 2, wins: 2, buchholz: 3, medianBuchholz: 2, sonnebornBerger: 3, registration: { id: 'r1', seed: 1 } },
      { registrationId: 'r2', points: 2, wins: 2, buchholz: 2, medianBuchholz: 2, sonnebornBerger: 2, registration: { id: 'r2', seed: 2 } },
      { registrationId: 'r3', points: 2, wins: 2, buchholz: 2, medianBuchholz: 1, sonnebornBerger: 2, registration: { id: 'r3', seed: 3 } },
      { registrationId: 'r4', points: 2, wins: 2, buchholz: 1, medianBuchholz: 1, sonnebornBerger: 1, registration: { id: 'r4', seed: 4 } },
      { registrationId: 'r5', points: 0, wins: 0, buchholz: 1, medianBuchholz: 1, sonnebornBerger: 0, registration: { id: 'r5', seed: 5 } },
      { registrationId: 'r6', points: 0, wins: 0, buchholz: 1, medianBuchholz: 1, sonnebornBerger: 0, registration: { id: 'r6', seed: 6 } },
    ];
    const randRes = swissPairingService.computeNextRoundPairings(
      randStandings,
      [{ playerOneId: 'r1', playerTwoId: 'r4', isBye: false }],
      { pairingMethod: SwissPairingMethod.RANDOM, allowRematches: false, randomFn: () => 0.25 },
    );
    assert.equal(randRes.pairings.length, 3);
    assert.equal(canonicalPair(randRes.pairings[2][0].registrationId, randRes.pairings[2][1].registrationId), 'r5::r6');
    for (const [p1, p2] of randRes.pairings) {
      assert.notEqual(canonicalPair(p1.registrationId, p2.registrationId), 'r1::r4');
    }

    // Verify genuine unresolved tie at Top-2 boundary is strictly rejected
    const tidTie = 't-top2-tie';
    const tieS1 = `${tidTie}-s1`;
    const tieS2 = `${tidTie}-s2`;
    dbRef.current.tournaments[tidTie] = {
      id: tidTie,
      name: 'Cutoff Tie Swiss',
      gameTitle: 'Chess',
      format: TournamentFormat.MULTI_STAGE,
      status: TournamentStatus.REGISTRATION_CLOSED,
      organizerProfileId: 'org-1',
    };
    const tieRs = {
      ...rs1,
      id: `rs-${tidTie}`,
      tournamentId: tidTie,
      matchFormat: MatchFormat.BO2,
      allowDraws: true,
      swissRounds: 1,
    };
    dbRef.current.ruleSets[tidTie] = tieRs;
    dbRef.current.stages[tieS1] = {
      id: tieS1,
      tournamentId: tidTie,
      name: 'Swiss Tie Stage',
      order: 1,
      format: TournamentFormat.SWISS,
      status: TournamentStatus.DRAFT,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.TOURNAMENT_REGISTRATIONS,
      qualificationCount: 2,
    };
    dbRef.current.stageRuleSets[tieS1] = { ...tieRs, id: `srs-${tieS1}`, stageId: tieS1 };
    dbRef.current.stages[tieS2] = {
      id: tieS2,
      tournamentId: tidTie,
      name: 'Finals',
      order: 2,
      format: TournamentFormat.SINGLE_ELIMINATION,
      status: TournamentStatus.DRAFT,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.PREVIOUS_STAGE,
    };
    dbRef.current.stageRuleSets[tieS2] = { ...rs1, id: `srs-${tieS2}`, stageId: tieS2 };
    createRegs(dbRef.current, tidTie, 4, 't4');

    const tieR1 = await swissRoundService.generateRoundOne(tidTie, 'user-org-1', tieS1);
    // Match 1 ends in DRAW -> t4-01 & t4-03 tie identically at #2/#3 across Top 2 cutoff; Match 2 ends in win -> t4-02 is #1!
    await completeRound(dbRef, matchCompletionService, tieR1.swissRound.id, tieS1, (m) =>
      m.matchNumber === 1 ? 'draw' : 'A',
    );
    await swissRoundService.finalizeStage(tidTie, 'user-org-1', tieS1);

    await assert.rejects(
      () => tournamentsService.advanceStage(tidTie, 'user-org-1', { sourceStageId: tieS1, targetStageId: tieS2 }),
      /unresolved qualification tie/i,
    );

    // Also verify clean Top-2 Swiss -> Single Elimination Final advancement (8 players, 3 rounds -> Top 2)
    const tidTop2 = 't-top2-clean';
    const t2S1 = `${tidTop2}-s1`;
    const t2S2 = `${tidTop2}-s2`;
    dbRef.current.tournaments[tidTop2] = {
      id: tidTop2,
      name: 'Top 2 Swiss Finale',
      format: TournamentFormat.MULTI_STAGE,
      status: TournamentStatus.REGISTRATION_CLOSED,
      organizerProfileId: 'org-1',
    };
    const t2Rs = { ...rs1, id: `rs-${tidTop2}`, tournamentId: tidTop2, swissRounds: 3 };
    dbRef.current.ruleSets[tidTop2] = t2Rs;
    dbRef.current.stages[t2S1] = {
      id: t2S1,
      tournamentId: tidTop2,
      name: 'Swiss Group',
      order: 1,
      format: TournamentFormat.SWISS,
      status: TournamentStatus.DRAFT,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.TOURNAMENT_REGISTRATIONS,
      qualificationCount: 2,
    };
    dbRef.current.stageRuleSets[t2S1] = { ...t2Rs, id: `srs-${t2S1}`, stageId: t2S1 };
    dbRef.current.stages[t2S2] = {
      id: t2S2,
      tournamentId: tidTop2,
      name: 'Grand Final',
      order: 2,
      format: TournamentFormat.SINGLE_ELIMINATION,
      status: TournamentStatus.DRAFT,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.PREVIOUS_STAGE,
      stageSeeding: StageSeedingOption.FROM_PREVIOUS_STANDINGS,
    };
    dbRef.current.stageRuleSets[t2S2] = { ...t2Rs, id: `srs-${t2S2}`, stageId: t2S2, matchFormat: MatchFormat.BO5 };
    createRegs(dbRef.current, tidTop2, 8, 't2p');

    const t2r1 = await swissRoundService.generateRoundOne(tidTop2, 'user-org-1', t2S1);
    await completeRound(dbRef, matchCompletionService, t2r1.swissRound.id, t2S1);
    const t2r2 = await swissRoundService.generateNextRound(tidTop2, 'user-org-1', t2S1);
    await completeRound(dbRef, matchCompletionService, t2r2.swissRound.id, t2S1);
    const t2r3 = await swissRoundService.generateNextRound(tidTop2, 'user-org-1', t2S1);
    await completeRound(dbRef, matchCompletionService, t2r3.swissRound.id, t2S1);

    const t2Fin = await swissRoundService.finalizeStage(tidTop2, 'user-org-1', t2S1);
    const t2Adv = await tournamentsService.advanceStage(tidTop2, 'user-org-1', {
      sourceStageId: t2S1,
      targetStageId: t2S2,
    });
    assert.equal(t2Adv.qualifiedCount, 2);
    assert.deepEqual(
      t2Adv.participants.map((p: any) => p.registrationId),
      t2Fin.standings.slice(0, 2).map((s: any) => s.registrationId),
    );
    const t2Bracket = await bracketsService.generate(tidTop2, 'user-org-1', undefined, t2S2);
    assert.equal(t2Bracket.matches.length, 1, 'Top 2 Single Elimination must generate 1 Final match');

    console.log('  ✓ 12-player Top 4 & 8-player Top 2 Swiss->SE advancement, zero rematches, RANDOM pairing & boundary tie rejection verified');
  }

  console.log('\n================================================================');
  console.log('ALL SWISS PAIRING ENGINE VERIFICATION TESTS PASSED!');
  console.log('================================================================');
}

runTests().catch((err) => {
  console.error('SWISS PAIRING ENGINE VERIFICATION FAILED:', err);
  process.exit(1);
});
