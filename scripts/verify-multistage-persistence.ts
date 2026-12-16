import { 
  mapFrontendFormatToBackend, 
  mapBackendFormatToFrontend, 
  buildCreateTournamentPayload, 
  sanitizeUpdateTournamentPayload, 
  normalizeTournamentDto,
  extractTournamentMetadataRules 
} from '../src/services/api/tournament.service';
import { TournamentFormat, TournamentStatus } from '../src/types';

function assert(condition: boolean, msg: string) {
  if (!condition) {
    console.error(`❌ FAILED: ${msg}`);
    process.exit(1);
  } else {
    console.log(`✅ PASSED: ${msg}`);
  }
}

console.log('=== MULTI-STAGE STEP 1 VERIFICATION ===\n');

// 1. Format Mapping Checks
console.log('--- 1. Format Mapping Tests ---');
assert(
  mapFrontendFormatToBackend(TournamentFormat.MULTI_STAGE) === 'MULTI_STAGE',
  'mapFrontendFormatToBackend(TournamentFormat.MULTI_STAGE) maps to "MULTI_STAGE"'
);
assert(
  mapFrontendFormatToBackend('Multi-Stage') === 'MULTI_STAGE',
  'mapFrontendFormatToBackend("Multi-Stage") maps to "MULTI_STAGE"'
);
assert(
  mapBackendFormatToFrontend('MULTI_STAGE') === TournamentFormat.MULTI_STAGE,
  'mapBackendFormatToFrontend("MULTI_STAGE") maps to TournamentFormat.MULTI_STAGE'
);
assert(
  mapBackendFormatToFrontend('MULTI-STAGE') === TournamentFormat.MULTI_STAGE,
  'mapBackendFormatToFrontend("MULTI-STAGE") maps to TournamentFormat.MULTI_STAGE'
);
// Standalone formats must remain untouched
assert(
  mapFrontendFormatToBackend(TournamentFormat.SWISS) === 'SWISS',
  'Standalone SWISS frontend format maps to "SWISS"'
);
assert(
  mapFrontendFormatToBackend(TournamentFormat.SINGLE_ELIMINATION) === 'SINGLE_ELIMINATION',
  'Standalone SINGLE_ELIMINATION frontend format maps to "SINGLE_ELIMINATION"'
);
assert(
  mapFrontendFormatToBackend(TournamentFormat.DOUBLE_ELIMINATION) === 'DOUBLE_ELIMINATION',
  'Standalone DOUBLE_ELIMINATION frontend format maps to "DOUBLE_ELIMINATION"'
);
assert(
  mapFrontendFormatToBackend(TournamentFormat.GROUP_STAGE_PLAYOFFS) === 'GROUP_STAGE_PLAYOFFS',
  'Standalone GROUP_STAGE_PLAYOFFS frontend format maps to "GROUP_STAGE_PLAYOFFS"'
);

// 2. buildCreateTournamentPayload Tests
console.log('\n--- 2. buildCreateTournamentPayload Tests ---');
const sampleCreatePayload = {
  name: 'PGL Major Championship',
  format: TournamentFormat.MULTI_STAGE,
  game: 'Counter-Strike 2',
  description: 'Stage 1 Swiss followed by Single Elimination Playoffs',
  stages: [
    {
      id: 'stage-1',
      name: 'Swiss Stage',
      order: 1,
      format: TournamentFormat.SWISS,
      participantSource: 'registration_pool' as const,
      qualificationRule: 'top_8' as const,
      qualificationCount: 8,
      options: { swissRounds: 5 }
    },
    {
      id: 'stage-2',
      name: 'Playoff Bracket',
      order: 2,
      format: TournamentFormat.SINGLE_ELIMINATION,
      participantSource: 'previous_stage' as const,
      qualificationRule: 'top_2' as const,
      qualificationCount: 2,
      options: { qualificationCount: 2 }
    }
  ],
  rules: 'Standard Tournament Rules'
};

const outboundCreateBody = buildCreateTournamentPayload(sampleCreatePayload);
assert(outboundCreateBody.format === 'MULTI_STAGE', 'outbound body.format is "MULTI_STAGE"');
assert(Array.isArray(outboundCreateBody.stages), 'outbound body has stages array');
assert(outboundCreateBody.stages.length === 2, 'outbound body has 2 stages');
assert(outboundCreateBody.stages[0].format === 'SWISS', 'Stage 1 format is "SWISS"');
assert(outboundCreateBody.stages[0].order === 1, 'Stage 1 order is 1');
assert(outboundCreateBody.stages[0].qualificationRule === 'top_8', 'Stage 1 qualificationRule is "top_8"');
assert(outboundCreateBody.stages[0].options.swissRounds === 5, 'Stage 1 options.swissRounds is 5');
assert(outboundCreateBody.stages[1].format === 'SINGLE_ELIMINATION', 'Stage 2 format is "SINGLE_ELIMINATION"');
assert(outboundCreateBody.stages[1].participantSource === 'previous_stage', 'Stage 2 participantSource is "previous_stage"');

const rulesExtracted = extractTournamentMetadataRules(outboundCreateBody.metadata?.rules);
assert(rulesExtracted.rulesText === 'Standard Tournament Rules', 'rules text preserved in metadata.rules');
assert(Array.isArray(rulesExtracted.stagesConfig), 'stagesConfig encoded inside metadata.rules');
assert(rulesExtracted.stagesConfig?.length === 2, 'stagesConfig in rules has 2 stages');
assert(rulesExtracted.stagesConfig?.[0].options?.swissRounds === 5, 'stagesConfig retains swissRounds: 5');

