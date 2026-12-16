import { strict as assert } from 'assert';
import { ConfigService } from '@nestjs/config';
import {
  BracketStatus,
  MatchFormat,
  MatchStatus,
  RegistrationStatus,
  SeedingMethod,
  StageConfigStatus,
  SwissRoundStatus,
  TournamentFormat,
  TournamentStatus,
} from '@prisma/client';
import { CacheService } from '../src/modules/cache/cache.service';
import { CacheKeys } from '../src/modules/cache/cache.keys';
import { BracketsService } from '../src/modules/brackets/brackets.service';
import { MatchCompletionService } from '../src/modules/brackets/match-completion.service';
import { TournamentsService } from '../src/modules/tournaments/tournaments.service';
import { StatisticsService } from '../src/modules/statistics/statistics.service';
import { RoundRobinValidationService } from '../src/modules/round-robin/round-robin-validation.service';
import { RoundRobinTieBreakerService } from '../src/modules/round-robin/round-robin-tiebreaker.service';
import { RoundRobinFixtureService } from '../src/modules/round-robin/round-robin-fixture.service';
import { RoundRobinStandingsService } from '../src/modules/round-robin/round-robin-standings.service';
import { RoundRobinRoundService } from '../src/modules/round-robin/round-robin-round.service';
import { SwissTieBreakerService } from '../src/modules/swiss/swiss-tiebreaker.service';
import { SwissStandingsService } from '../src/modules/swiss/swiss-standings.service';
import { SwissRoundService } from '../src/modules/swiss/swiss-round.service';

type TableMap = Record<string, Record<string, any>>;

let seq = 1;
const nextId = (prefix: string) => `${prefix}-${seq++}`;

