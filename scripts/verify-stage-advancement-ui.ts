import fs from 'node:fs';
import path from 'node:path';
import type { AxiosAdapter, AxiosResponse } from 'axios';
import { apiClient } from '../src/api/client';
import { API_ENDPOINTS } from '../src/api/endpoints';
import { tournamentService, normalizeTournamentDto } from '../src/services/api/tournament.service';
import {
  runBackendStageAdvancement,
  runBackendPlayoffPropagation,
  resolveAuthoritativeStageQualifiers,
  mergeTournamentPreservingStageQualifiers,
} from '../src/utils/stageAdvancement';
import { TournamentFormat, TournamentStatus, Stage } from '../src/types';

function assert(condition: boolean, msg: string) {
  if (!condition) {
    console.error(`❌ FAILED: ${msg}`);
    process.exit(1);
  }
  console.log(`✅ PASSED: ${msg}`);
}

async function assertRejectsWith(fn: () => Promise<unknown>, expectedSubstring: string, label: string) {
  try {
    await fn();
    console.error(`❌ FAILED: ${label} (expected rejection with "${expectedSubstring}", but resolved)`);
    process.exit(1);
  } catch (err: any) {
    const message = String(err?.message || err || '');
    if (!message.includes(expectedSubstring)) {
      console.error(`❌ FAILED: ${label} (expected "${expectedSubstring}", got "${message}")`);
      process.exit(1);
    }
    console.log(`✅ PASSED: ${label} -> "${message}"`);
  }
}

interface RecordedRequest {
  method: string;
  url: string;
  body: any;
}

function makeParticipants16() {
  // Seeds 1..16: deliberately assign Group rank inverse to seed in Group A so seed-sorting would pick WRONG players
  return Array.from({ length: 16 }, (_, idx) => ({
    id: `reg-${idx + 1}`,
    registrationId: `reg-${idx + 1}`,
    name: `Player ${idx + 1}`,
    displayName: `Player ${idx + 1}`,
    seed: idx + 1,
    registrationApproved: true,
    checkedIn: true,
    status: 'APPROVED',
  }));
}