// 3. sanitizeUpdateTournamentPayload Tests
console.log('\n--- 3. sanitizeUpdateTournamentPayload Tests ---');
const sampleUpdatePayload = {
  name: 'PGL Major Championship Updated',
  format: TournamentFormat.MULTI_STAGE,
  stages: [
    {
      id: 'stage-1',
      name: 'Swiss Stage (5 Rounds)',
      order: 1,
      format: TournamentFormat.SWISS,
      participantSource: 'registration_pool' as const,
      qualificationRule: 'top_8' as const,
      qualificationCount: 8,
      options: { swissRounds: 5 }
    },
    {
      id: 'stage-2',
      name: 'Championship Playoffs',
      order: 2,
      format: TournamentFormat.SINGLE_ELIMINATION,
      participantSource: 'previous_stage' as const,
      qualificationRule: 'top_2' as const,
      qualificationCount: 2,
      options: { qualificationCount: 2 }
    }
  ]
};

const outboundUpdateBody = sanitizeUpdateTournamentPayload(sampleUpdatePayload);
assert(outboundUpdateBody.format === 'MULTI_STAGE', 'Update body format is "MULTI_STAGE"');
assert(Array.isArray(outboundUpdateBody.stages), 'Update body contains stages');
assert(outboundUpdateBody.stages[0].name === 'Swiss Stage (5 Rounds)', 'Stage 1 name updated');

// 4. normalizeTournamentDto Tests (Restoring from Backend Response / Refresh)
console.log('\n--- 4. normalizeTournamentDto Tests ---');
const rawBackendTournamentDto = {
  id: 'tourney-123',
  name: 'PGL Major Championship',
  format: 'MULTI_STAGE',
  status: 'DRAFT',
  gameTitle: 'Counter-Strike 2',
  stages: [
    {
      id: 'backend-stage-1',
      tournamentId: 'tourney-123',
      name: 'Swiss Stage',
      order: 1,
      format: 'SWISS',
      status: 'DRAFT'
    },
    {
      id: 'backend-stage-2',
      tournamentId: 'tourney-123',
      name: 'Playoff Bracket',
      order: 2,
      format: 'SINGLE_ELIMINATION',
      status: 'DRAFT'
    }
  ],
  metadata: {
    rules: JSON.stringify({
      text: 'Major Rulebook 2026',
      useBO5GrandFinal: false,
      stagesConfig: [
        {
          id: 'backend-stage-1',
          name: 'Swiss Stage',
          order: 1,
          format: 'SWISS',
          participantSource: 'registration_pool',
          qualificationRule: 'top_8',
          qualificationCount: 8,
          options: { swissRounds: 5 }
        },
        {
          id: 'backend-stage-2',
          name: 'Playoff Bracket',
          order: 2,
          format: 'SINGLE_ELIMINATION',
          participantSource: 'previous_stage',
          qualificationRule: 'top_2',
          qualificationCount: 2,
          options: { qualificationCount: 2 }
        }
      ]
    })
  }
};

const normalized = normalizeTournamentDto(rawBackendTournamentDto);
assert(normalized.format === TournamentFormat.MULTI_STAGE, 'normalized.format is TournamentFormat.MULTI_STAGE');
assert(Array.isArray(normalized.stages), 'normalized.stages is array');
assert(normalized.stages?.length === 2, 'normalized.stages has 2 stages');

const s1 = normalized.stages?.[0];
assert(s1?.name === 'Swiss Stage', 'Stage 1 name is "Swiss Stage"');
assert(s1?.order === 1, 'Stage 1 order is 1');
assert(s1?.format === TournamentFormat.SWISS, 'Stage 1 format is TournamentFormat.SWISS');
assert(s1?.participantSource === 'registration_pool', 'Stage 1 participantSource is "registration_pool"');
assert(s1?.qualificationRule === 'top_8', 'Stage 1 qualificationRule is "top_8"');
assert(s1?.qualificationCount === 8, 'Stage 1 qualificationCount is 8');
assert(s1?.options?.swissRounds === 5, 'Stage 1 options.swissRounds is 5');

const s2 = normalized.stages?.[1];
assert(s2?.name === 'Playoff Bracket', 'Stage 2 name is "Playoff Bracket"');
assert(s2?.order === 2, 'Stage 2 order is 2');
assert(s2?.format === TournamentFormat.SINGLE_ELIMINATION, 'Stage 2 format is TournamentFormat.SINGLE_ELIMINATION');
assert(s2?.participantSource === 'previous_stage', 'Stage 2 participantSource is "previous_stage"');
assert(s2?.qualificationRule === 'top_2', 'Stage 2 qualificationRule is "top_2"');
assert(s2?.qualificationCount === 2, 'Stage 2 qualificationCount is 2');

assert(normalized.currentStageId === 'backend-stage-1', 'normalized.currentStageId is "backend-stage-1"');
assert(normalized.rules === 'Major Rulebook 2026', 'normalized.rules text is restored');

console.log('\n🎉 ALL STEP 1 MULTI-STAGE PERSISTENCE VERIFICATIONS PASSED!\n');
