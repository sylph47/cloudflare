import { RoundRobinValidationService } from '../src/modules/round-robin/round-robin-validation.service';
import { RoundRobinFixtureService } from '../src/modules/round-robin/round-robin-fixture.service';
import { RoundRobinStandingsService } from '../src/modules/round-robin/round-robin-standings.service';
import { RoundRobinRoundService } from '../src/modules/round-robin/round-robin-round.service';
import { RoundRobinTieBreakerService } from '../src/modules/round-robin/round-robin-tiebreaker.service';
import { TournamentFormat, TournamentStatus } from '@prisma/client';

async function verifyArchitecture() {
  console.log('====================================================');
  console.log('STARTING ROUND ROBIN ARCHITECTURE VERIFICATION TESTS');
  console.log('====================================================');

  const dummyPrisma: any = {
    tournament: {
      findUnique: async () => ({
        id: 'tournament-123',
        format: TournamentFormat.ROUND_ROBIN,
        organizerProfile: { userId: 'organizer-user' },
        ruleSet: {
          roundRobinType: 'SINGLE',
          rrWinPoints: 3.0,
          rrDrawPoints: 1.0,
          rrLossPoints: 0.0,
          rrHomeAway: false,
        },
      }),
    },
    tournamentSettings: {
      findUnique: async () => ({
        minParticipants: 2,
        maxParticipants: 16,
      }),
    },
    registration: {
      findMany: async () => [
        { id: 'reg-1', playerProfileId: 'player-1', status: 'APPROVED' },
        { id: 'reg-2', playerProfileId: 'player-2', status: 'APPROVED' },
      ],
    },
    tournamentStage: {
      findUnique: async () => ({
        id: 'stage-123',
        status: TournamentStatus.LIVE,
        tournament: {
          registrations: [
            { id: 'reg-1', playerProfileId: 'player-1', status: 'APPROVED' },
            { id: 'reg-2', playerProfileId: 'player-2', status: 'APPROVED' },
          ],
          ruleSet: {
            roundRobinType: 'SINGLE',
            rrWinPoints: 3.0,
            rrDrawPoints: 1.0,
            rrLossPoints: 0.0,
            rrHomeAway: false,
          },
        },
      }),
      findFirst: async () => ({
        id: 'stage-123',
        status: TournamentStatus.LIVE,
        tournament: {
          registrations: [
            { id: 'reg-1', playerProfileId: 'player-1', status: 'APPROVED' },
            { id: 'reg-2', playerProfileId: 'player-2', status: 'APPROVED' },
          ],
          ruleSet: {
            roundRobinType: 'SINGLE',
            rrWinPoints: 3.0,
            rrDrawPoints: 1.0,
            rrLossPoints: 0.0,
            rrHomeAway: false,
          },
        },
      }),
    },
    roundRobinRound: {
      findMany: async () => [],
      create: async () => ({ id: 'round-123', roundNumber: 1, status: 'PENDING' }),
    },
    roundRobinStanding: {
      upsert: async () => ({ id: 'standing-123' }),
    },
    bracketMatch: {
      createMany: async () => ({ count: 1 }),
      findMany: async () => [],
    },
    $transaction: async (cb: any) => cb(dummyPrisma),
  };

  const tieBreakerService = new RoundRobinTieBreakerService();
  const validationService = new RoundRobinValidationService(dummyPrisma);
  const fixtureService = new RoundRobinFixtureService(dummyPrisma, validationService);
  const standingsService = new RoundRobinStandingsService(dummyPrisma, validationService, tieBreakerService);
  const roundService = new RoundRobinRoundService(dummyPrisma, validationService, standingsService, fixtureService);

  console.log('1. Instantiating services: SUCCESS.');

  // Validate tournament config
  await validationService.validateTournamentConfig('tournament-123');
  console.log('2. Validation: Tournament configuration validated successfully.');

  // Validate participants
  const pCheck = await validationService.validateParticipants('tournament-123');
  console.log(`3. Validation: Participant counts validated successfully. Total: ${pCheck.count}, Odd count: ${pCheck.isOdd}`);

  // Test architectural orchestration for stage initialization
  const initializeResult = await roundService.initializeStage('tournament-123', 'organizer-user');
  console.log('4. Round Service: Executed initializeStage orchestration successfully.');
  console.log('   Result:', initializeResult);

  console.log('====================================================');
  console.log('ROUND ROBIN ARCHITECTURAL CONTRACTS PASSED PERFECTLY!');
  console.log('====================================================');
}

verifyArchitecture().catch((err) => {
  console.error('Architecture verification failed:', err);
  process.exit(1);
});
