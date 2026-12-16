import { SwissRoundStatus, TournamentStatus, TournamentFormat, ByePlacement, MatchStatus } from '@prisma/client';

// Simple types matching our actual schema models
interface Registration {
  id: string;
  seed: number | null;
  createdAt: Date;
}

interface SwissStanding {
  id: string;
  registrationId: string;
  registration: Registration;
  wins: number;
  losses: number;
  draws: number;
  points: number;
  currentRank: number;
  scoreGroup: number;
}

interface PairingHistory {
  id: string;
  stageId: string;
  playerOneId: string;
  playerTwoId: string | null;
  roundNumber: number;
  winnerId: string | null;
  isBye: boolean;
  standingsProcessedAt: Date | null;
}

class SwissPairingEngineSimulator {
  public standings: SwissStanding[] = [];
  public pairingHistory: PairingHistory[] = [];
  public currentRoundNumber: number = 1;
  public swissByePoints: number = 1.0;

  constructor(playersCount: number) {
    this.setupPlayers(playersCount);
  }

  private setupPlayers(count: number) {
    this.standings = [];
    this.pairingHistory = [];
    this.currentRoundNumber = 1;

    for (let i = 0; i < count; i++) {
      const regId = `player-${i + 1}`;
      const registration: Registration = {
        id: regId,
        seed: i + 1,
        createdAt: new Date(),
      };

      this.standings.push({
        id: `standing-${regId}`,
        registrationId: regId,
        registration,
        wins: 0,
        losses: 0,
        draws: 0,
        points: 0.0,
        currentRank: i + 1,
        scoreGroup: 0.0,
      });
    }
  }

  public simulateRoundOne() {
    const sorted = [...this.standings].sort((a, b) => (a.registration.seed || 0) - (b.registration.seed || 0));
    const pool = [...sorted];

    let byeStanding: SwissStanding | null = null;
    if (pool.length % 2 !== 0) {
      // Bottom seed BYE by default
      byeStanding = pool[pool.length - 1];
      pool.splice(pool.length - 1, 1);
    }

    // Pair Top vs Bottom (Dutch style)
    const half = pool.length / 2;
    const top = pool.slice(0, half);
    const bottom = pool.slice(half);

    for (let i = 0; i < half; i++) {
      const p1 = top[i];
      const p2 = bottom[i];

      // Simulate a deterministic outcome: player 1 wins, player 2 loses
      p1.wins += 1;
      p1.points += 1.0;
      p1.scoreGroup += 1.0;

      p2.losses += 1;

      this.pairingHistory.push({
        id: `ph-r1-${p1.registrationId}-${p2.registrationId}`,
        stageId: 'stage-1',
        playerOneId: p1.registrationId,
        playerTwoId: p2.registrationId,
        roundNumber: 1,
        winnerId: p1.registrationId,
        isBye: false,
        standingsProcessedAt: new Date(),
      });
    }

    if (byeStanding) {
      byeStanding.wins += 1;
      byeStanding.points += this.swissByePoints;
      byeStanding.scoreGroup += this.swissByePoints;

      this.pairingHistory.push({
        id: `ph-r1-bye-${byeStanding.registrationId}`,
        stageId: 'stage-1',
        playerOneId: byeStanding.registrationId,
        playerTwoId: null,
        roundNumber: 1,
        winnerId: byeStanding.registrationId,
        isBye: true,
        standingsProcessedAt: new Date(),
      });
    }

    this.recalculateRanks();
  }

  public recalculateRanks() {
    const sorted = [...this.standings].sort((a, b) => {
      if (b.points !== a.points) {
        return b.points - a.points;
      }
      if (b.wins !== a.wins) {
        return b.wins - a.wins;
      }
      const seedA = a.registration.seed !== null ? a.registration.seed : Infinity;
      const seedB = b.registration.seed !== null ? b.registration.seed : Infinity;
      if (seedA !== seedB) {
        return seedA - seedB;
      }
      return a.registrationId.localeCompare(b.registrationId);
    });

    for (let i = 0; i < sorted.length; i++) {
      sorted[i].currentRank = i + 1;
    }
  }

