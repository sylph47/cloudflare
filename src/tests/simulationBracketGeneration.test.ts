/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { assert, assertEquals } from "./assertions";
import { TournamentSimulationEngine } from "../simulator/SimulationEngine";
import { TournamentFormat } from "../types";
import { SimulationConfig } from "../simulator/SimulationTypes";

export const simulationBracketGenerationTests = {
  name: "Tournament Simulation Bracket Generation & Validation Suite",
  tests: [
    {
      name: "Verify Single Elimination Bracket Sizing & Validation (2 to 128)",
      fn: () => {
        const engine = new TournamentSimulationEngine();
        const sizes = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 24, 32, 64, 128];

        for (const size of sizes) {
          const config: SimulationConfig = {
            tournamentId: `test-single-elim-${size}`,
            name: `Single Elimination - ${size} Players`,
            format: TournamentFormat.SINGLE_ELIMINATION,
            participantCount: size,
            isTeamBased: false
          };

          const tournament = engine.generateBracket(config, `seed-single-elim-${size}`);
          
          // Verify basic fields
          assertEquals(tournament.participants.length, size, `Should have exactly ${size} participants.`);
          assertEquals(tournament.format, TournamentFormat.SINGLE_ELIMINATION, "Should use Single Elimination format.");

          // Verify the validation report
          const report = engine.lastValidationReport;
          assert(!!report, "Should have generated a validation report.");
          assert(report!.isValid, `Single Elimination bracket for size ${size} must be valid. Errors: ${report?.errors.join("; ")}`);
        }
      }
    },
    {
      name: "Verify Double Elimination Bracket Sizing & Validation",
      fn: () => {
        const engine = new TournamentSimulationEngine();
        // The double elimination engine supports arbitrary sizes >= 4 (and 3) including non-powers of two.
        const sizes = [4, 5, 6, 8, 16];

        for (const size of sizes) {
          const config: SimulationConfig = {
            tournamentId: `test-double-elim-${size}`,
            name: `Double Elimination - ${size} Players`,
            format: TournamentFormat.DOUBLE_ELIMINATION,
            participantCount: size,
            isTeamBased: false
          };

          const tournament = engine.generateBracket(config, `seed-double-elim-${size}`);
          
          assertEquals(tournament.participants.length, size, `Should have exactly ${size} participants.`);
          assertEquals(tournament.format, TournamentFormat.DOUBLE_ELIMINATION, "Should use Double Elimination format.");

          // Verify the validation report
          const report = engine.lastValidationReport;
          assert(!!report, "Should have generated a validation report.");
          assert(report!.isValid, `Double Elimination bracket for size ${size} must be valid. Errors: ${report?.errors.join("; ")}`);
        }

        // For unsupported size (2), verify that empty bracket is returned cleanly
        const unsupportedSizes = [2];
        for (const size of unsupportedSizes) {
          const config: SimulationConfig = {
            tournamentId: `test-double-elim-unsupported-${size}`,
            name: `Double Elimination - ${size} Players`,
            format: TournamentFormat.DOUBLE_ELIMINATION,
            participantCount: size,
            isTeamBased: false
          };

          const tournament = engine.generateBracket(config, `seed-double-elim-${size}`);
          const report = engine.lastValidationReport;
          assert(!!report, "Should have generated a validation report.");
          assert(report!.isValid, `Double Elimination bracket for unsupported size ${size} should be considered valid (empty). Errors: ${report?.errors.join("; ")}`);
        }
      }
    },
    {
      name: "Verify Swiss Bracket Sizing & Validation (2 to 128)",
      fn: () => {
        const engine = new TournamentSimulationEngine();
        const sizes = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 24, 32, 64, 128];

        for (const size of sizes) {
          const config: SimulationConfig = {
            tournamentId: `test-swiss-${size}`,
            name: `Swiss - ${size} Players`,
            format: TournamentFormat.SWISS,
            participantCount: size,
            isTeamBased: false
          };

          const tournament = engine.generateBracket(config, `seed-swiss-${size}`);
          
          assertEquals(tournament.participants.length, size, `Should have exactly ${size} participants.`);
          assertEquals(tournament.format, TournamentFormat.SWISS, "Should use Swiss format.");

          const report = engine.lastValidationReport;
          assert(!!report, "Should have generated a validation report.");
          assert(report!.isValid, `Swiss bracket for size ${size} must be valid. Errors: ${report?.errors.join("; ")}`);
        }
      }
    },
    {
      name: "Verify Group Stage Bracket Sizing & Validation (2 to 128)",
      fn: () => {
        const engine = new TournamentSimulationEngine();
        const sizes = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 24, 32, 64, 128];

        for (const size of sizes) {
          const config: SimulationConfig = {
            tournamentId: `test-group-${size}`,
            name: `Group Stage - ${size} Players`,
            format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
            participantCount: size,
            isTeamBased: false,
            groupsCount: size >= 16 ? 4 : 2
          };

          const tournament = engine.generateBracket(config, `seed-group-${size}`);
          
          assertEquals(tournament.participants.length, size, `Should have exactly ${size} participants.`);
          assertEquals(tournament.format, TournamentFormat.GROUP_STAGE_PLAYOFFS, "Should use Group Stage format.");

          const report = engine.lastValidationReport;
          assert(!!report, "Should have generated a validation report.");
          assert(report!.isValid, `Group Stage bracket for size ${size} must be valid. Errors: ${report?.errors.join("; ")}`);
        }
      }
    },
    {
      name: "Verify Multi Stage Bracket Sizing & Validation (2 to 128)",
      fn: () => {
        const engine = new TournamentSimulationEngine();
        const sizes = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 24, 32, 64, 128];

        for (const size of sizes) {
          const config: SimulationConfig = {
            tournamentId: `test-multi-${size}`,
            name: `Multi Stage - ${size} Players`,
            format: TournamentFormat.MULTI_STAGE,
            participantCount: size,
            isTeamBased: false
          };

          const tournament = engine.generateBracket(config, `seed-multi-${size}`);
          
          assertEquals(tournament.participants.length, size, `Should have exactly ${size} participants.`);
          assertEquals(tournament.format, TournamentFormat.MULTI_STAGE, "Should use Multi-Stage format.");

          const report = engine.lastValidationReport;
          assert(!!report, "Should have generated a validation report.");
          assert(report!.isValid, `Multi-Stage bracket for size ${size} must be valid. Errors: ${report?.errors.join("; ")}`);
        }
      }
    }
  ]
};
