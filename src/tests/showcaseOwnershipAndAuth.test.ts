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
  setStoredShowcaseExperience,
  getStoredShowcaseExperience,
  isShowcaseModeActive,
  isBackendTournament,
  isShowcaseReadOnlyBlocked,
  hasTournamentOrganizerAccess,
} from "../demo/showcaseManager";
import { demoOrganizerProfile } from "../demo/demoProfiles";
import { demoAlexJohnson, demoPlayers } from "../demo/demoPlayers";
import { demoTeams } from "../demo/demoTeams";
import { Tournament, TournamentFormat, TournamentStatus, UserProfile, UserRole } from "../types";
import * as permissions from "../utils/permissionService";
import { TournamentDetails, getTournamentWorkspaceSections } from "../components/TournamentDetails";
import { PublicTournamentPage } from "../components/PublicTournamentPage";

/**
 * Lightweight browser-environment shim for deterministic Node/SSR testing of
 * showcase helpers and React component rendering. Restores prior globals cleanly.
 */
function withMockBrowserEnv<T>(
  opts: {
    pathname?: string;
    playground?: boolean;
    showcaseExperience?: string | null;
    authToken?: string | null;
  },
  fn: () => T
): T {
  const prevWindow = (globalThis as any).window;
  const prevSessionStorage = (globalThis as any).sessionStorage;
  const prevLocalStorage = (globalThis as any).localStorage;
  const prevCustomEvent = (globalThis as any).CustomEvent;

  const sessionMap = new Map<string, string>();
  if (opts.playground !== undefined) {
    sessionMap.set("bc_showcase_playground", String(opts.playground));
  }
  if (opts.showcaseExperience) {
    sessionMap.set("bc_showcase_experience", opts.showcaseExperience);
  }

  const localMap = new Map<string, string>();
  if (opts.authToken) {
    localMap.set("bracket_champ_auth_token", opts.authToken);
  }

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

  const mockWindow: any = {
    location: {
      pathname: opts.pathname ?? "/",
      search: "",
      hash: "",
    },
    sessionStorage: mockSessionStorage,
    localStorage: mockLocalStorage,
    dispatchEvent: () => true,
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  class MockCustomEvent {
    type: string;
    detail: any;
    constructor(type: string, init?: { detail?: any }) {
      this.type = type;
      this.detail = init?.detail;
    }
  }

  (globalThis as any).window = mockWindow;
  (globalThis as any).sessionStorage = mockSessionStorage;
  (globalThis as any).localStorage = mockLocalStorage;
  (globalThis as any).CustomEvent = MockCustomEvent;

  try {
    return fn();
  } finally {
    if (prevWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = prevWindow;

    if (prevSessionStorage === undefined) delete (globalThis as any).sessionStorage;
    else (globalThis as any).sessionStorage = prevSessionStorage;

    if (prevLocalStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = prevLocalStorage;

    if (prevCustomEvent === undefined) delete (globalThis as any).CustomEvent;
    else (globalThis as any).CustomEvent = prevCustomEvent;
  }
}

const noop = () => {};

function getApexLegendFixture(): Tournament {
  const showcaseState = getShowcaseState("organizer");
  const apex = showcaseState.tournaments.find((t) => t.id === "demo-t-7-br");
  assert(apex, "Seeded Apex Legends Showdown (demo-t-7-br) must exist in organizer showcase state");
  return apex;
}

export const showcaseOwnershipAndAuthTests: TestSuite = {
  name: "Showcase Ownership & Authorization Verification",
  tests: [
    {
      name: "Scenario 1: Showcase Organizer Marcus + Playground ON owns Apex Legends Showdown & sees organizer controls",
      fn: () => {
        withMockBrowserEnv(
          { pathname: "/showcase/organizer", playground: true, showcaseExperience: "organizer" },
          () => {
            const state = getShowcaseState("organizer");
            const marcus = state.currentUser!;
            const apex = getApexLegendFixture();

            assert.strictEqual(marcus.id, "demo-organizer-main");
            assert.strictEqual(marcus.isMock, true);
            assert.strictEqual(apex.ownerId, "demo-organizer-main");
            assert.strictEqual(apex.organizerName, "Marcus Aurelius");

            assert.strictEqual(isShowcaseModeActive(marcus, apex), true, "Showcase mode must stay active");
            assert.strictEqual(getPlaygroundEnabled(), true, "Playground ON must be reflected");
            assert.strictEqual(isShowcaseReadOnlyBlocked(marcus, apex), false, "Mutations must NOT be blocked when Playground is ON");
            assert.strictEqual(isBackendTournament(apex, marcus), false, "Demo tournament must run in memory without backend calls");
            assert.strictEqual(
              hasTournamentOrganizerAccess(marcus, apex, "organizer"),
              true,
              "Marcus must have organizer access on his owned tournament"
            );
            assert.strictEqual(permissions.canEditTournament(marcus.id, apex), true);
            assert.strictEqual(permissions.canDeleteTournament(marcus.id, apex), true);
            assert.strictEqual(permissions.canGenerateBracket(marcus.id, apex), true);
            assert.strictEqual(permissions.canApproveRegistration(marcus.id, apex), true);

            const sections = getTournamentWorkspaceSections({
              isOrganizer: true,
              isOwner: true,
              isStaff: true,
              checkInEnabled: Boolean(apex.checkInEnabled),
            });
            assert.deepStrictEqual(
              sections.map((s) => s.key),
              ["overview", "participants", "schedule_bracket", "live_desk", "analytics", "settings"],
              "Organizer workspace sections must be exposed"
            );

            const html = renderToStaticMarkup(
              React.createElement(TournamentDetails, {
                tournament: apex,
                currentUser: marcus,
                isOrganizer: hasTournamentOrganizerAccess(marcus, apex, "organizer"),
                onBack: noop,
                onUpdateTournament: noop,
                onDeleteTournament: noop,
                onMatchClick: noop,
                onGenerateNextSwiss: noop,
                onPropagateGroupPlayoffs: noop,
                onSystemLog: noop,
                teams: demoTeams,
                users: [...demoPlayers, demoOrganizerProfile],
              })
            );

            assert(
              html.includes("ADMINISTRATOR CONTROL DESK"),
              "Expected Organizer Administrator Control Desk to render for Marcus"
            );
            assert(
              html.includes('id="top-bar-quick-fill-btn"') && html.includes('id="top-bar-start-btn"'),
              "Expected organizer Quick-Fill and Generate Bracket actions to render"
            );
            assert(
              !html.includes("Join Tournament (Sign In Required)"),
              "Organizer view must NOT show Join Tournament (Sign In Required)"
            );
          }
        );
      },
    },
    {
      name: "Scenario 2: Showcase Player (Alex Johnson) on Apex Legends Showdown sees player experience without organizer controls",
      fn: () => {
        withMockBrowserEnv(
          { pathname: "/showcase/player", playground: true, showcaseExperience: "player" },
          () => {
            const state = getShowcaseState("player");
            const alex = state.currentUser!;
            const apex = getApexLegendFixture();

            assert.strictEqual(alex.id, "demo-player-alex");
            assert.strictEqual(isShowcaseModeActive(alex, apex), true);
            assert.strictEqual(isBackendTournament(apex, alex), false);
            assert.strictEqual(
              hasTournamentOrganizerAccess(alex, apex, "player"),
              false,
              "Player Alex must NOT receive organizer access"
            );
            assert.strictEqual(permissions.canEditTournament(alex.id, apex), false);
            assert.strictEqual(permissions.canGenerateBracket(alex.id, apex), false);

            // Registered player view (Alex is pre-seeded in demo-t-7-br)
            const htmlRegistered = renderToStaticMarkup(
              React.createElement(TournamentDetails, {
                tournament: apex,
                currentUser: alex,
                isOrganizer: hasTournamentOrganizerAccess(alex, apex, "player"),
                onBack: noop,
                onUpdateTournament: noop,
                onDeleteTournament: noop,
                onMatchClick: noop,
                onGenerateNextSwiss: noop,
                onPropagateGroupPlayoffs: noop,
                onSystemLog: noop,
                teams: demoTeams,
                users: [...demoPlayers, demoOrganizerProfile],
              })
            );

            assert(!htmlRegistered.includes("ADMINISTRATOR CONTROL DESK"), "Player must NOT see Administrator Control Desk");
            assert(!htmlRegistered.includes('id="top-bar-quick-fill-btn"'), "Player must NOT see Quick-Fill button");
            assert(!htmlRegistered.includes('id="top-bar-start-btn"'), "Player must NOT see Generate Bracket button");
            assert(htmlRegistered.includes("Withdraw Request"), "Registered player Alex must see Withdraw Request CTA");

            // Unregistered player view (Alex left in memory)
            const apexUnregistered: Tournament = {
              ...apex,
              participants: apex.participants.filter((p) => p.id !== alex.id),
            };
            const htmlUnregistered = renderToStaticMarkup(
              React.createElement(TournamentDetails, {
                tournament: apexUnregistered,
                currentUser: alex,
                isOrganizer: hasTournamentOrganizerAccess(alex, apexUnregistered, "player"),
                onBack: noop,
                onUpdateTournament: noop,
                onDeleteTournament: noop,
                onMatchClick: noop,
                onGenerateNextSwiss: noop,
                onPropagateGroupPlayoffs: noop,
                onSystemLog: noop,
                teams: demoTeams,
                users: [...demoPlayers, demoOrganizerProfile],
              })
            );

            assert(htmlUnregistered.includes("Register Entry"), "Unregistered Showcase Player must see Register Entry CTA");
          }
        );
      },
    },
    {
      name: "Scenario 3: Showcase Guest/Visitor sees PublicTournamentPage with Sign In Required CTA and no organizer controls",
      fn: () => {
        withMockBrowserEnv(
          { pathname: "/showcase/visitor", playground: true, showcaseExperience: "visitor" },
          () => {
            const state = getShowcaseState("visitor");
            const apex = getApexLegendFixture();

            assert.strictEqual(state.currentUser, null);
            assert.strictEqual(isShowcaseModeActive(null, apex), true);
            assert.strictEqual(isBackendTournament(apex, null), false);
            assert.strictEqual(hasTournamentOrganizerAccess(null, apex, "guest"), false);

            const html = renderToStaticMarkup(
              React.createElement(PublicTournamentPage, {
                tournament: apex,
                currentUser: null,
                onBack: noop,
                onLoginClick: noop,
                teams: demoTeams,
              })
            );

            assert(
              html.includes("Join Tournament (Sign In Required)"),
              "Visitor guest view should show Join Tournament (Sign In Required)"
            );
            assert(
              !html.includes("Manage Tournament"),
              "Visitor guest view must NOT show Manage Tournament button"
            );
          }
        );
      },
    },
    {
      name: "Scenario 4: Showcase Organizer Marcus opening a non-owned tournament has NO organizer management access",
      fn: () => {
        withMockBrowserEnv(
          { pathname: "/showcase/organizer", playground: true, showcaseExperience: "organizer" },
          () => {
            const apex = getApexLegendFixture();
            const nonOwnedTournament: Tournament = {
              ...apex,
              id: "demo-t-other-host",
              name: "External Organizer Cup",
              ownerId: "external-host-999",
              organizerName: "External Host",
              ownerName: "External Host",
              staff: [],
            };

            assert.strictEqual(permissions.getStaffRole(demoOrganizerProfile.id, nonOwnedTournament), null);
            assert.strictEqual(permissions.canEditTournament(demoOrganizerProfile.id, nonOwnedTournament), false);
            assert.strictEqual(permissions.canDeleteTournament(demoOrganizerProfile.id, nonOwnedTournament), false);
            assert.strictEqual(permissions.canApproveRegistration(demoOrganizerProfile.id, nonOwnedTournament), false);
            assert.strictEqual(permissions.canReportScore(demoOrganizerProfile.id, nonOwnedTournament), false);
            assert.strictEqual(
              hasTournamentOrganizerAccess(demoOrganizerProfile, nonOwnedTournament, "organizer"),
              false,
              "Marcus must NOT have organizer access on a tournament owned by another organizer"
            );

            // Even if caller mistakenly passes isOrganizer=true, TournamentDetails internally enforces hasTournamentOrganizerAccess
            const html = renderToStaticMarkup(
              React.createElement(TournamentDetails, {
                tournament: nonOwnedTournament,
                currentUser: demoOrganizerProfile,
                isOrganizer: true,
                onBack: noop,
                onUpdateTournament: noop,
                onDeleteTournament: noop,
                onMatchClick: noop,
                onGenerateNextSwiss: noop,
                onPropagateGroupPlayoffs: noop,
                onSystemLog: noop,
                teams: demoTeams,
                users: [...demoPlayers, demoOrganizerProfile],
              })
            );

            assert(
              !html.includes("ADMINISTRATOR CONTROL DESK"),
              "Marcus must NOT see Administrator Control Desk on a non-owned tournament"
            );
            assert(
              !html.includes('id="top-bar-quick-fill-btn"'),
              "Marcus must NOT see Quick-Fill button on a non-owned tournament"
            );
            assert(
              !html.includes('id="top-bar-start-btn"'),
              "Marcus must NOT see Generate Bracket button on a non-owned tournament"
            );

            // Also verify PublicTournamentPage does NOT show Manage Tournament banner for Marcus on non-owned tournament
            const publicHtml = renderToStaticMarkup(
              React.createElement(PublicTournamentPage, {
                tournament: nonOwnedTournament,
                currentUser: demoOrganizerProfile,
                onBack: noop,
                onManageTournament: noop,
                teams: demoTeams,
              })
            );
            assert(
              !publicHtml.includes("Manage Tournament"),
              "PublicTournamentPage must NOT show Manage Tournament to Marcus on a non-owned tournament"
            );
          }
        );
      },
    },
    {
      name: "Scenario 5: Normal app outside Showcase Mode keeps real auth, backend routing, and strict ownership",
      fn: () => {
        withMockBrowserEnv({ pathname: "/", authToken: "real-jwt-token" }, () => {
          const realOwner: UserProfile = {
            id: "real-user-owner-1",
            name: "Real Owner",
            username: "real_owner",
            email: "owner@example.com",
            role: UserRole.ORGANIZER,
            wins: 0,
            losses: 0,
            tournamentsPlayedCount: 0,
            isMock: false,
          };
          const otherRealOrganizer: UserProfile = {
            id: "real-user-other-2",
            name: "Other Organizer",
            username: "other_org",
            email: "other@example.com",
            role: UserRole.ORGANIZER,
            wins: 0,
            losses: 0,
            tournamentsPlayedCount: 0,
            isMock: false,
          };
          const realTournament: Tournament = {
            id: "550e8400-e29b-41d4-a716-446655440000",
            name: "Production Championship",
            game: "Valorant",
            format: TournamentFormat.SINGLE_ELIMINATION,
            type: "Individual",
            description: "Production championship fixture",
            status: TournamentStatus.SETUP,
            maxParticipants: 16,
            isRegistrationOpen: true,
            startDate: "2026-08-01",
            ownerId: realOwner.id,
            organizerName: realOwner.name,
            participants: [],
            rounds: [],
            announcements: [],
          };

          assert.strictEqual(isShowcaseModeActive(realOwner, realTournament), false);
          assert.strictEqual(isShowcaseModeActive(null, realTournament), false);
          assert.strictEqual(isBackendTournament(realTournament, realOwner), true);
          assert.strictEqual(isBackendTournament(realTournament, null), true);
          assert.strictEqual(isShowcaseReadOnlyBlocked(realOwner, realTournament), false);

          assert.strictEqual(hasTournamentOrganizerAccess(realOwner, realTournament, "organizer"), true);
          assert.strictEqual(hasTournamentOrganizerAccess(realOwner, realTournament, "player"), false);
          assert.strictEqual(hasTournamentOrganizerAccess(otherRealOrganizer, realTournament, "organizer"), false);
          assert.strictEqual(hasTournamentOrganizerAccess(null, realTournament, "guest"), false);
        });
      },
    },
    {
      name: "Scenario 6: Showcase Mode with Playground OFF retains Marcus organizer view & cleanly blocks mutations until Playground toggles ON",
      fn: () => {
        withMockBrowserEnv(
          { pathname: "/showcase/organizer", playground: false, showcaseExperience: "organizer" },
          () => {
            const apex = getApexLegendFixture();

            assert.strictEqual(getPlaygroundEnabled(), false);
            assert.strictEqual(isShowcaseModeActive(demoOrganizerProfile, apex), true);
            assert.strictEqual(
              hasTournamentOrganizerAccess(demoOrganizerProfile, apex, "organizer"),
              true,
              "Marcus must still be recognized as tournament organizer even when Playground is OFF"
            );
            assert.strictEqual(
              isShowcaseReadOnlyBlocked(demoOrganizerProfile, apex),
              true,
              "Mutations must be cleanly blocked when Showcase Playground is OFF"
            );

            // UI still renders organizer workspace (not visitor 'Join Tournament (Sign In Required)')
            const htmlReadOnly = renderToStaticMarkup(
              React.createElement(TournamentDetails, {
                tournament: apex,
                currentUser: demoOrganizerProfile,
                isOrganizer: hasTournamentOrganizerAccess(demoOrganizerProfile, apex, "organizer"),
                onBack: noop,
                onUpdateTournament: noop,
                onDeleteTournament: noop,
                onMatchClick: noop,
                onGenerateNextSwiss: noop,
                onPropagateGroupPlayoffs: noop,
                onSystemLog: noop,
                teams: demoTeams,
                users: [...demoPlayers, demoOrganizerProfile],
              })
            );
            assert(htmlReadOnly.includes("ADMINISTRATOR CONTROL DESK"));
            assert(!htmlReadOnly.includes("Join Tournament (Sign In Required)"));

            // Toggling Playground ON unblocks showcase mutations
            setPlaygroundEnabled(true);
            assert.strictEqual(getPlaygroundEnabled(), true);
            assert.strictEqual(isShowcaseReadOnlyBlocked(demoOrganizerProfile, apex), false);

            // Stored showcase experience helper round-trip
            setStoredShowcaseExperience("organizer");
            assert.strictEqual(getStoredShowcaseExperience(), "organizer");
          }
        );
      },
    },
  ],
};
