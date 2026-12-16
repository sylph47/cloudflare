import { TournamentsService } from '../src/modules/tournaments/tournaments.service';
import { TournamentFormat, SeedingMethod, RegistrationStatus } from '@prisma/client';

async function runTests() {
  console.log('================================================================');
  console.log('STARTING GROUP GENERATION ENGINE VERIFICATION');
  console.log('================================================================');

  let groupsDeleted = false;
  const createdGroups: any[] = [];

  const dummyPrisma: any = {
    tournament: {
      findUnique: async (arg: any) => {
        return {
          id: 'tournament-id',
          format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
          organizerProfile: {
            userId: 'organizer-user-id',
          },
          ruleSet: {
            groupCount: 4,
            seedingMethod: SeedingMethod.REGISTRATION_ORDER,
          },
          groups: [], // initially empty
        };
      },
    },
    registration: {
      findMany: async (arg: any) => {
        // Return 10 approved registrations
        return Array.from({ length: 10 }, (_, i) => ({
          id: `reg-${i + 1}`,
          createdAt: new Date(2026, 7, 18, 8, i),
          playerProfile: {
            isVerified: i % 2 === 0,
          },
          seed: i + 1,
        }));
      },
    },
    tournamentGroup: {
      deleteMany: async () => {
        groupsDeleted = true;
      },
      create: async (arg: any) => {
        createdGroups.push(arg.data);
        return { id: `group-id-${createdGroups.length}`, ...arg.data };
      },
      findMany: async (arg: any) => {
        // Return simulated groups based on what was created
        return createdGroups;
      },
    },
    $transaction: async (cb: any) => {
      return cb(dummyPrisma);
    },
  };

  const service = new TournamentsService(dummyPrisma);

  console.log('\n[TEST 1] Correct Snake Seeding with 10 participants into 4 groups');
  const result = await service.generateGroups('tournament-id', 'organizer-user-id');

  // Let's verify groups
  if (createdGroups.length !== 4) {
    throw new Error(`Expected 4 groups, got ${createdGroups.length}`);
  }

  // Group names: Group A, Group B, Group C, Group D
  const expectedNames = ['Group A', 'Group B', 'Group C', 'Group D'];
  createdGroups.forEach((g, idx) => {
    if (g.name !== expectedNames[idx]) {
      throw new Error(`Expected group name ${expectedNames[idx]}, got ${g.name}`);
    }
  });

  // Verify Snake Seeding:
  // participants: reg-1 to reg-10 (sorted by createdAt)
  // round 0 (i=0..3): reg-1 -> G0, reg-2 -> G1, reg-3 -> G2, reg-4 -> G3
  // round 1 (i=4..7): reg-5 -> G3, reg-6 -> G2, reg-7 -> G1, reg-8 -> G0
  // round 2 (i=8..9): reg-9 -> G0, reg-10 -> G1
  // Expected distributions:
  // G0 (Group A): [reg-1, reg-8, reg-9] (size 3)
  // G1 (Group B): [reg-2, reg-7, reg-10] (size 3)
  // G2 (Group C): [reg-3, reg-6] (size 2)
  // G3 (Group D): [reg-4, reg-5] (size 2)

  const group0Participants = createdGroups[0].participants.create.map((p: any) => p.registrationId);
  const group1Participants = createdGroups[1].participants.create.map((p: any) => p.registrationId);
  const group2Participants = createdGroups[2].participants.create.map((p: any) => p.registrationId);
  const group3Participants = createdGroups[3].participants.create.map((p: any) => p.registrationId);

  if (JSON.stringify(group0Participants) !== JSON.stringify(['reg-1', 'reg-8', 'reg-9'])) {
    throw new Error(`Group A assignments incorrect: ${JSON.stringify(group0Participants)}`);
  }
  if (JSON.stringify(group1Participants) !== JSON.stringify(['reg-2', 'reg-7', 'reg-10'])) {
    throw new Error(`Group B assignments incorrect: ${JSON.stringify(group1Participants)}`);
  }
  if (JSON.stringify(group2Participants) !== JSON.stringify(['reg-3', 'reg-6'])) {
    throw new Error(`Group C assignments incorrect: ${JSON.stringify(group2Participants)}`);
  }
  if (JSON.stringify(group3Participants) !== JSON.stringify(['reg-4', 'reg-5'])) {
    throw new Error(`Group D assignments incorrect: ${JSON.stringify(group3Participants)}`);
  }

  console.log('  ✓ Successfully verified correct snake seeding and group size difference is at most 1.');

  console.log('\n[TEST 2] Reject generation if format is not GROUP_STAGE_PLAYOFFS');
  dummyPrisma.tournament.findUnique = async () => ({
    id: 'tournament-id',
    format: TournamentFormat.SINGLE_ELIMINATION,
    organizerProfile: { userId: 'organizer-user-id' },
    ruleSet: { groupCount: 4 },
    groups: [],
  });

  try {
    await service.generateGroups('tournament-id', 'organizer-user-id');
    throw new Error('Should have rejected non-GROUP_STAGE_PLAYOFFS format');
  } catch (err: any) {
    if (err.message.includes('Tournament format must be GROUP_STAGE_PLAYOFFS')) {
      console.log('  ✓ Correctly rejected unsupported tournament format.');
    } else {
      throw err;
    }
  }

  console.log('\n[TEST 3] Reject generation if groupCount is not configured');
  dummyPrisma.tournament.findUnique = async () => ({
    id: 'tournament-id',
    format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
    organizerProfile: { userId: 'organizer-user-id' },
    ruleSet: { groupCount: null },
    groups: [],
  });

  try {
    await service.generateGroups('tournament-id', 'organizer-user-id');
    throw new Error('Should have rejected missing groupCount');
  } catch (err: any) {
    if (err.message.includes('groupCount must be configured')) {
      console.log('  ✓ Correctly rejected missing/null groupCount.');
    } else {
      throw err;
    }
  }

  console.log('\n[TEST 4] Reject generation if participants count is less than groupCount');
  dummyPrisma.tournament.findUnique = async () => ({
    id: 'tournament-id',
    format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
    organizerProfile: { userId: 'organizer-user-id' },
    ruleSet: { groupCount: 4, seedingMethod: SeedingMethod.REGISTRATION_ORDER },
    groups: [],
  });
  dummyPrisma.registration.findMany = async () => [
    { id: 'reg-1', createdAt: new Date() },
    { id: 'reg-2', createdAt: new Date() },
  ]; // only 2 participants, G = 4

  try {
    await service.generateGroups('tournament-id', 'organizer-user-id');
    throw new Error('Should have rejected participant count less than groupCount');
  } catch (err: any) {
    if (err.message.includes('Registered participants must be at least')) {
      console.log('  ✓ Correctly rejected when participant count is less than groupCount.');
    } else {
      throw err;
    }
  }

  console.log('\n[TEST 5] Reject generation if groups already exist (unless forced)');
  dummyPrisma.tournament.findUnique = async () => ({
    id: 'tournament-id',
    format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
    organizerProfile: { userId: 'organizer-user-id' },
    ruleSet: { groupCount: 4, seedingMethod: SeedingMethod.REGISTRATION_ORDER },
    groups: [{ id: 'existing-group-id' }], // existing groups
  });

  try {
    await service.generateGroups('tournament-id', 'organizer-user-id');
    throw new Error('Should have rejected due to existing groups');
  } catch (err: any) {
    if (err.message.includes('Groups have already been generated')) {
      console.log('  ✓ Correctly rejected when groups already exist without forceRegenerate.');
    } else {
      throw err;
    }
  }

  console.log('\n[TEST 6] Allow generation if groups exist but forceRegenerate=true');
  groupsDeleted = false;
  createdGroups.length = 0; // reset
  dummyPrisma.registration.findMany = async () => Array.from({ length: 10 }, (_, i) => ({ id: `reg-${i+1}`, createdAt: new Date() }));
  
  await service.generateGroups('tournament-id', 'organizer-user-id', true);
  if (!groupsDeleted) {
    throw new Error('Expected existing groups to be deleted on force regeneration');
  }
  if (createdGroups.length !== 4) {
    throw new Error('Expected 4 new groups to be created');
  }
  console.log('  ✓ Correctly deleted and regenerated groups when forceRegenerate=true.');

  console.log('\n================================================================');
  console.log('ALL GROUP GENERATION ENGINE TESTS PASSED SUCCESSFULLY! ✓');
  console.log('================================================================');
}

runTests().catch((err) => {
  console.error('\nTest run failed:', err);
  process.exit(1);
});
