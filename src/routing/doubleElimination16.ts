import { RoutingTable } from "./types";

/**
 * Routing configuration placeholder for 16-player Double Elimination.
 * To be fully implemented in a future phase.
 */
export const doubleElimination16Routing: RoutingTable = {
  "WB-R1-M1": {
    nextMatchId: "WB-R2-M1",
    nextMatchSlot: "A",
    losersNextMatchId: "LB-R1-M1",
    losersNextMatchSlot: "A",
  },
  "WB-R1-M2": {
    nextMatchId: "WB-R2-M1",
    nextMatchSlot: "B",
    losersNextMatchId: "LB-R1-M1",
    losersNextMatchSlot: "B",
  },
  // Add other matches as placeholders
};
