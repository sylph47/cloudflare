/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { TestSuite } from "./types";
import {
  getOfficialFixtureBuckets,
  filterOfficialInvitations,
  getOfficialWorkload,
  isTournamentClosed,
} from "../utils/officialAssignments";
import {
  Match,
  MatchStatus,
  Tournament,
  TournamentFormat,
  TournamentStatus,
} from "../types";

const makeMatch = (overrides: Partial<Match>): Match => ({
  id: "match-1",
  roundNumber: 1,
  roundName: "Round 1",
  matchIndex: 0,
  playerAId: "player-a",
  playerBId: "player-b",
  playerAName: "Alpha",
  playerBName: "Bravo",
  status: MatchStatus.READY,
  referee: "Ref Casey",
  refereeId: "ref-casey",
  ...overrides,
});

const makeTournament = (overrides: Partial<Tournament> = {}): Tournament => ({
  id: "tourney-1",
  name: "Test Championship",
  description: "Test",
  organizerName: "Org",
  type: "Individual",
  game: "Valorant",
  format: TournamentFormat.SINGLE_ELIMINATION,
  status: TournamentStatus.LIVE,
  ownerId: "org-1",
  staff: [],
  participants: [],
  maxParticipants: 8,
  isRegistrationOpen: false,
  rounds: [],
  announcements: [],
  startDate: "2026-01-01",
  ...overrides,
});

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

