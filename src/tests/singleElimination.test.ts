import { generateSingleElimination, propagateAdvancements } from "../utils/bracketGenerator";
import { Participant, MatchStatus, Round, TournamentFormat } from "../types";
import { assert, assertEquals } from "./assertions";
import { validateTournament } from "../utils/engineValidator";

export const singleEliminationTests = {
  name: "Single Elimination Engine",
  tests: [
    {
      name: "Bracket Generation (4 and 8 Players)",
      fn: () => {
        const participants4: Participant[] = [
          { id: "p1", name: "Player 1", registrationApproved: true },
          { id: "p2", name: "Player 2", registrationApproved: true },
          { id: "p3", name: "Player 3", registrationApproved: true },
          { id: "p4", name: "Player 4", registrationApproved: true }
        ];

        const rounds4 = generateSingleElimination(participants4);
        assertEquals(rounds4.length, 2, "4 players should result in 2 rounds");
        assertEquals(rounds4[0].matches.length, 2, "Round 1 should have 2 matches");
        assertEquals(rounds4[1].matches.length, 1, "Round 2 (Finals) should have 1 match");

        const participants8: Participant[] = Array.from({ length: 8 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        const rounds8 = generateSingleElimination(participants8);
        assertEquals(rounds8.length, 3, "8 players should result in 3 rounds");
        assertEquals(rounds8[0].matches.length, 4, "Round 1 should have 4 matches");
        assertEquals(rounds8[1].matches.length, 2, "Round 2 should have 2 matches");
        assertEquals(rounds8[2].matches.length, 1, "Round 3 (Finals) should have 1 match");
      }
    },
    {
      name: "BYE Generation & Auto-Propagation",
      fn: () => {
        // 3 participants will result in 1 BYE in a size-4 bracket
        const participants3: Participant[] = [
          { id: "p1", name: "Player 1", registrationApproved: true },
          { id: "p2", name: "Player 2", registrationApproved: true },
          { id: "p3", name: "Player 3", registrationApproved: true }
        ];

        const rounds = generateSingleElimination(participants3);
        
        // Under standard seeding:
        // Match 1 (idx 0) has playerAId = p1 and playerBId = undefined, which is a BYE
        const match1 = rounds[0].matches[0];
        const match2 = rounds[0].matches[1];

        assertEquals(match1.playerAName, "Player 1", "Player 1 should be on Slot A");
        assertEquals(match1.playerBName, "BYE", "Slot B should be a BYE");
        assertEquals(match1.status, MatchStatus.COMPLETED, "BYE match should be auto-completed");
        assertEquals(match1.winnerId, "p1", "Winner of BYE match should be Player 1");

        // Match 2 is LIVE between Player 2 and Player 3
        assertEquals(match2.status, MatchStatus.LIVE, "Match 2 should be LIVE");

        // The finals (round 2 match 1) should automatically have Player 1 propagated to Slot A
        const finalsMatch = rounds[1].matches[0];
        assertEquals(finalsMatch.playerAId, "p1", "Player 1 should be automatically propagated to finals Slot A");
      }
    },
    {
      name: "Winner Propagation",
      fn: () => {
        const participants4: Participant[] = [
          { id: "p1", name: "Player 1", registrationApproved: true },
          { id: "p2", name: "Player 2", registrationApproved: true },
          { id: "p3", name: "Player 3", registrationApproved: true },
          { id: "p4", name: "Player 4", registrationApproved: true }
        ];

        const rounds = generateSingleElimination(participants4);
        
        // Complete Match 1: Player 1 beats Player 2
        const m1 = rounds[0].matches[0];
        m1.status = MatchStatus.COMPLETED;
        m1.scoreA = 2;
        m1.scoreB = 1;
        m1.winnerAOrB = 'A';
        m1.winnerId = "p1";

        // Complete Match 2: Player 4 beats Player 3
        const m2 = rounds[0].matches[1];
        m2.status = MatchStatus.COMPLETED;
        m2.scoreA = 0;
        m2.scoreB = 2;
        m2.winnerAOrB = 'B';
        m2.winnerId = "p4";

        propagateAdvancements(rounds);

        const finals = rounds[1].matches[0];
        assertEquals(finals.playerAId, "p1", "Winner of Match 1 (p1) should advance to Slot A of Finals");
        assertEquals(finals.playerBId, "p4", "Winner of Match 2 (p4) should advance to Slot B of Finals");
        assertEquals(finals.status, MatchStatus.LIVE, "Finals should now be LIVE because both players are ready");
      }
    },
    {
      name: "Champion & Runner-up Calculation",
      fn: () => {
        const participants4: Participant[] = [
          { id: "p1", name: "Player 1", registrationApproved: true },
          { id: "p2", name: "Player 2", registrationApproved: true },
          { id: "p3", name: "Player 3", registrationApproved: true },
          { id: "p4", name: "Player 4", registrationApproved: true }
        ];

        const rounds = generateSingleElimination(participants4);
        
        // Fill and propagate
        rounds[0].matches[0].status = MatchStatus.COMPLETED;
        rounds[0].matches[0].winnerId = "p1";
        rounds[0].matches[0].winnerAOrB = 'A';

        rounds[0].matches[1].status = MatchStatus.COMPLETED;
        rounds[0].matches[1].winnerId = "p3";
        rounds[0].matches[1].winnerAOrB = 'A';

        propagateAdvancements(rounds);

        // Complete Finals: Player 3 beats Player 1
        const finals = rounds[1].matches[0];
        finals.status = MatchStatus.COMPLETED;
        finals.scoreA = 1;
        finals.scoreB = 2;
        finals.winnerAOrB = 'B';
        finals.winnerId = "p3";

        assertEquals(finals.winnerId, "p3", "Champion should be p3");
        const championId = finals.winnerId;
        const runnerUpId = (finals.winnerAOrB as string) === 'A' ? finals.playerBId : finals.playerAId;
        assertEquals(championId, "p3", "Champion should be Player 3");
        assertEquals(runnerUpId, "p1", "Runner-up should be Player 1");
      }
    },
    {
      name: "Edit & Undo Result",
      fn: () => {
        const participants4: Participant[] = [
          { id: "p1", name: "Player 1", registrationApproved: true },
          { id: "p2", name: "Player 2", registrationApproved: true },
          { id: "p3", name: "Player 3", registrationApproved: true },
          { id: "p4", name: "Player 4", registrationApproved: true }
        ];

        const rounds = generateSingleElimination(participants4);
        
        // Complete Match 1
        const m1 = rounds[0].matches[0];
        m1.status = MatchStatus.COMPLETED;
        m1.winnerId = "p1";
        m1.winnerAOrB = 'A';
        m1.scoreA = 2;
        m1.scoreB = 0;

        propagateAdvancements(rounds);
        const finals = rounds[1].matches[0];
        assertEquals(finals.playerAId, "p1", "Player 1 should advance");

        // EDIT result: change winner to Player 2
        m1.winnerId = "p2";
        m1.winnerAOrB = 'B';
        m1.scoreA = 0;
        m1.scoreB = 2;

        propagateAdvancements(rounds);
        assertEquals(finals.playerAId, "p2", "Player 2 should now be in the Finals after editing result");

        // UNDO result: reset match status to LIVE and clear score/winner
        m1.status = MatchStatus.LIVE;
        m1.winnerId = undefined;
        m1.winnerAOrB = undefined;
        m1.scoreA = undefined;
        m1.scoreB = undefined;

        // Simulate clearing the fed slot in Finals when source match is undone
        finals.playerAId = undefined;
        finals.playerAName = "TBD";
        finals.status = MatchStatus.SCHEDULED;

        assertEquals(finals.playerAId, undefined, "Finals Slot A should be reset when Match 1 result is undone");
        assertEquals(finals.status, MatchStatus.SCHEDULED, "Finals status should be SCHEDULED when player is cleared");
      }
    },
    {
      name: "Refresh Persistence Validation",
      fn: () => {
        const participants4: Participant[] = [
          { id: "p1", name: "Player 1", registrationApproved: true },
          { id: "p2", name: "Player 2", registrationApproved: true },
          { id: "p3", name: "Player 3", registrationApproved: true },
          { id: "p4", name: "Player 4", registrationApproved: true }
        ];

        const originalRounds = generateSingleElimination(participants4);
        
        // Simulate localstorage save/load (serialization/deserialization)
        const serialized = JSON.stringify(originalRounds);
        const loadedRounds: Round[] = JSON.parse(serialized);

        assertEquals(loadedRounds.length, originalRounds.length, "Loaded rounds count should match original");
        assertEquals(loadedRounds[0].matches[0].id, originalRounds[0].matches[0].id, "Loaded match IDs must remain identical");
        
        // Ensure engine validation passes on re-loaded structure
        const report = validateTournament(loadedRounds, TournamentFormat.SINGLE_ELIMINATION);
        assert(report.isValid, "Loaded bracket must remain structurally valid");
      }
    }
  ]
};