function createInMemoryPrisma() {
  const db: TableMap = {
    tournaments: {},
    stages: {},
    stageRuleSets: {},
    ruleSets: {},
    organizers: {},
    users: {},
    registrations: {},
    brackets: {},
    bracketMatches: {},
    tournamentGroups: {},
    groupParticipants: {},
    roundRobinRounds: {},
    roundRobinStandings: {},
    swissRounds: {},
    swissStandings: {},
    pairingHistories: {},
    matchOfficialAssignments: {},
    matchSchedules: {},
    matchDisputes: {},
    matchScoreSubmissions: {},
    notifications: {},
    auditLogs: {},
  };

  const matchFilter = (row: any, where: any): boolean => {
    if (!where) return true;
    for (const [key, val] of Object.entries(where)) {
      if (val === undefined) continue;
      if (key === 'OR' && Array.isArray(val)) {
        if (!val.some((sub) => matchFilter(row, sub))) return false;
        continue;
      }
      if (key === 'stage' && val && typeof val === 'object') {
        const st = db.stages[row.stageId];
        if (!st || !matchFilter(st, val)) return false;
        continue;
      }
      if (key === 'roundRobinRound' && val && typeof val === 'object') {
        const rr = db.roundRobinRounds[row.roundRobinRoundId];
        if (!rr || !matchFilter(rr, val)) return false;
        continue;
      }
      if (key === 'swissRound' && val && typeof val === 'object') {
        const sr = db.swissRounds[row.swissRoundId];
        if (!sr || !matchFilter(sr, val)) return false;
        continue;
      }
      if (key === 'bracket' && val && typeof val === 'object') {
        const b = db.brackets[row.bracketId];
        if (!b || !matchFilter(b, val)) return false;
        continue;
      }
      if (key === 'group' && val && typeof val === 'object') {
        const g = db.tournamentGroups[row.groupId];
        if (!g || !matchFilter(g, val)) return false;
        continue;
      }
      if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
        if ('in' in val) {
          if (!(val as any).in.includes(row[key])) return false;
          continue;
        }
        if ('notIn' in val) {
          if ((val as any).notIn.includes(row[key])) return false;
          continue;
        }
        if ('not' in val) {
          if (row[key] === (val as any).not) return false;
          continue;
        }
        if ('contains' in val) {
          const text = String(row[key] ?? '');
          const needle = String((val as any).contains);
          if ((val as any).mode === 'insensitive') {
            if (!text.toLowerCase().includes(needle.toLowerCase())) return false;
          } else if (!text.includes(needle)) {
            return false;
          }
          continue;
        }
      }
      if (row[key] !== val) return false;
    }
    return true;
  };

  const hydrateRegistration = (reg: any, include?: any) => {
    if (!reg) return null;
    const copy = { ...reg };
    if (include?.playerProfile) {
      copy.playerProfile = copy.playerProfile || {
        id: `pp-${reg.id}`,
        userId: `user-${reg.id}`,
        displayName: `Player ${reg.id}`,
        isVerified: false,
      };
    }
    return copy;
  };

  const hydrateStage = (stage: any, include?: any) => {
    if (!stage) return null;
    const copy: any = { ...stage };
    if (include?.ruleSet) {
      copy.ruleSet =
        Object.values(db.stageRuleSets).find((rs) => rs.stageId === stage.id) || null;
    }
    if (include?.bracket) {
      copy.bracket =
        Object.values(db.brackets).find((b) => b.stageId === stage.id) || null;
    }
    if (include?.tournament) {
      copy.tournament = hydrateTournament(db.tournaments[stage.tournamentId], include.tournament.include);
    }
    return copy;
  };

  const hydrateBracket = (b: any, include?: any) => {
    if (!b) return null;
    const copy: any = { ...b };
    if (include?.tournament) {
      copy.tournament = hydrateTournament(db.tournaments[b.tournamentId], include.tournament.include);
    }
    if (include?.stage) {
      copy.stage = b.stageId ? hydrateStage(db.stages[b.stageId], include.stage.include) : null;
    }
    if (include?.matches) {
      let matches = Object.values(db.bracketMatches).filter((m) => m.bracketId === b.id);
      if (include.matches.where) {
        matches = matches.filter((m) => matchFilter(m, include.matches.where));
      }
      copy.matches = matches
        .map((m) => {
          const mc: any = { ...m };
          if (include.matches.include?.playerOneRegistration) {
            mc.playerOneRegistration = hydrateRegistration(
              db.registrations[m.playerOneRegistrationId],
              include.matches.include.playerOneRegistration.include,
            );
          }
          if (include.matches.include?.playerTwoRegistration) {
            mc.playerTwoRegistration = hydrateRegistration(
              db.registrations[m.playerTwoRegistrationId],
              include.matches.include.playerTwoRegistration.include,
            );
          }
          if (include.matches.include?.winnerRegistration) {
            mc.winnerRegistration = hydrateRegistration(
              db.registrations[m.winnerRegistrationId],
              include.matches.include.winnerRegistration.include,
            );
          }
          return mc;
        })
        .sort((a, b2) => a.round - b2.round || a.matchNumber - b2.matchNumber);
    }
    return copy;
  };

  const hydrateGroup = (g: any, include?: any) => {
    if (!g) return null;
    const copy: any = { ...g };
    if (include?.participants) {
      const gps = Object.values(db.groupParticipants).filter((gp) => gp.groupId === g.id);
      copy.participants = gps.map((gp) => ({
        ...gp,
        registration: hydrateRegistration(
          db.registrations[gp.registrationId],
          include.participants.include?.registration?.include,
        ),
      }));
    }
    if (include?.standings) {
      let stds = Object.values(db.roundRobinStandings).filter((s) => s.groupId === g.id);
      if (include.standings.where) {
        stds = stds.filter((s) => matchFilter(s, include.standings.where));
      }
      copy.standings = stds
        .map((s) => ({
          ...s,
          registration: hydrateRegistration(
            db.registrations[s.registrationId],
            include.standings.include?.registration?.include,
          ),
        }))
        .sort((a, b) => a.currentRank - b.currentRank);
    }
    if (include?.matches) {
      copy.matches = Object.values(db.bracketMatches)
        .filter((m) => m.groupId === g.id)
        .map((m) => ({
          ...m,
          playerOneRegistration: hydrateRegistration(db.registrations[m.playerOneRegistrationId], { playerProfile: true }),
          playerTwoRegistration: hydrateRegistration(db.registrations[m.playerTwoRegistrationId], { playerProfile: true }),
          winnerRegistration: hydrateRegistration(db.registrations[m.winnerRegistrationId], { playerProfile: true }),
          roundRobinRound: m.roundRobinRoundId ? db.roundRobinRounds[m.roundRobinRoundId] || null : null,
        }))
        .sort((a, b) => a.round - b.round || a.matchNumber - b.matchNumber);
    }
    if (include?.stage) {
      copy.stage = g.stageId ? hydrateStage(db.stages[g.stageId], include.stage.include) : null;
    }
    if (include?.tournament) {
      copy.tournament = hydrateTournament(db.tournaments[g.tournamentId], include.tournament.include);
    }
    return copy;
  };

  const hydrateTournament = (t: any, include?: any) => {
    if (!t) return null;
    const copy: any = { ...t };
    if (include?.organizerProfile) {
      copy.organizerProfile = db.organizers[t.organizerProfileId] || null;
    }
    if (include?.ruleSet) {
      copy.ruleSet = db.ruleSets[t.id] || null;
    }
    if (include?.stages) {
      let stages = Object.values(db.stages).filter((s) => s.tournamentId === t.id);
      if (include.stages.where) {
        stages = stages.filter((s) => matchFilter(s, include.stages.where));
      }
      stages.sort((a, b) => a.order - b.order);
      copy.stages = stages.map((s) => hydrateStage(s, include.stages.include));
    }
    if (include?.registrations) {
      let regs = Object.values(db.registrations).filter((r) => r.tournamentId === t.id);
      if (include.registrations.where) {
        regs = regs.filter((r) => matchFilter(r, include.registrations.where));
      }
      copy.registrations = regs.map((r) => hydrateRegistration(r, include.registrations.include));
    }
    if (include?.brackets || include?.bracket) {
      const bInclude = include.brackets?.include || include.bracket?.include;
      const brackets = Object.values(db.brackets)
        .filter((b) => b.tournamentId === t.id)
        .map((b) => hydrateBracket(b, bInclude));
      copy.brackets = brackets;
      copy.bracket = brackets[0] || null;
    }
    if (include?.groups) {
      copy.groups = Object.values(db.tournamentGroups)
        .filter((g) => g.tournamentId === t.id)
        .map((g) => hydrateGroup(g, include.groups.include))
        .sort((a, b) => a.name.localeCompare(b.name));
    }
    return copy;
  };

  const prisma: any = {
    db,
    $transaction: async (cb: any) => cb(prisma),
    tournament: {
      findUnique: async ({ where, include, select }: any) => {
        const t = db.tournaments[where.id];
        if (!t) return null;
        if (select) {
          const out: any = {};
          for (const k of Object.keys(select)) {
            if (select[k]) out[k] = t[k];
          }
          return out;
        }
        return hydrateTournament(t, include);
      },
      update: async ({ where, data }: any) => {
        const t = db.tournaments[where.id];
        if (!t) throw new Error(`Tournament ${where.id} missing`);
        Object.assign(t, data);
        return { ...t };
      },
    },
    user: {
      findUnique: async ({ where }: any) => {
        if (where?.id) return db.users[where.id] || null;
        return null;
      },
      findFirst: async () => null,
    },
    tournamentOfficial: {
      findFirst: async () => null,
    },
    tournamentStage: {
      findUnique: async ({ where, include }: any) => hydrateStage(db.stages[where.id], include),
      findFirst: async ({ where, include, orderBy }: any) => {
        let rows = Object.values(db.stages).filter((s) => matchFilter(s, where));
        if (orderBy?.order === 'asc') rows.sort((a, b) => a.order - b.order);
        return rows[0] ? hydrateStage(rows[0], include) : null;
      },
      findMany: async ({ where, include, orderBy }: any) => {
        let rows = Object.values(db.stages).filter((s) => matchFilter(s, where));
        if (orderBy?.order === 'asc') rows.sort((a, b) => a.order - b.order);
        return rows.map((r) => hydrateStage(r, include));
      },
      create: async ({ data, include }: any) => {
        const id = data.id || nextId('stage');
        const row = {
          id,
          status: TournamentStatus.DRAFT,
          configStatus: StageConfigStatus.CONFIGURED,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        db.stages[id] = row;
        return hydrateStage(row, include);
      },
      update: async ({ where, data }: any) => {
        const s = db.stages[where.id];
        if (!s) throw new Error(`Stage ${where.id} not found`);
        Object.assign(s, data);
        return { ...s };
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const row of Object.values(db.stages)) {
          if (matchFilter(row, where)) {
            Object.assign(row, data);
            count++;
          }
        }
        return { count };
      },
    },
    tournamentSettings: {
      findUnique: async () => null,
    },
    organizerProfile: {
      findUnique: async ({ where }: any) => {
        if (where?.id) return db.organizers[where.id] || null;
        if (where?.userId) return Object.values(db.organizers).find((o) => o.userId === where.userId) || null;
        return null;
      },
    },
    registration: {
      count: async ({ where }: any) =>
        Object.values(db.registrations).filter((r) => matchFilter(r, where)).length,
      findUnique: async ({ where, include }: any) => {
        const reg = db.registrations[where.id];
        return reg ? hydrateRegistration(reg, include) : null;
      },
      findMany: async ({ where, include }: any) =>
        Object.values(db.registrations)
          .filter((r) => matchFilter(r, where))
          .map((r) => hydrateRegistration(r, include)),
    },
    team: {
      findUnique: async () => null,
      findMany: async () => [],
    },
    playerProfile: {
      findMany: async ({ where }: any) => {
        const ids: string[] = where?.id?.in || [];
        return Object.values(db.registrations)
          .map((r) => r.playerProfile)
          .filter((pp) => pp && (ids.length === 0 || ids.includes(pp.id)));
      },
    },
    bracket: {
      findUnique: async ({ where, include }: any) => hydrateBracket(db.brackets[where.id], include),
      findFirst: async ({ where, include }: any) => {
        const b = Object.values(db.brackets).find((row) => matchFilter(row, where));
        return hydrateBracket(b, include);
      },
      findMany: async ({ where, include }: any) =>
        Object.values(db.brackets)
          .filter((row) => matchFilter(row, where))
          .map((b) => hydrateBracket(b, include)),
      create: async ({ data }: any) => {
        const id = data.id || nextId('bracket');
        const row = { id, stageId: null, createdAt: new Date(), updatedAt: new Date(), ...data };
        db.brackets[id] = row;
        return { ...row };
      },
      update: async ({ where, data }: any) => {
        const b = db.brackets[where.id];
        if (!b) throw new Error(`Bracket ${where.id} not found`);
        Object.assign(b, data);
        return { ...b };
      },
      delete: async ({ where }: any) => {
        const b = db.brackets[where.id];
        if (b) delete db.brackets[where.id];
        return b;
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, row] of Object.entries(db.brackets)) {
          if (matchFilter(row, where)) {
            delete db.brackets[id];
            count++;
          }
        }
        return { count };
      },
    },
    bracketMatch: {
      findUnique: async ({ where, include }: any) => {
        const m = db.bracketMatches[where.id];
        if (!m) return null;
        const copy: any = { ...m };
        if (include?.swissRound && m.swissRoundId) {
          const sr = db.swissRounds[m.swissRoundId];
          copy.swissRound = sr
            ? {
                ...sr,
                ...(include.swissRound.include?.stage
                  ? { stage: hydrateStage(db.stages[sr.stageId], include.swissRound.include.stage.include) }
                  : {}),
              }
            : null;
        }
        if (include?.roundRobinRound && m.roundRobinRoundId) {
          const rr = db.roundRobinRounds[m.roundRobinRoundId];
          copy.roundRobinRound = rr
            ? {
                ...rr,
                ...(include.roundRobinRound.include?.stage
                  ? { stage: hydrateStage(db.stages[rr.stageId], include.roundRobinRound.include.stage.include) }
                  : {}),
              }
            : null;
        }
        if (include?.bracket) {
          copy.bracket = m.bracketId ? hydrateBracket(db.brackets[m.bracketId], include.bracket.include) : null;
        }
        if (include?.stage) {
          copy.stage = m.stageId ? hydrateStage(db.stages[m.stageId], include.stage.include) : null;
        }
        if (include?.group) {
          copy.group = m.groupId ? hydrateGroup(db.tournamentGroups[m.groupId], include.group.include) : null;
        }
        if (include?.playerOneRegistration) {
          copy.playerOneRegistration = hydrateRegistration(db.registrations[m.playerOneRegistrationId], include.playerOneRegistration.include);
        }
        if (include?.playerTwoRegistration) {
          copy.playerTwoRegistration = hydrateRegistration(db.registrations[m.playerTwoRegistrationId], include.playerTwoRegistration.include);
        }
        if (include?.winnerRegistration) {
          copy.winnerRegistration = hydrateRegistration(db.registrations[m.winnerRegistrationId], include.winnerRegistration.include);
        }
        if (include?.schedules) {
          copy.schedules = Object.values(db.matchSchedules).filter((s) => s.matchId === m.id);
        }
        if (include?.officialAssignments) {
          copy.officialAssignments = Object.values(db.matchOfficialAssignments).filter((o) => o.matchId === m.id);
        }
        if (include?.disputes) {
          copy.disputes = Object.values(db.matchDisputes).filter((d) => d.matchId === m.id);
        }
        return copy;
      },
      count: async ({ where }: any) =>
        Object.values(db.bracketMatches).filter((m) => matchFilter(m, where)).length,
      findFirst: async ({ where, include }: any) => {
        const m = Object.values(db.bracketMatches).find((row) => matchFilter(row, where));
        if (!m) return null;
        return prisma.bracketMatch.findUnique({ where: { id: m.id }, include });
      },
      findMany: async ({ where, include, orderBy, select, take }: any) => {
        let rows = Object.values(db.bracketMatches).filter((m) => matchFilter(m, where));
        if (Array.isArray(orderBy)) {
          rows.sort((a, b) => a.round - b.round || a.matchNumber - b.matchNumber);
        }
        if (typeof take === 'number') {
          rows = rows.slice(0, take);
        }
        const results: any[] = [];
        for (const m of rows) {
          if (select?.id) {
            results.push({ id: m.id });
          } else {
            results.push(await prisma.bracketMatch.findUnique({ where: { id: m.id }, include }));
          }
        }
        return results;
      },
      create: async ({ data }: any) => {
        const id = data.id || nextId('match');
        const row = {
          id,
          bracketSide: 'WINNERS',
          playerOneScore: 0,
          playerTwoScore: 0,
          winnerRegistrationId: null,
          isBye: false,
          bracketId: null,
          groupId: null,
          roundRobinRoundId: null,
          swissRoundId: null,
          stageId: null,
          ...data,
        };
        db.bracketMatches[id] = row;
        return { ...row };
      },
      createMany: async ({ data }: any) => {
        for (const d of data) {
          const id = d.id || nextId('match');
          db.bracketMatches[id] = {
            id,
            bracketSide: 'WINNERS',
            playerOneScore: 0,
            playerTwoScore: 0,
            winnerRegistrationId: null,
            isBye: false,
            bracketId: null,
            groupId: null,
            roundRobinRoundId: null,
            swissRoundId: null,
            stageId: null,
            ...d,
          };
        }
        return { count: data.length };
      },
      update: async ({ where, data }: any) => {
        const m = db.bracketMatches[where.id];
        if (!m) throw new Error(`Match ${where.id} not found`);
        Object.assign(m, data);
        return { ...m };
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const row of Object.values(db.bracketMatches)) {
          if (matchFilter(row, where)) {
            Object.assign(row, data);
            count++;
          }
        }
        return { count };
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, row] of Object.entries(db.bracketMatches)) {
          if (matchFilter(row, where)) {
            delete db.bracketMatches[id];
            count++;
          }
        }
        return { count };
      },
    },
    tournamentGroup: {
      findMany: async ({ where, include, orderBy, select }: any) => {
        let rows = Object.values(db.tournamentGroups).filter((g) => matchFilter(g, where));
        if (orderBy?.name === 'asc') rows.sort((a, b) => a.name.localeCompare(b.name));
        return rows.map((g) => (select?.id ? { id: g.id } : hydrateGroup(g, include)));
      },
      create: async ({ data }: any) => {
        const id = data.id || nextId('group');
        const row = {
          id,
          tournamentId: data.tournamentId,
          stageId: data.stageId ?? null,
          name: data.name,
          createdAt: new Date(),
        };
        db.tournamentGroups[id] = row;
        if (Array.isArray(data.participants?.create)) {
          for (const p of data.participants.create) {
            const gpId = nextId('gp');
            db.groupParticipants[gpId] = {
              id: gpId,
              groupId: id,
              registrationId: p.registrationId,
            };
          }
        }
        return { ...row };
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const row of Object.values(db.tournamentGroups)) {
          if (matchFilter(row, where)) {
            Object.assign(row, data);
            count++;
          }
        }
        return { count };
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, row] of Object.entries(db.tournamentGroups)) {
          if (matchFilter(row, where)) {
            delete db.tournamentGroups[id];
            for (const [gpId, gp] of Object.entries(db.groupParticipants)) {
              if (gp.groupId === id) delete db.groupParticipants[gpId];
            }
            count++;
          }
        }
        return { count };
      },
    },
    groupParticipant: {
      findMany: async ({ where, include }: any) =>
        Object.values(db.groupParticipants)
          .filter((gp) => matchFilter(gp, where))
          .map((gp) => ({
            ...gp,
            registration: include?.registration
              ? hydrateRegistration(db.registrations[gp.registrationId], include.registration.include)
              : undefined,
          })),
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, row] of Object.entries(db.groupParticipants)) {
          if (matchFilter(row, where)) {
            delete db.groupParticipants[id];
            count++;
          }
        }
        return { count };
      },
    },
    roundRobinRound: {
      findMany: async ({ where, include, orderBy, select }: any) => {
        let rows = Object.values(db.roundRobinRounds).filter((r) => matchFilter(r, where));
        if (orderBy?.roundNumber === 'asc') rows.sort((a, b) => a.roundNumber - b.roundNumber);
        return rows.map((r) => {
          if (select?.id) return { id: r.id };
          const copy: any = { ...r };
          if (include?.matches) {
            copy.matches = Object.values(db.bracketMatches)
              .filter((m) => m.roundRobinRoundId === r.id)
              .map((m) => ({ ...m }));
          }
          return copy;
        });
      },
      create: async ({ data }: any) => {
        const id = data.id || nextId('rrRound');
        const row = { id, ...data };
        db.roundRobinRounds[id] = row;
        return { ...row };
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const row of Object.values(db.roundRobinRounds)) {
          if (matchFilter(row, where)) {
            Object.assign(row, data);
            count++;
          }
        }
        return { count };
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, row] of Object.entries(db.roundRobinRounds)) {
          if (matchFilter(row, where)) {
            delete db.roundRobinRounds[id];
            count++;
          }
        }
        return { count };
      },
    },
    roundRobinStanding: {
      findMany: async ({ where, include, orderBy }: any) => {
        let rows = Object.values(db.roundRobinStandings).filter((s) => matchFilter(s, where));
        if (orderBy?.currentRank === 'asc') rows.sort((a, b) => a.currentRank - b.currentRank);
        return rows.map((s) => ({
          ...s,
          registration: include?.registration
            ? hydrateRegistration(db.registrations[s.registrationId], include.registration.include)
            : undefined,
        }));
      },
      upsert: async ({ where, create, update }: any) => {
        const key = where.stageId_registrationId;
        const existing = Object.values(db.roundRobinStandings).find(
          (s) => s.stageId === key.stageId && s.registrationId === key.registrationId,
        );
        if (existing) {
          Object.assign(existing, update);
          return { ...existing };
        }
        const id = nextId('rrStand');
        const row = { id, ...create };
        db.roundRobinStandings[id] = row;
        return { ...row };
      },
      update: async ({ where, data }: any) => {
        let target: any = null;
        if (where.id) {
          target = db.roundRobinStandings[where.id];
        } else if (where.stageId_registrationId) {
          target = Object.values(db.roundRobinStandings).find(
            (s) =>
              s.stageId === where.stageId_registrationId.stageId &&
              s.registrationId === where.stageId_registrationId.registrationId,
          );
        }
        if (!target) throw new Error('RoundRobinStanding not found');
        Object.assign(target, data);
        return { ...target };
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, row] of Object.entries(db.roundRobinStandings)) {
          if (matchFilter(row, where)) {
            delete db.roundRobinStandings[id];
            count++;
          }
        }
        return { count };
      },
    },
    swissRound: {
      findUnique: async ({ where, include }: any) => {
        let found: any = null;
        if (where?.id) {
          found = db.swissRounds[where.id] || null;
        } else if (where?.stageId_roundNumber) {
          found =
            Object.values(db.swissRounds).find(
              (r) =>
                r.stageId === where.stageId_roundNumber.stageId &&
                r.roundNumber === where.stageId_roundNumber.roundNumber,
            ) || null;
        }
        if (!found) return null;
        const copy: any = { ...found };
        if (include?.matches) {
          copy.matches = Object.values(db.bracketMatches).filter((m) => m.swissRoundId === found.id);
        }
        return copy;
      },
      findFirst: async ({ where, orderBy }: any) => {
        let rows = Object.values(db.swissRounds).filter((r) => matchFilter(r, where));
        if (orderBy?.roundNumber === 'desc') rows.sort((a, b) => b.roundNumber - a.roundNumber);
        return rows[0] ? { ...rows[0] } : null;
      },
      findMany: async ({ where, include, orderBy, select }: any) => {
        let rows = Object.values(db.swissRounds).filter((r) => matchFilter(r, where));
        if (orderBy?.roundNumber === 'asc') rows.sort((a, b) => a.roundNumber - b.roundNumber);
        return rows.map((r) => {
          if (select?.id) return { id: r.id };
          const copy: any = { ...r };
          if (include?.matches) {
            copy.matches = Object.values(db.bracketMatches)
              .filter((m) => m.swissRoundId === r.id)
              .map((m) => ({
                ...m,
                playerOneRegistration: hydrateRegistration(db.registrations[m.playerOneRegistrationId], { playerProfile: true }),
                playerTwoRegistration: hydrateRegistration(db.registrations[m.playerTwoRegistrationId], { playerProfile: true }),
                winnerRegistration: hydrateRegistration(db.registrations[m.winnerRegistrationId], { playerProfile: true }),
              }));
          }
          return copy;
        });
      },
      create: async ({ data }: any) => {
        const id = data.id || nextId('swissRound');
        const row = { id, ...data };
        db.swissRounds[id] = row;
        return { ...row };
      },
      update: async ({ where, data }: any) => {
        const r = db.swissRounds[where.id];
        if (!r) throw new Error(`SwissRound ${where.id} not found`);
        Object.assign(r, data);
        return { ...r };
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const row of Object.values(db.swissRounds)) {
          if (matchFilter(row, where)) {
            Object.assign(row, data);
            count++;
          }
        }
        return { count };
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, row] of Object.entries(db.swissRounds)) {
          if (matchFilter(row, where)) {
            delete db.swissRounds[id];
            count++;
          }
        }
        return { count };
      },
    },
    swissStanding: {
      count: async ({ where }: any) =>
        Object.values(db.swissStandings).filter((s) => matchFilter(s, where)).length,
      findUnique: async ({ where }: any) => {
        if (where?.id) return db.swissStandings[where.id] || null;
        if (where?.stageId_registrationId) {
          return (
            Object.values(db.swissStandings).find(
              (s) =>
                s.stageId === where.stageId_registrationId.stageId &&
                s.registrationId === where.stageId_registrationId.registrationId,
            ) || null
          );
        }
        return null;
      },
      findMany: async ({ where, include, orderBy }: any) => {
        let rows = Object.values(db.swissStandings).filter((s) => matchFilter(s, where));
        if (Array.isArray(orderBy)) {
          rows.sort((a, b) => (b.points ?? 0) - (a.points ?? 0));
        }
        return rows.map((s) => ({
          ...s,
          registration: include?.registration
            ? hydrateRegistration(db.registrations[s.registrationId], include.registration.include)
            : undefined,
        }));
      },
      create: async ({ data }: any) => {
        const id = data.id || nextId('swissStand');
        const row = { id, ...data };
        db.swissStandings[id] = row;
        return { ...row };
      },
      createMany: async ({ data }: any) => {
        for (const d of data) {
          const id = d.id || nextId('swissStand');
          db.swissStandings[id] = { id, ...d };
        }
        return { count: data.length };
      },
      update: async ({ where, data }: any) => {
        let target: any = null;
        if (where?.id) target = db.swissStandings[where.id];
        else if (where?.stageId_registrationId) {
          target = Object.values(db.swissStandings).find(
            (s) =>
              s.stageId === where.stageId_registrationId.stageId &&
              s.registrationId === where.stageId_registrationId.registrationId,
          );
        }
        if (!target) throw new Error('SwissStanding not found');
        Object.assign(target, data);
        return { ...target };
      },
      upsert: async ({ where, create, update }: any) => {
        const key = where.stageId_registrationId;
        const existing = Object.values(db.swissStandings).find(
          (s) => s.stageId === key.stageId && s.registrationId === key.registrationId,
        );
        if (existing) {
          Object.assign(existing, update);
          return { ...existing };
        }
        const id = nextId('swissStand');
        const row = { id, ...create };
        db.swissStandings[id] = row;
        return { ...row };
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const row of Object.values(db.swissStandings)) {
          if (matchFilter(row, where)) {
            Object.assign(row, data);
            count++;
          }
        }
        return { count };
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, row] of Object.entries(db.swissStandings)) {
          if (matchFilter(row, where)) {
            delete db.swissStandings[id];
            count++;
          }
        }
        return { count };
      },
    },
    pairingHistory: {
      count: async ({ where }: any) =>
        Object.values(db.pairingHistories).filter((ph) => matchFilter(ph, where)).length,
      findFirst: async ({ where }: any) => {
        const found = Object.values(db.pairingHistories).find((ph) => matchFilter(ph, where));
        return found ? { ...found } : null;
      },
      findMany: async ({ where }: any) =>
        Object.values(db.pairingHistories).filter((ph) => matchFilter(ph, where)),
      create: async ({ data }: any) => {
        const id = data.id || nextId('ph');
        const row = { id, standingsProcessedAt: null, ...data };
        db.pairingHistories[id] = row;
        return { ...row };
      },
      createMany: async ({ data }: any) => {
        for (const d of data) {
          const id = nextId('ph');
          db.pairingHistories[id] = { id, standingsProcessedAt: null, ...d };
        }
        return { count: data.length };
      },
      update: async ({ where, data }: any) => {
        const target = db.pairingHistories[where.id];
        if (!target) throw new Error(`PairingHistory ${where.id} not found`);
        Object.assign(target, data);
        return { ...target };
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, row] of Object.entries(db.pairingHistories)) {
          if (matchFilter(row, where)) {
            delete db.pairingHistories[id];
            count++;
          }
        }
        return { count };
      },
    },
    matchOfficialAssignment: {
      findMany: async ({ where }: any) =>
        Object.values(db.matchOfficialAssignments).filter((o) => matchFilter(o, where)),
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, row] of Object.entries(db.matchOfficialAssignments)) {
          if (matchFilter(row, where)) {
            delete db.matchOfficialAssignments[id];
            count++;
          }
        }
        return { count };
      },
    },
    matchSchedule: {
      findMany: async ({ where }: any) =>
        Object.values(db.matchSchedules).filter((s) => matchFilter(s, where)),
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, row] of Object.entries(db.matchSchedules)) {
          if (matchFilter(row, where)) {
            delete db.matchSchedules[id];
            count++;
          }
        }
        return { count };
      },
    },
    matchDispute: {
      findFirst: async ({ where }: any) =>
        Object.values(db.matchDisputes).find((d) => matchFilter(d, where)) || null,
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, row] of Object.entries(db.matchDisputes)) {
          if (matchFilter(row, where)) {
            delete db.matchDisputes[id];
            count++;
          }
        }
        return { count };
      },
    },
    matchScoreSubmission: {
      findUnique: async ({ where }: any) => db.matchScoreSubmissions[where.id] || null,
      findMany: async ({ where, include }: any) =>
        Object.values(db.matchScoreSubmissions)
          .filter((s) => matchFilter(s, where))
          .map((s) => ({
            ...s,
            ...(include?.submitterRegistration
              ? {
                  submitterRegistration: hydrateRegistration(
                    db.registrations[s.submitterRegistrationId],
                    include.submitterRegistration.include,
                  ),
                }
              : {}),
          })),
      update: async ({ where, data }: any) => {
        const sub = db.matchScoreSubmissions[where.id];
        if (!sub) throw new Error(`Submission ${where.id} not found`);
        Object.assign(sub, data);
        return { ...sub };
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, row] of Object.entries(db.matchScoreSubmissions)) {
          if (matchFilter(row, where)) {
            delete db.matchScoreSubmissions[id];
            count++;
          }
        }
        return { count };
      },
    },
    notification: {
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, row] of Object.entries(db.notifications)) {
          if (matchFilter(row, where)) {
            delete db.notifications[id];
            count++;
          }
        }
        return { count };
      },
    },
    auditLog: {
      create: async ({ data }: any) => {
        const id = data.id || nextId('audit');
        const row = { id, ...data };
        db.auditLogs[id] = row;
        return { ...row };
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const row of Object.values(db.auditLogs)) {
          if (matchFilter(row, where)) {
            Object.assign(row, data);
            count++;
          }
        }
        return { count };
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, row] of Object.entries(db.auditLogs)) {
          if (matchFilter(row, where)) {
            delete db.auditLogs[id];
            count++;
          }
        }
        return { count };
      },
    },
  };

  return prisma;
}

