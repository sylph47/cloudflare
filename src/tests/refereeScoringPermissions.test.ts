/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { TestSuite } from "./types";
import {
  canReportScoreForMatch,
  isAssignedMatchReferee,
  canReportScore,
  canUndoScore
} from "../utils/permissionService";
import {
  Match,
  MatchStatus,
  Tournament,
  TournamentStatus,
  TournamentFormat,
  StaffRole,
  UserProfile,
  UserRole
} from "../types";

const makeMockUser = (overrides: Partial<UserProfile> = {}): UserProfile => ({
  id: "user-default",
  name: "Default User",
  email: "default@example.com",
  role: UserRole.PLAYER,
  username: "default_user",
  wins: 0,
  losses: 0,
  tournamentsPlayedCount: 0,
  ...overrides,
});

const makeMockTournament = (id = "tourney-1", ownerId = "organizer-user-999"): Tournament => ({
  id,
  name: "Championship Tournament",
  description: "Test Championship",
  organizerName: "Organizer",
  type: "Individual",
  game: "Valorant",
  format: TournamentFormat.SINGLE_ELIMINATION,
  status: TournamentStatus.LIVE,
  ownerId,
  staff: [],
  participants: [],
  maxParticipants: 16,
  isRegistrationOpen: false,
  rounds: [],
  announcements: [],
  startDate: "2026-01-01",
});

