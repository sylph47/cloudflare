/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getDevUser } from "../data/initialState";
import { BracketChampState, UserRole } from "../types";

export interface ResetServiceOptions {
  resetMode: "factory" | "tournament";
  state: BracketChampState;
  setState: (update: BracketChampState | ((prev: BracketChampState) => BracketChampState)) => void;
  onLog: (msg: string) => void;
  setSelectedTournamentId?: (id: string | null) => void;
  setSelectedMatch?: (match: any | null) => void;
}

export const factoryResetService = async (options: ResetServiceOptions) => {
  const { resetMode, state, setState, onLog, setSelectedTournamentId, setSelectedMatch } = options;
  const isOnline = typeof window !== "undefined" && window.navigator ? window.navigator.onLine : true;

  onLog(`[SYSTEM] Starting execution of developer reset. Mode: ${resetMode === "factory" ? "FACTORY RESET" : "RESET TOURNAMENT DATA"}`);

  // 3. Clear IndexedDB
  onLog("Purging browser IndexedDB databases...");
  const idbNames = [
    "BracketChampDB",
    "bracket_champ_db",
    "BracketChamp",
    "bracket_champ",
    "Dexie",
    "dexie",
    "firestore",
    "firebase",
  ];
  for (const dName of idbNames) {
    try {
      window.indexedDB.deleteDatabase(dName);
    } catch (e) {
      console.warn(`Failed to delete IndexedDB ${dName}:`, e);
    }
  }

  if (typeof window !== "undefined" && window.indexedDB && typeof (window.indexedDB as any).databases === "function") {
    try {
      const databases = await (window.indexedDB as any).databases();
      for (const d of databases) {
        if (d.name) {
          const dName = d.name.toLowerCase();
          const isBracketChampDb = dName.includes("bracket") || dName.includes("firestore") || dName.includes("firebase") || dName.includes("dexie");
          if (isBracketChampDb) {
            window.indexedDB.deleteDatabase(d.name);
          }
        }
      }
    } catch (e) {
      console.warn("Skipped IndexedDB databases() querying:", e);
    }
  }

  // Clear Cache API
  if (typeof window !== "undefined" && window.caches) {
    try {
      const keys = await window.caches.keys();
      for (const key of keys) {
        await window.caches.delete(key);
      }
    } catch (e) {
      console.warn("Skipped browser cache deletion:", e);
    }
  }

  // Clear Central React and View selection state
  if (setSelectedTournamentId) setSelectedTournamentId(null);
  if (setSelectedMatch) setSelectedMatch(null);

  // 4. Clear localStorage
  onLog("Purging LocalStorage databases...");
  const localKeys = [
    "bc_col_tournaments",
    "bc_col_teams",
    "bc_col_matches",
    "bc_col_careerStats",
    "bc_col_analyticsSnapshots",
    "bc_col_seasons",
    "bc_col_users",
    "bracket_champ_state",
  ];
  for (const key of localKeys) {
    localStorage.removeItem(key);
  }
  localStorage.clear();
  localStorage.setItem("factoryResetCompleted", "true");

  // 5. Update the React State, preserving all users and their identities/roles, but clearing tournament references
  const updatedUsers = (state.users || []).map(u => ({
    ...u,
    createdTournamentIds: [],
    activeTournamentIds: [],
    registeredTournamentIds: [],
    memberships: []
  }));

  const updatedCurrentUser = state.currentUser ? {
    ...state.currentUser,
    createdTournamentIds: [],
    activeTournamentIds: [],
    registeredTournamentIds: [],
    memberships: []
  } : null;

  setState({
    currentUser: updatedCurrentUser,
    users: updatedUsers,
    teams: [],
    tournaments: [],
    notifications: [],
    auditLogs: [],
    systemLogs: [
      `[${new Date().toLocaleTimeString()}] [DEVELOPER] COMPREHENSIVE ${resetMode === "factory" ? "FACTORY" : "TOURNAMENT"} RESET SUCCESSFUL.`
    ]
  });

  onLog("[SYSTEM] Reset sequence completed successfully.");
};
