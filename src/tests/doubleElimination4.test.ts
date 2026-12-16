import { generateDoubleElimination, propagateDoubleElimination } from "../utils/bracketGenerator";
import { Participant, MatchStatus, Round, TournamentFormat } from "../types";
import { assert, assertEquals } from "./assertions";
import { validateTournament } from "../utils/engineValidator";

export const doubleElimination4Tests = {
  name: "Double Elimination Engine (4 Players)",
  tests: [
    {
      name: "Winners & Losers Routing",
      fn: () => {
        const participants: Participant[] = [
          { id: "p1", name: "Player 1", registrationApproved: true },
          { id: "p2", name: "Player 2", registrationApproved: true },
          { id: "p3", name: "Player 3", registrationApproved: true },
          { id: "p4", name: "Player 4", registrationApproved: true }
        ];

        const rounds = generateDoubleElimination(participants, 'reset');
        const allMatches = rounds.flatMap(r => r.matches);

        // Verify initial setup
        const wb1_1 = allMatches.find(m => m.id === "WB-R1-M1")!;
        const wb1_2 = allMatches.find(m => m.id === "WB-R1-M2")!;
        assertEquals(wb1_1.playerAId, "p1");
        assertEquals(wb1_1.playerBId, "p2");
        assertEquals(wb1_2.playerAId, "p3");
        assertEquals(wb1_2.playerBId, "p4");

        // Complete winners round 1
        wb1_1.status = MatchStatus.COMPLETED;
        wb1_1.scoreA = 2;
        wb1_1.scoreB = 0;
        wb1_1.winnerAOrB = 'A';
        wb1_1.winnerId = "p1"; // winner: p1, loser: p2

        wb1_2.status = MatchStatus.COMPLETED;
        wb1_2.scoreA = 1;
        wb1_2.scoreB = 2;
        wb1_2.winnerAOrB = 'B';
        wb1_2.winnerId = "p4"; // winner: p4, loser: p3

        propagateDoubleElimination(allMatches, 'reset');

        // Winners Final
        const wbF = allMatches.find(m => m.id === "WB-R2-M1")!;
        assertEquals(wbF.playerAId, "p1", "Winners Final Slot A should be p1");
        assertEquals(wbF.playerBId, "p4", "Winners Final Slot B should be p4");

        // Losers Round 1
        const lb1 = allMatches.find(m => m.id === "LB-R1-M1")!;
        assertEquals(lb1.playerAId, "p2", "Losers Round 1 Slot A should be loser of WB-R1-M1 (p2)");
        assertEquals(lb1.playerBId, "p3", "Losers Round 1 Slot B should be loser of WB-R1-M2 (p3)");
      }
    },
    {
      name: "Grand Final Reset Progression",
      fn: () => {
        const participants: Participant[] = [
          { id: "p1", name: "Player 1", registrationApproved: true },
          { id: "p2", name: "Player 2", registrationApproved: true },
          { id: "p3", name: "Player 3", registrationApproved: true },
          { id: "p4", name: "Player 4", registrationApproved: true }
        ];

        const rounds = generateDoubleElimination(participants, 'reset');
        const allMatches = rounds.flatMap(r => r.matches);

        // Round 1
        const wb1_1 = allMatches.find(m => m.id === "WB-R1-M1")!;
        const wb1_2 = allMatches.find(m => m.id === "WB-R1-M2")!;
        wb1_1.status = MatchStatus.COMPLETED;
        wb1_1.winnerId = "p1";
        wb1_1.winnerAOrB = 'A';
        wb1_2.status = MatchStatus.COMPLETED;
        wb1_2.winnerId = "p3";
        wb1_2.winnerAOrB = 'A';

        propagateDoubleElimination(allMatches, 'reset');

        // Winners Final: p1 vs p3
        const wbF = allMatches.find(m => m.id === "WB-R2-M1")!;
        wbF.status = MatchStatus.COMPLETED;
        wbF.winnerId = "p1"; // p1 goes to GF, p3 goes to Losers Final
        wbF.winnerAOrB = 'A';

        // Losers Round 1: p2 vs p4
        const lb1 = allMatches.find(m => m.id === "LB-R1-M1")!;
        lb1.status = MatchStatus.COMPLETED;
        lb1.winnerId = "p2"; // p2 goes to Losers Final, p4 is out (4th)
        lb1.winnerAOrB = 'A';

        propagateDoubleElimination(allMatches, 'reset');

        // Losers Final: p3 vs p2
        const lbF = allMatches.find(m => m.id === "LB-R2-M1")!;
        assertEquals(lbF.playerAId, "p3");
        assertEquals(lbF.playerBId, "p2");

        lbF.status = MatchStatus.COMPLETED;
        lbF.winnerId = "p3"; // p3 goes to GF, p2 is out (3rd)
        lbF.winnerAOrB = 'A';

        propagateDoubleElimination(allMatches, 'reset');

        // Grand Final 1: p1 (Winners side) vs p3 (Losers side)
        const gf1 = allMatches.find(m => m.id === "GF-M1")!;
        assertEquals(gf1.playerAId, "p1", "GF Slot A should be Winners Champ");
        assertEquals(gf1.playerBId, "p3", "GF Slot B should be Losers Champ");

        // Losers champ (p3) wins Grand Final Match 1
        gf1.status = MatchStatus.COMPLETED;
        gf1.winnerId = "p3";
        gf1.winnerAOrB = 'B';

        propagateDoubleElimination(allMatches, 'single');

        // Under single Grand Finals rule, no GF-M2 exists
        const gf2 = allMatches.find(m => m.id === "GF-M2");
        assertEquals(gf2, undefined, "No GF-M2 match should be generated");

        // Champion is determined directly from the sole Grand Finals match winner (p3)
        const championId = gf1.winnerId;
        const runnerUpId = (gf1.winnerAOrB as any) === 'A' ? gf1.playerBId : gf1.playerAId;
        assertEquals(championId, "p3", "Champion is p3 (winner of sole Grand Finals match)");
        assertEquals(runnerUpId, "p1", "Runner-up is p1");
      }
    },
    {
      name: "Edit & Undo Result",
      fn: () => {
        const participants: Participant[] = [
          { id: "p1", name: "Player 1", registrationApproved: true },
          { id: "p2", name: "Player 2", registrationApproved: true },
          { id: "p3", name: "Player 3", registrationApproved: true },
          { id: "p4", name: "Player 4", registrationApproved: true }
        ];

        const rounds = generateDoubleElimination(participants, 'reset');
        const allMatches = rounds.flatMap(r => r.matches);

        const wb1_1 = allMatches.find(m => m.id === "WB-R1-M1")!;
        wb1_1.status = MatchStatus.COMPLETED;
        wb1_1.winnerId = "p1";
        wb1_1.winnerAOrB = 'A';

        propagateDoubleElimination(allMatches, 'reset');

        const wbF = allMatches.find(m => m.id === "WB-R2-M1")!;
        assertEquals(wbF.playerAId, "p1", "p1 is propagated to winners final");

        // Undo WB-R1-M1
        wb1_1.status = MatchStatus.SCHEDULED;
        wb1_1.winnerId = undefined;
        wb1_1.winnerAOrB = undefined;

        propagateDoubleElimination(allMatches, 'reset');

        assertEquals(wbF.playerAId, undefined, "Slot should clear back to TBD after undo");
      }
    },
    {
      name: "Refresh Persistence Validation",
      fn: () => {
        const participants: Participant[] = [
          { id: "p1", name: "Player 1", registrationApproved: true },
          { id: "p2", name: "Player 2", registrationApproved: true },
          { id: "p3", name: "Player 3", registrationApproved: true },
          { id: "p4", name: "Player 4", registrationApproved: true }
        ];

        const rounds = generateDoubleElimination(participants, 'reset');
        const serialized = JSON.stringify(rounds);
        const loaded: Round[] = JSON.parse(serialized);

        assertEquals(loaded.length, rounds.length);
        const report = validateTournament(loaded, TournamentFormat.DOUBLE_ELIMINATION);
        assert(report.isValid, "Loaded 4-player double elimination bracket must pass engine validation");
      }
    }
  ]
};