function makeMultiStageBackendDto(options?: {
  stage1Status?: string;
  stage2ConfigStatus?: string;
  stage2HasRuleSet?: boolean;
  currentStageId?: string;
  includeStage2Bracket?: boolean;
}) {
  const participants = makeParticipants16();
  // Group A has reg-1 (seed 1), reg-2 (seed 2), reg-3 (seed 3), reg-4 (seed 4)
  // Standings put reg-4 (#1) and reg-3 (#2) ahead of reg-1 (#4) and reg-2 (#3)!
  const groupAssignments = [
    { id: 'grp-a', name: 'Group A', ids: ['reg-4', 'reg-3', 'reg-2', 'reg-1'] },
    { id: 'grp-b', name: 'Group B', ids: ['reg-8', 'reg-7', 'reg-6', 'reg-5'] },
    { id: 'grp-c', name: 'Group C', ids: ['reg-12', 'reg-11', 'reg-10', 'reg-9'] },
    { id: 'grp-d', name: 'Group D', ids: ['reg-16', 'reg-15', 'reg-14', 'reg-13'] },
  ];

  const groups = groupAssignments.map((g, gIdx) => ({
    id: g.id,
    stageId: 'stage-1',
    name: g.name,
    order: gIdx + 1,
    participants: g.ids.map((id, pIdx) => ({
      registrationId: id,
      seed: pIdx + 1,
      registration: participants.find((p) => p.id === id),
    })),
    standings: g.ids.map((id, rankIdx) => ({
      registrationId: id,
      currentRank: rankIdx + 1,
      played: 3,
      wins: 3 - rankIdx,
      losses: rankIdx,
      points: (3 - rankIdx) * 3,
      registration: participants.find((p) => p.id === id),
    })),
    matches: [],
  }));

  const stage2Qualifiers = ['reg-4', 'reg-3', 'reg-8', 'reg-7', 'reg-12', 'reg-11', 'reg-16', 'reg-15'];

  const brackets: any[] = [];
  if (options?.includeStage2Bracket) {
    brackets.push({
      id: 'brk-stage-2',
      stageId: 'stage-2',
      format: 'SINGLE_ELIMINATION',
      matchFormat: 'BO3',
      matches: [
        {
          id: 'm-qf-1',
          round: 1,
          matchNumber: 1,
          stageId: 'stage-2',
          status: 'PENDING',
          playerOneRegistrationId: 'reg-4',
          playerTwoRegistrationId: 'reg-15',
          matchFormat: 'BO3',
        },
        {
          id: 'm-qf-2',
          round: 1,
          matchNumber: 2,
          stageId: 'stage-2',
          status: 'PENDING',
          playerOneRegistrationId: 'reg-8',
          playerTwoRegistrationId: 'reg-11',
          matchFormat: 'BO3',
        },
        {
          id: 'm-qf-3',
          round: 1,
          matchNumber: 3,
          stageId: 'stage-2',
          status: 'PENDING',
          playerOneRegistrationId: 'reg-12',
          playerTwoRegistrationId: 'reg-7',
          matchFormat: 'BO3',
        },
        {
          id: 'm-qf-4',
          round: 1,
          matchNumber: 4,
          stageId: 'stage-2',
          status: 'PENDING',
          playerOneRegistrationId: 'reg-16',
          playerTwoRegistrationId: 'reg-3',
          matchFormat: 'BO3',
        },
      ],
    });
  }

  return {
    id: 'tourney-multi-1',
    slug: 'multi-stage-open',
    name: 'Multi-Stage Group to Playoffs',
    game: 'Counter-Strike 2',
    format: 'MULTI_STAGE',
    status: 'LIVE',
    lifecycleState: 'LIVE',
    currentStageId: options?.currentStageId ?? 'stage-1',
    qualifiersPerGroup: 2,
    ruleSet: { matchFormat: 'BO1' },
    registrations: participants.map((p) => ({
      id: p.id,
      registrationId: p.id,
      displayName: p.displayName,
      seed: p.seed,
      status: 'APPROVED',
      checkedIn: true,
    })),
    groups,
    brackets,
    stages: [
      {
        id: 'stage-1',
        name: 'Group Stage',
        order: 1,
        format: 'GROUP_STAGE_PLAYOFFS',
        status: options?.stage1Status ?? 'LIVE',
        configStatus: 'CONFIGURED',
        qualifiersPerGroup: 2,
        ruleSet: { matchFormat: 'BO1', qualifiersPerGroup: 2 },
      },
      {
        id: 'stage-2',
        name: 'Championship Playoffs',
        order: 2,
        format: 'SINGLE_ELIMINATION',
        status: options?.includeStage2Bracket ? 'LIVE' : 'SETUP',
        configStatus: options?.stage2ConfigStatus ?? 'CONFIGURED',
        ruleSet:
          options?.stage2HasRuleSet === false
            ? undefined
            : { matchFormat: 'BO3', qualifiersPerGroup: 2 },
      },
    ],
  };
}

function createMockAdapter(
  handler: (req: RecordedRequest) => { status: number; data: any }
): { adapter: AxiosAdapter; requests: RecordedRequest[] } {
  const requests: RecordedRequest[] = [];
  const adapter: AxiosAdapter = async (config) => {
    const rawUrl = config.url || '';
    const body =
      typeof config.data === 'string' && config.data.trim().length > 0
        ? JSON.parse(config.data)
        : config.data;
    const rec: RecordedRequest = {
      method: (config.method || 'GET').toUpperCase(),
      url: rawUrl,
      body,
    };
    requests.push(rec);

    const res = handler(rec);
    const axiosRes: AxiosResponse = {
      data: res.data,
      status: res.status,
      statusText: res.status >= 400 ? 'Error' : 'OK',
      headers: {},
      config,
    };

    if (res.status >= 400) {
      const err: any = new Error(res.data?.message || `Request failed with status code ${res.status}`);
      err.isAxiosError = true;
      err.config = config;
      err.response = axiosRes;
      throw err;
    }

    return axiosRes;
  };

  return { adapter, requests };
}

