import { RoundRobinTieBreakerService } from '../src/modules/round-robin/round-robin-tiebreaker.service';
import { MatchStatus } from '@prisma/client';

async function runTieBreakerTests() {
  console.log('================================================================');
  console.log('STARTING ROUND ROBIN TIE-BREAK ENGINE VERIFICATION TESTS');
  console.log('================================================================');

  const tieBreakerService = new RoundRobinTieBreakerService();

  // Helper to construct a base/raw standing object
  const createBaseStanding = (id: string, overrides: Partial<any> = {}) => ({
    registrationId: id,
    gamesPlayed: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    points: 0,
    pointsFor: 0,
    pointsAgainst: 0,
    scoreDifference: 0,
    winPercentage: 0,
    seed: null,
    ...overrides,
  });

  // ---------------------------------------------------------------------------
  // TEST 1: Two-way Head-to-Head
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 1: Two-way Head-to-Head ---');
  {
    const playerA = createBaseStanding('reg-A', { points: 6 });
    const playerB = createBaseStanding('reg-B', { points: 6 });

    const matches = [
      {
        playerOneRegistrationId: 'reg-A',
        playerTwoRegistrationId: 'reg-B',
        playerOneScore: 3,
        playerTwoScore: 1,
        isBye: false,
        status: MatchStatus.COMPLETED,
      }
    ];

    const result = tieBreakerService.resolveRankings([playerA, playerB], matches);
    console.log(`Resolved order: 1. ${result[0].registrationId} (Rank ${result[0].currentRank}), 2. ${result[1].registrationId} (Rank ${result[1].currentRank})`);
    
    if (result[0].registrationId !== 'reg-A' || result[1].registrationId !== 'reg-B') {
      throw new Error('TEST 1 FAILED: Player A should rank above Player B due to Head-to-Head win.');
    }
    console.log('✓ TEST 1 (Two-way Head-to-Head): PASSED');
  }

  // ---------------------------------------------------------------------------
  // TEST 2: Score Difference
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 2: Score Difference ---');
  {
    // A and B tied on points (6), head-to-head is tied (0-0 draw)
    const playerA = createBaseStanding('reg-A', { points: 6, scoreDifference: 5 });
    const playerB = createBaseStanding('reg-B', { points: 6, scoreDifference: 2 });

    const matches = [
      {
        playerOneRegistrationId: 'reg-A',
        playerTwoRegistrationId: 'reg-B',
        playerOneScore: 0,
        playerTwoScore: 0,
        isBye: false,
        status: MatchStatus.COMPLETED,
      }
    ];

    const result = tieBreakerService.resolveRankings([playerA, playerB], matches);
    console.log(`Resolved order: 1. ${result[0].registrationId} (+${result[0].scoreDifference} diff), 2. ${result[1].registrationId} (+${result[1].scoreDifference} diff)`);
    
    if (result[0].registrationId !== 'reg-A' || result[1].registrationId !== 'reg-B') {
      throw new Error('TEST 2 FAILED: Player A should rank above Player B due to higher Score Difference.');
    }
    console.log('✓ TEST 2 (Score Difference): PASSED');
  }

  // ---------------------------------------------------------------------------
  // TEST 3: Points For
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 3: Points For ---');
  {
    // Equal points (6), equal H2H, equal Score Diff (+2)
    // Player A has 10 PF (10-8), Player B has 5 PF (5-3)
    const playerA = createBaseStanding('reg-A', { points: 6, scoreDifference: 2, pointsFor: 10 });
    const playerB = createBaseStanding('reg-B', { points: 6, scoreDifference: 2, pointsFor: 5 });

    const matches = [
      {
        playerOneRegistrationId: 'reg-A',
        playerTwoRegistrationId: 'reg-B',
        playerOneScore: 1,
        playerTwoScore: 1,
        isBye: false,
        status: MatchStatus.COMPLETED,
      }
    ];

    const result = tieBreakerService.resolveRankings([playerA, playerB], matches);
    console.log(`Resolved order: 1. ${result[0].registrationId} (${result[0].pointsFor} PF), 2. ${result[1].registrationId} (${result[1].pointsFor} PF)`);
    
    if (result[0].registrationId !== 'reg-A' || result[1].registrationId !== 'reg-B') {
      throw new Error('TEST 3 FAILED: Player A should rank above Player B due to higher Points For.');
    }
    console.log('✓ TEST 3 (Points For): PASSED');
  }

  // ---------------------------------------------------------------------------
  // TEST 4: Wins
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 4: Wins ---');
  {
    // Equal points (3), equal H2H, equal Score Diff, equal Points For
    // Player A won 1, lost 1. Player B drew 3.
    const playerA = createBaseStanding('reg-A', { points: 3, scoreDifference: 0, pointsFor: 5, wins: 1 });
    const playerB = createBaseStanding('reg-B', { points: 3, scoreDifference: 0, pointsFor: 5, wins: 0 });

    const matches: any[] = []; // No direct matches played

    const result = tieBreakerService.resolveRankings([playerA, playerB], matches);
    console.log(`Resolved order: 1. ${result[0].registrationId} (${result[0].wins} Win), 2. ${result[1].registrationId} (${result[1].wins} Win)`);
    
    if (result[0].registrationId !== 'reg-A' || result[1].registrationId !== 'reg-B') {
      throw new Error('TEST 4 FAILED: Player A should rank above Player B due to higher Wins count.');
    }
    console.log('✓ TEST 4 (Wins): PASSED');
  }

  // ---------------------------------------------------------------------------
  // TEST 5: Win Percentage
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 5: Win Percentage ---');
  {
    // Equal points (4), equal H2H, equal Score Diff, equal Points For, equal Wins (1)
    // Player A played 2 matches: 1 win, 1 loss (50% win percentage)
    // Player B played 3 matches: 1 win, 1 draw, 1 loss (33.3% win percentage)
    const playerA = createBaseStanding('reg-A', { points: 4, wins: 1, winPercentage: 50 });
    const playerB = createBaseStanding('reg-B', { points: 4, wins: 1, winPercentage: 33.33 });

    const matches: any[] = [];

    const result = tieBreakerService.resolveRankings([playerA, playerB], matches);
    console.log(`Resolved order: 1. ${result[0].registrationId} (${result[0].winPercentage}% WP), 2. ${result[1].registrationId} (${result[1].winPercentage}% WP)`);
    
    if (result[0].registrationId !== 'reg-A' || result[1].registrationId !== 'reg-B') {
      throw new Error('TEST 5 FAILED: Player A should rank above Player B due to higher Win Percentage.');
    }
    console.log('✓ TEST 5 (Win Percentage): PASSED');
  }

  // ---------------------------------------------------------------------------
  // TEST 6: Registration Seed Fallback
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 6: Registration Seed Fallback ---');
  {
    // All stats identical, but A has seed 1 (better) and B has seed 2 (worse)
    const playerA = createBaseStanding('reg-A', { points: 6, seed: 1 });
    const playerB = createBaseStanding('reg-B', { points: 6, seed: 2 });

    const matches: any[] = [];

    const result = tieBreakerService.resolveRankings([playerA, playerB], matches);
    console.log(`Resolved order: 1. ${result[0].registrationId} (Seed ${result[0].seed}), 2. ${result[1].registrationId} (Seed ${result[1].seed})`);
    
    if (result[0].registrationId !== 'reg-A' || result[1].registrationId !== 'reg-B') {
      throw new Error('TEST 6 FAILED: Player A should rank above Player B due to better Registration Seed.');
    }
    console.log('✓ TEST 6 (Registration Seed Fallback): PASSED');
  }

  // ---------------------------------------------------------------------------
  // TEST 7: Registration UUID Fallback
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 7: Registration UUID Fallback ---');
  {
    // All stats and seeds identical, but reg-A comes alphabetically before reg-B
    const playerA = createBaseStanding('reg-A', { points: 6, seed: 1 });
    const playerB = createBaseStanding('reg-B', { points: 6, seed: 1 });

    const matches: any[] = [];

    const result = tieBreakerService.resolveRankings([playerA, playerB], matches);
    console.log(`Resolved order: 1. ${result[0].registrationId}, 2. ${result[1].registrationId}`);
    
    if (result[0].registrationId !== 'reg-A' || result[1].registrationId !== 'reg-B') {
      throw new Error('TEST 7 FAILED: Player reg-A should rank above Player reg-B due to alphabetical UUID.');
    }
    console.log('✓ TEST 7 (Registration UUID Fallback): PASSED');
  }

  // ---------------------------------------------------------------------------
  // TEST 8: Multi-way Tie (Bypasses Head-to-Head)
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 8: Multi-way Tie (Bypasses Head-to-Head) ---');
  {
    // 3 players have 6 points each.
    // playerA beat playerB (direct winner), but score diff: A (+1), B (+4), C (+2)
    // Because it is a 3-way tie, Head-to-Head is bypassed, and Score Diff is used.
    // So the ranking should be: B (+4), C (+2), A (+1)
    const playerA = createBaseStanding('reg-A', { points: 6, scoreDifference: 1 });
    const playerB = createBaseStanding('reg-B', { points: 6, scoreDifference: 4 });
    const playerC = createBaseStanding('reg-C', { points: 6, scoreDifference: 2 });

    const matches = [
      {
        playerOneRegistrationId: 'reg-A',
        playerTwoRegistrationId: 'reg-B',
        playerOneScore: 2,
        playerTwoScore: 1,
        isBye: false,
        status: MatchStatus.COMPLETED,
      }
    ];

    const result = tieBreakerService.resolveRankings([playerA, playerB, playerC], matches);
    console.log(`Resolved order: 1. ${result[0].registrationId} (+${result[0].scoreDifference}), 2. ${result[1].registrationId} (+${result[1].scoreDifference}), 3. ${result[2].registrationId} (+${result[2].scoreDifference})`);
    
    if (result[0].registrationId !== 'reg-B' || result[1].registrationId !== 'reg-C' || result[2].registrationId !== 'reg-A') {
      throw new Error('TEST 8 FAILED: Multi-way tie did not bypass Head-to-Head or sort by Score Difference correctly.');
    }
    console.log('✓ TEST 8 (Multi-way Tie Bypasses H2H): PASSED');
  }

  // ---------------------------------------------------------------------------
  // TEST 9: Deterministic Ranking Stability
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 9: Deterministic Ranking Stability ---');
  {
    const playerA = createBaseStanding('reg-A', { points: 6 });
    const playerB = createBaseStanding('reg-B', { points: 6 });
    const playerC = createBaseStanding('reg-C', { points: 6 });

    const matches: any[] = [];

    const firstRun = tieBreakerService.resolveRankings([playerA, playerB, playerC], matches);
    const secondRun = tieBreakerService.resolveRankings([playerC, playerA, playerB], matches);

    for (let i = 0; i < firstRun.length; i++) {
      if (firstRun[i].registrationId !== secondRun[i].registrationId) {
        throw new Error('TEST 9 FAILED: Tie-break calculations are not deterministic!');
      }
    }
    console.log('✓ TEST 9 (Deterministic Stability): PASSED');
  }

  // ---------------------------------------------------------------------------
  // TEST 10: Configured HEAD_TO_HEAD supports 3-way & 4-way mini-league without SD leakage
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 10: Configured Multi-way H2H Mini-league + Sub-group Recursion ---');
  {
    const a = createBaseStanding('reg-A', { points: 9, scoreDifference: 0 });
    const b = createBaseStanding('reg-B', { points: 9, scoreDifference: 2 });
    const c = createBaseStanding('reg-C', { points: 9, scoreDifference: 5 });
    const d = createBaseStanding('reg-D', { points: 9, scoreDifference: 10 });
    // Mini-league among {A, B, C, D}:
    // A beat B, C, D -> 9 H2H pts (#1)
    // B & C both beat D (3 H2H pts) and lost to A; B beat C directly -> B > C (#2, #3)
    // D lost to A, B, C -> 0 H2H pts (#4) despite highest SD (+10)!
    const matches = [
      { playerOneRegistrationId: 'reg-A', playerTwoRegistrationId: 'reg-B', winnerRegistrationId: 'reg-A', isBye: false, status: MatchStatus.COMPLETED },
      { playerOneRegistrationId: 'reg-A', playerTwoRegistrationId: 'reg-C', winnerRegistrationId: 'reg-A', isBye: false, status: MatchStatus.COMPLETED },
      { playerOneRegistrationId: 'reg-A', playerTwoRegistrationId: 'reg-D', winnerRegistrationId: 'reg-A', isBye: false, status: MatchStatus.COMPLETED },
      { playerOneRegistrationId: 'reg-B', playerTwoRegistrationId: 'reg-C', winnerRegistrationId: 'reg-B', isBye: false, status: MatchStatus.COMPLETED },
      { playerOneRegistrationId: 'reg-B', playerTwoRegistrationId: 'reg-D', winnerRegistrationId: 'reg-B', isBye: false, status: MatchStatus.COMPLETED },
      { playerOneRegistrationId: 'reg-C', playerTwoRegistrationId: 'reg-D', winnerRegistrationId: 'reg-C', isBye: false, status: MatchStatus.COMPLETED },
    ];
    const ranked = tieBreakerService.resolveRankings([d, c, b, a], matches, { tiebreakMethod: 'HEAD_TO_HEAD' });
    if (
      ranked[0].registrationId !== 'reg-A' ||
      ranked[1].registrationId !== 'reg-B' ||
      ranked[2].registrationId !== 'reg-C' ||
      ranked[3].registrationId !== 'reg-D'
    ) {
      throw new Error(`TEST 10 FAILED: Expected [A, B, C, D], got ${ranked.map((r) => r.registrationId).join(', ')}`);
    }
    console.log('✓ TEST 10 (Configured Multi-way H2H): PASSED');
  }

  // ---------------------------------------------------------------------------
  // TEST 11: Single-criterion non-leakage & strict boundary tie detection
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 11: Single-Criterion Non-Leakage & Cutoff Tie Detection ---');
  {
    // A beat B 1-0, B beat C 1-0, C beat A 1-0 (circular 3-way H2H tie, 3 H2H pts each)
    // Even though C has +10 ScoreDiff and 20 PointsFor, ONLY HEAD_TO_HEAD is configured!
    const a = createBaseStanding('reg-A', { points: 6, scoreDifference: -2, pointsFor: 3, seed: 1 });
    const b = createBaseStanding('reg-B', { points: 6, scoreDifference: 1, pointsFor: 5, seed: 2 });
    const c = createBaseStanding('reg-C', { points: 6, scoreDifference: 10, pointsFor: 20, seed: 3 });
    const matches = [
      { playerOneRegistrationId: 'reg-A', playerTwoRegistrationId: 'reg-B', winnerRegistrationId: 'reg-A', isBye: false, status: MatchStatus.COMPLETED },
      { playerOneRegistrationId: 'reg-B', playerTwoRegistrationId: 'reg-C', winnerRegistrationId: 'reg-B', isBye: false, status: MatchStatus.COMPLETED },
      { playerOneRegistrationId: 'reg-C', playerTwoRegistrationId: 'reg-A', winnerRegistrationId: 'reg-C', isBye: false, status: MatchStatus.COMPLETED },
    ];
    const cutoff = tieBreakerService.detectQualificationBoundaryTie([a, b, c], 2, matches, { tiebreakMethod: 'HEAD_TO_HEAD' });
    if (!cutoff.hasUnresolvedTie || cutoff.tiedRegistrations.length !== 3) {
      throw new Error('TEST 11 FAILED: Circular 3-way H2H tie under HEAD_TO_HEAD-only must remain unresolved (no SD/PF/Seed leakage)');
    }
    // Now add SCORE_DIFFERENCE as 2nd tiebreaker -> cleanly resolves [C, B, A] and clears cutoff!
    const orderedSecond = tieBreakerService.resolveRankings([a, b, c], matches, {
      tiebreakers: ['HEAD_TO_HEAD', 'SCORE_DIFFERENCE'],
    });
    if (orderedSecond[0].registrationId !== 'reg-C' || orderedSecond[1].registrationId !== 'reg-B') {
      throw new Error('TEST 11 FAILED: Secondary SCORE_DIFFERENCE did not resolve circular H2H tie');
    }
    const cutoffResolved = tieBreakerService.detectQualificationBoundaryTie([a, b, c], 2, matches, {
      tiebreakers: ['HEAD_TO_HEAD', 'SCORE_DIFFERENCE'],
    });
    if (cutoffResolved.hasUnresolvedTie) {
      throw new Error('TEST 11 FAILED: Cutoff should be resolved once secondary SCORE_DIFFERENCE separates B and A');
    }
    console.log('✓ TEST 11 (Non-Leakage & Cutoff Resolution): PASSED');
  }

  console.log('\n================================================================');
  console.log('ALL ROUND ROBIN TIE-BREAK TESTS PASSED SUCCESSFULLY! 100%');
  console.log('================================================================');
}

runTieBreakerTests().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
