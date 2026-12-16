/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { assert, assertEquals } from "./assertions";
import { TournamentSimulationEngine } from "../simulator/SimulationEngine";
import { TournamentFormat, TournamentStatus } from "../types";
import { SimulationConfig, SimulationStatus } from "../simulator/SimulationTypes";

export const simulationFullPlayTests = {
  name: "Tournament Simulation Full Matchplay & Execution Suite",
  tests: [
    {
      name: "Simulate and Validate Single Elimination Tournaments",
      fn: async () => {
        const engine = new TournamentSimulationEngine();
        const sizes = [4, 8, 16];

        for (const size of sizes) {
          const config: SimulationConfig = {
            tournamentId: `play-single-elim-${size}`,
            name: `Single Elimination Play - ${size} Players`,
            format: TournamentFormat.SINGLE_ELIMINATION,
            participantCount: size,
            isTeamBased: false
          };

          const result = await engine.runSingle(config);
          
          assertEquals(result.status, SimulationStatus.COMPLETED, "Simulation should complete successfully.");
          assert(!!result.summary, "Should contain a valid simulation summary.");
          assert(result.summary!.matchesPlayedCount > 0, "Matches must have been played.");
          assert(result.summary!.validationPassed, "Final tournament structure must pass integrity validation.");
          assert(!!result.summary!.championId, "A champion must be crowned in Single Elimination.");
          assertEquals(result.finalTournamentState?.status, TournamentStatus.COMPLETED, "Tournament must be marked completed.");
        }
      }
    },
    {
      name: "Simulate and Validate Double Elimination Tournaments",
      fn: async () => {
        const engine = new TournamentSimulationEngine();
        const sizes = [4, 8];

        for (const size of sizes) {
          const config: SimulationConfig = {
            tournamentId: `play-double-elim-${size}`,
            name: `Double Elimination Play - ${size} Players`,
            format: TournamentFormat.DOUBLE_ELIMINATION,
            participantCount: size,
            isTeamBased: false
          };

          const result = await engine.runSingle(config);
          
          assertEquals(result.status, SimulationStatus.COMPLETED, "Simulation should complete successfully.");
          assert(!!result.summary, "Should contain a valid simulation summary.");
          assert(result.summary!.matchesPlayedCount > 0, "Matches must have been played.");
          assert(result.summary!.validationPassed, "Final double-elimination structure must pass validation.");
          assert(!!result.summary!.championId, "A champion must be crowned in Double Elimination.");
          assertEquals(result.finalTournamentState?.status, TournamentStatus.COMPLETED, "Tournament must be marked completed.");
        }
      }
    },
    {
      name: "Simulate and Validate Swiss Tournaments",
      fn: async () => {
        const engine = new TournamentSimulationEngine();
        const sizes = [4, 8];

        for (const size of sizes) {
          const config: SimulationConfig = {
            tournamentId: `play-swiss-${size}`,
            name: `Swiss Play - ${size} Players`,
            format: TournamentFormat.SWISS,
            participantCount: size,
            isTeamBased: false
          };

          const result = await engine.runSingle(config);
          
          assertEquals(result.status, SimulationStatus.COMPLETED, "Simulation should complete successfully.");
          assert(!!result.summary, "Should contain a valid simulation summary.");
          assert(result.summary!.validationPassed, "Final Swiss structure must pass validation.");
          assert(!!result.summary!.championId, "Swiss tournament should determine a top standing player / champion.");
          assertEquals(result.finalTournamentState?.status, TournamentStatus.COMPLETED, "Tournament must be marked completed.");
        }
      }
    },
    {
      name: "Simulate and Validate Group Stage Tournaments",
      fn: async () => {
        const engine = new TournamentSimulationEngine();
        const sizes = [8];

        for (const size of sizes) {
          const config: SimulationConfig = {
            tournamentId: `play-group-${size}`,
            name: `Group Stage Play - ${size} Players`,
            format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
            participantCount: size,
            isTeamBased: false,
            groupsCount: 2
          };

          const result = await engine.runSingle(config);
          
          assertEquals(result.status, SimulationStatus.COMPLETED, "Simulation should complete successfully.");
          assert(!!result.summary, "Should contain a valid simulation summary.");
          assert(result.summary!.validationPassed, "Final Group Stage structure must pass validation.");
          assertEquals(result.finalTournamentState?.status, TournamentStatus.COMPLETED, "Tournament must be marked completed.");
        }
      }
    },
    {
      name: "Simulate and Validate Multi-Stage Tournaments",
      fn: async () => {
        const engine = new TournamentSimulationEngine();
        const config: SimulationConfig = {
          tournamentId: "play-multi-stage-8",
          name: "Multi-Stage Play - 8 Players",
          format: TournamentFormat.MULTI_STAGE,
          participantCount: 8,
          isTeamBased: false,
          stagesConfig: [
            {
              id: "m-stage-1",
              name: "Stage 1 - Group Stage",
              format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
              options: { groupsCount: 2 },
              qualificationType: "top_per_group",
              qualificationCount: 2
            },
            {
              id: "m-stage-2",
              name: "Stage 2 - Single Elimination Playoffs",
              format: TournamentFormat.SINGLE_ELIMINATION,
              options: {}
            }
          ]
        };

        const result = await engine.runSingle(config);
        
        assertEquals(result.status, SimulationStatus.COMPLETED, "Multi-stage simulation should complete successfully.");
        assert(!!result.summary, "Should contain a simulation summary.");
        assert(result.summary!.validationPassed, "Final Multi-stage structure must pass validation.");
        assert(!!result.summary!.championId, "Multi-stage play should crown an overall champion.");
        assertEquals(result.finalTournamentState?.status, TournamentStatus.COMPLETED, "Tournament must be marked completed.");
      }
    },
    {
      name: "Regression: Deduplicate matches in Multi-Stage Tournaments to prevent duplicate plays and score submission",
      fn: async () => {
        const engine = new TournamentSimulationEngine();
        const config: SimulationConfig = {
          tournamentId: "play-multi-stage-8-regression",
          name: "Regression Multi-Stage Play - 8 Players",
          format: TournamentFormat.MULTI_STAGE,
          participantCount: 8,
          isTeamBased: false,
          stagesConfig: [
            {
              id: "reg-stage-1",
              name: "Stage 1 - Group Stage",
              format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
              options: { groupsCount: 2 },
              qualificationType: "top_per_group",
              qualificationCount: 2
            },
            {
              id: "reg-stage-2",
              name: "Stage 2 - Single Elimination Playoffs",
              format: TournamentFormat.SINGLE_ELIMINATION,
              options: {}
            }
          ]
        };

        const result = await engine.runSingle(config);
        
        // 1. Verify the tournament reaches SimulationStatus.COMPLETED
        assertEquals(result.status, SimulationStatus.COMPLETED, "Tournament simulation should reach COMPLETED status.");
        
        // 2. Verify a champion is produced
        assert(!!result.summary?.championId, "A champion must be produced and crowned.");
        assert(!!result.summary?.championName, "A champion name must be populated in the summary.");
        
        // 3. Verify each match is simulated exactly once
        const matchPlays = result.logs!.filter(l => l.message.includes("played:") && !!l.matchId);
        const matchIdsPlayed = matchPlays.map(l => l.matchId!);
        const uniqueMatchIdsPlayed = Array.from(new Set(matchIdsPlayed));
        
        assertEquals(matchIdsPlayed.length, uniqueMatchIdsPlayed.length, "Each match must be simulated and played exactly once, no duplicates.");
        
        // 4. Verify that duplicate warnings were logged
        const duplicateLogs = result.logs!.filter(l => l.message.includes("Duplicate match ID detected"));
        assert(duplicateLogs.length > 0, "Duplicate warnings should be logged for the multi-stage stage propagation structure.");
      }
    }
  ]
};