export const refereeCompletedWorkOrdersTests: TestSuite = {
  name: "Referee Work Orders After Tournament Completion Suite",
  tests: [
    {
      name: "Case 1: Ongoing tournament exposes pending/ready/live referee work orders normally",
      fn: () => {
        const liveMatch = makeMatch({ id: "m-live", status: MatchStatus.LIVE });
        const readyMatch = makeMatch({ id: "m-ready", status: MatchStatus.READY });
        const completedMatch = makeMatch({
          id: "m-done",
          status: MatchStatus.COMPLETED,
          scoreA: 2,
          scoreB: 1,
          winnerAOrB: "A",
        });

        const ongoingTourney = makeTournament({
          id: "t-live",
          status: TournamentStatus.LIVE,
          rounds: [{ roundNumber: 1, name: "Round 1", matches: [liveMatch, readyMatch, completedMatch] }],
        });

        const buckets = getOfficialFixtureBuckets([ongoingTourney]);
        assert(buckets.activeFixtures.length === 2, `Expected 2 active fixtures, got ${buckets.activeFixtures.length}`);
        assert(buckets.liveCount === 1, `Expected liveCount 1, got ${buckets.liveCount}`);
        assert(buckets.readyCount === 1, `Expected readyCount 1, got ${buckets.readyCount}`);
        assert(buckets.completedFixtures.length === 1, `Expected 1 completed fixture, got ${buckets.completedFixtures.length}`);

        const workload = getOfficialWorkload("Ref Casey", ongoingTourney);
        assert(workload.currentMatch?.id === "m-live", "Expected currentMatch to be m-live");
        assert(workload.nextMatch?.id === "m-ready", "Expected nextMatch to be m-ready");
        assert(workload.remainingMatchesCount === 1, "Expected 1 remaining match");
        assert(workload.completedMatchesCount === 1, "Expected 1 completed match");

        const futureExpiry = new Date(Date.now() + 86400000).toISOString();
        const invites = filterOfficialInvitations(
          [
            {
              id: "inv-live",
              tournamentId: "t-live",
              tournamentStatus: "LIVE",
              status: "PENDING",
              expiresAt: futureExpiry,
            },
          ],
          [ongoingTourney]
        );
        assert(invites.length === 1, "Pending invitation for ongoing tournament must remain visible");
      },
    },
    {
      name: "Case 2: Completed or archived tournament hides stale active/pending referee work orders and pending invitations",
      fn: () => {
        const staleLive = makeMatch({ id: "m-stale-live", status: MatchStatus.LIVE });
        const staleReady = makeMatch({ id: "m-stale-ready", status: MatchStatus.READY });
        const staleScheduled = makeMatch({ id: "m-stale-sched", status: MatchStatus.SCHEDULED });

        const completedTourney = makeTournament({
          id: "t-completed",
          status: TournamentStatus.COMPLETED,
          rounds: [{ roundNumber: 1, name: "Round 1", matches: [staleLive, staleReady] }],
          playoffRounds: [{ roundNumber: 2, name: "Finals", matches: [staleScheduled] }],
        });

        const archivedTourney = makeTournament({
          id: "t-archived",
          status: TournamentStatus.LIVE,
          isArchived: true,
          groups: [
            {
              id: "g-1",
              name: "Group A",
              participantIds: [],
              rounds: [{ roundNumber: 1, name: "Group Round 1", matches: [makeMatch({ id: "m-arch-ready", status: MatchStatus.READY })] }],
            },
          ],
        });

        assert(isTournamentClosed(completedTourney), "Completed tournament must be detected as closed");
        assert(isTournamentClosed(archivedTourney), "Archived tournament must be detected as closed");

        const buckets = getOfficialFixtureBuckets([completedTourney, archivedTourney]);
        assert(buckets.activeFixtures.length === 0, `Expected 0 active fixtures for closed tournaments, got ${buckets.activeFixtures.length}`);
        assert(buckets.liveCount === 0, `Expected liveCount 0, got ${buckets.liveCount}`);
        assert(buckets.readyCount === 0, `Expected readyCount 0, got ${buckets.readyCount}`);

        const workload = getOfficialWorkload("Ref Casey", completedTourney);
        assert(workload.currentMatch === null, "Completed tournament must have null currentMatch");
        assert(workload.nextMatch === null, "Completed tournament must have null nextMatch");
        assert(workload.remainingMatchesCount === 0, "Completed tournament must have 0 remainingMatchesCount");
        assert(workload.workloadLevel === "Low", `Expected Low workload level, got ${workload.workloadLevel}`);

        const futureExpiry = new Date(Date.now() + 86400000).toISOString();
        const filteredInvites = filterOfficialInvitations(
          [
            {
              id: "inv-pending-closed-by-status",
              tournamentId: "t-unknown",
              tournamentStatus: "COMPLETED",
              status: "PENDING",
              expiresAt: futureExpiry,
            },
            {
              id: "inv-pending-closed-by-state",
              tournamentId: "t-archived",
              tournamentStatus: "LIVE",
              status: "PENDING",
              expiresAt: futureExpiry,
            },
          ],
          [completedTourney, archivedTourney]
        );
        assert(filteredInvites.length === 0, `Expected 0 pending invitations for closed tournaments, got ${filteredInvites.length}`);
      },
    },
    {
      name: "Case 3: Completed tournament preserves historical completed match records and ACCEPTED invitations",
      fn: () => {
        const completedMatch = makeMatch({
          id: "m-hist-1",
          status: MatchStatus.COMPLETED,
          scoreA: 2,
          scoreB: 0,
          winnerAOrB: "A",
        });
        const stalePending = makeMatch({
          id: "m-stale-2",
          status: MatchStatus.READY,
        });

        const completedTourney = makeTournament({
          id: "t-completed-hist",
          status: TournamentStatus.COMPLETED,
          rounds: [{ roundNumber: 1, name: "Finals", matches: [completedMatch, stalePending] }],
        });

        const buckets = getOfficialFixtureBuckets([completedTourney]);
        assert(buckets.activeFixtures.length === 0, "No active work orders may remain");
        assert(buckets.completedFixtures.length === 1, "Historical completed match must be preserved");
        assert(buckets.completedFixtures[0].match.id === "m-hist-1", "Expected m-hist-1 in completedFixtures");
        assert(buckets.completedCount === 1, "Expected completedCount 1");

        const workload = getOfficialWorkload("Ref Casey", completedTourney);
        assert(workload.completedMatchesCount === 1, "Historical completedMatchesCount must remain 1");
        assert(workload.remainingMatchesCount === 0, "Remaining matches must be 0");

        const futureExpiry = new Date(Date.now() + 86400000).toISOString();
        const invites = filterOfficialInvitations(
          [
            {
              id: "inv-accepted-hist",
              tournamentId: "t-completed-hist",
              tournamentStatus: "COMPLETED",
              status: "ACCEPTED",
              expiresAt: futureExpiry,
            },
            {
              id: "inv-pending-stale",
              tournamentId: "t-completed-hist",
              tournamentStatus: "COMPLETED",
              status: "PENDING",
              expiresAt: futureExpiry,
            },
          ],
          [completedTourney]
        );
        assert(invites.length === 1 && invites[0].id === "inv-accepted-hist", "Only ACCEPTED historical invitation should remain");
      },
    },
    {
      name: "Case 4: Tournament completion status changing while open immediately clears active work orders while keeping history",
      fn: () => {
        const matchDone = makeMatch({ id: "m-1", status: MatchStatus.COMPLETED, scoreA: 1, scoreB: 0, winnerAOrB: "A" });
        const matchReady = makeMatch({ id: "m-2", status: MatchStatus.READY });

        const openTourney = makeTournament({
          id: "t-transition",
          status: TournamentStatus.LIVE,
          rounds: [{ roundNumber: 1, name: "Round 1", matches: [matchDone, matchReady] }],
        });

        const futureExpiry = new Date(Date.now() + 86400000).toISOString();
        const invitationsFromBackendSnapshot = [
          {
            id: "inv-pending-live",
            tournamentId: "t-transition",
            tournamentStatus: "LIVE", // Stale invitation DTO before re-fetch
            status: "PENDING",
            expiresAt: futureExpiry,
          },
        ];

        // While LIVE
        const beforeBuckets = getOfficialFixtureBuckets([openTourney]);
        const beforeInvites = filterOfficialInvitations(invitationsFromBackendSnapshot, [openTourney]);
        assert(beforeBuckets.activeFixtures.length === 1, "Before completion: 1 active work order");
        assert(beforeInvites.length === 1, "Before completion: 1 pending invitation");

        // Tournament completes while app is open
        const transitionedTourney: Tournament = {
          ...openTourney,
          status: TournamentStatus.COMPLETED,
        };

        const afterBuckets = getOfficialFixtureBuckets([transitionedTourney]);
        const afterInvites = filterOfficialInvitations(invitationsFromBackendSnapshot, [transitionedTourney]);
        const afterWorkload = getOfficialWorkload("Ref Casey", transitionedTourney);

        assert(afterBuckets.activeFixtures.length === 0, "After completion: active work orders must clear immediately");
        assert(afterBuckets.completedFixtures.length === 1, "After completion: completed match history must remain");
        assert(afterInvites.length === 0, "After completion: pending invitation must clear immediately even if invite snapshot still says LIVE");
        assert(afterWorkload.remainingMatchesCount === 0, "After completion: remainingMatchesCount must drop to 0");
        assert(afterWorkload.completedMatchesCount === 1, "After completion: completedMatchesCount must stay 1");
      },
    },
  ],
};
