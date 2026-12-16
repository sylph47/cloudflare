import { doubleElimination4Routing } from "../routing/doubleElimination4";
import { doubleElimination8Routing } from "../routing/doubleElimination8";
import { doubleElimination16Routing } from "../routing/doubleElimination16";
import { assert, assertEquals } from "./assertions";

export const routingTests = {
  name: "Routing Tables Integrity",
  tests: [
    {
      name: "4-Player Double Elimination Routing Table",
      fn: () => {
        const table = doubleElimination4Routing;
        const keys = Object.keys(table);

        // Terminals or target matches listed as destinations
        const allowedDests = new Set([...keys, "GF-M1", "GF-M2"]);

        // Track target slots to prevent duplicate assignments: e.g. "matchId-slot"
        const assignedWinnerSlots = new Set<string>();
        const assignedLoserSlots = new Set<string>();

        for (const [sourceId, config] of Object.entries(table)) {
          // Winner routing validation
          if (config.nextMatchId) {
            assert(allowedDests.has(config.nextMatchId), `Winner destination ${config.nextMatchId} from ${sourceId} does not exist in 4-player bracket`);
            assert(config.nextMatchSlot === "A" || config.nextMatchSlot === "B", `Invalid winner slot ${config.nextMatchSlot} from ${sourceId}`);
            
            const target = `${config.nextMatchId}-${config.nextMatchSlot}`;
            assert(!assignedWinnerSlots.has(target), `Duplicate winner routing target slot: ${target}`);
            assignedWinnerSlots.add(target);
          }

          // Loser routing validation
          if (config.losersNextMatchId) {
            assert(allowedDests.has(config.losersNextMatchId), `Loser destination ${config.losersNextMatchId} from ${sourceId} does not exist in 4-player bracket`);
            assert(config.losersNextMatchSlot === "A" || config.losersNextMatchSlot === "B", `Invalid loser slot ${config.losersNextMatchSlot} from ${sourceId}`);
            
            const target = `${config.losersNextMatchId}-${config.losersNextMatchSlot}`;
            assert(!assignedLoserSlots.has(target), `Duplicate loser routing target slot: ${target}`);
            assignedLoserSlots.add(target);
          }
        }
      }
    },
    {
      name: "8-Player Double Elimination Routing Table",
      fn: () => {
        const table = doubleElimination8Routing;
        const keys = Object.keys(table);
        const allowedDests = new Set([...keys, "GF-M1", "GF-M2"]);

        const assignedWinnerSlots = new Set<string>();
        const assignedLoserSlots = new Set<string>();

        for (const [sourceId, config] of Object.entries(table)) {
          if (config.nextMatchId) {
            assert(allowedDests.has(config.nextMatchId), `Winner destination ${config.nextMatchId} from ${sourceId} does not exist in 8-player bracket`);
            assert(config.nextMatchSlot === "A" || config.nextMatchSlot === "B", `Invalid winner slot ${config.nextMatchSlot} from ${sourceId}`);
            
            const target = `${config.nextMatchId}-${config.nextMatchSlot}`;
            assert(!assignedWinnerSlots.has(target), `Duplicate winner routing target slot: ${target}`);
            assignedWinnerSlots.add(target);
          }

          if (config.losersNextMatchId) {
            assert(allowedDests.has(config.losersNextMatchId), `Loser destination ${config.losersNextMatchId} from ${sourceId} does not exist in 8-player bracket`);
            assert(config.losersNextMatchSlot === "A" || config.losersNextMatchSlot === "B", `Invalid loser slot ${config.losersNextMatchSlot} from ${sourceId}`);
            
            const target = `${config.losersNextMatchId}-${config.losersNextMatchSlot}`;
            assert(!assignedLoserSlots.has(target), `Duplicate loser routing target slot: ${target}`);
            assignedLoserSlots.add(target);
          }
        }
      }
    },
    {
      name: "16-Player Double Elimination Routing Placeholder",
      fn: () => {
        const table = doubleElimination16Routing;
        const keys = Object.keys(table);
        assert(keys.length > 0, "16-player placeholder routing should contain elements");

        // Verify that the existing keys in the placeholder have valid destination configurations
        for (const [sourceId, config] of Object.entries(table)) {
          if (config.nextMatchId) {
            assert(config.nextMatchSlot === "A" || config.nextMatchSlot === "B", `Invalid slot format in 16-player routing for ${sourceId}`);
          }
          if (config.losersNextMatchId) {
            assert(config.losersNextMatchSlot === "A" || config.losersNextMatchSlot === "B", `Invalid loser slot format in 16-player routing for ${sourceId}`);
          }
        }
      }
    }
  ]
};
