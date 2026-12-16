import { RoutingTable } from "./types";

export const doubleElimination8Routing: RoutingTable = {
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
  "WB-R1-M3": {
    nextMatchId: "WB-R2-M2",
    nextMatchSlot: "A",
    losersNextMatchId: "LB-R1-M2",
    losersNextMatchSlot: "A",
  },
  "WB-R1-M4": {
    nextMatchId: "WB-R2-M2",
    nextMatchSlot: "B",
    losersNextMatchId: "LB-R1-M2",
    losersNextMatchSlot: "B",
  },
  "WB-R2-M1": {
    nextMatchId: "WB-R3-M1",
    nextMatchSlot: "A",
    losersNextMatchId: "LB-R2-M2",
    losersNextMatchSlot: "B",
  },
  "WB-R2-M2": {
    nextMatchId: "WB-R3-M1",
    nextMatchSlot: "B",
    losersNextMatchId: "LB-R2-M1",
    losersNextMatchSlot: "B",
  },
  "WB-R3-M1": {
    nextMatchId: "GF-M1",
    nextMatchSlot: "A",
    losersNextMatchId: "LB-R4-M1",
    losersNextMatchSlot: "B",
  },
  "LB-R1-M1": {
    nextMatchId: "LB-R2-M1",
    nextMatchSlot: "A",
  },
  "LB-R1-M2": {
    nextMatchId: "LB-R2-M2",
    nextMatchSlot: "A",
  },
  "LB-R2-M1": {
    nextMatchId: "LB-R3-M1",
    nextMatchSlot: "A",
  },
  "LB-R2-M2": {
    nextMatchId: "LB-R3-M1",
    nextMatchSlot: "B",
  },
  "LB-R3-M1": {
    nextMatchId: "LB-R4-M1",
    nextMatchSlot: "A",
  },
  "LB-R4-M1": {
    nextMatchId: "GF-M1",
    nextMatchSlot: "B",
  },
};
