import { randomUUID } from 'crypto';
import {
  MatchFormat,
  MatchOutcomeType,
  MatchStatus,
  StageConfigStatus,
  TournamentFormat,
  TournamentStatus,
  BracketStatus,
  RegistrationStatus,
  Role,
} from '@prisma/client';
import { TournamentsService } from '../src/modules/tournaments/tournaments.service';
import { RulesService } from '../src/modules/rules/rules.service';
import { BracketsService } from '../src/modules/brackets/brackets.service';
import { MatchCompletionService } from '../src/modules/brackets/match-completion.service';
import { RoundRobinRoundService } from '../src/modules/round-robin/round-robin-round.service';
import { RoundRobinFixtureService } from '../src/modules/round-robin/round-robin-fixture.service';
import { RoundRobinStandingsService } from '../src/modules/round-robin/round-robin-standings.service';
import { RoundRobinValidationService } from '../src/modules/round-robin/round-robin-validation.service';
import { RoundRobinTieBreakerService } from '../src/modules/round-robin/round-robin-tiebreaker.service';
import { SwissRoundService } from '../src/modules/swiss/swiss-round.service';
import { SwissStandingsService } from '../src/modules/swiss/swiss-standings.service';
import { SwissTieBreakerService } from '../src/modules/swiss/swiss-tiebreaker.service';
import { validateGameMatchFormat, validateStageRules } from '../src/modules/rules/game-rules.validator';

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`  ❌ FAILED: ${message}`);
    throw new Error(message);
  }
  console.log(`  ✓ PASSED: ${message}`);
}

async function assertRejects(fn: () => Promise<any>, expectedSubstring: string, label: string) {
  try {
    await fn();
    throw new Error(`Expected rejection for [${label}], but call succeeded.`);
  } catch (err: any) {
    if (!err?.message || !err.message.toLowerCase().includes(expectedSubstring.toLowerCase())) {
      throw new Error(
        `[${label}] threw unexpected error message: "${err?.message}" (expected substring: "${expectedSubstring}")`,
      );
    }
    console.log(`  ✓ PASSED (rejected as expected): ${label} -> "${err.message}"`);
  }
}

