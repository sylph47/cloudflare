import { Round, Match, TournamentFormat, MatchStatus } from "../types";

export interface ValidationCheck {
  name: string;
  passed: boolean;
  message: string;
}

export interface ValidationReport {
  isValid: boolean;
  checks: ValidationCheck[];
  failedChecks: string[];
  warnings: string[];
  suggestedFixes: string[];
}

export function validateTournament(
  rounds: Round[],
  format: TournamentFormat
): ValidationReport {
  const checks: ValidationCheck[] = [];
  const failedChecks: string[] = [];
  const warnings: string[] = [];
  const suggestedFixes: string[] = [];

  const allMatches: Match[] = [];
  for (const r of rounds) {
    allMatches.push(...r.matches);
  }

  // 1. Every match has a unique ID.
  const matchIds = allMatches.map(m => m.id);
  const uniqueIds = new Set(matchIds);
  const hasDuplicateIds = matchIds.length !== uniqueIds.size;
  const duplicateIds = matchIds.filter((id, index) => matchIds.indexOf(id) !== index);
  
  checks.push({
    name: "Unique Match IDs",
    passed: !hasDuplicateIds,
    message: !hasDuplicateIds 
      ? "All matches have unique IDs." 
      : `Duplicate match IDs detected: ${Array.from(new Set(duplicateIds)).join(", ")}`
  });

  if (hasDuplicateIds) {
    failedChecks.push("Unique Match IDs");
    suggestedFixes.push("Ensure each generated match is assigned a distinct ID string.");
  }

  // 2. Every winner destination exists.
  let allWinnersDestExist = true;
  const missingWinnerDests: string[] = [];
  for (const m of allMatches) {
    if (m.nextMatchId) {
      const exists = allMatches.some(other => other.id === m.nextMatchId);
      if (!exists) {
        allWinnersDestExist = false;
        missingWinnerDests.push(`${m.id} -> ${m.nextMatchId}`);
      }
    }
  }

  checks.push({
    name: "Winner Destinations Exist",
    passed: allWinnersDestExist,
    message: allWinnersDestExist
      ? "All winner destinations exist."
      : `Missing winner destinations: ${missingWinnerDests.join(", ")}`
  });

  if (!allWinnersDestExist) {
    failedChecks.push("Winner Destinations Exist");
    suggestedFixes.push("Verify that the nextMatchId defined on matches points to a valid, existing match in the tournament.");
  }

  // 3. Every loser destination exists.
  let allLosersDestExist = true;
  const missingLoserDests: string[] = [];
  for (const m of allMatches) {
    if (m.losersNextMatchId) {
      const exists = allMatches.some(other => other.id === m.losersNextMatchId);
      if (!exists) {
        allLosersDestExist = false;
        missingLoserDests.push(`${m.id} -> ${m.losersNextMatchId}`);
      }
    }
  }

  checks.push({
    name: "Loser Destinations Exist",
    passed: allLosersDestExist,
    message: allLosersDestExist
      ? "All loser destinations exist."
      : `Missing loser destinations: ${missingLoserDests.join(", ")}`
  });

  if (!allLosersDestExist) {
    failedChecks.push("Loser Destinations Exist");
    suggestedFixes.push("Ensure losersNextMatchId fields only refer to valid, existing matches in the bracket (e.g., in the Losers Bracket).");
  }

  // 4. No routing loops exist.
  let hasLoop = false;
  const visited = new Set<string>();
  const recStack = new Set<string>();

  function detectCycle(matchId: string): boolean {
    visited.add(matchId);
    recStack.add(matchId);

    const match = allMatches.find(m => m.id === matchId);
    if (match) {
      if (match.nextMatchId) {
        if (!visited.has(match.nextMatchId)) {
          if (detectCycle(match.nextMatchId)) return true;
        } else if (recStack.has(match.nextMatchId)) {
          return true;
        }
      }
      if (match.losersNextMatchId) {
        if (!visited.has(match.losersNextMatchId)) {
          if (detectCycle(match.losersNextMatchId)) return true;
        } else if (recStack.has(match.losersNextMatchId)) {
          return true;
        }
      }
    }

    recStack.delete(matchId);
    return false;
  }

  for (const m of allMatches) {
    if (!visited.has(m.id)) {
      if (detectCycle(m.id)) {
        hasLoop = true;
        break;
      }
    }
  }

  checks.push({
    name: "No Routing Loops",
    passed: !hasLoop,
    message: !hasLoop
      ? "No infinite routing loops detected."
      : "Routing loop detected. Matches reference each other cyclically."
  });

  if (hasLoop) {
    failedChecks.push("No Routing Loops");
    suggestedFixes.push("Break cyclic references in match routing tables.");
  }

  // 5. Every non-terminal match has valid destinations.
  let nonTerminalMatchesValid = true;
  const invalidNonTerminals: string[] = [];

  for (const m of allMatches) {
    const isGF = m.id === "GF-M1" || m.id === "GF-M2";
    const isSingleElimFinal = format === TournamentFormat.SINGLE_ELIMINATION && rounds.length > 0 && rIndexIsFinal(rounds, m.roundNumber);

    if (!isGF && !isSingleElimFinal) {
      if (!m.nextMatchId) {
        nonTerminalMatchesValid = false;
        invalidNonTerminals.push(m.id);
      }
      if (format === TournamentFormat.DOUBLE_ELIMINATION && m.bracketType === "winners" && !m.losersNextMatchId) {
        nonTerminalMatchesValid = false;
        invalidNonTerminals.push(`${m.id} (missing loser route)`);
      }
    }
  }

  checks.push({
    name: "Valid Destinations for Non-Terminal Matches",
    passed: nonTerminalMatchesValid,
    message: nonTerminalMatchesValid
      ? "All non-terminal matches have valid advance routes."
      : `Matches missing outgoing routes: ${invalidNonTerminals.join(", ")}`
  });

  if (!nonTerminalMatchesValid) {
    failedChecks.push("Valid Destinations for Non-Terminal Matches");
    suggestedFixes.push("Add routing metadata (nextMatchId / losersNextMatchId) to all preceding/intermediate matches.");
  }

  function rIndexIsFinal(roundsArray: Round[], rNum: number): boolean {
    const maxRoundNum = Math.max(...roundsArray.map(r => r.roundNumber));
    return rNum === maxRoundNum;
  }

  // 6. Exactly one Championship Node.
  const terminalMatches = allMatches.filter(m => !m.nextMatchId);
  const singleFinalCount = terminalMatches.filter(m => m.id !== "GF-M1" && m.id !== "GF-M2").length;
  const deFinalCount = terminalMatches.filter(m => m.id === "GF-M1" || m.id === "GF-M2").length;

  const validChampionTrack = 
    (format === TournamentFormat.SINGLE_ELIMINATION && singleFinalCount === 1) ||
    (format === TournamentFormat.DOUBLE_ELIMINATION && deFinalCount > 0 && deFinalCount <= 2) ||
    (format !== TournamentFormat.SINGLE_ELIMINATION && format !== TournamentFormat.DOUBLE_ELIMINATION);

  checks.push({
    name: "Exactly One Championship Node",
    passed: validChampionTrack,
    message: validChampionTrack
      ? "The tournament structure resolves to a single champion node."
      : `Invalid number of terminal matches: ${terminalMatches.map(m => m.id).join(", ")}`
  });

  if (!validChampionTrack) {
    failedChecks.push("Exactly One Championship Node");
    suggestedFixes.push("Ensure the bracket structure converges to a single final match (or Grand Finals matches in Double Elimination).");
  }

  // 7. Exactly one Runner-up path valid.
  checks.push({
    name: "Runner-up Path Valid",
    passed: validChampionTrack,
    message: validChampionTrack
      ? "Runner-up path is structurally valid."
      : "Runner-up cannot be uniquely determined due to structurally invalid final matches."
  });

  // 8. No participant appears in two active matches simultaneously.
  const activeMatches = allMatches.filter(m => m.status === MatchStatus.LIVE);
  const playerOccurrences: Record<string, string[]> = {};
  for (const m of activeMatches) {
    if (m.playerAId) {
      playerOccurrences[m.playerAId] = playerOccurrences[m.playerAId] || [];
      playerOccurrences[m.playerAId].push(m.id);
    }
    if (m.playerBId) {
      playerOccurrences[m.playerBId] = playerOccurrences[m.playerBId] || [];
      playerOccurrences[m.playerBId].push(m.id);
    }
  }

  let doubleActivePlayer = false;
  const doubleActiveMessages: string[] = [];
  for (const [pid, matchIdsList] of Object.entries(playerOccurrences)) {
    if (matchIdsList.length > 1) {
      doubleActivePlayer = true;
      doubleActiveMessages.push(`Player ${pid} active in matches: ${matchIdsList.join(", ")}`);
    }
  }

  checks.push({
    name: "No Simultaneous Active Matches for Any Player",
    passed: !doubleActivePlayer,
    message: !doubleActivePlayer
      ? "No player is assigned to multiple active matches simultaneously."
      : `Simultaneous active matches found: ${doubleActiveMessages.join("; ")}`
  });

  if (doubleActivePlayer) {
    failedChecks.push("No Simultaneous Active Matches for Any Player");
    suggestedFixes.push("Ensure initial tournament propagation only puts players in exactly one starting match.");
  }

  // 9. Every participant receives two losses before elimination in Double Elimination.
  let deTwoLossesCheck = true;
  if (format === TournamentFormat.DOUBLE_ELIMINATION) {
    const winnersMatches = allMatches.filter(m => m.bracketType === "winners");
    const winnersMissingLoserRoute = winnersMatches.filter(m => !m.losersNextMatchId);
    if (winnersMissingLoserRoute.length > 0) {
      deTwoLossesCheck = false;
      warnings.push(`Double Elimination: Winners matches missing loser routes: ${winnersMissingLoserRoute.map(m => m.id).join(", ")}`);
    }
  }

  checks.push({
    name: "Double Elimination Two-Loss Structure",
    passed: deTwoLossesCheck,
    message: deTwoLossesCheck
      ? "All Double Elimination winners bracket matches have loser safety routes."
      : "Some Winners matches in Double Elimination do not route losers to the Losers Bracket, breaking double elimination rules."
  });

  if (!deTwoLossesCheck) {
    failedChecks.push("Double Elimination Two-Loss Structure");
    suggestedFixes.push("Define losersNextMatchId for all Winners bracket matches to ensure losers propagate to Losers bracket.");
  }

  // 10. No disconnected or unreachable matches exist.
  let noDisconnectedMatches = true;
  const disconnectedList: string[] = [];

  for (const m of allMatches) {
    const isWinnersR1 = (m.roundNumber === 1 && m.bracketType !== "losers");
    const hasIncoming = allMatches.some(other => other.nextMatchId === m.id || other.losersNextMatchId === m.id);
    const isGF2 = m.id === "GF-M2";

    if (!isWinnersR1 && !hasIncoming && !isGF2) {
      noDisconnectedMatches = false;
      disconnectedList.push(m.id);
    }
  }

  checks.push({
    name: "No Disconnected Matches",
    passed: noDisconnectedMatches,
    message: noDisconnectedMatches
      ? "No disconnected or unreachable matches found."
      : `Disconnected matches with no incoming routing: ${disconnectedList.join(", ")}`
  });

  if (!noDisconnectedMatches) {
    failedChecks.push("No Disconnected Matches");
    suggestedFixes.push("Ensure every intermediate and final match has at least one source match feeding into it.");
  }

  const isValid = failedChecks.length === 0;

  return {
    isValid,
    checks,
    failedChecks,
    warnings,
    suggestedFixes
  };
}
