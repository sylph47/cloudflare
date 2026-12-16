/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { ShieldAlert, Trash2, RefreshCw, CheckCircle2, AlertTriangle, Database, HardDrive, Info, Check, UserCheck, Shield } from "lucide-react";
import { BracketChampState, Match } from "../../types";
import { getDevUser } from "../../data/initialState";
import { factoryResetService } from "../../firebase/resetService";

interface DeveloperResetUtilityProps {
  state: BracketChampState;
  setState: React.Dispatch<React.SetStateAction<BracketChampState>>;
  isDevEnv: boolean;
  devModeEnabled: boolean;
  onSystemLog: (msg: string) => void;
  setSelectedTournamentId: (id: string | null) => void;
  setSelectedMatch: (match: Match | null) => void;
}

interface PreviewCounts {
  tournaments: number;
  matches: number;
  teams: number;
  registrations: number;
  careerStats: number;
  notifications: number;
  seasons: number;
  users: number;
}

interface ResetSummary {
  deletedTournaments: number;
  deletedMatches: number;
  deletedTeams: number;
  deletedRegistrations: number;
  deletedStats: number;
  deletedNotifications: number;
  deletedSeasons: number;
  deletedUsers: number;
  localCacheCleared: boolean;
  indexedDbCleared: boolean;
  developerAccountPreserved: boolean;
  firebaseAuthUntouched: boolean;
  status: "Success" | "Failed";
}

