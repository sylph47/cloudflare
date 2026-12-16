import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ConflictException, BadRequestException } from '@nestjs/common';
import {
  TournamentFormat,
  TournamentStatus,
  TournamentType,
  TournamentVisibility,
  MatchFormat,
  StageConfigStatus,
  StageParticipantSource,
  StageQualificationRule,
  StageSeedingOption,
  SeedingMethod,
  Role,
} from '@prisma/client';
import { TournamentsService } from '../src/modules/tournaments/tournaments.service';
import { RoundRobinFixtureService } from '../src/modules/round-robin/round-robin-fixture.service';
import { RoundRobinValidationService } from '../src/modules/round-robin/round-robin-validation.service';
import { RoundRobinStandingsService } from '../src/modules/round-robin/round-robin-standings.service';
import { RoundRobinTieBreakerService } from '../src/modules/round-robin/round-robin-tiebreaker.service';
import { BracketsService } from '../src/modules/brackets/brackets.service';

interface InMemoryDb {
  organizers: Record<string, any>;
  tournaments: Record<string, any>;
  settings: Record<string, any>;
  ruleSets: Record<string, any>;
  metadata: Record<string, any>;
  stages: Record<string, any>;
  stageRuleSets: Record<string, any>;
  brackets: Record<string, any>;
  groups: Record<string, any>;
  matches: Record<string, any>;
  roundRobinRounds: Record<string, any>;
  swissRounds: Record<string, any>;
  pairingHistories: Record<string, any>;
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
    brackets: {},
    groups: {},
    matches: {},
    roundRobinRounds: {},
    swissRounds: {},
    pairingHistories: {},
  };

  const hydrateStage = (st: any, include: any) => {
    const out: any = { ...st };
    if (include?.ruleSet) {
      out.ruleSet =
        Object.values(db.stageRuleSets).find((rs: any) => rs.stageId === st.id) || null;
    }
    if (include?.bracket) {
      out.bracket =
        Object.values(db.brackets).find((b: any) => b.stageId === st.id) || null;
    }
    if (include?._count?.select) {
      out._count = {
        groups: Object.values(db.groups).filter((g: any) => g.stageId === st.id).length,
        matches: Object.values(db.matches).filter((m: any) => m.stageId === st.id).length,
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

  const hydrateTournament = (t: any, include: any) => {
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
          matches: Object.values(db.matches).filter((m: any) => m.bracketId === b.id),
        }));
    }
    if (include?.registrations) {
      out.registrations = [];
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
    $transaction: async (cb: (tx: any) => Promise<any>) => {
      const snapshot = structuredClone(db);
      try {
        return await cb(prisma);
      } catch (err) {
        Object.assign(db, snapshot);
        throw err;
      }
    },
    organizerProfile: {
      findUnique: async ({ where }: any) =>
        Object.values(db.organizers).find((o: any) => o.userId === where.userId || o.id === where.id) || null,
    },
    tournament: {
      findUnique: async ({ where, include }: any) => {
        const found = Object.values(db.tournaments).find((t: any) => {
          if (where?.OR) {
            return where.OR.some((c: any) => (c.id && t.id === c.id) || (c.slug && t.slug === c.slug));
          }
          if (where?.id) return t.id === where.id;
          if (where?.slug) return t.slug === where.slug;
          return false;
        });
        return hydrateTournament(found, include);
      },
      create: async ({ data, include }: any) => {
        const id = data.id || `tour-${randomUUID()}`;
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
        if (Array.isArray(data.stages?.create)) {
          for (const st of data.stages.create) {
            const stageId = `stage-${randomUUID()}`;
            const row: any = { ...st, id: stageId, tournamentId: id };
            delete row.ruleSet;
            db.stages[stageId] = row;
            if (st.ruleSet?.create) {
              const srsId = `srs-${randomUUID()}`;
              db.stageRuleSets[srsId] = { id: srsId, stageId, ...st.ruleSet.create };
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

        if (data.metadata?.upsert) {
          const existingMeta = Object.values(db.metadata).find(
            (m: any) => m.tournamentId === t.id,
          );
          if (existingMeta) {
            for (const [k, v] of Object.entries(data.metadata.upsert.update || {})) {
              if (v !== undefined) existingMeta[k] = v;
            }
          } else {
            const mdId = `meta-${randomUUID()}`;
            db.metadata[mdId] = {
              id: mdId,
              tournamentId: t.id,
              ...(data.metadata.upsert.create || {}),
            };
          }
        }
        return hydrateTournament(t, include);
      },
    },
    tournamentMetadata: {
      findUnique: async ({ where }: any) =>
        Object.values(db.metadata).find((m: any) => m.tournamentId === where.tournamentId) || null,
    },
    tournamentSettings: {
      findUnique: async ({ where }: any) =>
        Object.values(db.settings).find((s: any) => s.tournamentId === where.tournamentId) || null,
    },
    tournamentStage: {
      findFirst: async ({ where, include }: any) => {
        const found = Object.values(db.stages).find((s: any) => {
          if (where?.id && s.id !== where.id) return false;
          if (where?.tournamentId && s.tournamentId !== where.tournamentId) return false;
          return true;
        });
        return found ? hydrateStage(found, include) : null;
      },
      findMany: async ({ where, include }: any) => {
        return Object.values(db.stages)
          .filter((s: any) => !where?.tournamentId || s.tournamentId === where.tournamentId)
          .sort((a: any, b: any) => a.order - b.order)
          .map((s: any) => hydrateStage(s, include));
      },
      create: async ({ data, include }: any) => {
        const id = `stage-${randomUUID()}`;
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
      delete: async ({ where }: any) => {
        delete db.stages[where.id];
        return { id: where.id };
      },
    },
    tournamentStageRuleSet: {
      upsert: async ({ where, create, update }: any) => {
        const existing = Object.values(db.stageRuleSets).find(
          (rs: any) => rs.stageId === where.stageId,
        );
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const id = `srs-${randomUUID()}`;
        const created = { id, ...create };
        db.stageRuleSets[id] = created;
        return created;
      },
      delete: async ({ where }: any) => {
        for (const [k, rs] of Object.entries(db.stageRuleSets)) {
          if (rs.stageId === where.stageId) delete db.stageRuleSets[k];
        }
        return { stageId: where.stageId };
      },
    },
    bracket: {
      updateMany: async () => ({ count: 0 }),
    },
    user: {
      findUnique: async ({ where }: any) => ({ id: where.id, role: Role.ORGANIZER }),
    },
  };

  return { db, prisma };
}

async function expectConflict(fn: () => Promise<any>, expectedSubstring: string, label: string) {
  let caught: any = null;
  try {
    await fn();
  } catch (err) {
    caught = err;
  }
  assert(caught, `${label}: expected ConflictException, but update succeeded`);
  assert(
    caught instanceof ConflictException || caught?.status === 409,
    `${label}: expected ConflictException (409), got ${caught?.constructor?.name}: ${caught?.message}`,
  );
  assert(
    caught.message.includes(expectedSubstring),
    `${label}: expected message to include "${expectedSubstring}", got "${caught.message}"`,
  );
}

async function runTests() {
  console.log('====================================================================');
  console.log('LOCKED-STAGE UPDATE INTEGRITY & PARTIAL PRESERVATION TESTS');
  console.log('====================================================================');

  const { db, prisma } = createPrismaMock();
  const mockAudit: any = { recordLog: async () => {} };
  const mockWebhooks: any = { trigger: async () => {} };
  const mockCache: any = {
    del: async () => {},
    delPattern: async () => {},
    invalidateTournament: async () => {},
    wrap: async (_k: string, _ttl: number, fn: () => Promise<any>) => fn(),
  };
  const mockConfig: any = { get: () => undefined };
  const rrTieBreaker = new RoundRobinTieBreakerService();
  const rrValidation = new RoundRobinValidationService(prisma);
  const rrStandings = new RoundRobinStandingsService(prisma, rrValidation, rrTieBreaker, mockCache, mockConfig);
  const rrFixture = new RoundRobinFixtureService();
  const bracketsService = new BracketsService(prisma, mockCache, mockConfig);

  const service = new TournamentsService(
    prisma,
    rrFixture,
    rrStandings,
    bracketsService,
    mockAudit,
    mockWebhooks,
    mockCache,
    mockConfig,
  );

  // Create a 3-stage tournament:
  // Stage 1: Round Robin (will be LOCKED via generated roundRobinRound & LIVE status)
  // Stage 2: Round Robin (UNLOCKED, independent tiebreakers)
  // Stage 3: Single Elimination (UNLOCKED)
  const created = await service.create('user-org-1', {
    name: 'Stage Integrity Cup',
    gameTitle: 'Valorant',
    format: TournamentFormat.MULTI_STAGE,
    type: TournamentType.SOLO,
    visibility: TournamentVisibility.PUBLIC,
    stages: [
      {
        name: 'League Stage',
        order: 1,
        format: TournamentFormat.ROUND_ROBIN,
        participantSource: 'REGISTRATION_POOL',
        qualificationRule: 'TOP_OVERALL',
        qualificationCount: 4,
        seedingOption: 'PRESERVE',
        stageOptions: { tiebreakers: ['HEAD_TO_HEAD', 'SCORE_DIFFERENCE'] },
        ruleSet: { matchFormat: MatchFormat.BO1, rrWinPoints: 3, seedingMethod: SeedingMethod.RANDOM },
      },
      {
        name: 'Top Cut League',
        order: 2,
        format: TournamentFormat.ROUND_ROBIN,
        participantSource: 'PREVIOUS_STAGE',
        qualificationRule: 'TOP_OVERALL',
        qualificationCount: 2,
        seedingOption: 'PRESERVE',
        stageOptions: { tiebreakers: ['POINTS_FOR'] },
        ruleSet: { matchFormat: MatchFormat.BO3, rrWinPoints: 3 },
      },
      {
        name: 'Grand Finals',
        order: 3,
        format: TournamentFormat.SINGLE_ELIMINATION,
        participantSource: 'PREVIOUS_STAGE',
        ruleSet: { matchFormat: MatchFormat.BO5 },
      },
    ],
  } as any);

  const s1 = created.stages[0];
  const s2 = created.stages[1];
  const s3 = created.stages[2];
  const initialS1Snapshot = structuredClone(db.stages[s1.id]);
  const initialS1RuleSetSnapshot = structuredClone(
    Object.values(db.stageRuleSets).find((rs: any) => rs.stageId === s1.id),
  );

  // Lock Stage 1 (started / matches & rounds generated)
  db.stages[s1.id].status = TournamentStatus.LIVE;
  db.roundRobinRounds['rr-r1'] = { id: 'rr-r1', stageId: s1.id, roundNumber: 1 };
  const lockedS1Snapshot = structuredClone(db.stages[s1.id]);

  // Seed initial metadata.rules so we can assert metadata never gets overwritten by rejected/unpersisted values
  const metaRow = Object.values(db.metadata).find((m: any) => m.tournamentId === created.id);
  assert(metaRow, 'Initial metadata row should exist');
  const initialMetadataRulesStr = JSON.stringify({
    text: 'Official Rules',
    useBO5GrandFinal: false,
    stagesConfig: [
      { id: s1.id, name: 'League Stage', order: 1, stageOptions: { tiebreakers: ['HEAD_TO_HEAD', 'SCORE_DIFFERENCE'] } },
      { id: s2.id, name: 'Top Cut League', order: 2, stageOptions: { tiebreakers: ['POINTS_FOR'] } },
      { id: s3.id, name: 'Grand Finals', order: 3 },
    ],
  });
  metaRow.rules = initialMetadataRulesStr;

  console.log('\n[Test 1] Locked stage rejects updates across stageOptions, name, qualification, format, order, rules');
  await expectConflict(
    () =>
      service.update(created.id, 'user-org-1', {
        stages: [{ id: s1.id, stageOptions: { tiebreakers: ['WINS'] } }],
        metadata: {
          rules: JSON.stringify({
            text: 'Official Rules',
            stagesConfig: [{ id: s1.id, name: 'League Stage', stageOptions: { tiebreakers: ['WINS'] } }],
          }),
        },
      } as any),
    'stageOptions',
    'Reject locked stageOptions change',
  );
  // Assert metadata & DB remained unchanged after rejection
  assert.equal(metaRow.rules, initialMetadataRulesStr, 'Metadata rules remained untouched after locked stageOptions rejection');
  assert.deepEqual(db.stages[s1.id].stageOptions, lockedS1Snapshot.stageOptions, 'Persisted stageOptions untouched after rejection');

  await expectConflict(
    () => service.update(created.id, 'user-org-1', { stages: [{ id: s1.id, options: { tiebreakers: ['BUCHHOLZ'] } }] } as any),
    'stageOptions',
    'Reject locked options alias change',
  );
  await expectConflict(
    () => service.update(created.id, 'user-org-1', { stages: [{ id: s1.id, name: 'Renamed Locked Stage' }] } as any),
    'name',
    'Reject locked name change',
  );
  await expectConflict(
    () => service.update(created.id, 'user-org-1', { stages: [{ id: s1.id, qualificationCount: 8 }] } as any),
    'qualificationCount',
    'Reject locked qualificationCount change',
  );
  await expectConflict(
    () => service.update(created.id, 'user-org-1', { stages: [{ id: s1.id, qualificationRule: StageQualificationRule.TOP_PER_GROUP }] } as any),
    'qualificationRule',
    'Reject locked qualificationRule change',
  );
  await expectConflict(
    () => service.update(created.id, 'user-org-1', { stages: [{ id: s1.id, qualifiersPerGroup: 2 }] } as any),
    'qualifiersPerGroup',
    'Reject locked qualifiersPerGroup change',
  );
  await expectConflict(
    () => service.update(created.id, 'user-org-1', { stages: [{ id: s1.id, participantSource: 'MANUAL' }] } as any),
    'participantSource',
    'Reject locked participantSource change',
  );
  await expectConflict(
    () => service.update(created.id, 'user-org-1', { stages: [{ id: s1.id, seedingOption: StageSeedingOption.RESEED }] } as any),
    'seedingOption',
    'Reject locked seedingOption change',
  );
  await expectConflict(
    () => service.update(created.id, 'user-org-1', { stages: [{ id: s1.id, format: TournamentFormat.SWISS }] } as any),
    'format',
    'Reject locked format change',
  );
  await expectConflict(
    () => service.update(created.id, 'user-org-1', { stages: [{ id: s1.id, order: 2 }, { id: s2.id, order: 1 }] } as any),
    'order',
    'Reject locked order change',
  );
  await expectConflict(
    () => service.update(created.id, 'user-org-1', { stages: [{ id: s1.id, ruleSet: { matchFormat: MatchFormat.BO3 } }] } as any),
    'ruleSet',
    'Reject locked ruleSet change',
  );

  // Combined update: unlocked s2 changed FIRST, locked s1 changed SECOND -> entire update rejected, s2 NOT mutated!
  await expectConflict(
    () =>
      service.update(created.id, 'user-org-1', {
        stages: [
          { id: s2.id, name: 'Should Not Persist', stageOptions: { tiebreakers: ['BUCHHOLZ'] } },
          { id: s1.id, qualificationCount: 6 },
        ],
      } as any),
    'qualificationCount',
    'Combined update rejects if any locked stage fails validation',
  );
  assert.equal(db.stages[s2.id].name, 'Top Cut League', 'Unlocked Stage 2 was NOT mutated when locked Stage 1 failed');
  assert.deepEqual(db.stages[s2.id].stageOptions, { tiebreakers: ['POINTS_FOR'] }, 'Unlocked Stage 2 stageOptions untouched after rollback');
  assert.deepEqual(
    Object.values(db.stageRuleSets).find((rs: any) => rs.stageId === s1.id),
    initialS1RuleSetSnapshot,
    'Stage 1 ruleSet completely untouched',
  );
  assert.equal(initialS1Snapshot.name, db.stages[s1.id].name, 'Stage 1 persisted record untouched');
  console.log('  ✓ All locked-stage mutations rejected with ConflictException & DB/metadata untouched');

  console.log('\n[Test 2] Partial dto.stages update preserves omitted unlocked & locked stages and updates metadata accurately');
  const partialRes = await service.update(created.id, 'user-org-1', {
    stages: [
      {
        id: s2.id,
        name: 'Top Cut Updated',
        qualificationCount: 3,
        stageOptions: { tiebreakers: [] }, // explicit points-only!
        ruleSet: { matchFormat: MatchFormat.BO3, rrWinPoints: 5 },
      },
    ],
    metadata: {
      rules: JSON.stringify({
        text: 'Official Rules v2',
        useBO5GrandFinal: true,
        // Simulate client sending partial/tampered stagesConfig alongside partial stages
        stagesConfig: [{ id: s2.id, name: 'Client Partial Only' }],
      }),
    },
  } as any);

  assert.equal(partialRes.stages.length, 3, 'All 3 stages preserved on partial dto.stages update');
  assert.equal(partialRes.stages[0].id, s1.id, 'Omitted locked Stage 1 preserved');
  assert.deepEqual(partialRes.stages[0].stageOptions, { tiebreakers: ['HEAD_TO_HEAD', 'SCORE_DIFFERENCE'] }, 'Stage 1 tiebreakers preserved independently');
  assert.equal(partialRes.stages[1].id, s2.id, 'Targeted unlocked Stage 2 preserved UUID');
  assert.equal(partialRes.stages[1].name, 'Top Cut Updated', 'Stage 2 name updated');
  assert.equal(partialRes.stages[1].qualificationCount, 3, 'Stage 2 qualificationCount updated');
  assert.deepEqual(partialRes.stages[1].stageOptions, { tiebreakers: [] }, 'Stage 2 explicit empty tiebreakers persisted');
  assert.equal(partialRes.stages[1].ruleSet.rrWinPoints, 5, 'Stage 2 ruleSet updated independently');
  assert.equal(partialRes.stages[2].id, s3.id, 'Omitted unlocked Stage 3 preserved (NOT deleted!)');
  assert.equal(partialRes.stages[2].name, 'Grand Finals', 'Omitted unlocked Stage 3 name intact');

  // Verify metadata.rules.stagesConfig was rebuilt from persisted stages (NOT client's partial/tampered array)
  const parsedMetaAfterPartial = JSON.parse(partialRes.metadata.rules);
  assert.equal(parsedMetaAfterPartial.text, 'Official Rules v2', 'Metadata text updated cleanly');
  assert.equal(parsedMetaAfterPartial.useBO5GrandFinal, true, 'Metadata flags preserved');
  assert.equal(parsedMetaAfterPartial.stagesConfig.length, 3, 'metadata.rules.stagesConfig contains all 3 persisted stages');
  assert.equal(parsedMetaAfterPartial.stagesConfig[0].name, 'League Stage', 'metadata Stage 1 matches persisted record');
  assert.deepEqual(parsedMetaAfterPartial.stagesConfig[0].stageOptions, { tiebreakers: ['HEAD_TO_HEAD', 'SCORE_DIFFERENCE'] });
  assert.equal(parsedMetaAfterPartial.stagesConfig[1].name, 'Top Cut Updated', 'metadata Stage 2 matches persisted record');
  assert.deepEqual(parsedMetaAfterPartial.stagesConfig[1].stageOptions, { tiebreakers: [] });
  assert.equal(parsedMetaAfterPartial.stagesConfig[2].name, 'Grand Finals', 'metadata Stage 3 matches persisted omitted stage');
  console.log('  ✓ Partial update preserved omitted locked/unlocked stages & synced metadata from DB');

  console.log('\n[Test 3] Unchanged locked Stage 1 echo + duplicate order against omitted stage + metadata-only tampering guard');
  // Echoing exact unchanged locked s1 while editing s3 must succeed cleanly
  const echoLockedRes = await service.update(created.id, 'user-org-1', {
    stages: [
      {
        id: s1.id,
        name: 'League Stage',
        order: 1,
        format: TournamentFormat.ROUND_ROBIN,
        participantSource: 'REGISTRATION_POOL',
        qualificationRule: 'TOP_OVERALL',
        qualificationCount: 4,
        seedingOption: 'PRESERVE',
        stageOptions: { tiebreakers: ['HEAD_TO_HEAD', 'SCORE_DIFFERENCE'] },
        ruleSet: { matchFormat: MatchFormat.BO1, rrWinPoints: 3 },
      },
      {
        id: s3.id,
        name: 'Championship Finals',
      },
    ],
  } as any);
  assert.equal(echoLockedRes.stages[2].name, 'Championship Finals', 'Echoing unchanged locked s1 allowed unlocked s3 edit');
  assert.equal(echoLockedRes.stages.length, 3, 'Omitted unlocked s2 still preserved when echoing s1 + editing s3');

  // Partial update with order colliding with omitted preserved stage s1 (order: 1) must fail BadRequestException
  let dupErr: any = null;
  try {
    await service.update(created.id, 'user-org-1', {
      stages: [{ id: s3.id, order: 1 }],
    } as any);
  } catch (err) {
    dupErr = err;
  }
  assert(dupErr instanceof BadRequestException, 'Duplicate order colliding with omitted preserved stage rejects cleanly');

  // Sending metadata.rules alone with tampered stagesConfig cannot make metadata disagree with persisted stages
  const metaOnlyRes = await service.update(created.id, 'user-org-1', {
    metadata: {
      rules: JSON.stringify({
        text: 'Rules v3',
        stagesConfig: [{ id: s1.id, name: 'Tampered Stage 1', stageOptions: { tiebreakers: ['WINS'] } }],
      }),
    },
  } as any);
  const parsedMetaOnly = JSON.parse(metaOnlyRes.metadata.rules);
  assert.equal(parsedMetaOnly.text, 'Rules v3', 'General rules text still updated');
  assert.equal(parsedMetaOnly.stagesConfig.length, 3, 'Tampered metadata.rules.stagesConfig normalized to persisted 3 stages');
  assert.equal(parsedMetaOnly.stagesConfig[0].name, 'League Stage', 'Stage 1 in metadata still agrees with persisted DB record');
  console.log('  ✓ Unchanged echo allowed, duplicate merged order rejected, metadata-only divergence prevented');

  console.log('\n[Test 4] Targeted configureStage() preserved for unlocked and blocked for locked stages');
  const configuredS3 = await service.configureStage(created.id, s3.id, 'user-org-1', {
    name: 'Championship Finals Bo5',
    format: TournamentFormat.SINGLE_ELIMINATION,
    ruleSet: { matchFormat: MatchFormat.BO5, allowDraws: false },
    stageOptions: { thirdPlaceMatch: true },
  });
  assert.equal(configuredS3.name, 'Championship Finals Bo5', 'configureStage works on unlocked stage');
  assert.deepEqual(configuredS3.stageOptions, { thirdPlaceMatch: true }, 'configureStage updates stageOptions on unlocked stage');
  await expectConflict(
    () =>
      service.configureStage(created.id, s1.id, 'user-org-1', {
        name: 'Blocked ConfigureStage',
      }),
    'already been generated or the stage has started',
    'configureStage remains blocked on locked stage',
  );
  console.log('  ✓ configureStage() behaviour preserved cleanly');

  console.log('\n====================================================================');
  console.log('ALL LOCKED-STAGE UPDATE INTEGRITY TESTS PASSED SUCCESSFULLY!');
  console.log('====================================================================');
}

runTests().catch((err) => {
  console.error('\nVerification failed:', err);
  process.exit(1);
});
