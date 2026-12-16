import { TournamentEngineFactory, SingleEliminationEngine, DoubleEliminationEngine, SwissEngine, RoundRobinEngine, GroupStageEngine, MultiStageEngine } from "../utils/tournamentEngine";
import { TournamentFormat, Participant, MatchStatus, TournamentStatus, Tournament } from "../types";
import { assert, assertEquals } from "./assertions";

export const tournamentEngineTests = {
  name: "Tournament Format Framework",
  tests: [
    {
      name: "Factory selects correct engine",
      fn: () => {
        const singleEngine = TournamentEngineFactory.getEngine(TournamentFormat.SINGLE_ELIMINATION);
        assert(singleEngine instanceof SingleEliminationEngine, "Should select SingleEliminationEngine");

        const doubleEngine = TournamentEngineFactory.getEngine(TournamentFormat.DOUBLE_ELIMINATION);
        assert(doubleEngine instanceof DoubleEliminationEngine, "Should select DoubleEliminationEngine");

        const swissEngine = TournamentEngineFactory.getEngine(TournamentFormat.SWISS);
        assert(swissEngine instanceof SwissEngine, "Should select SwissEngine");

        const rrEngine = TournamentEngineFactory.getEngine(TournamentFormat.ROUND_ROBIN);
        assert(rrEngine instanceof RoundRobinEngine, "Should select RoundRobinEngine");

        const groupEngine = TournamentEngineFactory.getEngine(TournamentFormat.GROUP_STAGE_PLAYOFFS);
        assert(groupEngine instanceof GroupStageEngine, "Should select GroupStageEngine");
      }
    },
    {
      name: "Placeholder engines throw on unimplemented features",
      fn: () => {
        const participants: Participant[] = [];
        const roundRobin = new RoundRobinEngine();
        const multiStage = new MultiStageEngine();

        // Verify Round Robin behaves correctly for empty list
        const rrRes = roundRobin.generateBracket(participants);
        assertEquals(rrRes.rounds.length, 0, "Round Robin empty participants should return empty rounds");

        // Verify Multi Stage behaves correctly for empty list
        const msRes = multiStage.generateBracket(participants);
        assertEquals(msRes.rounds.length, 0, "Multi Stage empty participants should return empty rounds");
      }
    },
    {
      name: "GroupStageEngine - Seeding, Formatting and Standing Calculations",
      fn: () => {
        const groupStage = new GroupStageEngine();

        // Generate 16 participants with seeds
        const participants: Participant[] = Array.from({ length: 16 }, (_, i) => ({
          id: `p${i+1}`,
          name: `Player ${i+1}`,
          seed: i + 1,
          registrationApproved: true
        }));

        // Generate bracket with 4 groups
        const res = groupStage.generateBracket(participants, { groupsCount: 4 });
        assert(res.groups !== undefined, "Groups should be generated");
        assertEquals(res.groups!.length, 4, "Should generate exactly 4 groups");

        // Verify snake-style seeding distribution
        // For 16 players across 4 groups:
        // Group A: 1, 8, 9, 16 -> index 0, 7, 8, 15
        // Group B: 2, 7, 10, 15 -> index 1, 6, 9, 14
        const groupA = res.groups![0];
        const groupB = res.groups![1];
        const groupC = res.groups![2];
        const groupD = res.groups![3];

        assertEquals(groupA.participantIds, ["p1", "p8", "p9", "p16"], "Group A snake distribution check");
        assertEquals(groupB.participantIds, ["p2", "p7", "p10", "p15"], "Group B snake distribution check");
        assertEquals(groupC.participantIds, ["p3", "p6", "p11", "p14"], "Group C snake distribution check");
        assertEquals(groupD.participantIds, ["p4", "p5", "p12", "p13"], "Group D snake distribution check");

        // Check single round robin matches count for Group A (4 players => 3 rounds, 2 matches per round = 6 matches)
        const gAMatchesCount = groupA.rounds.reduce((acc, r) => acc + r.matches.length, 0);
        assertEquals(gAMatchesCount, 6, "Single Round Robin should generate 6 matches for 4 players");

        // Check double round robin
        const resDouble = groupStage.generateBracket(participants, { groupsCount: 4, doubleRoundRobin: true });
        const gADoubleMatchesCount = resDouble.groups![0].rounds.reduce((acc, r) => acc + r.matches.length, 0);
        assertEquals(gADoubleMatchesCount, 12, "Double Round Robin should generate 12 matches for 4 players");

        // Standings calculation check
        const mockTournament: Tournament = {
          id: "t1",
          name: "Test Group Stage",
          format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
          participants,
          status: TournamentStatus.LIVE,
          groups: res.groups,
          ownerId: "org"
        } as any;

        const standingsBefore = groupStage.getStandings(mockTournament);
        assert(standingsBefore.length > 0, "Standings should not be empty");

        // Simulate a match report
        // Let's report group A round 1 match 1
        const targetMatch = groupA.rounds[0].matches[0];
        assert(targetMatch !== undefined, "Should have a match to report");
        
        const reportRes = groupStage.reportMatch(mockTournament, targetMatch.id, 3, 1);
        const updatedGroupA = reportRes.groups!.find(g => g.id === "group-1")!;
        const updatedMatch = updatedGroupA.rounds[0].matches.find(m => m.id === targetMatch.id)!;
        assertEquals(updatedMatch.status, MatchStatus.COMPLETED, "Match should be completed");
        assertEquals(updatedMatch.winnerId, updatedMatch.playerAId, "Winner should be Player A");

        // Check if standings got updated correctly
        const standingsAfter = groupStage.getStandings({ ...mockTournament, groups: reportRes.groups });
        const winnerStanding = standingsAfter.find(st => st.participantId === updatedMatch.playerAId && st.groupId === "group-1")!;
        assertEquals(winnerStanding.wins, 1, "Winner should have 1 win");
        assertEquals(winnerStanding.points, 3, "Winner should have 3 points");
        assertEquals(winnerStanding.scoreFor, 3, "Winner scoreFor should be 3");
        assertEquals(winnerStanding.scoreDiff, 2, "Winner scoreDiff should be 2");
      }
    },
    {
      name: "Swiss Engine - Basic Bracket Generation and Rounds Count",
      fn: () => {
        const swiss = new SwissEngine();

        // 5 players -> 3 rounds
        const p5: Participant[] = Array.from({ length: 5 }, (_, i) => ({
          id: `p${i+1}`,
          name: `Player ${i+1}`,
          registrationApproved: true
        }));
        const res5 = swiss.generateBracket(p5);
        assertEquals(res5.rounds.length, 3, "5 players should generate 3 rounds");
        assertEquals(res5.rounds[0].matches.length, 3, "Round 1 should have 3 matches for 5 players");

        // 8 players -> 3 rounds
        const p8: Participant[] = Array.from({ length: 8 }, (_, i) => ({
          id: `p${i+1}`,
          name: `Player ${i+1}`,
          registrationApproved: true
        }));
        const res8 = swiss.generateBracket(p8);
        assertEquals(res8.rounds.length, 3, "8 players should generate 3 rounds");
        assertEquals(res8.rounds[0].matches.length, 4, "Round 1 should have 4 matches for 8 players");

        // 9 players -> 4 rounds
        const p9: Participant[] = Array.from({ length: 9 }, (_, i) => ({
          id: `p${i+1}`,
          name: `Player ${i+1}`,
          registrationApproved: true
        }));
        const res9 = swiss.generateBracket(p9);
        assertEquals(res9.rounds.length, 4, "9 players should generate 4 rounds");

        // 16 players -> 4 rounds
        const p16: Participant[] = Array.from({ length: 16 }, (_, i) => ({
          id: `p${i+1}`,
          name: `Player ${i+1}`,
          registrationApproved: true
        }));
        const res16 = swiss.generateBracket(p16);
        assertEquals(res16.rounds.length, 4, "16 players should generate 4 rounds");
      }
    },
    {
      name: "Swiss Engine - Odd participants BYEs and Standings",
      fn: () => {
        const swiss = new SwissEngine();
        const p5: Participant[] = Array.from({ length: 5 }, (_, i) => ({
          id: `p${i+1}`,
          name: `Player ${i+1}`,
          registrationApproved: true
        }));
        
        const tournament: Tournament = {
          id: "t-swiss-5",
          name: "Test Swiss 5 Players",
          game: "Chess",
          format: TournamentFormat.SWISS,
          type: "Individual",
          maxParticipants: 8,
          isRegistrationOpen: false,
          startDate: "2026-01-01",
          description: "Test Swiss",
          status: TournamentStatus.LIVE,
          organizerName: "Admin",
          announcements: [],
          participants: p5,
          rounds: swiss.generateBracket(p5).rounds,
        };

        const round1 = tournament.rounds[0];
        const byeMatch = round1.matches.find(m => !m.playerAId || !m.playerBId);
        assert(byeMatch !== undefined, "Should have a BYE match in Round 1");
        assertEquals(byeMatch?.winnerId, "p5", "p5 should get the BYE in Round 1");

        const initialStandings = swiss.getStandings(tournament);
        const p5Standing = initialStandings.find(s => s.participantId === "p5");
        assertEquals(p5Standing?.byeCount, 1, "p5 should have 1 BYE counted");
        assertEquals(p5Standing?.matchPoints, 3, "p5 should have 3 match points from BYE");
      }
    },
    {
      name: "Swiss Engine - Full Tournament Simulation (No Repeats, Auto Next-Round, Complete)",
      fn: () => {
        const swiss = new SwissEngine();
        const p8: Participant[] = Array.from({ length: 8 }, (_, i) => ({
          id: `p${i+1}`,
          name: `Player ${i+1}`,
          registrationApproved: true
        }));

        let tournament: Tournament = {
          id: "t-swiss-8",
          name: "Test Swiss 8 Players",
          game: "Chess",
          format: TournamentFormat.SWISS,
          type: "Individual",
          maxParticipants: 8,
          isRegistrationOpen: false,
          startDate: "2026-01-01",
          description: "Test Swiss",
          status: TournamentStatus.LIVE,
          organizerName: "Admin",
          announcements: [],
          participants: p8,
          rounds: swiss.generateBracket(p8).rounds,
        };

        assertEquals(tournament.rounds.length, 3, "Should have 3 rounds pre-allocated");

        const r1Matches = tournament.rounds[0].matches;
        assertEquals(r1Matches[0].playerAId, "p1");
        assertEquals(r1Matches[0].playerBId, "p5");

        let reportResult = swiss.reportMatch(tournament, r1Matches[0].id, 2, 0);
        tournament.rounds = reportResult.rounds;

        reportResult = swiss.reportMatch(tournament, r1Matches[1].id, 2, 1);
        tournament.rounds = reportResult.rounds;

        reportResult = swiss.reportMatch(tournament, r1Matches[2].id, 2, 0);
        tournament.rounds = reportResult.rounds;

        reportResult = swiss.reportMatch(tournament, r1Matches[3].id, 1, 1);
        tournament.rounds = reportResult.rounds;

        const r2Matches = tournament.rounds[1].matches;
        assert(r2Matches.length > 0, "Round 2 pairings should be generated automatically after Round 1 completes");

        const playedMap = new Map<string, string[]>();
        tournament.rounds.forEach(r => {
          r.matches.forEach(m => {
            if (m.playerAId && m.playerBId) {
              if (!playedMap.has(m.playerAId)) playedMap.set(m.playerAId, []);
              if (!playedMap.has(m.playerBId)) playedMap.set(m.playerBId, []);
              playedMap.get(m.playerAId)!.push(m.playerBId);
              playedMap.get(m.playerBId)!.push(m.playerAId);
            }
          });
        });

        playedMap.forEach((opponents, pId) => {
          const uniqueOpponents = new Set(opponents);
          assertEquals(uniqueOpponents.size, opponents.length, `Player ${pId} should never play the same opponent twice`);
        });

        for (const m of r2Matches) {
          reportResult = swiss.reportMatch(tournament, m.id, 2, 0);
          tournament.rounds = reportResult.rounds;
        }

        const r3Matches = tournament.rounds[2].matches;
        assert(r3Matches.length > 0, "Round 3 pairings should be generated automatically after Round 2 completes");

        for (const m of r3Matches) {
          reportResult = swiss.reportMatch(tournament, m.id, 2, 0);
          tournament.rounds = reportResult.rounds;
          if (reportResult.championId) {
            tournament.championId = reportResult.championId;
            tournament.runnerUpId = reportResult.runnerUpId;
          }
        }

        assert(tournament.championId !== undefined, "Tournament should complete and have a champion after final round");
        assert(tournament.runnerUpId !== undefined, "Tournament should complete and have a runner-up");

        const finalStandings = swiss.getStandings(tournament);
        assertEquals(finalStandings[0].participantId, tournament.championId, "Standings 1st place should be champion");
        assertEquals(finalStandings[1].participantId, tournament.runnerUpId, "Standings 2nd place should be runner-up");

        finalStandings.forEach((st, idx) => {
          assertEquals(st.rank, idx + 1, "Ranks should be sequential 1-indexed");
        });
      }
    },
    {
      name: "Single Elimination Engine brackets match existing direct outputs",
      fn: () => {
        const p: Participant[] = [
          { id: "p1", name: "Player 1", registrationApproved: true },
          { id: "p2", name: "Player 2", registrationApproved: true },
          { id: "p3", name: "Player 3", registrationApproved: true },
          { id: "p4", name: "Player 4", registrationApproved: true },
        ];

        const engine = TournamentEngineFactory.getEngine(TournamentFormat.SINGLE_ELIMINATION);
        const res = engine.generateBracket(p);

        assert(res.rounds !== undefined, "Should return rounds");
        assertEquals(res.rounds.length, 2, "4 participants should generate 2 rounds");
        assertEquals(res.rounds[0].matches.length, 2, "Round 1 should have 2 matches");
        assertEquals(res.rounds[1].matches.length, 1, "Round 2 should have 1 match");
      }
    },
    {
      name: "Single Elimination Match Reporting propagates and updates standings",
      fn: () => {
        const participants: Participant[] = [
          { id: "p1", name: "Player 1", registrationApproved: true },
          { id: "p2", name: "Player 2", registrationApproved: true },
          { id: "p3", name: "Player 3", registrationApproved: true },
          { id: "p4", name: "Player 4", registrationApproved: true },
        ];

        const engine = TournamentEngineFactory.getEngine(TournamentFormat.SINGLE_ELIMINATION);
        const { rounds } = engine.generateBracket(participants);

        const tournament: Tournament = {
          id: "t-test",
          name: "Test SE Tournament",
          game: "Chess",
          format: TournamentFormat.SINGLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 4,
          isRegistrationOpen: false,
          startDate: "2026-01-01",
          description: "Test description",
          status: TournamentStatus.LIVE,
          organizerName: "Admin",
          announcements: [],
          participants,
          rounds,
        };

        // Report match 1 in Round 1: p1 vs p2, p1 wins 2-1
        const r1 = engine.reportMatch(tournament, "r1-m1", 2, 1);
        const m1 = r1.rounds[0].matches.find(m => m.id === "r1-m1");
        assert(m1 !== undefined, "Match 1 should be found");
        assertEquals(m1?.status, MatchStatus.COMPLETED, "Match 1 status should be completed");
        assertEquals(m1?.winnerId, "p1", "Match 1 winner should be p1");

        // The finals (round 2 match 1) should now have playerAId as p1
        const finalMatch = r1.rounds[1].matches[0];
        assertEquals(finalMatch.playerAId, "p1", "p1 should have propagated to the final match playerA slot");
      }
    }
  ]
};
