/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BracketChampState, UserRole, Tournament, UserProfile, StaffRole } from "../types";
import { demoPlayers, demoAlexJohnson } from "./demoPlayers";
import { demoTeams } from "./demoTeams";
import { demoTournaments } from "./demoTournaments";
import { demoNotifications, demoSystemLogs } from "./demoNotifications";
import { demoOrganizerProfile, demoAchievements } from "./demoProfiles";
import { SHOWCASE_MODE } from "../config/showcase";
import * as permissions from "../utils/permissionService";

// Playground Mode is stored in sessionStorage so refreshing resets it to false.
const PLAYGROUND_KEY = "bc_showcase_playground";
let playgroundEnabledFallback = false;

export const getPlaygroundEnabled = (): boolean => {
  if (typeof window === "undefined") return playgroundEnabledFallback;
  try {
    return window.sessionStorage.getItem(PLAYGROUND_KEY) === "true";
  } catch {
    return playgroundEnabledFallback;
  }
};

export const setPlaygroundEnabled = (enabled: boolean): void => {
  playgroundEnabledFallback = Boolean(enabled);
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(PLAYGROUND_KEY, String(Boolean(enabled)));
  } catch {
    // Fallback remains in memory
  }
  window.dispatchEvent(new CustomEvent("bc-playground-toggle", { detail: Boolean(enabled) }));
};

export const getShowcaseState = (experience: 'player' | 'organizer' | 'visitor' | 'official'): BracketChampState => {
  const demoOfficialProfile: UserProfile = {
    id: "demo-official-main",
    name: "Zeus (Chief Referee)",
    username: "chief_referee",
    email: "referee.master@demo.com",
    role: UserRole.ORGANIZER,
    avatarUrl: "https://api.dicebear.com/7.x/adventurer/svg?seed=Zeus",
    wins: 0,
    losses: 0,
    tournamentsPlayedCount: 0,
    country: "GRC",
    bio: "Lead Referee & Match Official. Certified by global esports alliances.",
    joinedDate: "2025-01-01T12:00:00Z",
    currentRole: "Match Official",
    platformRoles: ["ORGANIZER"],
    isMock: true
  };

  const currentUser = 
    experience === 'player' 
      ? demoAlexJohnson 
      : experience === 'organizer' 
        ? demoOrganizerProfile 
        : experience === 'official'
          ? demoOfficialProfile
          : null;

  return {
    currentUser,
    users: [...demoPlayers, demoOrganizerProfile, demoOfficialProfile],
    teams: demoTeams,
    tournaments: JSON.parse(JSON.stringify(demoTournaments)) as Tournament[],
    notifications: demoNotifications,
    auditLogs: [
      {
        id: "audit-demo-1",
        timestamp: new Date(Date.now() - 3600000 * 2).toISOString(),
        user: currentUser?.email || "visitor@demo.com",
        action: "Showcase Initialized",
        entity: "System",
        entityId: "showcase",
        ipPlaceholder: "127.0.0.1",
        devicePlaceholder: "Showcase Environment"
      }
    ],
    systemLogs: [
      `[${new Date().toLocaleTimeString()}] [SHOWCASE] Welcome to BracTrac Showcase!`,
      ...demoSystemLogs
    ]
  };
};

export const isShowcasePath = (path: string): boolean => {
  const cleanPath = path.toLowerCase().trim();
  return cleanPath === "/showcase" || cleanPath.startsWith("/showcase/");
};

export const getShowcaseExperienceFromPath = (path: string): 'player' | 'organizer' | 'visitor' | 'official' | null => {
  const cleanPath = path.toLowerCase().trim();
  if (cleanPath === "/showcase/player") return 'player';
  if (cleanPath === "/showcase/organizer") return 'organizer';
  if (cleanPath === "/showcase/visitor") return 'visitor';
  if (cleanPath === "/showcase/official") return 'official';
  return null;
};

export const SHOWCASE_EXPERIENCE_STORAGE_KEY = "bc_showcase_experience";

export const getStoredShowcaseExperience = (): string | null => {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(SHOWCASE_EXPERIENCE_STORAGE_KEY);
};

export const setStoredShowcaseExperience = (exp: string | null): void => {
  if (typeof window === "undefined") return;
  if (exp) {
    sessionStorage.setItem(SHOWCASE_EXPERIENCE_STORAGE_KEY, exp);
  } else {
    sessionStorage.removeItem(SHOWCASE_EXPERIENCE_STORAGE_KEY);
  }
};

/**
 * Completely purges all cached demo data, mock fixtures, and showcase session keys
 * from localStorage and sessionStorage to eliminate any mode-boundary leakage.
 */
export const clearAllDemoCaches = (): void => {
  playgroundEnabledFallback = false;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(SHOWCASE_EXPERIENCE_STORAGE_KEY);
    window.sessionStorage.removeItem(PLAYGROUND_KEY);
    localStorage.removeItem("bc_match_officials_list");
    localStorage.removeItem("bc_official_evidence");
    localStorage.removeItem("bc_official_incidents");
    window.dispatchEvent(new CustomEvent("bc-playground-toggle", { detail: false }));
  } catch (e) {
    console.warn("Error clearing all demo caches", e);
  }
};