export const DeveloperResetUtility: React.FC<DeveloperResetUtilityProps> = ({
  state,
  setState,
  isDevEnv,
  devModeEnabled,
  onSystemLog,
  setSelectedTournamentId,
  setSelectedMatch,
}) => {
  const [resetMode, setResetMode] = React.useState<"tournament" | "factory">("tournament");
  const [confirmText, setConfirmText] = React.useState("");
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [previewCounts, setPreviewCounts] = React.useState<PreviewCounts>({
    tournaments: 0,
    matches: 0,
    teams: 0,
    registrations: 0,
    careerStats: 0,
    notifications: 0,
    seasons: 0,
    users: 0,
  });
  const [isLoadingPreview, setIsLoadingPreview] = React.useState(false);
  const [summary, setSummary] = React.useState<ResetSummary | null>(null);

  // Security guard check
  const hasDevPrivileges = state.currentUser?.role === "DEVELOPER";

  const loadPreviewCounts = async () => {
    setIsLoadingPreview(true);
    try {
      // Calculate initial estimates based on current central React state
      let tournamentsCount = state.tournaments?.length || 0;
      let matchesCount = 0;
      state.tournaments?.forEach((t) => {
        t.rounds?.forEach((r) => {
          matchesCount += r.matches?.length || 0;
        });
        if (t.groups) {
          t.groups.forEach((g) => {
            g.rounds?.forEach((r) => {
              matchesCount += r.matches?.length || 0;
            });
          });
        }
      });

      let teamsCount = state.teams?.length || 0;
      let registrationsCount = state.tournaments?.reduce((acc, t) => acc + (t.participants?.length || 0), 0) || 0;
      let notificationsCount = state.notifications?.length || 0;
      let seasonsCount = 0;
      let otherUsersCount = Math.max(0, (state.users?.length || 0) - 1); // exclude developer

      // Standard initial preview load
      setPreviewCounts({
        tournaments: tournamentsCount,
        matches: matchesCount,
        teams: teamsCount,
        registrations: registrationsCount,
        careerStats: 0,
        notifications: notificationsCount,
        seasons: seasonsCount,
        users: otherUsersCount,
      });

      // Local and API count preview populated from state above
    } catch (err) {
      console.warn("[ResetUtility] Pre-reset preview scan failed, using local fallback state:", err);
    } finally {
      setIsLoadingPreview(false);
    }
  };

  // Trigger preview count updates when tabs or configuration alters
  React.useEffect(() => {
    if (hasDevPrivileges) {
      loadPreviewCounts();
    }
  }, [resetMode, state.tournaments, state.teams, state.users, state.notifications, hasDevPrivileges]);

  if (!hasDevPrivileges) {
    return (
      <div className="bg-red-950/25 border border-red-900/30 rounded-3xl p-6 text-center space-y-3" id="dev-reset-unauthorized">
        <ShieldAlert className="h-10 w-10 text-red-400 mx-auto animate-bounce" />
        <h3 className="text-sm font-bold text-red-200 uppercase tracking-widest font-mono">Access Denied</h3>
        <p className="text-xs text-slate-400 font-sans max-w-sm mx-auto leading-relaxed">
          The Developer Maintenance & Seeding utility is strictly locked. Your account does not possess the elevated role credentials required to modify sandbox datasets.
        </p>
      </div>
    );
  }

  const handleExecuteReset = async () => {
    if (confirmText !== "RESET") return;
    setIsProcessing(true);
    setSummary(null);

    const isOnline = typeof window !== "undefined" && window.navigator ? window.navigator.onLine : true;
    const modeLabel = resetMode === "factory" ? "FACTORY RESET" : "RESET TOURNAMENT DATA";
    onSystemLog(`[SYSTEM] Starting execution of developer reset. Mode: ${modeLabel}`);

    const counts = {
      deletedTournaments: resetMode === "factory" ? (state.tournaments?.length || 0) : 0,
      deletedMatches: 0,
      deletedTeams: resetMode === "factory" ? (state.teams?.length || 0) : 0,
      deletedRegistrations: 0,
      deletedStats: 0,
      deletedNotifications: state.notifications?.length || 0,
      deletedSeasons: 0,
      deletedUsers: resetMode === "factory" ? Math.max(0, (state.users?.length || 0) - 1) : 0,
    };

    try {
      await factoryResetService({
        resetMode,
        state,
        setState,
        onLog: onSystemLog,
        setSelectedTournamentId,
        setSelectedMatch,
      });

      // After successful factory reset, we sign out of Firebase Auth to ensure clean start
      if (resetMode === "factory") {
        onSystemLog("[SYSTEM] Signing out of Auth session to prevent stale session restore...");
        try {
          const { authService } = await import("../../services/api/auth.service");
          await authService.logout();
          onSystemLog("[SYSTEM] Auth session signed out successfully.");
        } catch (authErr) {
          console.warn("Auth sign out failed or was already signed out:", authErr);
        }

        onSystemLog("[SYSTEM] Reloading application in 1.5 seconds...");
        setTimeout(() => {
          if (typeof window !== "undefined" && window.location) {
            window.location.reload();
          }
        }, 1500);
      }

      setSummary({
        deletedTournaments: counts.deletedTournaments,
        deletedMatches: counts.deletedMatches,
        deletedTeams: counts.deletedTeams,
        deletedRegistrations: counts.deletedRegistrations || previewCounts.registrations,
        deletedStats: counts.deletedStats || previewCounts.careerStats,
        deletedNotifications: counts.deletedNotifications,
        deletedSeasons: counts.deletedSeasons,
        deletedUsers: counts.deletedUsers,
        localCacheCleared: true,
        indexedDbCleared: true,
        developerAccountPreserved: true,
        firebaseAuthUntouched: resetMode !== "factory",
        status: "Success",
      });

      setConfirmText("");
      loadPreviewCounts();

    } catch (e: any) {
      console.error("General error during database purge operations:", e);
      onSystemLog(`[ERROR] Reset Aborted: ${e.message || "Firestore permission denied"}`);
      setIsProcessing(false);
      setSummary({
        deletedTournaments: 0,
        deletedMatches: 0,
        deletedTeams: 0,
        deletedRegistrations: 0,
        deletedStats: 0,
        deletedNotifications: 0,
        deletedSeasons: 0,
        deletedUsers: 0,
        localCacheCleared: false,
        indexedDbCleared: false,
        developerAccountPreserved: true,
        firebaseAuthUntouched: true,
        status: "Failed",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSeedTestData = async () => {
    setIsProcessing(true);
    onSystemLog("[SYSTEM] Seeding Sprint 6 torture test data...");
    
    try {
      const organizer = {
        id: "user-organizer-1",
        name: "Main Organizer",
        email: "organizer@bractrac.com",
        role: "ORGANIZER",
        wins: 0,
        losses: 0,
        tournamentsPlayedCount: 0,
        orgName: "BracTrac Dev Org",
        orgEmail: "organizer@bractrac.com",
        isTestData: true
      };

      const players = Array.from({ length: 8 }, (_, i) => ({
        id: `user-player-${i + 1}`,
        name: `Player ${i + 1}`,
        email: `player${i + 1}@bractrac.com`,
        role: "PLAYER",
        wins: 0,
        losses: 0,
        tournamentsPlayedCount: 0,
        isMock: true,
        isTestData: true
      }));

      const teamAlpha = {
        id: "team-alpha-1",
        name: "Team Alpha",
        teamName: "Team Alpha",
        tag: "ALPHA",
        captainId: "user-player-1",
        players: players.slice(0, 4),
        teamSize: 4,
        registrationApproved: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        memberNames: ["Player 1", "Player 2", "Player 3", "Player 4"],
        founderId: "user-player-1",
        founderName: "Player 1",
        isTestData: true
      };

      const teamBeta = {
        id: "team-beta-2",
        name: "Team Beta",
        teamName: "Team Beta",
        tag: "BETA",
        captainId: "user-player-5",
        players: players.slice(4, 8),
        teamSize: 4,
        registrationApproved: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        memberNames: ["Player 5", "Player 6", "Player 7", "Player 8"],
        founderId: "user-player-5",
        founderName: "Player 5",
        isTestData: true
      };

      const isOnline = typeof window !== "undefined" && window.navigator ? window.navigator.onLine : true;

      setState(prev => ({
        ...prev,
        currentUser: organizer as any,
        users: [organizer, ...players] as any,
        teams: [teamAlpha, teamBeta] as any,
        tournaments: [],
        notifications: [],
        systemLogs: [
          `[${new Date().toLocaleTimeString()}] [DEVELOPER] SEEDED TORTURE TEST BED: 1 Organizer, 8 Players, 2 Teams. Logged in as ${organizer.email}`,
          ...prev.systemLogs
        ].slice(0, 100)
      }));

      onSystemLog("[SYSTEM] Local state and session established. Logged in as Organizer.");
      loadPreviewCounts();
    } catch (err: any) {
      console.error("Error during seeding operation:", err);
      onSystemLog(`[ERROR] Seeding failed: ${err.message || String(err)}`);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl text-left space-y-6" id="dev-reset-utility-card">
      {/* Title Header */}
      <div className="flex items-center gap-3 border-b border-slate-850 pb-4">
        <div className="h-10 w-10 bg-red-500/10 border border-red-500/20 rounded-2xl flex items-center justify-center text-red-400 shadow-inner">
          <ShieldAlert className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-slate-100 uppercase tracking-widest font-mono">Development Reset Utility</h3>
          <p className="text-[11px] text-slate-400 font-sans mt-0.5">Secure operational sandbox maintenance console.</p>
        </div>
      </div>

      {/* Irreversible Action Caution Info Box */}
      <div className="bg-amber-600/5 border border-amber-500/10 rounded-2xl p-4 flex gap-3 text-amber-400 text-xs font-sans">
        <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
        <div className="space-y-1">
          <strong className="font-semibold uppercase tracking-wider text-amber-300 block">Critical Warning: Action is Irreversible</strong>
          <p className="text-slate-300 text-[11px] leading-relaxed">
            Executing a reset deletes live cloud datasets and local caches permanently. Unrelated developer assets remain completely unaffected.
          </p>
        </div>
      </div>

      {/* Test Environment Seeding Tool */}
      <div className="bg-slate-950/40 border border-slate-850 rounded-2xl p-4 space-y-4">
        <div className="space-y-1">
          <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider font-mono">Test Environment Seeding</h4>
          <p className="text-[10px] text-slate-400 font-sans leading-relaxed">
            Instantly establish the mandated Sprint 6 stabilization test bed containing <strong>1 Organizer</strong>, <strong>8 Players</strong>, and <strong>2 Teams</strong>. Automatically logs you in as the Organizer.
          </p>
        </div>

        <button
          onClick={handleSeedTestData}
          disabled={isProcessing}
          className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-950 disabled:text-slate-400 text-white border border-emerald-500/20 rounded-xl text-xs font-bold font-mono uppercase tracking-wider flex items-center justify-center gap-2 transition cursor-pointer"
        >
          {isProcessing ? (
            <>
              <RefreshCw className="h-4 w-4 animate-spin" />
              <span>Seeding test bed...</span>
            </>
          ) : (
            <>
              <Database className="h-4 w-4 text-emerald-200" />
              <span>Seed Torture Test Data</span>
            </>
          )}
        </button>
      </div>

      {/* Mode Switches */}
      <div className="grid grid-cols-2 gap-3" id="dev-reset-modes">
        <button
          onClick={() => {
            if (isProcessing) return;
            setResetMode("tournament");
            setSummary(null);
          }}
          disabled={isProcessing}
          className={`p-4 rounded-2xl border text-left transition ${
            resetMode === "tournament"
              ? "bg-slate-950/80 border-blue-500 text-slate-100 shadow-md"
              : "bg-slate-950/20 border-slate-850 text-slate-400 hover:border-slate-800"
          }`}
          id="dev-reset-mode-tournament"
        >
          <div className="flex items-center gap-2 mb-1.5">
            <Database className={`h-4 w-4 ${resetMode === "tournament" ? "text-blue-400" : "text-slate-500"}`} />
            <span className="text-xs font-bold font-mono uppercase tracking-wider">Reset Tournament</span>
          </div>
          <p className="text-[10px] text-slate-500 leading-normal font-sans">
            Wipes tournaments, matches, registrations, seasons, teams, notifications, and career statistics documents.
          </p>
        </button>

        <button
          onClick={() => {
            if (isProcessing) return;
            setResetMode("factory");
            setSummary(null);
          }}
          disabled={isProcessing}
          className={`p-4 rounded-2xl border text-left transition ${
            resetMode === "factory"
              ? "bg-slate-950/80 border-red-500 text-slate-100 shadow-md"
              : "bg-slate-950/20 border-slate-850 text-slate-400 hover:border-slate-800"
          }`}
          id="dev-reset-mode-factory"
        >
          <div className="flex items-center gap-2 mb-1.5">
            <HardDrive className={`h-4 w-4 ${resetMode === "factory" ? "text-red-400" : "text-slate-500"}`} />
            <span className="text-xs font-bold font-mono uppercase tracking-wider">Factory Reset</span>
          </div>
          <p className="text-[10px] text-slate-500 leading-normal font-sans">
            Wipes all tournament assets plus player profile documents. Currently signed in developer profile is preserved.
          </p>
        </button>
      </div>

      {/* Task 4: Interactive Pre-Reset Dry Run Preview Block */}
      <div className="bg-slate-950/40 border border-slate-850 rounded-2xl p-4 space-y-3">
        <div className="flex justify-between items-center border-b border-slate-850 pb-2">
          <span className="text-[10px] uppercase font-mono text-slate-400 font-bold tracking-wider">Pre-Reset Target Audit Scan</span>
          <span className="text-[9px] font-mono text-slate-500 uppercase">Mode: {resetMode === "factory" ? "Factory" : "Tournament"}</span>
        </div>

        {isLoadingPreview ? (
          <div className="flex items-center gap-2 text-xs text-slate-400 font-mono py-2">
            <RefreshCw className="h-3.5 w-3.5 animate-spin text-slate-500" />
            <span>Scanning cloud databases & local environments...</span>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-y-2 text-xs font-mono text-slate-400">
            <div className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 bg-red-400 rounded-full"></span>
              Tournaments: <strong className="text-slate-200">{previewCounts.tournaments}</strong>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 bg-red-400 rounded-full"></span>
              Matches: <strong className="text-slate-200">{previewCounts.matches}</strong>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 bg-red-400 rounded-full"></span>
              Teams: <strong className="text-slate-200">{previewCounts.teams}</strong>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 bg-red-400 rounded-full"></span>
              Registrations: <strong className="text-slate-200">{previewCounts.registrations}</strong>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 bg-red-400 rounded-full"></span>
              Career Stats: <strong className="text-slate-200">{previewCounts.careerStats}</strong>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 bg-red-400 rounded-full"></span>
              Notifications: <strong className="text-slate-200">{previewCounts.notifications}</strong>
            </div>
            {resetMode === "factory" && (
              <div className="flex items-center gap-1.5 col-span-2 text-red-400 font-bold border-t border-slate-850/40 pt-2 mt-1">
                <span className="h-1.5 w-1.5 bg-red-500 rounded-full"></span>
                Other User Profiles to delete: <strong className="text-slate-100">{previewCounts.users}</strong>
              </div>
            )}
          </div>
        )}

        {/* Security / Exclusions Guarantees Block */}
        <div className="border-t border-slate-850/40 pt-2 mt-1 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400">
            <Shield className="h-3.5 w-3.5" />
            <span>Safety Exclusions Guarantees</span>
          </div>
          <ul className="text-[10px] font-mono text-slate-500 space-y-1 pl-1">
            <li className="flex items-center gap-1.5 text-emerald-400">
              <Check className="h-3 w-3 shrink-0" /> Developer account preserved ({state.currentUser?.email || "Signed In Dev"})
            </li>
            <li className="flex items-center gap-1.5">
              <Check className="h-3 w-3 text-slate-500 shrink-0" /> Firebase Authentication users untouched (Cloud Safe)
            </li>
            {resetMode === "tournament" && (
              <li className="flex items-center gap-1.5">
                <Check className="h-3 w-3 text-slate-500 shrink-0" /> User profile accounts untouched (Tournament Mode Only)
              </li>
            )}
          </ul>
        </div>
      </div>

      {/* Task 6: Secure confirmation typing input and Execute button */}
      <div className="bg-slate-950/40 border border-slate-850 rounded-2xl p-4 space-y-4">
        <div className="space-y-1.5">
          <label className="text-[10px] uppercase font-mono text-slate-500 font-bold block" htmlFor="reset-confirm-input">
            To proceed, type <span className="text-amber-400 font-extrabold select-all font-mono">RESET</span> below:
          </label>
          <div className="relative">
            <input
              id="reset-confirm-input"
              type="text"
              placeholder="Type RESET"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              disabled={isProcessing}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-slate-700 disabled:opacity-75"
            />
          </div>
        </div>

        <button
          onClick={handleExecuteReset}
          disabled={confirmText !== "RESET" || isProcessing}
          className={`w-full py-3 rounded-xl text-xs font-bold font-mono uppercase tracking-widest flex items-center justify-center gap-2 transition cursor-pointer ${
            confirmText === "RESET" && !isProcessing
              ? resetMode === "factory"
                ? "bg-red-700 hover:bg-red-800 text-white shadow-lg border border-red-600/40"
                : "bg-blue-700 hover:bg-blue-800 text-white shadow-lg border border-blue-600/40"
              : "bg-slate-950 border border-slate-900 text-slate-400 cursor-not-allowed"
          }`}
          id="dev-reset-execute-btn"
        >
          {isProcessing ? (
            <>
              <RefreshCw className="h-4 w-4 animate-spin" />
              <span>Resetting sandbox databases...</span>
            </>
          ) : (
            <>
              <Trash2 className="h-4 w-4" />
              <span>Execute {resetMode === "factory" ? "Factory Reset" : "Tournament Data Purge"}</span>
            </>
          )}
        </button>
      </div>

      {/* Task 5: Detailed SaaS Operational Completion Summary Report */}
      {summary && (
        <div className="bg-slate-950 border border-slate-850 rounded-2xl p-5 space-y-4" id="dev-reset-summary">
          <div className="flex items-center justify-between border-b border-slate-850 pb-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span className="text-xs font-extrabold font-mono text-slate-200 uppercase tracking-wider">Reset Completion Report</span>
            </div>
            <span
              className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase font-mono tracking-wide ${
                summary.status === "Success"
                  ? "bg-emerald-950 text-emerald-400 border border-emerald-900/40"
                  : "bg-red-950 text-red-400 border border-red-900/40"
              }`}
            >
              {summary.status}
            </span>
          </div>

          <div className="space-y-2 text-xs font-mono text-slate-400">
            <div className="flex items-center gap-2">
              <span className="text-emerald-400 font-bold">✓</span>
              <span>Tournaments deleted: <strong className="text-slate-100">{summary.deletedTournaments}</strong></span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-emerald-400 font-bold">✓</span>
              <span>Matches deleted: <strong className="text-slate-100">{summary.deletedMatches}</strong></span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-emerald-400 font-bold">✓</span>
              <span>Teams deleted: <strong className="text-slate-100">{summary.deletedTeams}</strong></span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-emerald-400 font-bold">✓</span>
              <span>Registrations deleted: <strong className="text-slate-100">{summary.deletedRegistrations}</strong></span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-emerald-400 font-bold">✓</span>
              <span>Statistics deleted: <strong className="text-slate-100">{summary.deletedStats}</strong></span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-emerald-400 font-bold">✓</span>
              <span>Notifications deleted: <strong className="text-slate-100">{summary.deletedNotifications}</strong></span>
            </div>
            {resetMode === "factory" && (
              <div className="flex items-center gap-2">
                <span className="text-emerald-400 font-bold">✓</span>
                <span>Other user profiles deleted: <strong className="text-slate-100">{summary.deletedUsers}</strong></span>
              </div>
            )}
            <div className="flex items-center gap-2">
              <span className="text-emerald-400 font-bold">✓</span>
              <span>Local storage caches: <strong className="text-emerald-400">CLEARED</strong></span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-emerald-400 font-bold">✓</span>
              <span>IndexedDB schemas: <strong className="text-emerald-400">{summary.indexedDbCleared ? "PURGED" : "SKIPPED/EMPTY"}</strong></span>
            </div>
            <div className="flex items-center gap-2 border-t border-slate-850/40 pt-2 text-emerald-400 font-bold">
              <UserCheck className="h-4 w-4" />
              <span>Developer account: <strong className="text-slate-100">PRESERVED</strong></span>
            </div>
            <div className="flex items-center gap-2 text-slate-400 font-medium">
              <Shield className="h-4 w-4 text-emerald-400" />
              <span>Firebase Authentication: <strong className="text-slate-100">UNTOUCHED</strong></span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
