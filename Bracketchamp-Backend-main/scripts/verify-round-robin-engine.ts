import { RoundRobinFixtureService } from '../src/modules/round-robin/round-robin-fixture.service';
import { TournamentFormat, TournamentStatus, MatchStatus } from '@prisma/client';

async function runTests() {
  console.log('====================================================');
  console.log('STARTING ROUND ROBIN FIXTURE ENGINE VERIFICATION');
  console.log('====================================================');

  const mockPrisma: any = {};
  const fixtureService = new RoundRobinFixtureService(mockPrisma, null as any);

  // Helper to create mock registrations
  const createMockRegistrations = (count: number): any[] => {
    return Array.from({ length: count }, (_, i) => ({
      id: `reg-${i + 1}`,
      seed: i + 1,
      playerProfileId: `player-${i + 1}`,
    }));
  };

  // Helper to run generator and return matches
  const runGeneration = async (
    playerCount: number,
    isDouble: boolean,
    homeAway: boolean,
  ) => {
    const registrations = createMockRegistrations(playerCount);
    
    // Determine rounds count
    const actualCount = playerCount % 2 === 0 ? playerCount : playerCount + 1;
    const baseRounds = actualCount - 1;
    const totalRounds = isDouble ? baseRounds * 2 : baseRounds;

    const rounds = Array.from({ length: totalRounds }, (_, i) => ({
      id: `round-id-${i + 1}`,
      roundNumber: i + 1,
    }));

    const tournament = {
      ruleSet: {
        roundRobinType: isDouble ? 'DOUBLE' : 'SINGLE',
        rrHomeAway: homeAway,
      },
    };

    let createdMatches: any[] = [];
    const txMock = {
      bracketMatch: {
        createMany: async ({ data }: { data: any[] }) => {
          createdMatches = data;
        },
      },
    };

    await fixtureService.generateFixtures(txMock, 'stage-123', rounds, tournament, registrations);
    return { createdMatches, totalRounds, registrations };
  };

  // 1. Test 4 Players Single RR (Even count, Single)
  {
    console.log('\n--- Test 1: 4 Players Single Round Robin ---');
    const { createdMatches, totalRounds } = await runGeneration(4, false, true);
    
    console.log(`Total rounds generated: ${totalRounds}`);
    console.log(`Total matches generated: ${createdMatches.length}`);
    if (totalRounds !== 3) throw new Error('Expected 3 rounds');
    if (createdMatches.length !== 6) throw new Error('Expected 6 matches');

    // Verify each pair plays exactly once
    const pairings = new Set<string>();
    for (const m of createdMatches) {
      if (m.isBye) throw new Error('Expected no BYE matches for even count');
      const p1 = m.playerOneRegistrationId;
      const p2 = m.playerTwoRegistrationId;
      const key = [p1, p2].sort().join('-');
      if (pairings.has(key)) throw new Error(`Duplicate pairing detected: ${key}`);
      pairings.add(key);
    }
    console.log('✓ Every pair plays exactly once.');
    console.log('✓ No BYE matches created.');
  }

  // 2. Test 5 Players Single RR (Odd count, Single, BYE rotation)
  {
    console.log('\n--- Test 2: 5 Players Single Round Robin (BYE Rotation) ---');
    const { createdMatches, totalRounds, registrations } = await runGeneration(5, false, true);

    console.log(`Total rounds generated: ${totalRounds}`);
    console.log(`Total matches generated: ${createdMatches.length}`);
    if (totalRounds !== 5) throw new Error('Expected 5 rounds');
    // For 5 players, each round has 3 matches (2 real matches, 1 bye). Total 15 matches.
    if (createdMatches.length !== 15) throw new Error('Expected 15 matches');

    // Count BYEs per player
    const byeCounts = new Map<string, number>();
    for (const m of createdMatches) {
      if (m.isBye) {
        if (m.playerTwoRegistrationId !== null) throw new Error('BYE match must have playerTwo as null');
        byeCounts.set(m.playerOneRegistrationId, (byeCounts.get(m.playerOneRegistrationId) || 0) + 1);
      }
    }

    console.log('BYE counts per registration:');
    for (const reg of registrations) {
      const byes = byeCounts.get(reg.id) || 0;
      console.log(`  - Player ${reg.id}: ${byes} BYE(s)`);
      if (byes !== 1) throw new Error(`Expected exactly 1 BYE for player ${reg.id}, got ${byes}`);
    }
    console.log('✓ Every player received exactly one BYE.');
  }

  // 3. Test 4 Players Double RR (Even count, Double, Home/Away reversal)
  {
    console.log('\n--- Test 3: 4 Players Double Round Robin (Home/Away Reversal) ---');
    const { createdMatches, totalRounds } = await runGeneration(4, true, true);

    console.log(`Total rounds generated: ${totalRounds}`);
    console.log(`Total matches generated: ${createdMatches.length}`);
    if (totalRounds !== 6) throw new Error('Expected 6 rounds');
    if (createdMatches.length !== 12) throw new Error('Expected 12 matches');

    // Check matches reversal
    for (let r = 1; r <= 3; r++) {
      const firstHalf = createdMatches.filter(m => m.round === r);
      const secondHalf = createdMatches.filter(m => m.round === r + 3);

      for (const fhm of firstHalf) {
        // Find corresponding match in second half
        const shm = secondHalf.find(m => 
          m.playerOneRegistrationId === fhm.playerTwoRegistrationId &&
          m.playerTwoRegistrationId === fhm.playerOneRegistrationId
        );
        if (!shm) {
          throw new Error(`Could not find reversed home/away match in round ${r + 3} for match in round ${r}`);
        }
      }
    }
    console.log('✓ Opponent order is perfectly preserved.');
    console.log('✓ Home/Away assignments are perfectly reversed in the second half.');
  }

  // 4. Home/Away Balancing
  {
    console.log('\n--- Test 4: Home/Away Balancing for 8 and 16 players ---');
    for (const size of [8, 16]) {
      const { createdMatches } = await runGeneration(size, false, true);
      const homeCounts = new Map<string, number>();
      const awayCounts = new Map<string, number>();

      for (const m of createdMatches) {
        if (!m.isBye) {
          homeCounts.set(m.playerOneRegistrationId, (homeCounts.get(m.playerOneRegistrationId) || 0) + 1);
          awayCounts.set(m.playerTwoRegistrationId, (awayCounts.get(m.playerTwoRegistrationId) || 0) + 1);
        }
      }

      console.log(`Home/Away counts for ${size} players:`);
      for (let i = 1; i <= size; i++) {
        const regId = `reg-${i}`;
        const homes = homeCounts.get(regId) || 0;
        const aways = awayCounts.get(regId) || 0;
        console.log(`  - Player ${regId}: ${homes} Home, ${aways} Away`);
        if (Math.abs(homes - aways) > 1) {
          throw new Error(`Imbalanced Home/Away for player ${regId}: ${homes} vs ${aways}`);
        }
      }
      console.log(`✓ Home/Away for ${size} players is perfectly balanced (max difference is 1).`);
    }
  }

  // 5. Deterministic Generation Verification
  {
    console.log('\n--- Test 5: Deterministic Generation Verification ---');
    const gen1 = await runGeneration(8, false, true);
    const gen2 = await runGeneration(8, false, true);

    if (gen1.createdMatches.length !== gen2.createdMatches.length) {
      throw new Error('Deterministic check failed: different matches count');
    }

    for (let i = 0; i < gen1.createdMatches.length; i++) {
      const m1 = gen1.createdMatches[i];
      const m2 = gen2.createdMatches[i];
      if (
        m1.round !== m2.round ||
        m1.matchNumber !== m2.matchNumber ||
        m1.playerOneRegistrationId !== m2.playerOneRegistrationId ||
        m1.playerTwoRegistrationId !== m2.playerTwoRegistrationId ||
        m1.isBye !== m2.isBye
      ) {
        throw new Error(`Deterministic generation mismatch at index ${i}`);
      }
    }
    console.log('✓ Repeated generations produce identical seeded results.');
  }

  console.log('\n====================================================');
  console.log('ALL ROUND ROBIN ENGINE TESTS PASSED SUCCESSFULLY!');
  console.log('====================================================');
}

runTests().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