function createInMemoryPrisma() {
  const db: {
    users: Record<string, any>;
    organizers: Record<string, any>;
    tournaments: Record<string, any>;
    ruleSets: Record<string, any>;
    settings: Record<string, any>;
    metadata: Record<string, any>;
    stages: Record<string, any>;
    stageRuleSets: Record<string, any>;
    brackets: Record<string, any>;
    matches: Record<string, any>;
    registrations: Record<string, any>;
    groups: Record<string, any>;
    roundRobinRounds: Record<string, any>;
    roundRobinStandings: Record<string, any>;
    swissRounds: Record<string, any>;
    swissStandings: Record<string, any>;
    pairingHistory: Record<string, any>;
    disputes: Record<string, any>;
    scoreSubmissions: Record<string, any>;
    notifications: any[];
    logs: any[];
  } = {
    users: {},
    organizers: {},
    tournaments: {},
    ruleSets: {},
    settings: {},
    metadata: {},
    stages: {},
    stageRuleSets: {},
    brackets: {},
    matches: {},
    registrations: {},
    groups: {},
    roundRobinRounds: {},
    roundRobinStandings: {},
    swissRounds: {},
    swissStandings: {},
    pairingHistory: {},
    disputes: {},
    scoreSubmissions: {},
    notifications: [],
    logs: [],
  };

  const hydrateStage = (s: any, include?: any): any => {
    if (!s) return null;
    const copy: any = { ...s };
    if (include?.ruleSet) {
      copy.ruleSet = Object.values(db.stageRuleSets).find((rs: any) => rs.stageId === s.id) || null;
    }
    if (include?.bracket) {
      copy.bracket = Object.values(db.brackets).find((b: any) => b.stageId === s.id) || null;
    }
    if (include?.tournament) {
      copy.tournament = hydrateTournament(db.tournaments[s.tournamentId], include.tournament.include);
    }
    if (include?._count) {
      copy._count = {
        groups: Object.values(db.groups).filter((g: any) => g.stageId === s.id).length,
        matches: Object.values(db.matches).filter((m: any) => m.stageId === s.id).length,
        roundRobinRounds: Object.values(db.roundRobinRounds).filter((r: any) => r.stageId === s.id).length,
        swissRounds: Object.values(db.swissRounds).filter((r: any) => r.stageId === s.id).length,
        pairingHistories: Object.values(db.pairingHistory).filter((p: any) => p.stageId === s.id).length,
      };
    }
    return copy;
  };

  const hydrateTournament = (t: any, include?: any): any => {
    if (!t) return null;
    const copy: any = { ...t };
    if (include?.organizerProfile) {
      copy.organizerProfile = db.organizers[t.organizerProfileId] || null;
    }
    if (include?.ruleSet) {
      copy.ruleSet = Object.values(db.ruleSets).find((rs: any) => rs.tournamentId === t.id) || null;
    }
    if (include?.settings) {
      copy.settings = Object.values(db.settings).find((st: any) => st.tournamentId === t.id) || null;
    }
    if (include?.metadata) {
      copy.metadata = Object.values(db.metadata).find((md: any) => md.tournamentId === t.id) || null;
    }
    if (include?.stages) {
      const stages = Object.values(db.stages)
        .filter((s: any) => s.tournamentId === t.id)
        .sort((a: any, b: any) => a.order - b.order)
        .map((s: any) => hydrateStage(s, include.stages.include));
      copy.stages = stages;
    }
    if (include?.brackets || include?.bracket) {
      const brackets = Object.values(db.brackets)
        .filter((b: any) => b.tournamentId === t.id)
        .map((b: any) => {
          const bCopy = { ...b };
          if (include?.brackets?.include?.matches || include?.bracket?.include?.matches) {
            bCopy.matches = Object.values(db.matches).filter((m: any) => m.bracketId === b.id);
          }
          return bCopy;
        });
      copy.brackets = brackets;
      copy.bracket = brackets[0] || null;
    }
    if (include?.registrations) {
      copy.registrations = Object.values(db.registrations)
        .filter((r: any) => {
          if (r.tournamentId !== t.id) return false;
          if (include.registrations.where?.status && r.status !== include.registrations.where.status) return false;
          return true;
        })
        .map((r: any) => ({ ...r }));
    }
    if (include?.groups) {
      copy.groups = Object.values(db.groups).filter((g: any) => g.tournamentId === t.id);
    }
    if (include?._count) {
      copy._count = {
        registrations: Object.values(db.registrations).filter((r: any) => r.tournamentId === t.id).length,
      };
    }
    return copy;
  };

  const client: any = {
    $transaction: async (cb: any) => cb(client),
    user: {
      findUnique: async ({ where }: any) => db.users[where.id] || null,
    },
    organizerProfile: {
      findUnique: async ({ where }: any) =>
        Object.values(db.organizers).find(
          (o: any) => (where.id && o.id === where.id) || (where.userId && o.userId === where.userId),
        ) || null,
    },
    game: {
      findUnique: async () => null,
      findFirst: async () => null,
    },
    tournament: {
      findUnique: async ({ where, include }: any) => {
        const found = Object.values(db.tournaments).find(
          (t: any) => (where.id && t.id === where.id) || (where.slug && t.slug === where.slug),
        );
        return hydrateTournament(found, include);
      },
      findFirst: async ({ where, include }: any) => {
        const found = Object.values(db.tournaments).find((t: any) => {
          if (where?.OR) {
            return where.OR.some((clause: any) => (clause.id && t.id === clause.id) || (clause.slug && t.slug === clause.slug));
          }
          if (where?.id && t.id !== where.id) return false;
          if (where?.slug && t.slug !== where.slug) return false;
          return true;
        });
        return hydrateTournament(found, include);
      },
      create: async ({ data, include }: any) => {
        const id = data.id || randomUUID();
        const created: any = {
          id,
          createdAt: new Date(),
          updatedAt: new Date(),
          status: data.status || TournamentStatus.DRAFT,
          ...data,
        };
        delete created.ruleSet;
        delete created.settings;
        delete created.metadata;
        delete created.branding;
        delete created.stages;
        db.tournaments[id] = created;

        if (data.ruleSet?.create) {
          const rsId = `rs-${randomUUID()}`;
          db.ruleSets[rsId] = { id: rsId, tournamentId: id, ...data.ruleSet.create };
        }
        if (data.settings?.create) {
          const stId = `set-${randomUUID()}`;
          db.settings[stId] = { id: stId, tournamentId: id, ...data.settings.create };
        }
        if (data.metadata?.create) {
          const mdId = `meta-${randomUUID()}`;
          db.metadata[mdId] = { id: mdId, tournamentId: id, ...data.metadata.create };
        }
        if (data.stages?.create && Array.isArray(data.stages.create)) {
          for (const stEntry of data.stages.create) {
            const stageId = `stage-${randomUUID()}`;
            const stageData: any = { ...stEntry, id: stageId, tournamentId: id };
            delete stageData.ruleSet;
            db.stages[stageId] = stageData;
            if (stEntry.ruleSet?.create) {
              const srsId = `srs-${randomUUID()}`;
              db.stageRuleSets[srsId] = {
                id: srsId,
                stageId,
                ...stEntry.ruleSet.create,
              };
            }
          }
        }
        return hydrateTournament(created, include);
      },
      update: async ({ where, data, include }: any) => {
        const t = db.tournaments[where.id];
        if (!t) throw new Error(`Tournament ${where.id} not found`);
        const plain = { ...data };
        delete plain.ruleSet;
        delete plain.settings;
        delete plain.metadata;
        delete plain.branding;
        Object.assign(t, plain, { updatedAt: new Date() });

        if (data.ruleSet?.upsert) {
          const existing = Object.values(db.ruleSets).find((rs: any) => rs.tournamentId === t.id);
          if (existing) {
            Object.assign(existing, data.ruleSet.upsert.update);
          } else {
            const rsId = `rs-${randomUUID()}`;
            db.ruleSets[rsId] = { id: rsId, tournamentId: t.id, ...data.ruleSet.upsert.create };
          }
        }
        if (data.settings?.upsert) {
          const existing = Object.values(db.settings).find((s: any) => s.tournamentId === t.id);
          if (existing) Object.assign(existing, data.settings.upsert.update);
          else {
            const sId = `set-${randomUUID()}`;
            db.settings[sId] = { id: sId, tournamentId: t.id, ...data.settings.upsert.create };
          }
        }
        return hydrateTournament(t, include);
      },
    },
    tournamentSettings: {
      findUnique: async () => null,
    },
    tournamentRuleSet: {
      findUnique: async ({ where }: any) =>
        Object.values(db.ruleSets).find((rs: any) => rs.tournamentId === where.tournamentId) || null,
      create: async ({ data }: any) => {
        const id = `rs-${randomUUID()}`;
        const row = { id, ...data };
        db.ruleSets[id] = row;
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = Object.values(db.ruleSets).find((rs: any) => rs.tournamentId === where.tournamentId);
        if (!row) throw new Error('RuleSet not found');
        Object.assign(row, data);
        return row;
      },
    },
    tournamentStage: {
      findFirst: async ({ where, include, orderBy }: any) => {
        let list = Object.values(db.stages).filter((s: any) => {
          if (where?.id && s.id !== where.id) return false;
          if (where?.tournamentId && s.tournamentId !== where.tournamentId) return false;
          if (where?.format && s.format !== where.format) return false;
          if (where?.order !== undefined && s.order !== where.order) return false;
          return true;
        });
        if (orderBy?.order === 'asc') {
          list.sort((a: any, b: any) => a.order - b.order);
        }
        return hydrateStage(list[0] || null, include);
      },
      findUnique: async ({ where, include }: any) => hydrateStage(db.stages[where.id] || null, include),
      findMany: async ({ where, include, orderBy }: any) => {
        let list = Object.values(db.stages).filter((s: any) => {
          if (where?.tournamentId && s.tournamentId !== where.tournamentId) return false;
          return true;
        });
        if (orderBy?.order === 'asc') {
          list.sort((a: any, b: any) => a.order - b.order);
        }
        return list.map((s: any) => hydrateStage(s, include));
      },
      create: async ({ data, include }: any) => {
        const id = data.id || `stage-${randomUUID()}`;
        const row: any = { ...data, id };
        delete row.ruleSet;
        db.stages[id] = row;
        if (data.ruleSet?.create) {
          const srsId = `srs-${randomUUID()}`;
          db.stageRuleSets[srsId] = { id: srsId, stageId: id, ...data.ruleSet.create };
        }
        return hydrateStage(row, include);
      },
      update: async ({ where, data, include }: any) => {
        const s = db.stages[where.id];
        if (!s) throw new Error(`Stage ${where.id} not found`);
        Object.assign(s, data);
        return hydrateStage(s, include);
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const s of Object.values(db.stages) as any[]) {
          if (where?.id?.in && !where.id.in.includes(s.id)) continue;
          if (where?.tournamentId && s.tournamentId !== where.tournamentId) continue;
          Object.assign(s, data);
          count++;
        }
        return { count };
      },
      delete: async ({ where }: any) => {
        const s = db.stages[where.id];
        delete db.stages[where.id];
        for (const [rsId, rs] of Object.entries(db.stageRuleSets) as [string, any][]) {
          if (rs.stageId === where.id) delete db.stageRuleSets[rsId];
        }
        return s;
      },
    },
    tournamentStageRuleSet: {
      findUnique: async ({ where }: any) =>
        Object.values(db.stageRuleSets).find((rs: any) => rs.stageId === where.stageId) || null,
      create: async ({ data }: any) => {
        const id = `srs-${randomUUID()}`;
        const row = { id, ...data };
        db.stageRuleSets[id] = row;
        return row;
      },
      update: async ({ where, data }: any) => {
        const existing = Object.values(db.stageRuleSets).find((rs: any) => rs.stageId === where.stageId);
        if (!existing) throw new Error(`StageRuleSet for stage ${where.stageId} not found`);
        Object.assign(existing, data);
        return existing;
      },
      upsert: async ({ where, create, update }: any) => {
        const existing = Object.values(db.stageRuleSets).find((rs: any) => rs.stageId === where.stageId);
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const id = `srs-${randomUUID()}`;
        const row = { id, ...create };
        db.stageRuleSets[id] = row;
        return row;
      },
      delete: async ({ where }: any) => {
        for (const [id, rs] of Object.entries(db.stageRuleSets) as [string, any][]) {
          if (rs.stageId === where.stageId) {
            delete db.stageRuleSets[id];
            return rs;
          }
        }
        return null;
      },
    },
    bracket: {
      findFirst: async ({ where, include }: any) => {
        const found = Object.values(db.brackets).find((b: any) => {
          if (where?.id && b.id !== where.id) return false;
          if (where?.tournamentId && b.tournamentId !== where.tournamentId) return false;
          if (where?.stageId && b.stageId !== where.stageId) return false;
          if (where?.OR) {
            return where.OR.some((c: any) => {
              if (c.stageId && b.stageId === c.stageId) return true;
              if (c.tournamentId && b.tournamentId === c.tournamentId && (c.stageId === undefined || (c.stageId === null && !b.stageId))) return true;
              return false;
            });
          }
          return true;
        });
        if (!found) return null;
        const copy: any = { ...found };
        if (include?.matches) copy.matches = Object.values(db.matches).filter((m: any) => m.bracketId === found.id);
        if (include?.stage) copy.stage = found.stageId ? hydrateStage(db.stages[found.stageId], include.stage.include) : null;
        if (include?.tournament) copy.tournament = hydrateTournament(db.tournaments[found.tournamentId], include.tournament.include);
        return copy;
      },
      findUnique: async ({ where, include }: any) => {
        const found = db.brackets[where.id];
        if (!found) return null;
        const copy: any = { ...found };
        if (include?.matches) copy.matches = Object.values(db.matches).filter((m: any) => m.bracketId === found.id);
        if (include?.stage) copy.stage = found.stageId ? hydrateStage(db.stages[found.stageId], include.stage.include) : null;
        if (include?.tournament) copy.tournament = hydrateTournament(db.tournaments[found.tournamentId], include.tournament.include);
        return copy;
      },
      findMany: async ({ where }: any) =>
        Object.values(db.brackets).filter((b: any) => (!where?.tournamentId || b.tournamentId === where.tournamentId)),
      create: async ({ data }: any) => {
        const id = data.id || `bracket-${randomUUID()}`;
        const row = { id, status: BracketStatus.GENERATED, createdAt: new Date(), ...data };
        db.brackets[id] = row;
        return row;
      },
      update: async ({ where, data }: any) => {
        const b = db.brackets[where.id];
        if (!b) throw new Error(`Bracket ${where.id} not found`);
        Object.assign(b, data);
        return b;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const b of Object.values(db.brackets) as any[]) {
          if (where?.tournamentId && b.tournamentId !== where.tournamentId) continue;
          if (where?.status?.in && !where.status.in.includes(b.status)) continue;
          if (typeof where?.status === 'string' && b.status !== where.status) continue;
          Object.assign(b, data);
          count++;
        }
        return { count };
      },
      delete: async ({ where }: any) => {
        const b = db.brackets[where.id];
        delete db.brackets[where.id];
        return b;
      },
    },
    bracketMatch: {
      create: async ({ data }: any) => {
        const id = data.id || `match-${randomUUID()}`;
        const row = { id, playerOneScore: 0, playerTwoScore: 0, outcomeType: MatchOutcomeType.NORMAL, ...data };
        db.matches[id] = row;
        return row;
      },
      createMany: async ({ data }: any) => {
        for (const item of data) {
          const id = item.id || `match-${randomUUID()}`;
          db.matches[id] = { id, playerOneScore: 0, playerTwoScore: 0, outcomeType: MatchOutcomeType.NORMAL, ...item };
        }
        return { count: data.length };
      },
      findUnique: async ({ where, include }: any) => {
        const m = db.matches[where.id];
        if (!m) return null;
        const copy: any = { ...m };
        if (include?.stage && m.stageId) copy.stage = hydrateStage(db.stages[m.stageId], include.stage.include);
        if (include?.bracket && m.bracketId) {
          copy.bracket = { ...db.brackets[m.bracketId] };
          if (copy.bracket && include.bracket.include?.tournament) {
            copy.bracket.tournament = hydrateTournament(db.tournaments[copy.bracket.tournamentId], include.bracket.include.tournament.include);
          }
          if (copy.bracket && include.bracket.include?.stage && copy.bracket.stageId) {
            copy.bracket.stage = hydrateStage(db.stages[copy.bracket.stageId], include.bracket.include.stage.include);
          }
        }
        if (include?.swissRound && m.swissRoundId) {
          copy.swissRound = { ...db.swissRounds[m.swissRoundId] };
          if (copy.swissRound && include.swissRound.include?.stage) {
            copy.swissRound.stage = hydrateStage(db.stages[copy.swissRound.stageId], include.swissRound.include.stage.include);
          }
        }
        if (include?.roundRobinRound && m.roundRobinRoundId) {
          copy.roundRobinRound = { ...db.roundRobinRounds[m.roundRobinRoundId] };
          if (copy.roundRobinRound && include.roundRobinRound.include?.stage) {
            copy.roundRobinRound.stage = hydrateStage(db.stages[copy.roundRobinRound.stageId], include.roundRobinRound.include.stage.include);
          }
        }
        if (include?.group && m.groupId) {
          copy.group = { ...db.groups[m.groupId] };
        }
        if (include?.playerOneRegistration && m.playerOneRegistrationId) copy.playerOneRegistration = db.registrations[m.playerOneRegistrationId];
        if (include?.playerTwoRegistration && m.playerTwoRegistrationId) copy.playerTwoRegistration = db.registrations[m.playerTwoRegistrationId];
        if (include?.winnerRegistration && m.winnerRegistrationId) copy.winnerRegistration = db.registrations[m.winnerRegistrationId];
        return copy;
      },
      findFirst: async ({ where }: any) => {
        const list = Object.values(db.matches).filter((m: any) => {
          if (where?.bracketId && m.bracketId !== where.bracketId) return false;
          if (where?.stageId && m.stageId !== where.stageId) return false;
          if (where?.bracketSide && m.bracketSide !== where.bracketSide) return false;
          if (where?.isGrandFinalReset !== undefined && m.isGrandFinalReset !== where.isGrandFinalReset) return false;
          if (where?.status && m.status !== where.status) return false;
          if (where?.swissRound?.stageId) {
            const sr = db.swissRounds[m.swissRoundId];
            if (!sr || sr.stageId !== where.swissRound.stageId) return false;
            if (where.swissRound.roundNumber?.gt !== undefined && !(sr.roundNumber > where.swissRound.roundNumber.gt)) return false;
          }
          if (where?.roundRobinRound?.stageId) {
            const rrr = db.roundRobinRounds[m.roundRobinRoundId];
            if (!rrr || rrr.stageId !== where.roundRobinRound.stageId) return false;
          }
          return true;
        });
        return list[0] || null;
      },
      findMany: async ({ where, include }: any) => {
        const matchesFilter = (m: any, clause: any): boolean => {
          if (!clause) return true;
          if (clause.bracketId && m.bracketId !== clause.bracketId) return false;
          if (clause.stageId !== undefined && m.stageId !== clause.stageId) return false;
          if (clause.groupId !== undefined && m.groupId !== clause.groupId) return false;
          if (clause.swissRoundId && m.swissRoundId !== clause.swissRoundId) return false;
          if (clause.roundRobinRound?.stageId) {
            const rrr = db.roundRobinRounds[m.roundRobinRoundId];
            if (!rrr || rrr.stageId !== clause.roundRobinRound.stageId) return false;
          }
          if (clause.bracket) {
            const b = db.brackets[m.bracketId];
            if (!b) return false;
            if (clause.bracket.stageId && b.stageId !== clause.bracket.stageId) return false;
            if (clause.bracket.tournamentId && b.tournamentId !== clause.bracket.tournamentId) return false;
          }
          if (clause.status) {
            if (typeof clause.status === 'string' && m.status !== clause.status) return false;
            if (clause.status?.in && !clause.status.in.includes(m.status)) return false;
            if (clause.status?.not && m.status === clause.status.not) return false;
          }
          if (clause.OR) {
            return clause.OR.some((sub: any) => matchesFilter(m, sub));
          }
          return true;
        };
        const res = Object.values(db.matches)
          .filter((m: any) => matchesFilter(m, where))
          .map((m: any) => {
            const copy = { ...m };
            if (include?.playerOneRegistration && m.playerOneRegistrationId) copy.playerOneRegistration = db.registrations[m.playerOneRegistrationId];
            if (include?.playerTwoRegistration && m.playerTwoRegistrationId) copy.playerTwoRegistration = db.registrations[m.playerTwoRegistrationId];
            return copy;
          });
        return res;
      },
      update: async ({ where, data, include }: any) => {
        const m = db.matches[where.id];
        if (!m) throw new Error(`Match ${where.id} not found`);
        Object.assign(m, data);
        return client.bracketMatch.findUnique({ where: { id: m.id }, include });
      },
      count: async ({ where }: any) => (await client.bracketMatch.findMany({ where })).length,
      deleteMany: async () => ({ count: 0 }),
    },
    registration: {
      findMany: async ({ where }: any) =>
        Object.values(db.registrations).filter((r: any) => {
          if (where?.tournamentId && r.tournamentId !== where.tournamentId) return false;
          if (where?.status) {
            if (typeof where.status === 'string' && r.status !== where.status) return false;
            if (where.status?.in && !where.status.in.includes(r.status)) return false;
          }
          return true;
        }),
      findUnique: async ({ where }: any) => db.registrations[where.id] || null,
      count: async ({ where }: any) =>
        Object.values(db.registrations).filter((r: any) => {
          if (where?.tournamentId && r.tournamentId !== where.tournamentId) return false;
          if (where?.status) {
            if (typeof where.status === 'string' && r.status !== where.status) return false;
            if (where.status?.in && !where.status.in.includes(r.status)) return false;
          }
          return true;
        }).length,
    },
    roundRobinRound: {
      findMany: async ({ where }: any) =>
        Object.values(db.roundRobinRounds).filter((r: any) => (!where?.stageId || r.stageId === where.stageId)),
      create: async ({ data }: any) => {
        const id = data.id || `rrr-${randomUUID()}`;
        const row = { id, ...data };
        db.roundRobinRounds[id] = row;
        return row;
      },
      updateMany: async () => ({ count: 0 }),
      deleteMany: async () => ({ count: 0 }),
      count: async ({ where }: any) =>
        Object.values(db.roundRobinRounds).filter((r: any) => (!where?.stageId || r.stageId === where.stageId)).length,
    },
    roundRobinStanding: {
      findMany: async ({ where, include, orderBy }: any) => {
        let list = Object.values(db.roundRobinStandings).filter((s: any) => {
          if (where?.stageId && s.stageId !== where.stageId) return false;
          if (where?.groupId !== undefined && s.groupId !== where.groupId) return false;
          return true;
        });
        if (include?.registration) {
          list = list.map((s: any) => ({ ...s, registration: db.registrations[s.registrationId] }));
        }
        if (orderBy?.currentRank === 'asc') {
          list.sort((a: any, b: any) => a.currentRank - b.currentRank);
        }
        return list;
      },
      findUnique: async ({ where }: any) => {
        if (where.stageId_registrationId) {
          return Object.values(db.roundRobinStandings).find(
            (s: any) =>
              s.stageId === where.stageId_registrationId.stageId &&
              s.registrationId === where.stageId_registrationId.registrationId,
          ) || null;
        }
        return null;
      },
      upsert: async ({ where, create, update }: any) => {
        const existing = Object.values(db.roundRobinStandings).find(
          (s: any) =>
            s.stageId === where.stageId_registrationId.stageId &&
            s.registrationId === where.stageId_registrationId.registrationId,
        );
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const id = `rrs-${randomUUID()}`;
        const row = { id, ...create };
        db.roundRobinStandings[id] = row;
        return row;
      },
      create: async ({ data }: any) => {
        const id = `rrs-${randomUUID()}`;
        const row = { id, ...data };
        db.roundRobinStandings[id] = row;
        return row;
      },
      deleteMany: async () => ({ count: 0 }),
    },
    swissRound: {
      findMany: async ({ where }: any) =>
        Object.values(db.swissRounds).filter((r: any) => (!where?.stageId || r.stageId === where.stageId)),
      findFirst: async ({ where }: any) =>
        Object.values(db.swissRounds).find((r: any) => {
          if (where?.stageId && r.stageId !== where.stageId) return false;
          if (where?.roundNumber !== undefined && r.roundNumber !== where.roundNumber) return false;
          return true;
        }) || null,
      create: async ({ data }: any) => {
        const id = data.id || `sr-${randomUUID()}`;
        const row = { id, ...data };
        db.swissRounds[id] = row;
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = db.swissRounds[where.id];
        if (row) Object.assign(row, data);
        return row;
      },
      count: async ({ where }: any) =>
        Object.values(db.swissRounds).filter((r: any) => (!where?.stageId || r.stageId === where.stageId)).length,
    },
    swissStanding: {
      findMany: async ({ where, include, orderBy }: any) => {
        let list = Object.values(db.swissStandings).filter((s: any) => (!where?.stageId || s.stageId === where.stageId));
        if (include?.registration) {
          list = list.map((s: any) => ({ ...s, registration: db.registrations[s.registrationId] }));
        }
        if (orderBy?.currentRank === 'asc') {
          list.sort((a: any, b: any) => a.currentRank - b.currentRank);
        }
        return list;
      },
      findUnique: async ({ where }: any) => {
        if (where.stageId_registrationId) {
          return Object.values(db.swissStandings).find(
            (s: any) =>
              s.stageId === where.stageId_registrationId.stageId &&
              s.registrationId === where.stageId_registrationId.registrationId,
          ) || null;
        }
        return null;
      },
      upsert: async ({ where, create, update }: any) => {
        const existing = Object.values(db.swissStandings).find(
          (s: any) =>
            s.stageId === where.stageId_registrationId.stageId &&
            s.registrationId === where.stageId_registrationId.registrationId,
        );
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const id = `ss-${randomUUID()}`;
        const row = { id, ...create };
        db.swissStandings[id] = row;
        return row;
      },
    },
    swissPairingHistory: {
      findMany: async ({ where }: any) =>
        Object.values(db.pairingHistory).filter((p: any) => (!where?.stageId || p.stageId === where.stageId)),
      createMany: async ({ data }: any) => {
        for (const item of data) {
          const id = `sph-${randomUUID()}`;
          db.pairingHistory[id] = { id, ...item };
        }
        return { count: data.length };
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const p of Object.values(db.pairingHistory) as any[]) {
          if (where?.matchId && p.matchId !== where.matchId) continue;
          Object.assign(p, data);
          count++;
        }
        return { count };
      },
    },
    matchDispute: { findFirst: async () => null },
    matchScoreSubmission: { findFirst: async () => null },
  };

  return { db, prisma: client };
}

