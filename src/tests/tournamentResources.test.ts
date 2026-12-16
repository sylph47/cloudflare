/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { assert, assertEquals } from "./assertions";
import { isOnlineOrEsportsTournament, getAvailableTournamentResources } from "../utils/tournamentResourceRules";
import { Tournament, TournamentFormat, TournamentStatus, Match, MatchStatus } from "../types";

export const tournamentResourcesTests = {
  name: "Tournament Resources - Online vs Offline Isolation",
  tests: [
    {
      name: "Domain Rule: Online tournaments & Esports detection",
      fn: () => {
        // Explicit boolean flag
        assert(
          isOnlineOrEsportsTournament({ isOnline: true }),
          "isOnline: true should be classified as online"
        );
        assert(
          isOnlineOrEsportsTournament({ settings: { isOnline: true } } as any),
          "settings.isOnline: true should be classified as online"
        );
        assert(
          isOnlineOrEsportsTournament({ settings: { venueType: "online" } } as any),
          "settings.venueType: online should be classified as online"
        );

        // Esports category
        assert(
          isOnlineOrEsportsTournament({ category: "ESPORTS" }),
          "category: ESPORTS should be classified as online"
        );
        assert(
          isOnlineOrEsportsTournament({ category: "Esports" as any }),
          "category: Esports should be classified as online"
        );

        // Venue indicating online / remote
        assert(
          isOnlineOrEsportsTournament({ venue: "Online Server" }),
          "venue with 'Online' should be classified as online"
        );
        assert(
          isOnlineOrEsportsTournament({ metadata: { venue: "Discord / Remote Server" } }),
          "metadata.venue with remote server should be classified as online"
        );

        // Arena / ArenaType digital slots
        assert(
          isOnlineOrEsportsTournament({ arena: "BATTLE_ROYALE" }),
          "arena: BATTLE_ROYALE should be classified as online"
        );
        assert(
          isOnlineOrEsportsTournament({ arenaType: "SQUAD" }),
          "arenaType: SQUAD should be classified as online"
        );

        // Format: Battle Royale
        assert(
          isOnlineOrEsportsTournament({ format: TournamentFormat.BATTLE_ROYALE }),
          "format: BATTLE_ROYALE should be classified as online"
        );

        // Canonical esports catalog games
        assert(
          isOnlineOrEsportsTournament({ game: "Valorant" }),
          "Valorant should be classified as online esports"
        );
        assert(
          isOnlineOrEsportsTournament({ game: "League of Legends" }),
          "League of Legends should be classified as online esports"
        );
        assert(
          isOnlineOrEsportsTournament({ game: "Counter-Strike 2" }),
          "Counter-Strike 2 should be classified as online esports"
        );
        assert(
          isOnlineOrEsportsTournament({ game: "Rocket League" }),
          "Rocket League should be classified as online esports"
        );
      }
    },
    {
      name: "Domain Rule: Offline / In-Person tournaments detection",
      fn: () => {
        // Explicit boolean flag
        assertEquals(
          isOnlineOrEsportsTournament({ isOnline: false }),
          false,
          "isOnline: false should be offline"
        );
        assertEquals(
          isOnlineOrEsportsTournament({ settings: { isOnline: false } } as any),
          false,
          "settings.isOnline: false should be offline"
        );
        assertEquals(
          isOnlineOrEsportsTournament({ settings: { venueType: "in_person" } } as any),
          false,
          "settings.venueType: in_person should be offline"
        );

        // Traditional sports
        assertEquals(
          isOnlineOrEsportsTournament({ game: "Basketball", category: "SPORTS" }),
          false,
          "Basketball (SPORTS) should be offline"
        );
        assertEquals(
          isOnlineOrEsportsTournament({ game: "Tennis", venue: "Grand Slam Arena" }),
          false,
          "Tennis at physical venue should be offline"
        );
        assertEquals(
          isOnlineOrEsportsTournament({ game: "Table Tennis", venue: "Gymnasium Court 1" }),
          false,
          "Table Tennis at gymnasium should be offline"
        );
        assertEquals(
          isOnlineOrEsportsTournament({ game: "Badminton" }),
          false,
          "Badminton should be offline"
        );

        // Tabletop board games without online flag
        assertEquals(
          isOnlineOrEsportsTournament({ game: "Carrom", venue: "Main Hall" }),
          false,
          "Carrom at physical venue should be offline"
        );
        assertEquals(
          isOnlineOrEsportsTournament({ game: "Chess", isOnline: false }),
          false,
          "Chess with isOnline: false should be offline"
        );
      }
    },
    {
      name: "getAvailableTournamentResources: Prevents physical resources for online tournaments",
      fn: () => {
        // Online tournament with no resources defined
        const onlineTourney: Partial<Tournament> = {
          id: "t-online-1",
          name: "Valorant Masters Spring",
          game: "Valorant",
          category: "ESPORTS",
          isOnline: true
        };
        const onlineResources = getAvailableTournamentResources(onlineTourney);
        assertEquals(
          onlineResources.length,
          0,
          "Online tournament must have 0 available physical resources"
        );

        // Online tournament with legacy/accidental resources defined in database
        const onlineWithLegacyResources: Partial<Tournament> = {
          id: "t-online-2",
          name: "Apex Legends Cup",
          game: "Apex Legends",
          category: "ESPORTS",
          resources: ["Table 1", "Table 2", "Table 3"]
        };
        const strippedResources = getAvailableTournamentResources(onlineWithLegacyResources);
        assertEquals(
          strippedResources.length,
          0,
          "Online tournament must not expose physical resources even if legacy array exists"
        );
      }
    },
    {
      name: "getAvailableTournamentResources: Retains physical resources for offline tournaments",
      fn: () => {
        // Offline tournament with custom resources
        const offlineTourney: Partial<Tournament> = {
          id: "t-offline-1",
          name: "City Table Tennis Open",
          game: "Table Tennis",
          category: "SPORTS",
          resources: ["Court A", "Court B", "Court C"]
        };
        const offlineResources = getAvailableTournamentResources(offlineTourney);
        assertEquals(
          offlineResources.length,
          3,
          "Offline tournament should retain its 3 custom resources"
        );
        assertEquals(offlineResources[0], "Court A", "First resource should be Court A");

        // Offline tournament without specified resources receives established defaults
        const offlineDefaultTourney: Partial<Tournament> = {
          id: "t-offline-2",
          name: "Summer Badminton Championship",
          game: "Badminton",
          category: "SPORTS"
        };
        const defaultResources = getAvailableTournamentResources(offlineDefaultTourney);
        assertEquals(
          defaultResources.length,
          3,
          "Offline tournament without configured resources should receive 3 default resources"
        );
        assertEquals(defaultResources[0], "Table 1", "Default resource 1 should be Table 1");
      }
    },
    {
      name: "Action Safety: Resource assignment sanitization for online vs offline matches",
      fn: () => {
        const isOnlineTourney: Partial<Tournament> = {
          id: "t-online",
          game: "Valorant",
          category: "ESPORTS",
          isOnline: true
        };

        const isOfflineTourney: Partial<Tournament> = {
          id: "t-offline",
          game: "Table Tennis",
          category: "SPORTS",
          isOnline: false
        };

        // Simulate manual schedule action for online
        const applyResourceForOnline = (tournament: Partial<Tournament>, requestedResource: string): string | undefined => {
          const isOnline = isOnlineOrEsportsTournament(tournament);
          return isOnline ? undefined : (requestedResource || undefined);
        };

        const onlineResult = applyResourceForOnline(isOnlineTourney, "Table 1");
        assertEquals(
          onlineResult,
          undefined,
          "Resource assignment must be stripped/undefined for online tournaments"
        );

        const offlineResult = applyResourceForOnline(isOfflineTourney, "Table 1");
        assertEquals(
          offlineResult,
          "Table 1",
          "Resource assignment must be preserved for offline tournaments"
        );
      }
    },
    {
      name: "Smart Scheduling Safety: Preserves match dates/times while stripping physical resources for online",
      fn: () => {
        const matches: Match[] = [
          {
            id: "m-1",
            roundNumber: 1,
            roundName: "Round 1",
            matchIndex: 0,
            status: MatchStatus.READY,
            playerAName: "Player 1",
            playerBName: "Player 2"
          },
          {
            id: "m-2",
            roundNumber: 1,
            roundName: "Round 1",
            matchIndex: 1,
            status: MatchStatus.READY,
            playerAName: "Player 3",
            playerBName: "Player 4"
          }
        ];

        // Simulate smart schedule logic
        const simulateSmartSchedule = (tournament: Partial<Tournament>, inputMatches: Match[]) => {
          const isOnline = isOnlineOrEsportsTournament(tournament);
          const resourceList = isOnline ? [] : (tournament.resources || ["Table 1", "Table 2", "Table 3"]);
          const lanes = isOnline ? ["Virtual Stream 1"] : resourceList;

          return inputMatches.map((m, idx) => ({
            ...m,
            date: "2026-10-15",
            time: `10:0${idx * 30}`,
            resource: isOnline ? undefined : lanes[idx % lanes.length],
            status: MatchStatus.SCHEDULED
          }));
        };

        const onlineScheduled = simulateSmartSchedule({ isOnline: true, category: "ESPORTS" }, matches);
        assertEquals(onlineScheduled[0].date, "2026-10-15", "Online match date should be scheduled");
        assertEquals(onlineScheduled[0].time, "10:00", "Online match time should be scheduled");
        assertEquals(onlineScheduled[0].status, MatchStatus.SCHEDULED, "Online match status should transition to SCHEDULED");
        assertEquals(onlineScheduled[0].resource, undefined, "Online match must NOT have physical resource");
        assertEquals(onlineScheduled[1].resource, undefined, "Online match 2 must NOT have physical resource");

        const offlineScheduled = simulateSmartSchedule({ isOnline: false, category: "SPORTS" }, matches);
        assertEquals(offlineScheduled[0].resource, "Table 1", "Offline match 1 should have physical resource Table 1");
        assertEquals(offlineScheduled[1].resource, "Table 2", "Offline match 2 should have physical resource Table 2");
      }
    }
  ]
};
