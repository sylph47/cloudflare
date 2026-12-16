import { generateSingleElimination, propagateAdvancements } from "../utils/bracketGenerator";
import { Participant, MatchStatus, Round } from "../types";
import { assert, assertEquals } from "./assertions";

export const byeGenerationTests = {
  name: "BYE Generations",
  tests: [
    {
      name: "3 Players in Size-4 Bracket",
      fn: () => {
        const participants: Participant[] = [
          { id: "p1", name: "Player 1", registrationApproved: true },
          { id: "p2", name: "Player 2", registrationApproved: true },
          { id: "p3", name: "Player 3", registrationApproved: true }
        ];

        const rounds = generateSingleElimination(participants);
        
        // Under standard seeding:
        // Round 1 Match 1: p1 vs BYE (COMPLETED, p1 wins)
        // Round 1 Match 2: p2 vs p3 (LIVE)
        const m1 = rounds[0].matches[0];
        const m2 = rounds[0].matches[1];

        assertEquals(m1.status, MatchStatus.COMPLETED, "Match 1 (BYE match) should be COMPLETED");
        assertEquals(m1.winnerId, "p1", "p1 should be winner of the BYE match");
        assertEquals(m2.status, MatchStatus.LIVE, "Match 2 should be LIVE");

        // Round 2 Finals Match: p1 vs Winner of Match 2
        const finals = rounds[1].matches[0];
        assertEquals(finals.playerAId, "p1", "p1 should be in Finals Slot A immediately");
        assertEquals(finals.playerAName, "Player 1");
        assertEquals(finals.playerBId, undefined, "Slot B should be undefined initially");
      }
    },
    {
      name: "5 Players in Size-8 Bracket",
      fn: () => {
        const participants: Participant[] = Array.from({ length: 5 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        const rounds = generateSingleElimination(participants);
        const r1Matches = rounds[0].matches;

        // Seeding order for 8 is [1, 8, 4, 5, 2, 7, 3, 6]
        // Matches in Round 1:
        // M1: p1 vs BYE -> COMPLETED (p1 wins)
        // M2: p4 vs p5 -> LIVE
        // M3: p2 vs BYE -> COMPLETED (p2 wins)
        // M4: p3 vs BYE -> COMPLETED (p3 wins)
        assertEquals(r1Matches[0].status, MatchStatus.COMPLETED);
        assertEquals(r1Matches[0].winnerId, "p1");
        assertEquals(r1Matches[1].status, MatchStatus.LIVE);
        assertEquals(r1Matches[2].status, MatchStatus.COMPLETED);
        assertEquals(r1Matches[2].winnerId, "p2");
        assertEquals(r1Matches[3].status, MatchStatus.COMPLETED);
        assertEquals(r1Matches[3].winnerId, "p3");

        // Check Round 2 (Semifinals)
        const r2Matches = rounds[1].matches;
        // Semifinals 1: Winner of M1 (p1) vs Winner of M2 (TBD) -> PENDING
        assertEquals(r2Matches[0].playerAId, "p1", "p1 should propagate to Semifinals 1 Slot A");
        assertEquals(r2Matches[0].playerBId, undefined, "Semifinals 1 Slot B should be undefined");
        assertEquals(r2Matches[0].status, MatchStatus.PENDING, "Semifinals 1 should be PENDING");

        // Semifinals 2: Winner of M3 (p2) vs Winner of M4 (p3) -> LIVE!
        assertEquals(r2Matches[1].playerAId, "p2", "p2 should propagate to Semifinals 2 Slot A");
        assertEquals(r2Matches[1].playerBId, "p3", "p3 should propagate to Semifinals 2 Slot B");
        assertEquals(r2Matches[1].status, MatchStatus.LIVE, "Semifinals 2 should be LIVE as both players are ready");
      }
    },
    {
      name: "Verify All Non-Power-of-Two Sizes (3, 5, 6, 7, 9-15)",
      fn: () => {
        const targetSizes = [3, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15];

        for (const size of targetSizes) {
          const participants: Participant[] = Array.from({ length: size }, (_, idx) => ({
            id: `p${idx + 1}`,
            name: `Player ${idx + 1}`,
            registrationApproved: true
          }));

          const rounds = generateSingleElimination(participants);
          assert(rounds.length > 0, `Rounds generated for size ${size} should not be empty`);

          const r1Matches = rounds[0].matches;
          let byeMatchesCount = 0;
          let doubleByeMatchesCount = 0;
          let normalMatchesCount = 0;

          for (const m of r1Matches) {
            const hasA = m.playerAId !== undefined;
            const hasB = m.playerBId !== undefined;

            if (hasA && hasB) {
              normalMatchesCount++;
              assertEquals(m.status, MatchStatus.LIVE, `Normal match in size ${size} should be LIVE`);
            } else if (hasA || hasB) {
              byeMatchesCount++;
              assertEquals(m.status, MatchStatus.COMPLETED, `BYE match in size ${size} should be auto-completed`);
              assert(m.winnerId !== undefined, `BYE match in size ${size} must have a winner`);
              assertEquals(m.notes, "Advanced by BYE", `BYE match in size ${size} notes must be 'Advanced by BYE'`);
            } else {
              doubleByeMatchesCount++;
            }
          }

          const expectedPowerOfTwo = size <= 4 ? 4 : (size <= 8 ? 8 : 16);
          const expectedByes = expectedPowerOfTwo - size;

          assertEquals(byeMatchesCount, expectedByes, `Should have exactly ${expectedByes} BYE matches for size ${size}`);
          assertEquals(doubleByeMatchesCount, 0, `Should have exactly 0 double-BYE matches for size ${size}`);
          assertEquals(normalMatchesCount, r1Matches.length - expectedByes, `Normal matches mismatch for size ${size}`);
        }
      }
    }
  ]
};
