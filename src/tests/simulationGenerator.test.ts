/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { assert, assertEquals } from "./assertions";
import { TournamentSimulationEngine } from "../simulator/SimulationEngine";
import { TournamentFormat } from "../types";
import { SimulationConfig } from "../simulator/SimulationTypes";

export const simulationGeneratorTests = {
  name: "Tournament Simulation Generator & Determinism Suite",
  tests: [
    {
      name: "Verify Participants Sizing Support (2 to 128)",
      fn: () => {
        const engine = new TournamentSimulationEngine();
        const sizes = [2, 3, 5, 8, 16, 32, 64, 128];

        for (const size of sizes) {
          const participants = engine.generateParticipants(size, "Challenger", "size-seed-" + size);
          assertEquals(participants.length, size, `Should generate exactly ${size} participants.`);
          
          // Verify participant fields
          for (const p of participants) {
            assert(!!p.id, "Participant must have a unique ID.");
            assert(!!p.name, "Participant must have a display name.");
            assert(p.name.startsWith("Challenger"), "Name must start with custom prefix.");
            assert(p.players && p.players.length === 1, "Should have exactly one UserProfile inner player initialized.");
            
            const user = p.players[0];
            assert(!!user.id, "User must have a unique ID.");
            assert(!!user.username, "User must have initialized username.");
            assert(!!user.country, "User must have country field.");
            assert(user.wins === 0, "Wins must be initialized to 0.");
            assert(user.losses === 0, "Losses must be initialized to 0.");
            assert(user.tournamentsPlayedCount === 0, "Tournaments played count must be initialized to 0.");
          }
        }
      }
    },
    {
      name: "Verify Team Sizing & Captain Initialization",
      fn: () => {
        const engine = new TournamentSimulationEngine();
        
        // Test 2v2
        const teams2v2 = engine.generateTeams(4, 2, "team-seed-2v2");
        assertEquals(teams2v2.length, 4, "Should generate 4 teams.");
        for (const team of teams2v2) {
          assertEquals(team.players.length, 2, "Roster size must be 2.");
          assert(!!team.captainId, "Team must have a captain.");
          assertEquals(team.players[0].id, team.captainId, "First player must be the captain.");
        }

        // Test 5v5
        const teams5v5 = engine.generateTeams(8, 5, "team-seed-5v5");
        assertEquals(teams5v5.length, 8, "Should generate 8 teams.");
        for (const team of teams5v5) {
          assertEquals(team.players.length, 5, "Roster size must be 5.");
          assert(!!team.captainId, "Team must have a captain.");
          assertEquals(team.players[0].id, team.captainId, "First player must be the captain.");
        }
      }
    },
    {
      name: "Verify Tournament Config Sizing & Metadata Generation",
      fn: () => {
        const engine = new TournamentSimulationEngine();
        const config: SimulationConfig = {
          tournamentId: "test-tourney-config-123",
          name: "Championship Invitational",
          format: TournamentFormat.SINGLE_ELIMINATION,
          participantCount: 16,
          isTeamBased: false
        };

        const tournament = engine.generateTournament(config, "tournament-metadata-seed");

        assertEquals(tournament.id, "test-tourney-config-123", "Tournament ID must match configuration.");
        assertEquals(tournament.name, "Championship Invitational", "Tournament name must match configuration.");
        assertEquals(tournament.format, TournamentFormat.SINGLE_ELIMINATION, "Format must match configuration.");
        assertEquals(tournament.maxParticipants, 16, "Max participants must match config.");
        assertEquals(tournament.participants.length, 16, "Generated participants list must equal configured count.");
        assert(tournament.isMock === true, "Tournament must be flagged as simulated / mock.");
        
        // Structure compliance (empty structures)
        assert(Array.isArray(tournament.rounds), "Rounds must be initialized.");
        assertEquals(tournament.rounds.length, 0, "Rounds must start empty.");
        assert(Array.isArray(tournament.groups), "Groups must be initialized.");
        assertEquals(tournament.groups!.length, 0, "Groups must start empty.");
        
        // Validator check
        const validation = engine.validate(tournament);
        assert(validation.isValid, `Tournament structure must be fully valid: ${validation.errors.join("; ")}`);
      }
    },
    {
      name: "Verify Deterministic Generation Under Same Seed",
      fn: () => {
        const engine = new TournamentSimulationEngine();
        const seed = "extremely-stable-and-constant-seed-999";

        // Generate twice with identical config and seed
        const participantsA = engine.generateParticipants(16, "Challenger", seed);
        const participantsB = engine.generateParticipants(16, "Challenger", seed);

        assertEquals(participantsA.length, participantsB.length, "Lengths should match.");
        for (let i = 0; i < participantsA.length; i++) {
          assertEquals(participantsA[i].id, participantsB[i].id, `Participant ID at index ${i} should match perfectly.`);
          assertEquals(participantsA[i].name, participantsB[i].name, `Participant Name at index ${i} should match perfectly.`);
          assertEquals(participantsA[i].players![0].username, participantsB[i].players![0].username, `Player Username at index ${i} should match perfectly.`);
          assertEquals(participantsA[i].players![0].country, participantsB[i].players![0].country, `Player Country at index ${i} should match perfectly.`);
        }

        // Generate tournament with same seed
        const config: SimulationConfig = {
          name: "Deterministic Cup",
          format: TournamentFormat.SWISS,
          participantCount: 8,
          isTeamBased: true
        };

        const t1 = engine.generateTournament(config, "match-seed");
        const t2 = engine.generateTournament(config, "match-seed");

        assertEquals(t1.id, t2.id, "Deterministic Tournament IDs must be identical.");
        assertEquals(t1.game, t2.game, "Deterministic games must be identical.");
        assertEquals(t1.participants.length, t2.participants.length, "Deterministic participant counts must match.");
        
        for (let i = 0; i < t1.participants.length; i++) {
          assertEquals(t1.participants[i].id, t2.participants[i].id, "Inner participant IDs must match.");
          assertEquals(t1.participants[i].name, t2.participants[i].name, "Inner participant Names must match.");
        }
      }
    },
    {
      name: "Verify Different Seeds Yield Different Outputs",
      fn: () => {
        const engine = new TournamentSimulationEngine();
        
        const participantsA = engine.generateParticipants(16, "Player", "seed-alpha");
        const participantsB = engine.generateParticipants(16, "Player", "seed-beta");

        // They must NOT be identical
        let matchesCount = 0;
        for (let i = 0; i < participantsA.length; i++) {
          if (participantsA[i].id === participantsB[i].id) {
            matchesCount++;
          }
        }
        // Collisions of generated randomized values across different seeds should be near-zero
        assert(matchesCount < participantsA.length, "Different seeds must generate different participant sequences.");
      }
    },
    {
      name: "Verify Validator Flags Collisions or Invalid Configurations",
      fn: () => {
        const engine = new TournamentSimulationEngine();
        
        const config: SimulationConfig = {
          name: "Validator Test Cup",
          format: TournamentFormat.DOUBLE_ELIMINATION,
          participantCount: 8,
          isTeamBased: false
        };

        const tournament = engine.generateTournament(config, "valid-seed");
        
        // Inject duplicate ID manually to provoke validator
        tournament.participants.push({
          ...tournament.participants[0],
          name: "Cloning Collision"
        });

        const validation = engine.validate(tournament);
        assert(!validation.isValid, "Validator must detect duplicate participant IDs.");
        assert(validation.errors.some(e => e.includes("Duplicate participant ID detected")), "Error reason must point to duplicate ID.");
      }
    }
  ]
};
