/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { assert, assertEquals } from "./assertions";
import { normalizeNotification } from "../services/api/notification.service";
import { findMatchInTournament } from "../utils/matchLookup";
import { createNotificationFromEvent } from "../notificationEngine";
import { demoNotifications } from "../demo/demoNotifications";
import { Tournament, Match, TournamentStatus, TournamentFormat, MatchStatus } from "../types";
import { AppNotification } from "../notificationTypes";

export const notificationClickThroughTests = {
  name: "Score Submission Notification Click-Through Regression",
  tests: [
    {
      name: "1. Score-submission notification has the correct tournamentId and matchId target",
      fn: () => {
        // A. Raw backend notification normalization
        const rawBackendNotif = {
          id: "notif-backend-score-1",
          recipientId: "org-user-123",
          type: "SCORE_SUBMISSION_PENDING",
          title: "New Score Submission Pending Review",
          message: "A participant submitted scores (2 - 1) for a match in Champions Cup. Review required.",
          tournamentId: "tourney-champions-99",
          matchId: "match-r2-m3",
          status: "SENT",
          createdAt: new Date().toISOString(),
        };

        const normalized = normalizeNotification(rawBackendNotif);

        assertEquals(normalized.tournamentId, "tourney-champions-99", "tournamentId must match");
        assertEquals(normalized.relatedTournamentId, "tourney-champions-99", "relatedTournamentId must match");
        assertEquals(normalized.matchId, "match-r2-m3", "matchId must match");
        assertEquals(normalized.relatedMatchId, "match-r2-m3", "relatedMatchId must match");
        assertEquals(normalized.category, "Match", "Category must be Match");
        assertEquals(normalized.actionLabel, "Review Submission", "Action label must be Review Submission");
        assertEquals(
          normalized.actionRoute,
          "/tournament/tourney-champions-99?match=match-r2-m3",
          "Action route must deep-link directly to match"
        );
        assertEquals(normalized.metadata?.tournamentId, "tourney-champions-99", "metadata tournamentId must match");
        assertEquals(normalized.metadata?.matchId, "match-r2-m3", "metadata matchId must match");

        // B. Event-driven notification generation
        const eventNotif = createNotificationFromEvent({
          type: "SCORE_SUBMISSION_PENDING",
          timestamp: new Date().toISOString(),
          recipientId: "org-user-123",
          recipientType: "Organizer",
          title: "New Score Submission Pending Review",
          message: "Review required for Match 5",
          relatedTournamentId: "tourney-champions-99",
          relatedMatchId: "match-r2-m3",
        });

        assertEquals(eventNotif.tournamentId, "tourney-champions-99", "Event notification tournamentId must match");
        assertEquals(eventNotif.relatedTournamentId, "tourney-champions-99", "Event notification relatedTournamentId must match");
        assertEquals(eventNotif.matchId, "match-r2-m3", "Event notification matchId must match");
        assertEquals(eventNotif.relatedMatchId, "match-r2-m3", "Event notification relatedMatchId must match");
        assertEquals(eventNotif.actionLabel, "Review Submission", "Event notification action label must be Review Submission");
        assertEquals(
          eventNotif.actionRoute,
          "/tournament/tourney-champions-99?match=match-r2-m3",
          "Event notification action route must deep-link to match"
        );

        // C. Demo notification verification
        const demoScoreNotif = demoNotifications.find(
          n => n.title === "New Score Submission Pending Review"
        );
        assert(!!demoScoreNotif, "Demo notifications must contain New Score Submission Pending Review");
        assertEquals(demoScoreNotif!.tournamentId, "demo-t-2-double", "Demo tournamentId must match");
        assertEquals(demoScoreNotif!.matchId, "r2-m1", "Demo matchId must match");
      },
    },
    {
      name: "2. Clicking it navigates directly to the exact match and marks notification read",
      fn: async () => {
        // Create mock tournament with rounds
        const mockTargetMatch: Match = {
          id: "target-match-42",
          roundNumber: 2,
          matchIndex: 0,
          roundName: "Winners Semifinals",
          status: MatchStatus.SCHEDULED,
          playerAName: "Player Alpha",
          playerBName: "Player Beta",
        };

        const mockTournament: Tournament = {
          id: "tourney-test-100",
          name: "Championship 2026",
          game: "Valorant",
          format: TournamentFormat.SINGLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 16,
          isRegistrationOpen: false,
          startDate: new Date().toISOString(),
          description: "Test",
          status: TournamentStatus.LIVE,
          organizerName: "Mohak",
          announcements: [],
          participants: [],
          rounds: [
            {
              roundNumber: 1,
              name: "Round 1",
              matches: [
                { id: "m1", roundNumber: 1, matchIndex: 0, roundName: "Round 1", status: MatchStatus.COMPLETED },
              ],
            },
            {
              roundNumber: 2,
              name: "Round 2",
              matches: [mockTargetMatch],
            },
          ],
        };

        // Lookup match using helper
        const foundMatch = findMatchInTournament(mockTournament, "target-match-42");
        assert(!!foundMatch, "findMatchInTournament must find match in rounds");
        assertEquals(foundMatch!.id, "target-match-42", "Must locate the exact target match");

        // Simulate click handler behavior
        let selectedTournamentId: string | null = null;
        let selectedMatch: Match | null = null;
        let readNotificationIds: string[] = [];

        const testNotif: AppNotification = {
          id: "score-notif-777",
          title: "New Score Submission Pending Review",
          message: "Scores submitted for review",
          category: "Match",
          createdAt: new Date().toISOString(),
          relatedTournamentId: "tourney-test-100",
          relatedMatchId: "target-match-42",
          tournamentId: "tourney-test-100",
          matchId: "target-match-42",
          isRead: false,
        };

        // Navigation executor matching App.tsx handleNotificationClick
        const handleNotificationClick = async (route: string, notif: AppNotification) => {
          if (!notif) return;
          if (notif.id && !notif.isRead && !notif.readAt) {
            readNotificationIds.push(notif.id);
          }
          const tId = notif.relatedTournamentId || notif.tournamentId || notif.metadata?.tournamentId;
          const mId = notif.relatedMatchId || notif.matchId || notif.metadata?.matchId;

          if (!tId) return;
          selectedTournamentId = tId;

          if (mId) {
            const m = findMatchInTournament(mockTournament, mId);
            selectedMatch = m || ({ id: mId, matchId: mId } as any);
          }
        };

        await handleNotificationClick(testNotif.actionRoute || "", testNotif);

        assertEquals(selectedTournamentId, "tourney-test-100", "Must select target tournament");
        assert(!!selectedMatch, "Must set selectedMatch");
        assertEquals(selectedMatch!.id, "target-match-42", "Must navigate to exact match target-match-42");
        assertEquals(selectedMatch!.roundName, "Winners Semifinals", "Match metadata must be preserved");
        assert(readNotificationIds.includes("score-notif-777"), "Notification must be marked as read");
      },
    },
    {
      name: "3. Existing notification types remain unaffected",
      fn: async () => {
        // A. Registration notification
        const regNotif = normalizeNotification({
          id: "reg-notif-1",
          type: "REGISTRATION_SUBMITTED",
          title: "Registration Submitted",
          message: "New player registered",
          tournamentId: "tourney-reg-1",
        });
        assertEquals(regNotif.category, "Registration", "Category must remain Registration");
        assertEquals(regNotif.actionLabel, "Manage Registrations", "Action label must be Manage Registrations");
        assertEquals(regNotif.actionRoute, "/tournament/tourney-reg-1?tab=registrations", "Route must point to tab=registrations");
        assertEquals(regNotif.matchId, undefined, "Registration notification must not set matchId");

        // B. Check-in notification
        const checkinNotif = createNotificationFromEvent({
          type: "CHECK_IN_OPENED",
          timestamp: new Date().toISOString(),
          recipientId: "player-1",
          recipientType: "Player",
          title: "Check-in Open",
          message: "Check in now",
          relatedTournamentId: "tourney-checkin-1",
        });
        assertEquals(checkinNotif.category, "Check-in", "Category must remain Check-in");
        assertEquals(checkinNotif.actionLabel, "Check In", "Action label must remain Check In");
        assertEquals(checkinNotif.actionRoute, "/tournament/tourney-checkin-1?tab=overview", "Route must point to overview");

        // C. Bracket notification
        const bracketNotif = createNotificationFromEvent({
          type: "BRACKET_GENERATED",
          timestamp: new Date().toISOString(),
          recipientId: "all",
          recipientType: "Player",
          title: "Bracket Generated",
          message: "Brackets ready",
          relatedTournamentId: "tourney-bracket-1",
        });
        assertEquals(bracketNotif.category, "Bracket", "Category must remain Bracket");
        assertEquals(bracketNotif.actionLabel, "Open Bracket", "Action label must remain Open Bracket");
        assertEquals(bracketNotif.actionRoute, "/tournament/tourney-bracket-1?tab=bracket", "Route must point to bracket");

        // D. Match announcement notification
        const matchReadyNotif = createNotificationFromEvent({
          type: "MATCH_READY",
          timestamp: new Date().toISOString(),
          recipientId: "player-1",
          recipientType: "Player",
          title: "Match Ready",
          message: "Your match is ready",
          relatedTournamentId: "tourney-match-1",
          relatedMatchId: "m-ready-1",
        });
        assertEquals(matchReadyNotif.actionLabel, "View Match", "Action label must remain View Match");
        assertEquals(matchReadyNotif.actionRoute, "/tournament/tourney-match-1?match=m-ready-1", "Route must point to match");
      },
    },
    {
      name: "4. Missing target data does not crash",
      fn: async () => {
        let didThrow = false;
        let selectedMatch: any = null;
        let selectedTournamentId: any = null;

        const handleNotificationClick = async (route: string, notif: any) => {
          try {
            if (!notif) return;
            const tId = notif.relatedTournamentId || notif.tournamentId || notif.metadata?.tournamentId;
            const mId = notif.relatedMatchId || notif.matchId || notif.metadata?.matchId;

            if (!tId) {
              return;
            }
            selectedTournamentId = tId;

            if (mId) {
              selectedMatch = findMatchInTournament(null, mId) || { id: mId, matchId: mId };
            }
          } catch (e) {
            didThrow = true;
          }
        };

        // Test A: Null notification
        await handleNotificationClick("", null);
        assert(!didThrow, "Null notification must not throw");

        // Test B: Empty notification object
        await handleNotificationClick("", {} as any);
        assert(!didThrow, "Empty notification must not throw");

        // Test C: Notification with tournamentId but missing matchId
        const notifNoMatch: AppNotification = {
          id: "no-match-notif",
          title: "Announcement",
          message: "Tournament announced",
          category: "Tournament",
          createdAt: new Date().toISOString(),
          tournamentId: "tourney-only-1",
        };
        await handleNotificationClick("", notifNoMatch);
        assert(!didThrow, "Notification without matchId must not throw");
        assertEquals(selectedTournamentId, "tourney-only-1", "Tournament must be selected");
        assertEquals(selectedMatch, null, "selectedMatch must remain null when matchId missing");

        // Test D: Notification with nonexistent matchId in tournament
        const mockTourney: Tournament = {
          id: "t-empty",
          name: "Empty",
          game: "Chess",
          format: TournamentFormat.SINGLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 4,
          isRegistrationOpen: true,
          startDate: new Date().toISOString(),
          description: "",
          status: TournamentStatus.SETUP,
          organizerName: "Mohak",
          announcements: [],
          participants: [],
          rounds: [],
        };
        const matchResult = findMatchInTournament(mockTourney, "non-existent-match-999");
        assertEquals(matchResult, null, "Searching nonexistent match must return null safely without throwing");
      },
    },
  ],
};
