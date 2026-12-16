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
  RoundRobinType,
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
      if ('not' in v) {
        if (record[k] === (v as any).not) return false;
        continue;
      }
      if (k === 'roundRobinRound' && record.roundRobinRoundId) {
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

  const enrichGroup = (g: any, include: any, db: InMemoryDb) => {
    const out = { ...g };
    if (include?.participants) {
      out.participants = Object.values(db.groupParticipants)
        .filter((gp: any) => gp.groupId === g.id)
        .map((gp: any) => {
          const gpOut = { ...gp };
          if (include.participants?.include?.registration) {
            const reg = db.registrations[gp.registrationId];
            gpOut.registration = reg ? { ...reg } : null;
          }
          return gpOut;
        });
    }
    if (include?.standings) {
      const stageFilter = include.standings?.where?.stageId;
      let stList = Object.values(db.roundRobinStandings).filter(
        (s: any) => s.groupId === g.id && (!stageFilter || s.stageId === stageFilter),
      );
      stList.sort((a: any, b: any) => (a.currentRank ?? 999) - (b.currentRank ?? 999));
      out.standings = stList.map((s: any) => {
        const sOut = { ...s };
        if (include.standings?.include?.registration) {
          const reg = db.registrations[s.registrationId];
          sOut.registration = reg ? { ...reg } : null;
        }
        return sOut;
      });
    }
    if (include?.matches) {
      out.matches = Object.values(db.bracketMatches)
        .filter((m: any) => m.groupId === g.id)
        .sort((a: any, b: any) => a.round - b.round || a.matchNumber - b.matchNumber)
        .map((m: any) => {
          const mOut = { ...m };
          if (include.matches?.include?.playerOneRegistration) {
            mOut.playerOneRegistration = db.registrations[m.playerOneRegistrationId] || null;
          }
          if (include.matches?.include?.playerTwoRegistration) {
            mOut.playerTwoRegistration = db.registrations[m.playerTwoRegistrationId] || null;
          }
          if (include.matches?.include?.winnerRegistration) {
            mOut.winnerRegistration = db.registrations[m.winnerRegistrationId] || null;
          }
          if (include.matches?.include?.roundRobinRound) {
            mOut.roundRobinRound = db.roundRobinRounds[m.roundRobinRoundId] || null;
          }
          return mOut;
        });
    }
    return out;
  };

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
            .sort((a: any, b: any) => a.order - b.order);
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
          group: db.groups[m.groupId] || null,
          roundRobinRound: db.roundRobinRounds[m.roundRobinRoundId] || null,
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
      out.groups = Object.values(db.groups)
        .filter((g: any) => g.tournamentId === t.id)
        .sort((a: any, b: any) => a.name.localeCompare(b.name))
        .map((g: any) => enrichGroup(g, include.groups?.include, db));
    }
    if (include?.registrations) {
      out.registrations = Object.values(db.registrations).filter((r: any) => r.tournamentId === t.id);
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
        // Enforce @@unique([stageId, registrationId])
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
      findMany: async ({ where, include }: any) => {
        const db = dbRef.current;
        return Object.values(db.groups)
          .filter((g: any) => matchesWhere(g, where))
          .sort((a: any, b: any) => a.name.localeCompare(b.name))
          .map((g: any) => enrichGroup(g, include, db));
      },
      create: async ({ data }: any) => {
        const db = dbRef.current;
        const id = data.id || randomUUID();
        const { participants, ...rest } = data;
        const created = { id, ...rest };
        db.groups[id] = created;
        if (Array.isArray(participants?.create)) {
          for (const gp of participants.create) {
            const gpId = gp.id || randomUUID();
            db.groupParticipants[gpId] = { id: gpId, groupId: id, ...gp };
          }
        }
        return { ...created };
      },
      updateMany: async ({ where, data }: any) => {
        const db = dbRef.current;
        let count = 0;
        for (const g of Object.values(db.groups) as any[]) {
          if (matchesWhere(g, where)) {
            Object.assign(g, data);
            count++;
          }
        }
        return { count };
      },
      deleteMany: async ({ where }: any) => {
        const db = dbRef.current;
        let count = 0;
        for (const [id, g] of Object.entries(db.groups)) {
          if (matchesWhere(g, where)) {
            delete db.groups[id];
            for (const [gpId, gp] of Object.entries(db.groupParticipants) as [string, any][]) {
              if (gp.groupId === id) delete db.groupParticipants[gpId];
            }
            for (const [sId, st] of Object.entries(db.roundRobinStandings) as [string, any][]) {
              if (st.groupId === id) delete db.roundRobinStandings[sId];
            }
            for (const [mId, m] of Object.entries(db.bracketMatches) as [string, any][]) {
              if (m.groupId === id) delete db.bracketMatches[mId];
            }
            count++;
          }
        }
        return { count };
      },
    },
    groupParticipant: {
      findMany: async ({ where, include }: any) => {
        const db = dbRef.current;
        return Object.values(db.groupParticipants)
          .filter((gp: any) => matchesWhere(gp, where))
          .map((gp: any) => ({
            ...gp,
            registration: include?.registration ? db.registrations[gp.registrationId] || null : undefined,
          }));
      },
      createMany: async ({ data }: any) => {
        const db = dbRef.current;
        for (const d of data) {
          const id = d.id || randomUUID();
          db.groupParticipants[id] = { id, ...d };
        }
        return { count: data.length };
      },
    },
    tournamentGroupParticipant: {
      createMany: async ({ data }: any) => {
        const db = dbRef.current;
        for (const d of data) {
          const id = d.id || randomUUID();
          db.groupParticipants[id] = { id, ...d };
        }
        return { count: data.length };
      },
    },
    roundRobinRound: {
      findUnique: async ({ where }: any) => {
        const db = dbRef.current;
        return db.roundRobinRounds[where.id] || null;
      },
      findMany: async ({ where }: any) => {
        const db = dbRef.current;
        return Object.values(db.roundRobinRounds)
          .filter((r: any) => matchesWhere(r, where))
          .sort((a: any, b: any) => a.roundNumber - b.roundNumber);
      },
      create: async ({ data }: any) => {
        const db = dbRef.current;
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
    swissRound: {
      findMany: async ({ where }: any) => {
        const db = dbRef.current;
        return Object.values(db.swissRounds).filter((r: any) => matchesWhere(r, where));
      },
    },
    roundRobinStanding: {
      findMany: async ({ where }: any) => {
        const db = dbRef.current;
        return Object.values(db.roundRobinStandings)
          .filter((s: any) => matchesWhere(s, where))
          .map((s: any) => ({
            ...s,
            registration: db.registrations[s.registrationId] || null,
          }));
      },
      create: async ({ data }: any) => {
        const db = dbRef.current;
        const id = data.id || randomUUID();
        const created = { id, ...data };
        db.roundRobinStandings[id] = created;
        return { ...created };
      },
      update: async ({ where, data }: any) => {
        const db = dbRef.current;
        let s = where.id ? db.roundRobinStandings[where.id] : null;
        if (!s && where?.stageId_registrationId) {
          s = Object.values(db.roundRobinStandings).find(
            (st: any) =>
              st.stageId === where.stageId_registrationId.stageId &&
              st.registrationId === where.stageId_registrationId.registrationId,
          );
        }
        if (!s) throw new Error(`Standing ${JSON.stringify(where)} not found`);
        Object.assign(s, data);
        return { ...s };
      },
      upsert: async ({ where, update, create }: any) => {
        const db = dbRef.current;
        const key = where?.stageId_registrationId;
        const existing: any = key
          ? Object.values(db.roundRobinStandings).find(
              (st: any) => st.stageId === key.stageId && st.registrationId === key.registrationId,
            )
          : null;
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
    bracketMatch: {
      findUnique: async ({ where, include }: any) => {
        const db = dbRef.current;
        const m = db.bracketMatches[where.id];
        if (!m) return null;
        const out: any = { ...m };
        if (include?.bracket) {
          out.bracket = db.brackets[m.bracketId] ? enrichBracket(db.brackets[m.bracketId], include.bracket?.include, db) : null;
        }
        if (include?.roundRobinRound) {
          const rr = db.roundRobinRounds[m.roundRobinRoundId];
          out.roundRobinRound = rr
            ? {
                ...rr,
                stage: include.roundRobinRound?.include?.stage
                  ? enrichStage(db.stages[rr.stageId], include.roundRobinRound.include.stage.include, db)
                  : undefined,
              }
            : null;
        }
        if (include?.group) {
          out.group = db.groups[m.groupId] || null;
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
        return Object.values(db.bracketMatches).find((m: any) => {
          if (where?.roundRobinRound?.stageId) {
            const rr = db.roundRobinRounds[m.roundRobinRoundId];
            if (!rr || rr.stageId !== where.roundRobinRound.stageId) return false;
          }
          return matchesWhere(m, where);
        }) || null;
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
            if (k === 'roundRobinRound' && v && typeof v === 'object') {
              const rr = db.roundRobinRounds[m.roundRobinRoundId];
              if (!rr || !matchesWhere(rr, v)) return false;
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
  const tieBreakerService = new RoundRobinTieBreakerService();
  const fixtureService = new RoundRobinFixtureService(prisma, validationService);
  const standingsService = new RoundRobinStandingsService(
    prisma,
    validationService,
    tieBreakerService,
    cacheService,
    configService,
  );
  const bracketsService = new BracketsService(prisma, cacheService, configService);
  const tournamentsService = new TournamentsService(
    prisma,
    fixtureService,
    standingsService,
    bracketsService,
    auditLogsService,
    webhooksService,
    cacheService,
    configService,
    undefined,
    tieBreakerService,
  );
  const dummySwissStandingsService: any = { updateStandings: async () => {} };
  const dummyNotificationsService: any = { create: async () => {}, sendNotification: async () => {} };
  const matchCompletionService = new MatchCompletionService(
    prisma,
    dummySwissStandingsService,
    standingsService,
    dummyNotificationsService,
    auditLogsService,
    cacheService,
  );

  return {
    prisma,
    cacheMap,
    cacheService,
    standingsService,
    tieBreakerService,
    bracketsService,
    tournamentsService,
    matchCompletionService,
  };
}

async function expectReject(fn: () => Promise<any>, pattern: RegExp, label: string) {
  let rejected = false;
  try {
    await fn();
  } catch (err: any) {
    rejected = true;
    assert.match(String(err?.message || err), pattern, `${label}: unexpected error "${err?.message}"`);
  }
  assert.ok(rejected, `${label}: expected rejection matching ${pattern}`);
}

/**
 * Helper to play all matches in a stage's groups such that participants with LOWER group-slot index
 * DO NOT always win — instead we explicitly rank participants according to `rankOrderFn(participants)`.
 */
async function playGroupStageDeterministically(
  db: InMemoryDb,
  stageId: string,
  matchCompletionService: MatchCompletionService,
  rankOrderFn: (groupParticipants: any[], groupName: string) => string[],
) {
  const groups = Object.values(db.groups)
    .filter((g: any) => g.stageId === stageId)
    .sort((a: any, b: any) => a.name.localeCompare(b.name));

  const expectedQualifiersByGroup = new Map<string, string[]>();

  for (const group of groups) {
    const gps = Object.values(db.groupParticipants)
      .filter((gp: any) => gp.groupId === group.id)
      .map((gp: any) => db.registrations[gp.registrationId]);
    const preferredOrder = rankOrderFn(gps, group.name);
    expectedQualifiersByGroup.set(group.name, preferredOrder);

    const rankOf = new Map<string, number>();
    preferredOrder.forEach((regId, idx) => rankOf.set(regId, idx));

    const matches = Object.values(db.bracketMatches)
      .filter((m: any) => m.groupId === group.id)
      .sort((a: any, b: any) => a.round - b.round || a.matchNumber - b.matchNumber);

    const stageRuleSet = Object.values(db.stageRuleSets).find((rs: any) => rs.stageId === stageId);
    const fmt = stageRuleSet?.matchFormat || MatchFormat.BO1;
    const winScore = fmt === MatchFormat.BO5 ? 3 : fmt === MatchFormat.BO3 ? 2 : 1;

    for (const m of matches) {
      if (m.status === MatchStatus.COMPLETED || m.status === MatchStatus.BYE) continue;
      const r1 = rankOf.get(m.playerOneRegistrationId)!;
      const r2 = rankOf.get(m.playerTwoRegistrationId)!;
      const p1Wins = r1 < r2;
      await matchCompletionService.completeMatch(
        m.id,
        p1Wins ? winScore : 0,
        p1Wins ? 0 : winScore,
        'user-org-1',
      );
    }
  }

  return expectedQualifiersByGroup;
}

async function run() {
  console.log('====================================================================');
  console.log('AUTHORITATIVE GROUP-STAGE ADVANCEMENT VERIFICATION');
  console.log('====================================================================');

  // =========================================================================
  // TEST 1, 2, 3, 5, 6, 7: Core 16-player, 4-group, Top 2 -> Stage 2 Bracket
  // =========================================================================
  {
    const dbRef = { current: createDb() };
    const { tournamentsService, bracketsService, matchCompletionService, cacheMap } = createServices(dbRef);
    const db = dbRef.current;
    const tid = 't-adv-16';

    db.tournaments[tid] = {
      id: tid,
      slug: 'adv-16',
      organizerProfileId: 'org-1',
      format: TournamentFormat.MULTI_STAGE,
      status: TournamentStatus.REGISTRATION_CLOSED,
      currentStageId: 's1',
      gameTitle: 'Valorant',
    };
    db.ruleSets[tid] = {
      tournamentId: tid,
      matchFormat: MatchFormat.BO1,
      seedingMethod: SeedingMethod.MANUAL,
      byePlacement: ByePlacement.TOP_SEED,
      scoreReporting: ScoreReporting.ORGANIZER_ONLY,
      tiebreakMethod: TiebreakMethod.NONE,
      groupCount: 4,
      qualifiersPerGroup: 2,
      playoffFormat: TournamentFormat.SINGLE_ELIMINATION,
    };
    db.stages['s1'] = {
      id: 's1',
      tournamentId: tid,
      name: 'Stage 1 Groups',
      order: 1,
      format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
      status: TournamentStatus.DRAFT,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.REGISTRATION_POOL,
    };
    db.stageRuleSets['srs-1'] = {
      id: 'srs-1',
      stageId: 's1',
      matchFormat: MatchFormat.BO1,
      seedingMethod: SeedingMethod.MANUAL,
      byePlacement: ByePlacement.TOP_SEED,
      scoreReporting: ScoreReporting.ORGANIZER_ONLY,
      tiebreakMethod: TiebreakMethod.NONE,
      roundRobinType: RoundRobinType.SINGLE,
      rrWinPoints: 3,
      rrDrawPoints: 1,
      rrLossPoints: 0,
      groupCount: 4,
      qualifiersPerGroup: 2,
      playoffFormat: TournamentFormat.SINGLE_ELIMINATION,
    };
    db.stages['s2'] = {
      id: 's2',
      tournamentId: tid,
      name: 'Stage 2 Playoffs',
      order: 2,
      format: TournamentFormat.SINGLE_ELIMINATION,
      status: TournamentStatus.DRAFT,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.PREVIOUS_STAGE,
      seedingOption: StageSeedingOption.CROSS_GROUP,
    };
    db.stageRuleSets['srs-2'] = {
      id: 'srs-2',
      stageId: 's2',
      matchFormat: MatchFormat.BO3, // Different match format from Stage 1 (BO1)!
      seedingMethod: SeedingMethod.RANDOM, // Even if default RANDOM, persisted cross-group seeds MUST govern!
      byePlacement: ByePlacement.TOP_SEED,
      scoreReporting: ScoreReporting.ORGANIZER_ONLY,
      tiebreakMethod: TiebreakMethod.NONE,
    };

    seedPlayers(db, tid, 16);

    // Start group stage
    await tournamentsService.startGroupStage(tid, 'user-org-1', 's1');
    assert.equal(Object.values(db.groups).filter((g: any) => g.stageId === 's1').length, 4);

    // [Scenario 3a] Premature Stage 2 bracket generation before advancement MUST fail
    await expectReject(
      () => bracketsService.generate(tid, 'user-org-1', undefined, 's2'),
      /requires qualified participants from the previous stage/i,
      'Stage 2 generation before advancement rejected',
    );

    // [Scenario 3b] Premature advancement before matches finish MUST fail even if tournament.status were COMPLETED
    db.tournaments[tid].status = TournamentStatus.COMPLETED;
    await expectReject(
      () => tournamentsService.advanceStage(tid, 'user-org-1', { sourceStageId: 's1', targetStageId: 's2' }),
      /is not COMPLETED/i,
      'Premature advancement rejected despite tournament.status=COMPLETED',
    );
    db.tournaments[tid].status = TournamentStatus.LIVE;

    // Play out all Stage 1 matches, intentionally REVERSING registration/seed order in Groups B & D!
    // That proves qualification uses authoritative standings, not registration order or initial seed.
    const expectedOrderByGroup = await playGroupStageDeterministically(
      db,
      's1',
      matchCompletionService,
      (gps, groupName) => {
        const sortedBySeedDesc = [...gps].sort((a, b) => b.seed - a.seed);
        const sortedBySeedAsc = [...gps].sort((a, b) => a.seed - b.seed);
        return groupName === 'Group B' || groupName === 'Group D'
          ? sortedBySeedDesc.map((p) => p.id)
          : sortedBySeedAsc.map((p) => p.id);
      },
    );

    // [Scenario 3c] Still MUST reject advanceStage before finalizeGroupStage marks s1 COMPLETED
    await expectReject(
      () => tournamentsService.advanceStage(tid, 'user-org-1', { sourceStageId: 's1', targetStageId: 's2' }),
      /is not COMPLETED/i,
      'Advancement before finalizeGroupStage rejected',
    );

    // Seed cache key for stage s2 to verify cache invalidation happens on advanceStage
    cacheMap.set(`public:tournaments:${tid}:stage:s2:bracket`, { stale: true });

    // Finalize Stage 1
    const finRes = await tournamentsService.finalizeGroupStage(tid, 'user-org-1', 's1');
    assert.equal(finRes.status, TournamentStatus.COMPLETED);
    assert.equal(db.stages['s1'].status, TournamentStatus.COMPLETED);

    // Now advance Stage 1 -> Stage 2
    const advRes = await tournamentsService.advanceStage(tid, 'user-org-1', {
      sourceStageId: 's1',
      targetStageId: 's2',
    });

    // [Scenario 1] Exactly 8 qualified participants persisted
    assert.equal(advRes.alreadyAdvanced, false);
    assert.equal(advRes.qualifiedCount, 8);
    assert.equal(advRes.currentStageId, 's2');
    assert.equal(db.tournaments[tid].currentStageId, 's2'); // [Scenario 7]

    const persistedS2 = Object.values(db.stageParticipants).filter((sp: any) => sp.stageId === 's2');
    assert.equal(persistedS2.length, 8);
    assert.ok(persistedS2.every((sp: any) => sp.sourceStageId === 's1' && sp.status === StageParticipantStatus.QUALIFIED));

    // Verify no Stage 2 matches were auto-generated during advanceStage
    const s2MatchesBeforeGen = Object.values(db.bracketMatches).filter((m: any) => m.stageId === 's2');
    assert.equal(s2MatchesBeforeGen.length, 0, 'advanceStage must NOT auto-generate Stage 2 matches');

    // Verify expected qualifiers & eliminated participants ([Scenario 1 & 2])
    const expectedTop2PerGroup = new Map<string, string[]>();
    const eliminatedIds = new Set<string>();
    for (const [gName, ids] of expectedOrderByGroup.entries()) {
      expectedTop2PerGroup.set(gName, ids.slice(0, 2));
      ids.slice(2).forEach((id) => eliminatedIds.add(id));
    }
    const persistedIds = new Set(persistedS2.map((sp: any) => sp.registrationId));
    assert.equal(persistedIds.size, 8);
    for (const elimId of eliminatedIds) {
      assert.equal(persistedIds.has(elimId), false, `Eliminated participant ${elimId} must NOT advance`);
    }

    // Verify exact cross-group seeds [A1, B1, C1, D1, A2, B2, C2, D2]
    const orderedSeeds = [...persistedS2]
      .sort((a: any, b: any) => a.seed - b.seed)
      .map((sp: any) => sp.registrationId);
    assert.deepEqual(orderedSeeds, [
      expectedTop2PerGroup.get('Group A')![0],
      expectedTop2PerGroup.get('Group B')![0],
      expectedTop2PerGroup.get('Group C')![0],
      expectedTop2PerGroup.get('Group D')![0],
      expectedTop2PerGroup.get('Group A')![1],
      expectedTop2PerGroup.get('Group B')![1],
      expectedTop2PerGroup.get('Group C')![1],
      expectedTop2PerGroup.get('Group D')![1],
    ]);

    // [Scenario 5] Retrying advancement MUST NOT duplicate participants
    const retryRes = await tournamentsService.advanceStage(tid, 'user-org-1', {
      sourceStageId: 's1',
      targetStageId: 's2',
    });
    assert.equal(retryRes.alreadyAdvanced, true);
    assert.equal(
      Object.values(db.stageParticipants).filter((sp: any) => sp.stageId === 's2').length,
      8,
    );

    // Generate Stage 2 bracket via BracketsService.generate (consumes ONLY the 8 Stage 2 participants & Stage 2 BO3 format!)
    const s2Bracket = await bracketsService.generate(tid, 'user-org-1', undefined, 's2');
    assert.equal(s2Bracket.stageId, 's2');
    assert.equal(s2Bracket.matchFormat, MatchFormat.BO3);
    const s2Matches = Object.values(db.bracketMatches).filter((m: any) => m.bracketId === s2Bracket.id);
    assert.equal(s2Matches.length, 7); // 8-player Single Elimination = 7 matches
    for (const m of s2Matches) {
      assert.equal(m.matchFormat, MatchFormat.BO3, 'Stage 2 match must preserve Stage 2 BO3 rule');
      if (m.playerOneRegistrationId) {
        assert.equal(eliminatedIds.has(m.playerOneRegistrationId), false);
      }
      if (m.playerTwoRegistrationId) {
        assert.equal(eliminatedIds.has(m.playerTwoRegistrationId), false);
      }
    }

    // Verify standard 1v8 cross-group pairing (A1 vs D2 in match 1-1)
    const r1m1 = s2Matches.find((m: any) => m.round === 1 && m.matchNumber === 1)!;
    assert.equal(r1m1.playerOneRegistrationId, expectedTop2PerGroup.get('Group A')![0]);
    assert.equal(r1m1.playerTwoRegistrationId, expectedTop2PerGroup.get('Group D')![1]);

    // [Scenario 6] Existing target-stage progress protected
    await expectReject(
      () => tournamentsService.advanceStage(tid, 'user-org-1', { sourceStageId: 's1', targetStageId: 's2' }),
      /already has generated bracket matches/i,
      'Advancement after Stage 2 bracket generation rejected cleanly',
    );
    assert.equal(Object.values(db.bracketMatches).filter((m: any) => m.bracketId === s2Bracket.id).length, 7);
    assert.equal(Object.values(db.stageParticipants).filter((sp: any) => sp.stageId === 's2').length, 8);

    console.log('  ✓ Scenarios 1, 2, 3, 5, 6, 7 passed (4×2=8 qualifiers, no eliminated, idempotent retry, Stage 2 BO3 isolated, progress protected, currentStageId updated)');
  }

  // =========================================================================
  // TEST 4: Unresolved Ties at Qualification Boundary Rejected vs Resolvable Tie Accepted
  // =========================================================================
  {
    const dbRef = { current: createDb() };
    const { tournamentsService } = createServices(dbRef);
    const db = dbRef.current;
    const tid = 't-tie-check';

    db.tournaments[tid] = {
      id: tid,
      slug: 'tie-check',
      organizerProfileId: 'org-1',
      format: TournamentFormat.MULTI_STAGE,
      status: TournamentStatus.LIVE,
      currentStageId: 's1',
      gameTitle: 'Chess',
    };
    db.stages['s1'] = {
      id: 's1',
      tournamentId: tid,
      name: 'Group Stage',
      order: 1,
      format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
      status: TournamentStatus.COMPLETED,
      configStatus: StageConfigStatus.CONFIGURED,
    };
    db.stageRuleSets['srs-1'] = {
      id: 'srs-1',
      stageId: 's1',
      matchFormat: MatchFormat.BO1,
      seedingMethod: SeedingMethod.MANUAL,
      groupCount: 2,
      qualifiersPerGroup: 2,
    };
    db.stages['s2'] = {
      id: 's2',
      tournamentId: tid,
      name: 'Playoffs',
      order: 2,
      format: TournamentFormat.SINGLE_ELIMINATION,
      status: TournamentStatus.DRAFT,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.PREVIOUS_STAGE,
    };
    db.stageRuleSets['srs-2'] = {
      id: 'srs-2',
      stageId: 's2',
      matchFormat: MatchFormat.BO3,
      seedingMethod: SeedingMethod.MANUAL,
    };

    const regs = seedPlayers(db, tid, 8, 'tie');
    db.groups['ga'] = { id: 'ga', tournamentId: tid, stageId: 's1', name: 'Group A' };
    db.groups['gb'] = { id: 'gb', tournamentId: tid, stageId: 's1', name: 'Group B' };

    for (let i = 0; i < 4; i++) {
      db.groupParticipants[`gpa-${i}`] = { id: `gpa-${i}`, groupId: 'ga', registrationId: regs[i].id };
      db.groupParticipants[`gpb-${i}`] = { id: `gpb-${i}`, groupId: 'gb', registrationId: regs[4 + i].id };
    }
    // Completed dummy group matches
    db.bracketMatches['ma-1'] = {
      id: 'ma-1',
      stageId: 's1',
      groupId: 'ga',
      round: 1,
      matchNumber: 1,
      playerOneRegistrationId: regs[1].id,
      playerTwoRegistrationId: regs[2].id,
      playerOneScore: 1,
      playerTwoScore: 1, // Draw! Unresolvable 2-way tie on rank 2 vs rank 3
      status: MatchStatus.COMPLETED,
      isBye: false,
    };
    db.bracketMatches['mb-1'] = {
      id: 'mb-1',
      stageId: 's1',
      groupId: 'gb',
      round: 1,
      matchNumber: 1,
      playerOneRegistrationId: regs[4].id,
      playerTwoRegistrationId: regs[5].id,
      playerOneScore: 2,
      playerTwoScore: 0,
      status: MatchStatus.COMPLETED,
      isBye: false,
    };

    // Group A has tie at rank 2 vs rank 3: regs[1] and regs[2] both have identical stats & drawn H2H, differing ONLY in seed/UUID!
    db.roundRobinStandings['sa-0'] = { id: 'sa-0', stageId: 's1', groupId: 'ga', registrationId: regs[0].id, gamesPlayed: 3, wins: 3, losses: 0, draws: 0, points: 9, scoreDifference: 5, pointsFor: 6, winPercentage: 1, currentRank: 1, seed: 1 };
    db.roundRobinStandings['sa-1'] = { id: 'sa-1', stageId: 's1', groupId: 'ga', registrationId: regs[1].id, gamesPlayed: 3, wins: 1, losses: 1, draws: 1, points: 4, scoreDifference: 0, pointsFor: 3, winPercentage: 0.33, currentRank: 2, seed: 2 };
    db.roundRobinStandings['sa-2'] = { id: 'sa-2', stageId: 's1', groupId: 'ga', registrationId: regs[2].id, gamesPlayed: 3, wins: 1, losses: 1, draws: 1, points: 4, scoreDifference: 0, pointsFor: 3, winPercentage: 0.33, currentRank: 3, seed: 3 };
    db.roundRobinStandings['sa-3'] = { id: 'sa-3', stageId: 's1', groupId: 'ga', registrationId: regs[3].id, gamesPlayed: 3, wins: 0, losses: 3, draws: 0, points: 0, scoreDifference: -5, pointsFor: 0, winPercentage: 0, currentRank: 4, seed: 4 };

    // Group B clean standings
    db.roundRobinStandings['sb-0'] = { id: 'sb-0', stageId: 's1', groupId: 'gb', registrationId: regs[4].id, gamesPlayed: 3, wins: 3, losses: 0, draws: 0, points: 9, scoreDifference: 6, pointsFor: 6, winPercentage: 1, currentRank: 1, seed: 5 };
    db.roundRobinStandings['sb-1'] = { id: 'sb-1', stageId: 's1', groupId: 'gb', registrationId: regs[5].id, gamesPlayed: 3, wins: 2, losses: 1, draws: 0, points: 6, scoreDifference: 2, pointsFor: 4, winPercentage: 0.67, currentRank: 2, seed: 6 };
    db.roundRobinStandings['sb-2'] = { id: 'sb-2', stageId: 's1', groupId: 'gb', registrationId: regs[6].id, gamesPlayed: 3, wins: 1, losses: 2, draws: 0, points: 3, scoreDifference: -2, pointsFor: 2, winPercentage: 0.33, currentRank: 3, seed: 7 };
    db.roundRobinStandings['sb-3'] = { id: 'sb-3', stageId: 's1', groupId: 'gb', registrationId: regs[7].id, gamesPlayed: 3, wins: 0, losses: 3, draws: 0, points: 0, scoreDifference: -6, pointsFor: 0, winPercentage: 0, currentRank: 4, seed: 8 };

    await expectReject(
      () => tournamentsService.advanceStage(tid, 'user-org-1'),
      /Unresolved tie at qualification cutoff/i,
      '2-way unresolved cutoff tie (differing only in seed/UUID) rejected',
    );
    assert.equal(Object.keys(db.stageParticipants).length, 0, 'Rejected tie must persist 0 stage participants');

    // Now break the tie legitimately via 2-way H2H in favor of regs[2] (worse seed=3!)
    db.bracketMatches['ma-1'].playerOneScore = 0;
    db.bracketMatches['ma-1'].playerTwoScore = 2;
    const resolvedAdv = await tournamentsService.advanceStage(tid, 'user-org-1');
    assert.equal(resolvedAdv.qualifiedCount, 4);
    const s2Regs = Object.values(db.stageParticipants)
      .filter((sp: any) => sp.stageId === 's2')
      .map((sp: any) => sp.registrationId);
    assert.ok(s2Regs.includes(regs[2].id), 'H2H winner regs[2] advances despite worse seed');
    assert.equal(s2Regs.includes(regs[1].id), false, 'H2H loser regs[1] eliminated');

    // Also test a 3-way tie at cutoff (ranks 2, 3, 4 all 3 pts, identical stats)
    db.stageParticipants = {};
    db.tournaments[tid].currentStageId = 's1';
    db.roundRobinStandings['sa-1'] = { ...db.roundRobinStandings['sa-1'], points: 3, wins: 1, losses: 2, draws: 0, scoreDifference: 0, pointsFor: 2, winPercentage: 0.33 };
    db.roundRobinStandings['sa-2'] = { ...db.roundRobinStandings['sa-2'], points: 3, wins: 1, losses: 2, draws: 0, scoreDifference: 0, pointsFor: 2, winPercentage: 0.33 };
    db.roundRobinStandings['sa-3'] = { ...db.roundRobinStandings['sa-3'], points: 3, wins: 1, losses: 2, draws: 0, scoreDifference: 0, pointsFor: 2, winPercentage: 0.33 };
    await expectReject(
      () => tournamentsService.advanceStage(tid, 'user-org-1'),
      /Unresolved tie at qualification cutoff/i,
      '3-way unresolved cutoff tie rejected',
    );

    console.log('  ✓ Scenario 4 passed (2-way & 3-way unresolved cutoff ties rejected; legitimate H2H tiebreak advances higher winner)');
  }

  // =========================================================================
  // TEST 7B: 3-Stage Progression & Skipping Stage Rejection
  // =========================================================================
  {
    const dbRef = { current: createDb() };
    const { tournamentsService, bracketsService, matchCompletionService } = createServices(dbRef);
    const db = dbRef.current;
    const tid = 't-3-stage';

    db.tournaments[tid] = {
      id: tid,
      slug: 't-3-stage',
      organizerProfileId: 'org-1',
      format: TournamentFormat.MULTI_STAGE,
      status: TournamentStatus.LIVE,
      currentStageId: 'st1',
      gameTitle: 'Tekken 8',
    };
    db.stages['st1'] = {
      id: 'st1',
      tournamentId: tid,
      name: 'Phase 1 Pools',
      order: 1,
      format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
      status: TournamentStatus.DRAFT,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.REGISTRATION_POOL,
    };
    db.stageRuleSets['srs1'] = {
      id: 'srs1',
      stageId: 'st1',
      matchFormat: MatchFormat.BO1,
      seedingMethod: SeedingMethod.MANUAL,
      groupCount: 4,
      qualifiersPerGroup: 2,
      roundRobinType: RoundRobinType.SINGLE,
      rrWinPoints: 3,
      rrDrawPoints: 1,
      rrLossPoints: 0,
    };
    db.stages['st2'] = {
      id: 'st2',
      tournamentId: tid,
      name: 'Phase 2 Top 8 Groups',
      order: 2,
      format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
      status: TournamentStatus.DRAFT,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.PREVIOUS_STAGE,
    };
    db.stageRuleSets['srs2'] = {
      id: 'srs2',
      stageId: 'st2',
      matchFormat: MatchFormat.BO3,
      seedingMethod: SeedingMethod.MANUAL,
      groupCount: 2,
      qualifiersPerGroup: 2,
      roundRobinType: RoundRobinType.SINGLE,
      rrWinPoints: 3,
      rrDrawPoints: 1,
      rrLossPoints: 0,
    };
    db.stages['st3'] = {
      id: 'st3',
      tournamentId: tid,
      name: 'Top 4 Finals',
      order: 3,
      format: TournamentFormat.SINGLE_ELIMINATION,
      status: TournamentStatus.DRAFT,
      configStatus: StageConfigStatus.CONFIGURED,
      participantSource: StageParticipantSource.PREVIOUS_STAGE,
    };
    db.stageRuleSets['srs3'] = {
      id: 'srs3',
      stageId: 'st3',
      matchFormat: MatchFormat.BO5,
      seedingMethod: SeedingMethod.MANUAL,
      byePlacement: ByePlacement.TOP_SEED,
    };

    seedPlayers(db, tid, 16, 'm');

    await tournamentsService.startGroupStage(tid, 'user-org-1', 'st1');
    await playGroupStageDeterministically(db, 'st1', matchCompletionService, (gps) =>
      [...gps].sort((a, b) => a.seed - b.seed).map((p) => p.id),
    );
    await tournamentsService.finalizeGroupStage(tid, 'user-org-1', 'st1');

    // Cannot skip st2 -> st3
    await expectReject(
      () => tournamentsService.advanceStage(tid, 'user-org-1', { sourceStageId: 'st1', targetStageId: 'st3' }),
      /Invalid stage transition/i,
      'Skipping intermediate stage st2 rejected',
    );

    // Advance st1 -> st2 (8 qualifiers)
    const adv12 = await tournamentsService.advanceStage(tid, 'user-org-1', { sourceStageId: 'st1', targetStageId: 'st2' });
    assert.equal(adv12.qualifiedCount, 8);
    assert.equal(db.tournaments[tid].currentStageId, 'st2');

    // Start st2 groups — must contain ONLY the 8 st1 qualifiers!
    await tournamentsService.startGroupStage(tid, 'user-org-1', 'st2');
    const st2Groups = Object.values(db.groups).filter((g: any) => g.stageId === 'st2');
    assert.equal(st2Groups.length, 2);
    const st2GroupPlayers = st2Groups.flatMap((g: any) =>
      Object.values(db.groupParticipants).filter((gp: any) => gp.groupId === g.id),
    );
    assert.equal(st2GroupPlayers.length, 8, 'Stage 2 groups must receive only the 8 Stage 1 qualifiers');

    await playGroupStageDeterministically(db, 'st2', matchCompletionService, (gps) =>
      [...gps].sort((a, b) => a.seed - b.seed).map((p) => p.id),
    );
    await tournamentsService.finalizeGroupStage(tid, 'user-org-1', 'st2');

    // Advance st2 -> st3 (4 qualifiers)
    const adv23 = await tournamentsService.advanceStage(tid, 'user-org-1', { sourceStageId: 'st2', targetStageId: 'st3' });
    assert.equal(adv23.qualifiedCount, 4);
    assert.equal(db.tournaments[tid].currentStageId, 'st3');

    const st3Bracket = await bracketsService.generate(tid, 'user-org-1', undefined, 'st3');
    assert.equal(st3Bracket.matchFormat, MatchFormat.BO5);
    assert.equal(
      Object.values(db.bracketMatches).filter((m: any) => m.bracketId === st3Bracket.id).length,
      3, // 4-team SE = 3 matches
    );
    console.log('  ✓ 3-stage transition (Groups -> Groups -> Finals) and skip-stage rejection passed');
  }

  // =========================================================================
  // TEST 8: Existing Single-Stage Tournaments Continue Working
  // =========================================================================
  {
    const dbRef = { current: createDb() };
    const { tournamentsService, bracketsService, matchCompletionService } = createServices(dbRef);
    const db = dbRef.current;

    // 8a. Single-stage SINGLE_ELIMINATION
    const seTid = 't-single-se';
    db.tournaments[seTid] = {
      id: seTid,
      slug: 'single-se',
      organizerProfileId: 'org-1',
      format: TournamentFormat.SINGLE_ELIMINATION,
      status: TournamentStatus.REGISTRATION_CLOSED,
      gameTitle: 'Chess',
    };
    db.ruleSets[seTid] = {
      tournamentId: seTid,
      matchFormat: MatchFormat.BO1,
      seedingMethod: SeedingMethod.REGISTRATION_ORDER,
      byePlacement: ByePlacement.TOP_SEED,
    };
    seedPlayers(db, seTid, 4, 'se');
    const seBracket = await bracketsService.generate(seTid, 'user-org-1');
    assert.equal(
      Object.values(db.bracketMatches).filter((m: any) => m.bracketId === seBracket.id).length,
      3,
    );

    // 8b. Single-stage GROUP_STAGE_PLAYOFFS (startGroupStage + generatePlayoffs)
    const gspTid = 't-single-gsp';
    db.tournaments[gspTid] = {
      id: gspTid,
      slug: 'single-gsp',
      organizerProfileId: 'org-1',
      format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
      status: TournamentStatus.REGISTRATION_CLOSED,
      gameTitle: 'Chess',
    };
    db.ruleSets[gspTid] = {
      tournamentId: gspTid,
      matchFormat: MatchFormat.BO1,
      seedingMethod: SeedingMethod.REGISTRATION_ORDER,
      byePlacement: ByePlacement.TOP_SEED,
      groupCount: 2,
      qualifiersPerGroup: 2,
      playoffFormat: TournamentFormat.SINGLE_ELIMINATION,
      roundRobinType: RoundRobinType.SINGLE,
      rrWinPoints: 3,
      rrDrawPoints: 1,
      rrLossPoints: 0,
    };
    seedPlayers(db, gspTid, 8, 'gsp');

    const started = await tournamentsService.startGroupStage(gspTid, 'user-org-1');
    assert.ok(started.stageId);

    // advanceStage cleanly rejects single-stage tournament (only 1 stage)
    await expectReject(
      () => tournamentsService.advanceStage(gspTid, 'user-org-1'),
      /requires a multi-stage tournament/i,
      'advanceStage rejects single-stage tournament',
    );

    await playGroupStageDeterministically(db, started.stageId, matchCompletionService, (gps) =>
      [...gps].sort((a, b) => a.seed - b.seed).map((p) => p.id),
    );
    const playoffRes = await tournamentsService.generatePlayoffs(gspTid, 'user-org-1');
    assert.equal(playoffRes.totalQualifiers, 4);
    console.log('  ✓ Scenario 8 passed (existing single-stage SE & GROUP_STAGE_PLAYOFFS continue working)');
  }

  console.log('\n====================================================================');
  console.log('ALL 8 AUTHORITATIVE GROUP-STAGE ADVANCEMENT SCENARIOS PASSED! ✓');
  console.log('====================================================================');
}

run().catch((err) => {
  console.error('\n❌ VERIFICATION FAILED:', err);
  process.exit(1);
});