async function runPhase1Verification() {
  console.log('================================================================');
  console.log('BRACTRAC MULTI-STAGE ARCHITECTURE — PHASE 1 VERIFICATION SUITE');
  console.log('================================================================');

  const { db, prisma } = createInMemoryPrisma();
  const mockAudit: any = { recordLog: async () => {} };
  const mockWebhooks: any = { trigger: async () => {} };
  const mockCache: any = {
    del: async () => {},
    delPattern: async () => {},
    invalidateTournament: async () => {},
    wrap: async (_k: string, _ttl: number, fn: () => Promise<any>) => fn(),
  };
  const mockConfig: any = { get: () => undefined };
  const mockNotifications: any = { notify: async () => {}, sendNotification: async () => {}, sendTournamentNotifications: async () => {} };

  const rrTieBreaker = new RoundRobinTieBreakerService();
  const rrValidation = new RoundRobinValidationService(prisma);
  const rrStandings = new RoundRobinStandingsService(prisma, rrValidation, rrTieBreaker, mockCache, mockConfig);
  const rrFixture = new RoundRobinFixtureService();
  const rrRounds = new RoundRobinRoundService(prisma, rrValidation, rrStandings, rrFixture, mockCache);
  const bracketsService = new BracketsService(prisma, mockCache, mockConfig);
  const swissTieBreaker = new SwissTieBreakerService();
  const swissStandings = new SwissStandingsService(prisma, swissTieBreaker);
  const swissRounds = new SwissRoundService(prisma, swissStandings, swissTieBreaker, mockCache, mockConfig);
  const matchCompletion = new MatchCompletionService(
    prisma,
    swissStandings,
    rrStandings,
    mockNotifications,
    mockAudit,
    mockCache,
  );
  const rulesService = new RulesService(prisma);
  const tournamentsService = new TournamentsService(
    prisma,
    rrFixture,
    rrStandings,
    bracketsService,
    mockAudit,
    mockWebhooks,
    mockCache,
    mockConfig,
  );

  // Seed Organizer and 4 Approved Players
  const orgUserId = 'user-org-1';
  const orgId = 'org-1';
  db.users[orgUserId] = { id: orgUserId, role: Role.ORGANIZER };
  db.organizers[orgId] = { id: orgId, userId: orgUserId, organizationName: 'BracTrac Arena' };

  const seedPlayers = (tournamentId: string, count = 4) => {
    const regs: any[] = [];
    for (let i = 1; i <= count; i++) {
      const uid = `user-p-${tournamentId}-${i}`;
      const regId = `reg-${tournamentId}-${i}`;
      db.users[uid] = { id: uid, role: Role.PLAYER };
      db.registrations[regId] = {
        id: regId,
        tournamentId,
        userId: uid,
        playerProfileId: uid,
        status: RegistrationStatus.APPROVED,
        seed: i,
        createdAt: new Date(2026, 10, 1, 10, i),
        playerProfile: { id: uid, displayName: `Player ${i}`, userId: uid },
      };
      regs.push(db.registrations[regId]);
    }
    return regs;
  };

  // ===========================================================================
  // SUITE 1: Multi-Stage Tournament Creation (N > 2) & Pending Stage Semantics
  // ===========================================================================
  console.log('\n[Suite 1] Multi-Stage Creation (4 Stages) & Pending Stage Rules Isolation');
  const createdMulti = await tournamentsService.create(orgUserId, {
    name: 'Global Premier Football Championship',
    gameTitle: 'Football',
    format: TournamentFormat.MULTI_STAGE,
    ruleSet: {
      matchFormat: MatchFormat.BO2,
      allowDraws: true,
      rrWinPoints: 3,
      rrDrawPoints: 1,
      rrLossPoints: 0,
    },
    stages: [
      {
        name: 'League Stage',
        order: 1,
        format: TournamentFormat.ROUND_ROBIN,
        ruleSet: {
          matchFormat: MatchFormat.BO2,
          allowDraws: true,
          rrWinPoints: 3,
          rrDrawPoints: 1,
          rrLossPoints: 0,
        },
      },
      {
        name: 'Round of 16',
        order: 2,
        format: TournamentFormat.SINGLE_ELIMINATION,
      },
      {
        name: 'Quarter-finals',
        order: 3,
        format: TournamentFormat.SINGLE_ELIMINATION,
      },
      {
        name: 'Grand Final Stage',
        order: 4,
        format: TournamentFormat.DOUBLE_ELIMINATION,
      },
    ],
  } as any);

  assert(createdMulti.stages.length === 4, 'Created 4 stages (>2 stages supported)');
  const [s1, s2, s3, s4] = createdMulti.stages;
  assert(s1.configStatus === StageConfigStatus.CONFIGURED && Boolean(s1.ruleSet), 'Stage 1 is CONFIGURED with StageRuleSet');
  assert(s1.ruleSet.matchFormat === MatchFormat.BO2 && s1.ruleSet.allowDraws === true, 'Stage 1 retains BO2 + allowDraws');
  assert(createdMulti.currentStageId === s1.id, 'Tournament currentStageId initialized to Stage 1');
  for (const later of [s2, s3, s4]) {
    assert(later.configStatus === StageConfigStatus.PENDING_CONFIG, `Later stage "${later.name}" starts as PENDING_CONFIG`);
    assert(later.ruleSet === null, `Later stage "${later.name}" did NOT inherit Stage 1 rules (ruleSet === null)`);
  }

  seedPlayers(createdMulti.id, 4);

  // ===========================================================================
  // SUITE 2: Block Generation for PENDING_CONFIG Stages
  // ===========================================================================
  console.log('\n[Suite 2] Block Match/Bracket/Round Generation on PENDING_CONFIG Stages');
  await assertRejects(
    () => bracketsService.generate(createdMulti.id, orgUserId, undefined, s2.id),
    'PENDING_CONFIG',
    'BracketsService.generate blocked on PENDING_CONFIG Stage 2',
  );

  // Create RR -> Swiss multi-stage where RR stage is PENDING_CONFIG and Swiss stage is PENDING_CONFIG
  const pendingTour = await tournamentsService.create(orgUserId, {
    name: 'Pending League Test',
    gameTitle: 'Chess',
    format: TournamentFormat.MULTI_STAGE,
    stages: [
      {
        name: 'Opening Swiss',
        order: 1,
        format: TournamentFormat.SWISS,
        ruleSet: { matchFormat: MatchFormat.BO2, allowDraws: true, swissRounds: 2 },
      },
      {
        name: 'Mid League',
        order: 2,
        format: TournamentFormat.ROUND_ROBIN,
      },
    ],
  } as any);
  seedPlayers(pendingTour.id, 4);
  const pendingRrStage = pendingTour.stages[1];
  await assertRejects(
    () => rrRounds.initializeStage(pendingTour.id, orgUserId),
    'pending',
    'RoundRobinRoundService.initializeStage blocked while RR stage is PENDING_CONFIG',
  );

  // Create Swiss-first tournament where Swiss is manually marked PENDING_CONFIG to verify SwissRoundService guard
  db.stages[pendingTour.stages[0].id].configStatus = StageConfigStatus.PENDING_CONFIG;
  await assertRejects(
    () => swissRounds.generateRoundOne(pendingTour.id, orgUserId),
    'pending',
    'SwissRoundService.generateRoundOne blocked while Swiss stage is PENDING_CONFIG',
  );

  // ===========================================================================
  // SUITE 3: Independent Stage Configuration & Stage Lock Enforcement
  // ===========================================================================
  console.log('\n[Suite 3] Independent Stage Configuration & Post-Generation Lock');
  // Stage 2 currently has participantSource=PREVIOUS_STAGE after a ROUND_ROBIN Stage 1 that hasn't advanced yet;
  // generating Stage 2 prematurely MUST reject until Stage 1 advances (unless Stage 2 uses REGISTRATION_POOL).
  const configuredS2PendingSource = await tournamentsService.configureStage(createdMulti.id, s2.id, orgUserId, {
    name: 'Knockout R16',
    format: TournamentFormat.SINGLE_ELIMINATION,
    ruleSet: { matchFormat: MatchFormat.BO1, allowDraws: false },
  });
  assert(configuredS2PendingSource.configStatus === StageConfigStatus.CONFIGURED, 'Stage 2 transitioned to CONFIGURED');
  assert(configuredS2PendingSource.ruleSet.matchFormat === MatchFormat.BO1, 'Stage 2 persisted independent BO1 ruleSet');

  await assertRejects(
    () => bracketsService.generate(createdMulti.id, orgUserId, undefined, s2.id),
    'requires qualified participants from the previous stage',
    'BracketsService.generate rejects PREVIOUS_STAGE Stage 2 while Stage 1 Round Robin is not advanced',
  );

  // Switch Stage 2 to REGISTRATION_POOL to verify independent Stage 2 generation & post-generation locking
  const configuredS2 = await tournamentsService.configureStage(createdMulti.id, s2.id, orgUserId, {
    participantSource: 'REGISTRATION_POOL',
  });
  assert(configuredS2.participantSource === 'REGISTRATION_POOL', 'Stage 2 configured to pull from REGISTRATION_POOL');

  const s3Rules = await rulesService.upsertStageRules(createdMulti.id, s3.id, orgUserId, {
    matchFormat: MatchFormat.BO1,
    allowDraws: false,
    seedingMethod: 'MANUAL' as any,
  });
  assert(s3Rules.stageId === s3.id && s3Rules.seedingMethod === 'MANUAL', 'RulesService.upsertStageRules configured Stage 3 independently');
  assert(db.stages[s3.id].configStatus === StageConfigStatus.CONFIGURED, 'Stage 3 transitioned to CONFIGURED via RulesService');
  assert(db.stageRuleSets[Object.keys(db.stageRuleSets).find((k) => db.stageRuleSets[k].stageId === s1.id)!].matchFormat === MatchFormat.BO2, 'Stage 1 ruleSet untouched when configuring Stages 2 and 3');

  // Generate Bracket for Stage 2 and verify Stage 2 becomes locked while Stage 3 stays editable
  const stage2Bracket = await bracketsService.generate(createdMulti.id, orgUserId, undefined, s2.id);
  assert(stage2Bracket.stageId === s2.id && stage2Bracket.matches.length === 3, 'Stage 2 bracket generated with 3 matches for 4 participants');
  assert(stage2Bracket.matches.every((m: any) => m.stageId === s2.id && m.matchFormat === MatchFormat.BO1), 'Stage 2 bracket matches carry stageId and BO1 matchFormat');

  await assertRejects(
    () => tournamentsService.configureStage(createdMulti.id, s2.id, orgUserId, { ruleSet: { matchFormat: MatchFormat.BO1 } }),
    'already been generated',
    'configureStage blocked on Stage 2 once bracket exists',
  );
  await assertRejects(
    () => rulesService.upsertStageRules(createdMulti.id, s2.id, orgUserId, { seedingMethod: 'RANDOM' as any }),
    'already been generated',
    'RulesService.upsertStageRules blocked on Stage 2 once bracket exists',
  );

  // ===========================================================================
  // SUITE 4: Non-Destructive TournamentsService.update
  // ===========================================================================
  console.log('\n[Suite 4] Non-Destructive Multi-Stage Update');
  const updatedMulti = await tournamentsService.update(createdMulti.id, orgUserId, {
    stages: [
      { id: s1.id, order: 1, name: 'League Stage Renamed' },
      { id: s2.id, order: 2, name: 'Knockout R16' },
      { id: s3.id, order: 3, format: TournamentFormat.SINGLE_ELIMINATION },
      { id: s4.id, order: 4, format: TournamentFormat.DOUBLE_ELIMINATION },
      { name: '3rd Place Decider', order: 5, format: TournamentFormat.SINGLE_ELIMINATION },
    ],
  } as any);
  assert(updatedMulti.stages.length === 5, 'Added 5th trailing stage non-destructively');
  assert(updatedMulti.stages[0].id === s1.id && updatedMulti.stages[1].id === s2.id, 'Existing Stage UUIDs preserved cleanly');
  assert(updatedMulti.stages[4].configStatus === StageConfigStatus.PENDING_CONFIG, 'Newly appended Stage 5 is PENDING_CONFIG');

  await assertRejects(
    () =>
      tournamentsService.update(createdMulti.id, orgUserId, {
        stages: [{ id: s2.id, order: 2, name: 'Knockout R16 Renamed' }],
      } as any),
    'Cannot modify name',
    'TournamentsService.update rejects modifying a locked stage configuration/name',
  );

  const partialUpdatedMulti = await tournamentsService.update(createdMulti.id, orgUserId, {
    stages: [{ id: s1.id, order: 1, name: 'League Stage Partial' }],
  } as any);
  assert(partialUpdatedMulti.stages.length === 5, 'Partial dto.stages update preserved omitted stages instead of deleting them');
  assert(partialUpdatedMulti.stages[1].id === s2.id, 'Omitted locked Stage 2 remained intact');
  assert(partialUpdatedMulti.stages[4].name === '3rd Place Decider', 'Omitted unlocked Stage 5 remained intact');

  // ===========================================================================
  // SUITE 5: Strict BO2 & Draw Rules Matrix
  // ===========================================================================
  console.log('\n[Suite 5] Strict BO2 & Draw Rules Matrix');
  // Disallowed: Elimination + BO2, Elimination + allowDraws, non-BO2 + allowDraws, non-draw game + BO2/draws
  assertRejectsSync(() => validateStageRules({ gameTitle: 'Football', stageFormat: 'SINGLE_ELIMINATION', matchFormat: MatchFormat.BO2 }), 'elimination', 'SINGLE_ELIMINATION rejects BO2');
  assertRejectsSync(() => validateStageRules({ gameTitle: 'Football', stageFormat: 'DOUBLE_ELIMINATION', matchFormat: MatchFormat.BO1, allowDraws: true }), 'not permitted in elimination', 'DOUBLE_ELIMINATION rejects allowDraws');
  assertRejectsSync(() => validateStageRules({ gameTitle: 'Football', stageFormat: 'BATTLE_ROYALE', matchFormat: MatchFormat.BO2 }), 'elimination', 'BATTLE_ROYALE rejects BO2');
  assertRejectsSync(() => validateStageRules({ gameTitle: 'Football', stageFormat: 'ROUND_ROBIN', matchFormat: MatchFormat.BO1, allowDraws: true }), 'only permitted when matchFormat is BO2', 'BO1 rejects allowDraws even in ROUND_ROBIN');
  assertRejectsSync(() => validateStageRules({ gameTitle: 'Valorant', stageFormat: 'ROUND_ROBIN', matchFormat: MatchFormat.BO3, allowDraws: true }), 'only permitted when matchFormat is BO2', 'BO3 rejects allowDraws');
  assertRejectsSync(() => validateStageRules({ gameTitle: 'Valorant', stageFormat: 'ROUND_ROBIN', matchFormat: MatchFormat.BO2 }), 'only games with draw support', 'Valorant (no draw support) rejects BO2');

  // Allowed combinations
  validateStageRules({ gameTitle: 'Football', stageFormat: 'ROUND_ROBIN', matchFormat: MatchFormat.BO2, allowDraws: true });
  validateStageRules({ gameTitle: 'EA FC', stageFormat: 'SWISS', matchFormat: MatchFormat.BO2, allowDraws: true });
  validateStageRules({ gameTitle: 'Chess', stageFormat: 'ROUND_ROBIN', matchFormat: MatchFormat.BO2, allowDraws: true });
  validateStageRules({ gameTitle: 'Cricket', stageFormat: 'GROUP_STAGE_PLAYOFFS', matchFormat: MatchFormat.BO2, allowDraws: true, groupCount: 2, qualifiersPerGroup: 2, playoffFormat: 'SINGLE_ELIMINATION' });
  console.log('  ✓ PASSED: Draw-capable games accepted BO2 + allowDraws in RR/Swiss/Group Stage');

  // ===========================================================================
  // SUITE 6: Match Completion — BO2 Draws, Series Sub-Unit Draws, Stage Progression Boundary
  // ===========================================================================
  console.log('\n[Suite 6] Match Completion: BO2 Draws, Sub-Unit Draws, and Stage Completion Boundary');
  // Complete Stage 2 Semi 1 + Semi 2 + Final in createdMulti; tournament MUST NOT close because Stages 3..5 exist!
  const s2Matches = Object.values(db.matches).filter((m: any) => m.stageId === s2.id);
  const s2Semi1 = s2Matches.find((m: any) => m.round === 1 && m.matchNumber === 1)!;
  const s2Semi2 = s2Matches.find((m: any) => m.round === 1 && m.matchNumber === 2)!;
  const s2Final = s2Matches.find((m: any) => m.round === 2 && m.matchNumber === 1)!;

  await assertRejects(
    () => matchCompletion.completeMatch(s2Semi1.id, 1, 1, orgUserId, 'draw'),
    'not allowed in elimination',
    'Elimination Stage 2 rejects match draw',
  );

  await matchCompletion.completeMatch(s2Semi1.id, 2, 0, orgUserId, 'A');
  await matchCompletion.completeMatch(s2Semi2.id, 2, 1, orgUserId, 'A');
  await matchCompletion.completeMatch(s2Final.id, 1, 0, orgUserId, 'A');

  assert(db.stages[s2.id].status === TournamentStatus.COMPLETED, 'Intermediate multi-stage Stage 2 marked COMPLETED on final');
  assert(db.tournaments[createdMulti.id].status !== TournamentStatus.COMPLETED, 'Overall multi-stage tournament NOT closed while Stages 3..5 remain');

  // Reverting Stage 2 final match reopens Stage 2 from COMPLETED -> LIVE
  await matchCompletion.revertMatch(s2Final.id, orgUserId);
  assert(db.stages[s2.id].status === TournamentStatus.LIVE, 'Reverting Stage 2 elimination final reopens Stage 2 to LIVE');

  // Test RR BO2 draw in standalone RR stage & Swiss BO2 draw & BO3 sub-unit draw
  const rrDrawTour = await tournamentsService.create(orgUserId, {
    name: 'EA FC BO2 League',
    gameTitle: 'EA FC',
    format: TournamentFormat.ROUND_ROBIN,
    ruleSet: { matchFormat: MatchFormat.BO2, allowDraws: true, rrWinPoints: 3, rrDrawPoints: 1, rrLossPoints: 0 },
  } as any);
  seedPlayers(rrDrawTour.id, 4);
  const rrInit = await rrRounds.initializeStage(rrDrawTour.id, orgUserId);
  db.tournaments[rrDrawTour.id].status = TournamentStatus.LIVE;
  const rrMatch1 = Object.values(db.matches).find((m: any) => db.roundRobinRounds[m.roundRobinRoundId]?.stageId === rrInit.stageId)!;
  const rrDrawRes = await matchCompletion.completeMatch(rrMatch1.id, 1, 1, orgUserId, 'draw', undefined, MatchOutcomeType.DRAW);
  assert(rrDrawRes.outcomeType === MatchOutcomeType.DRAW && rrDrawRes.winnerRegistrationId === null, 'EA FC BO2 league match recorded overall DRAW cleanly');

  const p1RrStanding = Object.values(db.roundRobinStandings).find(
    (s: any) => s.stageId === rrInit.stageId && s.registrationId === rrMatch1.playerOneRegistrationId,
  );
  assert(p1RrStanding.draws === 1 && p1RrStanding.points === 1, 'RR standings awarded 1 draw and 1 draw point');

  // Series BO3 with drawn sub-game in structuredResult produces overall NORMAL winner (1-0 with 1 drawn sub-map)
  const valTour = await tournamentsService.create(orgUserId, {
    name: 'Valorant Open',
    gameTitle: 'Valorant',
    format: TournamentFormat.SINGLE_ELIMINATION,
    ruleSet: { matchFormat: MatchFormat.BO3, allowDraws: false },
  } as any);
  seedPlayers(valTour.id, 4);
  const valBracket = await bracketsService.generate(valTour.id, orgUserId);
  db.tournaments[valTour.id].status = TournamentStatus.LIVE;
  const valM1 = valBracket.matches.find((m: any) => m.round === 1 && m.matchNumber === 1)!;
  const subUnitRes = await matchCompletion.completeMatch(
    valM1.id,
    1,
    0,
    orgUserId,
    'A',
    undefined,
    undefined,
    { maps: [{ map: 'Ascent', scoreA: 12, scoreB: 12, isDraw: true }, { map: 'Bind', scoreA: 13, scoreB: 8, winnerAOrB: 'A' }] },
  );
  assert(
    subUnitRes.outcomeType === MatchOutcomeType.NORMAL && subUnitRes.winnerRegistrationId === valM1.playerOneRegistrationId,
    'BO3 series with drawn sub-map in structuredResult produced authoritative winner',
  );

  // ===========================================================================
  // SUITE 7: Cricket Outcomes (Strict Explicit TIE / DRAW / NO_RESULT / Super Over)
  // ===========================================================================
  console.log('\n[Suite 7] Cricket Match Outcomes');
  const cricketLeague = await tournamentsService.create(orgUserId, {
    name: 'Cricket Champions League',
    gameTitle: 'Cricket',
    format: TournamentFormat.ROUND_ROBIN,
    ruleSet: { matchFormat: MatchFormat.BO2, allowDraws: true, rrWinPoints: 2, rrDrawPoints: 1, rrLossPoints: 0 },
  } as any);
  seedPlayers(cricketLeague.id, 4);
  const cricketInit = await rrRounds.initializeStage(cricketLeague.id, orgUserId);
  db.tournaments[cricketLeague.id].status = TournamentStatus.LIVE;
  const cricketLeagueMatches = Object.values(db.matches).filter(
    (m: any) => db.roundRobinRounds[m.roundRobinRoundId]?.stageId === cricketInit.stageId,
  );
  const clm1 = cricketLeagueMatches[0];
  const clm2 = cricketLeagueMatches[1];
  const clm3 = cricketLeagueMatches[2];

  // Equal numeric scores WITHOUT explicit outcomeType MUST be rejected!
  await assertRejects(
    () => matchCompletion.completeMatch(clm1.id, 150, 150, orgUserId),
    'cannot silently resolve to a draw',
    'Cricket equal numeric scores without outcomeType or Super Over winner rejected',
  );

  // TIE with Super Over winner -> produces winner
  const cTieWinner = await matchCompletion.completeMatch(
    clm1.id,
    150,
    150,
    orgUserId,
    'A',
    undefined,
    MatchOutcomeType.TIE,
  );
  assert(
    cTieWinner.outcomeType === MatchOutcomeType.TIE && cTieWinner.winnerRegistrationId === clm1.playerOneRegistrationId,
    'Cricket TIE with Super Over winner produces authoritative winner',
  );

  // TIE without winner in league -> shared points (winner null)
  const cTieShared = await matchCompletion.completeMatch(
    clm2.id,
    140,
    140,
    orgUserId,
    undefined,
    undefined,
    MatchOutcomeType.TIE,
  );
  assert(
    cTieShared.outcomeType === MatchOutcomeType.TIE && cTieShared.winnerRegistrationId === null,
    'Cricket TIE without winner in league records shared tie',
  );

  // NO_RESULT in league -> shared points (winner null)
  const cNoRes = await matchCompletion.completeMatch(
    clm3.id,
    0,
    0,
    orgUserId,
    undefined,
    undefined,
    MatchOutcomeType.NO_RESULT,
  );
  assert(
    cNoRes.outcomeType === MatchOutcomeType.NO_RESULT && cNoRes.winnerRegistrationId === null,
    'Cricket NO_RESULT in league records shared outcome',
  );

  // Cricket elimination: NO_RESULT and winnerless TIE rejected, TIE + Super Over winner accepted
  const cricketElim = await tournamentsService.create(orgUserId, {
    name: 'Cricket Knockout Cup',
    gameTitle: 'Cricket',
    format: TournamentFormat.SINGLE_ELIMINATION,
    ruleSet: { matchFormat: MatchFormat.BO1 },
  } as any);
  seedPlayers(cricketElim.id, 4);
  const ceBracket = await bracketsService.generate(cricketElim.id, orgUserId);
  db.tournaments[cricketElim.id].status = TournamentStatus.LIVE;
  const ceMatch = ceBracket.matches.find((m: any) => m.round === 1 && m.matchNumber === 1)!;

  await assertRejects(
    () => matchCompletion.completeMatch(ceMatch.id, 0, 0, orgUserId, undefined, undefined, MatchOutcomeType.NO_RESULT),
    'not permitted in elimination',
    'Cricket NO_RESULT rejected in elimination',
  );
  await assertRejects(
    () => matchCompletion.completeMatch(ceMatch.id, 180, 180, orgUserId, undefined, undefined, MatchOutcomeType.TIE),
    'Super Over winner',
    'Cricket TIE without winner rejected in elimination',
  );
  const ceSuperOver = await matchCompletion.completeMatch(ceMatch.id, 180, 180, orgUserId, 'B', undefined, MatchOutcomeType.TIE);
  assert(
    ceSuperOver.outcomeType === MatchOutcomeType.TIE && ceSuperOver.winnerRegistrationId === ceMatch.playerTwoRegistrationId,
    'Cricket elimination TIE with Super Over winner succeeded',
  );

  // ===========================================================================
  // SUITE 8: Backward Compatibility (Single-Stage, 2-Arg Validator, .bracket Alias)
  // ===========================================================================
  console.log('\n[Suite 8] Backward Compatibility Checks');
  validateGameMatchFormat('Valorant', MatchFormat.BO3);
  assertRejectsSync(() => validateGameMatchFormat('Football', MatchFormat.BO3), 'is not supported', '2-arg validateGameMatchFormat still rejects Football + BO3');

  const legacySingle = await tournamentsService.create(orgUserId, {
    name: 'Legacy Single Elimination',
    gameTitle: 'Valorant',
    format: TournamentFormat.SINGLE_ELIMINATION,
    ruleSet: { matchFormat: MatchFormat.BO3 },
  } as any);
  assert(Boolean(legacySingle.ruleSet) && legacySingle.ruleSet.matchFormat === MatchFormat.BO3, 'Legacy single-stage tournament creates global TournamentRuleSet');
  seedPlayers(legacySingle.id, 4);
  const legacyBracket = await bracketsService.generate(legacySingle.id, orgUserId);
  assert(Boolean(legacyBracket) && legacyBracket.matches.length === 3, 'Legacy bracket generation works unchanged');
  const fetchedLegacy = await tournamentsService.findOne(legacySingle.id);
  assert(
    Array.isArray(fetchedLegacy.brackets) && fetchedLegacy.brackets.length === 1 && fetchedLegacy.bracket?.id === legacyBracket.id,
    'Tournament response preserves both brackets[] and singular bracket alias',
  );

  console.log('\n================================================================');
  console.log('ALL PHASE 1 MULTI-STAGE VERIFICATION SUITES PASSED! 🎉');
  console.log('================================================================');
}

function assertRejectsSync(fn: () => any, expectedSubstring: string, label: string) {
  try {
    fn();
    throw new Error(`Expected synchronous rejection for [${label}], but succeeded.`);
  } catch (err: any) {
    if (!err?.message || !err.message.toLowerCase().includes(expectedSubstring.toLowerCase())) {
      throw new Error(
        `[${label}] threw unexpected error message: "${err?.message}" (expected substring: "${expectedSubstring}")`,
      );
    }
    console.log(`  ✓ PASSED (rejected as expected): ${label} -> "${err.message}"`);
  }
}

runPhase1Verification().catch((err) => {
  console.error('Phase 1 verification failed:', err);
  process.exit(1);
});
