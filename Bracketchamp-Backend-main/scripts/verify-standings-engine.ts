import { TournamentStatus, TournamentFormat, ByePlacement, MatchStatus } from '@prisma/client';

// Interfaces representing the domain models
interface Registration {
  id: string;
  seed: number | null;
  createdAt: Date;
}

interface TournamentRuleSet {
  matchFormat: string;
  allowDraws: boolean;
  swissByePoints: number;
  swissWinPoints: number;
  swissDrawPoints: number;
  swissLossPoints: number;
}

interface Tournament {
  id: string;
  format: TournamentFormat;
  status: TournamentStatus;
  ruleSet: TournamentRuleSet;
}

interface SwissRound {
  id: string;
  roundNumber: number;
}

interface BracketMatch {
  id: string;
  playerOneRegistrationId: string | null;
  playerTwoRegistrationId: string | null;
  playerOneScore: number;
  playerTwoScore: number;
  winnerRegistrationId: string | null;
  status: MatchStatus;
  swissRound: SwissRound & {
    stage: {
      id: string;
      tournament: Tournament;
    };
  };
}

interface SwissStanding {
  id: string;
  stageId: string;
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

// Simulated Swiss Standings Engine matching SwissStandingsService exactly
class StandingsEngineSimulator {
  public matches: Map<string, BracketMatch> = new Map();
  public standings: Map<string, SwissStanding> = new Map();
  public pairingHistory: Map<string, PairingHistory> = new Map();

  // Load a mock environment
  public setupEnvironment(
    size: number,
    allowDraws: boolean = false,
    ruleOverrides?: Partial<TournamentRuleSet>,
  ) {
    this.matches.clear();
    this.standings.clear();
    this.pairingHistory.clear();

    const stageId = 'stage-1';
    const tournamentId = 'tournament-1';

    const ruleSet: TournamentRuleSet = {
      matchFormat: 'BO1',
      allowDraws,
      swissByePoints: 1.0,
      swissWinPoints: 1.0,
      swissDrawPoints: 0.5,
      swissLossPoints: 0.0,
      ...ruleOverrides,
    };

    const tournament: Tournament = {
      id: tournamentId,
      format: TournamentFormat.SWISS,
      status: TournamentStatus.LIVE,
      ruleSet,
    };

    const swissRound: SwissRound = {
      id: 'round-1',
      roundNumber: 1,
    };

    const participants: Registration[] = Array.from({ length: size }, (_, i) => ({
      id: `player-${i + 1}`,
      seed: i + 1,
      createdAt: new Date(),
    }));

    // Initialize Standings
    for (const p of participants) {
      this.standings.set(p.id, {
        id: `standing-${p.id}`,
        stageId,
        registrationId: p.id,
        registration: p,
        wins: 0,
        losses: 0,
        draws: 0,
        points: 0.0,
        currentRank: 1,
        scoreGroup: 0.0,
      });
    }

    // Assign BYE if odd size
    let byePlayer: Registration | null = null;
    const pairingPool = [...participants];
    if (size % 2 !== 0) {
      byePlayer = pairingPool[pairingPool.length - 1];
      pairingPool.pop();

      // Setup BYE pairing history (semantic representation)
      this.pairingHistory.set(`bye-${byePlayer.id}`, {
        id: `pairing-bye-${byePlayer.id}`,
        stageId,
        playerOneId: byePlayer.id,
        playerTwoId: null,
        roundNumber: 1,
        winnerId: byePlayer.id,
        isBye: true,
        standingsProcessedAt: new Date(),
      });

      // Award BYE points initially as done in generation
      const standing = this.standings.get(byePlayer.id)!;
      standing.wins = 1;
      standing.points = ruleSet.swissByePoints;
      standing.scoreGroup = ruleSet.swissByePoints;
    }

    // Setup matches and pairings
    const halfSize = pairingPool.length / 2;
    for (let i = 0; i < halfSize; i++) {
      const p1 = pairingPool[i];
      const p2 = pairingPool[i + halfSize];
      const matchId = `match-${i + 1}`;

      const match: BracketMatch = {
        id: matchId,
        playerOneRegistrationId: p1.id,
        playerTwoRegistrationId: p2.id,
        playerOneScore: 0,
        playerTwoScore: 0,
        winnerRegistrationId: null,
        status: MatchStatus.PENDING,
        swissRound: {
          ...swissRound,
          stage: {
            id: stageId,
            tournament,
          },
        },
      };

      this.matches.set(matchId, match);

      this.pairingHistory.set(`${p1.id}-${p2.id}`, {
        id: `pairing-${i + 1}`,
        stageId,
        playerOneId: p1.id,
        playerTwoId: p2.id,
        roundNumber: 1,
        winnerId: null,
        isBye: false,
        standingsProcessedAt: null,
      });
    }

    // Initial Rank Calculation
    this.recalculateRanks(stageId);
  }

