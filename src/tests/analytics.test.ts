/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { assert, assertEquals } from "./assertions";
import { Tournament, TournamentFormat, TournamentStatus, MatchStatus, Match } from "../types";
import { compileTournamentAnalytics, generateTimelineEvents } from "../utils/analyticsEngine";

export const analyticsTests = {
  name: "Phase 13: Tournament Analytics Tests",
  tests: [
    {
      name: "Tournament summary and completion metrics are compiled correctly",
      fn: () => {
        const mockTournament: Tournament = {
          id: "test-tourney",
          name: "Championship 2026",
          game: "Valorant",
          format: TournamentFormat.SINGLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 8,
          isRegistrationOpen: false,
          startDate: "2026-06-27T10:00:00.000Z",
          description: "Test description",
          status: TournamentStatus.LIVE,
          organizerName: "Admin User",
          announcements: [],
          participants: [
            { id: "p1", name: "Player 1", registrationApproved: true, checkedIn: true },
            { id: "p2", name: "Player 2", registrationApproved: true, checkedIn: true },
            { id: "p3", name: "Player 3", registrationApproved: true, checkedIn: false },
            { id: "p4", name: "Player 4", registrationApproved: false, checkedIn: false }
          ],
          rounds: [
            {
              roundNumber: 1,
              name: "Round 1",
              matches: [
                {
                  id: "r1-m1",
                  roundNumber: 1,
                  roundName: "Round 1",
                  matchIndex: 0,
                  playerAId: "p1",
                  playerBId: "p2",
                  playerAName: "Player 1",
                  playerBName: "Player 2",
                  scoreA: 2,
                  scoreB: 1,
                  winnerId: "p1",
                  status: MatchStatus.COMPLETED,
                  date: "2026-06-27",
                  matchFormat: "BO3"
                },
                {
                  id: "r1-m2",
                  roundNumber: 1,
                  roundName: "Round 1",
                  matchIndex: 1,
                  playerAId: "p3",
                  playerBId: undefined,
                  playerAName: "Player 3",
                  playerBName: "BYE",
                  winnerId: "p3",
                  status: MatchStatus.COMPLETED,
                  date: "2026-06-27",
                  notes: "Advanced by BYE"
                }
              ]
            }
          ]
        };

        const analytics = compileTournamentAnalytics(mockTournament, []);

        assertEquals(analytics.totalMatches, 2, "Should have 2 total matches");
        assertEquals(analytics.completedMatches, 2, "Should have 2 completed matches");
        assertEquals(analytics.remainingMatches, 0, "Should have 0 remaining matches");
        assertEquals(analytics.completionPercentage, 100, "Completion rate should be 100%");
        assertEquals(analytics.byesCount, 1, "Should have 1 BYE match");
        assertEquals(analytics.walkoversCount, 1, "BYE match counts as automatic walkover");
        assertEquals(analytics.totalRegistered, 4, "Should have 4 registered competitors");
        assertEquals(analytics.approvedCount, 3, "Should have 3 approved competitors");
        assertEquals(analytics.checkedInCount, 2, "Should have 2 checked-in competitors");
      }
    },
    {
      name: "Match competitiveness and highest scoring calculations are correct",
      fn: () => {
        const mockTournament: Tournament = {
          id: "test-tourney",
          name: "Competitiveness Championship",
          game: "Chess",
          format: TournamentFormat.SINGLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 4,
          isRegistrationOpen: false,
          startDate: "2026-06-27T10:00:00.000Z",
          description: "Test description",
          status: TournamentStatus.LIVE,
          organizerName: "Admin User",
          announcements: [],
          participants: [
            { id: "p1", name: "Player 1", registrationApproved: true },
            { id: "p2", name: "Player 2", registrationApproved: true },
            { id: "p3", name: "Player 3", registrationApproved: true },
            { id: "p4", name: "Player 4", registrationApproved: true }
          ],
          rounds: [
            {
              roundNumber: 1,
              name: "Round 1",
              matches: [
                {
                  id: "r1-m1",
                  roundNumber: 1,
                  roundName: "Round 1",
                  matchIndex: 0,
                  playerAId: "p1",
                  playerBId: "p2",
                  playerAName: "Player 1",
                  playerBName: "Player 2",
                  scoreA: 10,
                  scoreB: 5,
                  winnerId: "p1",
                  status: MatchStatus.COMPLETED,
                  date: "2026-06-27"
                },
                {
                  id: "r1-m2",
                  roundNumber: 1,
                  roundName: "Round 1",
                  matchIndex: 1,
                  playerAId: "p3",
                  playerBId: "p4",
                  playerAName: "Player 3",
                  playerBName: "Player 4",
                  scoreA: 15,
                  scoreB: 14,
                  winnerId: "p3",
                  status: MatchStatus.COMPLETED,
                  date: "2026-06-27"
                }
              ]
            }
          ]
        };

        const analytics = compileTournamentAnalytics(mockTournament, []);

        assert(analytics.mostCompetitive !== null, "Should find a most competitive match");
        assertEquals(analytics.mostCompetitive?.id, "r1-m2", "Match r1-m2 should be most competitive (15-14 is closer than 10-5)");
        assert(analytics.highestScoreMatch !== null, "Should find highest scoring match");
        assertEquals(analytics.highestScoreMatch?.id, "r1-m2", "Match r1-m2 has highest total points (29)");
        assertEquals(analytics.highestScoreValue, 29, "Highest score total should be 29");
        assertEquals(analytics.averageScore, 22, "Average score should be (15+29)/2 = 22");
      }
    },
    {
      name: "Mock competitor exclusion rules function as specified",
      fn: () => {
        const mockTournament: Tournament = {
          id: "test-tourney",
          name: "Mock Championship",
          game: "Fifa",
          format: TournamentFormat.SINGLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 4,
          isRegistrationOpen: false,
          startDate: "2026-06-27T10:00:00.000Z",
          description: "Test description",
          status: TournamentStatus.LIVE,
          organizerName: "Admin User",
          announcements: [],
          participants: [
            { id: "p1", name: "Player 1", registrationApproved: true, isMock: false },
            { id: "p2", name: "Player 2 (Mock)", registrationApproved: true, isMock: true }
          ],
          rounds: [
            {
              roundNumber: 1,
              name: "Round 1",
              matches: [
                {
                  id: "r1-m1",
                  roundNumber: 1,
                  roundName: "Round 1",
                  matchIndex: 0,
                  playerAId: "p1",
                  playerBId: "p2",
                  playerAName: "Player 1",
                  playerBName: "Player 2 (Mock)",
                  scoreA: 3,
                  scoreB: 1,
                  winnerId: "p1",
                  status: MatchStatus.COMPLETED,
                  date: "2026-06-27"
                }
              ]
            }
          ]
        };

        const analytics = compileTournamentAnalytics(mockTournament, []);
        
        // In tournament-specific analytics, both should appear
        assertEquals(analytics.competitors.length, 2, "Both competitors must appear in tournament-specific analytics");
        
        const mockComp = analytics.competitors.find(c => c.id === "p2");
        assert(mockComp !== undefined, "Mock competitor should exist in tournament stats");
        assertEquals(mockComp?.isMock, true, "Mock competitor's isMock flag should be true so downstream global / career engines can exclude them");
      }
    },
    {
      name: "Timeline events are generated from logs and structural state correctly",
      fn: () => {
        const mockTournament: Tournament = {
          id: "test-tourney",
          name: "Timeline Championship",
          game: "Rocket League",
          format: TournamentFormat.SINGLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 4,
          isRegistrationOpen: false,
          startDate: "2026-06-27T10:00:00.000Z",
          description: "Test description",
          status: TournamentStatus.LIVE,
          organizerName: "Admin User",
          announcements: [],
          participants: [
            { id: "p1", name: "Player 1", registrationApproved: true }
          ],
          rounds: []
        };

        // Active logs
        const mockLogs = [
          "[10:30:15 AM] Staff Added: User \"John Doe\" added to tournament \"Timeline Championship\" as \"ADMIN\".",
          "[10:35:10 AM] Approved registration for player \"Player 1\" in tournament \"Timeline Championship\"."
        ];

        const timeline = generateTimelineEvents(mockTournament, mockLogs);

        assert(timeline.length >= 2, "Should generate timeline events");
        
        const staffEvent = timeline.find(e => e.type === "Staff Assigned");
        assert(staffEvent !== undefined, "Should parse staff assignment event from system logs");
        assertEquals(staffEvent?.actor, "John Doe", "Actor should be John Doe");

        const regEvent = timeline.find(e => e.type === "Player Approved");
        assert(regEvent !== undefined, "Should parse player registration approval");
      }
    },
    {
      name: "Refresh persistence compiles fresh calculations on-the-fly without cache",
      fn: () => {
        const mockTournament: Tournament = {
          id: "test-tourney",
          name: "Fresh Persistence Championship",
          game: "Valorant",
          format: TournamentFormat.SINGLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 4,
          isRegistrationOpen: false,
          startDate: "2026-06-27T10:00:00.000Z",
          description: "Test description",
          status: TournamentStatus.LIVE,
          organizerName: "Admin User",
          announcements: [],
          participants: [
            { id: "p1", name: "Player 1", registrationApproved: true },
            { id: "p2", name: "Player 2", registrationApproved: true }
          ],
          rounds: [
            {
              roundNumber: 1,
              name: "Round 1",
              matches: [
                {
                  id: "r1-m1",
                  roundNumber: 1,
                  roundName: "Round 1",
                  matchIndex: 0,
                  playerAId: "p1",
                  playerBId: "p2",
                  playerAName: "Player 1",
                  playerBName: "Player 2",
                  status: MatchStatus.SCHEDULED,
                  date: "2026-06-27"
                }
              ]
            }
          ]
        };

        // Initial compile
        let analytics = compileTournamentAnalytics(mockTournament, []);
        assertEquals(analytics.completedMatches, 0, "No completed matches initially");

        // Simulate update to matches (like a page refresh after scoring)
        mockTournament.rounds[0].matches[0].status = MatchStatus.COMPLETED;
        mockTournament.rounds[0].matches[0].scoreA = 2;
        mockTournament.rounds[0].matches[0].scoreB = 0;
        mockTournament.rounds[0].matches[0].winnerId = "p1";

        // Second compile
        analytics = compileTournamentAnalytics(mockTournament, []);
        assertEquals(analytics.completedMatches, 1, "Completed matches should reflect the newly updated match on-the-fly");
        assertEquals(analytics.completionPercentage, 100, "Completion rate should now be 100%");
      }
    }
  ]
};
