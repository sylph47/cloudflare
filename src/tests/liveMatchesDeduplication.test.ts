/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import assert from "node:assert";
import { TestSuite } from "./types";
import { normalizeTournamentDto } from "../services/api/tournament.service";
import {
  collectUniqueTournamentMatchEntries,
  deriveOrganizerLiveMatches,
} from "../components/OrganizerDashboard";
import { generateDoubleElimination, generateSingleElimination } from "../utils/bracketGenerator";
import {
  Match,
  MatchStatus,
  Participant,
  Tournament,
  TournamentFormat,
  TournamentStatus,
} from "../types";

function makeParticipant(id: string, name: string): Participant {
  return {
    id,
    name,
    registrationStatus: "Approved",
    registrationApproved: true,
    approvalStatus: "approved",
  };
}

function makeRawRegistration(id: string, name: string) {
  return {
    id,
    status: "APPROVED",
    playerProfile: { displayName: name },
  };
}

export const liveMatchesDeduplicationTests: TestSuite = {
  name: "Live Matches Deduplication & Playoff Normalization Suite",
  tests: [
    {
      name: "Double Elimination matches normalize only into rounds and appear only once in Live Matches",
      fn: () => {
        const rawDe = {
          id: "041769cb-161b-446f-b719-1e07575e8905",
          name: "DE Live Cup",
          format: "DOUBLE_ELIMINATION",
          status: "LIVE",
          gameTitle: "Valorant",
          registrations: [
            makeRawRegistration("r1", "Team 1"),
            makeRawRegistration("r2", "Team 2"),
            makeRawRegistration("r3", "Team 3"),
            makeRawRegistration("r4", "Team 4"),
            makeRawRegistration("r5", "Team 5"),
            makeRawRegistration("r6", "Team 6"),
            makeRawRegistration("r7", "Team 7"),
            makeRawRegistration("r8", "Team 8"),
          ],
          bracket: {
            id: "aca572a9-8aaa-4d01-b226-27d6fbd3c27a",
            matches: [
              {
                id: "8b2774e2-0043-4a9f-b03c-b23f732513ca",
                bracketSide: "WINNERS",
                round: 1,
                matchNumber: 1,
                status: "COMPLETED",
                playerOneRegistrationId: "r1",
                playerTwoRegistrationId: "r8",
                playerOneScore: 2,
                playerTwoScore: 0,
                winnerRegistrationId: "r1",
              },
              {
                id: "b692c6fc-e91f-4a97-aea5-6eddec446419",
                bracketSide: "WINNERS",
                round: 1,
                matchNumber: 2,
                status: "READY",
                playerOneRegistrationId: "r5",
                playerTwoRegistrationId: "r4",
              },
              {
                id: "3855ceae-ee8a-4709-a8cd-3f63a483aa1c",
                bracketSide: "WINNERS",
                round: 1,
                matchNumber: 4,
                status: "READY",
                playerOneRegistrationId: "r7",
                playerTwoRegistrationId: "r3",
              },
              {
                id: "lb-1",
                bracketSide: "LOSERS",
                round: 1,
                matchNumber: 1,
                status: "PENDING",
              },
              {
                id: "gf-1",
                bracketSide: "GRAND_FINAL",
                round: 1,
                matchNumber: 1,
                status: "PENDING",
              },
            ],
          },
        };

        const normalized = normalizeTournamentDto(rawDe);
        const roundsMatches = normalized.rounds.flatMap((r) => r.matches);

        assert.strictEqual(roundsMatches.length, 5, "All 5 DE matches must remain in rounds");
        assert.deepStrictEqual(normalized.playoffRounds, [], "DOUBLE_ELIMINATION must not duplicate matches into playoffRounds");

        const uniqueEntries = collectUniqueTournamentMatchEntries(normalized);
        assert.strictEqual(uniqueEntries.length, 5);

        const live = deriveOrganizerLiveMatches([normalized]);
        assert.deepStrictEqual(
          live.map((entry) => entry.match.id),
          ["b692c6fc-e91f-4a97-aea5-6eddec446419", "3855ceae-ee8a-4709-a8cd-3f63a483aa1c"]
        );

        // Even if an older cached tournament already has duplicated playoffRounds, OrganizerDashboard deduplicates it
        const cachedWithDuplicatePlayoffRounds: Tournament = {
          ...normalized,
          playoffRounds: normalized.rounds,
        };
        const liveFromCached = deriveOrganizerLiveMatches([cachedWithDuplicatePlayoffRounds]);
        assert.strictEqual(liveFromCached.length, 2, "Defensive deduplication must prevent stale cached playoffRounds from doubling Live Matches");
      },
    },
    {
      name: "Single Elimination, Swiss and Round Robin matches normalize without playoffRounds duplication and appear once",
      fn: () => {
        const baseRegistrations = [
          makeRawRegistration("p1", "Alpha"),
          makeRawRegistration("p2", "Bravo"),
          makeRawRegistration("p3", "Charlie"),
          makeRawRegistration("p4", "Delta"),
        ];

        for (const fmt of ["SINGLE_ELIMINATION", "SWISS", "ROUND_ROBIN"] as const) {
          const raw = {
            id: `tourney-${fmt.toLowerCase()}`,
            name: `${fmt} Cup`,
            format: fmt,
            status: "LIVE",
            gameTitle: "Rocket League",
            registrations: baseRegistrations,
            bracket: {
              id: `bracket-${fmt.toLowerCase()}`,
              matches: [
                {
                  id: `${fmt}-m1`,
                  round: 1,
                  matchNumber: 1,
                  status: "LIVE",
                  playerOneRegistrationId: "p1",
                  playerTwoRegistrationId: "p2",
                },
                {
                  id: `${fmt}-m2`,
                  round: 1,
                  matchNumber: 2,
                  status: "READY",
                  playerOneRegistrationId: "p3",
                  playerTwoRegistrationId: "p4",
                },
              ],
            },
          };

          const normalized = normalizeTournamentDto(raw);
          assert.deepStrictEqual(normalized.playoffRounds, [], `${fmt} must not populate playoffRounds from primary bracket`);
          assert.strictEqual(normalized.rounds.flatMap((r) => r.matches).length, 2);

          const live = deriveOrganizerLiveMatches([normalized]);
          assert.deepStrictEqual(
            live.map((entry) => entry.match.id),
            [`${fmt}-m1`, `${fmt}-m2`]
          );
        }
      },
    },
    {
      name: "Group Stage + Playoffs preserves both group and playoff stages without double-counting Group A",
      fn: () => {
        const rawGroupPlayoffs = {
          id: "gs-po-1",
          name: "Championship Series",
          format: "GROUP_STAGE_PLAYOFFS",
          status: "LIVE",
          gameTitle: "Valorant",
          registrations: [
            makeRawRegistration("g1p1", "Team A1"),
            makeRawRegistration("g1p2", "Team A2"),
            makeRawRegistration("g2p1", "Team B1"),
            makeRawRegistration("g2p2", "Team B2"),
          ],
          groups: [
            {
              id: "grp-a",
              name: "Group A",
              participants: [{ registrationId: "g1p1" }, { registrationId: "g1p2" }],
            },
            {
              id: "grp-b",
              name: "Group B",
              participants: [{ registrationId: "g2p1" }, { registrationId: "g2p2" }],
            },
          ],
          bracket: {
            id: "gs-po-bracket",
            matches: [
              {
                id: "grp-a-m1",
                groupId: "grp-a",
                round: 1,
                matchNumber: 1,
                status: "READY",
                playerOneRegistrationId: "g1p1",
                playerTwoRegistrationId: "g1p2",
              },
              {
                id: "grp-b-m1",
                groupId: "grp-b",
                round: 1,
                matchNumber: 1,
                status: "READY",
                playerOneRegistrationId: "g2p1",
                playerTwoRegistrationId: "g2p2",
              },
              {
                id: "po-m1",
                round: 1,
                matchNumber: 1,
                status: "LIVE",
                playerOneRegistrationId: "g1p1",
                playerTwoRegistrationId: "g2p2",
              },
            ],
          },
        };

        const normalized = normalizeTournamentDto(rawGroupPlayoffs);
        assert.strictEqual(normalized.groups?.length, 2, "Both groups must be preserved");
        assert.strictEqual(normalized.groups?.[0].rounds.flatMap((r) => r.matches).length, 1);
        assert.strictEqual(normalized.groups?.[1].rounds.flatMap((r) => r.matches).length, 1);
        assert.strictEqual(normalized.playoffRounds?.flatMap((r) => r.matches).length, 1, "Playoff match must be mapped to playoffRounds");
        assert.strictEqual(normalized.playoffRounds?.[0].matches[0].id, "po-m1");

        // Group A matches are referenced in both normalized.rounds and groups[0].rounds; deduplication ensures count is 3, not 4
        const live = deriveOrganizerLiveMatches([normalized]);
        assert.deepStrictEqual(
          live.map((entry) => entry.match.id),
          ["po-m1", "grp-a-m1", "grp-b-m1"]
        );
      },
    },
    {
      name: "Multi-stage tournaments preserve Stage 1 and Stage 2 matches without duplicating Stage 1 or losing Stage 2",
      fn: () => {
        const regs = [
          makeRawRegistration("m1", "Squid"),
          makeRawRegistration("m2", "Viper"),
          makeRawRegistration("m3", "Apex"),
          makeRawRegistration("m4", "Nova"),
        ];

        // Case A: Stage 1 (SWISS) active, Stage 2 (SINGLE_ELIMINATION) not yet started
        const rawStage1MissingId = {
          id: "ms-1",
          name: "Multi-Stage Swiss Cup",
          format: "MULTI_STAGE",
          status: "LIVE",
          gameTitle: "Chess",
          currentStageId: "st-1",
          registrations: regs,
          stages: [
            { id: "st-1", name: "Swiss Qualifiers", order: 1, format: "SWISS", status: "LIVE" },
            { id: "st-2", name: "Top Cut", order: 2, format: "SINGLE_ELIMINATION", status: "SETUP" },
          ],
          bracket: {
            id: "ms-b1",
            matches: [
              {
                id: "swiss-m1",
                round: 1,
                matchNumber: 1,
                status: "LIVE",
                playerOneRegistrationId: "m1",
                playerTwoRegistrationId: "m2",
              },
            ],
          },
        };

        const normStage1NoId = normalizeTournamentDto(rawStage1MissingId);
        assert.deepStrictEqual(normStage1NoId.playoffRounds, [], "Stage 1 SWISS bracket without stageId must not be copied into playoffRounds");
        assert.strictEqual(normStage1NoId.rounds.flatMap((r) => r.matches).length, 1);

        const rawStage1Only = {
          ...rawStage1MissingId,
          bracket: {
            ...rawStage1MissingId.bracket,
            stageId: "st-1",
          },
        };

        const normStage1 = normalizeTournamentDto(rawStage1Only);
        assert.deepStrictEqual(normStage1.playoffRounds, [], "Stage 1 SWISS bracket must not be copied into playoffRounds");
        assert.strictEqual(normStage1.stages?.[0].rounds.flatMap((r) => r.matches).length, 1);
        assert.deepStrictEqual(
          deriveOrganizerLiveMatches([normStage1]).map((e) => e.match.id),
          ["swiss-m1"]
        );

        // Case B: Stage 2 active with both stage brackets present
        const rawStage2Active = {
          ...rawStage1Only,
          currentStageId: "st-2",
          stages: [
            { id: "st-1", name: "Swiss Qualifiers", order: 1, format: "SWISS", status: "COMPLETED" },
            { id: "st-2", name: "Top Cut", order: 2, format: "SINGLE_ELIMINATION", status: "LIVE" },
          ],
          brackets: [
            {
              id: "ms-b1",
              stageId: "st-1",
              matches: [
                {
                  id: "swiss-m1",
                  round: 1,
                  matchNumber: 1,
                  status: "COMPLETED",
                  playerOneRegistrationId: "m1",
                  playerTwoRegistrationId: "m2",
                  playerOneScore: 1,
                  playerTwoScore: 0,
                  winnerRegistrationId: "m1",
                },
              ],
            },
            {
              id: "ms-b2",
              stageId: "st-2",
              matches: [
                {
                  id: "topcut-m1",
                  round: 1,
                  matchNumber: 1,
                  status: "READY",
                  playerOneRegistrationId: "m1",
                  playerTwoRegistrationId: "m4",
                },
              ],
            },
          ],
          bracket: {
            id: "ms-b1",
            stageId: "st-1",
            matches: [
              {
                id: "swiss-m1",
                round: 1,
                matchNumber: 1,
                status: "COMPLETED",
                playerOneRegistrationId: "m1",
                playerTwoRegistrationId: "m2",
                playerOneScore: 1,
                playerTwoScore: 0,
                winnerRegistrationId: "m1",
              },
            ],
          },
        };

        const normStage2 = normalizeTournamentDto(rawStage2Active);
        assert.strictEqual(normStage2.stages?.[0].rounds.flatMap((r) => r.matches)[0]?.id, "swiss-m1");
        assert.strictEqual(normStage2.stages?.[1].rounds.flatMap((r) => r.matches)[0]?.id, "topcut-m1");
        assert.strictEqual(normStage2.playoffRounds?.flatMap((r) => r.matches)[0]?.id, "topcut-m1");

        // Stage 2 matches appear in both active rounds and playoffRounds, so Live Matches must still yield topcut-m1 only once
        const stage2Live = deriveOrganizerLiveMatches([normStage2]);
        assert.deepStrictEqual(
          stage2Live.map((e) => e.match.id),
          ["topcut-m1"]
        );
      },
    },
    {
      name: "Matches with different IDs remain separate (including same pairings or colliding local IDs across tournaments)",
      fn: () => {
        const makeMatch = (id: string, playerAName: string, playerBName: string): Match => ({
          id,
          matchId: id,
          roundNumber: 1,
          roundName: "Winners Semifinals",
          matchIndex: 0,
          playerAId: "a",
          playerAName,
          playerBId: "b",
          playerBName,
          scoreA: 0,
          scoreB: 0,
          status: MatchStatus.READY,
        });

        const t1: Tournament = {
          id: "tourney-local-1",
          name: "Local DE 1",
          game: "Valorant",
          format: TournamentFormat.DOUBLE_ELIMINATION,
          type: "Team",
          maxParticipants: 4,
          isRegistrationOpen: false,
          startDate: "2026-12-01",
          description: "Local 1",
          status: TournamentStatus.LIVE,
          organizerName: "Org",
          announcements: [],
          participants: [],
          rounds: [
            {
              roundNumber: 1,
              name: "Winners Semifinals",
              matches: [
                makeMatch("WB-R1-M1", "Team 5", "Team 4"),
                makeMatch("WB-R1-M2", "Team 5", "Team 4"), // Distinct ID with same pairing (e.g. reset / rematch)
              ],
            },
          ],
        };

        const t2: Tournament = {
          ...t1,
          id: "tourney-local-2",
          name: "Local DE 2",
          rounds: [
            {
              roundNumber: 1,
              name: "Winners Semifinals",
              matches: [makeMatch("WB-R1-M1", "Team 7", "Team 3")], // Same local match ID in a different tournament
            },
          ],
        };

        const live = deriveOrganizerLiveMatches([t1, t2]);
        assert.strictEqual(live.length, 3, "Distinct match IDs within a tournament and across separate tournaments must all remain separate");
        assert.deepStrictEqual(
          live.map((e) => `${e.tournament.id}:${e.match.id}`),
          [
            "tourney-local-1:WB-R1-M1",
            "tourney-local-1:WB-R1-M2",
            "tourney-local-2:WB-R1-M1",
          ]
        );
      },
    },
    {
      name: "Offline/local generated Single and Double Elimination tournaments preserve all matches accurately",
      fn: () => {
        const players = [
          makeParticipant("p1", "P1"),
          makeParticipant("p2", "P2"),
          makeParticipant("p3", "P3"),
          makeParticipant("p4", "P4"),
        ];

        const deRounds = generateDoubleElimination(players);
        const seRounds = generateSingleElimination(players);

        const localDe: Tournament = {
          id: "tourney-local-de-99",
          name: "Offline DE",
          game: "Tekken 8",
          format: TournamentFormat.DOUBLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 4,
          isRegistrationOpen: false,
          startDate: "2026-12-01",
          description: "Offline DE",
          status: TournamentStatus.LIVE,
          organizerName: "Org",
          announcements: [],
          participants: players,
          rounds: deRounds,
          isMock: true,
        };

        const localSe: Tournament = {
          ...localDe,
          id: "tourney-local-se-99",
          name: "Offline SE",
          format: TournamentFormat.SINGLE_ELIMINATION,
          rounds: seRounds,
        };

        const expectedDeTotal = deRounds.reduce((sum, r) => sum + r.matches.length, 0);
        const expectedSeTotal = seRounds.reduce((sum, r) => sum + r.matches.length, 0);

        assert.strictEqual(collectUniqueTournamentMatchEntries(localDe).length, expectedDeTotal);
        assert.strictEqual(collectUniqueTournamentMatchEntries(localSe).length, expectedSeTotal);

        const liveDe = deriveOrganizerLiveMatches([localDe]);
        const liveSe = deriveOrganizerLiveMatches([localSe]);
        assert.strictEqual(liveDe.length, 2, "4-team DE Round 1 has 2 active WB pairings");
        assert.strictEqual(liveSe.length, 2, "4-team SE Round 1 has 2 active pairings");
      },
    },
  ],
};
