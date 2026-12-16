import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ValidationPipe,
} from '@nestjs/common';
import {
  TournamentFormat,
  TournamentStatus,
  TournamentType,
  TournamentVisibility,
  MatchFormat,
  MatchStatus,
  StageConfigStatus,
  StageParticipantSource,
  SeedingMethod,
  ScoreReporting,
  TiebreakMethod,
  RegistrationStatus,
  RoundRobinRoundStatus,
  Role,
} from '@prisma/client';
import { CreateTournamentDto } from '../src/modules/tournaments/dto/create-tournament.dto';
import { UpdateTournamentDto } from '../src/modules/tournaments/dto/update-tournament.dto';
import { TournamentsService } from '../src/modules/tournaments/tournaments.service';
import { RoundRobinFixtureService } from '../src/modules/round-robin/round-robin-fixture.service';
import { RoundRobinValidationService } from '../src/modules/round-robin/round-robin-validation.service';
import { RoundRobinStandingsService } from '../src/modules/round-robin/round-robin-standings.service';
import { RoundRobinTieBreakerService } from '../src/modules/round-robin/round-robin-tiebreaker.service';
import { RoundRobinRoundService } from '../src/modules/round-robin/round-robin-round.service';
import { BracketsService } from '../src/modules/brackets/brackets.service';
import { MatchCompletionService } from '../src/modules/brackets/match-completion.service';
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
  playerProfiles: Record<string, any>;
  brackets: Record<string, any>;
  groups: Record<string, any>;
  roundRobinRounds: Record<string, any>;
  roundRobinStandings: Record<string, any>;
  swissRounds: Record<string, any>;
  pairingHistories: Record<string, any>;
  bracketMatches: Record<string, any>;
}

function createMainValidationPipe() {
  return new ValidationPipe({
    whitelist: true,
    transform: true,
    forbidNonWhitelisted: true,
    transformOptions: {
      enableImplicitConversion: true,
    },
  });
}

async function expectBadRequest(
  pipe: ValidationPipe,
  payload: any,
  metatype: any,
  label: string,
) {
  let caught: any = null;
  try {
    await pipe.transform(payload, { type: 'body', metatype });
  } catch (err) {
    caught = err;
  }
  assert(caught, `${label}: expected BadRequestException, but passed`);
  assert(
    caught instanceof BadRequestException || caught?.getStatus?.() === 400,
    `${label}: expected HTTP 400 BadRequestException, got ${caught?.constructor?.name}`,
  );
}

