/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { assert, assertEquals } from "./assertions";
import { TournamentSimulationEngine } from "../simulator/SimulationEngine";
import { Tournament, TournamentFormat, TournamentStatus, MatchStatus } from "../types";

export const simulationCloneTests = {
  name: "Tournament Simulation Deep Clone Isolation & Validation Suite",
  tests: [
    {
      name: "Verify Deep Cloning Reference Isolation",
      fn: () => {
        const engine = new TournamentSimulationEngine();
        
        const original: Tournament = {
          id: "test-orig-id",
          name: "Original Tournament Championship",
          game: "Valorant",
          format: TournamentFormat.SINGLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 8,
          isRegistrationOpen: true,
          startDate: "2026-07-01",
          description: "This is the production baseline.",
          status: TournamentStatus.SETUP,
          organizerName: "Production Admin",
          ownerId: "prod-admin-123",
          participants: [
            { id: "p-1", name: "Challenger Alpha", registrationApproved: true },
            { id: "p-2", name: "Challenger Beta", registrationApproved: true }
          ],
          announcements: [],
          rounds: [
            {
              roundNumber: 1,
              name: "Round 1",
              matches: [
                {
                  id: "m-1",
                  roundNumber: 1,
                  roundName: "Round 1",
                  matchIndex: 0,
                  playerAId: "p-1",
                  playerBId: "p-2",
                  playerAName: "Challenger Alpha",
                  playerBName: "Challenger Beta",
                  scoreA: 0,
                  scoreB: 0,
                  status: MatchStatus.LIVE,
                  date: "2026-07-01"
                }
              ]
            }
          ],
          stages: [
            {
              id: "stage-1",
              name: "Main Event",
              format: TournamentFormat.SINGLE_ELIMINATION,
              status: TournamentStatus.SETUP
            }
          ]
        };

        const clone = engine.cloneTournament(original);

        // 1. Check object references differ
        assert(original !== clone, "Clone must have a different object reference from original.");

        // 2. Check array references differ
        assert(original.participants !== clone.participants, "Participants array must be deep-cloned.");
        assert(original.rounds !== clone.rounds, "Rounds array must be deep-cloned.");
        assert(original.stages !== clone.stages, "Stages array must be deep-cloned.");

        // 3. Check nested elements references differ
        assert(original.participants[0] !== clone.participants[0], "Individual participant object references must differ.");
        assert(original.rounds[0] !== clone.rounds[0], "Individual round object references must differ.");
        assert(original.rounds[0].matches !== clone.rounds[0].matches, "Matches array reference inside rounds must differ.");
        assert(original.rounds[0].matches[0] !== clone.rounds[0].matches[0], "Individual match object references inside rounds must differ.");
        assert(original.stages![0] !== clone.stages![0], "Individual stage object references must differ.");
      }
    },
    {
      name: "Verify Mutation Isolation (Cloned edit does not taint original)",
      fn: () => {
        const engine = new TournamentSimulationEngine();
        
        const original: Tournament = {
          id: "test-orig-id",
          name: "Original Name",
          game: "Valorant",
          format: TournamentFormat.SINGLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 8,
          isRegistrationOpen: true,
          startDate: "2026-07-01",
          description: "This is the production baseline.",
          status: TournamentStatus.SETUP,
          organizerName: "Production Admin",
          ownerId: "prod-admin-123",
          participants: [
            { id: "p-1", name: "Challenger Alpha", registrationApproved: true }
          ],
          announcements: [],
          rounds: [
            {
              roundNumber: 1,
              name: "Round 1",
              matches: [
                {
                  id: "m-1",
                  roundNumber: 1,
                  roundName: "Round 1",
                  matchIndex: 0,
                  scoreA: 0,
                  scoreB: 0,
                  status: MatchStatus.LIVE,
                  date: "2026-07-01"
                }
              ]
            }
          ]
        };

        const clone = engine.cloneTournament(original);

        // Mutate clone fields
        clone.name = "Mutated Clone Name";
        clone.participants[0].name = "Mutated Challenger";
        clone.rounds[0].matches[0].scoreA = 3;

        // Verify original remains strictly unaltered
        assertEquals(original.name, "Original Name", "Original tournament name must not change.");
        assertEquals(original.participants[0].name, "Challenger Alpha", "Original participant name must not change.");
        assertEquals(original.rounds[0].matches[0].scoreA, 0, "Original match score must not change.");
      }
    },
    {
      name: "Verify Validation and Log Outputs for Successful Isolation",
      fn: () => {
        const engine = new TournamentSimulationEngine();
        engine.clearLogs();

        const original: Tournament = {
          id: "test-orig-id",
          name: "Validator Logging Tournament",
          game: "Valorant",
          format: TournamentFormat.SINGLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 8,
          isRegistrationOpen: true,
          startDate: "2026-07-01",
          description: "Test log pipeline.",
          status: TournamentStatus.SETUP,
          organizerName: "Production Admin",
          participants: [],
          announcements: [],
          rounds: []
        };

        const clone = engine.cloneTournament(original);

        // Verify validator certifies the clone as valid
        const validation = engine.validator.validateCloneIntegrity(original, clone);
        assert(validation.isValid, "Clone integrity check should report valid.");
        assertEquals(validation.errors.length, 0, "Valid clone must contain no error reasons.");

        // Check logged events inside the memory logger
        const logs = engine.logger.getLogs();
        assert(logs.some(l => l.message.includes("Clone created")), "Logger must capture the creation log.");
        assert(logs.some(l => l.message.includes("Clone validated successfully")), "Logger must capture successful validation check.");
      }
    },
    {
      name: "Verify Validation Correctly Exposes Shallow-Cloned Reference Collisions",
      fn: () => {
        const engine = new TournamentSimulationEngine();

        const original: Tournament = {
          id: "test-orig-id",
          name: "Original Shallow",
          game: "Valorant",
          format: TournamentFormat.SINGLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 8,
          isRegistrationOpen: true,
          startDate: "2026-07-01",
          description: "Shallow base",
          status: TournamentStatus.SETUP,
          organizerName: "Production Admin",
          participants: [{ id: "p-1", name: "Alpha", registrationApproved: true }],
          announcements: [],
          rounds: []
        };

        // Create a custom shallow clone to intentionally cause a collision
        const shallowClone: Tournament = {
          ...original,
          // shared reference to participants
          participants: original.participants
        };

        const validation = engine.validator.validateCloneIntegrity(original, shallowClone);
        assert(!validation.isValid, "Shallow clone with shared arrays should fail validation.");
        assert(
          validation.errors.some(e => e.includes("Participants array reference is identical") || e.includes("identical object reference")),
          "Should report specific shared array or object reference error."
        );
      }
    }
  ]
};
