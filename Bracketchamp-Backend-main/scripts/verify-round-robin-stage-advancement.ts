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
  RoundRobinRoundStatus,
  SwissRoundStatus,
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
        if (!rr) return false;
        if ((v as any).stageId && rr.stageId !== (v as any).stageId) return false;
        continue;
      }
      if (k === 'swissRound' && v && typeof v === 'object') {
        const sr = m.swissRoundId ? db.swissRounds[m.swissRoundId] : null;
        if (!sr) return false;
        if ((v as any).stageId && sr.stageId !== (v as any).stageId) return false;
        continue;
      }
      if (k === 'bracket' && v && typeof v === 'object') {
        const br = m.bracketId ? db.brackets[m.bracketId] : null;
        if (!br) return false;
        if (!matchesWhere(br, v)) return false;
        continue;
      }
      if (!matchesWhere(m, { [k]: v })) return false;
    }
    return true;
  };

  const enrichMatch = (m: any, include: any, db: InMemoryDb) => {
    const out: any = { ...m };
    if (include?.bracket) {
      out.bracket = m.bracketId ? enrichBracket(db.brackets[m.bracketId], include.bracket?.include, db) : null;
    }
    if (include?.stage) {
      out.stage = m.stageId ? enrichStage(db.stages[m.stageId], include.stage?.include, db) : null;
    }
    if (include?.roundRobinRound) {
      const rr = m.roundRobinRoundId ? db.roundRobinRounds[m.roundRobinRoundId] : null;
      out.roundRobinRound = rr
        ? {
            ...rr,
            stage:
              include.roundRobinRound?.include?.stage && rr.stageId
                ? enrichStage(db.stages[rr.stageId], include.roundRobinRound.include.stage.include, db)
                : undefined,
          }
        : null;
    }
    if (include?.swissRound) {
      const sr = m.swissRoundId ? db.swissRounds[m.swissRoundId] : null;
      out.swissRound = sr
        ? {
            ...sr,
            stage:
              include.swissRound?.include?.stage && sr.stageId
                ? enrichStage(db.stages[sr.stageId], include.swissRound.include.stage.include, db)
                : undefined,
          }
        : null;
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
      findUnique: async ({ where }: any) => dbRef.current.organizers[where.id] || null,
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
    tournamentSettings: {
      findUnique: async ({ where }: any) => {
        const db = dbRef.current;
        return db.settings[where.tournamentId] || null;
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
    tournamentStageRuleSet: {
      findUnique: async ({ where }: any) => {
        const db = dbRef.current;
        return Object.values(db.stageRuleSets).find((rs: any) => rs.stageId === where.stageId) || null;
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
        const list = Object.values(db.stages).filter((s: any) => matchesWhere(s, where));
        if (orderBy?.order === 'asc') list.sort((a: any, b: any) => a.order - b.order);
        return list[0] ? enrichStage(list[0], include, db) : null;
      },
      findMany: async ({ where, include, orderBy }: any) => {
        const db = dbRef.current;
        const list = Object.values(db.stages).filter((s: any) => matchesWhere(s, where));
        if (orderBy?.order === 'asc') list.sort((a: any, b: any) => a.order - b.order);
        if (orderBy?.order === 'desc') list.sort((a: any, b: any) => b.order - a.order);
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
      findUnique: async ({ where, include }: any) => {
        const db = dbRef.current;
        const found = db.roundRobinRounds[where?.id] || null;
        if (!found) return null;
        const out: any = { ...found };
        if (include?.matches) {
          out.matches = Object.values(db.bracketMatches)
            .filter((m: any) => m.roundRobinRoundId === found.id)
            .sort((a: any, b: any) => a.matchNumber - b.matchNumber);
        }
        return out;
      },
      findFirst: async ({ where, include, orderBy }: any) => {
        const db = dbRef.current;
        const list = Object.values(db.roundRobinRounds).filter((r: any) => matchesWhere(r, where));
        if (orderBy?.roundNumber === 'asc') list.sort((a: any, b: any) => a.roundNumber - b.roundNumber);
        const found = list[0];
        if (!found) return null;
        const out: any = { ...found };
        if (include?.matches) {
          out.matches = Object.values(db.bracketMatches).filter((m: any) => m.roundRobinRoundId === found.id);
        }
        return out;
      },
      findMany: async ({ where, include, orderBy }: any) => {
        const db = dbRef.current;
        const list = Object.values(db.roundRobinRounds).filter((r: any) => matchesWhere(r, where));
        if (orderBy?.roundNumber === 'asc') list.sort((a: any, b: any) => a.roundNumber - b.roundNumber);
        return list.map((r: any) => {
          const out: any = { ...r };
          if (include?.matches) {
            out.matches = Object.values(db.bracketMatches)
              .filter((m: any) => m.roundRobinRoundId === r.id)
              .sort((a: any, b: any) => a.matchNumber - b.matchNumber);
          }
          return out;
        });
      },
      create: async ({ data }: any) => {
        const db = dbRef.current;
        const dup = Object.values(db.roundRobinRounds).find(
          (r: any) => r.stageId === data.stageId && r.roundNumber === data.roundNumber,
        );
        if (dup) {
          const err: any = new Error(
            `Unique constraint failed on RoundRobinRound(stageId=${data.stageId}, roundNumber=${data.roundNumber})`,
          );
          err.code = 'P2002';
          throw err;
        }
        const id = data.id || randomUUID();
        const created = { id, ...data };
        db.roundRobinRounds[id] = created;
        return { ...created };
      },
      update: async ({ where, data }: any) => {
        const db = dbRef.current;
        const r = db.roundRobinRounds[where.id];
        if (!r) throw new Error(`RoundRobinRound ${where.id} not found`);
        Object.assign(r, data);
        return { ...r };
      },
      updateMany: async ({ where, data }: any) => {
        const db = dbRef.current;
        let count = 0;
        for (const r of Object.values(db.roundRobinRounds) as any[]) {
          if (matchesWhere(r, where)) {
            Object.assign(r, data);
            count++;
          }
        }
        return { count };
      },
      deleteMany: async ({ where }: any) => {
        const db = dbRef.current;
        let count = 0;
        for (const [id, r] of Object.entries(db.roundRobinRounds)) {
          if (matchesWhere(r, where)) {
            delete db.roundRobinRounds[id];
            count++;
          }
        }
        return { count };
      },
    },
    roundRobinStanding: {
      findMany: async ({ where, include, orderBy }: any) => {
        const db = dbRef.current;
        const list = Object.values(db.roundRobinStandings).filter((s: any) => matchesWhere(s, where));
        if (orderBy?.currentRank === 'asc') {
          list.sort((a: any, b: any) => a.currentRank - b.currentRank);
        }
        return list.map((s: any) => ({
          ...s,
          registration: include?.registration ? db.registrations[s.registrationId] || null : undefined,
        }));
      },
      create: async ({ data }: any) => {
        const db = dbRef.current;
        const id = data.id || randomUUID();
        const created = {
          id,
          groupId: null,
          pointsFor: 0,
          pointsAgainst: 0,
          scoreDifference: 0,
          winPercentage: 0,
          ...data,
        };
        db.roundRobinStandings[id] = created;
        return { ...created };
      },
      update: async ({ where, data }: any) => {
        const db = dbRef.current;
        const s = db.roundRobinStandings[where.id];
        if (!s) throw new Error(`RoundRobinStanding ${where.id} not found`);
        Object.assign(s, data);
        return { ...s };
      },
      upsert: async ({ where, update, create }: any) => {
        const db = dbRef.current;
        const key = where?.stageId_registrationId;
        const existing: any = Object.values(db.roundRobinStandings).find(
          (s: any) => s.stageId === key.stageId && s.registrationId === key.registrationId,
        );
        if (existing) {
          Object.assign(existing, update);
          return { ...existing };
        }
        const id = create.id || randomUUID();
        const created = { id, ...create };
        db.roundRobinStandings[id] = created;
        return { ...created };
      },
      deleteMany: async ({ where }: any) => {
        const db = dbRef.current;
        let count = 0;
        for (const [id, s] of Object.entries(db.roundRobinStandings)) {
          if (matchesWhere(s, where)) {
            delete db.roundRobinStandings[id];
            count++;
          }
        }
        return { count };
      },
    },
    swissRound: {
      findUnique: async ({ where, include }: any) => {
        const db = dbRef.current;
        const found = where?.id
          ? db.swissRounds[where.id] || null
          : Object.values(db.swissRounds).find(
              (r: any) =>
                r.stageId === where?.stageId_roundNumber?.stageId &&
                r.roundNumber === where?.stageId_roundNumber?.roundNumber,
            ) || null;
        if (!found) return null;
        const out: any = { ...found };
        if (include?.matches) {
          out.matches = Object.values(db.bracketMatches).filter((m: any) => m.swissRoundId === found.id);
        }
        return out;
      },
      findFirst: async ({ where, orderBy }: any) => {
        const db = dbRef.current;
        const list = Object.values(db.swissRounds).filter((r: any) => matchesWhere(r, where));
        if (orderBy?.roundNumber === 'desc') list.sort((a: any, b: any) => b.roundNumber - a.roundNumber);
        if (orderBy?.roundNumber === 'asc') list.sort((a: any, b: any) => a.roundNumber - b.roundNumber);
        return list[0] ? { ...list[0] } : null;
      },
      findMany: async ({ where, include, orderBy }: any) => {
        const db = dbRef.current;
        const list = Object.values(db.swissRounds).filter((r: any) => matchesWhere(r, where));
        if (orderBy?.roundNumber === 'asc') list.sort((a: any, b: any) => a.roundNumber - b.roundNumber);
        if (orderBy?.roundNumber === 'desc') list.sort((a: any, b: any) => b.roundNumber - a.roundNumber);
        return list.map((r: any) => ({
          ...r,
          matches: include?.matches
            ? Object.values(db.bracketMatches).filter((m: any) => m.swissRoundId === r.id)
            : undefined,
        }));
      },
      create: async ({ data }: any) => {
        const db = dbRef.current;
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
        const key = where?.stageId_registrationId;
        if (key) {
          return (
            Object.values(db.swissStandings).find(
              (s: any) => s.stageId === key.stageId && s.registrationId === key.registrationId,
            ) || null
          );
        }
        return db.swissStandings[where.id] || null;
      },
      findMany: async ({ where, include, orderBy }: any) => {
        const db = dbRef.current;
        const list = Object.values(db.swissStandings).filter((s: any) => matchesWhere(s, where));
        if (Array.isArray(orderBy)) {
          const primary = orderBy[0];
          if (primary?.currentRank === 'asc') {
            list.sort((a: any, b: any) => (a.currentRank ?? 999) - (b.currentRank ?? 999));
          } else if (primary?.points === 'desc') {
            list.sort((a: any, b: any) => (b.points ?? 0) - (a.points ?? 0));
          }
        } else if (orderBy?.currentRank === 'asc') {
          list.sort((a: any, b: any) => a.currentRank - b.currentRank);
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
          scoreGroup: 0,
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
        const created = {
          buchholz: 0,
          medianBuchholz: 0,
          sonnebornBerger: 0,
          opponentIds: [],
          byesCount: 0,
          scoreGroup: 0,
          ...create,
          id,
        };
        db.swissStandings[id] = created;
        return { ...created };
      },
      update: async ({ where, data }: any) => {
        const db = dbRef.current;
        let s: any = where?.id ? db.swissStandings[where.id] : null;
        if (!s && where?.stageId_registrationId) {
          s = Object.values(db.swissStandings).find(
            (st: any) =>
              st.stageId === where.stageId_registrationId.stageId &&
              st.registrationId === where.stageId_registrationId.registrationId,
          );
        }
        if (!s) throw new Error(`SwissStanding not found`);
        Object.assign(s, data);
        return { ...s };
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
        const p = Object.values(db.pairingHistory).find((ph: any) => matchesWhere(ph, where));
        return p ? { ...p } : null;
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
      updateMany: async ({ where, data }: any) => {
        const db = dbRef.current;
        let count = 0;
        for (const p of Object.values(db.pairingHistory) as any[]) {
          if (matchesWhere(p, where)) {
            Object.assign(p, data);
            count++;
          }
        }
        return { count };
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
        return m ? enrichMatch(m, include, db) : null;
      },
      findFirst: async ({ where, include }: any) => {
        const db = dbRef.current;
        const m = Object.values(db.bracketMatches).find((bm: any) =>
          matchBracketMatchWhere(bm, where, db),
        );
        return m ? enrichMatch(m, include, db) : null;
      },
      findMany: async ({ where, include }: any) => {
        const db = dbRef.current;
        return Object.values(db.bracketMatches)
          .filter((m: any) => matchBracketMatchWhere(m, where, db))
          .map((m: any) => enrichMatch(m, include, db));
      },
      count: async ({ where }: any) => {
        const db = dbRef.current;
        return Object.values(db.bracketMatches).filter((m: any) =>
          matchBracketMatchWhere(m, where, db),
        ).length;
      },
      create: async ({ data }: any) => {
        const db = dbRef.current;
        const id = data.id || randomUUID();
        const created = { id, groupId: null, ...data };
        db.bracketMatches[id] = created;
        return { ...created };
      },
      createMany: async ({ data }: any) => {
        const db = dbRef.current;
        for (const item of data) {
          const id = item.id || randomUUID();
          db.bracketMatches[id] = { playerOneScore: 0, playerTwoScore: 0, groupId: null, ...item, id };
        }
        return { count: data.length };
      },
      update: async ({ where, data, include }: any) => {
        const db = dbRef.current;
        const m = db.bracketMatches[where.id];
        if (!m) throw new Error(`BracketMatch ${where.id} not found`);
        Object.assign(m, data);
        return enrichMatch(m, include, db);
      },
    },
    matchDispute: { findFirst: async () => null },
    user: {
      findUnique: async ({ where }: any) => {
        if (where.id === 'user-org-1') return { id: 'user-org-1', role: 'ORGANIZER' };
        return null;
      },
    },
  });

  return buildClient();
}

async function expectReject(fn: () => Promise<any>, expectedSubstring: string, label: string) {
  let rejected = false;
  try {
    await fn();
  } catch (err: any) {
    rejected = true;
    const msg = String(err?.message || err);
    assert(
      msg.toLowerCase().includes(expectedSubstring.toLowerCase()),
      `[${label}] Expected error containing "${expectedSubstring}", got "${msg}"`,
    );
  }
  assert(rejected, `[${label}] Expected rejection, but succeeded`);
}

function seedPlayers(db: InMemoryDb, tournamentId: string, count: number, prefix = 'p') {
  const regs: any[] = [];
  for (let i = 1; i <= count; i++) {
    const id = `${tournamentId}-reg-${prefix}-${i}`;
    const reg = {
      id,
      tournamentId,
      playerProfileId: `${prefix}-profile-${i}`,
      userId: `${prefix}-user-${i}`,
      seed: i,
      status: RegistrationStatus.APPROVED,
      createdAt: new Date(Date.now() + i * 1000),
      playerProfile: {
        id: `${prefix}-profile-${i}`,
        displayName: `Player ${i}`,
      },
    };
    db.registrations[id] = reg;
    regs.push(reg);
  }
  return regs;
}

function extractPlayerNumber(regId: string): number {
  const match = /-(\d+)$/.exec(regId);
  return match ? parseInt(match[1], 10) : 999;
}

async function main() {
  console.log('====================================================================');
  console.log('AUTHORITATIVE ROUND ROBIN STAGE ADVANCEMENT VERIFICATION');
  console.log('====================================================================');

  const dbRef = { current: createDb() };
  const prisma = createPrismaAdapter(dbRef);
  const cacheService = {
    wrap: async (_k: string, _ttl: number, fn: any) => fn(),
    invalidateStage: async () => undefined,
    invalidateBracket: async () => undefined,
    invalidateTournament: async () => undefined,
    invalidateTournamentSummary: async () => undefined,
    del: async () => undefined,
  } as unknown as CacheService;
  const auditLogsService: any = {
    recordLog: async (userId: string, action: string, entityType: string, entityId: string, details: any) => {
      dbRef.current.auditLogs.push({ userId, action, entityType, entityId, details });
    },
  };
  const notificationsService: any = { notify: async () => undefined };
  const webhooksService: any = { trigger: async () => undefined };

  const rrTieBreaker = new RoundRobinTieBreakerService();
  const rrValidation = new RoundRobinValidationService(prisma);
  const rrFixture = new RoundRobinFixtureService(prisma, rrValidation);
  const rrStandings = new RoundRobinStandingsService(prisma, rrValidation, rrTieBreaker, cacheService, {} as any);
  const rrRound = new RoundRobinRoundService(prisma, rrValidation, rrStandings, rrFixture, cacheService);

  const swissTieBreaker = new SwissTieBreakerService(prisma);
  const swissStandings = new SwissStandingsService(prisma, swissTieBreaker);
  const swissRound = new SwissRoundService(prisma, swissStandings, swissTieBreaker, cacheService);

  const bracketsService = new BracketsService(prisma, cacheService);
  const matchCompletionService = new MatchCompletionService(
    prisma,
    swissStandings,
    rrStandings,
    notificationsService,
    auditLogsService,
    cacheService,
  );
  const tournamentsService = new TournamentsService(
    prisma,
    rrFixture,
    rrStandings,
    bracketsService,
    auditLogsService,
    webhooksService,
    cacheService,
  );

  // =========================================================================
  // SCENARIO 1, 2, 5, 6, 7, 11, 13: 8-player RR -> Top 4 -> SE (BO3)
  // =========================================================================
  console.log('\n[1/2/5/6/7/11/13] 8-player Round Robin (Top 4) -> Single Elimination (BO3)');
  const t1Id = 't-rr-top4';
  const t1S1Id = 't-rr-top4-s1';
  const t1S2Id = 't-rr-top4-s2';
  dbRef.current.tournaments[t1Id] = {
    id: t1Id,
    name: '8P RR to Top 4 SE',
    gameTitle: 'Chess',
    organizerProfileId: 'org-1',
    format: TournamentFormat.MULTI_STAGE,
    status: TournamentStatus.REGISTRATION_CLOSED,
    currentStageId: t1S1Id,
  };
  dbRef.current.ruleSets[t1Id] = {
    id: 'rs-t1',
    tournamentId: t1Id,
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.MANUAL,
    scoreReporting: ScoreReporting.ORGANIZER_ONLY,
    byePlacement: ByePlacement.BOTTOM_SEED,
    roundRobinType: 'SINGLE',
    rrWinPoints: 3,
    rrDrawPoints: 1,
    rrLossPoints: 0,
    rrHomeAway: true,
    allowDraws: true,
  };
  dbRef.current.stages[t1S1Id] = {
    id: t1S1Id,
    tournamentId: t1Id,
    name: 'Group League RR',
    order: 1,
    format: TournamentFormat.ROUND_ROBIN,
    status: TournamentStatus.LIVE,
    configStatus: StageConfigStatus.CONFIGURED,
    participantSource: StageParticipantSource.REGISTRATION_POOL,
    qualificationRule: 'TOP_4',
    qualificationCount: 4,
  };
  dbRef.current.stageRuleSets['srs-t1-1'] = {
    id: 'srs-t1-1',
    stageId: t1S1Id,
    matchFormat: MatchFormat.BO2,
    seedingMethod: SeedingMethod.MANUAL,
    scoreReporting: ScoreReporting.ORGANIZER_ONLY,
    roundRobinType: 'SINGLE',
    rrWinPoints: 3,
    rrDrawPoints: 1,
    rrLossPoints: 0,
    rrHomeAway: true,
    allowDraws: true,
  };
  dbRef.current.stages[t1S2Id] = {
    id: t1S2Id,
    tournamentId: t1Id,
    name: 'Top 4 Playoffs',
    order: 2,
    format: TournamentFormat.SINGLE_ELIMINATION,
    status: TournamentStatus.DRAFT,
    configStatus: StageConfigStatus.CONFIGURED,
    participantSource: StageParticipantSource.PREVIOUS_STAGE,
    seedingOption: StageSeedingOption.RESEED,
  };
  dbRef.current.stageRuleSets['srs-t1-2'] = {
    id: 'srs-t1-2',
    stageId: t1S2Id,
    matchFormat: MatchFormat.BO3,
    seedingMethod: SeedingMethod.MANUAL,
    scoreReporting: ScoreReporting.ORGANIZER_ONLY,
    byePlacement: ByePlacement.TOP_SEED,
  };
  seedPlayers(dbRef.current, t1Id, 8);

  // Scenario 7: Reject generating Stage 2 before Stage 1 is advanced
  await expectReject(
    () => bracketsService.generate(t1Id, 'user-org-1', undefined, t1S2Id),
    'Advance the previous stage first',
    'Block Stage 2 generation before RR Stage 1 advancement',
  );

  await rrRound.initializeStage(t1Id, 'user-org-1', t1S1Id);

  const t1S1Matches = Object.values(dbRef.current.bracketMatches).filter(
    (m: any) => m.stageId === t1S1Id,
  );
  assert.equal(t1S1Matches.length, 28, '8 players Single RR = 28 matches across 7 rounds');

  // Complete all except 1 match -> verify finalize and advance reject incomplete fixtures (Scenario 5)
  for (let i = 0; i < t1S1Matches.length - 1; i++) {
    const m = t1S1Matches[i];
    const n1 = extractPlayerNumber(m.playerOneRegistrationId);
    const n2 = extractPlayerNumber(m.playerTwoRegistrationId);
    // Deliberately make higher player numbers (#8, #7, #6, #5) WIN instead of registration/seed order (#1..#4)!
    const p1Wins = n1 > n2;
    await matchCompletionService.completeMatch(
      m.id,
      p1Wins ? 2 : 0,
      p1Wins ? 0 : 2,
      'user-org-1',
      p1Wins ? 'A' : 'B',
    );
  }

  await expectReject(
    () => rrRound.finalizeStage(t1Id, 'user-org-1', t1S1Id),
    'unfinished matches',
    'Reject RR finalization with incomplete fixture',
  );
  await expectReject(
    () => tournamentsService.advanceStage(t1Id, 'user-org-1', { sourceStageId: t1S1Id }),
    'is not COMPLETED',
    'Reject advancement while RR stage is not completed',
  );

  // Even if tournament status were marked COMPLETED prematurely while sourceStage.status !== COMPLETED, advanceStage must reject!
  const lastM = t1S1Matches[t1S1Matches.length - 1];
  {
    const n1 = extractPlayerNumber(lastM.playerOneRegistrationId);
    const n2 = extractPlayerNumber(lastM.playerTwoRegistrationId);
    const p1Wins = n1 > n2;
    await matchCompletionService.completeMatch(
      lastM.id,
      p1Wins ? 2 : 0,
      p1Wins ? 0 : 2,
      'user-org-1',
      p1Wins ? 'A' : 'B',
    );
  }

  // Scenario 6: All fixtures completed, but finalizeStage NOT called yet (even with forged tournament COMPLETED)
  dbRef.current.tournaments[t1Id].status = TournamentStatus.COMPLETED;
  await expectReject(
    () => tournamentsService.advanceStage(t1Id, 'user-org-1', { sourceStageId: t1S1Id }),
    'is not COMPLETED',
    'Do not rely on tournament.status when source RR stage is unfinalized',
  );
  dbRef.current.tournaments[t1Id].status = TournamentStatus.LIVE;

  // Finalize Stage 1 -> tournament MUST stay LIVE (subsequent Stage 2 exists)
  const t1Fin = await rrRound.finalizeStage(t1Id, 'user-org-1', t1S1Id);
  assert.equal(dbRef.current.stages[t1S1Id].status, TournamentStatus.COMPLETED);
  assert.equal(dbRef.current.tournaments[t1Id].status, TournamentStatus.LIVE);
  assert.equal(t1Fin.standings[0].registrationId, `${t1Id}-reg-p-8`);

  // Advance Stage 1 -> Stage 2
  const t1Adv = await tournamentsService.advanceStage(t1Id, 'user-org-1', {
    sourceStageId: t1S1Id,
    targetStageId: t1S2Id,
  });
  assert.equal(t1Adv.alreadyAdvanced, false);
  assert.equal(t1Adv.qualifiedCount, 4);
  assert.equal(t1Adv.targetMatchFormat, MatchFormat.BO3);
  assert.equal(dbRef.current.tournaments[t1Id].currentStageId, t1S2Id);

  const expectedTop4 = [`${t1Id}-reg-p-8`, `${t1Id}-reg-p-7`, `${t1Id}-reg-p-6`, `${t1Id}-reg-p-5`];
  assert.deepEqual(
    t1Adv.participants.map((p: any) => p.registrationId),
    expectedTop4,
    'Standings rank #8, #7, #6, #5 must advance (NOT seed order #1..#4)',
  );

  // Scenario 2: Non-qualified participants (#1..#4) must NOT be in TournamentStageParticipant
  const t1S2Participants = Object.values(dbRef.current.stageParticipants).filter(
    (sp: any) => sp.stageId === t1S2Id,
  );
  assert.equal(t1S2Participants.length, 4);
  for (const sp of t1S2Participants) {
    assert(expectedTop4.includes(sp.registrationId));
  }

  // Scenario 13: Idempotency on repeated advanceStage
  const t1AdvRepeat = await tournamentsService.advanceStage(t1Id, 'user-org-1', {
    sourceStageId: t1S1Id,
    targetStageId: t1S2Id,
  });
  assert.equal(t1AdvRepeat.alreadyAdvanced, true);
  assert.equal(
    Object.values(dbRef.current.stageParticipants).filter((sp: any) => sp.stageId === t1S2Id).length,
    4,
  );

  // Generate Stage 2 Single Elimination bracket -> must contain ONLY Top 4 and use BO3
  const t1S2Bracket = await bracketsService.generate(t1Id, 'user-org-1', undefined, t1S2Id);
  assert.equal(t1S2Bracket.matchFormat, MatchFormat.BO3);
  assert.equal(t1S2Bracket.matches.length, 3, '4-player SE = 2 semis + 1 final');
  const s2BracketPlayers = new Set<string>();
  for (const m of t1S2Bracket.matches) {
    if (m.playerOneRegistrationId) s2BracketPlayers.add(m.playerOneRegistrationId);
    if (m.playerTwoRegistrationId) s2BracketPlayers.add(m.playerTwoRegistrationId);
    assert.equal(m.matchFormat, MatchFormat.BO3);
  }
  assert.equal(s2BracketPlayers.size, 4);
  for (const id of s2BracketPlayers) {
    assert(expectedTop4.includes(id), `Eliminated player ${id} leaked into Stage 2!`);
  }

  // Scenario 14 (Target stage protection): Reject advancing once Stage 2 has generated matches
  await expectReject(
    () => tournamentsService.advanceStage(t1Id, 'user-org-1', { sourceStageId: t1S1Id, targetStageId: t1S2Id }),
    'already has generated',
    'Reject advanceStage after Stage 2 bracket generated',
  );
  console.log('  ✓ Top 4 qualifiers (#8..#5) advanced accurately, isolated in Stage 2 BO3 SE, idempotent & protected');

  // =========================================================================
  // SCENARIO 3 & 4: Top 2, Top 3, and Top 1 configurable counts
  // =========================================================================
  console.log('\n[3/4] Configurable qualification counts: Top 2 (6P) and Top 3 (5P odd + BYE)');
  const t2Id = 't-rr-top2';
  const t2S1Id = 't-rr-top2-s1';
  const t2S2Id = 't-rr-top2-s2';
  dbRef.current.tournaments[t2Id] = {
    id: t2Id,
    name: '6P RR to Top 2 Final',
    gameTitle: 'Chess',
    organizerProfileId: 'org-1',
    format: TournamentFormat.MULTI_STAGE,
    status: TournamentStatus.LIVE,
    currentStageId: t2S1Id,
  };
  dbRef.current.ruleSets[t2Id] = {
    id: 'rs-t2',
    tournamentId: t2Id,
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.MANUAL,
    scoreReporting: ScoreReporting.ORGANIZER_ONLY,
    roundRobinType: 'SINGLE',
    rrWinPoints: 3,
    rrDrawPoints: 1,
    rrLossPoints: 0,
    rrHomeAway: true,
    allowDraws: true,
  };
  dbRef.current.stages[t2S1Id] = {
    id: t2S1Id,
    tournamentId: t2Id,
    name: '6P Round Robin',
    order: 1,
    format: TournamentFormat.ROUND_ROBIN,
    status: TournamentStatus.LIVE,
    configStatus: StageConfigStatus.CONFIGURED,
    participantSource: StageParticipantSource.REGISTRATION_POOL,
    qualificationCount: 2,
  };
  dbRef.current.stageRuleSets['srs-t2-1'] = {
    id: 'srs-t2-1',
    stageId: t2S1Id,
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.MANUAL,
    roundRobinType: 'SINGLE',
    rrWinPoints: 3,
    rrDrawPoints: 1,
    rrLossPoints: 0,
    rrHomeAway: true,
  };
  dbRef.current.stages[t2S2Id] = {
    id: t2S2Id,
    tournamentId: t2Id,
    name: 'Grand Final SE',
    order: 2,
    format: TournamentFormat.SINGLE_ELIMINATION,
    status: TournamentStatus.DRAFT,
    configStatus: StageConfigStatus.CONFIGURED,
    participantSource: StageParticipantSource.PREVIOUS_STAGE,
    seedingOption: StageSeedingOption.RESEED,
  };
  dbRef.current.stageRuleSets['srs-t2-2'] = {
    id: 'srs-t2-2',
    stageId: t2S2Id,
    matchFormat: MatchFormat.BO5,
    seedingMethod: SeedingMethod.MANUAL,
    byePlacement: ByePlacement.TOP_SEED,
  };
  seedPlayers(dbRef.current, t2Id, 6);
  await rrRound.initializeStage(t2Id, 'user-org-1', t2S1Id);

  const t2Matches = Object.values(dbRef.current.bracketMatches).filter((m: any) => m.stageId === t2S1Id);
  assert.equal(t2Matches.length, 15, '6 players Single RR = 15 matches across 5 rounds');
  for (const m of t2Matches) {
    const n1 = extractPlayerNumber(m.playerOneRegistrationId);
    const n2 = extractPlayerNumber(m.playerTwoRegistrationId);
    const p1Wins = n1 < n2;
    await matchCompletionService.completeMatch(
      m.id,
      p1Wins ? 1 : 0,
      p1Wins ? 0 : 1,
      'user-org-1',
      p1Wins ? 'A' : 'B',
    );
  }
  await rrRound.finalizeStage(t2Id, 'user-org-1', t2S1Id);
  const t2Adv = await tournamentsService.advanceStage(t2Id, 'user-org-1');
  assert.equal(t2Adv.qualifiedCount, 2);
  assert.deepEqual(
    t2Adv.participants.map((p: any) => p.registrationId),
    [`${t2Id}-reg-p-1`, `${t2Id}-reg-p-2`],
  );
  const t2S2Bracket = await bracketsService.generate(t2Id, 'user-org-1', undefined, t2S2Id);
  assert.equal(t2S2Bracket.matches.length, 1, 'Top 2 Single Elimination = 1 Grand Final match');
  assert.equal(t2S2Bracket.matches[0].matchFormat, MatchFormat.BO5);

  // Odd 5-player Round Robin with BYEs -> Top 3 -> Stage 2 Double Round Robin!
  const t3Id = 't-rr-top3-odd';
  const t3S1Id = 't-rr-top3-s1';
  const t3S2Id = 't-rr-top3-s2';
  dbRef.current.tournaments[t3Id] = {
    id: t3Id,
    name: '5P Odd RR (Top 3) -> Stage 2 Double RR',
    gameTitle: 'Chess',
    organizerProfileId: 'org-1',
    format: TournamentFormat.MULTI_STAGE,
    status: TournamentStatus.LIVE,
    currentStageId: t3S1Id,
  };
  dbRef.current.ruleSets[t3Id] = {
    id: 'rs-t3',
    tournamentId: t3Id,
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.MANUAL,
    scoreReporting: ScoreReporting.ORGANIZER_ONLY,
    roundRobinType: 'SINGLE',
    rrWinPoints: 3,
    rrDrawPoints: 1,
    rrLossPoints: 0,
    rrHomeAway: true,
    allowDraws: true,
  };
  dbRef.current.stages[t3S1Id] = {
    id: t3S1Id,
    tournamentId: t3Id,
    name: '5P Odd RR',
    order: 1,
    format: TournamentFormat.ROUND_ROBIN,
    status: TournamentStatus.LIVE,
    configStatus: StageConfigStatus.CONFIGURED,
    participantSource: StageParticipantSource.REGISTRATION_POOL,
    qualificationRule: 'TOP_3', // resolved via normalizeQualificationRule without explicit qualificationCount
  };
  dbRef.current.stageRuleSets['srs-t3-1'] = {
    id: 'srs-t3-1',
    stageId: t3S1Id,
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.MANUAL,
    roundRobinType: 'SINGLE',
    rrWinPoints: 3,
    rrDrawPoints: 1,
    rrLossPoints: 0,
    rrHomeAway: true,
    allowDraws: true,
  };
  dbRef.current.stages[t3S2Id] = {
    id: t3S2Id,
    tournamentId: t3Id,
    name: 'Top 3 Finals RR (Double)',
    order: 2,
    format: TournamentFormat.ROUND_ROBIN,
    status: TournamentStatus.DRAFT,
    configStatus: StageConfigStatus.CONFIGURED,
    participantSource: StageParticipantSource.PREVIOUS_STAGE,
    seedingOption: StageSeedingOption.RESEED,
  };
  dbRef.current.stageRuleSets['srs-t3-2'] = {
    id: 'srs-t3-2',
    stageId: t3S2Id,
    matchFormat: MatchFormat.BO3,
    seedingMethod: SeedingMethod.MANUAL,
    roundRobinType: 'DOUBLE',
    rrWinPoints: 2,
    rrDrawPoints: 1,
    rrLossPoints: 0,
    rrHomeAway: true,
    allowDraws: true,
  };
  seedPlayers(dbRef.current, t3Id, 5);

  // Scenario 7b: Stage 2 initialized via RoundRobinRoundService.initializeStage MUST fail before advancement
  await expectReject(
    () => rrRound.initializeStage(t3Id, 'user-org-1', t3S2Id),
    'Advance the previous stage first',
    'Block RR Stage 2 initializeStage before Stage 1 advancement',
  );

  await rrRound.initializeStage(t3Id, 'user-org-1', t3S1Id);
  const t3S1Matches = Object.values(dbRef.current.bracketMatches).filter((m: any) => m.stageId === t3S1Id);
  const byeCountS1 = t3S1Matches.filter((m: any) => m.isBye).length;
  assert.equal(byeCountS1, 5, '5 players Single RR = 5 BYE fixtures (1 per player)');
  for (const m of t3S1Matches) {
    if (m.isBye) continue;
    const n1 = extractPlayerNumber(m.playerOneRegistrationId);
    const n2 = extractPlayerNumber(m.playerTwoRegistrationId);
    // Players 5 > 4 > 3 > 2 > 1 win ordering
    const p1Wins = n1 > n2;
    await matchCompletionService.completeMatch(
      m.id,
      p1Wins ? 2 : 0,
      p1Wins ? 0 : 2,
      'user-org-1',
      p1Wins ? 'A' : 'B',
    );
  }
  await rrRound.finalizeStage(t3Id, 'user-org-1', t3S1Id);
  const t3Adv = await tournamentsService.advanceStage(t3Id, 'user-org-1', { sourceStageId: t3S1Id });
  assert.equal(t3Adv.qualifiedCount, 3);
  const expectedTop3 = [`${t3Id}-reg-p-5`, `${t3Id}-reg-p-4`, `${t3Id}-reg-p-3`];
  assert.deepEqual(
    t3Adv.participants.map((p: any) => p.registrationId),
    expectedTop3,
  );

  // Scenario 12: Initialize Stage 2 ROUND_ROBIN via RoundRobinRoundService.initializeStage!
  // Only the 3 qualified participants must enter Stage 2, using Stage 2 DOUBLE RR (2 * 3 = 6 rounds for odd 3 players)
  const t3S2Init = await rrRound.initializeStage(t3Id, 'user-org-1', t3S2Id);
  assert.equal(t3S2Init.totalRounds, 6, '3 players Double RR = 6 rounds (3 base * 2)');
  const t3S2StandingsBefore = await rrStandings.getStandings(t3Id, t3S2Id);
  assert.equal(t3S2StandingsBefore.length, 3, 'Stage 2 RR standings must contain ONLY 3 qualifiers');
  assert.deepEqual(
    new Set(t3S2StandingsBefore.map((s: any) => s.registrationId)),
    new Set(expectedTop3),
  );
  // Complete Stage 2 real matches & finalize Stage 2 -> marks tournament COMPLETED and assigns champion!
  const t3S2Matches = Object.values(dbRef.current.bracketMatches).filter((m: any) => m.stageId === t3S2Id);
  for (const m of t3S2Matches) {
    if (m.isBye) continue;
    assert(expectedTop3.includes(m.playerOneRegistrationId));
    assert(expectedTop3.includes(m.playerTwoRegistrationId));
    assert.equal(m.matchFormat, MatchFormat.BO3);
    const p1Wins = extractPlayerNumber(m.playerOneRegistrationId) > extractPlayerNumber(m.playerTwoRegistrationId);
    await matchCompletionService.completeMatch(
      m.id,
      p1Wins ? 2 : 0,
      p1Wins ? 0 : 2,
      'user-org-1',
      p1Wins ? 'A' : 'B',
    );
  }
  const t3S2Fin = await rrRound.finalizeStage(t3Id, 'user-org-1', t3S2Id);
  assert.equal(t3S2Fin.championRegistrationId, `${t3Id}-reg-p-5`);
  assert.equal(dbRef.current.tournaments[t3Id].status, TournamentStatus.COMPLETED);
  console.log('  ✓ Top 2 (6P->SE), Top 3 (5P odd+BYE->Stage 2 Double RR via initializeStage), and Stage 2 isolation passed');

  // =========================================================================
  // SCENARIO 8 & 9: Boundary Ties (Rejection vs Tiebreaker Resolution vs Non-Boundary Ties)
  // =========================================================================
  console.log('\n[8/9] Boundary-tie rejection, tiebreaker resolution, & non-boundary ties');

  // Helper for deterministic 4-player Stage 1 RR standings test via manual round matches
  const create4PlayerTieCase = async (
    id: string,
    qualCount: number,
    results: Array<[number, number, number, number]>, // [p1Idx, p2Idx, s1, s2]
  ) => {
    const s1 = `${id}-s1`;
    const s2 = `${id}-s2`;
    dbRef.current.tournaments[id] = {
      id,
      name: `Tie Case ${id}`,
      gameTitle: 'Chess',
      organizerProfileId: 'org-1',
      format: TournamentFormat.MULTI_STAGE,
      status: TournamentStatus.LIVE,
      currentStageId: s1,
    };
    dbRef.current.ruleSets[id] = {
      id: `rs-${id}`,
      tournamentId: id,
      matchFormat: MatchFormat.BO2,
      seedingMethod: SeedingMethod.MANUAL,
      scoreReporting: ScoreReporting.ORGANIZER_ONLY,
      roundRobinType: 'SINGLE',
      rrWinPoints: 3,
      rrDrawPoints: 1,
      rrLossPoints: 0,
      rrHomeAway: true,
      allowDraws: true,
    };
    dbRef.current.stages[s1] = {
      id: s1,
      tournamentId: id,
      name: 'RR Tie Check',
      order: 1,
      format: TournamentFormat.ROUND_ROBIN,
      status: TournamentStatus.LIVE,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.REGISTRATION_POOL,
      qualificationCount: qualCount,
    };
    dbRef.current.stageRuleSets[`srs-${s1}`] = { ...dbRef.current.ruleSets[id], stageId: s1 };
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
    seedPlayers(dbRef.current, id, 4);
    await rrRound.initializeStage(id, 'user-org-1', s1);
    const ms = Object.values(dbRef.current.bracketMatches).filter((m: any) => m.stageId === s1);
    assert.equal(ms.length, 6);
    for (const [a, b, scA, scB] of results) {
      const regA = `${id}-reg-p-${a}`;
      const regB = `${id}-reg-p-${b}`;
      const m = ms.find(
        (x: any) =>
          (x.playerOneRegistrationId === regA && x.playerTwoRegistrationId === regB) ||
          (x.playerOneRegistrationId === regB && x.playerTwoRegistrationId === regA),
      );
      assert(m, `Match ${a} vs ${b} not found`);
      const p1IsA = m.playerOneRegistrationId === regA;
      const p1Score = p1IsA ? scA : scB;
      const p2Score = p1IsA ? scB : scA;
      const winnerArg = p1Score > p2Score ? 'A' : p2Score > p1Score ? 'B' : 'draw';
      await matchCompletionService.completeMatch(m.id, p1Score, p2Score, 'user-org-1', winnerArg);
    }
    await rrRound.finalizeStage(id, 'user-org-1', s1);
    return { s1, s2 };
  };

  // Case 8A: 3-way circular tie across Top 2 boundary with IDENTICAL pts (3), scoreDiff (0), PF (3), wins (1), winPct (33.3%)
  // P1 beats P2 1-0, P2 beats P3 1-0, P3 beats P1 1-0; all beat P4? No, if P4 beats nobody (P1/P2/P3 all beat P4 2-2 draw -> no, P1/P2/P3 beat P4 1-0 would give 6 pts & same stats!)
  // Wait: Make P1/P2/P3 lose to P4 0-1, AND circular 1-0 among P1, P2, P3! Wait then P4 = 9 pts (#1), and P1/P2/P3 are tied for #2, #3, #4 (boundary rank 2 vs 3)!
  // Let's verify P1/P2/P3 stats: each plays 3 games: 1 win (1-0), 2 losses (0-1, 0-1) -> 3 pts, SD=-1, PF=1, PA=2, W=1, WP=33.3%! Identical!!
  await create4PlayerTieCase('t-tie-3way-boundary', 2, [
    [4, 1, 1, 0],
    [4, 2, 1, 0],
    [4, 3, 1, 0],
    [1, 2, 1, 0],
    [2, 3, 1, 0],
    [3, 1, 1, 0],
  ]);
  await expectReject(
    () => tournamentsService.advanceStage('t-tie-3way-boundary', 'user-org-1'),
    'Unresolved tie at qualification cutoff (2)',
    'Reject 3-way unresolved tie at Top 2 cutoff instead of using seed/UUID',
  );

  // Case 8B: 2-way tie at Top 2 cutoff (P1 = 9 pts #1, P4 = 0 pts #4, P2 vs P3 drew 1-1, both beat P4 2-0, lost to P1 0-1 -> both 4 pts, H2H 1-1, PF=3, PA=2, SD=+1, W=1)
  await create4PlayerTieCase('t-tie-2way-boundary', 2, [
    [1, 2, 1, 0],
    [1, 3, 1, 0],
    [1, 4, 1, 0],
    [2, 4, 2, 0],
    [3, 4, 2, 0],
    [2, 3, 1, 1],
  ]);
  await expectReject(
    () => tournamentsService.advanceStage('t-tie-2way-boundary', 'user-org-1'),
    'Unresolved tie at qualification cutoff (2)',
    'Reject 2-way unresolved tie at Top 2 cutoff',
  );

  // Case 9A: 2-way tie at Top 2 cutoff RESOLVED by Head-to-Head!
  // P1 = 9 pts; P2 = 4 pts (drew P4 1-1, lost P1 0-2, beat P3 1-0); P3 = 4 pts (beat P4 3-0 so higher SD!, lost P1 0-1, lost P2 0-1)
  // Notice: P3 has better ScoreDiff than P2 (+2 vs 0), YET 2-way H2H favors P2 (who beat P3 1-0)!
  await create4PlayerTieCase('t-tie-h2h-resolved', 2, [
    [1, 2, 2, 0],
    [1, 3, 1, 0],
    [1, 4, 1, 0],
    [2, 3, 1, 0],
    [2, 4, 1, 1],
    [3, 4, 3, 0],
  ]);
  const h2hAdv = await tournamentsService.advanceStage('t-tie-h2h-resolved', 'user-org-1');
  assert.deepEqual(
    h2hAdv.participants.map((p: any) => p.registrationId),
    ['t-tie-h2h-resolved-reg-p-1', 't-tie-h2h-resolved-reg-p-2'],
    '2-way H2H must beat Score Difference and resolve Top 2 cleanly',
  );

  // Case 9B: Tie strictly INSIDE qualified zone (rank 1 vs rank 2 identical for Top 2) MUST be ALLOWED!
  // P1 & P2 draw 1-1 and both beat P3 & P4 2-0 -> P1=7, P2=7 (tied #1/#2), P3=3, P4=0 -> Top 2 cutoff (rank 2 vs 3) is clear!
  await create4PlayerTieCase('t-tie-nonboundary-inside', 2, [
    [1, 2, 1, 1],
    [1, 3, 2, 0],
    [1, 4, 2, 0],
    [2, 3, 2, 0],
    [2, 4, 2, 0],
    [3, 4, 1, 0],
  ]);
  const insideAdv = await tournamentsService.advanceStage('t-tie-nonboundary-inside', 'user-org-1');
  assert.equal(insideAdv.qualifiedCount, 2);

  // Case 9C: 3-way tie at cutoff RESOLVED by Score Difference (#2 beats #3/#4 by GD) MUST be ALLOWED!
  // P4 beats P1, P2, P3 (9 pts); P3 beats P1 5-0, P1 beats P2 1-0, P2 beats P3 1-0 -> P3 has SD=+3, P1=-1, P2=-1 -> #1=P4, #2=P3!
  await create4PlayerTieCase('t-tie-3way-sd-resolved', 2, [
    [4, 1, 1, 0],
    [4, 2, 1, 0],
    [4, 3, 1, 0],
    [3, 1, 5, 0],
    [1, 2, 1, 0],
    [2, 3, 1, 0],
  ]);
  const sdAdv = await tournamentsService.advanceStage('t-tie-3way-sd-resolved', 'user-org-1');
  assert.deepEqual(
    sdAdv.participants.map((p: any) => p.registrationId),
    ['t-tie-3way-sd-resolved-reg-p-4', 't-tie-3way-sd-resolved-reg-p-3'],
  );
  console.log('  ✓ Boundary ties strictly rejected; H2H, ScoreDiff & non-boundary ties handled authoritatively');

  // =========================================================================
  // SCENARIO 10, 12, 14: 3-Stage Progression: Double RR (Stage 1) -> Swiss (Stage 2) -> SE (Stage 3)
  // Also tests stage-skipping, backward advancement, missing rounds, BracketsService Stage 2 RR
  // =========================================================================
  console.log('\n[10/12/14] 3-stage tournament: Double RR -> Swiss -> Single Elimination + guardrails');
  const m3Id = 't-rr-3stage';
  const m3S1 = 't-rr-3stage-s1';
  const m3S2 = 't-rr-3stage-s2';
  const m3S3 = 't-rr-3stage-s3';
  dbRef.current.tournaments[m3Id] = {
    id: m3Id,
    name: 'Double RR -> Swiss -> SE',
    gameTitle: 'Chess',
    organizerProfileId: 'org-1',
    format: TournamentFormat.MULTI_STAGE,
    status: TournamentStatus.LIVE,
    currentStageId: m3S1,
  };
  dbRef.current.ruleSets[m3Id] = {
    id: 'rs-m3',
    tournamentId: m3Id,
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.MANUAL,
    scoreReporting: ScoreReporting.ORGANIZER_ONLY,
    roundRobinType: 'DOUBLE',
    rrWinPoints: 3,
    rrDrawPoints: 1,
    rrLossPoints: 0,
    rrHomeAway: true,
    allowDraws: true,
  };
  dbRef.current.stages[m3S1] = {
    id: m3S1,
    tournamentId: m3Id,
    name: 'Double RR Opening',
    order: 1,
    format: TournamentFormat.ROUND_ROBIN,
    status: TournamentStatus.LIVE,
    configStatus: StageConfigStatus.CONFIGURED,
    participantSource: StageParticipantSource.REGISTRATION_POOL,
    qualificationCount: 4,
  };
  dbRef.current.stageRuleSets['srs-m3-1'] = {
    id: 'srs-m3-1',
    stageId: m3S1,
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.MANUAL,
    roundRobinType: 'DOUBLE',
    rrWinPoints: 3,
    rrDrawPoints: 1,
    rrLossPoints: 0,
    rrHomeAway: true,
    allowDraws: true,
  };
  dbRef.current.stages[m3S2] = {
    id: m3S2,
    tournamentId: m3Id,
    name: 'Top 4 Swiss',
    order: 2,
    format: TournamentFormat.SWISS,
    status: TournamentStatus.DRAFT,
    configStatus: StageConfigStatus.PENDING_CONFIG,
    participantSource: StageParticipantSource.PREVIOUS_STAGE,
    qualificationCount: 2,
  };
  dbRef.current.stageRuleSets['srs-m3-2'] = {
    id: 'srs-m3-2',
    stageId: m3S2,
    matchFormat: MatchFormat.BO2,
    seedingMethod: SeedingMethod.MANUAL,
    swissRounds: 3,
    swissWinPoints: 1,
    swissDrawPoints: 0.5,
    swissLossPoints: 0,
    swissByePoints: 1,
    allowDraws: true,
  };
  dbRef.current.stages[m3S3] = {
    id: m3S3,
    tournamentId: m3Id,
    name: 'Grand Final',
    order: 3,
    format: TournamentFormat.SINGLE_ELIMINATION,
    status: TournamentStatus.DRAFT,
    configStatus: StageConfigStatus.CONFIGURED,
    participantSource: StageParticipantSource.PREVIOUS_STAGE,
  };
  dbRef.current.stageRuleSets['srs-m3-3'] = {
    id: 'srs-m3-3',
    stageId: m3S3,
    matchFormat: MatchFormat.BO5,
    seedingMethod: SeedingMethod.MANUAL,
  };
  seedPlayers(dbRef.current, m3Id, 6);

  // Use BracketsService.generate for Stage 1 Double RR to also test BracketsService DOUBLE RR support!
  const m3S1Bracket = await bracketsService.generate(m3Id, 'user-org-1', undefined, m3S1);
  assert.equal(m3S1Bracket.totalRounds, 10, '6P Double RR via BracketsService = 10 rounds');
  assert.equal(m3S1Bracket.matches.length, 30, '6P Double RR via BracketsService = 30 matches');

  for (const m of m3S1Bracket.matches) {
    const n1 = extractPlayerNumber(m.playerOneRegistrationId);
    const n2 = extractPlayerNumber(m.playerTwoRegistrationId);
    const p1Wins = n1 > n2;
    await matchCompletionService.completeMatch(
      m.id,
      p1Wins ? 1 : 0,
      p1Wins ? 0 : 1,
      'user-org-1',
      p1Wins ? 'A' : 'B',
    );
  }
  await rrRound.finalizeStage(m3Id, 'user-org-1', m3S1);
  assert.equal(dbRef.current.tournaments[m3Id].status, TournamentStatus.LIVE);

  // Reject advancing into PENDING_CONFIG Stage 2
  await expectReject(
    () => tournamentsService.advanceStage(m3Id, 'user-org-1', { sourceStageId: m3S1, targetStageId: m3S2 }),
    'must be configured before advancing',
    'Reject advancement into PENDING_CONFIG target stage',
  );
  dbRef.current.stages[m3S2].configStatus = StageConfigStatus.CONFIGURED;

  // Reject skipping Stage 2 (Stage 1 -> Stage 3)
  await expectReject(
    () => tournamentsService.advanceStage(m3Id, 'user-org-1', { sourceStageId: m3S1, targetStageId: m3S3 }),
    'must advance into immediate next stage',
    'Reject stage skipping (Stage 1 -> Stage 3)',
  );

  // Advance Stage 1 -> Stage 2 (4 qualifiers #6, #5, #4, #3)
  const m3Adv12 = await tournamentsService.advanceStage(m3Id, 'user-org-1', {
    sourceStageId: m3S1,
    targetStageId: m3S2,
  });
  assert.equal(m3Adv12.qualifiedCount, 4);
  assert.deepEqual(
    m3Adv12.participants.map((p: any) => p.registrationId),
    [`${m3Id}-reg-p-6`, `${m3Id}-reg-p-5`, `${m3Id}-reg-p-4`, `${m3Id}-reg-p-3`],
  );

  // Generate & complete Stage 2 Swiss
  await swissRound.generateRoundOne(m3Id, 'user-org-1', m3S2);
  const m3S2R1 = Object.values(dbRef.current.bracketMatches).filter((m: any) => m.stageId === m3S2);
  assert.equal(m3S2R1.length, 2, '4-player Stage 2 Swiss R1 has 2 matches');
  for (const m of m3S2R1) {
    const p1Wins = extractPlayerNumber(m.playerOneRegistrationId) > extractPlayerNumber(m.playerTwoRegistrationId);
    await matchCompletionService.completeMatch(m.id, p1Wins ? 2 : 0, p1Wins ? 0 : 2, 'user-org-1', p1Wins ? 'A' : 'B');
  }
  for (let r = 2; r <= 3; r++) {
    await swissRound.generateNextRound(m3Id, 'user-org-1', m3S2);
    const m3S2All = Object.values(dbRef.current.bracketMatches).filter((m: any) => m.stageId === m3S2);
    for (const m of m3S2All) {
      if (m.status === MatchStatus.COMPLETED) continue;
      const p1Wins = extractPlayerNumber(m.playerOneRegistrationId) > extractPlayerNumber(m.playerTwoRegistrationId);
      await matchCompletionService.completeMatch(m.id, p1Wins ? 2 : 0, p1Wins ? 0 : 2, 'user-org-1', p1Wins ? 'A' : 'B');
    }
  }
  await swissRound.finalizeStage(m3Id, 'user-org-1', m3S2);
  assert.equal(dbRef.current.tournaments[m3Id].status, TournamentStatus.LIVE);

  // Reject backward advancement (Stage 2 -> Stage 1)
  await expectReject(
    () => tournamentsService.advanceStage(m3Id, 'user-org-1', { sourceStageId: m3S2, targetStageId: m3S1 }),
    'Target stage must follow the source stage',
    'Reject backward stage advancement',
  );

  // Advance Stage 2 -> Stage 3 (Top 2: #6 and #5)
  const m3Adv23 = await tournamentsService.advanceStage(m3Id, 'user-org-1', {
    sourceStageId: m3S2,
    targetStageId: m3S3,
  });
  assert.equal(m3Adv23.qualifiedCount, 2);
  assert.equal(m3Adv23.targetMatchFormat, MatchFormat.BO5);
  const m3S3Bracket = await bracketsService.generate(m3Id, 'user-org-1', undefined, m3S3);
  assert.equal(m3S3Bracket.matches.length, 1);
  const gf = m3S3Bracket.matches[0];
  const p1WinsGf = extractPlayerNumber(gf.playerOneRegistrationId) > extractPlayerNumber(gf.playerTwoRegistrationId);
  await matchCompletionService.completeMatch(gf.id, p1WinsGf ? 3 : 0, p1WinsGf ? 0 : 3, 'user-org-1', p1WinsGf ? 'A' : 'B');
  assert.equal(dbRef.current.tournaments[m3Id].status, TournamentStatus.COMPLETED);
  console.log('  ✓ 3-stage progression (Double RR -> Swiss -> SE), skip/backward/pending-config guards passed');

  // =========================================================================
  // SCENARIO 15 & Missing-round check: Single-stage Round Robin preservation
  // =========================================================================
  console.log('\n[15] Single-stage Round Robin preservation + missing round guard');
  const ssId = 't-rr-single';
  const ssStageId = 't-rr-single-s1';
  dbRef.current.tournaments[ssId] = {
    id: ssId,
    name: 'Single Stage RR',
    gameTitle: 'Chess',
    organizerProfileId: 'org-1',
    format: TournamentFormat.ROUND_ROBIN,
    status: TournamentStatus.LIVE,
    currentStageId: ssStageId,
  };
  dbRef.current.ruleSets[ssId] = {
    id: 'rs-ss',
    tournamentId: ssId,
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.MANUAL,
    scoreReporting: ScoreReporting.ORGANIZER_ONLY,
    roundRobinType: 'SINGLE',
    rrWinPoints: 3,
    rrDrawPoints: 1,
    rrLossPoints: 0,
    rrHomeAway: true,
    allowDraws: true,
  };
  dbRef.current.stages[ssStageId] = {
    id: ssStageId,
    tournamentId: ssId,
    name: 'Round Robin Stage',
    order: 1,
    format: TournamentFormat.ROUND_ROBIN,
    status: TournamentStatus.LIVE,
    configStatus: StageConfigStatus.CONFIGURED,
  };
  seedPlayers(dbRef.current, ssId, 4);
  await rrRound.initializeStage(ssId, 'user-org-1');

  // Verify missing round rejection in finalizeStage
  const savedR3 = Object.values(dbRef.current.roundRobinRounds).find(
    (r: any) => r.stageId === ssStageId && r.roundNumber === 3,
  );
  assert(savedR3);
  delete dbRef.current.roundRobinRounds[savedR3.id];
  for (const m of Object.values(dbRef.current.bracketMatches) as any[]) {
    if (m.stageId === ssStageId && m.round !== 3) {
      await matchCompletionService.completeMatch(m.id, 1, 0, 'user-org-1', 'A');
    }
  }
  await expectReject(
    () => rrRound.finalizeStage(ssId, 'user-org-1'),
    'missing Round 3',
    'Reject RR finalizeStage when a required round is missing',
  );
  // Restore round 3 and complete remaining matches cleanly
  dbRef.current.roundRobinRounds[savedR3.id] = savedR3;
  for (const m of Object.values(dbRef.current.bracketMatches) as any[]) {
    if (m.stageId === ssStageId && m.status !== MatchStatus.COMPLETED) {
      const p1Wins = extractPlayerNumber(m.playerOneRegistrationId) > extractPlayerNumber(m.playerTwoRegistrationId);
      await matchCompletionService.completeMatch(m.id, p1Wins ? 1 : 0, p1Wins ? 0 : 1, 'user-org-1', p1Wins ? 'A' : 'B');
    }
  }
  const ssFin = await rrRound.finalizeStage(ssId, 'user-org-1');
  assert.equal(ssFin.championRegistrationId, `${ssId}-reg-p-4`);
  assert.equal(dbRef.current.tournaments[ssId].status, TournamentStatus.COMPLETED);
  assert.equal(dbRef.current.tournaments[ssId].championRegistrationId, `${ssId}-reg-p-4`);
  await expectReject(
    () => tournamentsService.advanceStage(ssId, 'user-org-1'),
    'requires a multi-stage tournament',
    'Reject advanceStage on single-stage RR',
  );
  console.log('  ✓ Single-stage Round Robin finalized and crowned champion normally; missing round rejected');

  console.log('\n====================================================================');
  console.log('ALL ROUND ROBIN STAGE ADVANCEMENT VERIFICATION SCENARIOS PASSED! ✓');
  console.log('====================================================================');
}

main().catch((err) => {
  console.error('\nVerification FAILED:', err);
  process.exit(1);
});
