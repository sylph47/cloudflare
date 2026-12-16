import axios from "axios";
import { normalizeTournamentDto } from "../src/services/api/tournament.service";
import { getGroupStandings, propagateGroupStageToPlayoffs } from "../src/utils/bracketGenerator";
import { MatchStatus, TournamentFormat, TournamentStatus } from "../src/types";

async function runRegressionVerification() {
  console.log("=== VERIFYING GROUP STAGE + PLAYOFFS FIX ===");

  // 1. Fetch live production tournament
  const res = await axios.get("https://bractrac.onrender.com/api/v1/tournaments/addc7b84-ac8a-44e5-932a-894fc300f207");
  const raw = res.data.data || res.data;
  console.log("1. Successfully fetched production tournament payload from backend.");

  // 2. Normalize DTO
  const tournament = normalizeTournamentDto(raw);
  console.log("2. Normalized tournament DTO.");

  // 3. Verify Group Stage / League Phase integrity
  if (!tournament.groups || tournament.groups.length !== 2) {
    throw new Error(`Expected 2 groups, got ${tournament.groups?.length}`);
  }
  console.log("✓ Groups count is 2 (Group A and Group B).");

  const [groupA, groupB] = tournament.groups;

  // Verify group rounds (must be 7 rounds, 4 matches each = 28 matches per group)
  if (!groupA.rounds || groupA.rounds.length !== 7) {
    throw new Error(`Expected Group A to have 7 rounds, got ${groupA.rounds?.length}`);
  }
  if (!groupB.rounds || groupB.rounds.length !== 7) {
    throw new Error(`Expected Group B to have 7 rounds, got ${groupB.rounds?.length}`);
  }
  console.log("✓ Group A has 7 rounds and Group B has 7 rounds (Rounds: 7 in League Phase).");

  const totalMatchesA = groupA.rounds.reduce((acc, r) => acc + (r.matches?.length || 0), 0);
  const totalMatchesB = groupB.rounds.reduce((acc, r) => acc + (r.matches?.length || 0), 0);
  if (totalMatchesA !== 28 || totalMatchesB !== 28) {
    throw new Error(`Expected 28 matches per group, got ${totalMatchesA} and ${totalMatchesB}`);
  }
  console.log("✓ Total matches in Group A: 28, Group B: 28 (No 'No matches found' regression).");

  // Verify group standings
  const standingsA = getGroupStandings(groupA, tournament.participants, tournament);
  const standingsB = getGroupStandings(groupB, tournament.participants, tournament);

  if (standingsA.length !== 8 || standingsB.length !== 8) {
    throw new Error(`Expected 8 standings per group, got ${standingsA.length} and ${standingsB.length}`);
  }

  // Check top rankers in Group A and Group B
  console.log(`✓ Group A Rank 1: ${standingsA[0].name} (Wins: ${standingsA[0].wins}, Points: ${standingsA[0].points})`);
  console.log(`✓ Group B Rank 1: ${standingsB[0].name} (Wins: ${standingsB[0].wins}, Points: ${standingsB[0].points})`);

  if (standingsA[0].points === 0 || standingsB[0].points === 0) {
    throw new Error("Standings have reset to 0-0! Fix failed.");
  }
  if (standingsA[0].name !== "Player 13" || standingsA[0].points !== 18) {
    throw new Error(`Group A Rank 1 expected Player 13 with 18 points, got ${standingsA[0].name} with ${standingsA[0].points}`);
  }
  if (standingsB[0].name !== "Player 7" || standingsB[0].points !== 18) {
    throw new Error(`Group B Rank 1 expected Player 7 with 18 points, got ${standingsB[0].name} with ${standingsB[0].points}`);
  }
  console.log("✓ All original group standings and points preserved intact from backend database!");

  // 4. Verify Playoff Phase integrity
  if (!tournament.playoffRounds || tournament.playoffRounds.length === 0) {
    throw new Error("Playoff rounds missing!");
  }
  console.log(`✓ Playoff rounds count: ${tournament.playoffRounds.length}`);

  const playoffR1Matches = tournament.playoffRounds[0].matches;
  if (!playoffR1Matches || playoffR1Matches.length === 0) {
    throw new Error("Playoff Round 1 matches missing!");
  }
  console.log(`✓ Playoff Round 1 matches count: ${playoffR1Matches.length}`);
  playoffR1Matches.forEach((m, idx) => {
    console.log(`  Match ${idx + 1}: ${m.playerAName} vs ${m.playerBName} [Status: ${m.status}]`);
  });

  // Verify stages configuration
  if (!tournament.stages || tournament.stages.length < 2) {
    throw new Error(`Expected at least 2 stages, got ${tournament.stages?.length}`);
  }
  const stage1 = tournament.stages[0];
  const stage2 = tournament.stages[1];

  console.log(`✓ Stage 1: ${stage1.name} (Format: ${stage1.format}, Status: ${stage1.status}, Rounds: ${stage1.rounds?.length})`);
  console.log(`✓ Stage 2: ${stage2.name} (Format: ${stage2.format}, Status: ${stage2.status}, Rounds: ${stage2.rounds?.length})`);

  if (stage1.status !== TournamentStatus.COMPLETED) {
    throw new Error(`Expected Stage 1 status to be COMPLETED, got ${stage1.status}`);
  }
  if (stage2.status !== TournamentStatus.LIVE) {
    throw new Error(`Expected Stage 2 status to be LIVE, got ${stage2.status}`);
  }

  // 5. Verify propagation logic does not reset group data
  const propagationSuccess = propagateGroupStageToPlayoffs(
    tournament.groups,
    tournament.playoffRounds,
    tournament.participants,
    tournament
  );
  console.log(`✓ propagateGroupStageToPlayoffs executed with success: ${propagationSuccess}`);

  // Re-verify standings after propagation
  const standingsAfter = getGroupStandings(tournament.groups[0], tournament.participants, tournament);
  if (standingsAfter[0].points !== 18) {
    throw new Error("Standings reset after propagation!");
  }
  console.log("✓ Group standings remained intact after propagation!");

  console.log("\n========================================================");
  console.log("ALL GROUP STAGE + PLAYOFFS REGRESSION CHECKS PASSED!");
  console.log("========================================================");
}

runRegressionVerification().catch(err => {
  console.error("VERIFICATION FAILED:", err);
  process.exit(1);
});
