/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import assert from "node:assert";
import { TestSuite } from "./types";
import {
  reconcileLiveTournaments,
  isBackendTournament,
  isLocalOrDemoTournamentId,
} from "../demo/showcaseManager";
import { Tournament, TournamentFormat, TournamentStatus, UserProfile, UserRole } from "../types";
import { apiClient } from "../api/client";
import { tournamentService } from "../services/api/tournament.service";
import { filterPublicDiscoverTournaments } from "../components/PublicHub";
import { deriveOpenPublicTournaments } from "../hooks/usePlayerWorkspace";

function makeTournament(overrides: Partial<Tournament> & { id: string; name: string }): Tournament {
  return {
    game: "Valorant",
    format: TournamentFormat.SINGLE_ELIMINATION,
    type: "Team",
    maxParticipants: 8,
    isRegistrationOpen: true,
    startDate: "2026-12-01",
    description: "Test tournament",
    status: TournamentStatus.LIVE,
    organizerName: "Organizer",
    announcements: [],
    participants: [],
    rounds: [],
    ...overrides,
  };
}

function withMockBrowserEnv<T>(
  opts: { pathname?: string; showcaseExperience?: string | null; authToken?: string | null },
  fn: () => Promise<T> | T
): Promise<T> | T {
  const prevWindow = (globalThis as any).window;
  const prevSessionStorage = (globalThis as any).sessionStorage;
  const prevLocalStorage = (globalThis as any).localStorage;

  const sessionMap = new Map<string, string>();
  if (opts.showcaseExperience) {
    sessionMap.set("bc_showcase_experience", opts.showcaseExperience);
  }
  const localMap = new Map<string, string>();
  if (opts.authToken) {
    localMap.set("bracktrac_access_token", opts.authToken);
    localMap.set("bracket_champ_auth_token", opts.authToken);
  }

  const mockSessionStorage = {
    getItem: (k: string) => (sessionMap.has(k) ? sessionMap.get(k)! : null),
    setItem: (k: string, v: string) => sessionMap.set(k, String(v)),
    removeItem: (k: string) => sessionMap.delete(k),
    clear: () => sessionMap.clear(),
  };
  const mockLocalStorage = {
    getItem: (k: string) => (localMap.has(k) ? localMap.get(k)! : null),
    setItem: (k: string, v: string) => localMap.set(k, String(v)),
    removeItem: (k: string) => localMap.delete(k),
    clear: () => localMap.clear(),
  };

  (globalThis as any).window = {
    location: { pathname: opts.pathname ?? "/", search: "", hash: "" },
    sessionStorage: mockSessionStorage,
    localStorage: mockLocalStorage,
  };
  (globalThis as any).sessionStorage = mockSessionStorage;
  (globalThis as any).localStorage = mockLocalStorage;

  const cleanup = () => {
    if (prevWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = prevWindow;
    if (prevSessionStorage === undefined) delete (globalThis as any).sessionStorage;
    else (globalThis as any).sessionStorage = prevSessionStorage;
    if (prevLocalStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = prevLocalStorage;
  };

  try {
    const res = fn();
    if (res && typeof (res as any).then === "function") {
      return (res as Promise<T>).finally(cleanup);
    }
    cleanup();
    return res;
  } catch (err) {
    cleanup();
    throw err;
  }
}

const realUser: UserProfile = {
  id: "user-real-123",
  name: "Real Organizer",
  email: "org@example.com",
  role: UserRole.ORGANIZER,
  wins: 0,
  losses: 0,
  tournamentsPlayedCount: 0,
  isMock: false,
};

export const tournamentSyncReconciliationTests: TestSuite = {
  name: "Tournament Live Sync Reconciliation Suite",
  tests: [
    {
      name: "Purges stale backend-managed tournaments missing from live API while preserving live & local/demo records",
      fn: () =>
        withMockBrowserEnv({ pathname: "/", authToken: "jwt-123" }, () => {
          const staleNov4 = makeTournament({ id: "11111111-1111-4111-8111-111111111111", name: "Old Nov 4" });
          const staleNov9 = makeTournament({ id: "22222222-2222-4222-8222-222222222222", name: "Old Nov 9" });
          const cachedOutdatedLive = makeTournament({ id: "041769cb-161b-446f-b719-1e07575e8905", name: "Old Name" });

          const localDraft = makeTournament({ id: "tourney-local-1730000000000", name: "Local Draft", isMock: true });
          const localDup = makeTournament({ id: "t-dup-1730000000001", name: "Duplicated Draft", isMock: true });
          const tempDraft = makeTournament({ id: "temp-1234", name: "Temp Draft" });
          const seedFallback = makeTournament({ id: "t-1", name: "Challengers Masters 2026" });
          const demoEntry = makeTournament({ id: "demo-t-1-single", name: "Demo Tournament" });
          const mockFlagged = makeTournament({ id: "custom-mock-id", name: "Mock Flagged", isMock: true });

          const liveFromApi = [
            makeTournament({ id: "041769cb-161b-446f-b719-1e07575e8905", name: "a" }),
            makeTournament({ id: "cd1f2de4-530f-4d30-b8a0-a6036ee46501", name: "a" }),
          ];

          const prev = [
            staleNov4,
            staleNov9,
            cachedOutdatedLive,
            localDraft,
            localDup,
            tempDraft,
            seedFallback,
            demoEntry,
            mockFlagged,
          ];

          const merged = reconcileLiveTournaments(prev, liveFromApi, realUser);
          const mergedIds = merged.map((t) => t.id);

          assert.strictEqual(mergedIds.includes(staleNov4.id), false, "Stale Nov 4 backend tournament must be purged");
          assert.strictEqual(mergedIds.includes(staleNov9.id), false, "Stale Nov 9 backend tournament must be purged");
          assert.strictEqual(mergedIds.includes(seedFallback.id), false, "Default fallback seed t-1 must be purged outside Showcase Mode");
          assert.strictEqual(merged.find((t) => t.id === liveFromApi[0].id)?.name, "a", "Live backend tournament must reflect fresh backend data");
          assert.strictEqual(mergedIds.includes(liveFromApi[1].id), true, "Second live backend tournament must be present");

          for (const keep of [localDraft, localDup, tempDraft, demoEntry, mockFlagged]) {
            assert.strictEqual(isBackendTournament(keep, realUser), false);
            assert.strictEqual(mergedIds.includes(keep.id), true, `Local/demo tournament ${keep.id} must be preserved`);
          }
          assert.strictEqual(merged.length, 7);
        }),
    },
    {
      name: "Purges stale backend tournaments and t-1 for unauthenticated guests outside Showcase Mode while preserving Showcase in showcase path",
      fn: () =>
        withMockBrowserEnv({ pathname: "/tournaments", authToken: null }, () => {
          const staleBackend = makeTournament({ id: "33333333-3333-4333-8333-333333333333", name: "Deleted Backend" });
          const seedFallback = makeTournament({ id: "t-1", name: "Challengers Masters 2026" });
          const offlineDraft = makeTournament({ id: "tourney-local-555", name: "Offline Draft" });
          const liveFromApi = [
            makeTournament({ id: "041769cb-161b-446f-b719-1e07575e8905", name: "a" }),
          ];

          assert.strictEqual(isBackendTournament(staleBackend, null), true);
          assert.strictEqual(isLocalOrDemoTournamentId(seedFallback.id), true);

          const merged = reconcileLiveTournaments([staleBackend, seedFallback, offlineDraft], liveFromApi, null);
          assert.deepStrictEqual(
            merged.map((t) => t.id),
            ["041769cb-161b-446f-b719-1e07575e8905", "tourney-local-555"]
          );
        }),
    },
    {
      name: "Authoritative empty backend list clears stale backend records while retaining local-only items",
      fn: () =>
        withMockBrowserEnv({ pathname: "/", authToken: "jwt-123" }, () => {
          const staleBackend = makeTournament({ id: "44444444-4444-4444-8444-444444444444", name: "Removed Backend" });
          const localDraft = makeTournament({ id: "tourney-local-999", name: "Local Only", isMock: true });

          const merged = reconcileLiveTournaments([staleBackend, localDraft], [], realUser);
          assert.deepStrictEqual(merged.map((t) => t.id), ["tourney-local-999"]);
        }),
    },
    {
      name: "TournamentService.getTournaments throws on network failure and invalid non-array response so offline/cached state is not wiped",
      fn: async () => {
        const originalGet = apiClient.get;
        try {
          // 1. Network error case
          (apiClient as any).get = async () => {
            throw new Error("Network Error");
          };
          await assert.rejects(() => tournamentService.getTournaments(), /Network Error/);

          // 2. Unexpected HTML/non-array payload case
          (apiClient as any).get = async () => ({ data: "<html>502 Bad Gateway</html>" });
          await assert.rejects(() => tournamentService.getTournaments(), /Invalid tournaments response payload/);

          // 3. Valid empty array from backend succeeds
          (apiClient as any).get = async () => ({ data: [] });
          const validEmpty = await tournamentService.getTournaments();
          assert.deepStrictEqual(validEmpty, []);
        } finally {
          (apiClient as any).get = originalGet;
        }
      },
    },
    {
      name: "Public Discover shows only real public backend tournaments in normal production mode and preserves Showcase when active",
      fn: () => {
        const realLivePublic = makeTournament({
          id: "041769cb-161b-446f-b719-1e07575e8905",
          name: "a",
          isPublic: true,
        });
        const realCompletedPublic = makeTournament({
          id: "cd1f2de4-530f-4d30-b8a0-a6036ee46501",
          name: "a",
          status: TournamentStatus.COMPLETED,
          isPublic: true,
        });
        const realPrivate = makeTournament({
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          name: "Private Event",
          isPublic: false,
        });
        const defaultSeed = makeTournament({
          id: "t-1",
          name: "Challengers Masters 2026",
          isPublic: true,
        });
        const demoTournament = makeTournament({
          id: "demo-t-2-double",
          name: "Rocket League Pro Cup",
          isPublic: true,
        });
        const offlineDraft = makeTournament({
          id: "tourney-local-1730000000000",
          name: "Offline Draft",
          isPublic: true,
          isMock: true,
        });

        const allInputs = [
          realLivePublic,
          realCompletedPublic,
          realPrivate,
          defaultSeed,
          demoTournament,
          offlineDraft,
        ];

        // Normal production Discover (Incognito guest or returning user)
        withMockBrowserEnv({ pathname: "/tournaments", authToken: null }, () => {
          const visibleNormal = filterPublicDiscoverTournaments(allInputs, null, false);
          assert.deepStrictEqual(
            visibleNormal.map((t) => t.id),
            [realLivePublic.id, realCompletedPublic.id]
          );

          // Empty-state when backend has 0 real public tournaments
          const visibleEmpty = filterPublicDiscoverTournaments(
            [defaultSeed, demoTournament, offlineDraft, realPrivate],
            null,
            false
          );
          assert.deepStrictEqual(visibleEmpty, []);

          // Player workspace open tournament discovery also excludes t-1/demo/local outside Showcase Mode
          const playerOpen = deriveOpenPublicTournaments(allInputs, [], realUser);
          assert.deepStrictEqual(playerOpen.map((t) => t.id), [realLivePublic.id]);
        });

        // Deliberate Showcase Mode preserves showcase/demo tournaments
        withMockBrowserEnv({ pathname: "/showcase/visitor", showcaseExperience: "visitor" }, () => {
          const visibleShowcase = filterPublicDiscoverTournaments(
            [demoTournament, defaultSeed],
            null,
            true
          );
          assert.deepStrictEqual(
            visibleShowcase.map((t) => t.id),
            [demoTournament.id, defaultSeed.id]
          );

          const showcasePlayer: UserProfile = {
            ...realUser,
            id: "demo-player-alex",
            isMock: true,
            role: UserRole.PLAYER,
          };
          const showcaseOpen = deriveOpenPublicTournaments([demoTournament, defaultSeed], [], showcasePlayer);
          assert.deepStrictEqual(showcaseOpen.map((t) => t.id), [demoTournament.id, defaultSeed.id]);
        });
      },
    },
  ],
};