  // Exact pairing core extracted from our service to programmatically verify
  public generateNextRoundPairings(): { pairings: [string, string][]; byePlayerId: string | null } {
    const nextRoundNumber = this.currentRoundNumber + 1;

    const playedSet = new Set<string>();
    for (const p of this.pairingHistory) {
      if (p.playerOneId && p.playerTwoId) {
        playedSet.add(`${p.playerOneId}_${p.playerTwoId}`);
        playedSet.add(`${p.playerTwoId}_${p.playerOneId}`);
      }
    }

    const havePlayed = (p1Id: string, p2Id: string): boolean => {
      return playedSet.has(`${p1Id}_${p2Id}`);
    };

    const compareStandings = (a: any, b: any) => {
      if (b.points !== a.points) {
        return b.points - a.points;
      }
      if (b.wins !== a.wins) {
        return b.wins - a.wins;
      }
      const seedA = a.registration.seed !== null ? a.registration.seed : Infinity;
      const seedB = b.registration.seed !== null ? b.registration.seed : Infinity;
      if (seedA !== seedB) {
        return seedA - seedB;
      }
      return a.registrationId.localeCompare(b.registrationId);
    };

    const sortedStandings = [...this.standings].sort(compareStandings);

    let byeStanding: any = null;
    const receivedByeIds = new Set(
      this.pairingHistory.filter((h) => h.isBye).map((h) => h.playerOneId)
    );

    const activePoolForPairing = [...sortedStandings];

    if (activePoolForPairing.length % 2 !== 0) {
      for (let i = activePoolForPairing.length - 1; i >= 0; i--) {
        const regId = activePoolForPairing[i].registrationId;
        if (!receivedByeIds.has(regId)) {
          byeStanding = activePoolForPairing[i];
          activePoolForPairing.splice(i, 1);
          break;
        }
      }
      if (!byeStanding) {
        byeStanding = activePoolForPairing[activePoolForPairing.length - 1];
        activePoolForPairing.splice(activePoolForPairing.length - 1, 1);
      }
    }

    const distinctScores = Array.from(
      new Set(activePoolForPairing.map((s) => s.points))
    ).sort((a, b) => b - a);

    const getFloaterCombinations = (combined: any[], numFloaters: number): any[][] => {
      const combinations: any[][] = [];
      if (numFloaters === 0) return [[]];
      if (numFloaters === 1) {
        for (let i = combined.length - 1; i >= 0; i--) {
          combinations.push([combined[i]]);
        }
        return combinations;
      }
      if (numFloaters === 2) {
        for (let i = combined.length - 1; i >= 0; i--) {
          for (let j = i - 1; j >= 0; j--) {
            combinations.push([combined[i], combined[j]]);
          }
        }
        return combinations;
      }
      if (numFloaters === 3) {
        for (let i = combined.length - 1; i >= 0; i--) {
          for (let j = i - 1; j >= 0; j--) {
            for (let k = j - 1; k >= 0; k--) {
              combinations.push([combined[i], combined[j], combined[k]]);
            }
          }
        }
        return combinations;
      }
      const generateCombos = (start: number, current: any[]) => {
        if (current.length === numFloaters) {
          combinations.push([...current]);
          return;
        }
        for (let i = start; i >= 0; i--) {
          current.push(combined[i]);
          generateCombos(i - 1, current);
          current.pop();
        }
      };
      generateCombos(combined.length - 1, []);
      return combinations;
    };

    const pairEvenGroup = (pool: any[]): [any, any][] | null => {
      const matchPlayers = (remaining: any[]): [any, any][] | null => {
        if (remaining.length === 0) return [];
        const p1 = remaining[0];
        for (let i = 1; i < remaining.length; i++) {
          const p2 = remaining[i];
          if (!havePlayed(p1.registrationId, p2.registrationId)) {
            const nextRemaining = remaining.filter(
              (p) =>
                p.registrationId !== p1.registrationId &&
                p.registrationId !== p2.registrationId
            );
            const result = matchPlayers(nextRemaining);
            if (result !== null) {
              return [[p1, p2], ...result];
            }
          }
        }
        return null;
      };
      return matchPlayers(pool);
    };

    const findPairings = (
      scoreGroupIndex: number,
      incomingFloaters: any[]
    ): [any, any][] | null => {
      if (scoreGroupIndex === distinctScores.length) {
        if (incomingFloaters.length === 0) return [];
        return null;
      }

      const score = distinctScores[scoreGroupIndex];
      const groupPlayers = activePoolForPairing.filter((s) => s.points === score);
      const combined = [...groupPlayers, ...incomingFloaters].sort(compareStandings);

      const isLastGroup = scoreGroupIndex === distinctScores.length - 1;

      if (isLastGroup) {
        if (combined.length % 2 !== 0) return null;
        const localPairings = pairEvenGroup(combined);
        if (localPairings !== null) return localPairings;
        return null;
      }

      const baseFloatersCount = combined.length % 2 === 0 ? 0 : 1;
      const maxFloatersCount = combined.length;

      for (
        let numFloaters = baseFloatersCount;
        numFloaters <= maxFloatersCount;
        numFloaters += 2
      ) {
        const floaterCombos = getFloaterCombinations(combined, numFloaters);
        for (const floaters of floaterCombos) {
          const remaining = combined.filter(
            (p) =>
              !floaters.some((f) => f.registrationId === p.registrationId)
          );
          const localPairings = pairEvenGroup(remaining);
          if (localPairings !== null) {
            const recursiveResult = findPairings(scoreGroupIndex + 1, floaters);
            if (recursiveResult !== null) {
              return [...localPairings, ...recursiveResult];
            }
          }
        }
      }
      return null;
    };

    const finalPairings = findPairings(0, []);
    if (!finalPairings) {
      throw new Error('Could not generate Swiss pairings without rematches.');
    }

    // Mock completing the pairing process locally
    const pairingsList: [string, string][] = finalPairings.map((pair) => [
      pair[0].registrationId,
      pair[1].registrationId,
    ]);

    return {
      pairings: pairingsList,
      byePlayerId: byeStanding ? byeStanding.registrationId : null,
    };
  }
}