export const refereeScoringPermissionsTests: TestSuite = {
  name: "Referee Match Score-Reporting Permissions & Role Isolation Suite",
  tests: [
    {
      name: "Assigned referee (via refereeId) has score-reporting permission for their assigned match",
      fn: () => {
        const refereeUser = makeMockUser({
          id: "user-ref-123",
          name: "Ref Alex",
          email: "alex.ref@example.com",
          role: UserRole.PLAYER,
          username: "ref_alex",
        });

        const assignedMatch: Match = {
          id: "match-101",
          roundNumber: 1,
          roundName: "Quarterfinals",
          matchIndex: 0,
          playerAId: "player-1",
          playerBId: "player-2",
          playerAName: "Player One",
          playerBName: "Player Two",
          status: MatchStatus.READY,
          refereeId: "user-ref-123",
          referee: "Ref Alex"
        };

        const tournament = makeMockTournament("tourney-1", "organizer-user-999");

        const isAssigned = isAssignedMatchReferee(refereeUser, assignedMatch, tournament);
        if (!isAssigned) {
          throw new Error("Expected isAssignedMatchReferee to be true for assigned referee");
        }

        const canScore = canReportScoreForMatch(refereeUser.id, assignedMatch, tournament, refereeUser);
        if (!canScore) {
          throw new Error("Expected canReportScoreForMatch to be true for assigned referee");
        }
      }
    },
    {
      name: "Assigned referee (via officialAssignments relation) has score-reporting permission",
      fn: () => {
        const refereeUser = makeMockUser({
          id: "user-ref-456",
          name: "Elena Rostova",
          email: "elena@example.com",
          role: UserRole.PLAYER,
          username: "elena_r",
        });

        const assignedMatch: Match = {
          id: "match-102",
          roundNumber: 2,
          roundName: "Semifinals",
          matchIndex: 1,
          playerAId: "player-3",
          playerBId: "player-4",
          playerAName: "Player Three",
          playerBName: "Player Four",
          status: MatchStatus.READY,
          officialAssignments: [
            {
              id: "assign-1",
              matchId: "match-102",
              role: "MAIN_REFEREE",
              tournamentOfficial: {
                id: "to-1",
                tournamentId: "tourney-1",
                userId: "user-ref-456",
                role: "REFEREE",
                status: "Available",
                user: {
                  id: "user-ref-456",
                  name: "Elena Rostova"
                }
              }
            }
          ]
        };

        const tournament = makeMockTournament("tourney-1", "organizer-user-999");

        const isAssigned = isAssignedMatchReferee(refereeUser, assignedMatch, tournament);
        if (!isAssigned) {
          throw new Error("Expected isAssignedMatchReferee to recognize officialAssignments relation");
        }

        const canScore = canReportScoreForMatch(refereeUser.id, assignedMatch, tournament, refereeUser);
        if (!canScore) {
          throw new Error("Expected canReportScoreForMatch to be true via officialAssignments");
        }
      }
    },
    {
      name: "Unassigned referee is strictly forbidden from scoring matches they are NOT assigned to",
      fn: () => {
        const refereeUser = makeMockUser({
          id: "user-ref-123",
          name: "Ref Alex",
          email: "alex.ref@example.com",
          role: UserRole.PLAYER,
          username: "ref_alex",
        });

        const otherMatch: Match = {
          id: "match-999",
          roundNumber: 1,
          roundName: "Quarterfinals",
          matchIndex: 3,
          playerAId: "player-5",
          playerBId: "player-6",
          playerAName: "Player Five",
          playerBName: "Player Six",
          status: MatchStatus.READY,
          refereeId: "user-ref-someone-else",
          referee: "Different Referee"
        };

        const tournament = makeMockTournament("tourney-1", "organizer-user-999");

        const isAssigned = isAssignedMatchReferee(refereeUser, otherMatch, tournament);
        if (isAssigned) {
          throw new Error("Unassigned referee must NOT be recognized as assigned to other matches");
        }

        const canScore = canReportScoreForMatch(refereeUser.id, otherMatch, tournament, refereeUser);
        if (canScore) {
          throw new Error("Unassigned referee must NOT have score reporting permission for unassigned match");
        }
      }
    },
    {
      name: "Tournament Organizer permissions remain unchanged and apply across all matches",
      fn: () => {
        const organizerUser = makeMockUser({
          id: "organizer-user-999",
          name: "Tournament Director",
          email: "organizer@example.com",
          role: UserRole.ORGANIZER,
          username: "director_td"
        });

        const matchWithReferee: Match = {
          id: "match-101",
          roundNumber: 1,
          roundName: "Quarterfinals",
          matchIndex: 0,
          playerAId: "player-1",
          playerBId: "player-2",
          playerAName: "Player One",
          playerBName: "Player Two",
          status: MatchStatus.READY,
          refereeId: "user-ref-123",
          referee: "Ref Alex"
        };

        const unassignedMatch: Match = {
          id: "match-102",
          roundNumber: 1,
          roundName: "Quarterfinals",
          matchIndex: 1,
          playerAId: "player-3",
          playerBId: "player-4",
          playerAName: "Player Three",
          playerBName: "Player Four",
          status: MatchStatus.READY
        };

        const tournament = makeMockTournament("tourney-1", "organizer-user-999");

        // Organizer can score match with assigned referee
        const canScoreMatch1 = canReportScoreForMatch(organizerUser.id, matchWithReferee, tournament, organizerUser);
        if (!canScoreMatch1) {
          throw new Error("Organizer must retain scoring permissions even when referee is assigned");
        }

        // Organizer can score match without referee
        const canScoreMatch2 = canReportScoreForMatch(organizerUser.id, unassignedMatch, tournament, organizerUser);
        if (!canScoreMatch2) {
          throw new Error("Organizer must retain scoring permissions for unassigned matches");
        }

        // Global tournament scoring check remains true
        if (!canReportScore(organizerUser.id, tournament)) {
          throw new Error("Global canReportScore for organizer must remain true");
        }
      }
    },
    {
      name: "Normal competitor player without referee assignment is strictly denied score reporting",
      fn: () => {
        const competitorUser = makeMockUser({
          id: "player-1",
          name: "Player One",
          email: "player1@example.com",
          role: UserRole.PLAYER,
          username: "player_one"
        });

        const match: Match = {
          id: "match-101",
          roundNumber: 1,
          roundName: "Quarterfinals",
          matchIndex: 0,
          playerAId: "player-1",
          playerBId: "player-2",
          playerAName: "Player One",
          playerBName: "Player Two",
          status: MatchStatus.READY,
          refereeId: "user-ref-123",
          referee: "Ref Alex"
        };

        const tournament = makeMockTournament("tourney-1", "organizer-user-999");

        const isAssigned = isAssignedMatchReferee(competitorUser, match, tournament);
        if (isAssigned) {
          throw new Error("Normal competitor must not be recognized as assigned referee");
        }

        const canScore = canReportScoreForMatch(competitorUser.id, match, tournament, competitorUser);
        if (canScore) {
          throw new Error("Normal competitor must NOT have authoritative score reporting permissions");
        }
      }
    },
    {
      name: "Referee appointment preserves primary PLAYER role, stats, and identity without converting to organizer",
      fn: () => {
        const refereeUser = makeMockUser({
          id: "user-player-ref",
          name: "Gamer & Referee",
          email: "gamer_ref@example.com",
          role: UserRole.PLAYER,
          username: "gamer_ref",
          joinedDate: "2025-01-01"
        });

        const match: Match = {
          id: "match-201",
          roundNumber: 1,
          roundName: "Round 1",
          matchIndex: 0,
          playerAId: "p-a",
          playerBId: "p-b",
          playerAName: "Competitor A",
          playerBName: "Competitor B",
          status: MatchStatus.READY,
          refereeId: "user-player-ref",
          referee: "Gamer & Referee"
        };

        const tournament = makeMockTournament("tourney-2", "actual-organizer-id");

        // User can report score for this specific match
        const canScoreMatch = canReportScoreForMatch(refereeUser.id, match, tournament, refereeUser);
        if (!canScoreMatch) {
          throw new Error("Assigned referee must be able to report scores");
        }

        // User role must remain PLAYER
        if (refereeUser.role !== UserRole.PLAYER) {
          throw new Error(`Expected role to remain PLAYER, got ${refereeUser.role}`);
        }

        // User must NOT have tournament-level organizer permissions
        const hasTourneyPerm = canReportScore(refereeUser.id, tournament);
        if (hasTourneyPerm) {
          throw new Error("Referee must NOT be granted global tournament organizer permissions");
        }

        const canUndo = canUndoScore(refereeUser.id, tournament);
        if (canUndo) {
          throw new Error("Referee must NOT be granted tournament undo/reset permissions");
        }
      }
    },
    {
      name: "Tournament-wide referee can score unassigned matches by default without manual assignment",
      fn: () => {
        const tournamentOfficialUser = makeMockUser({
          id: "official-user-default",
          name: "Default Official",
          email: "official@example.com",
          role: UserRole.PLAYER,
          username: "default_official",
        });

        const unassignedMatch: Match = {
          id: "match-unassigned-default",
          roundNumber: 1,
          roundName: "Round 1",
          matchIndex: 0,
          playerAId: "p-a",
          playerBId: "p-b",
          playerAName: "Competitor A",
          playerBName: "Competitor B",
          status: MatchStatus.READY,
        };

        const tournament: any = {
          ...makeMockTournament("tourney-default-test", "organizer-id"),
          officials: [
            {
              id: "to-default",
              tournamentId: "tourney-default-test",
              userId: "official-user-default",
              status: "Available",
              name: "Default Official",
            },
          ],
        };

        // Authorized to score unassigned match by tournament-wide default
        const canScore = canReportScoreForMatch(tournamentOfficialUser.id, unassignedMatch, tournament, tournamentOfficialUser);
        if (!canScore) {
          throw new Error("Tournament referee must be authorized to score unassigned matches by default");
        }
      }
    },
    {
      name: "Organizer-managed match blocks default tournament referees from scoring",
      fn: () => {
        const tournamentOfficialUser = makeMockUser({
          id: "official-user-default",
          name: "Default Official",
          email: "official@example.com",
          role: UserRole.PLAYER,
          username: "default_official",
        });

        const organizerManagedMatch: Match = {
          id: "match-org-managed",
          roundNumber: 1,
          roundName: "Round 1",
          matchIndex: 0,
          playerAId: "p-a",
          playerBId: "p-b",
          playerAName: "Competitor A",
          playerBName: "Competitor B",
          status: MatchStatus.READY,
          isOrganizerManaged: true,
          referee: "Organizer Managed",
        };

        const tournament: any = {
          ...makeMockTournament("tourney-org-test", "organizer-id"),
          officials: [
            {
              id: "to-default",
              tournamentId: "tourney-org-test",
              userId: "official-user-default",
              status: "Available",
              name: "Default Official",
            },
          ],
        };

        const canScore = canReportScoreForMatch(tournamentOfficialUser.id, organizerManagedMatch, tournament, tournamentOfficialUser);
        if (canScore) {
          throw new Error("Default tournament referee must NOT be allowed to score an organizer-managed match");
        }
      }
    }
  ]
};