/**
 * Checks whether a tournament ID belongs to a client-only local draft or seeded showcase fixture.
 */
export const isLocalOrDemoTournamentId = (id?: string | null): boolean => {
  if (!id) return true;
  return (
    id.startsWith("tourney-local-") ||
    id.startsWith("temp-") ||
    id.startsWith("demo-") ||
    id.startsWith("t-dup-") ||
    id === "t-1"
  );
};

/**
 * Authoritative check for whether Showcase/Demo Mode is explicitly active.
 * Reuses the existing SHOWCASE_MODE config, URL path detection, and session state.
 * Returns false for normal authenticated sessions outside Showcase Mode.
 */
export const isShowcaseModeActive = (
  currentUser?: UserProfile | any | null,
  tournament?: Tournament | any | null
): boolean => {
  if (!SHOWCASE_MODE) return false;

  // 1. Authenticated real user session:
  // If currentUser is present, not a mock user, and not the demo organizer persona,
  // then Showcase Mode is strictly NOT active.
  if (currentUser && !currentUser.isMock && currentUser.id !== "demo-organizer-main") {
    return false;
  }

  // 2. Explicit demo personas / mock tournaments:
  if (currentUser?.isMock === true || currentUser?.id === "demo-organizer-main") {
    return true;
  }
  const tId = typeof tournament === "string" ? tournament : tournament?.id;
  if (
    tournament?.isMock === true ||
    tId === "t-1" ||
    Boolean(tId && (tId.startsWith("demo-") || tId.startsWith("t-dup-")))
  ) {
    return true;
  }

  // 3. Client URL / Session routing:
  if (typeof window !== "undefined") {
    if (isShowcasePath(window.location.pathname)) {
      return true;
    }

    const storedExp = sessionStorage.getItem(SHOWCASE_EXPERIENCE_STORAGE_KEY);
    if (storedExp && storedExp !== "null") {
      return true;
    }

    // Check if an authenticated token exists in storage.
    // If a user has logged in and has an auth token, they are NOT in showcase mode.
    const token = localStorage.getItem("bracket_champ_auth_token");
    if (token) {
      return false;
    }
  }

  return false;
};

/**
 * Returns true ONLY when a tournament should communicate with the live backend API.
 * Returns false for local drafts, demo fixtures, mock objects, or active Showcase Mode sessions.
 */
export const isBackendTournament = (
  tournamentOrId?: Tournament | string | null,
  currentUser?: UserProfile | any | null
): boolean => {
  if (!tournamentOrId) return false;
  const id = typeof tournamentOrId === "string" ? tournamentOrId : tournamentOrId.id;
  const tournamentObj = typeof tournamentOrId === "string" ? undefined : tournamentOrId;
  if (isLocalOrDemoTournamentId(id)) return false;
  if (tournamentObj?.isMock === true) return false;
  if (isShowcaseModeActive(currentUser, tournamentObj || id)) return false;
  return true;
};

/**
 * Reconciles cached/local tournaments against an authoritative live backend response.
 * Backend-managed tournaments missing from liveTourneys are dropped, while local-only
 * drafts, seeded fallback ("t-1"), and showcase/demo tournaments are preserved.
 */
export const reconcileLiveTournaments = (
  prevTournaments: Tournament[],
  liveTourneys: Tournament[],
  currentUser?: UserProfile | any | null
): Tournament[] => {
  const inShowcase = isShowcaseModeActive(currentUser);
  const liveIds = new Set(liveTourneys.map((m) => m.id));
  const merged = [...liveTourneys];
  for (const t of prevTournaments) {
    if (!liveIds.has(t.id) && !isBackendTournament(t, currentUser)) {
      if (t.id === "t-1" && !inShowcase) {
        continue;
      }
      merged.push(t);
    }
  }
  return merged;
};

/**
 * Returns true when Showcase Mode is active and Playground Mode is OFF (mutations must be blocked).
 */
export const isShowcaseReadOnlyBlocked = (
  currentUser?: UserProfile | any | null,
  tournament?: Tournament | any | null
): boolean => {
  return isShowcaseModeActive(currentUser, tournament) && !getPlaygroundEnabled();
};

/**
 * Canonical organizer authorization check for tournament management UI/controls.
 * Requires the active perspective (if supplied) to be 'organizer' AND the user to hold
 * an active organizer/staff role (OWNER, ADMIN, MODERATOR, SCOREKEEPER) on the target tournament.
 */
export const hasTournamentOrganizerAccess = (
  user: UserProfile | null | undefined,
  tournament: Tournament | null | undefined,
  activePerspective?: string
): boolean => {
  if (!user || !tournament) return false;
  if (activePerspective && activePerspective !== "organizer") return false;
  const role = permissions.getStaffRole(user.id, tournament);
  return role !== null && role !== StaffRole.VIEWER;
};

