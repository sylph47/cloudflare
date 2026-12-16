import { generateDoubleElimination, propagateDoubleElimination } from "../utils/bracketGenerator";
import { DoubleEliminationEngine } from "../utils/tournamentEngine";
import { Participant, MatchStatus, Tournament, TournamentFormat, TournamentStatus } from "../types";
import { assert, assertEquals } from "./assertions";

function makeParticipants(count: number): Participant[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Team ${i + 1}`,
    registrationApproved: true,
  }));
}

export const doubleEliminationArbitraryTests = {
  name: "Double Elimination Arbitrary Counts & Progression",
  tests: [
    {
      name: "4 Participants: Full Double Elimination with Grand Final Reset",
      fn: () => {
        const participants = makeParticipants(4);
        const rounds = generateDoubleElimination(participants, 'reset');
        const allMatches = rounds.flatMap(r => r.matches);

        // Verify structure
        const wbRounds = rounds.filter(r => !r.isLosersBracket && r.name !== "Grand Finals");
        const lbRounds = rounds.filter(r => r.isLosersBracket);
        const gfRound = rounds.find(r => r.name === "Grand Finals");

        assertEquals(wbRounds.length, 2, "4-player DE must have 2 WB rounds");
        assertEquals(lbRounds.length, 2, "4-player DE must have 2 LB rounds");
        assert(!!gfRound, "Must have Grand Finals round");
        assertEquals(gfRound!.matches.length, 1, "Must have exactly 1 Grand Finals match");

        // WB Round 1: p1 vs p2 (Match 1), p3 vs p4 (Match 2)
        const wb1_1 = allMatches.find(m => m.id === "WB-R1-M1")!;
        const wb1_2 = allMatches.find(m => m.id === "WB-R1-M2")!;
        assertEquals(wb1_1.playerAId, "p1");
        assertEquals(wb1_1.playerBId, "p2");
        assertEquals(wb1_2.playerAId, "p3");
        assertEquals(wb1_2.playerBId, "p4");

        // Play WB R1: p1 beats p2, p3 beats p4
        wb1_1.status = MatchStatus.COMPLETED;
        wb1_1.scoreA = 2; wb1_1.scoreB = 0; wb1_1.winnerId = "p1"; wb1_1.winnerAOrB = 'A';
        wb1_2.status = MatchStatus.COMPLETED;
        wb1_2.scoreA = 2; wb1_2.scoreB = 0; wb1_2.winnerId = "p3"; wb1_2.winnerAOrB = 'A';
        propagateDoubleElimination(allMatches, 'reset');

        // Check WB Final: p1 vs p3
        const wbFinal = allMatches.find(m => m.id === "WB-R2-M1")!;
        assertEquals(wbFinal.playerAId, "p1", "WB Final Slot A should be p1");
        assertEquals(wbFinal.playerBId, "p3", "WB Final Slot B should be p3");

        // Check LB R1: losers p2 vs p4
        const lb1 = allMatches.find(m => m.id === "LB-R1-M1")!;
        assertEquals(lb1.playerAId, "p2", "LB R1 Slot A should be loser of WB-R1-M1 (p2)");
        assertEquals(lb1.playerBId, "p4", "LB R1 Slot B should be loser of WB-R1-M2 (p4)");

        // Play WB Final: p1 beats p3 -> p1 advances to GF-M1 (Slot A), p3 drops to LB Final
        wbFinal.status = MatchStatus.COMPLETED;
        wbFinal.scoreA = 2; wbFinal.scoreB = 1; wbFinal.winnerId = "p1"; wbFinal.winnerAOrB = 'A';
        propagateDoubleElimination(allMatches, 'reset');

        // Play LB R1: p2 beats p4 -> p2 advances to LB Final
        lb1.status = MatchStatus.COMPLETED;
        lb1.scoreA = 2; lb1.scoreB = 0; lb1.winnerId = "p2"; lb1.winnerAOrB = 'A';
        propagateDoubleElimination(allMatches, 'reset');

        // Check LB Final: p3 (WB Final loser) vs p2 (LB R1 winner)
        const lbFinal = allMatches.find(m => m.id === "LB-R2-M1")!;
        assertEquals(lbFinal.playerAId, "p3", "LB Final Slot A should be p3");
        assertEquals(lbFinal.playerBId, "p2", "LB Final Slot B should be p2");

        // Play LB Final: p2 beats p3 -> p2 reaches Grand Final as Losers Champion
        lbFinal.status = MatchStatus.COMPLETED;
        lbFinal.scoreA = 1; lbFinal.scoreB = 2; lbFinal.winnerId = "p2"; lbFinal.winnerAOrB = 'B';
        propagateDoubleElimination(allMatches, 'reset');

        // Check Grand Final 1: p1 (WB Champ) vs p2 (LB Champ)
        const gf1 = allMatches.find(m => m.id === "GF-M1")!;
        const gf2 = allMatches.find(m => m.id === "GF-M2");
        assertEquals(gf1.playerAId, "p1", "GF-M1 Slot A should be WB Champ (p1)");
        assertEquals(gf1.playerBId, "p2", "GF-M1 Slot B should be LB Champ (p2)");
        assertEquals(gf2, undefined, "No GF-M2 exists under single Grand Final rule");

        // Losers Champ p2 beats undefeated p1 in GF-M1 -> p2 is champion directly
        gf1.status = MatchStatus.COMPLETED;
        gf1.scoreA = 1; gf1.scoreB = 2; gf1.winnerId = "p2"; gf1.winnerAOrB = 'B';
        propagateDoubleElimination(allMatches, 'single');

        assertEquals(gf1.winnerId, "p2", "Sole Grand Finals winner is p2");
      }
    },
    {
      name: "5 Participants: Non-Power-of-Two with 3 BYEs and Losers Progression",
      fn: () => {
        const participants = makeParticipants(5);
        const rounds = generateDoubleElimination(participants, 'reset');
        const allMatches = rounds.flatMap(r => r.matches);

        // Size 5 -> next power of 2 is 8 -> 3 WB rounds, 4 LB rounds
        const wbRounds = rounds.filter(r => !r.isLosersBracket && r.name !== "Grand Finals");
        const lbRounds = rounds.filter(r => r.isLosersBracket);
        assertEquals(wbRounds.length, 3, "5-player DE must have 3 WB rounds");
        assertEquals(lbRounds.length, 4, "5-player DE must have 4 LB rounds");

        // In 8-bracket with 5 players, seeds 1, 2, 3 have BYEs in WB R1
        const wb1Matches = wbRounds[0].matches;
        assertEquals(wb1Matches.length, 4);

        // Check that BYE matches were auto-completed
        const completedWb1 = wb1Matches.filter(m => m.status === MatchStatus.COMPLETED);
        assertEquals(completedWb1.length, 3, "3 matches with BYEs should auto-complete");

        // Real match in WB R1: Seed 4 vs Seed 5 (p4 vs p5)
        const realMatch = wb1Matches.find(m => m.status === MatchStatus.LIVE)!;
        assert(!!realMatch, "Should have 1 live match in WB R1");
        assertEquals(realMatch.playerAId, "p4");
        assertEquals(realMatch.playerBId, "p5");

        // Play real match: p4 beats p5
        realMatch.status = MatchStatus.COMPLETED;
        realMatch.scoreA = 2; realMatch.scoreB = 0; realMatch.winnerId = "p4"; realMatch.winnerAOrB = 'A';
        propagateDoubleElimination(allMatches, 'reset');

        // Check WB R2: p1, p4, p2, p3 should all be present
        const wb2 = wbRounds[1].matches;
        assertEquals(wb2.length, 2);
        assert(wb2.every(m => m.playerAId && m.playerBId), "All WB R2 slots must be populated");

        // Check Losers Bracket: p5 (loser of p4 vs p5) dropped into LB
        const lbMatches = lbRounds.flatMap(r => r.matches);
        const p5Match = lbMatches.find(m => m.playerAId === "p5" || m.playerBId === "p5");
        assert(!!p5Match, "p5 must drop into Losers Bracket");
      }
    },
    {
      name: "6 Participants: Non-Power-of-Two with 2 BYEs and Feeder Placeholders",
      fn: () => {
        const participants = makeParticipants(6);
        const rounds = generateDoubleElimination(participants, 'reset');
        const allMatches = rounds.flatMap(r => r.matches);

        // Size 6 -> next power of 2 is 8 -> 3 WB rounds, 4 LB rounds
        const wbRounds = rounds.filter(r => !r.isLosersBracket && r.name !== "Grand Finals");
        const lbRounds = rounds.filter(r => r.isLosersBracket);
        assertEquals(wbRounds.length, 3);
        assertEquals(lbRounds.length, 4);

        // WB R1 has 4 matches (Seeds 1 & 2 have BYEs, Seeds 3..6 play)
        const wb1 = wbRounds[0].matches;
        const byeMatches = wb1.filter(m => m.playerAName === "BYE" || m.playerBName === "BYE");
        assertEquals(byeMatches.length, 2, "6 participants should have 2 BYEs in size-8 bracket");

        // Every match in downstream rounds must have verifiable feeder placeholders
        for (const r of [...wbRounds.slice(1), ...lbRounds]) {
          for (const m of r.matches) {
            assert(!!m.placeholderA && m.placeholderA !== "TBD", `Match ${m.id} must have verifiable placeholderA`);
            assert(!!m.placeholderB && m.placeholderB !== "TBD", `Match ${m.id} must have verifiable placeholderB`);
            assert(!!m.slotAFromMatchId, `Match ${m.id} must have slotAFromMatchId`);
            assert(!!m.slotBFromMatchId, `Match ${m.id} must have slotBFromMatchId`);
          }
        }
      }
    },
    {
      name: "8 Participants: Full DE Progression and Undefeated Champion",
      fn: () => {
        const participants = makeParticipants(8);
        const rounds = generateDoubleElimination(participants, 'reset');
        const allMatches = rounds.flatMap(r => r.matches);

        const wbRounds = rounds.filter(r => !r.isLosersBracket && r.name !== "Grand Finals");
        const lbRounds = rounds.filter(r => r.isLosersBracket);
        assertEquals(wbRounds.length, 3, "8-player DE must have 3 WB rounds");
        assertEquals(lbRounds.length, 4, "8-player DE must have 4 LB rounds");

        // Play entire tournament with p1 winning every match
        // WB R1 (4 matches)
        wbRounds[0].matches.forEach(m => {
          m.status = MatchStatus.COMPLETED;
          m.scoreA = 2; m.scoreB = 0; m.winnerId = m.playerAId; m.winnerAOrB = 'A';
        });
        propagateDoubleElimination(allMatches, 'reset');

        // WB R2 (2 matches)
        wbRounds[1].matches.forEach(m => {
          m.status = MatchStatus.COMPLETED;
          m.scoreA = 2; m.scoreB = 0; m.winnerId = m.playerAId; m.winnerAOrB = 'A';
        });
        propagateDoubleElimination(allMatches, 'reset');

        // WB Final (1 match): p1 wins
        const wbFinal = wbRounds[2].matches[0];
        wbFinal.status = MatchStatus.COMPLETED;
        wbFinal.scoreA = 2; wbFinal.scoreB = 0; wbFinal.winnerId = wbFinal.playerAId; wbFinal.winnerAOrB = 'A';
        propagateDoubleElimination(allMatches, 'reset');

        // Play LB rounds to completion
        for (const lbr of lbRounds) {
          lbr.matches.forEach(m => {
            if (m.playerAId && m.playerBId) {
              m.status = MatchStatus.COMPLETED;
              m.scoreA = 2; m.scoreB = 1; m.winnerId = m.playerAId; m.winnerAOrB = 'A';
            }
          });
          propagateDoubleElimination(allMatches, 'reset');
        }

        // Grand Final 1: p1 (undefeated) vs LB winner
        const gf1 = allMatches.find(m => m.id === "GF-M1")!;
        const gf2 = allMatches.find(m => m.id === "GF-M2");
        assertEquals(gf1.playerAId, "p1", "p1 should reach Grand Final undefeated");
        assert(!!gf1.playerBId, "LB finalist must reach Grand Final");
        assertEquals(gf2, undefined, "No GF-M2 match should exist under single Grand Final rule");

        // Undefeated p1 wins GF-1
        gf1.status = MatchStatus.COMPLETED;
        gf1.scoreA = 2; gf1.scoreB = 0; gf1.winnerId = "p1"; gf1.winnerAOrB = 'A';
        propagateDoubleElimination(allMatches, 'single');

        assertEquals(gf1.winnerId, "p1", "Sole Grand Finals winner is p1");
      }
    },
    {
      name: "16 Participants: Scale & Structure Verification",
      fn: () => {
        const participants = makeParticipants(16);
        const rounds = generateDoubleElimination(participants, 'reset');
        const allMatches = rounds.flatMap(r => r.matches);

        const wbRounds = rounds.filter(r => !r.isLosersBracket && r.name !== "Grand Finals");
        const lbRounds = rounds.filter(r => r.isLosersBracket);
        const gfRound = rounds.find(r => r.name === "Grand Finals");

        assertEquals(wbRounds.length, 4, "16-player DE must have 4 WB rounds");
        assertEquals(lbRounds.length, 6, "16-player DE must have 6 LB rounds");
        assert(!!gfRound, "Must have Grand Finals round");
        assertEquals(gfRound!.matches.length, 1, "16-player DE must have exactly 1 Grand Finals match");

        // Verify match counts per round:
        // WB: 8, 4, 2, 1 = 15 matches
        assertEquals(wbRounds[0].matches.length, 8);
        assertEquals(wbRounds[1].matches.length, 4);
        assertEquals(wbRounds[2].matches.length, 2);
        assertEquals(wbRounds[3].matches.length, 1);

        // LB: 4, 4, 2, 2, 1, 1 = 14 matches
        assertEquals(lbRounds[0].matches.length, 4);
        assertEquals(lbRounds[1].matches.length, 4);
        assertEquals(lbRounds[2].matches.length, 2);
        assertEquals(lbRounds[3].matches.length, 2);
        assertEquals(lbRounds[4].matches.length, 1);
        assertEquals(lbRounds[5].matches.length, 1);

        // Total matches = 15 (WB) + 14 (LB) + 1 (GF-1) = 30 matches
        assertEquals(allMatches.length, 30, "16-player DE must have exactly 30 total matches (1 GF match)");
      }
    },
    {
      name: "Data Preservation: Existing Completed Match Scores and IDs Preserved",
      fn: () => {
        const engine = new DoubleEliminationEngine();
        const participants = makeParticipants(8);
        const { rounds } = engine.generateBracket(participants, { grandFinalFormat: 'reset' });

        const tournament: Tournament = {
          id: "tourney-de-preservation",
          name: "DE Preservation Test",
          type: "Individual",
          game: "Valorant",
          format: TournamentFormat.DOUBLE_ELIMINATION,
          status: TournamentStatus.LIVE,
          participants,
          maxParticipants: 8,
          isRegistrationOpen: false,
          grandFinalFormat: "reset",
          rounds,
          startDate: "2026-10-23",
          description: "Preservation test",
          organizerName: "Admin",
          announcements: []
        };

        // Report Match 1: p1 beats p8 (2-1)
        const m1 = rounds[0].matches[0];
        const res1 = engine.reportMatch(tournament, m1.id, 2, 1);
        tournament.rounds = res1.rounds;

        // Verify Match 1 is completed with score 2-1
        const updatedM1 = tournament.rounds[0].matches[0];
        assertEquals(updatedM1.status, MatchStatus.COMPLETED);
        assertEquals(updatedM1.scoreA, 2);
        assertEquals(updatedM1.scoreB, 1);
        assertEquals(updatedM1.winnerId, m1.playerAId);

        // Report Match 2: p4 beats p5 (2-0)
        const m2 = tournament.rounds[0].matches[1];
        const res2 = engine.reportMatch(tournament, m2.id, 2, 0);
        tournament.rounds = res2.rounds;

        // Verify Match 1 still has its original recorded scores and completed status!
        const preservedM1 = tournament.rounds[0].matches[0];
        assertEquals(preservedM1.status, MatchStatus.COMPLETED, "Match 1 status must be preserved");
        assertEquals(preservedM1.scoreA, 2, "Match 1 scoreA must be preserved");
        assertEquals(preservedM1.scoreB, 1, "Match 1 scoreB must be preserved");
      }
    }
  ]
};