function createPrismaMock() {
  const db: InMemoryDb = {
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
    playerProfiles: {},
    brackets: {},
    groups: {},
    roundRobinRounds: {},
    roundRobinStandings: {},
    swissRounds: {},
    pairingHistories: {},
    bracketMatches: {},
  };

  const matchOrClause = (item: any, clauses: any[]): boolean =>
    clauses.some((clause) => {
      if (clause.stageId !== undefined) {
        return item.stageId === clause.stageId;
      }
      if (clause.roundRobinRound?.stageId !== undefined) {
        const rr = item.roundRobinRoundId
          ? db.roundRobinRounds[item.roundRobinRoundId]
          : null;
        return rr?.stageId === clause.roundRobinRound.stageId;
      }
      if (clause.bracket?.stageId !== undefined) {
        const b = item.bracketId ? db.brackets[item.bracketId] : null;
        return b?.stageId === clause.bracket.stageId;
      }
      return false;
    });

  const hydrateMatch = (m: any, include: any) => {
    if (!m) return null;
    const out: any = { ...m };
    if (include?.roundRobinRound) {
      const rr = m.roundRobinRoundId ? db.roundRobinRounds[m.roundRobinRoundId] : null;
      if (rr) {
        const st = db.stages[rr.stageId];
        const t = st
          ? hydrateTournament(
              db.tournaments[st.tournamentId],
              {
                organizerProfile: true,
                ruleSet: true,
                ...(include.roundRobinRound.include?.stage?.include?.tournament?.include || {}),
              },
            )
          : null;
        out.roundRobinRound = {
          ...rr,
          ...(include.roundRobinRound.include?.stage
            ? {
                stage: st
                  ? {
                      ...st,
                      ...(include.roundRobinRound.include.stage.include?.tournament
                        ? { tournament: t }
                        : {}),
                    }
                  : null,
              }
            : {}),
        };
      } else {
        out.roundRobinRound = null;
      }
    }
    if (include?.bracket) {
      out.bracket = m.bracketId ? db.brackets[m.bracketId] || null : null;
    }
    if (include?.playerOneRegistration) {
      const r1 = m.playerOneRegistrationId ? db.registrations[m.playerOneRegistrationId] : null;
      out.playerOneRegistration = r1
        ? { ...r1, playerProfile: db.playerProfiles[r1.playerProfileId] || null }
        : null;
    }
    if (include?.playerTwoRegistration) {
      const r2 = m.playerTwoRegistrationId ? db.registrations[m.playerTwoRegistrationId] : null;
      out.playerTwoRegistration = r2
        ? { ...r2, playerProfile: db.playerProfiles[r2.playerProfileId] || null }
        : null;
    }
    return out;
  };

  const hydrateStage = (st: any, include: any) => {
    if (!st) return null;
    const out: any = { ...st };
    if (include?.ruleSet) {
      out.ruleSet =
        Object.values(db.stageRuleSets).find((rs: any) => rs.stageId === st.id) || null;
    }
    if (include?.bracket) {
      out.bracket =
        Object.values(db.brackets).find((b: any) => b.stageId === st.id) || null;
    }
    if (include?.tournament) {
      out.tournament = hydrateTournament(
        db.tournaments[st.tournamentId],
        include.tournament?.include,
      );
    }
    if (include?._count?.select) {
      out._count = {
        groups: Object.values(db.groups).filter((g: any) => g.stageId === st.id).length,
        matches: Object.values(db.bracketMatches).filter((m: any) => m.stageId === st.id).length,
        roundRobinRounds: Object.values(db.roundRobinRounds).filter(
          (r: any) => r.stageId === st.id,
        ).length,
        swissRounds: Object.values(db.swissRounds).filter(
          (r: any) => r.stageId === st.id,
        ).length,
        pairingHistories: Object.values(db.pairingHistories).filter(
          (p: any) => p.stageId === st.id,
        ).length,
      };
    }
    return out;
  };

  const hydrateTournament = (t: any, include: any): any => {
    if (!t) return null;
    const out: any = { ...t };
    if (include?.organizerProfile) {
      out.organizerProfile = db.organizers[t.organizerProfileId] || null;
    }
    if (include?.ruleSet) {
      out.ruleSet =
        Object.values(db.ruleSets).find((r: any) => r.tournamentId === t.id) || null;
    }
    if (include?.settings) {
      out.settings =
        Object.values(db.settings).find((s: any) => s.tournamentId === t.id) || null;
    }
    if (include?.metadata) {
      out.metadata =
        Object.values(db.metadata).find((m: any) => m.tournamentId === t.id) || null;
    }
    if (include?.brackets) {
      out.brackets = Object.values(db.brackets)
        .filter((b: any) => b.tournamentId === t.id)
        .map((b: any) => ({
          ...b,
          matches: Object.values(db.bracketMatches).filter((m: any) => m.bracketId === b.id),
        }));
    }
    if (include?.registrations) {
      out.registrations = Object.values(db.registrations)
        .filter((r: any) => r.tournamentId === t.id)
        .map((r: any) => ({
          ...r,
          playerProfile: db.playerProfiles[r.playerProfileId] || null,
        }));
    }
    if (include?.stages) {
      out.stages = Object.values(db.stages)
        .filter((s: any) => s.tournamentId === t.id)
        .sort((a: any, b: any) => a.order - b.order)
        .map((s: any) => hydrateStage(s, include.stages?.include));
    }
    return out;
  };

  const prisma: any = {
    $transaction: async (fn: any) => fn(prisma),
    organizerProfile: {
      findUnique: async ({ where }: any) => {
        if (where.userId) {
          return (
            Object.values(db.organizers).find((o: any) => o.userId === where.userId) || null
          );
        }
        return db.organizers[where.id] || null;
      },
    },
    game: {
      findFirst: async () => ({
        id: 'game-chess',
        name: 'Chess',
        slug: 'chess',
        supportsDraws: true,
        supportsBestOf: true,
        allowedMatchFormats: ['BO1', 'BO2', 'BO3', 'BO5'],
      }),
    },
    tournament: {
      findUnique: async ({ where, include }: any) => {
        const found = where.id
          ? db.tournaments[where.id]
          : Object.values(db.tournaments).find((t: any) => t.slug === where.slug);
        return hydrateTournament(found || null, include);
      },
      findFirst: async ({ where, include }: any) => {
        const found = Object.values(db.tournaments).find(
          (t: any) => t.id === where.id || t.slug === where.slug || (where.OR && where.OR.some((c: any) => c.id === t.id || c.slug === t.slug)),
        );
        return hydrateTournament(found || null, include);
      },
      create: async ({ data, include }: any) => {
        const id = data.id || randomUUID();
        const t = {
          id,
          name: data.name,
          slug: data.slug,
          description: data.description ?? null,
          gameTitle: data.gameTitle,
          format: data.format || TournamentFormat.SINGLE_ELIMINATION,
          type: data.type || TournamentType.SOLO,
          visibility: data.visibility || TournamentVisibility.PUBLIC,
          status: data.status || TournamentStatus.DRAFT,
          organizerProfileId: data.organizerProfileId,
          currentStageId: null,
          championRegistrationId: null,
        };
        db.tournaments[id] = t;

        if (data.ruleSet?.create) {
          const rsId = randomUUID();
          db.ruleSets[rsId] = { id: rsId, tournamentId: id, ...data.ruleSet.create };
        }
        if (data.settings?.create) {
          const setId = randomUUID();
          db.settings[setId] = { id: setId, tournamentId: id, ...data.settings.create };
        }
        if (data.metadata?.create) {
          const mId = randomUUID();
          db.metadata[mId] = { id: mId, tournamentId: id, ...data.metadata.create };
        }
        if (Array.isArray(data.stages?.create)) {
          for (const st of data.stages.create) {
            const stId = randomUUID();
            db.stages[stId] = {
              id: stId,
              tournamentId: id,
              name: st.name,
              order: st.order,
              format: st.format,
              status: st.status ?? TournamentStatus.DRAFT,
              // Real Prisma schema default is PENDING_CONFIG when omitted
              configStatus: st.configStatus ?? StageConfigStatus.PENDING_CONFIG,
              participantSource: st.participantSource ?? StageParticipantSource.REGISTRATION_POOL,
              qualificationRule: st.qualificationRule ?? null,
              qualificationCount: st.qualificationCount ?? null,
              qualifiersPerGroup: st.qualifiersPerGroup ?? null,
              seedingOption: st.seedingOption ?? 'PRESERVE',
              stageOptions: st.stageOptions ?? null,
            };
            if (st.ruleSet?.create) {
              const srsId = randomUUID();
              db.stageRuleSets[srsId] = { id: srsId, stageId: stId, ...st.ruleSet.create };
            }
          }
        }
        return hydrateTournament(t, include);
      },
      update: async ({ where, data, include }: any) => {
        const existing = db.tournaments[where.id];
        if (!existing) throw new Error(`Tournament ${where.id} not found`);

        const {
          ruleSet: ruleSetNested,
          settings: settingsNested,
          metadata: metadataNested,
          branding: _b,
          ...scalar
        } = data;

        Object.assign(existing, scalar);

        if (ruleSetNested?.upsert) {
          const curRs = Object.values(db.ruleSets).find(
            (r: any) => r.tournamentId === where.id,
          ) as any;
          if (curRs) {
            for (const [k, v] of Object.entries(ruleSetNested.upsert.update || {})) {
              if (v !== undefined) curRs[k] = v;
            }
          } else {
            const rsId = randomUUID();
            db.ruleSets[rsId] = {
              id: rsId,
              tournamentId: where.id,
              ...(ruleSetNested.upsert.create || {}),
            };
          }
        }

        if (settingsNested?.upsert) {
          const curSet = Object.values(db.settings).find(
            (s: any) => s.tournamentId === where.id,
          ) as any;
          if (curSet) {
            for (const [k, v] of Object.entries(settingsNested.upsert.update || {})) {
              if (v !== undefined) curSet[k] = v;
            }
          } else {
            const setId = randomUUID();
            db.settings[setId] = {
              id: setId,
              tournamentId: where.id,
              ...(settingsNested.upsert.create || {}),
            };
          }
        }

        if (metadataNested?.upsert) {
          const curMeta = Object.values(db.metadata).find(
            (m: any) => m.tournamentId === where.id,
          ) as any;
          if (curMeta) {
            for (const [k, v] of Object.entries(metadataNested.upsert.update || {})) {
              if (v !== undefined) curMeta[k] = v;
            }
          } else {
            const mId = randomUUID();
            db.metadata[mId] = {
              id: mId,
              tournamentId: where.id,
              ...(metadataNested.upsert.create || {}),
            };
          }
        }

        return hydrateTournament(existing, include);
      },
    },
    tournamentSettings: {
      findUnique: async ({ where }: any) =>
        Object.values(db.settings).find((s: any) => s.tournamentId === where.tournamentId) ||
        null,
    },
    tournamentMetadata: {
      findUnique: async ({ where }: any) =>
        Object.values(db.metadata).find((m: any) => m.tournamentId === where.tournamentId) ||
        null,
    },
    tournamentStage: {
      findMany: async ({ where, include, orderBy }: any) => {
        let rows = Object.values(db.stages).filter((s: any) => {
          if (where?.tournamentId && s.tournamentId !== where.tournamentId) return false;
          if (where?.format && s.format !== where.format) return false;
          return true;
        });
        if (orderBy?.order === 'asc') {
          rows = [...rows].sort((a: any, b: any) => a.order - b.order);
        } else if (orderBy?.order === 'desc') {
          rows = [...rows].sort((a: any, b: any) => b.order - a.order);
        }
        return rows.map((s: any) => hydrateStage(s, include));
      },
      findFirst: async ({ where, include }: any) => {
        const found = Object.values(db.stages).find((s: any) => {
          if (where?.id && s.id !== where.id) return false;
          if (where?.tournamentId && s.tournamentId !== where.tournamentId) return false;
          if (where?.format && s.format !== where.format) return false;
          return true;
        });
        return hydrateStage(found || null, include);
      },
      findUnique: async ({ where, include }: any) =>
        hydrateStage(db.stages[where.id] || null, include),
      create: async ({ data, include }: any) => {
        const stId = data.id || randomUUID();
        const stage = {
          id: stId,
          tournamentId: data.tournamentId,
          name: data.name,
          order: data.order,
          format: data.format,
          status: data.status ?? TournamentStatus.DRAFT,
          // Simulate REAL Prisma schema default!
          configStatus: data.configStatus ?? StageConfigStatus.PENDING_CONFIG,
          participantSource:
            data.participantSource ?? StageParticipantSource.REGISTRATION_POOL,
          qualificationRule: data.qualificationRule ?? null,
          qualificationCount: data.qualificationCount ?? null,
          qualifiersPerGroup: data.qualifiersPerGroup ?? null,
          seedingOption: data.seedingOption ?? 'PRESERVE',
          stageOptions: data.stageOptions ?? null,
        };
        db.stages[stId] = stage;
        if (data.ruleSet?.create) {
          const srsId = randomUUID();
          db.stageRuleSets[srsId] = { id: srsId, stageId: stId, ...data.ruleSet.create };
        }
        return hydrateStage(stage, include);
      },
      update: async ({ where, data, include }: any) => {
        const existing = db.stages[where.id];
        if (!existing) throw new Error(`Stage ${where.id} not found`);
        for (const [k, v] of Object.entries(data)) {
          if (v !== undefined) existing[k] = v;
        }
        return hydrateStage(existing, include);
      },
    },
    tournamentStageRuleSet: {
      findUnique: async ({ where }: any) =>
        Object.values(db.stageRuleSets).find((r: any) => r.stageId === where.stageId) || null,
      upsert: async ({ where, create, update }: any) => {
        const existing = Object.values(db.stageRuleSets).find(
          (r: any) => r.stageId === where.stageId,
        ) as any;
        if (existing) {
          for (const [k, v] of Object.entries(update || {})) {
            if (v !== undefined) existing[k] = v;
          }
          return existing;
        }
        const id = randomUUID();
        const created = { id, ...create };
        db.stageRuleSets[id] = created;
        return created;
      },
    },
    tournamentStageParticipant: {
      findMany: async ({ where }: any) =>
        Object.values(db.stageParticipants).filter(
          (sp: any) => !where?.stageId || sp.stageId === where.stageId,
        ),
    },
    registration: {
      findUnique: async ({ where, include }: any) => {
        const r = db.registrations[where.id];
        if (!r) return null;
        return include?.playerProfile
          ? { ...r, playerProfile: db.playerProfiles[r.playerProfileId] || null }
          : { ...r };
      },
      findMany: async ({ where, include }: any) =>
        Object.values(db.registrations)
          .filter((r: any) => {
            if (where?.tournamentId && r.tournamentId !== where.tournamentId) return false;
            if (where?.status && r.status !== where.status) return false;
            return true;
          })
          .map((r: any) =>
            include?.playerProfile
              ? { ...r, playerProfile: db.playerProfiles[r.playerProfileId] || null }
              : r,
          ),
      count: async ({ where }: any) =>
        Object.values(db.registrations).filter((r: any) => {
          if (where?.tournamentId && r.tournamentId !== where.tournamentId) return false;
          if (where?.status && r.status !== where.status) return false;
          return true;
        }).length,
    },
    bracket: {
      findUnique: async ({ where }: any) => db.brackets[where.id] || null,
      findFirst: async ({ where }: any) =>
        Object.values(db.brackets).find((b: any) => b.tournamentId === where?.tournamentId) ||
        null,
      update: async ({ where, data }: any) => {
        const b = db.brackets[where.id];
        Object.assign(b, data);
        return b;
      },
    },
    roundRobinRound: {
      findMany: async ({ where, include, orderBy }: any) => {
        let rows = Object.values(db.roundRobinRounds).filter(
          (r: any) => !where?.stageId || r.stageId === where.stageId,
        );
        if (orderBy?.roundNumber === 'asc') {
          rows = [...rows].sort((a: any, b: any) => a.roundNumber - b.roundNumber);
        }
        return rows.map((r: any) => {
          if (!include?.matches) return { ...r };
          const ms = Object.values(db.bracketMatches)
            .filter((m: any) => m.roundRobinRoundId === r.id)
            .map((m: any) => hydrateMatch(m, include.matches.include));
          return { ...r, matches: ms };
        });
      },
      findUnique: async ({ where, include }: any) => {
        const r = db.roundRobinRounds[where.id];
        if (!r) return null;
        if (!include) return { ...r };
        return {
          ...r,
          ...(include.stage
            ? { stage: hydrateStage(db.stages[r.stageId], include.stage.include) }
            : {}),
          ...(include.matches
            ? {
                matches: Object.values(db.bracketMatches).filter(
                  (m: any) => m.roundRobinRoundId === r.id,
                ),
              }
            : {}),
        };
      },
      create: async ({ data }: any) => {
        const id = data.id || randomUUID();
        const rec = { id, status: RoundRobinRoundStatus.PENDING, ...data };
        db.roundRobinRounds[id] = rec;
        return rec;
      },
      update: async ({ where, data }: any) => {
        const rec = db.roundRobinRounds[where.id];
        Object.assign(rec, data);
        return rec;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const rec of Object.values(db.roundRobinRounds) as any[]) {
          if ((!where?.stageId || rec.stageId === where.stageId) && (!where?.id || rec.id === where.id)) {
            Object.assign(rec, data);
            count++;
          }
        }
        return { count };
      },
    },
    roundRobinStanding: {
      upsert: async ({ where, create, update }: any) => {
        const key = where.stageId_registrationId;
        const existing = Object.values(db.roundRobinStandings).find(
          (s: any) => s.stageId === key.stageId && s.registrationId === key.registrationId,
        ) as any;
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const id = randomUUID();
        const rec = { id, ...create };
        db.roundRobinStandings[id] = rec;
        return rec;
      },
      findMany: async ({ where, orderBy }: any) => {
        let rows = Object.values(db.roundRobinStandings).filter((s: any) => {
          if (where?.stageId && s.stageId !== where.stageId) return false;
          return true;
        });
        if (orderBy?.some?.((o: any) => o.currentRank === 'asc') || orderBy?.currentRank === 'asc') {
          rows = [...rows].sort((a: any, b: any) => a.currentRank - b.currentRank);
        }
        return rows.map((s: any) => {
          const reg = db.registrations[s.registrationId];
          return {
            ...s,
            registration: reg
              ? { ...reg, playerProfile: db.playerProfiles[reg.playerProfileId] || null }
              : null,
          };
        });
      },
    },
    bracketMatch: {
      createMany: async ({ data }: any) => {
        for (const m of data) {
          db.bracketMatches[m.id] = { ...m };
        }
        return { count: data.length };
      },
      findUnique: async ({ where, include }: any) =>
        hydrateMatch(db.bracketMatches[where.id] || null, include),
      findFirst: async ({ where, include }: any) => {
        const found = Object.values(db.bracketMatches).find((m: any) => {
          if (where?.stageId && m.stageId !== where.stageId) return false;
          if (where?.roundRobinRoundId && m.roundRobinRoundId !== where.roundRobinRoundId) return false;
          return true;
        });
        return hydrateMatch(found || null, include);
      },
      findMany: async ({ where }: any) =>
        Object.values(db.bracketMatches).filter((m: any) => {
          if (where?.OR && !matchOrClause(m, where.OR)) return false;
          if (where?.groupId !== undefined && (m.groupId ?? null) !== (where.groupId ?? null)) {
            return false;
          }
          if (where?.status?.in && !where.status.in.includes(m.status)) return false;
          if (where?.stageId && m.stageId !== where.stageId) return false;
          return true;
        }),
      update: async ({ where, data, include }: any) => {
        const existing = db.bracketMatches[where.id];
        if (!existing) throw new Error(`Match ${where.id} not found`);
        Object.assign(existing, data);
        return hydrateMatch(existing, include);
      },
    },
    matchScoreSubmission: { findFirst: async () => null },
    matchDispute: { findFirst: async () => null },
  };

  return { db, prisma };
}

