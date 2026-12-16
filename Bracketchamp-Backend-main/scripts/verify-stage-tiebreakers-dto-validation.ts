import 'reflect-metadata';
import assert from 'node:assert/strict';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { TournamentFormat, TournamentType, TournamentVisibility } from '@prisma/client';
import { CreateTournamentDto } from '../src/modules/tournaments/dto/create-tournament.dto';
import {
  ConfigureStageDto,
  UpdateTournamentDto,
} from '../src/modules/tournaments/dto/update-tournament.dto';
import {
  ROUND_ROBIN_TIEBREAKER_VALUES,
  StageOptionsDto,
} from '../src/modules/tournaments/dto/stage-options.dto';

const VALID_VALUES = [...ROUND_ROBIN_TIEBREAKER_VALUES];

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

function buildCreatePayload(stageOverride: Record<string, any> = {}) {
  return {
    name: 'Tiebreaker DTO Validation Open',
    gameTitle: 'Chess',
    format: TournamentFormat.ROUND_ROBIN,
    visibility: TournamentVisibility.PUBLIC,
    type: TournamentType.SOLO,
    settings: {
      minParticipants: 2,
      maxParticipants: 16,
    },
    stages: [
      {
        name: 'League Stage',
        order: 1,
        format: TournamentFormat.ROUND_ROBIN,
        ...stageOverride,
      },
    ],
  };
}

function buildUpdatePayload(stageOverride: Record<string, any> = {}) {
  return {
    stages: [
      {
        id: 'stage-1',
        name: 'League Stage',
        order: 1,
        format: TournamentFormat.ROUND_ROBIN,
        ...stageOverride,
      },
    ],
  };
}

function buildConfigurePayload(override: Record<string, any> = {}) {
  return {
    name: 'League Stage',
    format: TournamentFormat.ROUND_ROBIN,
    ...override,
  };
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
  assert(caught, `${label}: expected BadRequestException (HTTP 400), but validation passed`);
  assert(
    caught instanceof BadRequestException || caught?.getStatus?.() === 400,
    `${label}: expected HTTP 400 BadRequestException, got ${caught?.constructor?.name}`,
  );
}

