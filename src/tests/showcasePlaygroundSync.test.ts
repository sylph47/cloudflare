/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import assert from "node:assert";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TestSuite } from "./types";
import {
  getShowcaseState,
  getPlaygroundEnabled,
  setPlaygroundEnabled,
  clearAllDemoCaches,
  isShowcaseModeActive,
  isBackendTournament,
  isShowcaseReadOnlyBlocked,
  hasTournamentOrganizerAccess,
} from "../demo/showcaseManager";
import { demoOrganizerProfile } from "../demo/demoProfiles";
import { demoAlexJohnson } from "../demo/demoPlayers";
import { MatchStatus, Tournament, TournamentFormat, TournamentStatus, UserProfile, UserRole } from "../types";
import * as permissions from "../utils/permissionService";
import { ShowcaseBanner } from "../components/ShowcaseBanner";
import { MatchDetailsModal } from "../components/MatchDetailsModal";
import { MatchScoreSubmissionsReview } from "../components/MatchScoreSubmissionsReview";
import { matchService } from "../services/api/match.service";
import { officialService } from "../services/api/official.service";
import "../services/api/auth.service";

function withMockBrowserEnv<T>(
  opts: {
    pathname?: string;
    playground?: boolean;
    showcaseExperience?: string | null;
    authToken?: string | null;
  },
  fn: (env: {
    dispatchedEvents: Array<{ type: string; detail: any }>;
    alerts: string[];
    dispatchWindowEvent: (type: string, detail?: any) => void;
  }) => T
): T {
  const prevWindow = (globalThis as any).window;
  const prevSessionStorage = (globalThis as any).sessionStorage;
  const prevLocalStorage = (globalThis as any).localStorage;
  const prevCustomEvent = (globalThis as any).CustomEvent;
  const prevAlert = (globalThis as any).alert;

  const sessionMap = new Map<string, string>();
  if (opts.playground !== undefined) {
    sessionMap.set("bc_showcase_playground", String(opts.playground));
  }
  if (opts.showcaseExperience) {
    sessionMap.set("bc_showcase_experience", opts.showcaseExperience);
  }

  const localMap = new Map<string, string>();
  if (opts.authToken) {
    localMap.set("bracktrac_access_token", opts.authToken);
    localMap.set("bracket_champ_auth_token", opts.authToken);
  }

  const listeners = new Map<string, Set<(e: any) => void>>();
  const dispatchedEvents: Array<{ type: string; detail: any }> = [];
  const alerts: string[] = [];

  const mockSessionStorage = {
    getItem: (k: string) => (sessionMap.has(k) ? sessionMap.get(k)! : null),
    setItem: (k: string, v: string) => {
      sessionMap.set(k, String(v));
    },
    removeItem: (k: string) => {
      sessionMap.delete(k);
    },
    clear: () => sessionMap.clear(),
  };

  const mockLocalStorage = {
    getItem: (k: string) => (localMap.has(k) ? localMap.get(k)! : null),
    setItem: (k: string, v: string) => {
      localMap.set(k, String(v));
    },
    removeItem: (k: string) => {
      localMap.delete(k);
    },
    clear: () => localMap.clear(),
  };

  class MockCustomEvent {
    type: string;
    detail: any;
    constructor(type: string, init?: { detail?: any }) {
      this.type = type;
      this.detail = init?.detail;
    }
  }

  const dispatchWindowEvent = (evtOrType: any, detail?: any) => {
    const evt = typeof evtOrType === "string" ? new MockCustomEvent(evtOrType, { detail }) : evtOrType;
    dispatchedEvents.push({ type: evt.type, detail: evt.detail });
    const set = listeners.get(evt.type);
    if (set) {
      set.forEach((cb) => cb(evt));
    }
    return true;
  };

  const mockWindow: any = {
    location: {
      pathname: opts.pathname ?? "/",
      search: "",
      hash: "",
    },
    sessionStorage: mockSessionStorage,
    localStorage: mockLocalStorage,
    dispatchEvent: dispatchWindowEvent,
    addEventListener: (type: string, cb: (e: any) => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(cb);
    },
    removeEventListener: (type: string, cb: (e: any) => void) => {
      listeners.get(type)?.delete(cb);
    },
  };

  (globalThis as any).window = mockWindow;
  (globalThis as any).sessionStorage = mockSessionStorage;
  (globalThis as any).localStorage = mockLocalStorage;
  (globalThis as any).CustomEvent = MockCustomEvent;
  (globalThis as any).alert = (msg: string) => {
    alerts.push(String(msg));
  };

  try {
    return fn({ dispatchedEvents, alerts, dispatchWindowEvent });
  } finally {
    if (prevWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = prevWindow;

    if (prevSessionStorage === undefined) delete (globalThis as any).sessionStorage;
    else (globalThis as any).sessionStorage = prevSessionStorage;

    if (prevLocalStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = prevLocalStorage;

    if (prevCustomEvent === undefined) delete (globalThis as any).CustomEvent;
    else (globalThis as any).CustomEvent = prevCustomEvent;

    if (prevAlert === undefined) delete (globalThis as any).alert;
    else (globalThis as any).alert = prevAlert;
  }
}

/**
 * Mirrors App.tsx verifyActionAllowed + local demo match score submission flow
 * reading getPlaygroundEnabled() dynamically at action time (never a stale closure).
 */
function createShowcaseAwareMatchSubmitter(deps: {
  getCurrentUser: () => UserProfile | null;
  getTournament: () => Tournament;
  onUpdateTournament: (next: Tournament) => void;
}) {
  const verifyActionAllowed = (actionName: string): boolean => {
    const user = deps.getCurrentUser();
    const tourney = deps.getTournament();
    if (isShowcaseModeActive(user, tourney) && !getPlaygroundEnabled()) {
      alert(
        `Action Blocked: Showcase is in Read-Only mode. To perform "${actionName}" (create/delete tournaments, generate brackets, or submit scores), please toggle "Playground Mode" to "ON" in the top banner!`
      );
      return false;
    }
    return true;
  };

  return (matchId: string, scoreA: number, scoreB: number, winnerAOrB: "A" | "B" | "draw"): boolean => {
    if (!verifyActionAllowed("submit match score")) {
      return false;
    }

    const user = deps.getCurrentUser();
    const tourney = deps.getTournament();
    const targetMatch = tourney.rounds?.flatMap((r) => r.matches).find((m) => m.id === matchId);
    assert(targetMatch, `Match ${matchId} must exist in tournament ${tourney.id}`);

    const canScore =
      permissions.canReportScoreForMatch(user?.id, targetMatch, tourney, user) &&
      (targetMatch.status !== MatchStatus.COMPLETED || permissions.canUndoScore(user?.id, tourney));

    if (!canScore) {
      return false;
    }

    const updatedRounds = (tourney.rounds || []).map((r) => ({
      ...r,
      matches: r.matches.map((m) =>
        m.id === matchId
          ? {
              ...m,
              scoreA,
              scoreB,
              winnerAOrB,
              status: MatchStatus.COMPLETED,
              winnerId: winnerAOrB === "A" ? m.playerAId : winnerAOrB === "B" ? m.playerBId : undefined,
            }
          : m
      ),
    }));

    deps.onUpdateTournament({ ...tourney, rounds: updatedRounds });
    return true;
  };
}

export const showcasePlaygroundSyncTests: TestSuite = {
  name: "Showcase Playground Mode Sync & Match Submit Verification",
  tests: [
    {
      name: "Regression: clearAllDemoCaches notifies listeners and MatchDetailsModal/MatchScoreSubmissionsReview make zero unauthenticated API calls for demo tournaments",
      fn: () => {
        withMockBrowserEnv(
          { pathname: "/showcase/organizer", playground: true, showcaseExperience: "organizer" },
          ({ dispatchedEvents, dispatchWindowEvent }) => {
            const state = getShowcaseState("organizer");
            const marcus = state.currentUser!;
            const doubleTourney = state.tournaments.find((t) => t.id === "demo-t-2-double")!;
            const readyMatch = doubleTourney.rounds[1].matches[0];

            // Verify MatchDetailsModal + MatchScoreSubmissionsReview can render in Showcase Mode without triggering API calls
            const origGetSubmissions = matchService.getMatchSubmissions;
            const origGetOfficials = officialService.getTournamentOfficials;
            let submissionsCalls = 0;
            let officialsCalls = 0;

            matchService.getMatchSubmissions = async () => {
              submissionsCalls++;
              return [];
            };
            officialService.getTournamentOfficials = async () => {
              officialsCalls++;
              return [];
            };

            try {
              const modalHtml = renderToStaticMarkup(
                React.createElement(MatchDetailsModal, {
                  match: readyMatch,
                  tournament: doubleTourney,
                  tournamentId: doubleTourney.id,
                  game: doubleTourney.game,
                  isOrganizer: true,
                  canEdit: true,
                  currentUser: marcus,
                  onClose: () => {},
                  onSubmit: () => {},
                })
              );

              assert(modalHtml.includes("Submit Result"), "Organizer Marcus must see Submit Result CTA in MatchDetailsModal");
              assert.strictEqual(submissionsCalls, 0, "Demo MatchDetailsModal must not call matchService.getMatchSubmissions");
              assert.strictEqual(officialsCalls, 0, "Demo MatchDetailsModal must not call officialService.getTournamentOfficials");

              const reviewHtml = renderToStaticMarkup(
                React.createElement(MatchScoreSubmissionsReview, {
                  matchId: readyMatch.id,
                  match: readyMatch,
                  tournament: doubleTourney,
                  isOrganizer: true,
                  currentUser: marcus,
                })
              );
              assert.strictEqual(reviewHtml, "", "No backend submission review panel should render or fetch in Showcase Mode");
              assert.strictEqual(submissionsCalls, 0);
            } finally {
              matchService.getMatchSubmissions = origGetSubmissions;
              officialService.getTournamentOfficials = origGetOfficials;
            }

            // Simulate a stray 401 unauthorized event while in Showcase Mode: Playground ON must remain intact!
            dispatchWindowEvent("bracktrac:unauthorized", { statusCode: 401 });
            assert.strictEqual(
              getPlaygroundEnabled(),
              true,
              "Stray 401 while in Showcase Mode must not clear Playground ON"
            );

            // When clearAllDemoCaches is legitimately invoked (e.g. exiting showcase or logging in),
            // both sessionStorage AND bc-playground-toggle event must stay synchronized to false.
            clearAllDemoCaches();
            assert.strictEqual(getPlaygroundEnabled(), false);
            assert(
              dispatchedEvents.some((e) => e.type === "bc-playground-toggle" && e.detail === false),
              "clearAllDemoCaches must dispatch bc-playground-toggle=false so ShowcaseBanner cannot show stale ON"
            );
          }
        );
      },
    },
    {
      name: "Case 1: Organizer Marcus with Playground ON can submit demo match result and update local tournament",
      fn: () => {
        withMockBrowserEnv(
          { pathname: "/showcase/organizer", playground: true, showcaseExperience: "organizer" },
          ({ alerts }) => {
            const state = getShowcaseState("organizer");
            const marcus = state.currentUser!;
            let activeTourney = state.tournaments.find((t) => t.id === "demo-t-2-double")!;
            const matchToScore = activeTourney.rounds[1].matches[0];

            assert.strictEqual(getPlaygroundEnabled(), true);
            assert.strictEqual(isShowcaseReadOnlyBlocked(marcus, activeTourney), false);
            assert.strictEqual(isBackendTournament(activeTourney, marcus), false);

            const bannerHtml = renderToStaticMarkup(
              React.createElement(ShowcaseBanner, {
                experience: "organizer",
                playgroundEnabled: getPlaygroundEnabled(),
                onExit: () => {},
                onReset: () => {},
                onChangeExperience: () => {},
              })
            );
            assert(bannerHtml.includes("ON"), "Banner must display Playground ON");

            const submitMatch = createShowcaseAwareMatchSubmitter({
              getCurrentUser: () => marcus,
              getTournament: () => activeTourney,
              onUpdateTournament: (next) => {
                activeTourney = next;
              },
            });

            const submitted = submitMatch(matchToScore.id, 3, 1, "A");
            assert.strictEqual(submitted, true, "Match submission must succeed when Playground is ON");
            assert.strictEqual(alerts.length, 0, "No read-only alert may appear when Playground is ON");

            const updatedMatch = activeTourney.rounds[1].matches.find((m) => m.id === matchToScore.id)!;
            assert.strictEqual(updatedMatch.status, MatchStatus.COMPLETED);
            assert.strictEqual(updatedMatch.scoreA, 3);
            assert.strictEqual(updatedMatch.scoreB, 1);
            assert.strictEqual(updatedMatch.winnerId, matchToScore.playerAId);
          }
        );
      },
    },
    {
      name: "Case 2: Organizer Marcus with Playground OFF is blocked with Read-Only warning",
      fn: () => {
        withMockBrowserEnv(
          { pathname: "/showcase/organizer", playground: false, showcaseExperience: "organizer" },
          ({ alerts }) => {
            const state = getShowcaseState("organizer");
            const marcus = state.currentUser!;
            let activeTourney = state.tournaments.find((t) => t.id === "demo-t-2-double")!;
            const matchToScore = activeTourney.rounds[1].matches[0];

            assert.strictEqual(getPlaygroundEnabled(), false);
            assert.strictEqual(isShowcaseReadOnlyBlocked(marcus, activeTourney), true);

            const submitMatch = createShowcaseAwareMatchSubmitter({
              getCurrentUser: () => marcus,
              getTournament: () => activeTourney,
              onUpdateTournament: (next) => {
                activeTourney = next;
              },
            });

            const submitted = submitMatch(matchToScore.id, 3, 1, "A");
            assert.strictEqual(submitted, false, "Match submission must be blocked when Playground is OFF");
            assert.strictEqual(alerts.length, 1);
            assert(alerts[0].includes("Showcase is in Read-Only mode"), "Existing read-only alert must be shown");

            const untouchedMatch = activeTourney.rounds[1].matches.find((m) => m.id === matchToScore.id)!;
            assert.strictEqual(untouchedMatch.status, MatchStatus.READY);
          }
        );
      },
    },
    {
      name: "Cases 3 & 4: Toggling OFF -> ON and ON -> OFF without reload immediately updates banner and submission guard",
      fn: () => {
        withMockBrowserEnv(
          { pathname: "/showcase/organizer", playground: false, showcaseExperience: "organizer" },
          ({ alerts }) => {
            const state = getShowcaseState("organizer");
            const marcus = state.currentUser!;
            let activeTourney = state.tournaments.find((t) => t.id === "demo-t-2-double")!;
            const firstMatch = activeTourney.rounds[1].matches[0];
            const secondMatch = activeTourney.rounds[1].matches[1];

            // Capture submit closure ONCE while Playground is initially OFF (mirrors initial render)
            const submitMatch = createShowcaseAwareMatchSubmitter({
              getCurrentUser: () => marcus,
              getTournament: () => activeTourney,
              onUpdateTournament: (next) => {
                activeTourney = next;
              },
            });

            // Toggle OFF -> ON without reload
            setPlaygroundEnabled(true);
            assert.strictEqual(getPlaygroundEnabled(), true);
            assert.strictEqual(isShowcaseReadOnlyBlocked(marcus, activeTourney), false);
            const onBannerHtml = renderToStaticMarkup(
              React.createElement(ShowcaseBanner, {
                experience: "organizer",
                onExit: () => {},
                onReset: () => {},
                onChangeExperience: () => {},
              })
            );
            assert(onBannerHtml.includes(">ON<"), "Banner must immediately reflect ON without reload");
            assert.strictEqual(
              submitMatch(firstMatch.id, 3, 2, "A"),
              true,
              "Submission must work immediately after toggling OFF -> ON using existing handler"
            );
            assert.strictEqual(alerts.length, 0);

            // Toggle ON -> OFF without reload
            setPlaygroundEnabled(false);
            assert.strictEqual(getPlaygroundEnabled(), false);
            assert.strictEqual(isShowcaseReadOnlyBlocked(marcus, activeTourney), true);
            const offBannerHtml = renderToStaticMarkup(
              React.createElement(ShowcaseBanner, {
                experience: "organizer",
                onExit: () => {},
                onReset: () => {},
                onChangeExperience: () => {},
              })
            );
            assert(offBannerHtml.includes(">OFF<"), "Banner must immediately reflect OFF without reload");
            assert.strictEqual(
              submitMatch(secondMatch.id, 3, 0, "A"),
              false,
              "Submission must be blocked immediately after toggling ON -> OFF using existing handler"
            );
            assert.strictEqual(alerts.length, 1);
            assert(alerts[0].includes("Read-Only mode"));
          }
        );
      },
    },
    {
      name: "Case 5: Player, Guest, and non-owner Organizer cannot score unowned/unassigned matches even with Playground ON",
      fn: () => {
        withMockBrowserEnv(
          { pathname: "/showcase/organizer", playground: true, showcaseExperience: "organizer" },
          () => {
            const state = getShowcaseState("organizer");
            const marcus = state.currentUser!;
            const doubleTourney = state.tournaments.find((t) => t.id === "demo-t-2-double")!;
            const readyMatch = doubleTourney.rounds[1].matches[0];

            // Player Alex
            assert.strictEqual(hasTournamentOrganizerAccess(demoAlexJohnson, doubleTourney, "player"), false);
            assert.strictEqual(
              permissions.canReportScoreForMatch(demoAlexJohnson.id, readyMatch, doubleTourney, demoAlexJohnson),
              false
            );
            const playerModalHtml = renderToStaticMarkup(
              React.createElement(MatchDetailsModal, {
                match: readyMatch,
                tournament: doubleTourney,
                tournamentId: doubleTourney.id,
                game: doubleTourney.game,
                isOrganizer: false,
                canEdit: false,
                currentUser: demoAlexJohnson,
                onClose: () => {},
                onSubmit: () => {},
              })
            );
            assert(!playerModalHtml.includes("Submit Result"), "Player must not see Submit Result button");

            // Guest Visitor
            assert.strictEqual(hasTournamentOrganizerAccess(null, doubleTourney, "guest"), false);
            assert.strictEqual(permissions.canReportScoreForMatch(undefined, readyMatch, doubleTourney, null), false);

            // Marcus on a tournament he does NOT own or staff
            const otherTourney: Tournament = {
              ...doubleTourney,
              id: "demo-t-other-org",
              ownerId: "external-org-999",
              organizerName: "External Host",
              staff: [],
            };
            assert.strictEqual(hasTournamentOrganizerAccess(marcus, otherTourney, "organizer"), false);
            assert.strictEqual(
              permissions.canReportScoreForMatch(marcus.id, readyMatch, otherTourney, marcus),
              false,
              "Playground ON must never grant Marcus scoring permission on an unowned tournament"
            );
          }
        );
      },
    },
    {
      name: "Case 6: Normal authenticated match scoring outside Showcase Mode remains unchanged and uses backend path",
      fn: () => {
        withMockBrowserEnv({ pathname: "/tournaments/real-123", authToken: "real-jwt" }, () => {
          const realOrg: UserProfile = {
            id: "real-org-1",
            name: "Real Organizer",
            username: "real_org",
            email: "org@real.gg",
            role: UserRole.ORGANIZER,
            wins: 0,
            losses: 0,
            tournamentsPlayedCount: 0,
            isMock: false,
          };
          const realTourney: Tournament = {
            id: "550e8400-e29b-41d4-a716-446655440000",
            name: "Real Pro League",
            game: "Valorant",
            format: TournamentFormat.SINGLE_ELIMINATION,
            type: "Team",
            description: "Real tournament",
            status: TournamentStatus.LIVE,
            maxParticipants: 8,
            isRegistrationOpen: false,
            startDate: "2026-09-01",
            ownerId: realOrg.id,
            organizerName: realOrg.name,
            participants: [],
            rounds: [
              {
                roundNumber: 1,
                name: "Finals",
                matches: [
                  {
                    id: "real-match-1",
                    playerAId: "team-a",
                    playerBId: "team-b",
                    playerAName: "Team A",
                    playerBName: "Team B",
                    status: MatchStatus.READY,
                    roundNumber: 1,
                    roundName: "Finals",
                    matchIndex: 0,
                  },
                ],
              },
            ],
            announcements: [],
          };

          assert.strictEqual(isShowcaseModeActive(realOrg, realTourney), false);
          assert.strictEqual(isShowcaseReadOnlyBlocked(realOrg, realTourney), false);
          assert.strictEqual(isBackendTournament(realTourney, realOrg), true);
          assert.strictEqual(hasTournamentOrganizerAccess(realOrg, realTourney, "organizer"), true);
          assert.strictEqual(
            permissions.canReportScoreForMatch(realOrg.id, realTourney.rounds[0].matches[0], realTourney, realOrg),
            true
          );
        });
      },
    },
  ],
};
