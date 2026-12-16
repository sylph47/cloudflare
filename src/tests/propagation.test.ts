import { propagateAdvancements, generateNextSwissRound, propagateGroupStageToPlayoffs } from "../utils/bracketGenerator";
import { Participant, MatchStatus, Round, Group } from "../types";
import { assert, assertEquals } from "./assertions";

export const propagationTests = {
  name: "Tournament State Propagation",
  tests: [
    {
      name: "Top-level Single Elimination Propagation",
      fn: () => {
        // Create 4 rounds representing an 8-player bracket
        const rounds: Round[] = [
          {
            roundNumber: 1,
            name: "Quarterfinals",
            matches: [
              {
                id: "q1", roundNumber: 1, roundName: "Quarterfinals", matchIndex: 0, status: MatchStatus.COMPLETED,
                playerAId: "p1", playerBId: "p2", playerAName: "Player 1", playerBName: "Player 2", winnerId: "p1", winnerAOrB: 'A', scoreA: 2, scoreB: 0, nextMatchId: "s1", nextMatchSlot: 'A',
                date: ""
              },
              {
                id: "q2", roundNumber: 1, roundName: "Quarterfinals", matchIndex: 1, status: MatchStatus.COMPLETED,
                playerAId: "p3", playerBId: "p4", playerAName: "Player 3", playerBName: "Player 4", winnerId: "p3", winnerAOrB: 'A', scoreA: 2, scoreB: 1, nextMatchId: "s1", nextMatchSlot: 'B',
                date: ""
              }
            ]
          },
          {
            roundNumber: 2,
            name: "Semifinals",
            matches: [
              {
                id: "s1", roundNumber: 2, roundName: "Semifinals", matchIndex: 0, status: MatchStatus.SCHEDULED,
                playerAId: undefined, playerBId: undefined, nextMatchId: "f1", nextMatchSlot: 'A',
                date: ""
              }
            ]
          }
        ];

        propagateAdvancements(rounds);

        const semifinal = rounds[1].matches[0];
        assertEquals(semifinal.playerAId, "p1", "p1 should propagate to Slot A");
        assertEquals(semifinal.playerBId, "p3", "p3 should propagate to Slot B");
        assertEquals(semifinal.status, MatchStatus.LIVE, "Semifinals should become LIVE");
      }
    },
    {
      name: "Group Stage to Playoffs Propagation",
      fn: () => {
        const participants: Participant[] = Array.from({ length: 4 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        // Group 1: Group A
        const groupA: Group = {
          id: "g1",
          name: "Group A",
          participantIds: ["p1", "p2"],
          rounds: [
            {
              roundNumber: 1,
              name: "Round 1",
              matches: [
                {
                  id: "gA-m1", roundNumber: 1, roundName: "Round 1", matchIndex: 0, status: MatchStatus.COMPLETED,
                  playerAId: "p1", playerBId: "p2", winnerId: "p1", winnerAOrB: 'A', scoreA: 2, scoreB: 0,
                  date: ""
                }
              ]
            }
          ]
        };

        // Group 2: Group B
        const groupB: Group = {
          id: "g2",
          name: "Group B",
          participantIds: ["p3", "p4"],
          rounds: [
            {
              roundNumber: 1,
              name: "Round 1",
              matches: [
                {
                  id: "gB-m1", roundNumber: 1, roundName: "Round 1", matchIndex: 0, status: MatchStatus.COMPLETED,
                  playerAId: "p3", playerBId: "p4", winnerId: "p3", winnerAOrB: 'A', scoreA: 2, scoreB: 1,
                  date: ""
                }
              ]
            }
          ]
        };

        const playoffRounds: Round[] = [
          {
            roundNumber: 1,
            name: "Playoff Semifinals",
            matches: [
              {
                id: "playoff-m1", roundNumber: 1, roundName: "Playoff Semifinals", matchIndex: 0, status: MatchStatus.SCHEDULED,
                playerAId: undefined, playerBId: undefined,
                date: ""
              },
              {
                id: "playoff-m2", roundNumber: 1, roundName: "Playoff Semifinals", matchIndex: 1, status: MatchStatus.SCHEDULED,
                playerAId: undefined, playerBId: undefined,
                date: ""
              }
            ]
          }
        ];

        const success = propagateGroupStageToPlayoffs([groupA, groupB], playoffRounds, participants);
        assert(success, "Group stage to playoffs propagation should report success");

        // Winner of Group A (p1) plays Runner-up of Group B (p4) in match 0
        assertEquals(playoffRounds[0].matches[0].playerAId, "p1", "Playoff match 1 Slot A should be Winner G1 (p1)");
        assertEquals(playoffRounds[0].matches[0].playerBId, "p4", "Playoff match 1 Slot B should be Runner-up G2 (p4)");
        assertEquals(playoffRounds[0].matches[0].status, MatchStatus.LIVE, "Playoff match should be marked LIVE");
      }
    }
  ]
};