function seedPlayers(db: InMemoryDb, tournamentId: string, count = 4) {
  const regIds: string[] = [];
  for (let i = 1; i <= count; i++) {
    const ppId = `${tournamentId}-pp-${i}`;
    const regId = `${tournamentId}-reg-${i}`;
    db.playerProfiles[ppId] = {
      id: ppId,
      userId: `user-${i}`,
      displayName: `Player ${i}`,
    };
    db.registrations[regId] = {
      id: regId,
      tournamentId,
      playerProfileId: ppId,
      status: RegistrationStatus.APPROVED,
      seed: i,
    };
    regIds.push(regId);
  }
  return regIds;
}

async function playAllWithDatasetA(
  db: InMemoryDb,
  matchCompletionService: MatchCompletionService,
  stageId: string,
  tournamentId: string,
) {
  // Dataset A creates a 2-way tie on 4 points between Player 2 and Player 3:
  // - P1: 6 pts (beats P2 1-0, beats P4 1-0, lost P3 0-6)
  // - P2: 4 pts, beat P3 (2-1) => H2H favors P2; ScoreDiff = 0, PF = 3
  // - P3: 4 pts, lost to P2 => H2H loses; ScoreDiff = +5, PF = 9
  // - P4: 2 pts (drawn with P2 1-1 & P3 2-2)
  const results: Array<[number, number, number, number]> = [
    [1, 2, 1, 0],
    [1, 4, 1, 0],
    [3, 1, 6, 0],
    [2, 3, 2, 1],
    [2, 4, 1, 1],
    [3, 4, 2, 2],
  ];
  const ms = Object.values(db.bracketMatches).filter((m: any) => m.stageId === stageId);
  assert.equal(ms.length, 6, '4-player Round Robin should have 6 matches');

  for (const [a, b, scA, scB] of results) {
    const regA = `${tournamentId}-reg-${a}`;
    const regB = `${tournamentId}-reg-${b}`;
    const m = ms.find(
      (x: any) =>
        (x.playerOneRegistrationId === regA && x.playerTwoRegistrationId === regB) ||
        (x.playerOneRegistrationId === regB && x.playerTwoRegistrationId === regA),
    );
    assert(m, `Match P${a} vs P${b} should exist`);
    const p1IsA = m.playerOneRegistrationId === regA;
    const s1 = p1IsA ? scA : scB;
    const s2 = p1IsA ? scB : scA;
    const w = s1 > s2 ? 'A' : s2 > s1 ? 'B' : 'draw';
    await matchCompletionService.completeMatch(m.id, s1, s2, 'user-org-1', w);
  }
}

