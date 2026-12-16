import { validateTournament } from "../utils/engineValidator";
import { generateSingleElimination, generateDoubleElimination } from "../utils/bracketGenerator";
import { Round, Match, TournamentFormat, MatchStatus } from "../types";
import { assert, assertEquals } from "./assertions";

export const engineValidatorTests = {
  name: "Engine Structural Validator",
  tests: [
    {
      name: "Validate Perfect Single Elimination Bracket",
      fn: () => {
        const participants = Array.from({ length: 8 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        const rounds = generateSingleElimination(participants);
        const report = validateTournament(rounds, TournamentFormat.SINGLE_ELIMINATION);
        
        assert(report.isValid, "Standard 8-player Single Elimination should pass structural validation");
        assertEquals(report.failedChecks.length, 0, "No failed checks on perfect bracket");
      }
    },
    {
      name: "Validate Perfect Double Elimination Bracket",
      fn: () => {
        const participants = Array.from({ length: 4 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        const rounds = generateDoubleElimination(participants, 'reset');
        const report = validateTournament(rounds, TournamentFormat.DOUBLE_ELIMINATION);
        
        assert(report.isValid, "Standard 4-player Double Elimination should pass structural validation");
        assertEquals(report.failedChecks.length, 0, "No failed checks on perfect DE bracket");
      }
    },
    {
      name: "Detect Duplicate Match IDs",
      fn: () => {
        const participants = Array.from({ length: 4 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        const rounds = generateSingleElimination(participants);
        // Introduce duplicate match ID
        rounds[1].matches[0].id = rounds[0].matches[0].id;

        const report = validateTournament(rounds, TournamentFormat.SINGLE_ELIMINATION);
        assert(!report.isValid, "Should flag tournament as invalid if duplicate IDs exist");
        assert(report.failedChecks.includes("Unique Match IDs"), "Should explicitly identify 'Unique Match IDs' failure");
      }
    },
    {
      name: "Detect Missing Winner Routing / Disconnected Matches",
      fn: () => {
        const participants = Array.from({ length: 4 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        const rounds = generateSingleElimination(participants);
        // Corrupt routing: set nextMatchId of an intermediate match to undefined
        rounds[0].matches[0].nextMatchId = undefined;

        const report = validateTournament(rounds, TournamentFormat.SINGLE_ELIMINATION);
        assert(!report.isValid, "Should fail due to missing routing");
        assert(
          report.failedChecks.includes("Valid Destinations for Non-Terminal Matches"), 
          "Should report destination failure for non-terminal match"
        );
      }
    },
    {
      name: "Detect Routing Cycles",
      fn: () => {
        const participants = Array.from({ length: 4 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        const rounds = generateSingleElimination(participants);
        // Create an infinite routing loop
        rounds[1].matches[0].nextMatchId = rounds[0].matches[0].id;
        rounds[1].matches[0].nextMatchSlot = 'A';

        const report = validateTournament(rounds, TournamentFormat.SINGLE_ELIMINATION);
        assert(!report.isValid, "Should fail when a loop is introduced");
        assert(report.failedChecks.includes("No Routing Loops"), "Should report routing cycle failure");
      }
    },
    {
      name: "Detect Multiple Championship Nodes",
      fn: () => {
        const participants = Array.from({ length: 8 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        const rounds = generateSingleElimination(participants);
        // Sever finals routing to create two disconnected terminal branches (multiple champions)
        rounds[1].matches[0].nextMatchId = undefined;
        rounds[1].matches[1].nextMatchId = undefined;

        const report = validateTournament(rounds, TournamentFormat.SINGLE_ELIMINATION);
        assert(!report.isValid, "Should fail on multiple final matches");
        assert(report.failedChecks.includes("Exactly One Championship Node"), "Should report champion node convergence failure");
      }
    }
  ]
};
