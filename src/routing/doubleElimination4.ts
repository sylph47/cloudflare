import { RoutingTable } from "./types";

export const doubleElimination4Routing: RoutingTable = {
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
  "WB-R2-M1": {
    nextMatchId: "GF-M1",
    nextMatchSlot: "A",
    losersNextMatchId: "LB-R2-M1",
    losersNextMatchSlot: "A",
  },
  "LB-R1-M1": {
    nextMatchId: "LB-R2-M1",
    nextMatchSlot: "B",
  },
  "LB-R2-M1": {
    nextMatchId: "GF-M1",
    nextMatchSlot: "B",
  },
};