async function runTests() {
  console.log('====================================================================');
  console.log('SINGLE-STAGE ROUND ROBIN COMPATIBILITY VERIFICATION SUITE');
  console.log('====================================================================');

  const pipe = createMainValidationPipe();

  // -------------------------------------------------------------------------
  // 1. DTO Validation for top-level stageOptions on CreateTournamentDto & UpdateTournamentDto
  // -------------------------------------------------------------------------
  console.log('\n[Test 1] Top-level stageOptions validation reuses StageOptionsDto & StageOptionsValidator');
  {
    const ordered = ['SCORE_DIFFERENCE', 'HEAD_TO_HEAD', 'BUCHHOLZ', 'WINS'];
    const createdDto = (await pipe.transform(
      {
        name: 'Single Stage RR Create',
        gameTitle: 'Chess',
        format: TournamentFormat.ROUND_ROBIN,
        visibility: TournamentVisibility.PUBLIC,
        type: TournamentType.SOLO,
        settings: { minParticipants: 2, maxParticipants: 16 },
        stageOptions: { tiebreakers: [...ordered], thirdPlaceMatch: false },
      },
      { type: 'body', metatype: CreateTournamentDto },
    )) as CreateTournamentDto;
    assert.deepEqual(createdDto.stageOptions?.tiebreakers, ordered);
    assert.equal(createdDto.stageOptions?.thirdPlaceMatch, false);

    const emptyCreatedDto = (await pipe.transform(
      {
        name: 'Points-Only Single RR',
        gameTitle: 'Chess',
        format: TournamentFormat.ROUND_ROBIN,
        settings: { minParticipants: 2, maxParticipants: 16 },
        stageOptions: { tiebreakers: [] },
      },
      { type: 'body', metatype: CreateTournamentDto },
    )) as CreateTournamentDto;
    assert.deepEqual(emptyCreatedDto.stageOptions?.tiebreakers, []);

    const updatedDto = (await pipe.transform(
      {
        stageOptions: { tiebreakers: ['WIN_PERCENTAGE', 'SONNEBORN_BERGER'] },
      },
      { type: 'body', metatype: UpdateTournamentDto },
    )) as UpdateTournamentDto;
    assert.deepEqual(updatedDto.stageOptions?.tiebreakers, [
      'WIN_PERCENTAGE',
      'SONNEBORN_BERGER',
    ]);

    const emptyUpdatedDto = (await pipe.transform(
      { stageOptions: { tiebreakers: [] } },
      { type: 'body', metatype: UpdateTournamentDto },
    )) as UpdateTournamentDto;
    assert.deepEqual(emptyUpdatedDto.stageOptions?.tiebreakers, []);

    await expectBadRequest(
      pipe,
      {
        name: 'Bad Tiebreaker',
        gameTitle: 'Chess',
        format: TournamentFormat.ROUND_ROBIN,
        settings: { minParticipants: 2, maxParticipants: 8 },
        stageOptions: { tiebreakers: ['INVALID_CRITERION'] },
      },
      CreateTournamentDto,
      'Create top-level stageOptions rejects invalid tiebreaker',
    );
    await expectBadRequest(
      pipe,
      { stageOptions: { tiebreakers: ['WINS', 'WINS'] } },
      UpdateTournamentDto,
      'Update top-level stageOptions rejects duplicate tiebreakers',
    );
    await expectBadRequest(
      pipe,
      { stageOptions: { tiebreakers: 'HEAD_TO_HEAD' } },
      UpdateTournamentDto,
      'Update top-level stageOptions rejects non-array tiebreakers',
    );
    await expectBadRequest(
      pipe,
      { stageOptions: 'not-an-object' },
      UpdateTournamentDto,
      'Update top-level stageOptions rejects non-object',
    );
  }
  console.log('  ✓ Top-level stageOptions validated cleanly via existing StageOptionsDto & StageOptionsValidator');

  // Wire services
  const { db, prisma } = createPrismaMock();
  const cache = {
    wrap: async (_k: string, _ttl: number, fn: () => Promise<any>) => fn(),
    delPattern: async () => {},
    invalidateTournament: async () => {},
    invalidateStage: async () => {},
    invalidateTournamentSummary: async () => {},
  } as unknown as CacheService;
  const auditLogs = { recordLog: async () => {} } as any;
  const notifications = { sendToUser: async () => {}, notify: async () => {} } as any;
  const webhooks = { trigger: async () => {} } as any;
  const configService = { get: (_k: string, d?: any) => d } as any;

  const tieBreakerService = new RoundRobinTieBreakerService();
  const validationService = new RoundRobinValidationService(prisma);
  const standingsService = new RoundRobinStandingsService(
    prisma,
    validationService,
    tieBreakerService,
    cache,
    configService,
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
    fixtureService,
    standingsService,
    bracketsService,
    auditLogs,
    webhooks,
    cache,
    configService,
    undefined,
    tieBreakerService,
  );

  // -------------------------------------------------------------------------
  // 2. Single-stage RR CREATE without stages[] + ordered tiebreakers -> reload + runtime
  // -------------------------------------------------------------------------
  console.log('\n[Test 2] Single-stage RR create without stages[] + ordered tiebreakers persists & executes');
  {
    const ordered = ['SCORE_DIFFERENCE', 'HEAD_TO_HEAD', 'BUCHHOLZ'];
    const created = await tournamentsService.create('user-org-1', {
      name: 'Single RR Ordered',
      gameTitle: 'Chess',
      format: TournamentFormat.ROUND_ROBIN,
      settings: { minParticipants: 2, maxParticipants: 8 },
      stageOptions: { tiebreakers: ordered, customFlag: true },
      ruleSet: {
        matchFormat: MatchFormat.BO2,
        allowDraws: true,
        roundRobinType: 'SINGLE',
        rrWinPoints: 3,
        rrDrawPoints: 1,
        rrLossPoints: 0,
      },
    } as any);

    assert.equal(created.stages.length, 1, 'Single TournamentStage record persisted');
    assert.equal(created.stages[0].configStatus, StageConfigStatus.CONFIGURED);
    assert.equal(created.currentStageId, created.stages[0].id);
    assert.deepEqual(created.stages[0].stageOptions, {
      tiebreakers: ordered,
      customFlag: true,
    });
    assert.deepEqual(created.stageOptions, { tiebreakers: ordered, customFlag: true });

    const reloaded = await tournamentsService.findOne(created.id, 'user-org-1');
    assert.deepEqual(reloaded.stages[0].stageOptions.tiebreakers, ordered);
    assert.deepEqual(reloaded.stageOptions.tiebreakers, ordered);

    seedPlayers(db, created.id, 4);
    db.tournaments[created.id].status = TournamentStatus.LIVE;
    const init = await rrRoundService.initializeStage(created.id, 'user-org-1');
    assert.equal(init.stageId, created.stages[0].id);

    await playAllWithDatasetA(db, matchCompletionService, init.stageId, created.id);
    const standings = await standingsService.getStandings(created.id);
    // SCORE_DIFFERENCE is configured BEFORE HEAD_TO_HEAD => P3 (+5) beats P2 (0)
    assert.equal(standings[0].registrationId, `${created.id}-reg-1`);
    assert.equal(standings[1].registrationId, `${created.id}-reg-3`);
    assert.equal(standings[2].registrationId, `${created.id}-reg-2`);
  }
  console.log('  ✓ Single-stage RR persisted ordered tiebreakers on TournamentStage, survived reload, and ranked by SCORE_DIFFERENCE first');

  // -------------------------------------------------------------------------
  // 3. Single-stage RR CREATE with explicit [] (points-only) -> update -> reload -> runtime
  // -------------------------------------------------------------------------
  console.log('\n[Test 3] Single-stage RR create with explicit [] points-only & update/reload preservation');
  {
    const created = await tournamentsService.create('user-org-1', {
      name: 'Single RR Points Only',
      gameTitle: 'Chess',
      format: TournamentFormat.ROUND_ROBIN,
      settings: { minParticipants: 2, maxParticipants: 8 },
      stageOptions: { tiebreakers: [] },
      ruleSet: {
        matchFormat: MatchFormat.BO2,
        allowDraws: true,
        roundRobinType: 'SINGLE',
        tiebreakMethod: TiebreakMethod.HEAD_TO_HEAD, // explicit [] overrides legacy default
      },
    } as any);

    assert.equal(created.stages.length, 1);
    assert.deepEqual(created.stages[0].stageOptions, { tiebreakers: [] });

    // Update via top-level stageOptions -> ordered list
    const updated1 = await tournamentsService.update(created.id, 'user-org-1', {
      stageOptions: { tiebreakers: ['HEAD_TO_HEAD', 'POINTS_FOR'] },
    } as any);
    assert.deepEqual(updated1.stages[0].stageOptions, {
      tiebreakers: ['HEAD_TO_HEAD', 'POINTS_FOR'],
    });
    assert.deepEqual(updated1.stageOptions, {
      tiebreakers: ['HEAD_TO_HEAD', 'POINTS_FOR'],
    });

    // Update back to explicit [] -> must stay [] (not replaced by default!)
    const updated2 = await tournamentsService.update(created.id, 'user-org-1', {
      stageOptions: { tiebreakers: [] },
    } as any);
    assert.deepEqual(updated2.stages[0].stageOptions, { tiebreakers: [] });
    assert.deepEqual(updated2.stageOptions, { tiebreakers: [] });

    const reloaded = await tournamentsService.findOne(created.id, 'user-org-1');
    assert.deepEqual(reloaded.stages[0].stageOptions, { tiebreakers: [] });
    assert.deepEqual(reloaded.stageOptions, { tiebreakers: [] });

    seedPlayers(db, created.id, 4);
    // Reverse seeds so display fallback favors reg-3 ONLY if H2H was NOT applied!
    // Under H2H, reg-2 beat reg-3 so reg-2 would be 2nd regardless of seed.
    // Making reg-3 seed 1 and reg-2 seed 2 proves points-only did NOT apply H2H!
    db.registrations[`${created.id}-reg-3`].seed = 1;
    db.registrations[`${created.id}-reg-2`].seed = 2;

    db.tournaments[created.id].status = TournamentStatus.LIVE;
    const init = await rrRoundService.initializeStage(created.id, 'user-org-1');
    await playAllWithDatasetA(db, matchCompletionService, init.stageId, created.id);

    const standings = await standingsService.getStandings(created.id);
    // Points-only: P2 (seed 2) and P3 (seed 1) tie on 4 pts -> neither H2H nor SD applied -> display seed picks P3!
    assert.equal(standings[1].registrationId, `${created.id}-reg-3`);
    assert.equal(standings[2].registrationId, `${created.id}-reg-2`);

    // Also verify locked single-stage RR rejects top-level stageOptions modification with ConflictException
    let lockErr: any = null;
    try {
      await tournamentsService.update(created.id, 'user-org-1', {
        stageOptions: { tiebreakers: ['WINS'] },
      } as any);
    } catch (e) {
      lockErr = e;
    }
    assert(lockErr instanceof ConflictException, 'Locked single-stage RR rejects top-level stageOptions change');
  }
  console.log('  ✓ Explicit [] preserved through create/update/reload & enforced points-only ranking; locked stage protected');

  // -------------------------------------------------------------------------
  // 4. Lazy stage creation on existing/legacy single-stage RR sets CONFIGURED
  // -------------------------------------------------------------------------
  console.log('\n[Test 4] Lazy creation via getOrCreateRoundRobinStage() & initializeStage() marks stage CONFIGURED');
  {
    // Case 4a: Legacy single-stage RR created without stages[] and without stageOptions
    const legacy = await tournamentsService.create('user-org-1', {
      name: 'Legacy Single RR',
      gameTitle: 'Chess',
      format: TournamentFormat.ROUND_ROBIN,
      settings: { minParticipants: 2, maxParticipants: 8 },
      ruleSet: {
        matchFormat: MatchFormat.BO2,
        allowDraws: true,
        roundRobinType: 'SINGLE',
        tiebreakMethod: TiebreakMethod.HEAD_TO_HEAD,
      },
    } as any);

    assert.equal(legacy.stages.length, 0, 'Legacy create without stages[] or stageOptions starts with 0 stage rows');
    seedPlayers(db, legacy.id, 4);
    db.tournaments[legacy.id].status = TournamentStatus.LIVE;

    // Directly test initializeStage() against Prisma mock whose schema defaults configStatus to PENDING_CONFIG!
    const init = await rrRoundService.initializeStage(legacy.id, 'user-org-1');
    assert(init.stageId, 'Stage was lazily created and initialized');
    assert.equal(init.totalRounds, 3);
    assert.equal(
      db.stages[init.stageId].configStatus,
      StageConfigStatus.CONFIGURED,
      'Lazily created stage MUST be explicitly marked CONFIGURED',
    );
    assert.equal(
      db.stages[init.stageId].participantSource,
      StageParticipantSource.REGISTRATION_POOL,
    );

    // Complete matches and verify legacy tiebreakMethod (HEAD_TO_HEAD) still works!
    db.registrations[`${legacy.id}-reg-3`].seed = 1;
    db.registrations[`${legacy.id}-reg-2`].seed = 2;
    await playAllWithDatasetA(db, matchCompletionService, init.stageId, legacy.id);
    const standings = await standingsService.getStandings(legacy.id);
    // H2H favors P2 over P3 even though P3 has better seed & SD
    assert.equal(standings[1].registrationId, `${legacy.id}-reg-2`);
    assert.equal(standings[2].registrationId, `${legacy.id}-reg-3`);

    // Case 4b: Updating a legacy single-stage RR (0 stages initially) with top-level stageOptions before init
    const legacyThenUpdated = await tournamentsService.create('user-org-1', {
      name: 'Legacy Updated Before Init',
      gameTitle: 'Chess',
      format: TournamentFormat.ROUND_ROBIN,
      settings: { minParticipants: 2, maxParticipants: 8 },
      ruleSet: {
        matchFormat: MatchFormat.BO1,
        roundRobinType: 'SINGLE',
      },
    } as any);
    assert.equal(legacyThenUpdated.stages.length, 0);
    const afterUpdate = await tournamentsService.update(legacyThenUpdated.id, 'user-org-1', {
      stageOptions: { tiebreakers: ['BUCHHOLZ', 'WINS'] },
    } as any);
    assert.equal(afterUpdate.stages.length, 1);
    assert.equal(afterUpdate.stages[0].configStatus, StageConfigStatus.CONFIGURED);
    assert.deepEqual(afterUpdate.stages[0].stageOptions, {
      tiebreakers: ['BUCHHOLZ', 'WINS'],
    });
    assert.equal(afterUpdate.currentStageId, afterUpdate.stages[0].id);

    // Case 4c: Invalid / incomplete tournament missing roundRobinType must NOT lazily mark CONFIGURED
    const badTid = randomUUID();
    db.tournaments[badTid] = {
      id: badTid,
      name: 'Incomplete RR',
      gameTitle: 'Chess',
      format: TournamentFormat.ROUND_ROBIN,
      status: TournamentStatus.DRAFT,
      organizerProfileId: 'org-1',
    };
    db.ruleSets[randomUUID()] = {
      id: randomUUID(),
      tournamentId: badTid,
      roundRobinType: null,
    };
    const lazyBadStage = await fixtureService.getOrCreateRoundRobinStage(badTid);
    assert.equal(lazyBadStage.configStatus, StageConfigStatus.PENDING_CONFIG);
  }
  console.log('  ✓ Lazy stage creation marks valid ready single-stage RR CONFIGURED, preserves legacy tiebreakMethod, and handles update-before-init');

  // -------------------------------------------------------------------------
  // 5. Multi-stage stageOptions remain independent (never overwritten by top-level stageOptions)
  // -------------------------------------------------------------------------
  console.log('\n[Test 5] Multi-stage stageOptions remain independent on create & update');
  {
    const multi = await tournamentsService.create('user-org-1', {
      name: 'Multi Stage Protected',
      gameTitle: 'Chess',
      format: TournamentFormat.MULTI_STAGE,
      settings: { minParticipants: 2, maxParticipants: 16 },
      stageOptions: { tiebreakers: ['BUCHHOLZ'] }, // must NOT overwrite stage-specific settings
      stages: [
        {
          name: 'Stage 1 RR',
          order: 1,
          format: TournamentFormat.ROUND_ROBIN,
          stageOptions: { tiebreakers: ['HEAD_TO_HEAD'] },
          ruleSet: { matchFormat: MatchFormat.BO2, allowDraws: true, roundRobinType: 'SINGLE' },
        },
        {
          name: 'Stage 2 RR',
          order: 2,
          format: TournamentFormat.ROUND_ROBIN,
          stageOptions: { tiebreakers: ['SCORE_DIFFERENCE', 'POINTS_FOR'] },
          ruleSet: { matchFormat: MatchFormat.BO2, allowDraws: true, roundRobinType: 'SINGLE' },
        },
      ],
    } as any);

    assert.equal(multi.stages.length, 2);
    assert.deepEqual(multi.stages[0].stageOptions, { tiebreakers: ['HEAD_TO_HEAD'] });
    assert.deepEqual(multi.stages[1].stageOptions, {
      tiebreakers: ['SCORE_DIFFERENCE', 'POINTS_FOR'],
    });
    assert.equal((multi as any).stageOptions, undefined);

    const multiUpdated = await tournamentsService.update(multi.id, 'user-org-1', {
      name: 'Multi Stage Renamed',
      stageOptions: { tiebreakers: ['WINS'] },
    } as any);

    assert.equal(multiUpdated.name, 'Multi Stage Renamed');
    assert.deepEqual(multiUpdated.stages[0].stageOptions, { tiebreakers: ['HEAD_TO_HEAD'] });
    assert.deepEqual(multiUpdated.stages[1].stageOptions, {
      tiebreakers: ['SCORE_DIFFERENCE', 'POINTS_FOR'],
    });
  }
  console.log('  ✓ Multi-stage stageOptions remain isolated and untouched by top-level stageOptions');

  console.log('\n====================================================================');
  console.log('ALL SINGLE-STAGE ROUND ROBIN COMPATIBILITY TESTS PASSED!');
  console.log('====================================================================');
}

runTests().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});
