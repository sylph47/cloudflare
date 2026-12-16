import { TournamentsService } from '../src/modules/tournaments/tournaments.service';
import { CreateTournamentDto } from '../src/modules/tournaments/dto/create-tournament.dto';
import { UpdateTournamentDto } from '../src/modules/tournaments/dto/update-tournament.dto';
import { TournamentFormat, TournamentType, TournamentStatus } from '@prisma/client';

async function runTests() {
  console.log('================================================================');
  console.log('STARTING GROUP STAGE + PLAYOFFS CONFIGURATION VERIFICATION');
  console.log('================================================================');

  const dummyPrisma: any = {
    organizerProfile: {
      findUnique: async () => ({ id: 'organizer-id' }),
    },
    tournament: {
      findUnique: async () => null,
      create: async () => ({}),
      update: async () => ({}),
    },
  };

  const service = new TournamentsService(dummyPrisma);

  // Helper mock DTO generator
  const createMockDto = (format: TournamentFormat, groupCount?: number, qualifiersPerGroup?: number, playoffFormat?: TournamentFormat): CreateTournamentDto => {
    return {
      name: 'Test Tournament',
      gameTitle: 'Chess',
      format,
      type: TournamentType.SOLO,
      groupCount,
      qualifiersPerGroup,
      playoffFormat,
      settings: {
        maxParticipants: 16,
        minParticipants: 4,
      },
    };
  };

  const updateMockDto = (format: TournamentFormat, groupCount?: number, qualifiersPerGroup?: number, playoffFormat?: TournamentFormat): UpdateTournamentDto => {
    return {
      format,
      groupCount,
      qualifiersPerGroup,
      playoffFormat,
    };
  };

  console.log('\n[TEST 1] Missing groupCount for GROUP_STAGE_PLAYOFFS');
  try {
    const dto = createMockDto(TournamentFormat.GROUP_STAGE_PLAYOFFS, undefined, 2, TournamentFormat.SINGLE_ELIMINATION);
    await service.create('user-id', dto);
    throw new Error('Test failed: should have thrown BadRequestException');
  } catch (err: any) {
    if (err.message.includes('groupCount is required')) {
      console.log('  ✓ Correctly rejected missing groupCount.');
    } else {
      throw err;
    }
  }

  console.log('\n[TEST 2] groupCount < 2');
  try {
    const dto = createMockDto(TournamentFormat.GROUP_STAGE_PLAYOFFS, 1, 2, TournamentFormat.SINGLE_ELIMINATION);
    await service.create('user-id', dto);
    throw new Error('Test failed: should have thrown BadRequestException');
  } catch (err: any) {
    if (err.message.includes('groupCount must be at least 2')) {
      console.log('  ✓ Correctly rejected groupCount < 2.');
    } else {
      throw err;
    }
  }

  console.log('\n[TEST 3] Missing qualifiersPerGroup');
  try {
    const dto = createMockDto(TournamentFormat.GROUP_STAGE_PLAYOFFS, 2, undefined, TournamentFormat.SINGLE_ELIMINATION);
    await service.create('user-id', dto);
    throw new Error('Test failed: should have thrown BadRequestException');
  } catch (err: any) {
    if (err.message.includes('qualifiersPerGroup is required')) {
      console.log('  ✓ Correctly rejected missing qualifiersPerGroup.');
    } else {
      throw err;
    }
  }

  console.log('\n[TEST 4] qualifiersPerGroup < 1');
  try {
    const dto = createMockDto(TournamentFormat.GROUP_STAGE_PLAYOFFS, 2, 0, TournamentFormat.SINGLE_ELIMINATION);
    await service.create('user-id', dto);
    throw new Error('Test failed: should have thrown BadRequestException');
  } catch (err: any) {
    if (err.message.includes('qualifiersPerGroup must be at least 1')) {
      console.log('  ✓ Correctly rejected qualifiersPerGroup < 1.');
    } else {
      throw err;
    }
  }

  console.log('\n[TEST 5] Missing playoffFormat');
  try {
    const dto = createMockDto(TournamentFormat.GROUP_STAGE_PLAYOFFS, 2, 2, undefined);
    await service.create('user-id', dto);
    throw new Error('Test failed: should have thrown BadRequestException');
  } catch (err: any) {
    if (err.message.includes('playoffFormat is required')) {
      console.log('  ✓ Correctly rejected missing playoffFormat.');
    } else {
      throw err;
    }
  }

  console.log('\n[TEST 6] Invalid playoffFormat (must be SINGLE_ELIMINATION or DOUBLE_ELIMINATION)');
  try {
    const dto = createMockDto(TournamentFormat.GROUP_STAGE_PLAYOFFS, 2, 2, TournamentFormat.SWISS);
    await service.create('user-id', dto);
    throw new Error('Test failed: should have thrown BadRequestException');
  } catch (err: any) {
    if (err.message.includes('playoffFormat must be either SINGLE_ELIMINATION or DOUBLE_ELIMINATION')) {
      console.log('  ✓ Correctly rejected invalid playoffFormat.');
    } else {
      throw err;
    }
  }

  console.log('\n[TEST 7] Invalid qualifiers multiplier count (e.g. 2 * 3 = 6 qualifiers)');
  try {
    const dto = createMockDto(TournamentFormat.GROUP_STAGE_PLAYOFFS, 2, 3, TournamentFormat.SINGLE_ELIMINATION);
    await service.create('user-id', dto);
    throw new Error('Test failed: should have thrown BadRequestException');
  } catch (err: any) {
    if (err.message.includes('must be supported by playoff engines')) {
      console.log('  ✓ Correctly rejected unsupported total qualifiers count (6).');
    } else {
      throw err;
    }
  }

  console.log('\n[TEST 8] Valid GROUP_STAGE_PLAYOFFS creation (e.g. 2 * 2 = 4 qualifiers)');
  let createPayload: any = null;
  dummyPrisma.tournament.create = async (arg: any) => {
    createPayload = arg.data;
    const ruleSet = arg.data.ruleSet?.create ? { ...arg.data.ruleSet.create } : null;
    const { ruleSet: _, ...rest } = arg.data;
    return { id: 'tournament-id', ...rest, ruleSet };
  };

  const validDto = createMockDto(TournamentFormat.GROUP_STAGE_PLAYOFFS, 2, 2, TournamentFormat.SINGLE_ELIMINATION);
  const validResult = await service.create('user-id', validDto);

  if (
    validResult.groupCount === 2 &&
    validResult.qualifiersPerGroup === 2 &&
    validResult.playoffFormat === TournamentFormat.SINGLE_ELIMINATION &&
    validResult.format === TournamentFormat.GROUP_STAGE_PLAYOFFS
  ) {
    console.log('  ✓ Successfully created tournament with groupCount=2, qualifiersPerGroup=2, playoffFormat=SINGLE_ELIMINATION.');
  } else {
    throw new Error('Created tournament fields are incorrect or missing!');
  }

  console.log('\n[TEST 9] Other formats remain unaffected');
  const otherDto = createMockDto(TournamentFormat.SINGLE_ELIMINATION, undefined, undefined, undefined);
  await service.create('user-id', otherDto);
  console.log('  ✓ Successfully created SINGLE_ELIMINATION tournament without group parameters.');

  console.log('\n[TEST 10] Validation on update');
  const existingTournament: any = {
    id: 'tournament-id',
    organizerProfileId: 'organizer-id',
    organizerProfile: {
      id: 'organizer-id',
      userId: 'user-id',
    },
    format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
    ruleSet: {
      groupCount: 2,
      qualifiersPerGroup: 2,
      playoffFormat: TournamentFormat.SINGLE_ELIMINATION,
    },
  };

  dummyPrisma.tournament.findUnique = async () => existingTournament;
  dummyPrisma.tournament.update = async (arg: any) => {
    const ruleSetUpsert = arg.data.ruleSet?.upsert;
    let ruleSet = existingTournament.ruleSet;
    if (ruleSetUpsert) {
      const updateFields = ruleSetUpsert.update;
      const filteredUpdateFields = Object.keys(updateFields).reduce((acc, key) => {
        if (updateFields[key] !== undefined) {
          acc[key] = updateFields[key];
        }
        return acc;
      }, {} as any);
      ruleSet = { ...ruleSet, ...filteredUpdateFields };
    }
    const { ruleSet: _, ...rest } = arg.data;
    return { ...existingTournament, ...rest, ruleSet };
  };

  try {
    // Attempt invalid update: groupCount * qualifiersPerGroup = 2 * 3 = 6
    const invalidUpdateDto = updateMockDto(TournamentFormat.GROUP_STAGE_PLAYOFFS, undefined, 3, undefined);
    await service.update('tournament-id', 'user-id', invalidUpdateDto);
    throw new Error('Test failed: should have thrown BadRequestException');
  } catch (err: any) {
    if (err.message.includes('must be supported by playoff engines')) {
      console.log('  ✓ Correctly rejected invalid total qualifiers on update.');
    } else {
      throw err;
    }
  }

  console.log('\n================================================================');
  console.log('ALL GROUP STAGE + PLAYOFFS CONFIGURATION TESTS PASSED SUCCESSFULLY! ✓');
  console.log('================================================================');
}

runTests().catch((err) => {
  console.error('Test run failed:', err);
  process.exit(1);
});