  // Pure representation of SwissStandingsService.updateStandings logic
  public updateStandings(matchId: string, playerOneScore: number, playerTwoScore: number, winnerIdOverride?: string | null) {
    const match = this.matches.get(matchId);
    if (!match) {
      throw new Error(`Match with ID ${matchId} not found`);
    }

    const swissRound = match.swissRound;
    const stage = swissRound.stage;
    const tournament = stage.tournament;

    if (tournament.format !== TournamentFormat.SWISS) {
      throw new Error('Tournament format must be SWISS.');
    }

    if (tournament.status === TournamentStatus.COMPLETED) {
      throw new Error('Cannot update standings for a completed tournament.');
    }

    if (tournament.status === TournamentStatus.ARCHIVED) {
      throw new Error('Cannot update standings for an archived tournament.');
    }

    const ruleSet = tournament.ruleSet;
    const p1Id = match.playerOneRegistrationId;
    const p2Id = match.playerTwoRegistrationId;
    if (!p1Id || !p2Id) {
      throw new Error('Match is missing participant registrations.');
    }

    // Lookup pairing history
    let pairing = this.pairingHistory.get(`${p1Id}-${p2Id}`) || this.pairingHistory.get(`${p2Id}-${p1Id}`);
    if (!pairing) {
      throw new Error(`Missing PairingHistory for the pairing.`);
    }

    if (pairing.standingsProcessedAt !== null) {
      throw new Error('Standings for this match have already been updated (duplicate update protection).');
    }

    const isDraw = playerOneScore === playerTwoScore;
    if (isDraw && !ruleSet.allowDraws) {
      throw new Error('Match ended in a draw, but draws are disabled in ruleset.');
    }

    const standing1 = this.standings.get(p1Id);
    const standing2 = this.standings.get(p2Id);
    if (!standing1 || !standing2) {
      throw new Error('One or both participants are missing SwissStanding records.');
    }

    const winPoints = ruleSet.swissWinPoints;
    const drawPoints = ruleSet.swissDrawPoints;
    const lossPoints = ruleSet.swissLossPoints;

    let p1WinsDelta = 0;
    let p1LossesDelta = 0;
    let p1DrawsDelta = 0;
    let p1PointsDelta = 0;

    let p2WinsDelta = 0;
    let p2LossesDelta = 0;
    let p2DrawsDelta = 0;
    let p2PointsDelta = 0;

    let newWinnerId: string;

    if (isDraw) {
      p1DrawsDelta = 1;
      p1PointsDelta = drawPoints;

      p2DrawsDelta = 1;
      p2PointsDelta = drawPoints;

      newWinnerId = '00000000-0000-0000-0000-000000000000';
    } else {
      const p1Won = winnerIdOverride === p1Id || playerOneScore > playerTwoScore;
      if (p1Won) {
        p1WinsDelta = 1;
        p1PointsDelta = winPoints;

        p2LossesDelta = 1;
        p2PointsDelta = lossPoints;

        newWinnerId = p1Id;
      } else {
        p2WinsDelta = 1;
        p2PointsDelta = winPoints;

        p1LossesDelta = 1;
        p1PointsDelta = lossPoints;

        newWinnerId = p2Id;
      }
    }

    // Persist updated standings
    standing1.wins += p1WinsDelta;
    standing1.losses += p1LossesDelta;
    standing1.draws += p1DrawsDelta;
    standing1.points += p1PointsDelta;
    standing1.scoreGroup = standing1.points;

    standing2.wins += p2WinsDelta;
    standing2.losses += p2LossesDelta;
    standing2.draws += p2DrawsDelta;
    standing2.points += p2PointsDelta;
    standing2.scoreGroup = standing2.points;

    // Record result in PairingHistory
    pairing.winnerId = newWinnerId;
    pairing.standingsProcessedAt = new Date();

    // Recalculate ranks
    this.recalculateRanks(stage.id);
  }

