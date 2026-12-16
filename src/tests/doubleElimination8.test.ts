import { generateDoubleElimination, propagateDoubleElimination } from "../utils/bracketGenerator";
import { Participant, MatchStatus, Round, TournamentFormat } from "../types";
import { assert, assertEquals } from "./assertions";
import { validateTournament } from "../utils/engineValidator";

export const doubleElimination8Tests = {
  name: "Double Elimination Engine (8 Players)",
  tests: [
    {
      name: "Verify Structure, Completeness, and Loss Thresholds",
      fn: () => {
        const participants: Participant[] = Array.from({ length: 8 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        const rounds = generateDoubleElimination(participants, 'reset');
        const allMatches = rounds.flatMap(r => r.matches);

        // 1. Structural Checks
        const report = validateTournament(rounds, TournamentFormat.DOUBLE_ELIMINATION);
        assert(report.isValid, "Generated 8-player double elimination must be structurally valid");

        // 2. Unreachable Matches Check: Every match (except Winners Round 1 matches) must have source feeds
        // Note: For a standard double-elimination bracket, the source matches feed slotA or slotB.
        for (const m of allMatches) {
          if (m.id.startsWith("WB-R1")) {
            // WB Round 1 matches should have starting participants
            assert(m.playerAId !== undefined && m.playerBId !== undefined, `Winners Round 1 match ${m.id} must have starting players`);
          } else {
            // Other matches should have slot sources OR must be TBD initially
            assert(m.playerAId === undefined || m.playerAName === "TBD" || m.notes?.includes("BYE"), `Match ${m.id} should start with unassigned players`);
          }
        }

        // 3. Routing Loops Check: No match should route to itself or form circular dependencies
        const visited = new Set<string>();
        const checkCycles = (matchId: string, path: string[]) => {
          if (path.includes(matchId)) {
            throw new Error(`Routing loop detected: ${path.join(" -> ")} -> ${matchId}`);
          }
          const m = allMatches.find(x => x.id === matchId);
          if (!m) return;

          if (m.nextMatchId) {
            checkCycles(m.nextMatchId, [...path, matchId]);
          }
          if (m.losersNextMatchId) {
            checkCycles(m.losersNextMatchId, [...path, matchId]);
          }
        };

        for (const m of allMatches) {
          checkCycles(m.id, []);
        }
      }
    },
    {
      name: "Complete Run-through & Two-Loss Elimination Rule",
      fn: () => {
        const participants: Participant[] = Array.from({ length: 8 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        const rounds = generateDoubleElimination(participants, 'reset');
        const allMatches = rounds.flatMap(r => r.matches);

        // We will simulate a complete tournament where:
        // p1 goes through the winners bracket undefeated.
        // p2 goes through losers bracket to reach Grand Final.
        // Let's execute match by match and verify propagation.

        // --- Winners Round 1 ---
        // WB-R1-M1: p1 vs p2 -> p1 wins
        const wb1_1 = allMatches.find(m => m.id === "WB-R1-M1")!;
        wb1_1.status = MatchStatus.COMPLETED;
        wb1_1.winnerId = "p1";
        wb1_1.winnerAOrB = 'A';

        // WB-R1-M2: p3 vs p4 -> p3 wins
        const wb1_2 = allMatches.find(m => m.id === "WB-R1-M2")!;
        wb1_2.status = MatchStatus.COMPLETED;
        wb1_2.winnerId = "p3";
        wb1_2.winnerAOrB = 'A';

        // WB-R1-M3: p5 vs p6 -> p5 wins
        const wb1_3 = allMatches.find(m => m.id === "WB-R1-M3")!;
        wb1_3.status = MatchStatus.COMPLETED;
        wb1_3.winnerId = "p5";
        wb1_3.winnerAOrB = 'A';

        // WB-R1-M4: p7 vs p8 -> p7 wins
        const wb1_4 = allMatches.find(m => m.id === "WB-R1-M4")!;
        wb1_4.status = MatchStatus.COMPLETED;
        wb1_4.winnerId = "p7";
        wb1_4.winnerAOrB = 'A';

        propagateDoubleElimination(allMatches, 'reset');

        // --- Winners Semifinals ---
        // WB-R2-M1: p1 vs p3 -> p1 wins (p3 to losers)
        const wb2_1 = allMatches.find(m => m.id === "WB-R2-M1")!;
        assertEquals(wb2_1.playerAId, "p1");
        assertEquals(wb2_1.playerBId, "p3");
        wb2_1.status = MatchStatus.COMPLETED;
        wb2_1.winnerId = "p1";
        wb2_1.winnerAOrB = 'A';

        // WB-R2-M2: p5 vs p7 -> p5 wins (p7 to losers)
        const wb2_2 = allMatches.find(m => m.id === "WB-R2-M2")!;
        assertEquals(wb2_2.playerAId, "p5");
        assertEquals(wb2_2.playerBId, "p7");
        wb2_2.status = MatchStatus.COMPLETED;
        wb2_2.winnerId = "p5";
        wb2_2.winnerAOrB = 'A';

        // --- Losers Round 1 ---
        // LB-R1-M1: p2 vs p4 -> p2 wins (p4 is out - 2nd loss)
        const lb1_1 = allMatches.find(m => m.id === "LB-R1-M1")!;
        assertEquals(lb1_1.playerAId, "p2");
        assertEquals(lb1_1.playerBId, "p4");
        lb1_1.status = MatchStatus.COMPLETED;
        lb1_1.winnerId = "p2";
        lb1_1.winnerAOrB = 'A';

        // LB-R1-M2: p6 vs p8 -> p6 wins (p8 is out - 2nd loss)
        const lb1_2 = allMatches.find(m => m.id === "LB-R1-M2")!;
        assertEquals(lb1_2.playerAId, "p6");
        assertEquals(lb1_2.playerBId, "p8");
        lb1_2.status = MatchStatus.COMPLETED;
        lb1_2.winnerId = "p6";
        lb1_2.winnerAOrB = 'A';

        propagateDoubleElimination(allMatches, 'reset');

        // --- Losers Round 2 ---
        // LB-R2-M1: p2 vs p7 (loser of WB-R2-M2) -> p2 wins (p7 is out - 2nd loss)
        const lb2_1 = allMatches.find(m => m.id === "LB-R2-M1")!;
        assertEquals(lb2_1.playerAId, "p2");
        assertEquals(lb2_1.playerBId, "p7");
        lb2_1.status = MatchStatus.COMPLETED;
        lb2_1.winnerId = "p2";
        lb2_1.winnerAOrB = 'A';

        // LB-R2-M2: p6 vs p3 (loser of WB-R2-M1) -> p2 is p2, but here we do p3 wins (p6 is out - 2nd loss)
        const lb2_2 = allMatches.find(m => m.id === "LB-R2-M2")!;
        assertEquals(lb2_2.playerAId, "p6");
        assertEquals(lb2_2.playerBId, "p3");
        lb2_2.status = MatchStatus.COMPLETED;
        lb2_2.winnerId = "p3";
        lb2_2.winnerAOrB = 'B';

        propagateDoubleElimination(allMatches, 'reset');

        // --- Winners Finals ---
        // WB-R3-M1: p1 vs p5 -> p1 wins (p5 to losers final)
        const wb3_1 = allMatches.find(m => m.id === "WB-R3-M1")!;
        assertEquals(wb3_1.playerAId, "p1");
        assertEquals(wb3_1.playerBId, "p5");
        wb3_1.status = MatchStatus.COMPLETED;
        wb3_1.winnerId = "p1";
        wb3_1.winnerAOrB = 'A';

        // --- Losers Round 3 ---
        // LB-R3-M1: p2 vs p3 -> p2 wins (p3 is out - 2nd loss)
        const lb3_1 = allMatches.find(m => m.id === "LB-R3-M1")!;
        assertEquals(lb3_1.playerAId, "p2");
        assertEquals(lb3_1.playerBId, "p3");
        lb3_1.status = MatchStatus.COMPLETED;
        lb3_1.winnerId = "p2";
        lb3_1.winnerAOrB = 'A';

        propagateDoubleElimination(allMatches, 'reset');

        // --- Losers Semifinals ---
        // LB-R4-M1: p2 vs p5 (loser of WB-R3-M1) -> p2 wins (p5 is out - 2nd loss)
        const lb4_1 = allMatches.find(m => m.id === "LB-R4-M1")!;
        assertEquals(lb4_1.playerAId, "p2");
        assertEquals(lb4_1.playerBId, "p5");
        lb4_1.status = MatchStatus.COMPLETED;
        lb4_1.winnerId = "p2";
        lb4_1.winnerAOrB = 'A';

        propagateDoubleElimination(allMatches, 'reset');

        // --- Grand Finals ---
        // GF-M1: p1 vs p2
        const gf1 = allMatches.find(m => m.id === "GF-M1")!;
        assertEquals(gf1.playerAId, "p1");
        assertEquals(gf1.playerBId, "p2");

        // p1 wins GF-M1 -> p1 is Champion, p2 is Runner-up (received 2nd loss)
        gf1.status = MatchStatus.COMPLETED;
        gf1.winnerId = "p1";
        gf1.winnerAOrB = 'A';

        propagateDoubleElimination(allMatches, 'reset');

        const championId = gf1.winnerId;
        const runnerUpId = gf1.playerBId;
        assertEquals(championId, "p1", "Champion of 8-player DE is p1");
        assertEquals(runnerUpId, "p2", "Runner-up of 8-player DE is p2");

        // Verify two-loss elimination rule:
        // Except for the champion (p1, who has 0 losses), every single eliminated participant must have exactly 2 losses!
        const losses: Record<string, number> = {};
        for (const p of participants) {
          losses[p.id] = 0;
        }

        for (const m of allMatches) {
          if (m.status === MatchStatus.COMPLETED && m.winnerId) {
            const loserId = m.winnerId === m.playerAId ? m.playerBId : m.playerAId;
            if (loserId) {
              losses[loserId] = (losses[loserId] || 0) + 1;
            }
          }
        }

        for (const p of participants) {
          if (p.id === "p1") {
            assertEquals(losses[p.id], 0, "Champion should have 0 losses in single-GF-match scenario");
          } else {
            assertEquals(losses[p.id], 2, `Participant ${p.id} must be defeated exactly twice before final exclusion`);
          }
        }
      }
    }
  ]
};