async function main() {
  console.log('=== BRACTRAC PROBLEM 3: AUTHORITATIVE STAGE ADVANCEMENT UI INTEGRATION TESTS ===\n');

  const originalAdapter = apiClient.defaults.adapter;

  try {
    // -------------------------------------------------------------------------
    // SCENARIO 1: 4 Groups x Top 2 -> 8 backend-persisted qualifiers advance
    // -------------------------------------------------------------------------
    console.log('--- Scenario 1: 4 groups x Top 2 advancement uses backend qualifiers ---');
    const persisted8 = [
      { registrationId: 'reg-4', playerName: 'Player 4', seed: 1, sourceGroupId: 'grp-a', sourceGroupName: 'Group A', sourceRank: 1 },
      { registrationId: 'reg-3', playerName: 'Player 3', seed: 2, sourceGroupId: 'grp-a', sourceGroupName: 'Group A', sourceRank: 2 },
      { registrationId: 'reg-8', playerName: 'Player 8', seed: 3, sourceGroupId: 'grp-b', sourceGroupName: 'Group B', sourceRank: 1 },
      { registrationId: 'reg-7', playerName: 'Player 7', seed: 4, sourceGroupId: 'grp-b', sourceGroupName: 'Group B', sourceRank: 2 },
      { registrationId: 'reg-12', playerName: 'Player 12', seed: 5, sourceGroupId: 'grp-c', sourceGroupName: 'Group C', sourceRank: 1 },
      { registrationId: 'reg-11', playerName: 'Player 11', seed: 6, sourceGroupId: 'grp-c', sourceGroupName: 'Group C', sourceRank: 2 },
      { registrationId: 'reg-16', playerName: 'Player 16', seed: 7, sourceGroupId: 'grp-d', sourceGroupName: 'Group D', sourceRank: 1 },
      { registrationId: 'reg-15', playerName: 'Player 15', seed: 8, sourceGroupId: 'grp-d', sourceGroupName: 'Group D', sourceRank: 2 },
    ];

    {
      const { adapter, requests } = createMockAdapter((req) => {
        if (req.method === 'POST' && req.url === API_ENDPOINTS.TOURNAMENTS.STAGE_GROUPS_FINALIZE('tourney-multi-1', 'stage-1')) {
          return {
            status: 200,
            data: {
              stageId: 'stage-1',
              status: 'COMPLETED',
              qualifiersPerGroup: 2,
              qualifiedCount: 8,
              participants: persisted8,
            },
          };
        }
        if (req.method === 'POST' && req.url === API_ENDPOINTS.TOURNAMENTS.STAGE_ADVANCE('tourney-multi-1', 'stage-1')) {
          return {
            status: 200,
            data: {
              sourceStageId: 'stage-1',
              targetStageId: 'stage-2',
              currentStageId: 'stage-2',
              targetMatchFormat: 'BO3',
              qualifiedCount: 8,
              participants: persisted8,
            },
          };
        }
        if (req.method === 'GET' && req.url === API_ENDPOINTS.TOURNAMENTS.BY_ID('tourney-multi-1')) {
          return {
            status: 200,
            data: makeMultiStageBackendDto({
              stage1Status: 'COMPLETED',
              currentStageId: 'stage-2',
              includeStage2Bracket: false,
            }),
          };
        }
        if (req.method === 'GET' && req.url.endsWith('/officials')) {
          return { status: 200, data: [] };
        }
        return { status: 404, data: { message: `Unexpected request: ${req.method} ${req.url}` } };
      });
      apiClient.defaults.adapter = adapter;

      const res = await runBackendStageAdvancement('tourney-multi-1', {
        sourceStageId: 'stage-1',
        targetStageId: 'stage-2',
        sourceStageStatus: TournamentStatus.LIVE,
      });

      assert(
        requests.some((r) => r.method === 'POST' && r.url === '/tournaments/tourney-multi-1/stages/stage-1/groups/finalize'),
        'Calls POST /tournaments/:id/stages/:stageId/groups/finalize when source stage not yet COMPLETED'
      );
      const advReq = requests.find((r) => r.method === 'POST' && r.url === '/tournaments/tourney-multi-1/stages/stage-1/advance');
      assert(Boolean(advReq), 'Calls POST /tournaments/:id/stages/:stageId/advance');
      assert(advReq?.body?.sourceStageId === 'stage-1' && advReq?.body?.targetStageId === 'stage-2', 'Passes sourceStageId and targetStageId');
      assert(res.advanceResult.qualifiedCount === 8, 'Backend returned exactly 8 qualified participants');
      assert(res.tournament.currentStageId === 'stage-2', 'Refreshed tournament switches currentStageId to stage-2');

      const stage2 = res.tournament.stages?.find((s) => s.id === 'stage-2')!;
      assert(
        stage2.qualifiedParticipantIds?.length === 8 &&
          stage2.qualifiedParticipantIds.includes('reg-4') &&
          !stage2.qualifiedParticipantIds.includes('reg-1'),
        'Stage 2 contains Group A #1 (reg-4) and excludes seed-1 bottom finisher (reg-1)'
      );
      assert(stage2.matchFormat === 'BO3', 'Stage 2 preserves BO3 matchFormat independently of Stage 1 BO1');

      // Verify Scenario 2: UI qualifier display + background refresh preservation + Stage 2 bracket generation
      const qDisplay = resolveAuthoritativeStageQualifiers(res.tournament, stage2);
      assert(qDisplay.isFinalized && qDisplay.qualifiers.length === 8, 'resolveAuthoritativeStageQualifiers displays 8 backend-persisted qualifiers');
      assert(!qDisplay.qualifiers.some((q) => q.id === 'reg-1' || q.id === 'reg-2'), 'Eliminated players do not appear in Stage 2 qualifier display');

      const rawRefetch = normalizeTournamentDto(
        makeMultiStageBackendDto({ stage1Status: 'COMPLETED', currentStageId: 'stage-2', includeStage2Bracket: false })
      );
      const preserved = mergeTournamentPreservingStageQualifiers(res.tournament, rawRefetch);
      const preservedStage2 = preserved.stages?.find((s) => s.id === 'stage-2')!;
      assert(
        preservedStage2.qualifiedParticipantIds?.length === 8 && preservedStage2.qualifiedParticipants?.length === 8,
        'mergeTournamentPreservingStageQualifiers keeps backend-persisted Stage 2 qualifiers across GET refresh'
      );

      // If tournament resets to SETUP, stale qualifiers are cleared
      const resetDto = normalizeTournamentDto(
        makeMultiStageBackendDto({ stage1Status: 'SETUP', currentStageId: 'stage-1', includeStage2Bracket: false })
      );
      const clearedAfterReset = mergeTournamentPreservingStageQualifiers(res.tournament, resetDto);
      const resetStage2 = clearedAfterReset.stages?.find((s) => s.id === 'stage-2')!;
      assert(
        !resetStage2.qualifiedParticipantIds || resetStage2.qualifiedParticipantIds.length === 0,
        'mergeTournamentPreservingStageQualifiers clears stale qualifiers when stages reset to SETUP'
      );
    }

    // -------------------------------------------------------------------------
    // SCENARIO 2: Stage 2 bracket generation uses stageId and preserves Stage 2 BO3 rules
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 2 & 7: Stage 2 bracket generation + isolated BO3 vs Stage 1 BO1 ---');
    {
      const { adapter, requests } = createMockAdapter((req) => {
        if (req.method === 'POST' && req.url === '/tournaments/tourney-multi-1/stages/stage-2/bracket/generate') {
          return { status: 200, data: { bracket: { id: 'brk-stage-2', stageId: 'stage-2' } } };
        }
        if (req.method === 'GET' && req.url === '/tournaments/tourney-multi-1') {
          return {
            status: 200,
            data: makeMultiStageBackendDto({
              stage1Status: 'COMPLETED',
              currentStageId: 'stage-2',
              includeStage2Bracket: true,
            }),
          };
        }
        if (req.method === 'GET' && req.url.endsWith('/officials')) {
          return { status: 200, data: [] };
        }
        return { status: 404, data: { message: `Unexpected ${req.method} ${req.url}` } };
      });
      apiClient.defaults.adapter = adapter;

      await tournamentService.generateBracket('tourney-multi-1', 'stage-2');
      const refreshedWithStage2 = await tournamentService.getTournament('tourney-multi-1');

      assert(
        requests.some((r) => r.method === 'POST' && r.url === '/tournaments/tourney-multi-1/stages/stage-2/bracket/generate'),
        'Stage 2 bracket generation hits stage-scoped endpoint /tournaments/:id/stages/stage-2/bracket/generate'
      );

      const s1 = refreshedWithStage2.stages?.find((s) => s.id === 'stage-1')!;
      const s2 = refreshedWithStage2.stages?.find((s) => s.id === 'stage-2')!;
      assert(s1.matchFormat === 'BO1', 'Stage 1 keeps BO1 format');
      assert(s2.matchFormat === 'BO3', 'Stage 2 keeps BO3 format');
      assert((s2.rounds?.[0]?.matches?.length || 0) === 4, 'Stage 2 bracket has 4 quarterfinal matches (8 qualifiers)');
      assert((s2.qualifiedParticipantIds?.length || 0) === 8, 'normalizeTournamentDto extracts 8 qualifiedParticipantIds from Stage 2 bracket');
    }

    // -------------------------------------------------------------------------
    // SCENARIO 3: Incomplete Stage 1 cannot advance
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 3: Incomplete Stage 1 cannot advance ---');
    {
      const { adapter, requests } = createMockAdapter((req) => {
        if (req.url.includes('/groups/finalize')) {
          return { status: 400, data: { message: 'Cannot finalize stage: 2 group matches remain incomplete.' } };
        }
        return { status: 500, data: { message: 'Should not reach advance' } };
      });
      apiClient.defaults.adapter = adapter;

      await assertRejectsWith(
        () =>
          runBackendStageAdvancement('tourney-multi-1', {
            sourceStageId: 'stage-1',
            targetStageId: 'stage-2',
            sourceStageStatus: TournamentStatus.LIVE,
          }),
        '2 group matches remain incomplete',
        'Rejects advancement when Stage 1 has incomplete matches'
      );
      assert(
        !requests.some((r) => r.url.includes('/advance')),
        'Does not call /advance after /groups/finalize rejection'
      );
    }

    // -------------------------------------------------------------------------
    // SCENARIO 4: Tied qualification boundary rejects cleanly
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 4: Tied qualification boundary rejects cleanly ---');
    {
      const { adapter } = createMockAdapter((req) => {
        if (req.url.includes('/groups/finalize')) {
          return {
            status: 400,
            data: { message: 'Unresolved qualification tie in Group B at cutoff rank 2. Resolve tiebreak before advancing.' },
          };
        }
        return { status: 500, data: { message: 'Unexpected call' } };
      });
      apiClient.defaults.adapter = adapter;

      await assertRejectsWith(
        () =>
          runBackendStageAdvancement('tourney-multi-1', {
            sourceStageId: 'stage-1',
            targetStageId: 'stage-2',
            sourceStageStatus: TournamentStatus.LIVE,
          }),
        'Unresolved qualification tie',
        'Surfaces backend tie-break error without advancing'
      );
    }

    // -------------------------------------------------------------------------
    // SCENARIO 5: Target stage PENDING_CONFIG / missing ruleSet OR already has progress
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 5: Target stage unconfigured or already has progress rejects ---');
    {
      const { adapter } = createMockAdapter((req) => {
        if (req.url.includes('/advance')) {
          return {
            status: 400,
            data: { message: 'Target stage Championship Playoffs is PENDING_CONFIG and missing ruleSet configuration.' },
          };
        }
        return { status: 500, data: { message: 'Unexpected call' } };
      });
      apiClient.defaults.adapter = adapter;

      await assertRejectsWith(
        () =>
          runBackendStageAdvancement('tourney-multi-1', {
            sourceStageId: 'stage-1',
            targetStageId: 'stage-2',
            sourceStageStatus: TournamentStatus.COMPLETED, // skip finalize, test /advance directly
          }),
        'PENDING_CONFIG',
        'Rejects advancement when target stage is not configured'
      );
    }

    {
      const { adapter } = createMockAdapter((req) => {
        if (req.url.includes('/advance')) {
          return {
            status: 409,
            data: { message: 'Target stage Championship Playoffs already has generated bracket matches or progress.' },
          };
        }
        return { status: 500, data: { message: 'Unexpected call' } };
      });
      apiClient.defaults.adapter = adapter;

      await assertRejectsWith(
        () =>
          runBackendStageAdvancement('tourney-multi-1', {
            sourceStageId: 'stage-1',
            targetStageId: 'stage-2',
            sourceStageStatus: TournamentStatus.COMPLETED,
          }),
        'already has generated bracket matches',
        'Rejects advancement when target stage already has progress'
      );
    }

    // -------------------------------------------------------------------------
    // SCENARIO 6: Failed API request never triggers local fallback
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 6: Failed API request throws with zero local fallback ---');
    {
      const tourneyDto = normalizeTournamentDto(
        makeMultiStageBackendDto({ stage1Status: 'COMPLETED', currentStageId: 'stage-1' })
      );
      const { adapter } = createMockAdapter(() => ({
        status: 500,
        data: { message: 'Database transaction failure during stage advancement' },
      }));
      apiClient.defaults.adapter = adapter;

      await assertRejectsWith(
        () =>
          runBackendPlayoffPropagation(tourneyDto, {
            sourceStageId: 'stage-1',
            targetStageId: 'stage-2',
          }),
        'Database transaction failure',
        'runBackendPlayoffPropagation throws on 500 without falling back to local engine'
      );
    }

    // -------------------------------------------------------------------------
    // SCENARIO 7 (Static Check): No Force Advance manual seed-sort override in UI
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 7 (Static Check): No local Force Advance override in UI ---');
    const detailsSrc = fs.readFileSync(path.resolve('src/components/TournamentDetails.tsx'), 'utf8');
    const bracketSrc = fs.readFileSync(path.resolve('src/components/BracketView.tsx'), 'utf8');
    const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');

    assert(!detailsSrc.includes('Force Advance (Manual Override)'), 'TournamentDetails.tsx has no Force Advance (Manual Override)');
    assert(!detailsSrc.includes('(a.seed || 99) - (b.seed || 99)'), 'TournamentDetails.tsx has no local seed||99 qualification sort');
    assert(!bracketSrc.includes('(a.seed || 99) - (b.seed || 99)'), 'BracketView.tsx has no local seed||99 qualification sort');
    assert(
      appSrc.includes('Never silently fall back to client-side advancement on backend tournaments'),
      'App.tsx handlePropagateGroupPlayoffs refuses local fallback for backend tournaments'
    );

    // -------------------------------------------------------------------------
    // SCENARIO 8: Single-stage tournaments continue working normally
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 8: Single-stage tournaments continue working normally ---');
    {
      const singleElimNormalized = normalizeTournamentDto({
        id: 'tourney-se-1',
        name: 'Single Elim Open',
        game: 'Counter-Strike 2',
        format: 'SINGLE_ELIMINATION',
        status: 'LIVE',
        ruleSet: { matchFormat: 'BO3' },
        registrations: makeParticipants16().slice(0, 8),
        bracket: {
          id: 'brk-se-1',
          format: 'SINGLE_ELIMINATION',
          matchFormat: 'BO3',
          matches: [
            { id: 'm1', round: 1, matchNumber: 1, status: 'PENDING', playerOneRegistrationId: 'reg-1', playerTwoRegistrationId: 'reg-8' },
          ],
        },
      });
      assert(
        singleElimNormalized.format === TournamentFormat.SINGLE_ELIMINATION &&
          singleElimNormalized.defaultMatchFormat === 'BO3' &&
          (singleElimNormalized.rounds?.[0]?.matches?.length || 0) === 1,
        'Single-stage SINGLE_ELIMINATION normalizes cleanly'
      );

      const { adapter, requests } = createMockAdapter((req) => {
        if (req.method === 'POST' && req.url === '/tournaments/tourney-gsp-1/playoffs/generate') {
          return { status: 200, data: { success: true } };
        }
        if (req.method === 'GET' && req.url === '/tournaments/tourney-gsp-1') {
          return {
            status: 200,
            data: {
              id: 'tourney-gsp-1',
              name: 'Single-Stage Group + Playoffs',
              game: 'Counter-Strike 2',
              format: 'GROUP_STAGE_PLAYOFFS',
              status: 'LIVE',
              ruleSet: { matchFormat: 'BO1' },
              registrations: makeParticipants16().slice(0, 8),
              groups: makeMultiStageBackendDto().groups.slice(0, 2),
              bracket: {
                id: 'brk-po-1',
                format: 'GROUP_STAGE_PLAYOFFS',
                matches: [
                  { id: 'po-1', round: 1, matchNumber: 1, status: 'PENDING', playerOneRegistrationId: 'reg-4', playerTwoRegistrationId: 'reg-7', stage: 'PLAYOFF' },
                ],
              },
            },
          };
        }
        if (req.method === 'GET' && req.url.endsWith('/officials')) {
          return { status: 200, data: [] };
        }
        return { status: 404, data: { message: `Unexpected ${req.method} ${req.url}` } };
      });
      apiClient.defaults.adapter = adapter;

      const singleGsp = normalizeTournamentDto({
        id: 'tourney-gsp-1',
        name: 'Single-Stage Group + Playoffs',
        game: 'Counter-Strike 2',
        format: 'GROUP_STAGE_PLAYOFFS',
        status: 'LIVE',
        registrations: makeParticipants16().slice(0, 8),
        groups: makeMultiStageBackendDto().groups.slice(0, 2),
      });

      const poRes = await runBackendPlayoffPropagation(singleGsp);
      assert(
        requests.some((r) => r.method === 'POST' && r.url === '/tournaments/tourney-gsp-1/playoffs/generate'),
        'Single-stage GROUP_STAGE_PLAYOFFS calls POST /tournaments/:id/playoffs/generate'
      );
      assert(
        (poRes.tournament.playoffRounds?.[0]?.matches?.length || 0) === 1,
        'Single-stage GROUP_STAGE_PLAYOFFS returns populated backend playoffRounds'
      );
    }

    console.log('\n🎉 ALL 8 AUTHORITATIVE STAGE ADVANCEMENT UI INTEGRATION SCENARIOS PASSED!');
  } finally {
    apiClient.defaults.adapter = originalAdapter;
  }
}

main().catch((err) => {
  console.error('❌ Test runner failed:', err);
  process.exit(1);
});
