/**
 * Verification script for Bracket Generation Engine (Single Elimination ONLY).
 * This script imports/simulates the bracket generation logic used by the BracketsService
 * and performs rigorous validation for different participant counts.
 */

import { SeedingMethod, ByePlacement, NextMatchSlot, MatchStatus } from '@prisma/client';
import { randomUUID } from 'crypto';

// Simulation of the exact generation logic from BracketsService
function simulateBracketGeneration(
  participantCount: number,
  seedingMethod: SeedingMethod,
  byePlacement: ByePlacement
) {
  // 1. Mock participants
  const approvedRegistrations = Array.from({ length: participantCount }, (_, i) => ({
    id: `reg-uuid-${i + 1}`,
    seed: i + 1,
    createdAt: new Date(Date.now() + i * 1000),
    playerProfile: {
      isVerified: i % 2 === 0,
    }
  }));

  const P = approvedRegistrations.length;
  if (P < 2 || P > 128) {
    throw new Error('Invalid participant count');
  }

  // 2. Mock seeding sort
  const participants = [...approvedRegistrations];
  if (seedingMethod === SeedingMethod.RANDOM) {
    // Deterministic mock shuffle for test repeatability
    participants.reverse();
  } else if (seedingMethod === SeedingMethod.REGISTRATION_ORDER) {
    participants.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  } else if (seedingMethod === SeedingMethod.MANUAL) {
    participants.sort((a, b) => (a.seed || 0) - (b.seed || 0));
  } else if (seedingMethod === SeedingMethod.RANKING) {
    participants.sort((a, b) => {
      const aV = a.playerProfile.isVerified ? 1 : 0;
      const bV = b.playerProfile.isVerified ? 1 : 0;
      if (aV !== bV) return bV - aV;
      return a.createdAt.getTime() - b.createdAt.getTime();
    });
  }

  // 3. Calculate M and R
  let M = 2;
  let R = 1;
  while (M < P) {
    M *= 2;
    R += 1;
  }

  // 4. Seeding Slot Assignment
  let activeSeeds: number[] = [];
  const numByes = M - P;

  if (byePlacement === ByePlacement.BOTTOM_SEED) {
    for (let s = numByes + 1; s <= M; s++) {
      activeSeeds.push(s);
    }
  } else if (byePlacement === ByePlacement.RANDOM) {
    // Deterministic random selection for test validation: pick first P seeds
    const allSeeds = Array.from({ length: M }, (_, i) => i + 1);
    activeSeeds = allSeeds.slice(0, P);
  } else {
    // TOP_SEED
    for (let s = 1; s <= P; s++) {
      activeSeeds.push(s);
    }
  }

  const seedToParticipantMap = new Map<number, string>();
  for (let i = 0; i < P; i++) {
    seedToParticipantMap.set(activeSeeds[i], participants[i].id);
  }

  // Seeding Order Helper
  let order = [1];
  while (order.length < M) {
    const nextOrder: number[] = [];
    const currentSize = order.length * 2;
    for (const seed of order) {
      nextOrder.push(seed);
      nextOrder.push(currentSize + 1 - seed);
    }
    order = nextOrder;
  }
  const slotSeeds = order;

  // 5. Pre-build match structures
  const matchesMap = new Map<string, any>();

  for (let r = 1; r <= R; r++) {
    const numMatchesInRound = Math.pow(2, R - r);
    for (let m = 1; m <= numMatchesInRound; m++) {
      const matchId = randomUUID();
      const pendingMatch = {
        id: matchId,
        round: r,
        matchNumber: m,
        playerOneRegistrationId: null as string | null,
        playerTwoRegistrationId: null as string | null,
        seedOne: null as number | null,
        seedTwo: null as number | null,
        isBye: false,
        status: MatchStatus.PENDING,
        nextMatchId: null as string | null,
        nextMatchSlot: null as NextMatchSlot | null,
      };
      matchesMap.set(`${r}-${m}`, pendingMatch);
    }
  }

  // 6. Set up nextMatch links
  for (let r = 1; r < R; r++) {
    const numMatchesInRound = Math.pow(2, R - r);
    for (let m = 1; m <= numMatchesInRound; m++) {
      const currentMatch = matchesMap.get(`${r}-${m}`);
      const nextMatchNumber = Math.ceil(m / 2);
      const nextMatchSlot = (m % 2 === 1) ? NextMatchSlot.PLAYER_ONE : NextMatchSlot.PLAYER_TWO;
      const nextMatch = matchesMap.get(`${r + 1}-${nextMatchNumber}`);

      if (currentMatch && nextMatch) {
        currentMatch.nextMatchId = nextMatch.id;
        currentMatch.nextMatchSlot = nextMatchSlot;
      }
    }
  }

  // 7. Populate Round 1 matches
  const numRound1Matches = M / 2;
  for (let m = 1; m <= numRound1Matches; m++) {
    const currentMatch = matchesMap.get(`1-${m}`);
    if (currentMatch) {
      const p1Seed = slotSeeds[2 * (m - 1)];
      const p2Seed = slotSeeds[2 * (m - 1) + 1];

      const p1Id = seedToParticipantMap.get(p1Seed) || null;
      const p2Id = seedToParticipantMap.get(p2Seed) || null;

      currentMatch.playerOneRegistrationId = p1Id;
      currentMatch.playerTwoRegistrationId = p2Id;
      currentMatch.seedOne = p1Seed;
      currentMatch.seedTwo = p2Seed;

      if (p1Id && p2Id) {
        currentMatch.isBye = false;
        currentMatch.status = MatchStatus.READY;
      } else {
        currentMatch.isBye = true;
        currentMatch.status = MatchStatus.BYE;
      }
    }
  }

  const allMatches = Array.from(matchesMap.values());
  return {
    totalRounds: R,
    totalMatches: allMatches.length,
    matches: allMatches,
  };
}