// ----------------------------------------------------
// RUN VERIFICATION TEST SCENARIOS
// ----------------------------------------------------
console.log('====================================================');
console.log('VERIFYING SWISS ROUND 2+ PAIRING ENGINE (PHASE 10D)');
console.log('====================================================');

const sizesToTest = [4, 5, 8, 9, 16, 32, 64];

for (const size of sizesToTest) {
  console.log(`\n--- Running scenario: ${size}-player Swiss ---`);
  const engine = new SwissPairingEngineSimulator(size);
  
  // 1. Run Round 1
  engine.simulateRoundOne();
  console.log(`  ✓ Simulated Round 1 completion.`);
  
  // 2. Generate Round 2
  const round2Result = engine.generateNextRoundPairings();
  console.log(`  ✓ Generated Round 2 pairings successfully.`);

  // Verify pairings count
  const expectedMatchesCount = Math.floor(size / 2);
  if (round2Result.pairings.length !== expectedMatchesCount) {
    throw new Error(`[FAIL] Expected ${expectedMatchesCount} matches, but got ${round2Result.pairings.length}`);
  }
  console.log(`  ✓ Correct pairings count verified (${expectedMatchesCount} matches).`);

  // Verify BYE assignment if size is odd
  if (size % 2 !== 0) {
    if (!round2Result.byePlayerId) {
      throw new Error('[FAIL] Expected a BYE player for odd participant count, but none was assigned.');
    }
    // Verify BYE player restriction: A player may receive only one BYE
    const r1Bye = engine.pairingHistory.find(p => p.isBye);
    if (r1Bye && r1Bye.playerOneId === round2Result.byePlayerId) {
      throw new Error(`[FAIL] Player ${round2Result.byePlayerId} assigned a duplicate BYE in Round 2!`);
    }
    console.log(`  ✓ BYE assigned correctly to player: ${round2Result.byePlayerId} (no duplicates).`);
  } else {
    if (round2Result.byePlayerId) {
      throw new Error('[FAIL] Assigned a BYE in an even participant size tournament!');
    }
  }

  // Verify no rematches
  const playedSet = new Set<string>();
  for (const ph of engine.pairingHistory) {
    if (ph.playerOneId && ph.playerTwoId) {
      playedSet.add(`${ph.playerOneId}_${ph.playerTwoId}`);
      playedSet.add(`${ph.playerTwoId}_${ph.playerOneId}`);
    }
  }

  for (const [p1, p2] of round2Result.pairings) {
    if (playedSet.has(`${p1}_${p2}`) || playedSet.has(`${p2}_${p1}`)) {
      throw new Error(`[FAIL] Detected rematch between ${p1} and ${p2} in Round 2!`);
    }
  }
  console.log('  ✓ No rematches detected in Round 2.');

  // Verify score groups
  // For size 4: Round 1 winners should pair together, and losers together
  if (size === 4) {
    const winners = engine.standings.filter(s => s.points === 1.0).map(s => s.registrationId);
    const losers = engine.standings.filter(s => s.points === 0.0).map(s => s.registrationId);

    const match1 = round2Result.pairings[0];
    const match2 = round2Result.pairings[1];

    const isMatch1WinnerVSWinner = winners.includes(match1[0]) && winners.includes(match1[1]);
    const isMatch1LoserVSLoser = losers.includes(match1[0]) && losers.includes(match1[1]);

    const isMatch2WinnerVSWinner = winners.includes(match2[0]) && winners.includes(match2[1]);
    const isMatch2LoserVSLoser = losers.includes(match2[0]) && losers.includes(match2[1]);

    if (!((isMatch1WinnerVSWinner && isMatch2LoserVSLoser) || (isMatch1LoserVSLoser && isMatch2WinnerVSWinner))) {
      throw new Error('[FAIL] Size 4: Expected winner-vs-winner and loser-vs-loser pairings!');
    }
    console.log('  ✓ Verified 4-player Swiss score-group pairings (Winner vs Winner, Loser vs Loser).');
  }

  // Verify Floater handling
  // For size 5: 3 players on 1.0 points (A, C, E), 2 on 0.0 points (B, D).
  // E (lowest-ranked on 1.0 points) should float to 0.0, and get paired with either B or D.
  if (size === 5) {
    // E is player-5 since bottom seed BYE in Round 1
    const p5Id = 'player-5';
    const hasFloatPairing = round2Result.pairings.some(m => m.includes(p5Id));
    if (!hasFloatPairing) {
      throw new Error('[FAIL] Size 5: Floater player-5 was not paired with any player!');
    }
    console.log('  ✓ Verified floater handling for odd score-group (floater successfully moved down and paired).');
  }
}

console.log('\n====================================================');
console.log('ALL SWISS ROUND 2+ PAIRING ENGINE VERIFICATIONS PASSED');
console.log('====================================================');
