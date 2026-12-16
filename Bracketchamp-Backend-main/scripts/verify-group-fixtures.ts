import { TournamentsService } from '../src/modules/tournaments/tournaments.service';
import { RoundRobinFixtureService } from '../src/modules/round-robin/round-robin-fixture.service';
import { RoundRobinStandingsService } from '../src/modules/round-robin/round-robin-standings.service';
import { RoundRobinValidationService } from '../src/modules/round-robin/round-robin-validation.service';
import { RoundRobinTieBreakerService } from '../src/modules/round-robin/round-robin-tiebreaker.service';
import { TournamentFormat, SeedingMethod, RegistrationStatus, TournamentStatus, MatchStatus } from '@prisma/client';

async function runTests() {
  console.log('================================================================');
  console.log('STARTING GROUP ROUND ROBIN FIXTURE GENERATION VERIFICATION');
  console.log('================================================================');

  let matchesDeleted = false;
  let standingsDeleted = false;
  let roundsDeleted = false;

  const createdMatches: any[] = [];
  const createdStandings: any[] = [];
  const createdRounds: any[] = [];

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
            groupCount: 2,
            seedingMethod: SeedingMethod.REGISTRATION_ORDER,
            roundRobinType: 'SINGLE',
            rrHomeAway: false,
          },
          groups: [
            {
              id: 'group-a',
              name: 'Group A',
              participants: [
                { id: 'gp-1', registration: { id: 'reg-1', seed: 1, status: 'APPROVED' } },
                { id: 'gp-2', registration: { id: 'reg-2', seed: 2, status: 'APPROVED' } },
                { id: 'gp-3', registration: { id: 'reg-3', seed: 3, status: 'APPROVED' } }, // Odd number of participants -> requires BYE
              ],
            },
            {
              id: 'group-b',
              name: 'Group B',
              participants: [
                { id: 'gp-4', registration: { id: 'reg-4', seed: 4, status: 'APPROVED' } },
                { id: 'gp-5', registration: { id: 'reg-5', seed: 5, status: 'APPROVED' } },
              ],
            },
          ],
        };
      },
    },
    tournamentStage: {
      findFirst: async (arg: any) => {
        return { id: 'stage-id', format: TournamentFormat.GROUP_STAGE_PLAYOFFS };
      },
      findUnique: async (arg: any) => {
        return {
          id: 'stage-id',
          format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
          tournament: {
            id: 'tournament-id',
            registrations: [
              { id: 'reg-1', seed: 1, status: 'APPROVED' },
              { id: 'reg-2', seed: 2, status: 'APPROVED' },
              { id: 'reg-3', seed: 3, status: 'APPROVED' },
              { id: 'reg-4', seed: 4, status: 'APPROVED' },
              { id: 'reg-5', seed: 5, status: 'APPROVED' },
            ],
            ruleSet: {
              groupCount: 2,
              seedingMethod: SeedingMethod.REGISTRATION_ORDER,
              roundRobinType: 'SINGLE',
              rrHomeAway: false,
              rrWinPoints: 3.0,
              rrDrawPoints: 1.0,
              rrLossPoints: 0.0,
            },
          },
        };
      },
      create: async (arg: any) => {
        return { id: 'stage-id', ...arg.data };
      },
    },
    bracketMatch: {
      findMany: async (arg: any) => {
        return createdMatches;
      },
      deleteMany: async (arg: any) => {
        matchesDeleted = true;
        createdMatches.length = 0; // clear
      },
      createMany: async (arg: any) => {
        createdMatches.push(...arg.data);
      },
    },
    roundRobinStanding: {
      deleteMany: async (arg: any) => {
        standingsDeleted = true;
        createdStandings.length = 0; // clear
      },
      upsert: async (arg: any) => {
        const id = `standing-${arg.where.stageId_registrationId.registrationId}`;
        const existingIdx = createdStandings.findIndex(s => s.registrationId === arg.where.stageId_registrationId.registrationId);
        const data = {
          id,
          stageId: arg.where.stageId_registrationId.stageId,
          registrationId: arg.where.stageId_registrationId.registrationId,
          ...arg.create,
        };
        if (existingIdx >= 0) {
          createdStandings[existingIdx] = data;
        } else {
          createdStandings.push(data);
        }
        return data;
      },
    },
    roundRobinRound: {
      deleteMany: async (arg: any) => {
        roundsDeleted = true;
        createdRounds.length = 0; // clear
      },
      create: async (arg: any) => {
        const r = { id: `round-${arg.data.roundNumber}`, ...arg.data };
        createdRounds.push(r);
        return r;
      },
    },
    groupParticipant: {
      findMany: async (arg: any) => {
        const groupId = arg.where.groupId;
        if (groupId === 'group-a') {
          return [
            { id: 'gp-1', registration: { id: 'reg-1', seed: 1, status: 'APPROVED' } },
            { id: 'gp-2', registration: { id: 'reg-2', seed: 2, status: 'APPROVED' } },
            { id: 'gp-3', registration: { id: 'reg-3', seed: 3, status: 'APPROVED' } },
          ];
        } else if (groupId === 'group-b') {
          return [
            { id: 'gp-4', registration: { id: 'reg-4', seed: 4, status: 'APPROVED' } },
            { id: 'gp-5', registration: { id: 'reg-5', seed: 5, status: 'APPROVED' } },
          ];
        }
        return [];
      },
    },
    $transaction: async (cb: any) => {
      return cb(dummyPrisma);
    },
  };

  const validationService = new RoundRobinValidationService(dummyPrisma);
  const tieBreakerService = new RoundRobinTieBreakerService();
  const fixtureService = new RoundRobinFixtureService(dummyPrisma, validationService);
  const standingsService = new RoundRobinStandingsService(dummyPrisma, validationService, tieBreakerService);
  const service = new TournamentsService(dummyPrisma, fixtureService, standingsService);

  console.log('\n[TEST 1] Correct Group Round Robin Fixture and Standings Generation');
  const result = await service.generateGroupFixtures('tournament-id', 'organizer-user-id');

  console.log(`  - Returned Total Rounds: ${result.totalRounds}`);
  console.log(`  - Generated matches count: ${createdMatches.length}`);
  console.log(`  - Generated standings count: ${createdStandings.length}`);

  // Max group size is 3 (Group A has 3, Group B has 2).
  // For group size 3 (odd), rounds is 3.
  if (result.totalRounds !== 3) {
    throw new Error(`Expected 3 rounds, got ${result.totalRounds}`);
  }

  // Group A should have generated fixtures.
  // Group A (3 participants): requires 3 rounds.
  // Each round in Group A should have 1 real match + 1 BYE match = 2 matches.
  // Total matches for Group A = 3 rounds * 2 matches/round = 6 matches.
  const groupAMatches = createdMatches.filter(m => m.groupId === 'group-a');
  if (groupAMatches.length !== 6) {
    throw new Error(`Expected 6 matches for Group A, got ${groupAMatches.length}`);
  }

  // Verify group-a matches have correct fields and BYE matches
  const groupAByes = groupAMatches.filter(m => m.isBye);
  if (groupAByes.length !== 3) {
    throw new Error(`Expected 3 BYE matches in Group A, got ${groupAByes.length}`);
  }

  // Group B (2 participants): requires 1 round * 1 match = 1 match.
  // In the max-size of 3 rounds, Group B participants only play in Round 1.
  // Wait, let's look at Group B's matches.
  const groupBMatches = createdMatches.filter(m => m.groupId === 'group-b');
  // Group B has 2 participants. 2 is even. Number of rounds is 2 - 1 = 1 round.
  // So Group B generates pairings for Round 1, and no pairings for Round 2 and Round 3.
  if (groupBMatches.length !== 1) {
    throw new Error(`Expected 1 match for Group B, got ${groupBMatches.length}`);
  }

  // Ensure all generated matches are correctly linked to a group
  createdMatches.forEach((m, idx) => {
    if (!m.groupId) {
      throw new Error(`Match at index ${idx} is missing groupId assignment.`);
    }
  });

  // Ensure standings records are correctly initialized with `groupId`
  if (createdStandings.length !== 5) { // 3 from Group A + 2 from Group B
    throw new Error(`Expected 5 standing records, got ${createdStandings.length}`);
  }

  createdStandings.forEach((s) => {
    if (!s.groupId) {
      throw new Error(`Standing for registration ${s.registrationId} is missing groupId assignment.`);
    }
    if (s.registrationId === 'reg-1' || s.registrationId === 'reg-2' || s.registrationId === 'reg-3') {
      if (s.groupId !== 'group-a') {
        throw new Error(`Standing for ${s.registrationId} should be in group-a, got ${s.groupId}`);
      }
    } else {
      if (s.groupId !== 'group-b') {
        throw new Error(`Standing for ${s.registrationId} should be in group-b, got ${s.groupId}`);
      }
    }
  });

  console.log('  ✓ Successfully verified independent fixtures and standings generation with correct groupIds and BYEs.');

  console.log('\n[TEST 2] Reject generation if format is not GROUP_STAGE_PLAYOFFS');
  dummyPrisma.tournament.findUnique = async () => ({
    id: 'tournament-id',
    format: TournamentFormat.SINGLE_ELIMINATION,
    organizerProfile: { userId: 'organizer-user-id' },
    ruleSet: { roundRobinType: 'SINGLE' },
    groups: [{ id: 'group-a', name: 'Group A', participants: [1, 2] }],
  });

  try {
    await service.generateGroupFixtures('tournament-id', 'organizer-user-id');
    throw new Error('Should have rejected non-GROUP_STAGE_PLAYOFFS format');
  } catch (err: any) {
    if (err.message.includes('Tournament format must be GROUP_STAGE_PLAYOFFS')) {
      console.log('  ✓ Correctly rejected unsupported tournament format.');
    } else {
      throw err;
    }
  }

  console.log('\n[TEST 3] Reject generation if groups do not exist');
  dummyPrisma.tournament.findUnique = async () => ({
    id: 'tournament-id',
    format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
    organizerProfile: { userId: 'organizer-user-id' },
    ruleSet: { roundRobinType: 'SINGLE' },
    groups: [], // empty groups
  });

  try {
    await service.generateGroupFixtures('tournament-id', 'organizer-user-id');
    throw new Error('Should have rejected because groups do not exist');
  } catch (err: any) {
    if (err.message.includes('Groups must be generated before generating fixtures')) {
      console.log('  ✓ Correctly rejected when groups have not been generated.');
    } else {
      throw err;
    }
  }

  console.log('\n[TEST 4] Reject generation if any group has less than two participants');
  dummyPrisma.tournament.findUnique = async () => ({
    id: 'tournament-id',
    format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
    organizerProfile: { userId: 'organizer-user-id' },
    ruleSet: { roundRobinType: 'SINGLE' },
    groups: [
      { id: 'group-a', name: 'Group A', participants: [{ id: 'gp-1' }] }, // only 1 participant
    ],
  });

  try {
    await service.generateGroupFixtures('tournament-id', 'organizer-user-id');
    throw new Error('Should have rejected group with only 1 participant');
  } catch (err: any) {
    if (err.message.includes('must contain at least two participants')) {
      console.log('  ✓ Correctly rejected group with less than two participants.');
    } else {
      throw err;
    }
  }

  console.log('\n================================================================');
  console.log('ALL GROUP FIXTURE GENERATION ENGINE TESTS PASSED SUCCESSFULLY! ✓');
  console.log('================================================================');
}

runTests().catch((err) => {
  console.error('\nTest run failed:', err);
  process.exit(1);
});