async function expectReject(fn: () => Promise<any>, expectedSubstring: string, label: string) {
  let threw = false;
  try {
    await fn();
  } catch (err: any) {
    threw = true;
    const msg = String(err?.message || err);
    assert(
      msg.toLowerCase().includes(expectedSubstring.toLowerCase()),
      `[${label}] Expected error containing "${expectedSubstring}", got "${msg}"`,
    );
  }
  assert(threw, `[${label}] Expected rejection but call succeeded`);
}

function seedPlayers(db: TableMap, tournamentId: string, count: number) {
  const regIds: string[] = [];
  for (let i = 1; i <= count; i++) {
    const id = `${tournamentId}-reg-${i}`;
    db.registrations[id] = {
      id,
      tournamentId,
      playerProfileId: `pp-${id}`,
      status: RegistrationStatus.APPROVED,
      seed: i,
      createdAt: new Date(2026, 1, 1, 10, i),
      playerProfile: {
        id: `pp-${id}`,
        userId: `u-${id}`,
        displayName: `Player ${i}`,
        isVerified: i % 2 === 1,
      },
    };
    regIds.push(id);
  }
  return regIds;
}

async function runTests() {
  console.log('================================================================');
  console.log('TASK A — STAGE ISOLATION & DATA SAFETY VERIFICATION');
  console.log('================================================================');

  const prisma = createInMemoryPrisma();
  const db: TableMap = prisma.db;

  const configMap: Record<string, any> = {
    'app.cache.enabled': true,
    'app.cache.prefix': 'task-a-test',
    'app.cache.ttl.bracket': 60,
    'app.cache.ttl.standings': 60,
    'app.cache.ttl.publicApi': 60,
  };
  const configService = new ConfigService(configMap);
  // Intentionally do NOT call cacheService.onModuleInit() so it runs against in-memory cache (no Redis dependency)
  const cacheService = new CacheService(configService);

  const auditLogsService: any = {
    recordLog: async () => ({ id: nextId('audit') }),
  };
  const webhooksService: any = {
    trigger: async () => undefined,
  };

  const rrValidation = new RoundRobinValidationService(prisma);
  const rrTieBreaker = new RoundRobinTieBreakerService();
  const rrFixture = new RoundRobinFixtureService(prisma, rrValidation);
  const rrStandings = new RoundRobinStandingsService(
    prisma,
    rrValidation,
    rrTieBreaker,
    cacheService,
    configService,
  );
  const rrRound = new RoundRobinRoundService(
    prisma,
    rrValidation,
    rrStandings,
    rrFixture,
    cacheService,
  );

  const swissTieBreaker = new SwissTieBreakerService(prisma);
  const swissStandings = new SwissStandingsService(prisma, swissTieBreaker);
  const swissRound = new SwissRoundService(
    prisma,
    swissStandings,
    swissTieBreaker,
    cacheService,
    configService,
  );

  const bracketsService = new BracketsService(prisma, cacheService, configService);
  const notificationsService: any = {
    notify: async () => undefined,
  };
  const matchCompletionService = new MatchCompletionService(
    prisma,
    swissStandings,
    rrStandings,
    notificationsService,
    auditLogsService,
    cacheService,
  );
  const statisticsService = new StatisticsService(prisma, cacheService, configService);
  const tournamentsService = new TournamentsService(
    prisma,
    rrFixture,
    rrStandings,
    bracketsService,
    auditLogsService,
    webhooksService,
    cacheService,
    configService,
  );

  db.organizers['org-1'] = { id: 'org-1', userId: 'user-org-1' };
  db.users['user-org-1'] = { id: 'user-org-1', role: 'ORGANIZER', displayName: 'Organizer 1' };
  db.users['user-other'] = { id: 'user-other', role: 'PLAYER', displayName: 'Other User' };
  db.users['user-admin'] = { id: 'user-admin', role: 'ADMIN', displayName: 'Admin User' };

  // =========================================================================
  // 1. Two ROUND_ROBIN stages in one tournament
  // =========================================================================
  console.log('\n[1] Two ROUND_ROBIN stages in one tournament');
  const rrTid = 'tourn-rr-multi';
  db.tournaments[rrTid] = {
    id: rrTid,
    organizerProfileId: 'org-1',
    format: TournamentFormat.MULTI_STAGE,
    status: TournamentStatus.REGISTRATION_CLOSED,
    gameTitle: 'Chess',
  };
  db.ruleSets[rrTid] = {
    tournamentId: rrTid,
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    roundRobinType: 'SINGLE',
    rrWinPoints: 3,
    rrDrawPoints: 1,
    rrLossPoints: 0,
  };
  db.stages['rr-s1'] = {
    id: 'rr-s1',
    tournamentId: rrTid,
    name: 'RR Qualifiers',
    order: 1,
    format: TournamentFormat.ROUND_ROBIN,
    status: TournamentStatus.DRAFT,
    configStatus: StageConfigStatus.CONFIGURED,
  };
  db.stages['rr-s2'] = {
    id: 'rr-s2',
    tournamentId: rrTid,
    name: 'RR Premier League',
    order: 2,
    format: TournamentFormat.ROUND_ROBIN,
    status: TournamentStatus.DRAFT,
    configStatus: StageConfigStatus.CONFIGURED,
  };
  db.stageRuleSets['srs-rr-1'] = {
    id: 'srs-rr-1',
    stageId: 'rr-s1',
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    roundRobinType: 'SINGLE',
    rrWinPoints: 3,
    rrDrawPoints: 1,
    rrLossPoints: 0,
  };
  db.stageRuleSets['srs-rr-2'] = {
    id: 'srs-rr-2',
    stageId: 'rr-s2',
    matchFormat: MatchFormat.BO3,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    roundRobinType: 'DOUBLE',
    rrWinPoints: 2,
    rrDrawPoints: 1,
    rrLossPoints: 0,
  };
  seedPlayers(db, rrTid, 4);

  // Ambiguous call without stageId MUST fail
  await expectReject(
    () => rrRound.initializeStage(rrTid, 'user-org-1'),
    'multiple ROUND_ROBIN stages',
    'RR initializeStage ambiguous',
  );
  await expectReject(
    () => rrStandings.getStandings(rrTid),
    'multiple ROUND_ROBIN stages',
    'RR getStandings ambiguous',
  );
  await expectReject(
    () => rrRound.listRounds(rrTid),
    'multiple ROUND_ROBIN stages',
    'RR listRounds ambiguous',
  );

  const rrInit1 = await rrRound.initializeStage(rrTid, 'user-org-1', 'rr-s1');
  const rrInit2 = await rrRound.initializeStage(rrTid, 'user-org-1', 'rr-s2');
  assert.equal(rrInit1.stageId, 'rr-s1');
  assert.equal(rrInit1.totalRounds, 3, 'Single RR with 4 players = 3 rounds');
  assert.equal(rrInit2.stageId, 'rr-s2');
  assert.equal(rrInit2.totalRounds, 6, 'Double RR with 4 players = 6 rounds');

  // Complete a match ONLY in rr-s1 and recalculate standings in rr-s1
  const s1Rounds = await rrRound.listRounds(rrTid, 'rr-s1');
  const s2Rounds = await rrRound.listRounds(rrTid, 'rr-s2');
  assert.equal(s1Rounds.length, 3);
  assert.equal(s2Rounds.length, 6);

  const s1Match = Object.values(db.bracketMatches).find(
    (m) => db.roundRobinRounds[m.roundRobinRoundId]?.stageId === 'rr-s1',
  );
  assert(s1Match, 'Expected RR match in stage 1');
  s1Match.status = MatchStatus.COMPLETED;
  s1Match.winnerRegistrationId = s1Match.playerOneRegistrationId;
  s1Match.playerOneScore = 1;
  s1Match.playerTwoScore = 0;

  await rrStandings.recalculateStageStandings('rr-s1', prisma);
  await cacheService.invalidateStage(rrTid, 'rr-s1');

  const s1Standings = await rrStandings.getStandings(rrTid, 'rr-s1');
  const s2Standings = await rrStandings.getStandings(rrTid, 'rr-s2');
  assert.equal(s1Standings.find((s) => s.registrationId === s1Match.playerOneRegistrationId).points, 3);
  assert(
    s2Standings.every((s) => s.points === 0 && s.gamesPlayed === 0),
    'Stage 2 RR standings must stay zeroed when Stage 1 match completes',
  );

  // Finalize all matches in rr-s1 and finalize rr-s1; rr-s2 must stay unaffected
  for (const m of Object.values(db.bracketMatches)) {
    if (db.roundRobinRounds[m.roundRobinRoundId]?.stageId === 'rr-s1' && m.status !== MatchStatus.COMPLETED) {
      m.status = MatchStatus.COMPLETED;
      m.winnerRegistrationId = m.playerOneRegistrationId;
      m.playerOneScore = 1;
    }
  }
  await rrRound.finalizeStage(rrTid, 'user-org-1', 'rr-s1');
  assert.equal(db.stages['rr-s1'].status, TournamentStatus.COMPLETED);
  assert.notEqual(db.stages['rr-s2'].status, TournamentStatus.COMPLETED);
  console.log('  ✓ Two ROUND_ROBIN stages isolated across rounds, fixtures, standings, and finalization');

  // =========================================================================
  // 2. Two SWISS stages in one tournament
  // =========================================================================
  console.log('\n[2] Two SWISS stages in one tournament');
  const swTid = 'tourn-swiss-multi';
  db.tournaments[swTid] = {
    id: swTid,
    organizerProfileId: 'org-1',
    format: TournamentFormat.MULTI_STAGE,
    status: TournamentStatus.LIVE,
    gameTitle: 'Chess',
  };
  db.ruleSets[swTid] = {
    tournamentId: swTid,
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    swissRounds: 3,
    swissWinPoints: 1,
    swissDrawPoints: 0.5,
    swissLossPoints: 0,
    swissByePoints: 1,
  };
  db.stages['sw-s1'] = {
    id: 'sw-s1',
    tournamentId: swTid,
    name: 'Swiss Stage 1',
    order: 1,
    format: TournamentFormat.SWISS,
    status: TournamentStatus.LIVE,
    configStatus: StageConfigStatus.CONFIGURED,
  };
  db.stages['sw-s2'] = {
    id: 'sw-s2',
    tournamentId: swTid,
    name: 'Swiss Stage 2',
    order: 2,
    format: TournamentFormat.SWISS,
    status: TournamentStatus.LIVE,
    configStatus: StageConfigStatus.CONFIGURED,
  };
  db.stageRuleSets['srs-sw-1'] = {
    id: 'srs-sw-1',
    stageId: 'sw-s1',
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    swissRounds: 2,
    swissWinPoints: 1,
    swissDrawPoints: 0.5,
    swissLossPoints: 0,
    swissByePoints: 1,
  };
  db.stageRuleSets['srs-sw-2'] = {
    id: 'srs-sw-2',
    stageId: 'sw-s2',
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    swissRounds: 3,
    swissWinPoints: 2,
    swissDrawPoints: 1,
    swissLossPoints: 0,
    swissByePoints: 2,
  };
  seedPlayers(db, swTid, 4);

  await expectReject(
    () => swissRound.generateRoundOne(swTid, 'user-org-1'),
    'multiple SWISS stages',
    'Swiss R1 ambiguous',
  );
  await expectReject(
    () => swissRound.listRounds(swTid),
    'multiple SWISS stages',
    'Swiss listRounds ambiguous',
  );

  const sw1r1 = await swissRound.generateRoundOne(swTid, 'user-org-1', 'sw-s1');
  const sw2r1 = await swissRound.generateRoundOne(swTid, 'user-org-1', 'sw-s2');
  assert.equal(sw1r1.swissRound.stageId, 'sw-s1');
  assert.equal(sw2r1.swissRound.stageId, 'sw-s2');
  assert.equal((await swissRound.listRounds(swTid, 'sw-s1')).length, 1);
  assert.equal((await swissRound.listRounds(swTid, 'sw-s2')).length, 1);

  // Complete sw-s1 Round 1 and generate Round 2 ONLY for sw-s1
  for (const m of Object.values(db.bracketMatches)) {
    if (m.swissRoundId === sw1r1.swissRound.id) {
      m.status = MatchStatus.COMPLETED;
      m.winnerRegistrationId = m.playerOneRegistrationId;
      m.playerOneScore = 1;
      await swissStandings.updateStandings(prisma, m.id);
    }
  }
  await swissStandings.calculateStandings(swTid, 'sw-s1');
  const sw1r2 = await swissRound.generateNextRound(swTid, 'user-org-1', 'sw-s1');
  assert.equal(sw1r2.swissRound.roundNumber, 2);
  assert.equal((await swissRound.listRounds(swTid, 'sw-s1')).length, 2);
  assert.equal((await swissRound.listRounds(swTid, 'sw-s2')).length, 1);

  const sw2Standings = await swissRound.getStandings(swTid, 'sw-s2');
  assert(
    sw2Standings.every((s: any) => (s.points ?? 0) === 0),
    'Swiss stage 2 standings must remain unaffected by stage 1 results',
  );

  // Finalize sw-s1 -> complete its R2 matches
  for (const m of Object.values(db.bracketMatches)) {
    if (m.swissRoundId === sw1r2.swissRound.id) {
      m.status = MatchStatus.COMPLETED;
      m.winnerRegistrationId = m.playerOneRegistrationId;
      m.playerOneScore = 1;
      await swissStandings.updateStandings(prisma, m.id);
    }
  }
  await swissStandings.calculateStandings(swTid, 'sw-s1');
  await swissRound.finalizeStage(swTid, 'user-org-1', 'sw-s1');
  assert.equal(db.stages['sw-s1'].status, TournamentStatus.COMPLETED);
  assert.notEqual(db.stages['sw-s2'].status, TournamentStatus.COMPLETED);
  console.log('  ✓ Two SWISS stages isolated across rounds, pairing history, standings, tiebreakers, and finalization');

  // =========================================================================
  // 3. Two GROUP_STAGE_PLAYOFFS stages in one tournament + Playoffs generation
  // =========================================================================
  console.log('\n[3] Two GROUP_STAGE_PLAYOFFS stages in one tournament');
  const grpTid = 'tourn-grp-multi';
  db.tournaments[grpTid] = {
    id: grpTid,
    organizerProfileId: 'org-1',
    format: TournamentFormat.MULTI_STAGE,
    status: TournamentStatus.REGISTRATION_CLOSED,
    gameTitle: 'Chess',
  };
  db.ruleSets[grpTid] = {
    tournamentId: grpTid,
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    groupCount: 2,
    qualifiersPerGroup: 2,
    playoffFormat: TournamentFormat.SINGLE_ELIMINATION,
  };
  db.stages['grp-s1'] = {
    id: 'grp-s1',
    tournamentId: grpTid,
    name: 'Open Groups',
    order: 1,
    format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
    status: TournamentStatus.DRAFT,
    configStatus: StageConfigStatus.CONFIGURED,
  };
  db.stages['grp-s2'] = {
    id: 'grp-s2',
    tournamentId: grpTid,
    name: 'Second Group Phase',
    order: 2,
    format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
    status: TournamentStatus.DRAFT,
    configStatus: StageConfigStatus.CONFIGURED,
  };
  db.stages['grp-playoff'] = {
    id: 'grp-playoff',
    tournamentId: grpTid,
    name: 'Final Playoffs',
    order: 3,
    format: TournamentFormat.SINGLE_ELIMINATION,
    status: TournamentStatus.DRAFT,
    configStatus: StageConfigStatus.CONFIGURED,
  };
  db.stageRuleSets['srs-grp-1'] = {
    id: 'srs-grp-1',
    stageId: 'grp-s1',
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    groupCount: 2,
    qualifiersPerGroup: 2,
    playoffFormat: TournamentFormat.SINGLE_ELIMINATION,
    roundRobinType: 'SINGLE',
    rrWinPoints: 3,
    rrDrawPoints: 1,
    rrLossPoints: 0,
  };
  db.stageRuleSets['srs-grp-2'] = {
    id: 'srs-grp-2',
    stageId: 'grp-s2',
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.RANDOM,
    groupCount: 2,
    qualifiersPerGroup: 2,
    playoffFormat: TournamentFormat.SINGLE_ELIMINATION,
    roundRobinType: 'SINGLE',
    rrWinPoints: 3,
    rrDrawPoints: 1,
    rrLossPoints: 0,
  };
  db.stageRuleSets['srs-grp-po'] = {
    id: 'srs-grp-po',
    stageId: 'grp-playoff',
    matchFormat: MatchFormat.BO3,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    byePlacement: 'TOP_SEED',
  };
  seedPlayers(db, grpTid, 4);

  // Ambiguity check without stageId
  await expectReject(
    () => tournamentsService.generateGroups(grpTid, 'user-org-1'),
    'multiple GROUP_STAGE_PLAYOFFS stages',
    'generateGroups ambiguous',
  );
  await expectReject(
    () => tournamentsService.getGroups(grpTid),
    'multiple GROUP_STAGE_PLAYOFFS stages',
    'getGroups ambiguous',
  );
  await expectReject(
    () => tournamentsService.getGroupStandings(grpTid),
    'multiple GROUP_STAGE_PLAYOFFS stages',
    'getGroupStandings ambiguous',
  );

  const g1 = await tournamentsService.generateGroups(grpTid, 'user-org-1', false, 'grp-s1');
  const g2 = await tournamentsService.generateGroups(grpTid, 'user-org-1', false, 'grp-s2');
  assert.equal(g1.length, 2);
  assert.equal(g2.length, 2);
  assert(g1.every((g) => g.stageId === 'grp-s1'), 'Stage 1 groups must set stageId=grp-s1');
  assert(g2.every((g) => g.stageId === 'grp-s2'), 'Stage 2 groups must set stageId=grp-s2');

  const f1 = await tournamentsService.generateGroupFixtures(grpTid, 'user-org-1', false, 'grp-s1');
  const f2 = await tournamentsService.generateGroupFixtures(grpTid, 'user-org-1', false, 'grp-s2');
  assert.equal(f1.stageId, 'grp-s1');
  assert.equal(f2.stageId, 'grp-s2');

  const fetchedG1Fixtures = await tournamentsService.getGroupFixtures(grpTid, 'grp-s1');
  const fetchedG2Fixtures = await tournamentsService.getGroupFixtures(grpTid, 'grp-s2');
  assert.equal(fetchedG1Fixtures.length, 2);
  assert.equal(fetchedG2Fixtures.length, 2);
  assert.notEqual(fetchedG1Fixtures[0].id, fetchedG2Fixtures[0].id);

  // Complete only grp-s1 matches; verify grp-playoff requires source stage or ambiguous rejection when targeting grp-playoff
  await expectReject(
    () => tournamentsService.generatePlayoffs(grpTid, 'user-org-1', false, 'grp-playoff'),
    'multiple GROUP_STAGE_PLAYOFFS stages',
    'generatePlayoffs via elim stage ambiguous across 2 group stages',
  );
  for (const grp of g1) {
    for (const m of Object.values(db.bracketMatches)) {
      if (m.groupId === grp.id) {
        m.status = MatchStatus.COMPLETED;
        m.winnerRegistrationId = m.playerOneRegistrationId;
        m.playerOneScore = 1;
      }
    }
  }
  const playoffRes = await tournamentsService.generatePlayoffs(grpTid, 'user-org-1', false, 'grp-s1');
  assert.equal(playoffRes.sourceStageId, 'grp-s1');
  assert.equal(playoffRes.stageId, 'grp-playoff');
  assert.equal(playoffRes.totalQualifiers, 4);
  assert.equal(db.brackets[playoffRes.bracketId].stageId, 'grp-playoff');
  console.log('  ✓ Two GROUP_STAGE_PLAYOFFS stages maintain separate groups, fixtures, standings, and playoff generation');

  // =========================================================================
  // 4. Two Elimination stages in one tournament + findByTournamentId & findAllByTournamentId
  // =========================================================================
  console.log('\n[4] Multiple Elimination stages & Bracket retrieval');
  const elTid = 'tourn-elim-multi';
  db.tournaments[elTid] = {
    id: elTid,
    organizerProfileId: 'org-1',
    format: TournamentFormat.MULTI_STAGE,
    status: TournamentStatus.LIVE,
    gameTitle: 'Chess',
  };
  db.ruleSets[elTid] = {
    tournamentId: elTid,
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    byePlacement: 'TOP_SEED',
  };
  db.stages['el-s1'] = {
    id: 'el-s1',
    tournamentId: elTid,
    name: 'Open Qualifier SE',
    order: 1,
    format: TournamentFormat.SINGLE_ELIMINATION,
    status: TournamentStatus.LIVE,
    configStatus: StageConfigStatus.CONFIGURED,
  };
  db.stages['el-s2'] = {
    id: 'el-s2',
    tournamentId: elTid,
    name: 'Championship DE',
    order: 2,
    format: TournamentFormat.DOUBLE_ELIMINATION,
    status: TournamentStatus.DRAFT,
    configStatus: StageConfigStatus.CONFIGURED,
  };
  db.stageRuleSets['srs-el-1'] = {
    id: 'srs-el-1',
    stageId: 'el-s1',
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    byePlacement: 'TOP_SEED',
  };
  db.stageRuleSets['srs-el-2'] = {
    id: 'srs-el-2',
    stageId: 'el-s2',
    matchFormat: MatchFormat.BO3,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    byePlacement: 'TOP_SEED',
  };
  seedPlayers(db, elTid, 4);

  // Generating without stageId MUST fail when multiple elimination stages exist
  await expectReject(
    () => bracketsService.generate(elTid, 'user-org-1'),
    'multiple stages',
    'BracketsService.generate ambiguous',
  );

  const b1 = await bracketsService.generate(elTid, 'user-org-1', false, 'el-s1');
  const b2 = await bracketsService.generate(elTid, 'user-org-1', false, 'el-s2');
  assert.equal(b1.stageId, 'el-s1');
  assert.equal(b2.stageId, 'el-s2');
  assert.notEqual(b1.id, b2.id);

  // findByTournamentId WITHOUT stageId must reject when >1 bracket exists
  await expectReject(
    () => bracketsService.findByTournamentId(elTid),
    'multiple stage brackets',
    'findByTournamentId ambiguous',
  );

  const fetchedB1 = await bracketsService.findByTournamentId(elTid, 'el-s1');
  const fetchedB2 = await bracketsService.findByTournamentId(elTid, 'el-s2');
  assert.equal(fetchedB1.id, b1.id);
  assert.equal(fetchedB2.id, b2.id);
  assert.equal(fetchedB1.stage?.id, 'el-s1');
  assert.equal(fetchedB2.stage?.id, 'el-s2');

  const allElBrackets = await bracketsService.findAllByTournamentId(elTid);
  assert.equal(allElBrackets.length, 2);
  console.log('  ✓ Multiple elimination brackets created, retrieved via stageId & findAllByTournamentId');

  // =========================================================================
  // 5. Stage-scoped bracket deletion leaves sibling stages intact
  // =========================================================================
  console.log('\n[5] Stage-scoped deletion leaves other stages untouched');
  const delRes = await bracketsService.delete(elTid, 'user-org-1', 'el-s1');
  assert.equal(delRes.stageId, 'el-s1');
  assert.equal(db.brackets[b1.id], undefined, 'el-s1 bracket must be deleted');
  assert(db.brackets[b2.id], 'el-s2 bracket must remain intact');
  assert.equal(db.stages['el-s1'].status, TournamentStatus.DRAFT, 'el-s1 stage reset to DRAFT');
  assert(
    Object.values(db.bracketMatches).every((m) => m.bracketId !== b1.id),
    'el-s1 matches must be deleted',
  );
  assert(
    Object.values(db.bracketMatches).some((m) => m.bracketId === b2.id),
    'el-s2 matches must remain intact',
  );

  // Also test stage-scoped deletion on grp-s1 leaving grp-s2 groups/rounds/matches intact
  await bracketsService.delete(grpTid, 'user-org-1', 'grp-s1');
  assert(
    Object.values(db.tournamentGroups).every((g) => !(g.tournamentId === grpTid && g.stageId === 'grp-s1')),
    'grp-s1 groups must be deleted',
  );
  assert.equal(
    Object.values(db.tournamentGroups).filter((g) => g.tournamentId === grpTid && g.stageId === 'grp-s2').length,
    2,
    'grp-s2 groups must remain intact after deleting grp-s1',
  );
  console.log('  ✓ Stage-scoped deletion cleared only target stage data and preserved sibling stages');

  // =========================================================================
  // 6. Cache isolation across stages (real CacheService in-memory)
  // =========================================================================
  console.log('\n[6] Real CacheService isolation & invalidation');
  // Re-generate el-s1 so elTid again has 2 distinct brackets in cache
  const b1Re = await bracketsService.generate(elTid, 'user-org-1', false, 'el-s1');
  const cachedB1 = await bracketsService.findByTournamentId(elTid, 'el-s1');
  const cachedB2 = await bracketsService.findByTournamentId(elTid, 'el-s2');
  assert.equal(cachedB1.id, b1Re.id);
  assert.equal(cachedB2.id, b2.id);

  const memCached1 = await cacheService.get<any>(CacheKeys.getBracketKey(elTid, 'el-s1'));
  const memCached2 = await cacheService.get<any>(CacheKeys.getBracketKey(elTid, 'el-s2'));
  assert(memCached1 && memCached1.id === b1Re.id, 'Stage 1 bracket cached under stage key');
  assert(memCached2 && memCached2.id === b2.id, 'Stage 2 bracket cached under stage key');

  await cacheService.invalidateStage(elTid, 'el-s1');
  assert.equal(await cacheService.get(CacheKeys.getBracketKey(elTid, 'el-s1')), null, 'Stage 1 bracket cache invalidated');
  assert(await cacheService.get(CacheKeys.getBracketKey(elTid, 'el-s2')), 'Stage 2 bracket cache preserved on Stage 1 invalidation');
  console.log('  ✓ Real CacheService stores & invalidates stage-scoped keys without cross-stage collisions');

  // =========================================================================
  // 7. Invalid / wrong-tournament / incompatible-format stageId rejections
  // =========================================================================
  console.log('\n[7] Reject invalid, cross-tournament, and wrong-format stageIds');
  await expectReject(
    () => rrRound.initializeStage(rrTid, 'user-org-1', 'sw-s1'), // sw-s1 belongs to swTid
    'not found',
    'RR initializeStage rejects other tournament stageId',
  );
  await expectReject(
    () => rrRound.initializeStage(grpTid, 'user-org-1', 'grp-playoff'), // SINGLE_ELIMINATION stageId
    'expected ROUND_ROBIN',
    'RR initializeStage rejects SINGLE_ELIMINATION stageId',
  );
  await expectReject(
    () => swissRound.generateRoundOne(rrTid, 'user-org-1', 'rr-s1'),
    'SWISS',
    'Swiss generateRoundOne rejects ROUND_ROBIN stageId',
  );
  await expectReject(
    () => tournamentsService.generateGroups(rrTid, 'user-org-1', false, 'rr-s1'),
    'incompatible with group stage operations',
    'generateGroups rejects ROUND_ROBIN stageId',
  );
  await expectReject(
    () => bracketsService.findByTournamentId(elTid, 'non-existent-stage'),
    'not found',
    'findByTournamentId rejects unknown stageId',
  );
  await expectReject(
    () => bracketsService.delete(elTid, 'user-org-1', 'rr-s1'),
    'not found',
    'delete rejects stageId from another tournament',
  );
  console.log('  ✓ All invalid/cross-tournament/wrong-format stageIds cleanly rejected');

  // =========================================================================
  // 8. Legacy single-stage compatibility (calling without stageId works)
  // =========================================================================
  console.log('\n[8] Single-stage backward compatibility without stageId');
  const singleTid = 'tourn-single-se';
  db.tournaments[singleTid] = {
    id: singleTid,
    organizerProfileId: 'org-1',
    format: TournamentFormat.SINGLE_ELIMINATION,
    status: TournamentStatus.REGISTRATION_CLOSED,
    gameTitle: 'Chess',
  };
  db.ruleSets[singleTid] = {
    tournamentId: singleTid,
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    byePlacement: 'TOP_SEED',
  };
  seedPlayers(db, singleTid, 4);

  const singleBracket = await bracketsService.generate(singleTid, 'user-org-1');
  assert(singleBracket.id);
  const singleFetched = await bracketsService.findByTournamentId(singleTid);
  assert.equal(singleFetched.id, singleBracket.id);
  await bracketsService.delete(singleTid, 'user-org-1');
  assert.equal(db.brackets[singleBracket.id], undefined);
  console.log('  ✓ Single-stage generate, findByTournamentId, and delete work seamlessly without stageId');

  // =========================================================================
  // 9. Unscoped multi-stage bracket deletion rejection
  // =========================================================================
  console.log('\n[9] Unscoped multi-stage bracket deletion rejection');
  const delMultiTid = 'tourn-del-multi';
  db.tournaments[delMultiTid] = {
    id: delMultiTid,
    organizerProfileId: 'org-1',
    format: TournamentFormat.MULTI_STAGE,
    status: TournamentStatus.LIVE,
    gameTitle: 'Chess',
  };
  db.ruleSets[delMultiTid] = {
    tournamentId: delMultiTid,
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    byePlacement: 'TOP_SEED',
  };
  db.stages['del-s1'] = {
    id: 'del-s1',
    tournamentId: delMultiTid,
    name: 'Stage 1',
    order: 1,
    format: TournamentFormat.SINGLE_ELIMINATION,
    status: TournamentStatus.LIVE,
    configStatus: StageConfigStatus.CONFIGURED,
  };
  db.stages['del-s2'] = {
    id: 'del-s2',
    tournamentId: delMultiTid,
    name: 'Stage 2',
    order: 2,
    format: TournamentFormat.SINGLE_ELIMINATION,
    status: TournamentStatus.LIVE,
    configStatus: StageConfigStatus.CONFIGURED,
  };
  db.stageRuleSets['srs-del-1'] = {
    id: 'srs-del-1',
    stageId: 'del-s1',
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    byePlacement: 'TOP_SEED',
  };
  db.stageRuleSets['srs-del-2'] = {
    id: 'srs-del-2',
    stageId: 'del-s2',
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    byePlacement: 'TOP_SEED',
  };
  seedPlayers(db, delMultiTid, 4);
  const delB1 = await bracketsService.generate(delMultiTid, 'user-org-1', false, 'del-s1');
  const delB2 = await bracketsService.generate(delMultiTid, 'user-org-1', false, 'del-s2');

  await expectReject(
    () => bracketsService.delete(delMultiTid, 'user-org-1'),
    'multiple stages or brackets',
    'Unscoped delete on multi-stage tournament must be rejected',
  );
  assert(db.brackets[delB1.id], 'del-s1 bracket must remain intact after rejected unscoped delete');
  assert(db.brackets[delB2.id], 'del-s2 bracket must remain intact after rejected unscoped delete');

  await bracketsService.delete(delMultiTid, 'user-org-1', 'del-s1');
  assert.equal(db.brackets[delB1.id], undefined, 'del-s1 bracket deleted when stageId provided');
  assert(db.brackets[delB2.id], 'del-s2 bracket remains untouched');
  console.log('  ✓ Unscoped multi-stage bracket deletion rejected; stage-scoped deletion preserved sibling stage');

  // =========================================================================
  // 10. Cache isolation across two stages (invalidateBracket & stage mutations)
  // =========================================================================
  console.log('\n[10] Independent cache invalidation across two stages');
  const delB1Again = await bracketsService.generate(delMultiTid, 'user-org-1', false, 'del-s1');
  await bracketsService.findByTournamentId(delMultiTid, 'del-s1');
  await bracketsService.findByTournamentId(delMultiTid, 'del-s2');
  assert(await cacheService.get(CacheKeys.getBracketKey(delMultiTid, 'del-s1')), 'del-s1 bracket cached');
  assert(await cacheService.get(CacheKeys.getBracketKey(delMultiTid, 'del-s2')), 'del-s2 bracket cached');

  // 10a. CacheService.invalidateBracket(tid, stage1) must NOT clear stage2
  await cacheService.invalidateBracket(delMultiTid, 'del-s1');
  assert.equal(
    await cacheService.get(CacheKeys.getBracketKey(delMultiTid, 'del-s1')),
    null,
    'invalidateBracket(tid, del-s1) must clear del-s1 cache',
  );
  assert(
    await cacheService.get(CacheKeys.getBracketKey(delMultiTid, 'del-s2')),
    'invalidateBracket(tid, del-s1) must NOT clear del-s2 bracket cache',
  );

  // 10b. Re-populate del-s1 cache and verify deleting del-s1 does NOT clear del-s2 cache
  await bracketsService.findByTournamentId(delMultiTid, 'del-s1');
  assert(await cacheService.get(CacheKeys.getBracketKey(delMultiTid, 'del-s1')));
  await bracketsService.delete(delMultiTid, 'user-org-1', 'del-s1');
  assert.equal(
    await cacheService.get(CacheKeys.getBracketKey(delMultiTid, 'del-s1')),
    null,
    'Deleting del-s1 invalidates del-s1 bracket cache',
  );
  assert(
    await cacheService.get(CacheKeys.getBracketKey(delMultiTid, 'del-s2')),
    'Deleting del-s1 must preserve del-s2 bracket cache',
  );

  // 10c. Two Round Robin stages: mutating active rr-s2 via match completion leaves rr-s1 standings cache intact
  await cacheService.set(CacheKeys.getStandingsKey(rrTid, 'rr-s1'), [{ registrationId: 'r1' }], 60);
  await cacheService.set(CacheKeys.getStandingsKey(rrTid, 'rr-s2'), [{ registrationId: 'r2' }], 60);
  const rrS2Rounds = Object.values(db.roundRobinRounds).filter((r) => r.stageId === 'rr-s2').map((r) => r.id);
  const rrS2Match = Object.values(db.bracketMatches).find(
    (m) => rrS2Rounds.includes(m.roundRobinRoundId) && m.status !== MatchStatus.COMPLETED && !m.isBye,
  );
  assert(rrS2Match, 'Expected an uncompleted RR stage 2 match');
  await matchCompletionService.completeMatch(rrS2Match.id, 2, 0, 'user-org-1');
  assert.equal(
    await cacheService.get(CacheKeys.getStandingsKey(rrTid, 'rr-s2')),
    null,
    'Completing RR stage 2 match invalidates rr-s2 standings cache',
  );
  assert(
    await cacheService.get(CacheKeys.getStandingsKey(rrTid, 'rr-s1')),
    'Completing RR stage 2 match must NOT invalidate rr-s1 standings cache',
  );
  void delB1Again;
  console.log('  ✓ CacheService.invalidateBracket, delete, and match completion invalidate only target stage caches');

  // =========================================================================
  // 11. Match reconciliation with identical round & match numbers across stages
  // =========================================================================
  console.log('\n[11] Match reconciliation across stages with identical round/match numbers');
  const recTid = 'tourn-reconcile-multi';
  db.tournaments[recTid] = {
    id: recTid,
    organizerProfileId: 'org-1',
    format: TournamentFormat.MULTI_STAGE,
    status: TournamentStatus.LIVE,
    gameTitle: 'Chess',
  };
  db.ruleSets[recTid] = {
    tournamentId: recTid,
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    byePlacement: 'TOP_SEED',
  };
  db.stages['rec-s1'] = {
    id: 'rec-s1',
    tournamentId: recTid,
    name: 'Rec Stage 1',
    order: 1,
    format: TournamentFormat.SINGLE_ELIMINATION,
    status: TournamentStatus.LIVE,
    configStatus: StageConfigStatus.CONFIGURED,
  };
  db.stages['rec-s2'] = {
    id: 'rec-s2',
    tournamentId: recTid,
    name: 'Rec Stage 2',
    order: 2,
    format: TournamentFormat.SINGLE_ELIMINATION,
    status: TournamentStatus.LIVE,
    configStatus: StageConfigStatus.CONFIGURED,
  };
  db.stageRuleSets['srs-rec-1'] = {
    id: 'srs-rec-1',
    stageId: 'rec-s1',
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    byePlacement: 'TOP_SEED',
  };
  db.stageRuleSets['srs-rec-2'] = {
    id: 'srs-rec-2',
    stageId: 'rec-s2',
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    byePlacement: 'TOP_SEED',
  };
  seedPlayers(db, recTid, 4);
  const recB1 = await bracketsService.generate(recTid, 'user-org-1', false, 'rec-s1');
  const recB2 = await bracketsService.generate(recTid, 'user-org-1', false, 'rec-s2');

  // Both stages have round=1, matchNumber=1, bracketSide='WINNERS'
  await expectReject(
    () =>
      matchCompletionService.handleScoreEndpoint(
        'r1-m1',
        { tournamentId: recTid, round: 1, matchNumber: 1, playerOneScore: 1, playerTwoScore: 0 },
        db.users['user-org-1'],
      ),
    'multiple stages',
    'Unscoped client-ID reconciliation across multiple stages must be rejected',
  );

  await expectReject(
    () =>
      matchCompletionService.completeMatch(
        'r1-m1',
        1,
        0,
        'user-org-1',
      ),
    'Ambiguous match reconciliation',
    'Unscoped completeMatch non-UUID reconciliation across multiple matches must be rejected',
  );

  // Scoped by stageId='rec-s2' must complete ONLY rec-s2 R1-M1 and leave rec-s1 untouched
  const recS2Completed = await matchCompletionService.handleScoreEndpoint(
    'r1-m1',
    {
      tournamentId: recTid,
      stageId: 'rec-s2',
      round: 1,
      matchNumber: 1,
      playerOneScore: 1,
      playerTwoScore: 0,
    },
    db.users['user-org-1'],
  );
  const recS1R1M1 = Object.values(db.bracketMatches).find(
    (m) => m.bracketId === recB1.id && m.round === 1 && m.matchNumber === 1,
  );
  const recS2R1M1 = Object.values(db.bracketMatches).find(
    (m) => m.bracketId === recB2.id && m.round === 1 && m.matchNumber === 1,
  );
  assert.equal(recS2Completed.id, recS2R1M1.id);
  assert.equal(recS2R1M1.status, MatchStatus.COMPLETED, 'rec-s2 R1-M1 completed');
  assert.notEqual(recS1R1M1.status, MatchStatus.COMPLETED, 'rec-s1 R1-M1 untouched');
  console.log('  ✓ Client-ID match reconciliation rejects ambiguity and resolves deterministically with stageId');

  // =========================================================================
  // 12. Authorization & relationship resolution for non-bracket matches
  // =========================================================================
  console.log('\n[12] Authorization & relationships for Swiss, RR, and Group matches');
  const swAuthMatch = Object.values(db.bracketMatches).find((m) =>
    Object.values(db.swissRounds).some((sr) => sr.id === m.swissRoundId && sr.stageId === 'sw-s2'),
  );
  assert(swAuthMatch, 'Expected a Swiss stage 2 match');

  // Non-organizer/non-admin MUST be rejected by BracketsService.updateMatch on a Swiss match
  await expectReject(
    () => bracketsService.updateMatch(swAuthMatch.id, 'user-other', { notes: 'Unauthorized edit' }),
    'Only the tournament organizer or an administrator',
    'BracketsService.updateMatch rejects unauthorized user on Swiss match',
  );

  // Organizer succeeds on Swiss match and invalidates ONLY sw-s2 cache
  await cacheService.set(CacheKeys.getStandingsKey(swTid, 'sw-s1'), [{ test: 1 }], 60);
  await cacheService.set(CacheKeys.getStandingsKey(swTid, 'sw-s2'), [{ test: 2 }], 60);
  const updatedSwMatch = await bracketsService.updateMatch(swAuthMatch.id, 'user-org-1', {
    notes: 'Organizer Swiss note',
  });
  assert.equal(updatedSwMatch.notes, 'Organizer Swiss note');
  assert.equal(
    await cacheService.get(CacheKeys.getStandingsKey(swTid, 'sw-s2')),
    null,
    'updateMatch invalidates sw-s2 standings cache',
  );
  assert(
    await cacheService.get(CacheKeys.getStandingsKey(swTid, 'sw-s1')),
    'updateMatch must NOT invalidate sw-s1 standings cache',
  );

  // Group match without conventional bracket relation: updateMatch + listMatchSubmissions + rejectScoreSubmission
  const grpS2Match = Object.values(db.bracketMatches).find((m) =>
    Object.values(db.tournamentGroups).some((g) => g.id === m.groupId && g.stageId === 'grp-s2'),
  );
  assert(grpS2Match, 'Expected a Group stage 2 match');

  await expectReject(
    () => bracketsService.updateMatch(grpS2Match.id, 'user-other', { notes: 'Hack' }),
    'Only the tournament organizer or an administrator',
    'BracketsService.updateMatch rejects unauthorized user on Group match',
  );
  await bracketsService.updateMatch(grpS2Match.id, 'user-org-1', { notes: 'Group note' });

  db.matchScoreSubmissions['sub-grp-1'] = {
    id: 'sub-grp-1',
    matchId: grpS2Match.id,
    submitterRegistrationId: grpS2Match.playerOneRegistrationId,
    playerOneScore: 1,
    playerTwoScore: 0,
    status: 'PENDING',
    createdAt: new Date(),
  };

  await expectReject(
    () => matchCompletionService.listMatchSubmissions(grpS2Match.id, db.users['user-other']),
    'Only tournament organizers or administrators',
    'listMatchSubmissions rejects unauthorized user on Group match',
  );
  const subsList = await matchCompletionService.listMatchSubmissions(
    grpS2Match.id,
    db.users['user-org-1'],
  );
  assert.equal(subsList.length, 1);

  await expectReject(
    () =>
      matchCompletionService.rejectScoreSubmission(
        grpS2Match.id,
        'sub-grp-1',
        { reason: 'Bad' } as any,
        db.users['user-other'],
      ),
    'Only tournament organizers or administrators',
    'rejectScoreSubmission rejects unauthorized user on Group match',
  );
  const rejected = await matchCompletionService.rejectScoreSubmission(
    grpS2Match.id,
    'sub-grp-1',
    { reason: 'Invalid screenshot' } as any,
    db.users['user-org-1'],
  );
  assert.equal(rejected.submission.status, 'REJECTED');
  console.log('  ✓ BracketsService.updateMatch & MatchCompletionService submission handlers enforce auth & resolve non-bracket relationships');

  // =========================================================================
  // 13. Swiss GET endpoints perform zero DB writes
  // =========================================================================
  console.log('\n[13] Swiss GET requests (listRounds, getStandings) perform zero database writes');
  const legacySwTid = 'tourn-swiss-legacy-ro';
  db.tournaments[legacySwTid] = {
    id: legacySwTid,
    organizerProfileId: 'org-1',
    format: TournamentFormat.SWISS,
    status: TournamentStatus.REGISTRATION_CLOSED,
    gameTitle: 'Chess',
  };
  db.ruleSets[legacySwTid] = {
    tournamentId: legacySwTid,
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
    swissRounds: 3,
    swissWinPoints: 1,
    swissDrawPoints: 0.5,
    swissLossPoints: 0,
    swissByePoints: 1,
  };

  let dbWritesCount = 0;
  const origStageCreate = prisma.tournamentStage.create;
  const origStageUpdate = prisma.tournamentStage.update;
  const origStageUpdateMany = prisma.tournamentStage.updateMany;
  prisma.tournamentStage.create = async (...args: any[]) => {
    dbWritesCount++;
    return origStageCreate(...args);
  };
  prisma.tournamentStage.update = async (...args: any[]) => {
    dbWritesCount++;
    return origStageUpdate(...args);
  };
  prisma.tournamentStage.updateMany = async (...args: any[]) => {
    dbWritesCount++;
    return origStageUpdateMany(...args);
  };

  const legacyRounds = await swissRound.listRounds(legacySwTid);
  const legacyStandings = await swissRound.getStandings(legacySwTid);
  assert.deepEqual(legacyRounds, []);
  assert.deepEqual(legacyStandings, []);
  assert.equal(dbWritesCount, 0, 'Swiss GET endpoints must perform zero DB writes');
  assert.equal(
    Object.values(db.stages).filter((s) => s.tournamentId === legacySwTid).length,
    0,
    'No TournamentStage row may be created during Swiss GET requests',
  );

  prisma.tournamentStage.create = origStageCreate;
  prisma.tournamentStage.update = origStageUpdate;
  prisma.tournamentStage.updateMany = origStageUpdateMany;
  console.log('  ✓ Swiss listRounds & getStandings performed zero DB writes on legacy single-stage Swiss tournament');

  // =========================================================================
  // 14. Leaderboard isolation across multiple stages
  // =========================================================================
  console.log('\n[14] Leaderboard isolation across multiple stages');
  const lbTid = 'tourn-lb-multi';
  db.tournaments[lbTid] = {
    id: lbTid,
    organizerProfileId: 'org-1',
    format: TournamentFormat.MULTI_STAGE,
    status: TournamentStatus.LIVE,
    visibility: 'PUBLIC',
    gameTitle: 'Chess',
  };
  db.ruleSets[lbTid] = {
    tournamentId: lbTid,
    matchFormat: MatchFormat.BO1,
    seedingMethod: SeedingMethod.REGISTRATION_ORDER,
  };
  db.stages['lb-s1'] = {
    id: 'lb-s1',
    tournamentId: lbTid,
    name: 'Qualifier Swiss',
    order: 1,
    format: TournamentFormat.SWISS,
    status: TournamentStatus.COMPLETED,
    configStatus: StageConfigStatus.CONFIGURED,
  };
  db.stages['lb-s2'] = {
    id: 'lb-s2',
    tournamentId: lbTid,
    name: 'Championship League',
    order: 2,
    format: TournamentFormat.ROUND_ROBIN,
    status: TournamentStatus.LIVE,
    configStatus: StageConfigStatus.CONFIGURED,
  };
  const [lbP1, lbP2] = seedPlayers(db, lbTid, 2);
  db.swissStandings['lb-ss-1'] = {
    id: 'lb-ss-1',
    stageId: 'lb-s1',
    registrationId: lbP1,
    points: 5,
    wins: 5,
    losses: 0,
    draws: 0,
    currentRank: 1,
  };
  db.swissStandings['lb-ss-2'] = {
    id: 'lb-ss-2',
    stageId: 'lb-s1',
    registrationId: lbP2,
    points: 2,
    wins: 2,
    losses: 3,
    draws: 0,
    currentRank: 2,
  };
  // Stage 2: lbP2 leads Stage 2 while lbP1 has 1 point — must NOT overwrite Stage 1!
  db.roundRobinStandings['lb-rr-1'] = {
    id: 'lb-rr-1',
    stageId: 'lb-s2',
    registrationId: lbP1,
    points: 1,
    wins: 0,
    losses: 1,
    draws: 1,
    currentRank: 2,
  };
  db.roundRobinStandings['lb-rr-2'] = {
    id: 'lb-rr-2',
    stageId: 'lb-s2',
    registrationId: lbP2,
    points: 4,
    wins: 1,
    losses: 0,
    draws: 1,
    currentRank: 1,
  };

  const fullLb = await statisticsService.getTournamentLeaderboard(lbTid);
  const fullP1 = fullLb.find((e: any) => e.registrationId === lbP1);
  const fullP2 = fullLb.find((e: any) => e.registrationId === lbP2);
  assert(fullP1 && fullP2, 'Both players present in full multi-stage leaderboard');
  assert.equal(fullP1.points, 6, 'Stage 1 (5) + Stage 2 (1) points aggregated without overwriting');
  assert.equal(fullP2.points, 6, 'Stage 1 (2) + Stage 2 (4) points aggregated without overwriting');
  assert.equal(fullP1.stageStandings?.length, 2, 'Stage 1 and Stage 2 standings both preserved for player 1');
  assert.equal(fullP1.stageStandings?.[0].stageId, 'lb-s1');
  assert.equal(fullP1.stageStandings?.[0].points, 5);
  assert.equal(fullP1.stageStandings?.[1].stageId, 'lb-s2');
  assert.equal(fullP1.stageStandings?.[1].points, 1);

  const s1Lb = await statisticsService.getTournamentLeaderboard(lbTid, undefined, 'lb-s1');
  const s2Lb = await statisticsService.getTournamentLeaderboard(lbTid, undefined, 'lb-s2');
  assert.equal(s1Lb[0].registrationId, lbP1, 'Stage 1 leaderboard ranks lbP1 first');
  assert.equal(s1Lb[0].points, 5);
  assert.equal(s2Lb[0].registrationId, lbP2, 'Stage 2 leaderboard ranks lbP2 first');
  assert.equal(s2Lb[0].points, 4);

  // Single-stage leaderboard compatibility check
  const singleLbTid = 'tourn-lb-single';
  db.tournaments[singleLbTid] = {
    id: singleLbTid,
    organizerProfileId: 'org-1',
    format: TournamentFormat.ROUND_ROBIN,
    status: TournamentStatus.LIVE,
    visibility: 'PUBLIC',
    gameTitle: 'Chess',
  };
  db.stages['lb-single-s1'] = {
    id: 'lb-single-s1',
    tournamentId: singleLbTid,
    name: 'League',
    order: 1,
    format: TournamentFormat.ROUND_ROBIN,
    status: TournamentStatus.LIVE,
    configStatus: StageConfigStatus.CONFIGURED,
  };
  const [slP1, slP2] = seedPlayers(db, singleLbTid, 2);
  db.roundRobinStandings['sl-rr-1'] = {
    id: 'sl-rr-1',
    stageId: 'lb-single-s1',
    registrationId: slP1,
    points: 3,
    wins: 1,
    losses: 0,
    draws: 0,
    currentRank: 1,
  };
  db.roundRobinStandings['sl-rr-2'] = {
    id: 'sl-rr-2',
    stageId: 'lb-single-s1',
    registrationId: slP2,
    points: 0,
    wins: 0,
    losses: 1,
    draws: 0,
    currentRank: 2,
  };
  const singleLb = await statisticsService.getTournamentLeaderboard(singleLbTid);
  assert.equal(singleLb[0].registrationId, slP1);
  assert.equal(singleLb[0].points, 3);
  assert.equal(singleLb[0].rank, 1);
  assert.equal(singleLb[1].registrationId, slP2);
  assert.equal(singleLb[1].points, 0);
  assert.equal(singleLb[1].rank, 2);
  console.log('  ✓ Multi-stage leaderboard preserves per-stage standings & supports isolated stageId queries');

  console.log('\nALL TASK A STAGE ISOLATION TESTS PASSED');
}

runTests().catch((err) => {
  console.error('\nVerification failed:', err);
  process.exit(1);
});