  private recalculateRanks(stageId: string) {
    const allStandings = Array.from(this.standings.values());

    allStandings.sort((a, b) => {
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
      return a.registration.id.localeCompare(b.registration.id);
    });

    for (let i = 0; i < allStandings.length; i++) {
      allStandings[i].currentRank = i + 1;
    }
  }
}

// Runner
function verify() {
  console.log('====================================================');
  console.log('VERIFYING SWISS STANDINGS ENGINE (PHASE 10C)');
  console.log('====================================================\n');

  const sizes = [2, 4, 5, 8, 16, 32, 64];
  const engine = new StandingsEngineSimulator();

  for (const size of sizes) {
    console.log(`Running scenario: ${size}-player Swiss`);
    engine.setupEnvironment(size, true); // Allow draws

    // Check sizes and setups
    const totalStandings = engine.standings.size;
    if (totalStandings !== size) {
      throw new Error(`[FAIL] Expected ${size} standings, got ${totalStandings}`);
    }

    if (size % 2 !== 0) {
      // Check BYE
      const byePlayerId = `player-${size}`;
      const byePairing = engine.pairingHistory.get(`bye-${byePlayerId}`);
      if (!byePairing || !byePairing.isBye || byePairing.winnerId !== byePlayerId) {
        throw new Error(`[FAIL] Semantic BYE record not correctly setup for player ${byePlayerId}`);
      }
      const byeStanding = engine.standings.get(byePlayerId)!;
      if (byeStanding.wins !== 1 || byeStanding.points !== 1.0) {
        throw new Error(`[FAIL] BYE player standing wins/points wrong. Got wins:${byeStanding.wins}, points:${byeStanding.points}`);
      }
    }

    // Complete a match as a Win-Loss
    const matchId = 'match-1';
    const match = engine.matches.get(matchId)!;
    const p1 = match.playerOneRegistrationId!;
    const p2 = match.playerTwoRegistrationId!;

    console.log(`  * Completing match: ${p1} vs ${p2} with score 1-0`);
    engine.updateStandings(matchId, 1, 0, p1);

    // Verify standings
    const st1 = engine.standings.get(p1)!;
    const st2 = engine.standings.get(p2)!;

    if (st1.wins !== 1 || st1.points !== 1.0 || st1.scoreGroup !== 1.0) {
      throw new Error(`[FAIL] Winner standing not correctly updated.`);
    }
    if (st2.losses !== 1 || st2.points !== 0.0 || st2.scoreGroup !== 0.0) {
      throw new Error(`[FAIL] Loser standing not correctly updated.`);
    }

    // Check Ranking: Winner should be ranked above Loser
    if (st1.currentRank >= st2.currentRank) {
      throw new Error(`[FAIL] Winner must rank above loser. Winner Rank: ${st1.currentRank}, Loser Rank: ${st2.currentRank}`);
    }

    // Verify that standingsProcessedAt is now correctly set and duplicate checking is independent of winnerId
    const completedPairing = engine.pairingHistory.get(`${p1}-${p2}`) || engine.pairingHistory.get(`${p2}-${p1}`);
    if (!completedPairing || completedPairing.standingsProcessedAt === null) {
      throw new Error('[FAIL] Expected standingsProcessedAt to be set after a successful update.');
    }

    // Artificially reset winnerId to null but keep standingsProcessedAt populated
    completedPairing.winnerId = null;
    try {
      engine.updateStandings(matchId, 1, 0, p1);
      throw new Error('[FAIL] Standings update was allowed when standingsProcessedAt is set, even though winnerId was null!');
    } catch (err: any) {
      if (!err.message.includes('duplicate update protection')) {
        throw err;
      }
      console.log('  ✓ Verified duplicate protection relies on standingsProcessedAt, independent of winnerId.');
    }

    // Restore winnerId for subsequent checks
    completedPairing.winnerId = p1;

    // Verify Duplicate protection
    try {
      engine.updateStandings(matchId, 1, 0, p1);
      throw new Error('[FAIL] Standings update twice did not throw error!');
    } catch (err: any) {
      if (!err.message.includes('duplicate update protection')) {
        throw err;
      }
      console.log('  ✓ Duplicate update protection successfully prevented double scoring.');
    }

    console.log(`  ✓ ${size}-player Swiss Win-Loss update and rankings are verified!`);
  }

  // Verify Draw updates
  console.log('\nVerifying Draw behavior...');
  engine.setupEnvironment(4, true); // 4 players, allows draws
  const dMatchId = 'match-1';
  const dm = engine.matches.get(dMatchId)!;
  const dp1 = dm.playerOneRegistrationId!;
  const dp2 = dm.playerTwoRegistrationId!;

  console.log(`  * Completing match as draw: ${dp1} vs ${dp2} with score 1-1`);
  engine.updateStandings(dMatchId, 1, 1);

  const dst1 = engine.standings.get(dp1)!;
  const dst2 = engine.standings.get(dp2)!;

  if (dst1.draws !== 1 || dst1.points !== 0.5 || dst1.scoreGroup !== 0.5) {
    throw new Error(`[FAIL] Player 1 draw standing incorrect. Got points: ${dst1.points}`);
  }
  if (dst2.draws !== 1 || dst2.points !== 0.5 || dst2.scoreGroup !== 0.5) {
    throw new Error(`[FAIL] Player 2 draw standing incorrect. Got points: ${dst2.points}`);
  }
  console.log('  ✓ Draw standings updates verified successfully!');

  // Verify Reject draw if draws are disabled
  console.log('\nVerifying Draw rejection when draws disabled...');
  engine.setupEnvironment(4, false); // allows draws = false
  try {
    engine.updateStandings(dMatchId, 1, 1);
    throw new Error('[FAIL] Allowed draw when draws are disabled!');
  } catch (err: any) {
    if (!err.message.includes('draws are disabled')) {
      throw err;
    }
    console.log('  ✓ Correctly rejected draw when ruleset disables draws.');
  }

  // Verify Configurable Points (Win=3, Draw=1, Loss=0)
  console.log('\nVerifying Configurable Scoring Points (Win=3.0, Draw=1.0, Loss=0.0)...');
  engine.setupEnvironment(4, true, {
    swissWinPoints: 3.0,
    swissDrawPoints: 1.0,
    swissLossPoints: 0.0,
  });

  // Test custom win points
  const matchW = engine.matches.get('match-1')!;
  engine.updateStandings('match-1', 1, 0, matchW.playerOneRegistrationId);
  const stW = engine.standings.get(matchW.playerOneRegistrationId!)!;
  if (stW.points !== 3.0) {
    throw new Error(`[FAIL] Expected 3.0 win points, got ${stW.points}`);
  }

  // Test custom draw points
  const matchD = engine.matches.get('match-2')!;
  engine.updateStandings('match-2', 1, 1);
  const stD = engine.standings.get(matchD.playerOneRegistrationId!)!;
  if (stD.points !== 1.0) {
    throw new Error(`[FAIL] Expected 1.0 draw points, got ${stD.points}`);
  }
  console.log('  ✓ Configurable win and draw points successfully applied!');

  console.log('\n====================================================');
  console.log('ALL SWISS STANDINGS ENGINE PROGRAMMATIC VERIFICATIONS PASSED');
  console.log('====================================================');
}

verify();
