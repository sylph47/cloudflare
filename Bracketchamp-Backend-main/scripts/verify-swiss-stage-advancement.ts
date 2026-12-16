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
          tOut.ruleSet = db.ruleSets[t.id] || null;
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
        .sort((a: any, b2: any) => a.round - b.round || a.matchNumber - b2.matchNumber)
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

  const buildClient = (): any => ({
    $transaction: async (fn: (tx: any) => Promise<any>) => {
      const snapshot = clone(dbRef.current);
      try {
        return await fn(buildClient());
      } catch (err) {
        dbRef.current = snapshot;
        throw err;
      }
    },
    organizerProfile: {
      findUnique: async ({ where }: any) => {
        const db = dbRef.current;
        return db.organizers[where.id] || null;
      },
    },
    tournament: {
      findUnique: async ({ where, include }: any) => {
        const db = dbRef.current;
        const t = db.tournaments[where.id];
        return t ? enrichTournament(t, include, db) : null;
      },
      findFirst: async ({ where, include }: any) => {
        const db = dbRef.current;
        const found = Object.values(db.tournaments).find((t: any) => matchesWhere(t, where));
        return found ? enrichTournament(found, include, db) : null;
      },
      update: async ({ where, data }: any) => {
        const db = dbRef.current;
        const t = db.tournaments[where.id];
        if (!t) throw new Error(`Tournament ${where.id} not found`);
        Object.assign(t, data, { updatedAt: new Date() });
        return { ...t };
      },
    },
    tournamentRuleSet: {
      create: async ({ data }: any) => {
        const db = dbRef.current;
        const created = { id: randomUUID(), ...data };
        db.ruleSets[data.tournamentId] = created;
        return created;
      },
    },
    tournamentStage: {
      findUnique: async ({ where, include }: any) => {
        const db = dbRef.current;
        const s = db.stages[where.id];
        return s ? enrichStage(s, include, db) : null;
      },
      findFirst: async ({ where, include, orderBy }: any) => {
        const db = dbRef.current;
        let list = Object.values(db.stages).filter((s: any) => matchesWhere(s, where));
        if (orderBy?.order === 'asc') list.sort((a: any, b: any) => a.order - b.order);
        return list[0] ? enrichStage(list[0], include, db) : null;
      },
      findMany: async ({ where, include, orderBy }: any) => {
        const db = dbRef.current;
        let list = Object.values(db.stages).filter((s: any) => matchesWhere(s, where));
        if (orderBy?.order === 'asc') list.sort((a: any, b: any) => a.order - b.order);
        return list.map((s: any) => enrichStage(s, include, db));
      },
      create: async ({ data, include }: any) => {
        const db = dbRef.current;
        const id = data.id || randomUUID();
        const created = { id, ...data };
        db.stages[id] = created;
        return enrichStage(created, include, db);
      },
      update: async ({ where, data }: any) => {
        const db = dbRef.current;
        const s = db.stages[where.id];
        if (!s) throw new Error(`Stage ${where.id} not found`);
        Object.assign(s, data);
        return { ...s };
      },
    },
    tournamentStageParticipant: {
      findMany: async ({ where, include }: any) => {
        const db = dbRef.current;
        const rows = Object.values(db.stageParticipants)
          .filter((sp: any) => matchesWhere(sp, where))
          .sort(
            (a: any, b: any) =>
              (a.seed ?? Number.MAX_SAFE_INTEGER) - (b.seed ?? Number.MAX_SAFE_INTEGER) ||
              (a.sourceRank ?? Number.MAX_SAFE_INTEGER) - (b.sourceRank ?? Number.MAX_SAFE_INTEGER),
          );
        return rows.map((sp: any) => ({
          ...sp,
          registration: include?.registration ? db.registrations[sp.registrationId] || null : undefined,
        }));
      },
      create: async ({ data }: any) => {
        const db = dbRef.current;
        const dup = Object.values(db.stageParticipants).find(
          (sp: any) => sp.stageId === data.stageId && sp.registrationId === data.registrationId,
        );
        if (dup) {
          const err: any = new Error(
            `Unique constraint failed on TournamentStageParticipant(stageId=${data.stageId}, registrationId=${data.registrationId})`,
          );
          err.code = 'P2002';
          throw err;
        }
        const id = data.id || randomUUID();
        const created = { id, createdAt: new Date(), updatedAt: new Date(), ...data };
        db.stageParticipants[id] = created;
        return { ...created };
      },
      upsert: async ({ where, update, create }: any) => {
        const db = dbRef.current;
        const key = where?.stageId_registrationId;
        const existing: any = Object.values(db.stageParticipants).find(
          (sp: any) => sp.stageId === key.stageId && sp.registrationId === key.registrationId,
        );
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return { ...existing };
        }
        const id = create.id || randomUUID();
        const created = { id, createdAt: new Date(), updatedAt: new Date(), ...create };
        db.stageParticipants[id] = created;
        return { ...created };
      },
    },
    registration: {
      findUnique: async ({ where }: any) => {
        const db = dbRef.current;
        const r = db.registrations[where.id];
        return r ? { ...r } : null;
      },
      findMany: async ({ where }: any) => {
        const db = dbRef.current;
        return Object.values(db.registrations)
          .filter((r: any) => matchesWhere(r, where))
          .map((r: any) => ({ ...r }));
      },
      count: async ({ where }: any) => {
        const db = dbRef.current;
        return Object.values(db.registrations).filter((r: any) => matchesWhere(r, where)).length;
      },
    },
    bracket: {
      findFirst: async ({ where, include }: any) => {
        const db = dbRef.current;
        const b = Object.values(db.brackets).find((br: any) => matchesWhere(br, where));
        return b ? enrichBracket(b, include, db) : null;
      },
      findUnique: async ({ where, include }: any) => {
        const db = dbRef.current;
        const b = db.brackets[where.id];
        return b ? enrichBracket(b, include, db) : null;
      },
      findMany: async ({ where, include }: any) => {
        const db = dbRef.current;
        return Object.values(db.brackets)
          .filter((br: any) => matchesWhere(br, where))
          .map((br: any) => enrichBracket(br, include, db));
      },
      create: async ({ data }: any) => {
        const db = dbRef.current;
        if (data.stageId) {
          const dup = Object.values(db.brackets).find((b: any) => b.stageId === data.stageId);
          if (dup) {
            const err: any = new Error(`Unique constraint failed on Bracket.stageId=${data.stageId}`);
            err.code = 'P2002';
            throw err;
          }
        }
        const id = data.id || randomUUID();
        const created = { id, createdAt: Date.now() + Object.keys(db.brackets).length, ...data };
        db.brackets[id] = created;
        return { ...created };
      },
      update: async ({ where, data }: any) => {
        const db = dbRef.current;
        const b = db.brackets[where.id];
        if (!b) throw new Error(`Bracket ${where.id} not found`);
        Object.assign(b, data);
        return { ...b };
      },
    },
    tournamentGroup: {
      findMany: async () => [],
    },
    roundRobinRound: {
      findMany: async () => [],
    },
    swissRound: {
      findUnique: async ({ where, include }: any) => {
        const db = dbRef.current;
        let found: any = null;
        if (where?.id) {
          found = db.swissRounds[where.id] || null;
        } else if (where?.stageId_roundNumber) {
          found =
            Object.values(db.swissRounds).find(
              (r: any) =>
                r.stageId === where.stageId_roundNumber.stageId &&
                r.roundNumber === where.stageId_roundNumber.roundNumber,
            ) || null;
        }
        if (!found) return null;
        const out: any = { ...found };
        if (include?.matches) {
          out.matches = Object.values(db.bracketMatches)
            .filter((m: any) => m.swissRoundId === found.id)
            .sort((a: any, b: any) => a.matchNumber - b.matchNumber);
        }
        if (include?.stage) {
          out.stage = db.stages[found.stageId]
            ? enrichStage(db.stages[found.stageId], include.stage.include, db)
            : null;
        }
        return out;
      },
      findFirst: async ({ where, include, orderBy }: any) => {
        const db = dbRef.current;
        let list = Object.values(db.swissRounds).filter((r: any) => matchesWhere(r, where));
        if (orderBy?.roundNumber === 'desc') list.sort((a: any, b: any) => b.roundNumber - a.roundNumber);
        if (orderBy?.roundNumber === 'asc') list.sort((a: any, b: any) => a.roundNumber - b.roundNumber);
        const found = list[0];
        if (!found) return null;
        const out: any = { ...found };
        if (include?.matches) {
          out.matches = Object.values(db.bracketMatches).filter((m: any) => m.swissRoundId === found.id);
        }
        return out;
      },
      findMany: async ({ where, include, orderBy }: any) => {
        const db = dbRef.current;
        let list = Object.values(db.swissRounds).filter((r: any) => matchesWhere(r, where));
        if (orderBy?.roundNumber === 'asc') list.sort((a: any, b: any) => a.roundNumber - b.roundNumber);
        if (orderBy?.roundNumber === 'desc') list.sort((a: any, b: any) => b.roundNumber - a.roundNumber);
        return list.map((r: any) => {
          const out: any = { ...r };
          if (include?.matches) {
            out.matches = Object.values(db.bracketMatches)
              .filter((m: any) => m.swissRoundId === r.id)
              .sort((a: any, b: any) => a.matchNumber - b.matchNumber);
          }
          return out;
        });
      },
      create: async ({ data }: any) => {
        const db = dbRef.current;
        const dup = Object.values(db.swissRounds).find(
          (r: any) => r.stageId === data.stageId && r.roundNumber === data.roundNumber,
        );
        if (dup) {
          const err: any = new Error(
            `Unique constraint failed on SwissRound(stageId=${data.stageId}, roundNumber=${data.roundNumber})`,
          );
          err.code = 'P2002';
          throw err;
        }
        const id = data.id || randomUUID();
        const created = { id, ...data };
        db.swissRounds[id] = created;
        return { ...created };
      },
      update: async ({ where, data }: any) => {
        const db = dbRef.current;
        const r = db.swissRounds[where.id];
        if (!r) throw new Error(`SwissRound ${where.id} not found`);
        Object.assign(r, data);
        return { ...r };
      },
      deleteMany: async ({ where }: any) => {
        const db = dbRef.current;
        let count = 0;
        for (const [id, r] of Object.entries(db.swissRounds)) {
          if (matchesWhere(r, where)) {
            delete db.swissRounds[id];
            count++;
          }
        }
        return { count };
      },
    },
    swissStanding: {
      findUnique: async ({ where }: any) => {
        const db = dbRef.current;
        if (where?.id) return db.swissStandings[where.id] || null;
        const key = where?.stageId_registrationId;
        if (key) {
          return (
            Object.values(db.swissStandings).find(
              (s: any) => s.stageId === key.stageId && s.registrationId === key.registrationId,
            ) || null
          );
        }
        return null;
      },
      findMany: async ({ where, include, orderBy }: any) => {
        const db = dbRef.current;
        let list = Object.values(db.swissStandings).filter((s: any) => matchesWhere(s, where));
        if (Array.isArray(orderBy)) {
          const primary = orderBy[0];
          if (primary?.currentRank === 'asc') {
            list.sort((a: any, b: any) => (a.currentRank ?? 999) - (b.currentRank ?? 999));
          } else if (primary?.points === 'desc') {
            list.sort((a: any, b: any) => (b.points ?? 0) - (a.points ?? 0));
          }
        }
        return list.map((s: any) => ({
          ...s,
          registration: include?.registration ? db.registrations[s.registrationId] || null : undefined,
        }));
      },
      count: async ({ where }: any) => {
        const db = dbRef.current;
        return Object.values(db.swissStandings).filter((s: any) => matchesWhere(s, where)).length;
      },
      create: async ({ data }: any) => {
        const db = dbRef.current;
        const id = data.id || randomUUID();
        const created = {
          buchholz: 0,
          medianBuchholz: 0,
          sonnebornBerger: 0,
          opponentIds: [],
          byesCount: 0,
          ...data,
          id,
        };
        db.swissStandings[id] = created;
        return { ...created };
      },
      upsert: async ({ where, update, create }: any) => {
        const db = dbRef.current;
        const key = where?.stageId_registrationId;
        const existing: any = Object.values(db.swissStandings).find(
          (s: any) => s.stageId === key.stageId && s.registrationId === key.registrationId,
        );
        if (existing) {
          Object.assign(existing, update);
          return { ...existing };
        }
        const id = create.id || randomUUID();
        const created = { id, ...create };
        db.swissStandings[id] = created;
        return { ...created };
      },
      update: async ({ where, data }: any) => {
        const db = dbRef.current;
        let target: any = where.id ? db.swissStandings[where.id] : null;
        if (!target && where?.stageId_registrationId) {
          target = Object.values(db.swissStandings).find(
            (s: any) =>
              s.stageId === where.stageId_registrationId.stageId &&
              s.registrationId === where.stageId_registrationId.registrationId,
          );
        }
        if (!target) throw new Error(`SwissStanding not found`);
        Object.assign(target, data);
        return { ...target };
      },
      updateMany: async ({ where, data }: any) => {
        const db = dbRef.current;
        let count = 0;
        for (const s of Object.values(db.swissStandings) as any[]) {
          if (matchesWhere(s, where)) {
            Object.assign(s, data);
            count++;
          }
        }
        return { count };
      },
      deleteMany: async ({ where }: any) => {
        const db = dbRef.current;
        let count = 0;
        for (const [id, s] of Object.entries(db.swissStandings)) {
          if (matchesWhere(s, where)) {
            delete db.swissStandings[id];
            count++;
          }
        }
        return { count };
      },
    },
    pairingHistory: {
      findFirst: async ({ where }: any) => {
        const db = dbRef.current;
        return Object.values(db.pairingHistory).find((p: any) => matchesWhere(p, where)) || null;
      },
      findMany: async ({ where }: any) => {
        const db = dbRef.current;
        return Object.values(db.pairingHistory)
          .filter((p: any) => matchesWhere(p, where))
          .map((p: any) => ({ ...p }));
      },
      count: async ({ where }: any) => {
        const db = dbRef.current;
        return Object.values(db.pairingHistory).filter((p: any) => matchesWhere(p, where)).length;
      },
      create: async ({ data }: any) => {
        const db = dbRef.current;
        const id = data.id || randomUUID();
        const created = {
          isBye: false,
          standingsProcessedAt: null,
          winnerId: null,
          ...data,
          id,
        };
        db.pairingHistory[id] = created;
        return { ...created };
      },
      update: async ({ where, data }: any) => {
        const db = dbRef.current;
        const p = db.pairingHistory[where.id];
        if (!p) throw new Error(`PairingHistory ${where.id} not found`);
        Object.assign(p, data);
        return { ...p };
      },
      deleteMany: async ({ where }: any) => {
        const db = dbRef.current;
        let count = 0;
        for (const [id, p] of Object.entries(db.pairingHistory)) {
          if (matchesWhere(p, where)) {
            delete db.pairingHistory[id];
            count++;
          }
        }
        return { count };
      },
    },
    bracketMatch: {
      findUnique: async ({ where, include }: any) => {
        const db = dbRef.current;
        const m = db.bracketMatches[where.id];
        if (!m) return null;
        const out: any = { ...m };
        if (include?.bracket) {
          out.bracket = db.brackets[m.bracketId] ? enrichBracket(db.brackets[m.bracketId], include.bracket?.include, db) : null;
        }
        if (include?.swissRound && m.swissRoundId) {
          const sr = db.swissRounds[m.swissRoundId];
          out.swissRound = sr
            ? {
                ...sr,
                stage: include.swissRound?.include?.stage
                  ? enrichStage(db.stages[sr.stageId], include.swissRound.include.stage.include, db)
                  : undefined,
              }
            : null;
        }
        if (include?.stage && m.stageId) {
          out.stage = enrichStage(db.stages[m.stageId], include.stage.include, db);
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
      },
      findFirst: async ({ where }: any) => {
        const db = dbRef.current;
        return (
          Object.values(db.bracketMatches).find((m: any) => {
            if (where?.swissRound && typeof where.swissRound === 'object') {
              const sr = db.swissRounds[m.swissRoundId];
              if (!sr || !matchesWhere(sr, where.swissRound)) return false;
            }
            const restWhere = { ...where };
            delete restWhere.swissRound;
            return matchesWhere(m, restWhere);
          }) || null
        );
      },
      findMany: async ({ where }: any) => {
        const db = dbRef.current;
        const matchesMatchWhere = (m: any, w: any): boolean => {
          if (!w) return true;
          for (const [k, v] of Object.entries(w)) {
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
        return Object.values(db.bracketMatches)
          .filter((m: any) => matchesMatchWhere(m, where))
          .sort((a: any, b: any) => a.round - b.round || a.matchNumber - b.matchNumber)
          .map((m: any) => ({ ...m }));
      },
      count: async ({ where }: any) => {
        const db = dbRef.current;
        return Object.values(db.bracketMatches).filter((m: any) => matchesWhere(m, where)).length;
      },
      create: async ({ data }: any) => {
        const db = dbRef.current;
        const id = data.id || randomUUID();
        const created = { id, playerOneScore: 0, playerTwoScore: 0, isBye: false, ...data };
        db.bracketMatches[id] = created;
        return { ...created };
      },
      createMany: async ({ data }: any) => {
        const db = dbRef.current;
        for (const d of data) {
          const id = d.id || randomUUID();
          db.bracketMatches[id] = { id, playerOneScore: 0, playerTwoScore: 0, isBye: false, ...d };
        }
        return { count: data.length };
      },
      update: async ({ where, data }: any) => {
        const db = dbRef.current;
        const m = db.bracketMatches[where.id];
        if (!m) throw new Error(`Match ${where.id} not found`);
        Object.assign(m, data);
        return { ...m };
      },
      updateMany: async ({ where, data }: any) => {
        const db = dbRef.current;
        let count = 0;
        for (const m of Object.values(db.bracketMatches) as any[]) {
          if (matchesWhere(m, where)) {
            Object.assign(m, data);
            count++;
          }
        }
        return { count };
      },
      deleteMany: async ({ where }: any) => {
        const db = dbRef.current;
        let count = 0;
        for (const [id, m] of Object.entries(db.bracketMatches)) {
          if (matchesWhere(m, where)) {
            delete db.bracketMatches[id];
            count++;
          }
        }
        return { count };
      },
    },
    scoreSubmission: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
  });

  return buildClient();
}

function seedPlayers(db: InMemoryDb, tournamentId: string, count: number, prefix = 'p') {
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
  const swissTieBreakerService = new SwissTieBreakerService();
  const swissStandingsService = new SwissStandingsService(prisma, swissTieBreakerService);
  const swissRoundService = new SwissRoundService(
    prisma,
    swissStandingsService,
    swissTieBreakerService,
    cacheService,
    configService,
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

/**
 * Completes every uncompleted match in the specified SwissRound.
 * Uses deterministic seed strength (lower seed number wins by default, or custom decider)
 * so multi-round Swiss scenarios produce clean, non-tied rankings unless explicitly testing ties.
 */
async function completeSwissRoundMatches(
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
    let choice: 'A' | 'B' | 'draw';
    if (decider) {
      choice = decider(m);
    } else {
      const s1 = getSeedNum(m.playerOneRegistrationId);
      const s2 = getSeedNum(m.playerTwoRegistrationId);
      const baseChoice = s1 < s2 ? 'A' : 'B';
      // Introduce one deterministic upset in round 3 & 4 so 16-player 4-round brackets avoid exact symmetric cutoff ties
      const flip = (m.round === 3 && m.matchNumber === 4) || (m.round === 4 && m.matchNumber === 3);
      choice = flip ? (baseChoice === 'A' ? 'B' : 'A') : baseChoice;
    }
    if (choice === 'draw') {
      await matchCompletionService.completeMatch(m.id, 1, 1, 'user-org-1', 'draw', undefined, undefined, undefined, stageId);
    } else if (choice === 'A') {
      await matchCompletionService.completeMatch(m.id, 1, 0, 'user-org-1', 'A', undefined, undefined, undefined, stageId);
    } else {
      await matchCompletionService.completeMatch(m.id, 0, 1, 'user-org-1', 'B', undefined, undefined, undefined, stageId);
    }
  }
}

function seedMultiStageSwissTournament(
  db: InMemoryDb,
  opts: {
    tournamentId: string;
    stage2Format: TournamentFormat;
    stage2MatchFormat?: MatchFormat;
    qualificationCount: number;
    playerCount?: number;
    swissRoundsCount?: number;
    stage2RoundsCount?: number;
    prefix?: string;
  },
) {
  const {
    tournamentId,
    stage2Format,
    stage2MatchFormat = MatchFormat.BO3,
    qualificationCount,
    playerCount = 16,
    swissRoundsCount = 4,
    stage2RoundsCount = 3,
    prefix = 'p',
  } = opts;
  const s1Id = `${tournamentId}-stage-1`;
  const s2Id = `${tournamentId}-stage-2`;

  db.tournaments[tournamentId] = {
    id: tournamentId,
    organizerProfileId: 'org-1',
    name: `Swiss Multi-Stage ${tournamentId}`,
    slug: tournamentId,
    gameTitle: 'Valorant',
    format: TournamentFormat.MULTI_STAGE,
    status: TournamentStatus.LIVE,
    currentStageId: s1Id,
  };
  db.ruleSets[tournamentId] = {
    tournamentId,
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.MANUAL_SEED,
    byePlacement: ByePlacement.BOTTOM,
    scoreReporting: ScoreReporting.ORGANIZER_ONLY,
    allowDraws: false,
    swissRounds: swissRoundsCount,
    tiebreakMethod: 'BUCHHOLZ',
  };

  db.stages[s1Id] = {
    id: s1Id,
    tournamentId,
    name: 'Stage 1: Swiss Qualifier',
    order: 1,
    format: TournamentFormat.SWISS,
    status: TournamentStatus.LIVE,
    configStatus: StageConfigStatus.CONFIGURED,
    participantSource: StageParticipantSource.ALL_APPROVED,
    qualificationRule: `top_${qualificationCount}`,
    qualificationCount,
    seedingOption: StageSeedingOption.PRESERVE_STANDINGS,
    stageOptions: { qualificationCount, swissRounds: swissRoundsCount },
  };
  db.stageRuleSets[`srs-${s1Id}`] = {
    id: `srs-${s1Id}`,
    stageId: s1Id,
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.MANUAL_SEED,
    byePlacement: ByePlacement.BOTTOM,
    scoreReporting: ScoreReporting.ORGANIZER_ONLY,
    allowDraws: false,
    swissRounds: swissRoundsCount,
    tiebreakMethod: 'BUCHHOLZ',
  };

  db.stages[s2Id] = {
    id: s2Id,
    tournamentId,
    name: `Stage 2: ${stage2Format}`,
    order: 2,
    format: stage2Format,
    status: TournamentStatus.DRAFT,
    configStatus: StageConfigStatus.CONFIGURED,
    participantSource: StageParticipantSource.PREVIOUS_STAGE,
    qualificationRule: 'none',
    qualificationCount: null,
    seedingOption: StageSeedingOption.RESEED_BY_RANK,
    stageOptions: stage2Format === TournamentFormat.SWISS ? { swissRounds: stage2RoundsCount } : {},
  };
  db.stageRuleSets[`srs-${s2Id}`] = {
    id: `srs-${s2Id}`,
    stageId: s2Id,
    matchFormat: stage2MatchFormat,
    seedingMethod: SeedingMethod.MANUAL_SEED,
    byePlacement: ByePlacement.BOTTOM,
    scoreReporting: ScoreReporting.ORGANIZER_ONLY,
    allowDraws: false,
    ...(stage2Format === TournamentFormat.SWISS ? { swissRounds: stage2RoundsCount } : {}),
  };

  const regs = seedPlayers(db, tournamentId, playerCount, prefix);
  return { s1Id, s2Id, regs };
}

async function runTests() {
  console.log('================================================================');
  console.log('BRACTRAC PROBLEM 4 — AUTHORITATIVE SWISS STAGE ADVANCEMENT TESTS');
  console.log('================================================================');

  // ---------------------------------------------------------------------------
  // TEST 1 & 2 & 8: 16-player Swiss Stage 1 -> Top 8 advance -> Eliminated excluded -> Stage 2 BO3 Bracket
  // ---------------------------------------------------------------------------
  console.log('\n[Test 1, 2 & 8] 16-player Swiss (BO1) -> Top 8 Advance -> Stage 2 Single Elim (BO3)');
  {
    const dbRef = { current: createDb() };
    const { swissRoundService, bracketsService, tournamentsService, matchCompletionService } =
      createServices(dbRef);
    const { s1Id, s2Id, regs } = seedMultiStageSwissTournament(dbRef.current, {
      tournamentId: 't-swiss-to-se',
      stage2Format: TournamentFormat.SINGLE_ELIMINATION,
      stage2MatchFormat: MatchFormat.BO3,
      qualificationCount: 8,
      playerCount: 16,
      swissRoundsCount: 4,
      prefix: 't1p',
    });

    // Guard check BEFORE Stage 1 finishes / advances: Stage 2 cannot generate early
    await assert.rejects(
      () => bracketsService.generate('t-swiss-to-se', 'user-org-1', undefined, s2Id),
      /requires qualified participants from the previous stage/i,
      'Stage 2 bracket generation must be rejected before Swiss Stage 1 advances',
    );
    console.log('  ✓ Stage 2 bracket generation blocked cleanly prior to Swiss advancement');

    // Play 4 rounds of Swiss cleanly
    const r1 = await swissRoundService.generateRoundOne('t-swiss-to-se', 'user-org-1', s1Id);
    assert.equal(r1.matches.length, 8);
    await completeSwissRoundMatches(dbRef, matchCompletionService, r1.swissRound.id, s1Id);

    for (let round = 2; round <= 4; round++) {
      const rn = await swissRoundService.generateNextRound('t-swiss-to-se', 'user-org-1', s1Id);
      assert.equal(rn.swissRound.roundNumber, round);
      assert.equal(rn.matches.length, 8);
      await completeSwissRoundMatches(dbRef, matchCompletionService, rn.swissRound.id, s1Id);
    }

    const finRes = await swissRoundService.finalizeStage('t-swiss-to-se', 'user-org-1', s1Id);
    assert.equal(finRes.standings.length, 16);
    assert.equal(dbRef.current.stages[s1Id].status, TournamentStatus.COMPLETED);
    assert.equal(
      dbRef.current.tournaments['t-swiss-to-se'].status,
      TournamentStatus.LIVE,
      'Multi-stage Stage 1 Swiss finalization must NOT prematurely mark tournament COMPLETED',
    );

    // Inspect sorted final standings -> expect deterministic strict cutoff (#8 vs #9 resolved cleanly)
    const sortedStandings = [...finRes.standings].sort((a: any, b: any) => a.rank - b.rank);
    const expectedTop8Ids = sortedStandings.slice(0, 8).map((s: any) => s.registrationId);
    const expectedElimIds = sortedStandings.slice(8).map((s: any) => s.registrationId);

    const adv = await tournamentsService.advanceStage('t-swiss-to-se', 'user-org-1', {
      sourceStageId: s1Id,
      targetStageId: s2Id,
    });
    assert.equal(adv.alreadyAdvanced, false);
    assert.equal(adv.qualifiedCount, 8);
    assert.equal(adv.qualificationCount, 8);
    assert.equal(adv.currentStageId, s2Id);
    assert.deepEqual(
      adv.participants.map((p: any) => p.registrationId),
      expectedTop8Ids,
      'AdvanceStage must persist exact Top 8 Swiss standings qualifiers',
    );

    const persistedS2 = Object.values(dbRef.current.stageParticipants).filter(
      (sp: any) => sp.stageId === s2Id,
    );
    assert.equal(persistedS2.length, 8);
    for (const sp of persistedS2 as any[]) {
      assert.ok(expectedTop8Ids.includes(sp.registrationId));
      assert.ok(!expectedElimIds.includes(sp.registrationId), 'Eliminated Swiss participant leaked into Stage 2');
      assert.equal(sp.status, StageParticipantStatus.QUALIFIED);
      assert.equal(sp.sourceStageId, s1Id);
    }
    console.log('  ✓ Top 8 of 16 Swiss finishers persisted cleanly; 8 eliminated players excluded');

    // Generate Stage 2 Single Elimination bracket -> must use ONLY those 8 qualifiers and Stage 2 BO3 matchFormat
    const bracketRes = await bracketsService.generate('t-swiss-to-se', 'user-org-1', undefined, s2Id);
    const s2Matches = Object.values(dbRef.current.bracketMatches).filter(
      (m: any) => m.bracketId === bracketRes.id,
    );
    const r1S2Matches = s2Matches
      .filter((m: any) => m.round === 1)
      .sort((a: any, b: any) => a.matchNumber - b.matchNumber);
    assert.equal(r1S2Matches.length, 4, 'Top 8 bracket must have 4 QF matches');

    const participantsInBracket = new Set<string>();
    for (const m of r1S2Matches as any[]) {
      assert.equal(m.matchFormat, MatchFormat.BO3, 'Stage 2 bracket matches must inherit Stage 2 BO3 rule');
      if (m.playerOneRegistrationId) participantsInBracket.add(m.playerOneRegistrationId);
      if (m.playerTwoRegistrationId) participantsInBracket.add(m.playerTwoRegistrationId);
    }
    assert.equal(participantsInBracket.size, 8);
    for (const id of participantsInBracket) {
      assert.ok(expectedTop8Ids.includes(id), `Non-qualifier ${id} appeared in Stage 2 bracket`);
      assert.ok(!expectedElimIds.includes(id), `Eliminated player ${id} appeared in Stage 2 bracket`);
    }
    // Verify seeding matchups in QF: 1v8, 4v5, 2v7, 3v6
    assert.deepEqual(
      r1S2Matches.map((m: any) => [m.playerOneRegistrationId, m.playerTwoRegistrationId]),
      [
        [expectedTop8Ids[0], expectedTop8Ids[7]],
        [expectedTop8Ids[3], expectedTop8Ids[4]],
        [expectedTop8Ids[1], expectedTop8Ids[6]],
        [expectedTop8Ids[2], expectedTop8Ids[5]],
      ],
      'Stage 2 QF matchups must follow 1v8, 4v5, 2v7, 3v6 Swiss seeding',
    );

    // Stage 1 Swiss matches still have BO1
    const s1Matches = Object.values(dbRef.current.bracketMatches).filter((m: any) => m.stageId === s1Id);
    assert.equal(s1Matches.length, 32);
    for (const m of s1Matches as any[]) {
      assert.equal(m.matchFormat, MatchFormat.BO1);
    }
    assert.equal(regs.length, 16);
    console.log('  ✓ Stage 2 BO3 bracket generated exclusively for Top 8 (1v8/4v5/2v7/3v6) while Stage 1 kept BO1');
  }

  // ---------------------------------------------------------------------------
  // TEST 3: Incomplete Swiss rounds/matches prevent finalization & advancement
  // ---------------------------------------------------------------------------
  console.log('\n[Test 3] Incomplete Swiss rounds & matches block finalization and advancement');
  {
    const dbRef = { current: createDb() };
    const { swissRoundService, tournamentsService, matchCompletionService } = createServices(dbRef);
    const { s1Id, s2Id } = seedMultiStageSwissTournament(dbRef.current, {
      tournamentId: 't-incomplete-swiss',
      stage2Format: TournamentFormat.SINGLE_ELIMINATION,
      qualificationCount: 4,
      playerCount: 8,
      swissRoundsCount: 3,
      prefix: 't3p',
    });

    const r1 = await swissRoundService.generateRoundOne('t-incomplete-swiss', 'user-org-1', s1Id);
    // Leave one match unfinished in Round 1
    const r1Matches = Object.values(dbRef.current.bracketMatches).filter(
      (m: any) => m.swissRoundId === r1.swissRound.id,
    );
    for (let i = 0; i < r1Matches.length - 1; i++) {
      const m: any = r1Matches[i];
      await matchCompletionService.completeMatch(m.id, 1, 0, 'user-org-1', 'A', undefined, undefined, undefined, s1Id);
    }

    await assert.rejects(
      () => swissRoundService.finalizeStage('t-incomplete-swiss', 'user-org-1', s1Id),
      /configured Swiss rounds.*must be completed first/i,
      'finalizeStage must reject when rounds or matches remain incomplete',
    );

    // Complete Round 1, generate Round 2 & complete, skip generating Round 3
    const lastR1: any = r1Matches[r1Matches.length - 1];
    await matchCompletionService.completeMatch(lastR1.id, 1, 0, 'user-org-1', 'A', undefined, undefined, undefined, s1Id);
    const r2 = await swissRoundService.generateNextRound('t-incomplete-swiss', 'user-org-1', s1Id);
    await completeSwissRoundMatches(dbRef, matchCompletionService, r2.swissRound.id, s1Id);

    await assert.rejects(
      () => swissRoundService.finalizeStage('t-incomplete-swiss', 'user-org-1', s1Id),
      /configured Swiss rounds \(3\) must be completed first/i,
      'finalizeStage must reject when configured Round 3 has not been generated yet',
    );

    // Even if stage status were manually forged to COMPLETED while Round 3 is missing, advanceStage rejects!
    dbRef.current.stages[s1Id].status = TournamentStatus.COMPLETED;
    await assert.rejects(
      () => tournamentsService.advanceStage('t-incomplete-swiss', 'user-org-1', { sourceStageId: s1Id, targetStageId: s2Id }),
      /has only 2 of 3 configured rounds/i,
      'advanceStage must verify all required Swiss rounds & matches even if stage status is COMPLETED',
    );

    // Restore stage to LIVE, generate Round 3, leave 1 match unfinished -> forge COMPLETED -> advanceStage rejects!
    dbRef.current.stages[s1Id].status = TournamentStatus.LIVE;
    const r3 = await swissRoundService.generateNextRound('t-incomplete-swiss', 'user-org-1', s1Id);
    const r3Matches = Object.values(dbRef.current.bracketMatches).filter(
      (m: any) => m.swissRoundId === r3.swissRound.id,
    );
    for (let i = 0; i < r3Matches.length - 1; i++) {
      const m: any = r3Matches[i];
      await matchCompletionService.completeMatch(m.id, 1, 0, 'user-org-1', 'A', undefined, undefined, undefined, s1Id);
    }
    await assert.rejects(
      () => swissRoundService.finalizeStage('t-incomplete-swiss', 'user-org-1', s1Id),
      /Unfinished matches exist/i,
      'finalizeStage must reject when final round has an unfinished match',
    );
    dbRef.current.stages[s1Id].status = TournamentStatus.COMPLETED;
    await assert.rejects(
      () => tournamentsService.advanceStage('t-incomplete-swiss', 'user-org-1', { sourceStageId: s1Id, targetStageId: s2Id }),
      /is not completed|unfinished|Unfinished matches/i,
      'advanceStage must reject when any Swiss match is unfinished',
    );
    assert.equal(Object.keys(dbRef.current.stageParticipants).length, 0);
    console.log('  ✓ Missing rounds and unfinished matches rejected by both finalizeStage and advanceStage');
  }

  // ---------------------------------------------------------------------------
  // TEST 4: Stage 2 Swiss standings calculated ONLY from its 8 assigned participants
  // ---------------------------------------------------------------------------
  console.log('\n[Test 4] Stage 2 Swiss standings & finalization strictly scoped to assigned qualifiers');
  {
    const dbRef = { current: createDb() };
    const {
      swissStandingsService,
      swissRoundService,
      tournamentsService,
      matchCompletionService,
    } = createServices(dbRef);
    const { s1Id, s2Id } = seedMultiStageSwissTournament(dbRef.current, {
      tournamentId: 't-swiss-to-swiss',
      stage2Format: TournamentFormat.SWISS,
      stage2MatchFormat: MatchFormat.BO3,
      qualificationCount: 8,
      playerCount: 16,
      swissRoundsCount: 4,
      stage2RoundsCount: 3,
      prefix: 't4p',
    });

    // Stage 2 cannot start Swiss before Stage 1 advances
    await assert.rejects(
      () => swissRoundService.generateRoundOne('t-swiss-to-swiss', 'user-org-1', s2Id),
      /requires qualified participants from the previous stage/i,
    );

    // Complete Stage 1 (4 rounds, 16 players -> top 8)
    const r1 = await swissRoundService.generateRoundOne('t-swiss-to-swiss', 'user-org-1', s1Id);
    await completeSwissRoundMatches(dbRef, matchCompletionService, r1.swissRound.id, s1Id);
    for (let r = 2; r <= 4; r++) {
      const rn = await swissRoundService.generateNextRound('t-swiss-to-swiss', 'user-org-1', s1Id);
      await completeSwissRoundMatches(dbRef, matchCompletionService, rn.swissRound.id, s1Id);
    }
    await swissRoundService.finalizeStage('t-swiss-to-swiss', 'user-org-1', s1Id);
    const adv = await tournamentsService.advanceStage('t-swiss-to-swiss', 'user-org-1', {
      sourceStageId: s1Id,
      targetStageId: s2Id,
    });
    const s2AssignedIds = new Set(adv.participants.map((p: any) => p.registrationId));
    assert.equal(s2AssignedIds.size, 8);

    // Generate Round 1 of Stage 2 Swiss
    const s2r1 = await swissRoundService.generateRoundOne('t-swiss-to-swiss', 'user-org-1', s2Id);
    assert.equal(s2r1.matches.length, 4, 'Stage 2 Swiss Round 1 must pair only 8 participants (4 matches)');

    const s2StandingsInitial = Object.values(dbRef.current.swissStandings).filter(
      (s: any) => s.stageId === s2Id,
    );
    assert.equal(
      s2StandingsInitial.length,
      8,
      'Stage 2 Swiss standings must contain ONLY 8 assigned qualifiers, NOT 16 tournament registrations',
    );
    for (const st of s2StandingsInitial as any[]) {
      assert.ok(s2AssignedIds.has(st.registrationId));
    }

    // Inject a stray eliminated participant standing into Stage 2 to verify recalculateStageStandings purges leakage
    const elimId = Object.keys(dbRef.current.registrations).find((id) => !s2AssignedIds.has(id))!;
    dbRef.current.swissStandings['stray-elim-row'] = {
      id: 'stray-elim-row',
      stageId: s2Id,
      registrationId: elimId,
      points: 99,
      wins: 10,
      losses: 0,
      draws: 0,
      buchholz: 0,
      medianBuchholz: 0,
      sonnebornBerger: 0,
      opponentIds: [],
      byesCount: 0,
      currentRank: 1,
    };

    // Complete Stage 2 Round 1 and run recalculateStageStandings
    await completeSwissRoundMatches(dbRef, matchCompletionService, s2r1.swissRound.id, s2Id);
    await swissStandingsService.recalculateStageStandings(s2Id);
    const recalcRes = await swissStandingsService.calculateStandings('t-swiss-to-swiss', s2Id);
    assert.equal(recalcRes.length, 8, 'recalculateStageStandings must purge stray rows and keep 8 qualifiers');
    assert.equal(
      Object.values(dbRef.current.swissStandings).some((s: any) => s.stageId === s2Id && s.registrationId === elimId),
      false,
      'Eliminated player standing must be removed from Stage 2 standings',
    );

    // Play remaining Stage 2 Swiss rounds & finalize Stage 2
    for (let r = 2; r <= 3; r++) {
      const rn = await swissRoundService.generateNextRound('t-swiss-to-swiss', 'user-org-1', s2Id);
      assert.equal(rn.matches.length, 4);
      await completeSwissRoundMatches(dbRef, matchCompletionService, rn.swissRound.id, s2Id);
    }
    const s2Final = await swissRoundService.finalizeStage('t-swiss-to-swiss', 'user-org-1', s2Id);
    assert.equal(s2Final.standings.length, 8, 'Stage 2 finalizeStage must validate against 8 assigned participants');
    assert.equal(dbRef.current.stages[s2Id].status, TournamentStatus.COMPLETED);
    assert.equal(
      dbRef.current.tournaments['t-swiss-to-swiss'].status,
      TournamentStatus.COMPLETED,
      'Final Stage 2 completion must mark the multi-stage tournament COMPLETED',
    );
    console.log('  ✓ Stage 2 Swiss strictly isolated to 8 qualifiers across round gen, recalculation & finalization');
  }

  // ---------------------------------------------------------------------------
  // TEST 5: Unresolved qualification cutoff tie (N vs N+1) rejected cleanly
  // ---------------------------------------------------------------------------
  console.log('\n[Test 5] Unresolved qualification cutoff tie (#8 vs #9) rejected without seed/UUID fallback');
  {
    const dbRef = { current: createDb() };
    const { tournamentsService } = createServices(dbRef);
    const { s1Id, s2Id, regs } = seedMultiStageSwissTournament(dbRef.current, {
      tournamentId: 't-cutoff-tie',
      stage2Format: TournamentFormat.SINGLE_ELIMINATION,
      qualificationCount: 8,
      playerCount: 16,
      swissRoundsCount: 2,
      prefix: 't5p',
    });

    // Construct completed 2-round Swiss state with exact tie at positions #8 and #9 (regs[7] seed=8 vs regs[8] seed=9)
    dbRef.current.stages[s1Id].status = TournamentStatus.COMPLETED;
    for (let r = 1; r <= 2; r++) {
      const srId = `sr-tie-${r}`;
      dbRef.current.swissRounds[srId] = {
        id: srId,
        stageId: s1Id,
        roundNumber: r,
        status: SwissRoundStatus.COMPLETED,
      };
      dbRef.current.bracketMatches[`m-tie-${r}`] = {
        id: `m-tie-${r}`,
        stageId: s1Id,
        swissRoundId: srId,
        round: r,
        matchNumber: 1,
        playerOneRegistrationId: regs[0].id,
        playerTwoRegistrationId: regs[1].id,
        winnerRegistrationId: regs[0].id,
        status: MatchStatus.COMPLETED,
      };
    }

    for (let i = 0; i < 16; i++) {
      const reg = regs[i];
      // Ranks 0..6 distinct clear scores (7..4 wins equiv); 7 and 8 IDENTICAL across ALL metrics; 9..15 lower
      let points = 12 - i;
      let buchholz = 20 - i;
      let medianBuchholz = 10 - i * 0.5;
      let sonnebornBerger = 15 - i * 0.5;
      let wins = 2;
      if (i === 7 || i === 8) {
        points = 2.0;
        buchholz = 4.0;
        medianBuchholz = 2.0;
        sonnebornBerger = 2.0;
        wins = 1;
      } else if (i > 8) {
        points = 1.0 - (i - 9) * 0.1;
        buchholz = 1.0;
        medianBuchholz = 0.5;
        sonnebornBerger = 0.5;
        wins = 0;
      }
      dbRef.current.swissStandings[`ss-tie-${i}`] = {
        id: `ss-tie-${i}`,
        stageId: s1Id,
        registrationId: reg.id,
        points,
        wins,
        losses: 2 - wins,
        draws: 0,
        buchholz,
        medianBuchholz,
        sonnebornBerger,
        opponentIds: [],
        byesCount: 0,
        currentRank: i + 1,
      };
    }

    await assert.rejects(
      () => tournamentsService.advanceStage('t-cutoff-tie', 'user-org-1', { sourceStageId: s1Id, targetStageId: s2Id }),
      /unresolved qualification tie at cutoff/i,
      'Cutoff tie between #8 and #9 must be rejected despite different seeds (8 vs 9) and UUIDs',
    );
    assert.equal(Object.keys(dbRef.current.stageParticipants).length, 0);

    // Non-cutoff tie (e.g., #4 vs #5 tied while cutoff #8 vs #9 is distinct) MUST advance cleanly!
    dbRef.current.swissStandings['ss-tie-7'].sonnebornBerger = 3.0; // Break #8 > #9 tie
    // Make #4 and #5 (#index 3 and 4) identical
    dbRef.current.swissStandings['ss-tie-4'] = {
      ...dbRef.current.swissStandings['ss-tie-3'],
      id: 'ss-tie-4',
      registrationId: regs[4].id,
      currentRank: 5,
    };
    const okAdv = await tournamentsService.advanceStage('t-cutoff-tie', 'user-org-1', {
      sourceStageId: s1Id,
      targetStageId: s2Id,
    });
    assert.equal(okAdv.qualifiedCount, 8);
    console.log('  ✓ Cutoff tie (#8 vs #9) rejected cleanly; non-cutoff tie (#4 vs #5) allowed to advance');
  }

  // ---------------------------------------------------------------------------
  // TEST 6 & 7: Idempotency on retry & Protection against overwriting target progress
  // ---------------------------------------------------------------------------
  console.log('\n[Test 6 & 7] Advancement idempotency & existing target-stage progress protection');
  {
    const dbRef = { current: createDb() };
    const { swissRoundService, bracketsService, tournamentsService, matchCompletionService } =
      createServices(dbRef);
    const { s1Id, s2Id } = seedMultiStageSwissTournament(dbRef.current, {
      tournamentId: 't-idemp-protect',
      stage2Format: TournamentFormat.DOUBLE_ELIMINATION,
      stage2MatchFormat: MatchFormat.BO3,
      qualificationCount: 4,
      playerCount: 8,
      swissRoundsCount: 3,
      prefix: 't6p',
    });

    const r1 = await swissRoundService.generateRoundOne('t-idemp-protect', 'user-org-1', s1Id);
    await completeSwissRoundMatches(dbRef, matchCompletionService, r1.swissRound.id, s1Id);
    const r2 = await swissRoundService.generateNextRound('t-idemp-protect', 'user-org-1', s1Id);
    await completeSwissRoundMatches(dbRef, matchCompletionService, r2.swissRound.id, s1Id);
    const r3 = await swissRoundService.generateNextRound('t-idemp-protect', 'user-org-1', s1Id);
    await completeSwissRoundMatches(dbRef, matchCompletionService, r3.swissRound.id, s1Id);
    await swissRoundService.finalizeStage('t-idemp-protect', 'user-org-1', s1Id);

    const first = await tournamentsService.advanceStage('t-idemp-protect', 'user-org-1', {
      sourceStageId: s1Id,
      targetStageId: s2Id,
    });
    assert.equal(first.alreadyAdvanced, false);
    assert.equal(first.qualifiedCount, 4);

    // Retry while Stage 2 is DRAFT with no generated artifacts -> strictly idempotent
    const second = await tournamentsService.advanceStage('t-idemp-protect', 'user-org-1', {
      sourceStageId: s1Id,
      targetStageId: s2Id,
    });
    assert.equal(second.alreadyAdvanced, true);
    assert.equal(second.qualifiedCount, 4);
    assert.deepEqual(
      second.participants.map((p: any) => p.registrationId),
      first.participants.map((p: any) => p.registrationId),
    );
    assert.equal(
      Object.values(dbRef.current.stageParticipants).filter((sp: any) => sp.stageId === s2Id).length,
      4,
      'Retry must never duplicate TournamentStageParticipant rows',
    );
    console.log('  ✓ Retrying advanceStage is strictly idempotent (zero duplicate rows)');

    // Generate Double Elimination Stage 2 bracket -> verify BO3 & 4 players, then verify advanceStage rejects overwrite
    const deBracket = await bracketsService.generate('t-idemp-protect', 'user-org-1', undefined, s2Id);
    const deMatches = Object.values(dbRef.current.bracketMatches).filter(
      (m: any) => m.bracketId === deBracket.id,
    );
    assert.ok(deMatches.length >= 4);
    for (const m of deMatches as any[]) {
      assert.equal(m.matchFormat, MatchFormat.BO3);
    }

    await assert.rejects(
      () => tournamentsService.advanceStage('t-idemp-protect', 'user-org-1', { sourceStageId: s1Id, targetStageId: s2Id }),
      /already has generated|already has status/i,
      'advanceStage must reject overwriting Stage 2 once target matches/bracket exist',
    );
    console.log('  ✓ Double Elimination BO3 generated for Top 4 and protected against re-advancement overwrite');
  }

  // ---------------------------------------------------------------------------
  // TEST 9: Existing single-stage Swiss tournament continues working
  // ---------------------------------------------------------------------------
  console.log('\n[Test 9] Existing single-stage Swiss tournament regression check');
  {
    const dbRef = { current: createDb() };
    const { swissRoundService, matchCompletionService } = createServices(dbRef);
    const tid = 't-single-swiss';
    const stageId = 'stage-single-swiss';
    dbRef.current.tournaments[tid] = {
      id: tid,
      organizerProfileId: 'org-1',
      name: 'Single Stage Swiss',
      slug: tid,
      gameTitle: 'Chess',
      format: TournamentFormat.SWISS,
      status: TournamentStatus.LIVE,
      currentStageId: stageId,
    };
    dbRef.current.ruleSets[tid] = {
      tournamentId: tid,
      matchFormat: MatchFormat.BO1,
      seedingMethod: SeedingMethod.MANUAL_SEED,
      byePlacement: ByePlacement.BOTTOM,
      scoreReporting: ScoreReporting.ORGANIZER_ONLY,
      allowDraws: true,
      swissRounds: 2,
      tiebreakMethod: 'BUCHHOLZ',
    };
    dbRef.current.stages[stageId] = {
      id: stageId,
      tournamentId: tid,
      name: 'Main Swiss Stage',
      order: 1,
      format: TournamentFormat.SWISS,
      status: TournamentStatus.LIVE,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.ALL_APPROVED,
    };
    seedPlayers(dbRef.current, tid, 6, 's9p');

    const r1 = await swissRoundService.generateRoundOne(tid, 'user-org-1');
    assert.equal(r1.matches.length, 3);
    await completeSwissRoundMatches(dbRef, matchCompletionService, r1.swissRound.id, stageId);

    const r2 = await swissRoundService.generateNextRound(tid, 'user-org-1');
    assert.equal(r2.matches.length, 3);
    await completeSwissRoundMatches(dbRef, matchCompletionService, r2.swissRound.id, stageId);

    const fin = await swissRoundService.finalizeStage(tid, 'user-org-1');
    assert.equal(fin.standings.length, 6);
    assert.equal(dbRef.current.stages[stageId].status, TournamentStatus.COMPLETED);
    assert.equal(dbRef.current.tournaments[tid].status, TournamentStatus.COMPLETED);
    assert.ok(dbRef.current.tournaments[tid].championRegistrationId);
    console.log('  ✓ Single-stage Swiss completed tournament & assigned championRegistrationId cleanly');
  }

  console.log('\n================================================================');
  console.log('ALL SWISS STAGE ADVANCEMENT VERIFICATION TESTS PASSED!');
  console.log('================================================================');
}

runTests().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