async function runTests() {
  console.log('====================================================================');
  console.log('ROUND ROBIN STAGE TIEBREAKERS STRICT DTO VALIDATION TESTS');
  console.log('====================================================================');

  const pipe = createMainValidationPipe();

  console.log('\n[Test 1] All 7 valid values & rotated positions preserved across create, update, and configure-stage');
  assert.equal(VALID_VALUES.length, 7, 'Must allow exact 7 tiebreaker keys');
  for (let shift = 0; shift < VALID_VALUES.length; shift++) {
    const rotated = [
      ...VALID_VALUES.slice(shift),
      ...VALID_VALUES.slice(0, shift),
    ];

    const created = (await pipe.transform(
      buildCreatePayload({ stageOptions: { tiebreakers: [...rotated] } }),
      { type: 'body', metatype: CreateTournamentDto },
    )) as CreateTournamentDto;
    assert.deepEqual(
      created.stages![0].stageOptions!.tiebreakers,
      rotated,
      `Create DTO preserved rotated order (shift=${shift})`,
    );

    const updated = (await pipe.transform(
      buildUpdatePayload({ stageOptions: { tiebreakers: [...rotated] } }),
      { type: 'body', metatype: UpdateTournamentDto },
    )) as UpdateTournamentDto;
    assert.deepEqual(
      updated.stages![0].stageOptions!.tiebreakers,
      rotated,
      `Update DTO preserved rotated order (shift=${shift})`,
    );

    const configured = (await pipe.transform(
      buildConfigurePayload({ stageOptions: { tiebreakers: [...rotated] } }),
      { type: 'body', metatype: ConfigureStageDto },
    )) as ConfigureStageDto;
    assert.deepEqual(
      configured.stageOptions!.tiebreakers,
      rotated,
      `ConfigureStage DTO preserved rotated order (shift=${shift})`,
    );
  }

  // Single-element check for every one of the 7 valid values and reversed full array
  for (const val of VALID_VALUES) {
    const cfg = (await pipe.transform(
      buildConfigurePayload({ stageOptions: { tiebreakers: [val] } }),
      { type: 'body', metatype: ConfigureStageDto },
    )) as ConfigureStageDto;
    assert.deepEqual(cfg.stageOptions!.tiebreakers, [val]);
  }
  const reversed = [...VALID_VALUES].reverse();
  const createdReversed = (await pipe.transform(
    buildCreatePayload({ stageOptions: { tiebreakers: [...reversed] } }),
    { type: 'body', metatype: CreateTournamentDto },
  )) as CreateTournamentDto;
  assert.deepEqual(createdReversed.stages![0].stageOptions!.tiebreakers, reversed);
  console.log('  ✓ All 7 values, every position, and exact ordering preserved across all 3 DTOs');

  console.log('\n[Test 2] Explicit empty array [] accepted as points-only across create, update, and configure-stage');
  {
    const createdEmpty = (await pipe.transform(
      buildCreatePayload({ stageOptions: { tiebreakers: [] } }),
      { type: 'body', metatype: CreateTournamentDto },
    )) as CreateTournamentDto;
    assert.deepEqual(createdEmpty.stages![0].stageOptions!.tiebreakers, []);

    const updatedEmpty = (await pipe.transform(
      buildUpdatePayload({ stageOptions: { tiebreakers: [] } }),
      { type: 'body', metatype: UpdateTournamentDto },
    )) as UpdateTournamentDto;
    assert.deepEqual(updatedEmpty.stages![0].stageOptions!.tiebreakers, []);

    const configuredEmpty = (await pipe.transform(
      buildConfigurePayload({ stageOptions: { tiebreakers: [] } }),
      { type: 'body', metatype: ConfigureStageDto },
    )) as ConfigureStageDto;
    assert.deepEqual(configuredEmpty.stageOptions!.tiebreakers, []);

    const viaOptionsAlias = (await pipe.transform(
      buildConfigurePayload({ options: { tiebreakers: [] } }),
      { type: 'body', metatype: ConfigureStageDto },
    )) as ConfigureStageDto;
    assert.deepEqual(viaOptionsAlias.options!.tiebreakers, []);
  }
  console.log('  ✓ Explicit empty array [] accepted and preserved on all DTO paths');

  console.log('\n[Test 3] Duplicate values rejected (HTTP 400) — never silently deduplicated');
  const duplicatePayloads = [
    ['WINS', 'WINS'],
    ['HEAD_TO_HEAD', 'POINTS_FOR', 'HEAD_TO_HEAD'],
    ['BUCHHOLZ', 'SONNEBORN_BERGER', 'BUCHHOLZ'],
  ];
  for (const dup of duplicatePayloads) {
    await expectBadRequest(
      pipe,
      buildCreatePayload({ stageOptions: { tiebreakers: dup } }),
      CreateTournamentDto,
      `Create duplicate ${JSON.stringify(dup)}`,
    );
    await expectBadRequest(
      pipe,
      buildUpdatePayload({ stageOptions: { tiebreakers: dup } }),
      UpdateTournamentDto,
      `Update duplicate ${JSON.stringify(dup)}`,
    );
    await expectBadRequest(
      pipe,
      buildConfigurePayload({ stageOptions: { tiebreakers: dup } }),
      ConfigureStageDto,
      `ConfigureStage duplicate ${JSON.stringify(dup)}`,
    );
    await expectBadRequest(
      pipe,
      buildUpdatePayload({ options: { tiebreakers: dup } }),
      UpdateTournamentDto,
      `Update options alias duplicate ${JSON.stringify(dup)}`,
    );
  }
  console.log('  ✓ Adjacent and non-adjacent duplicate tiebreakers rejected with 400');

  console.log('\n[Test 4] Invalid string values & mixed valid/invalid arrays rejected (HTTP 400) — never silently dropped');
  const invalidArrays: any[] = [
    ['INVALID'],
    ['POINTS'],
    ['NONE'],
    ['GOAL_DIFFERENCE'],
    ['wins'],
    [' WINS '],
    ['head_to_head'],
    [''],
    ['WINS', 'BOGUS'],
    ['HEAD_TO_HEAD', 'POINTS', 'WINS'],
    [123],
    ['WINS', 123],
    [null],
    [undefined],
    [true],
    [{}],
  ];
  for (const arr of invalidArrays) {
    await expectBadRequest(
      pipe,
      buildCreatePayload({ stageOptions: { tiebreakers: arr } }),
      CreateTournamentDto,
      `Create invalid array ${JSON.stringify(arr)}`,
    );
    await expectBadRequest(
      pipe,
      buildUpdatePayload({ stageOptions: { tiebreakers: arr } }),
      UpdateTournamentDto,
      `Update invalid array ${JSON.stringify(arr)}`,
    );
    await expectBadRequest(
      pipe,
      buildConfigurePayload({ stageOptions: { tiebreakers: arr } }),
      ConfigureStageDto,
      `ConfigureStage invalid array ${JSON.stringify(arr)}`,
    );
    await expectBadRequest(
      pipe,
      buildConfigurePayload({ options: { tiebreakers: arr } }),
      ConfigureStageDto,
      `ConfigureStage options alias invalid array ${JSON.stringify(arr)}`,
    );
  }
  console.log('  ✓ All invalid/case-mismatched/mixed/non-string tiebreakers rejected with 400');

  console.log('\n[Test 5] Non-array tiebreakers & non-object stageOptions rejected (HTTP 400)');
  const nonArrays: any[] = [
    'WINS',
    'HEAD_TO_HEAD',
    '',
    123,
    0,
    true,
    false,
    null,
    {},
    { 0: 'WINS' },
  ];
  for (const nonArr of nonArrays) {
    await expectBadRequest(
      pipe,
      buildCreatePayload({ stageOptions: { tiebreakers: nonArr } }),
      CreateTournamentDto,
      `Create non-array tiebreakers ${JSON.stringify(nonArr)}`,
    );
    await expectBadRequest(
      pipe,
      buildUpdatePayload({ stageOptions: { tiebreakers: nonArr } }),
      UpdateTournamentDto,
      `Update non-array tiebreakers ${JSON.stringify(nonArr)}`,
    );
    await expectBadRequest(
      pipe,
      buildConfigurePayload({ stageOptions: { tiebreakers: nonArr } }),
      ConfigureStageDto,
      `ConfigureStage non-array tiebreakers ${JSON.stringify(nonArr)}`,
    );
  }

  for (const badStageOpts of ['WINS', 42, true, ['WINS']]) {
    await expectBadRequest(
      pipe,
      buildCreatePayload({ stageOptions: badStageOpts }),
      CreateTournamentDto,
      `Create non-object stageOptions ${JSON.stringify(badStageOpts)}`,
    );
    await expectBadRequest(
      pipe,
      buildConfigurePayload({ options: badStageOpts }),
      ConfigureStageDto,
      `ConfigureStage non-object options ${JSON.stringify(badStageOpts)}`,
    );
  }
  console.log('  ✓ All non-array tiebreakers & non-object stageOptions rejected with 400');

  console.log('\n[Test 6] Unrelated stageOptions fields & omitted tiebreakers remain compatible');
  {
    const unrelatedOptions = {
      groupCount: 4,
      groupsCount: 4,
      numGroups: 4,
      roundRobinType: 'single',
      qualificationCount: 2,
      qualifiersPerGroup: 2,
      swissRounds: 5,
      matchFormat: 'BO3',
      allowDraws: true,
      thirdPlaceMatch: true,
      tiebreakMethod: 'HEAD_TO_HEAD',
      customStageSetting: 'preserved-value',
    };

    const createdUnrelated = (await pipe.transform(
      buildCreatePayload({
        stageOptions: { ...unrelatedOptions, tiebreakers: ['SCORE_DIFFERENCE', 'WINS'] },
        options: { ...unrelatedOptions },
      }),
      { type: 'body', metatype: CreateTournamentDto },
    )) as CreateTournamentDto;
    assert.deepEqual(createdUnrelated.stages![0].stageOptions, {
      ...unrelatedOptions,
      tiebreakers: ['SCORE_DIFFERENCE', 'WINS'],
    });
    assert.deepEqual(createdUnrelated.stages![0].options, unrelatedOptions);

    const updatedOmitted = (await pipe.transform(
      buildUpdatePayload({ stageOptions: { thirdPlaceMatch: true, customFlag: 1 } }),
      { type: 'body', metatype: UpdateTournamentDto },
    )) as UpdateTournamentDto;
    assert.deepEqual(updatedOmitted.stages![0].stageOptions, {
      thirdPlaceMatch: true,
      customFlag: 1,
    });

    const configuredEmptyObj = (await pipe.transform(
      buildConfigurePayload({ stageOptions: {} }),
      { type: 'body', metatype: ConfigureStageDto },
    )) as ConfigureStageDto;
    assert.deepEqual(configuredEmptyObj.stageOptions, {});
  }
  console.log('  ✓ Unrelated existing and custom stageOptions fields accepted & preserved');

  console.log('\n[Test 7] Direct StageOptionsDto class-validator checks');
  {
    const validDto = plainToInstance(StageOptionsDto, {
      tiebreakers: ['POINTS_FOR', 'BUCHHOLZ'],
    });
    assert.equal(validateSync(validDto).length, 0);

    const invalidDto = plainToInstance(StageOptionsDto, {
      tiebreakers: ['POINTS_FOR', 'POINTS_FOR'],
    });
    assert(validateSync(invalidDto).length > 0);
  }
  console.log('  ✓ Direct StageOptionsDto validation works identically');

  console.log('\n====================================================================');
  console.log('ALL STAGE TIEBREAKERS STRICT DTO VALIDATION TESTS PASSED!');
  console.log('====================================================================');
}

runTests().catch((err) => {
  console.error('\nDTO Validation Verification Failed:', err);
  process.exit(1);
});