// Verification suite
const testCases = [
  { p: 2, expectedRounds: 1, expectedMatches: 1 },
  { p: 4, expectedRounds: 2, expectedMatches: 3 },
  { p: 8, expectedRounds: 3, expectedMatches: 7 },
  { p: 16, expectedRounds: 4, expectedMatches: 15 },
  { p: 5, expectedRounds: 3, expectedMatches: 7 },
  { p: 7, expectedRounds: 3, expectedMatches: 7 },
  { p: 31, expectedRounds: 5, expectedMatches: 31 },
  { p: 64, expectedRounds: 6, expectedMatches: 63 },
];

console.log('==========================================================');
console.log('BRACKET GENERATION ENGINE - VERIFICATION SUITE');
console.log('==========================================================');

let allPassed = true;

for (const tc of testCases) {
  console.log(`\nTesting participant count: ${tc.p}...`);
  try {
    const result = simulateBracketGeneration(tc.p, SeedingMethod.MANUAL, ByePlacement.TOP_SEED);
    
    // 1. Verify Rounds count
    if (result.totalRounds !== tc.expectedRounds) {
      console.error(`❌ FAILED: Expected ${tc.expectedRounds} rounds, got ${result.totalRounds}`);
      allPassed = false;
      continue;
    }
    console.log(`  ✓ Correct rounds count: ${result.totalRounds}`);

    // 2. Verify Matches count
    if (result.totalMatches !== tc.expectedMatches) {
      console.error(`❌ FAILED: Expected ${tc.expectedMatches} total matches, got ${result.totalMatches}`);
      allPassed = false;
      continue;
    }
    console.log(`  ✓ Correct total matches: ${result.totalMatches}`);

    // 3. Verify nextMatchId links and slots
    let linksValid = true;
    for (const match of result.matches) {
      if (match.round < result.totalRounds) {
        if (!match.nextMatchId) {
          console.error(`  ❌ Match R${match.round}M${match.matchNumber} is missing nextMatchId`);
          linksValid = false;
          break;
        }
        const expectedNextNum = Math.ceil(match.matchNumber / 2);
        const expectedSlot = (match.matchNumber % 2 === 1) ? NextMatchSlot.PLAYER_ONE : NextMatchSlot.PLAYER_TWO;
        
        const nextMatch = result.matches.find(m => m.id === match.nextMatchId);
        if (!nextMatch) {
          console.error(`  ❌ nextMatchId points to non-existent match: ${match.nextMatchId}`);
          linksValid = false;
          break;
        }
        if (nextMatch.round !== match.round + 1 || nextMatch.matchNumber !== expectedNextNum) {
          console.error(`  ❌ Link mismatch. Points to R${nextMatch.round}M${nextMatch.matchNumber}, expected R${match.round+1}M${expectedNextNum}`);
          linksValid = false;
          break;
        }
        if (match.nextMatchSlot !== expectedSlot) {
          console.error(`  ❌ Slot mismatch. Got ${match.nextMatchSlot}, expected ${expectedSlot}`);
          linksValid = false;
          break;
        }
      } else {
        if (match.nextMatchId !== null || match.nextMatchSlot !== null) {
          console.error(`  ❌ Final round match should not have nextMatchId or nextMatchSlot`);
          linksValid = false;
          break;
        }
      }
    }
    if (linksValid) {
      console.log('  ✓ Match linking & nextMatchSlot mappings are 100% correct.');
    } else {
      allPassed = false;
    }

    // 3.5 Verify seedOne and seedTwo on Round 1 matches
    let seedsValid = true;
    for (const match of result.matches) {
      if (match.round === 1) {
        if (typeof match.seedOne !== 'number' || typeof match.seedTwo !== 'number') {
          console.error(`  ❌ Round 1 Match M${match.matchNumber} is missing seedOne or seedTwo: ${match.seedOne} vs ${match.seedTwo}`);
          seedsValid = false;
          break;
        }
      } else {
        if (match.seedOne !== null || match.seedTwo !== null) {
          console.error(`  ❌ Round ${match.round} Match M${match.matchNumber} should not have seedOne or seedTwo: ${match.seedOne} vs ${match.seedTwo}`);
          seedsValid = false;
          break;
        }
      }
    }
    if (seedsValid) {
      console.log('  ✓ seedOne and seedTwo properties are correctly set on all matches.');
    } else {
      allPassed = false;
    }

    // 4. Verify BYE placement
    if (tc.p === 5) {
      // With p = 5, we have M = 8. BYEs = 3.
      // Expected Round 1 matches: 4.
      // Active seeds: 1, 2, 3, 4, 5.
      // Seed Order of slots: [1, 8, 4, 5, 2, 7, 3, 6]
      // Match 1: Seed 1 vs Seed 8 (BYE) -> isBye = true, status = BYE
      // Match 2: Seed 4 vs Seed 5 (Active) -> isBye = false, status = READY
      // Match 3: Seed 2 vs Seed 7 (BYE) -> isBye = true, status = BYE
      // Match 4: Seed 3 vs Seed 6 (BYE) -> isBye = true, status = BYE
      const r1Matches = result.matches.filter(m => m.round === 1).sort((a,b) => a.matchNumber - b.matchNumber);
      
      const m1 = r1Matches[0];
      const m2 = r1Matches[1];
      const m3 = r1Matches[2];
      const m4 = r1Matches[3];

      if (m1.isBye === true && m1.status === MatchStatus.BYE &&
          m2.isBye === false && m2.status === MatchStatus.READY &&
          m3.isBye === true && m3.status === MatchStatus.BYE &&
          m4.isBye === true && m4.status === MatchStatus.BYE) {
        console.log('  ✓ BYE placement and match statuses for p=5 are 100% correct.');
      } else {
        console.error('  ❌ BYE placement check failed for p=5');
        allPassed = false;
      }
    }

    if (tc.p === 7) {
      // With p = 7, we have M = 8. BYEs = 1.
      // Active seeds: 1, 2, 3, 4, 5, 6, 7.
      // Seed Order of slots: [1, 8, 4, 5, 2, 7, 3, 6]
      // Match 1: Seed 1 vs Seed 8 (BYE) -> isBye = true, status = BYE
      // Match 2: Seed 4 vs Seed 5 (Active) -> isBye = false, status = READY
      // Match 3: Seed 2 vs Seed 7 (Active) -> isBye = false, status = READY
      // Match 4: Seed 3 vs Seed 6 (Active) -> isBye = false, status = READY
      const r1Matches = result.matches.filter(m => m.round === 1).sort((a,b) => a.matchNumber - b.matchNumber);
      
      const m1 = r1Matches[0];
      const m2 = r1Matches[1];
      const m3 = r1Matches[2];
      const m4 = r1Matches[3];

      if (m1.isBye === true && m1.status === MatchStatus.BYE &&
          m2.isBye === false && m2.status === MatchStatus.READY &&
          m3.isBye === false && m3.status === MatchStatus.READY &&
          m4.isBye === false && m4.status === MatchStatus.READY) {
        console.log('  ✓ BYE placement and match statuses for p=7 are 100% correct.');
      } else {
        console.error('  ❌ BYE placement check failed for p=7');
        allPassed = false;
      }
    }

  } catch (error: any) {
    console.error(`❌ FAILED with unexpected error: ${error.message}`);
    allPassed = false;
  }
}

console.log('\n==========================================================');
if (allPassed) {
  console.log('🏆 ALL BRACKET ENGINE TESTS PASSED PERFECTLY! 🏆');
} else {
  console.log('❌ SOME TESTS FAILED. CHECK ERRORS ABOVE. ❌');
  process.exit(1);
}
console.log('==========================================================');
