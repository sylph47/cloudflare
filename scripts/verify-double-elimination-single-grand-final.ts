/**
 * Regression Test Suite: Double Elimination Single Grand Final Format
 *
 * Verifies:
 * 1. Exactly ONE Grand Finals match is generated. No reset match (GF-M2) is ever generated.
 * 2. If the Winners Bracket champion wins GF-M1, they are crowned champion directly.
 * 3. If the Losers Bracket champion wins GF-M1, they are crowned champion directly.
 * 4. Winner propagation, standings, and podium calculations respect the single-match rule.
 * 5. Historical data compatibility: Existing tournaments with recorded scores/matches (including legacy completed GF-M2)
 *    are preserved without deletion, data loss, or silent rewriting.
 */

import { generateDoubleElimination, propagateDoubleElimination } from '../src/utils/bracketGenerator';
import { DoubleEliminationEngine } from '../src/utils/tournamentEngine';
import { MatchStatus, TournamentFormat, TournamentStatus, Participant, Tournament, Match } from '../src/types';

let totalTests = 0;
let passedTests = 0;

function assert(condition: boolean, message: string) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✓ ${message}`);
  } else {
    console.error(`  ✗ FAILED: ${message}`);
    process.exitCode = 1;
  }
}

function assertEquals(actual: any, expected: any, message: string) {
  totalTests++;
  if (actual === expected) {
    passedTests++;
    console.log(`  ✓ ${message}`);
  } else {
    console.error(`  ✗ FAILED: ${message} (expected: ${expected}, got: ${actual})`);
    process.exitCode = 1;
  }
}

async function run() {
  console.log('================================================================');
  console.log('DOUBLE ELIMINATION SINGLE GRAND FINAL REGRESSION TEST SUITE');
  console.log('================================================================');

  const engine = new DoubleEliminationEngine();

  // Test 1: Bracket Generation has exactly ONE Grand Finals match
  console.log('\n[1] Testing Bracket Generation: Exactly ONE Grand Finals match');
  const participants4: Participant[] = [
    { id: 'p1', name: 'Player 1', registrationApproved: true },
    { id: 'p2', name: 'Player 2', registrationApproved: true },
    { id: 'p3', name: 'Player 3', registrationApproved: true },
    { id: 'p4', name: 'Player 4', registrationApproved: true },
  ];

  const rounds4 = generateDoubleElimination(participants4);
  const gfRound4 = rounds4.find(r => r.name === 'Grand Finals');
  assert(!!gfRound4, 'Grand Finals round exists in 4-player bracket');
  assertEquals(gfRound4!.matches.length, 1, 'Grand Finals contains exactly ONE match');
  assertEquals(gfRound4!.matches[0].id, 'GF-M1', 'Sole Grand Finals match has ID GF-M1');
  const gfResetMatch = gfRound4!.matches.find(m => m.id === 'GF-M2' || m.isGrandFinalReset);
  assert(!gfResetMatch, 'No GF-M2 or isGrandFinalReset match generated');

  // Verify across larger bracket sizes (8 and 16 participants)
  const participants8: Participant[] = Array.from({ length: 8 }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    registrationApproved: true,
  }));
  const rounds8 = generateDoubleElimination(participants8);
  const gfRound8 = rounds8.find(r => r.name === 'Grand Finals');
  assertEquals(gfRound8!.matches.length, 1, '8-player bracket has exactly ONE Grand Finals match');

  const participants16: Participant[] = Array.from({ length: 16 }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    registrationApproved: true,
  }));
  const rounds16 = generateDoubleElimination(participants16);
  const gfRound16 = rounds16.find(r => r.name === 'Grand Finals');
  assertEquals(gfRound16!.matches.length, 1, '16-player bracket has exactly ONE Grand Finals match');

  // Test 2: Winners Bracket Champion wins Grand Finals
  console.log('\n[2] Testing Winners Bracket Champion winning the sole Grand Finals match');
  const tourneyWB: Tournament = {
    id: 't-wb-win',
    name: 'WB Win Tournament',
    game: 'Valorant',
    format: TournamentFormat.DOUBLE_ELIMINATION,
    type: 'Individual',
    maxParticipants: 4,
    isRegistrationOpen: false,
    startDate: '2026-10-30',
    description: 'Test WB winner',
    status: TournamentStatus.LIVE,
    organizerName: 'Admin',
    announcements: [],
    participants: participants4,
    rounds: generateDoubleElimination(participants4),
  };

  // Play WB R1
  let rep = engine.reportMatch(tourneyWB, 'WB-R1-M1', 2, 0); // p1 beats p2
  tourneyWB.rounds = rep.rounds;
  rep = engine.reportMatch(tourneyWB, 'WB-R1-M2', 2, 0); // p3 beats p4
  tourneyWB.rounds = rep.rounds;

  // WB Final: p1 beats p3
  rep = engine.reportMatch(tourneyWB, 'WB-R2-M1', 2, 1);
  tourneyWB.rounds = rep.rounds;

  // LB R1: p2 beats p4
  rep = engine.reportMatch(tourneyWB, 'LB-R1-M1', 2, 0);
  tourneyWB.rounds = rep.rounds;

  // LB Final: p2 (Player B) beats p3 (Player A) -> p2 reaches GF
  rep = engine.reportMatch(tourneyWB, 'LB-R2-M1', 1, 2);
  tourneyWB.rounds = rep.rounds;

  // Verify Grand Finals slots: p1 (WB Champ) vs p2 (LB Champ)
  const gfMatchWB = tourneyWB.rounds.flatMap(r => r.matches).find(m => m.id === 'GF-M1')!;
  assertEquals(gfMatchWB.playerAId, 'p1', 'GF Slot A is p1 (WB Champ)');
  assertEquals(gfMatchWB.playerBId, 'p2', 'GF Slot B is p2 (LB Champ)');
  assert(!engine.isTournamentComplete(tourneyWB), 'Tournament not complete before GF is played');

  // p1 (WB Champ) wins GF-M1 (2-0)
  rep = engine.reportMatch(tourneyWB, 'GF-M1', 2, 0);
  tourneyWB.rounds = rep.rounds;
  tourneyWB.championId = rep.championId;
  tourneyWB.runnerUpId = rep.runnerUpId;

  assertEquals(rep.championId, 'p1', 'Champion is p1');
  assertEquals(rep.runnerUpId, 'p2', 'Runner-up is p2');
  assert(engine.isTournamentComplete(tourneyWB), 'Tournament is complete after GF-M1');
  const noResetWB = tourneyWB.rounds.flatMap(r => r.matches).find(m => m.id === 'GF-M2');
  assert(!noResetWB, 'No reset match generated when WB Champ wins');

  // Test 3: Losers Bracket Champion wins Grand Finals
  console.log('\n[3] Testing Losers Bracket Champion winning the sole Grand Finals match');
  const tourneyLB: Tournament = {
    id: 't-lb-win',
    name: 'LB Win Tournament',
    game: 'Valorant',
    format: TournamentFormat.DOUBLE_ELIMINATION,
    type: 'Individual',
    maxParticipants: 4,
    isRegistrationOpen: false,
    startDate: '2026-10-30',
    description: 'Test LB winner',
    status: TournamentStatus.LIVE,
    organizerName: 'Admin',
    announcements: [],
    participants: participants4,
    rounds: generateDoubleElimination(participants4),
  };

  // Play WB R1
  rep = engine.reportMatch(tourneyLB, 'WB-R1-M1', 2, 0); // p1 beats p2
  tourneyLB.rounds = rep.rounds;
  rep = engine.reportMatch(tourneyLB, 'WB-R1-M2', 2, 0); // p3 beats p4
  tourneyLB.rounds = rep.rounds;

  // WB Final: p1 beats p3 -> p1 to GF
  rep = engine.reportMatch(tourneyLB, 'WB-R2-M1', 2, 0);
  tourneyLB.rounds = rep.rounds;

  // LB R1: p2 beats p4
  rep = engine.reportMatch(tourneyLB, 'LB-R1-M1', 2, 0);
  tourneyLB.rounds = rep.rounds;

  // LB Final: p2 (Player B) beats p3 (Player A) -> p2 to GF
  rep = engine.reportMatch(tourneyLB, 'LB-R2-M1', 0, 2);
  tourneyLB.rounds = rep.rounds;

  // Grand Finals: p1 (WB Champ) vs p2 (LB Champ)
  // Under single GF rule: p2 (Losers Bracket Champ) beats p1 (1-2) -> p2 is Champion directly!
  rep = engine.reportMatch(tourneyLB, 'GF-M1', 1, 2);
  tourneyLB.rounds = rep.rounds;
  tourneyLB.championId = rep.championId;
  tourneyLB.runnerUpId = rep.runnerUpId;

  assertEquals(rep.championId, 'p2', 'Champion is p2 (winner from Losers Bracket)');
  assertEquals(rep.runnerUpId, 'p1', 'Runner-up is p1 (loser in Grand Finals)');
  assert(engine.isTournamentComplete(tourneyLB), 'Tournament is COMPLETE immediately without reset');
  const noResetLB = tourneyLB.rounds.flatMap(r => r.matches).find(m => m.id === 'GF-M2');
  assert(!noResetLB, 'No reset match generated when LB Champ wins');

  // Test 4: Standings and Podium Calculations
  console.log('\n[4] Testing Standings and Podium Calculations');
  const standings = engine.getStandings(tourneyLB);
  assert(standings.length === 4, 'Standings include all 4 participants');
  assertEquals(standings[0].participantId, 'p2', 'Rank 1 is p2 (Champion)');
  assertEquals(standings[1].participantId, 'p1', 'Rank 2 is p1 (Runner-up)');
  assertEquals(standings[0].rank, 1, 'Rank number is 1');
  assertEquals(standings[1].rank, 2, 'Rank number is 2');

  // Test 5: Historical Data Compatibility
  console.log('\n[5] Testing Historical Data Compatibility (Preserving Existing Results)');
  // Create a tournament that historically had an extra GF-M2 match recorded in older data
  const legacyMatches: Match[] = [
    {
      id: 'WB-R1-M1',
      matchId: 'WB-R1-M1',
      roundNumber: 1,
      roundName: 'Winners Round 1',
      matchIndex: 0,
      matchNumber: 1,
      playerAId: 'p1',
      playerBId: 'p2',
      scoreA: 2,
      scoreB: 0,
      winnerId: 'p1',
      winnerAOrB: 'A',
      status: MatchStatus.COMPLETED,
    },
    {
      id: 'GF-M1',
      matchId: 'GF-M1',
      roundNumber: 2,
      roundName: 'Grand Finals',
      matchIndex: 0,
      matchNumber: 1,
      playerAId: 'p1',
      playerBId: 'p2',
      scoreA: 1,
      scoreB: 2,
      winnerId: 'p2',
      winnerAOrB: 'B',
      status: MatchStatus.COMPLETED,
    },
    {
      id: 'GF-M2',
      matchId: 'GF-M2',
      roundNumber: 2,
      roundName: 'Grand Finals (Reset)',
      matchIndex: 1,
      matchNumber: 2,
      isGrandFinalReset: true,
      playerAId: 'p1',
      playerBId: 'p2',
      scoreA: 2,
      scoreB: 1,
      winnerId: 'p1',
      winnerAOrB: 'A',
      status: MatchStatus.COMPLETED,
    },
  ];

  const legacyTourney: Tournament = {
    id: 'legacy-tourney-1',
    name: 'Legacy Completed Tournament',
    game: 'Valorant',
    format: TournamentFormat.DOUBLE_ELIMINATION,
    type: 'Individual',
    maxParticipants: 2,
    isRegistrationOpen: false,
    startDate: '2026-09-01',
    description: 'Historical tournament',
    status: TournamentStatus.COMPLETED,
    championId: 'p1',
    runnerUpId: 'p2',
    organizerName: 'Admin',
    announcements: [],
    participants: [
      { id: 'p1', name: 'Player 1', registrationApproved: true },
      { id: 'p2', name: 'Player 2', registrationApproved: true },
    ],
    rounds: [
      { roundNumber: 1, name: 'Winners Round 1', matches: [legacyMatches[0]], isLosersBracket: false },
      { roundNumber: 2, name: 'Grand Finals', matches: [legacyMatches[1], legacyMatches[2]], isLosersBracket: false },
    ],
  };

  // Verify historical tournament is recognized as completed without modifying data
  assert(engine.isTournamentComplete(legacyTourney), 'Historical tournament with GF-M2 remains complete');
  assertEquals(legacyTourney.championId, 'p1', 'Historical champion preserved');
  assertEquals(legacyTourney.rounds[1].matches.length, 2, 'Historical matches not deleted or mutated');
  assertEquals(legacyTourney.rounds[1].matches[1].scoreA, 2, 'Historical scores intact');

  // Verify propagation on historical matches preserves completed status
  propagateDoubleElimination(legacyMatches, 'single');
  assertEquals(legacyMatches[2].status, MatchStatus.COMPLETED, 'Historical GF-M2 retains COMPLETED status');
  assertEquals(legacyMatches[2].winnerId, 'p1', 'Historical GF-M2 winner retained');

  console.log('\n==================================================');
  console.log(`TOTAL REGRESSION TESTS: ${totalTests} | PASSED: ${passedTests} | FAILED: ${totalTests - passedTests}`);
  console.log('==================================================');

  if (totalTests !== passedTests) {
    process.exit(1);
  }
}

run().catch(err => {
  console.error('Fatal error during test execution:', err);
  process.exit(1);
});
