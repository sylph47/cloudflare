/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { UserRole, BracketChampState, Tournament, Match, MatchScreenshot, UserProfile, Team, TournamentStatus, MatchStatus, TournamentFormat, Round, Group, GrandFinalFormat, StaffRole, StaffMember, AuditLog, NotificationCategory, AppNotification, Stage } from "./types";
import { getInitialState, loadState, saveState, getDevUser } from "./data/initialState";
import { Header } from "./components/Header";
import { BRAND_CONFIG } from "./config/brandConfig";
import { LoginAuth } from "./components/LoginAuth";
import { authService } from "./services/api/auth.service";
import { tournamentService, normalizeTournamentDto, UpdateTournamentDto } from "./services/api/tournament.service";
import { teamService } from "./services/api/team.service";
import { matchService } from "./services/api/match.service";
import { officialService } from "./services/api/official.service";
import { OrganizerDashboard } from "./components/OrganizerDashboard";
import { PlayerDashboard } from "./components/PlayerDashboard";
import { TeamDashboard } from "./components/TeamDashboard";
import { TournamentDetails } from "./components/TournamentDetails";
import { MatchDetailsModal } from "./components/MatchDetailsModal";
import { MatchControlPanel } from "./components/MatchControlPanel";
import { PublicHub } from "./components/PublicHub";
import { PublicTournamentPage } from "./components/PublicTournamentPage";
import { ProfileModal } from "./components/ProfileModal";
import { UnifiedPlayerProfileView } from "./components/profile/UnifiedPlayerProfileView";
import { AdminConsole } from "./components/AdminConsole";
import { MobileBottomNav } from "./components/MobileBottomNav";
import * as permissions from "./utils/permissionService";
import { propagateAdvancements, generateNextSwissRound, propagateGroupStageToPlayoffs, propagateDoubleElimination, generateGroupStageAndPlayoffs } from "./utils/bracketGenerator";
import { TournamentEngineFactory } from "./utils/tournamentEngine";
import { validateMatchScore, GAME_RULES, gameSupportsDraws, resolveGameRules, resolveEffectiveMatchFormat } from "./utils/gameRules";
import { isOnlineOrEsportsTournament } from "./utils/tournamentResourceRules";
import { isMatchPlayable, checkAndCloseRegistration, getMatchLockedReason } from "./utils/lifecycleService";
import { XCircle, Activity, Compass, Trophy, User, Laptop, Code, FileText, List, Users, Gamepad2, Sparkles, Sliders, TrendingUp, Loader2, AlertTriangle, RotateCcw, Search, Filter, Archive, Copy, ArrowRight, PlusCircle, ExternalLink } from "lucide-react";
import { ConfirmationModal } from "./components/ConfirmationModal";
import { getTournamentMetrics } from "./utils/tournamentMetrics";
import { FEATURE_FLAGS } from "./utils/featureFlags";
import { parseAppRouteFromUrl } from "./utils/routeParser";
import { TestRunnerDashboard } from "./components/TestRunnerDashboard";
import { AccountSettings } from "./components/AccountSettings";
import { IdentityService } from "./components/IdentityService";
import { SimulationViewer } from "./components/developer/SimulationViewer";
import { DeveloperResetUtility } from "./components/developer/DeveloperResetUtility";
import { DeveloperSuite } from "./components/developer/DeveloperSuite";
import { SHOWCASE_MODE } from "./config/showcase";
import {
  getShowcaseState,
  isShowcasePath,
  getShowcaseExperienceFromPath,
  getPlaygroundEnabled,
  setPlaygroundEnabled,
  clearAllDemoCaches,
  setStoredShowcaseExperience,
  getStoredShowcaseExperience,
  isShowcaseModeActive,
  isBackendTournament,
  reconcileLiveTournaments,
  hasTournamentOrganizerAccess,
} from "./demo/showcaseManager";
import { ShowcaseBanner } from "./components/ShowcaseBanner";
import { ChooseExperienceModal } from "./components/ChooseExperienceModal";
import { RefereeOnboardingModal } from "./components/RefereeOnboardingModal";
import { ShowcaseLanding } from "./components/ShowcaseLanding";
import { NotificationCenter } from "./components/NotificationCenter";
import { NotificationPreferencesComponent } from "./components/NotificationPreferences";
import { eventDispatcher } from "./notificationEvents";
import { createNotificationFromEvent, mapEventToCategory, shouldDeliverNotification, generateNextMatchETA, triggerLiveETAUpdates } from "./notificationEngine";
import { NotificationPreferences, DEFAULT_PREFERENCES } from "./notificationTypes";
import { motion, AnimatePresence } from "motion/react";
import { Crown, X, ClipboardList, UserCheck, GitFork, Award, ShieldAlert, Cpu, Megaphone, Bell } from "lucide-react";
import { notificationSoundManager } from "./notificationSoundManager";
import { schedulerService } from "./services/schedulerService";
import { notificationService } from "./services/api/notification.service";
import { deepLinkService } from "./services/deepLinkService";
import { findMatchInTournament } from "./utils/matchLookup";
import { usePlayerWorkspace } from "./hooks/usePlayerWorkspace";
import { getOfficialFixtureBuckets, isTournamentClosed } from "./utils/officialAssignments";
import { hydrateGameCatalogFromBackend } from "./services/api/game.service";
import { runBackendStageAdvancement, runBackendPlayoffPropagation, mergeTournamentPreservingStageQualifiers } from "./utils/stageAdvancement";

// --- GLOBAL ERROR CAPTURING AND REPORTING SYSTEM ---
const globalErrors: Array<{ type: string; message: string; source?: string; lineno?: number; colno?: number; stack?: string }> = [];

if (typeof window !== "undefined") {
  window.onerror = function (message, source, lineno, colno, error) {
    const err = {
      type: "Uncaught Exception",
      message: String(message),
      source: String(source),
      lineno,
      colno,
      stack: error?.stack
    };
    globalErrors.push(err);
    console.error("DEBUG TOOL EXPOSE ERROR:", err);
    
    // Attempt dynamic paint to assist when React completely unmounts
    const devOverlay = document.getElementById("dev-diagnostics-overlay");
    if (devOverlay) {
      devOverlay.style.display = "block";
      const logs = devOverlay.querySelector("#dev-error-logs");
      if (logs) {
        logs.innerHTML += `<div class="p-3 bg-red-950/40 border border-red-800 rounded-lg text-left font-mono">
          <strong class="text-red-400 font-extrabold">[${err.type}]</strong> ${err.message}<br/>
          <span class="text-slate-400 text-[10px]">File: ${err.source}:${err.lineno}:${err.colno}</span>
          ${err.stack ? `<pre class="mt-2 p-2 bg-black text-[9px] text-slate-300 overflow-auto whitespace-pre-wrap">${err.stack}</pre>` : ""}
        </div>`;
      }
    }
  };

  window.onunhandledrejection = function (event) {
    const err = {
      type: "Unhandled Promise Rejection",
      message: String(event.reason?.message || event.reason),
      stack: event.reason?.stack
    };
    globalErrors.push(err);
    console.error("DEBUG TOOL EXPOSE REJECTION:", err);

    const devOverlay = document.getElementById("dev-diagnostics-overlay");
    if (devOverlay) {
      devOverlay.style.display = "block";
      const logs = devOverlay.querySelector("#dev-error-logs");
      if (logs) {
        logs.innerHTML += `<div class="p-3 bg-red-950/40 border border-red-800 rounded-lg text-left font-mono">
          <strong class="text-amber-400 font-extrabold">[${err.type}]</strong> ${err.message}<br/>
          ${err.stack ? `<pre class="mt-2 p-2 bg-black text-[9px] text-slate-300 overflow-auto whitespace-pre-wrap">${err.stack}</pre>` : ""}
        </div>`;
      }
    }
  };
}

// --- REACT ERROR BOUNDARY COMPONENT ---
interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: React.ErrorInfo | null;
}

class DiagnosticErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, error: null, errorInfo: null };

  constructor(props: { children: React.ReactNode }) {
    super(props);
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    this.setState({ errorInfo });
    console.error("DiagnosticErrorBoundary caught an error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-8 bg-red-950/30 border border-red-900 rounded-3xl max-w-3xl mx-auto my-12 text-left space-y-4 shadow-2xl">
          <div className="flex items-center gap-3">
            <XCircle className="h-8 w-8 text-red-400" />
            <div>
              <h2 className="text-base font-bold text-red-400">An unexpected error occurred</h2>
              <p className="text-xs text-slate-400">We had trouble rendering this section. Please try reloading or resetting the workspace if the issue persists.</p>
            </div>
          </div>

          <details className="group border border-slate-800 rounded-xl bg-slate-950/80 overflow-hidden">
            <summary className="p-3 text-xs text-slate-400 hover:text-slate-200 cursor-pointer select-none font-mono font-medium flex items-center justify-between">
              <span>View Technical Details</span>
              <span className="text-[10px] group-open:rotate-180 transition-transform">▼</span>
            </summary>
            <div className="p-4 border-t border-slate-850 space-y-3 font-mono text-[11px] text-slate-400">
              <p className="text-red-300 font-bold">Error: {this.state.error?.message}</p>
              {this.state.error?.stack && (
                <div className="space-y-1">
                  <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">Trace:</p>
                  <pre className="p-3 bg-black text-[10px] rounded-lg overflow-auto max-h-40 whitespace-pre-wrap leading-relaxed">
                    {this.state.error.stack}
                  </pre>
                </div>
              )}
            </div>
          </details>

          <div className="flex gap-3 pt-2">
            <button
              onClick={() => {
                window.location.reload();
              }}
              className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white font-sans text-xs font-bold rounded-lg transition"
              type="button"
            >
              Reload Page
            </button>
            <button
              onClick={() => {
                localStorage.removeItem("bracket_champ_state");
                window.location.reload();
              }}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-red-400 border border-slate-800 font-sans text-xs font-bold rounded-lg transition"
              type="button"
            >
              Reset Workspace & Restart
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

class SilentErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("SilentErrorBoundary caught notification render error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

const ToastAutoDismiss: React.FC<{ id: string; onDismiss: (id: string) => void }> = ({ id, onDismiss }) => {
  React.useEffect(() => {
    const timer = setTimeout(() => {
      onDismiss(id);
    }, 4000);
    return () => clearTimeout(timer);
  }, [id, onDismiss]);
  return null;
};

export default function App() {
  // --- GLOBAL AUTH INITIALIZATION / LOADING STATE ---
  const [isAuthInitializing, setIsAuthInitializing] = React.useState<boolean>(true);

  // --- MODULE ISOLATION REGISTER STATES ---
  const [enabledModules, setEnabledModules] = React.useState<Record<string, boolean>>({
    auth: true,
    players: true,
    teams: true,
    tournaments: true,
    brackets: true,
    schedules: true,
    results: true,
    settings: true
  });

  const toggleModule = (moduleKey: string) => {
    setEnabledModules(prev => ({
      ...prev,
      [moduleKey]: !prev[moduleKey]
    }));
  };

  // --- SHOWCASE MODE STATES ---
  const [showcaseExperience, setShowcaseExperience] = React.useState<'landing' | 'player' | 'organizer' | 'visitor' | 'official' | null>(null);
  const showcaseExperienceRef = React.useRef(showcaseExperience);
  showcaseExperienceRef.current = showcaseExperience;
  const [playgroundEnabled, setPlaygroundEnabledState] = React.useState<boolean>(() => getPlaygroundEnabled());
  const [isChooseExperienceOpen, setIsChooseExperienceOpen] = React.useState(false);
  const playgroundDiagRef = React.useRef<{
    playgroundEnabled: boolean;
    userId?: string;
    isMock?: boolean;
    tournamentId: string | null;
  }>({
    playgroundEnabled,
    userId: undefined,
    isMock: undefined,
    tournamentId: null,
  });

  React.useEffect(() => {
    const syncPlayground = (e: any) => {
      console.log("[SHOWCASE_DIAG][bc-playground-toggle]", {
        eventDetail: e?.detail,
        reactPlaygroundEnabled: playgroundDiagRef.current.playgroundEnabled,
        sessionPlayground: typeof window !== "undefined" ? window.sessionStorage.getItem("bc_showcase_playground") : undefined,
        sessionExperience: typeof window !== "undefined" ? window.sessionStorage.getItem("bc_showcase_experience") : undefined,
        currentUserId: playgroundDiagRef.current.userId,
        currentUserIsMock: playgroundDiagRef.current.isMock,
        tournamentId: playgroundDiagRef.current.tournamentId,
      });
      const nextVal = typeof e?.detail === "boolean" ? e.detail : getPlaygroundEnabled();
      setPlaygroundEnabledState(nextVal);
    };
    window.addEventListener("bc-playground-toggle", syncPlayground);
    return () => window.removeEventListener("bc-playground-toggle", syncPlayground);
  }, []);

  // --- LOCAL PERSISTENCE FULLY REACTIVATED ---
  const [state, setState] = React.useState<BracketChampState>(() => {
    const isReset = typeof window !== "undefined" && localStorage.getItem("factoryResetCompleted") === "true";
    if (isReset) {
      const devUser = getDevUser() || {
        id: "user-developer-kau",
        name: "Kau",
        email: "kau@dev.gg",
        role: UserRole.DEVELOPER,
        passwordHash: "8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92", // "123456"
        avatarUrl: "https://api.dicebear.com/7.x/adventurer/svg?seed=Kau",
        wins: 0,
        losses: 0,
        tournamentsPlayedCount: 0,
        username: "kau",
        country: "GG",
        bio: "Internal Platform Developer",
        joinedDate: new Date().toISOString(),
        currentRole: "Platform Developer",
        platformRoles: ["DEVELOPER", "ORGANIZER"]
      };
      return {
        currentUser: null,
        users: [devUser as any],
        teams: [],
        tournaments: [],
        notifications: [],
        auditLogs: [],
        systemLogs: [
          `[${new Date().toLocaleTimeString()}] [DEVELOPER] COMPREHENSIVE RESET COMPLETED.`
        ]
      };
    }
    const loaded = loadState();
    const defaultUsers = [
      {
        id: "user-organizer-1",
        name: "Organizer",
        email: "organizer@bractrac.com",
        role: UserRole.ORGANIZER,
        avatarUrl: "",
        passwordHash: "5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8", // hash for "password"
        wins: 0,
        losses: 0,
        tournamentsPlayedCount: 0
      },
      {
        id: "user-player-1",
        name: "TenZ (Tyson Ngo)",
        email: "tenz@gmail.com",
        role: UserRole.PLAYER,
        avatarUrl: "",
        passwordHash: "5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8", // hash for "password"
        wins: 14,
        losses: 3,
        tournamentsPlayedCount: 4
      }
    ];

    let initializedUsers = loaded.users && loaded.users.length > 0 ? loaded.users : defaultUsers;

    if (!loaded.users || loaded.users.length === 0) {
      return {
        currentUser: null,
        users: initializedUsers,
        teams: [
          {
            id: "team-1",
            name: "Sentinels Esports",
            teamName: "Sentinels Esports",
            tag: "SEN",
            captainId: "user-player-1",
            players: [
              {
                id: "user-player-1",
                name: "TenZ (Tyson Ngo)",
                email: "tenz@gmail.com",
                role: UserRole.PLAYER,
                wins: 14,
                losses: 3,
                tournamentsPlayedCount: 4
              },
              {
                id: "user-player-zellsis",
                name: "Zellsis",
                email: "zellsis@gmail.com",
                role: UserRole.PLAYER,
                wins: 5,
                losses: 2,
                tournamentsPlayedCount: 1
              },
              {
                id: "user-player-johnqt",
                name: "johnqt",
                email: "johnqt@gmail.com",
                role: UserRole.PLAYER,
                wins: 8,
                losses: 1,
                tournamentsPlayedCount: 2
              }
            ],
            substitutePlayers: [],
            registrationApproved: true,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            memberNames: ["TenZ", "Zellsis", "johnqt"],
            founderId: "user-player-1",
            founderName: "TenZ"
          }
        ],
        tournaments: [],
        systemLogs: ["Platform state loaded with default seeds."]
      };
    }
    return {
      ...loaded,
      users: initializedUsers
    };
  });

  const lastSavedStateRef = React.useRef<string>("");

  React.useEffect(() => {
    if (SHOWCASE_MODE && showcaseExperience) {
      return; // Do not save state when Showcase Mode is active
    }
    const stringified = JSON.stringify(state);
    if (lastSavedStateRef.current === stringified) {
      return; // Skip redundant save
    }
    const success = saveState(state);
    if (!success) {
      setSaveErrorNotification("Failed to save progress locally: Browser storage is full. Please export a backup from Settings to save your tournament.");
    } else {
      setSaveErrorNotification(null);
      lastSavedStateRef.current = stringified;
    }
  }, [state, showcaseExperience]);

  // --- SHOWCASE ENGINE HELPER & ROUTING CONTROLS ---
  const verifyActionAllowed = (actionName?: string): boolean => {
    if (SHOWCASE_MODE && (showcaseExperienceRef.current || isShowcaseModeActive(state.currentUser))) {
      console.log("[SHOWCASE_DIAG][verifyActionAllowed]", {
        actionName,
        reactPlaygroundEnabled: playgroundEnabled,
        sessionPlayground: typeof window !== "undefined" ? window.sessionStorage.getItem("bc_showcase_playground") : undefined,
        sessionExperience: typeof window !== "undefined" ? window.sessionStorage.getItem("bc_showcase_experience") : undefined,
        currentUserId: state.currentUser?.id,
        currentUserIsMock: state.currentUser?.isMock,
        tournamentId: playgroundDiagRef.current.tournamentId,
      });
      const isPlayground = getPlaygroundEnabled();
      if (!isPlayground) {
        alert(`Action Blocked: Showcase is in Read-Only mode. To perform "${actionName || 'this action'}" (create/delete tournaments, generate brackets, or submit scores), please toggle "Playground Mode" to "ON" in the top banner!`);
        return false;
      }
    }
    return true;
  };

  const handleSelectShowcaseExperience = (experience: 'player' | 'organizer' | 'visitor' | 'official') => {
    if (!SHOWCASE_MODE) return;
    setShowcaseExperience(experience);
    showcaseExperienceRef.current = experience;
    setStoredShowcaseExperience(experience);
    const demoState = getShowcaseState(experience);
    setState(demoState);
    setIsChooseExperienceOpen(false);
    _setSelectedTournamentId(null);
    setIsTournamentViewActive(false);
    setIsSpectatorMode(false);
    setSelectedMatch(null);
    setViewingProfileId(null);
    setViewingProfileType(null);
    setViewingProfileNameFallback(null);
    setShowLogin(false);
    setShowAdminConsole(false);
    setTournamentLoadError(null);
    setIsTournamentLoading(false);
    setIsTournamentsPageActive(false);
    setShowPublicHub(experience === 'visitor');

    // Sync activePerspective and activeTab
    if (experience === 'player') {
      setActivePerspective('player');
      setActiveTab('home');
    } else if (experience === 'organizer') {
      setActivePerspective('organizer');
      setActiveTab('dashboard');
    } else if (experience === 'official') {
      setActivePerspective('official');
      setActiveTab('assigned-fixtures');
      setSelectedOfficiatingMatch(null);
      setSelectedOfficiatingTournament(null);
    } else {
      setActivePerspective('guest');
      setActiveTab('home');
    }

    addSystemLog(`[SHOWCASE] Switched to ${experience.toUpperCase()} mode. Playground Mode is ${getPlaygroundEnabled() ? "ACTIVE" : "OFF"}.`);
  };

  const handleExitShowcase = () => {
    setShowcaseExperience(null);
    showcaseExperienceRef.current = null;
    setStoredShowcaseExperience(null);
    clearAllDemoCaches();
    setPlaygroundEnabled(false);
    setPlaygroundEnabledState(false);
    setIsTournamentsPageActive(false);
    window.history.pushState(null, "", "/");
    
    // Reload original non-demo state
    const originalState = loadState();
    setState(originalState);
    
    if (originalState.currentUser) {
      if (originalState.currentUser.role === UserRole.DEVELOPER) {
        setActivePerspective('developer');
      } else if (originalState.currentUser.role === UserRole.ORGANIZER) {
        setActivePerspective('organizer');
      } else {
        setActivePerspective('player');
      }
    } else {
      setActivePerspective('guest');
    }
    
    addSystemLog("[SHOWCASE] Exited Showcase Mode. Loaded production/saved state.");
  };

  const handleResetShowcase = () => {
    if (showcaseExperience && showcaseExperience !== 'landing') {
      const freshDemo = getShowcaseState(showcaseExperience);
      setState(freshDemo);
      addSystemLog("[SHOWCASE] Demo data has been reset to default states.");
    }
  };

  // 1. Initial Path Routing on Mount
  React.useEffect(() => {
    if (!SHOWCASE_MODE) return;
    const path = window.location.pathname;
    if (isShowcasePath(path)) {
      const exp = getShowcaseExperienceFromPath(path);
      if (exp) {
        handleSelectShowcaseExperience(exp);
      } else if (path === "/showcase") {
        setIsChooseExperienceOpen(false);
        setShowcaseExperience('landing');
      }
    }
  }, []);

  // 2. Sync URL pathname when experience changes
  React.useEffect(() => {
    if (!SHOWCASE_MODE) return;
    if (showcaseExperience) {
      const targetPath = showcaseExperience === 'landing' ? "/showcase" : `/showcase/${showcaseExperience}`;
      if (window.location.pathname !== targetPath) {
        window.history.pushState(null, "", targetPath);
      }
    }
  }, [showcaseExperience]);

  const [saveErrorNotification, setSaveErrorNotification] = React.useState<string | null>(null);

  React.useEffect(() => {
    const checkDeadlines = () => {
      let changed = false;
      const updatedTournaments = state.tournaments.map(t => {
        const { updated, tournament: updatedT } = checkAndCloseRegistration(t);
        if (updated) {
          changed = true;
          return updatedT;
        }
        return t;
      });
      if (changed) {
        setState(prev => ({
          ...prev,
          tournaments: updatedTournaments
        }));
      }
    };
    checkDeadlines();
    const timer = setInterval(checkDeadlines, 10000);
    return () => clearInterval(timer);
  }, [state.tournaments]);

  const [tabSyncNotification, setTabSyncNotification] = React.useState<string | null>(null);
  const tabSyncTimerRef = React.useRef<any>(null);

  React.useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (SHOWCASE_MODE && (showcaseExperienceRef.current || isShowcasePath(window.location.pathname))) {
        return;
      }
      if (e.key === "bracket_champ_state" && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (parsed && typeof parsed === "object") {
            setState(prevState => ({
              ...parsed,
              // If the current session has an authenticated user and active live tournaments, do not overwrite with stale local tournaments
              tournaments: (prevState.currentUser && prevState.tournaments && prevState.tournaments.length > 0)
                ? prevState.tournaments
                : (parsed.tournaments || prevState.tournaments),
              currentUser: prevState.currentUser // Keep current session
            }));
            setTabSyncNotification("Tournament updated in another tab");
            if (tabSyncTimerRef.current) {
              clearTimeout(tabSyncTimerRef.current);
            }
            tabSyncTimerRef.current = setTimeout(() => {
              setTabSyncNotification(null);
              tabSyncTimerRef.current = null;
            }, 4000);
          }
        } catch (err) {
          console.error("Storage sync failed", err);
        }
      }
    };

    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.removeEventListener("storage", handleStorageChange);
      if (tabSyncTimerRef.current) {
        clearTimeout(tabSyncTimerRef.current);
      }
    };
  }, []);

  // --- AUTH SESSION RESTORATION & SYNC ENGINE ---
  React.useEffect(() => {
    let resolved = false;
    const finishAuthInit = () => {
      if (!resolved) {
        resolved = true;
        setIsAuthInitializing(false);
      }
    };

    // Safety fallback timer (max 4s) to ensure the UI never hangs indefinitely
    const safetyTimer = setTimeout(() => {
      finishAuthInit();
    }, 4000);

    const unsubscribe = authService.onAuthStateChanged((user) => {
      if (user) {
        if (typeof window !== "undefined") {
          localStorage.removeItem("factoryResetCompleted");
        }
        // Ensure real authenticated sessions exit any lingering showcase experience
        setShowcaseExperience(null);
        showcaseExperienceRef.current = null;
        setStoredShowcaseExperience(null);
        clearAllDemoCaches();
        setPlaygroundEnabled(false);
        setPlaygroundEnabledState(false);

        setState(prev => {
          console.log("HYDRATED APP USER:", {
            id: user.id,
            email: user.email,
            role: user.role,
            platformRoles: user.platformRoles,
            playerProfileId: (user as any).playerProfileId,
          });

          const formattedLog = `[${new Date().toLocaleTimeString()}] Session restored: ${user.name} (${user.role})`;
          
          const isAbcd = user.email && user.email.toLowerCase() === 'abcd@gmail.com';
          const effectiveRole = isAbcd ? UserRole.PLAYER : user.role;
          const existingUser = prev.users.find(u => u.id === user.id || u.email.toLowerCase() === user.email.toLowerCase());

          const mergedUser: UserProfile = {
            ...existingUser,
            ...user,
            role: effectiveRole,
            platformRoles: isAbcd ? [UserRole.PLAYER] : (user.platformRoles || [effectiveRole]),
            wins: existingUser?.wins ?? user.wins ?? 0,
            losses: existingUser?.losses ?? user.losses ?? 0,
            tournamentsPlayedCount: existingUser?.tournamentsPlayedCount ?? user.tournamentsPlayedCount ?? 0,
          };

          const hasUser = !!existingUser;
          const updatedUsers = hasUser 
            ? prev.users.map(u => (u.id === user.id || u.email.toLowerCase() === user.email.toLowerCase()) ? mergedUser : u)
            : [...prev.users, mergedUser];

          const updatedCurrentUser = mergedUser;

          return {
            ...prev,
            currentUser: updatedCurrentUser,
            users: updatedUsers,
            systemLogs: [formattedLog, ...prev.systemLogs].slice(0, 100)
          };
        });

        // Hydrate the user's teams from backend for accurate team registration and ID resolution
        teamService.getMyTeams()
          .then(userTeams => {
            if (Array.isArray(userTeams) && userTeams.length > 0) {
              console.log("[App] Hydrated user teams from backend:", userTeams.length);
              setState(prev => {
                const combined = [...userTeams];
                for (const t of prev.teams) {
                  if (!combined.some(ut => ut.id === t.id)) {
                    combined.push(t);
                  }
                }
                return {
                  ...prev,
                  teams: combined,
                };
              });
            }
          })
          .catch(err => {
            console.warn("[App] Could not fetch user teams on auth restore:", err?.message || err);
          });

        // Set perspective based on authenticated user's role
        const isAbcdUser = user.email && user.email.toLowerCase() === 'abcd@gmail.com';
        if (isAbcdUser) {
          setActivePerspective('player');
        } else if (user.role === UserRole.DEVELOPER) {
          setActivePerspective('developer');
        } else if (user.role === UserRole.ORGANIZER) {
          setActivePerspective('organizer');
        } else if ((user.role as any) === 'OFFICIAL') {
          setActivePerspective('official');
        } else {
          setActivePerspective('player');
        }
        setShowLogin(false);
        setShowPublicHub(false);
        if (selectedTournamentId && typeof window !== "undefined") {
          const p = new URLSearchParams(window.location.search);
          if (!p.get("spectate") && p.get("mode") !== "spectator") {
            setIsSpectatorMode(false);
          }
        }
      } else {
        setState(prev => {
          if (!prev.currentUser) {
            return prev;
          }
          const inShowcase =
            prev.currentUser.isMock === true ||
            (SHOWCASE_MODE && (
              Boolean(showcaseExperienceRef.current) ||
              (typeof window !== "undefined" && isShowcasePath(window.location.pathname)) ||
              Boolean(getStoredShowcaseExperience())
            ));
          if (inShowcase) {
            return prev;
          }
          const formattedLog = `[${new Date().toLocaleTimeString()}] Session cleared.`;
          const next = {
            ...prev,
            currentUser: null,
            systemLogs: [formattedLog, ...prev.systemLogs].slice(0, 100)
          };
          saveState(next);
          return next;
        });
      }

      finishAuthInit();
    });

    return () => {
      clearTimeout(safetyTimer);
      unsubscribe();
    };
  }, []);

  const initialRoute = React.useMemo(() => parseAppRouteFromUrl(), []);

  const [remoteNotification, setRemoteNotification] = React.useState<string | null>(null);
  const [selectedTournamentId, _setSelectedTournamentId] = React.useState<string | null>(
    () => (initialRoute.type === 'tournament' ? initialRoute.identifier : null)
  );
  playgroundDiagRef.current = {
    playgroundEnabled,
    userId: state.currentUser?.id,
    isMock: state.currentUser?.isMock,
    tournamentId: selectedTournamentId,
  };
  const [isTournamentViewActive, setIsTournamentViewActive] = React.useState<boolean>(
    () => initialRoute.type === 'tournament' && Boolean(initialRoute.identifier)
  );
  const [isTournamentLoading, setIsTournamentLoading] = React.useState<boolean>(
    () => initialRoute.type === 'tournament' && Boolean(initialRoute.identifier)
  );
  const [tournamentLoadError, setTournamentLoadError] = React.useState<string | null>(null);

  const setSelectedTournamentId = React.useCallback((id: string | null | ((prev: string | null) => string | null)) => {
    if (typeof id === 'function') {
      _setSelectedTournamentId((prev) => {
        const nextId = id(prev);
        if (nextId === null) {
          setIsTournamentViewActive(false);
          setIsTournamentLoading(false);
          setTournamentLoadError(null);
        } else {
          setIsTournamentViewActive(true);
        }
        return nextId;
      });
    } else {
      _setSelectedTournamentId(id);
      if (id === null) {
        setIsTournamentViewActive(false);
        setIsTournamentLoading(false);
        setTournamentLoadError(null);
      } else {
        setIsTournamentViewActive(true);
      }
    }
  }, []);

  const handleRemoteTournamentsUpdate = (remoteTournaments: Tournament[]) => {
    setState(prev => {
      let changed = false;
      const updatedTournaments = [...prev.tournaments];

      for (const remote of remoteTournaments) {
        const idx = updatedTournaments.findIndex(t => t.id === remote.id);
        if (idx === -1) {
          updatedTournaments.push(remote);
          changed = true;
        } else {
          const local = updatedTournaments[idx];
          const remoteTime = remote.updatedAt ? new Date(remote.updatedAt).getTime() : 0;
          const localTime = local.updatedAt ? new Date(local.updatedAt).getTime() : 0;
          if (remoteTime > localTime || JSON.stringify(local) !== JSON.stringify(remote)) {
            updatedTournaments[idx] = remote;
            changed = true;
          }
        }
      }

      if (!changed) return prev;

      lastUploadedStateRef.current = JSON.stringify({
        tournaments: updatedTournaments,
        teams: prev.teams,
        users: prev.users
      });

      setRemoteNotification(`Synced ${remoteTournaments.length} tournament(s) in real-time.`);
      setTimeout(() => setRemoteNotification(null), 4000);

      return {
        ...prev,
        tournaments: updatedTournaments,
        systemLogs: [`[${new Date().toLocaleTimeString()}] Real-time sync: updated tournaments from cloud.`, ...prev.systemLogs].slice(0, 100)
      };
    });
  };

  const handleRemoteTeamsUpdate = (remoteTeams: Team[]) => {
    setState(prev => {
      let changed = false;
      const updatedTeams = [...prev.teams];

      for (const remote of remoteTeams) {
        const idx = updatedTeams.findIndex(t => t.id === remote.id);
        if (idx === -1) {
          updatedTeams.push(remote);
          changed = true;
        } else {
          const local = updatedTeams[idx];
          const remoteTime = remote.updatedAt ? new Date(remote.updatedAt).getTime() : 0;
          const localTime = local.updatedAt ? new Date(local.updatedAt).getTime() : 0;
          if (remoteTime > localTime || JSON.stringify(local) !== JSON.stringify(remote)) {
            updatedTeams[idx] = remote;
            changed = true;
          }
        }
      }

      if (!changed) return prev;

      lastUploadedStateRef.current = JSON.stringify({
        tournaments: prev.tournaments,
        teams: updatedTeams,
        users: prev.users
      });

      setRemoteNotification(`Synced ${remoteTeams.length} team(s) in real-time.`);
      setTimeout(() => setRemoteNotification(null), 4000);

      return {
        ...prev,
        teams: updatedTeams,
        systemLogs: [`[${new Date().toLocaleTimeString()}] Real-time sync: updated teams from cloud.`, ...prev.systemLogs].slice(0, 100)
      };
    });
  };

  const handleRemoteUsersUpdate = (remoteUsers: UserProfile[]) => {
    setState(prev => {
      let changed = false;
      const updatedUsers = [...prev.users];

      for (const remote of remoteUsers) {
        const idx = updatedUsers.findIndex(u => u.id === remote.id);
        if (idx === -1) {
          updatedUsers.push(remote);
          changed = true;
        } else {
          const local = updatedUsers[idx];
          if (JSON.stringify(local) !== JSON.stringify(remote)) {
            updatedUsers[idx] = remote;
            changed = true;
          }
        }
      }

      if (!changed) return prev;

      lastUploadedStateRef.current = JSON.stringify({
        tournaments: prev.tournaments,
        teams: prev.teams,
        users: updatedUsers
      });

      return {
        ...prev,
        users: updatedUsers
      };
    });
  };

  const lastUploadedStateRef = React.useRef<string>("");

  // Load live tournaments from Render backend
  const fetchLiveTournaments = React.useCallback(async () => {
    if (
      (SHOWCASE_MODE && showcaseExperienceRef.current) ||
      isShowcaseModeActive(currentUserRef.current)
    ) {
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return;
    }
    try {
      const liveTourneys = await tournamentService.getTournaments();
      if (Array.isArray(liveTourneys)) {
        setState(prev => {
          // If in explicit showcase mode, never overwrite or mix live backend tournaments
          if (
            (SHOWCASE_MODE && showcaseExperienceRef.current) ||
            isShowcaseModeActive(prev.currentUser)
          ) {
            return prev;
          }
          const merged = reconcileLiveTournaments(
            prev.tournaments,
            liveTourneys,
            prev.currentUser
          );
          return {
            ...prev,
            tournaments: merged
          };
        });
      }
    } catch (err: any) {
      console.warn("[App] Live backend tournaments fetch notice:", err?.message || err);
    }
  }, [showcaseExperience]);

  React.useEffect(() => {
    fetchLiveTournaments();
  }, [fetchLiveTournaments, state.currentUser]);

  React.useEffect(() => {
    void hydrateGameCatalogFromBackend();
  }, []);

  const deletedNotifIdsRef = React.useRef<Set<string>>(new Set());
  const seenCompletionNotifIdsRef = React.useRef<Set<string>>(new Set());

  // Load live notifications from Render backend
  const fetchLiveNotifications = React.useCallback(async () => {
    if (
      !state.currentUser ||
      state.currentUser.isMock ||
      (SHOWCASE_MODE && showcaseExperienceRef.current) ||
      isShowcaseModeActive(state.currentUser)
    ) {
      return;
    }
    try {
      const response = await notificationService.getNotifications({ limit: 50 });
      const items = response?.items || [];
      if (Array.isArray(items) && items.length > 0) {
        const hasNewTournamentClosureNotif = items.some((n) => {
          if (!n || !n.id || seenCompletionNotifIdsRef.current.has(n.id) || n.isRead) {
            return false;
          }
          const titleLower = String(n.title || "").toLowerCase();
          const msgLower = String(n.message || "").toLowerCase();
          const typeUpper = String((n as any).type || "").toUpperCase();
          return (
            typeUpper === "TOURNAMENT_COMPLETED" ||
            typeUpper === "TOURNAMENT_ARCHIVED" ||
            (n.category === "Tournament" &&
              (titleLower.includes("completed") ||
                titleLower.includes("archived") ||
                msgLower.includes("has completed") ||
                msgLower.includes("has been archived")))
          );
        });
        items.forEach((n) => {
          if (n?.id) seenCompletionNotifIdsRef.current.add(n.id);
        });

        setState(prev => {
          const currentNotifs = prev.notifications || [];
          const notifMap = new Map<string, AppNotification>();
          // Existing notifications
          currentNotifs.forEach(n => notifMap.set(n.id, n));
          // Live backend notifications (upsert, respecting deleted IDs and preserving read state)
          items.forEach(n => {
            if (deletedNotifIdsRef.current.has(n.id)) return;
            const existing = notifMap.get(n.id);
            if (existing?.isRead && !n.isRead) {
              notifMap.set(n.id, { ...n, isRead: true, readAt: existing.readAt || n.readAt });
            } else {
              notifMap.set(n.id, n);
            }
          });
          const merged = Array.from(notifMap.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
          return {
            ...prev,
            notifications: merged
          };
        });

        if (hasNewTournamentClosureNotif) {
          fetchLiveTournaments();
          if (typeof window !== "undefined") {
            window.dispatchEvent(new Event("bc-refresh-invitations"));
          }
        }
      }
    } catch (err: any) {
      console.warn("[App] Live backend notifications fetch notice:", err?.message || err);
    }
  }, [state.currentUser, showcaseExperience, fetchLiveTournaments]);

  React.useEffect(() => {
    fetchLiveNotifications();
  }, [fetchLiveNotifications, state.currentUser]);

  // Periodic polling for notifications every 20 seconds when user is logged in
  React.useEffect(() => {
    if (
      !state.currentUser ||
      state.currentUser.isMock ||
      (SHOWCASE_MODE && showcaseExperienceRef.current) ||
      isShowcaseModeActive(state.currentUser)
    ) {
      return;
    }
    const interval = setInterval(() => {
      fetchLiveNotifications();
    }, 20000);
    return () => clearInterval(interval);
  }, [fetchLiveNotifications, state.currentUser, showcaseExperience]);

  // Instant notification synchronization upon backend actions (e.g. registration submitted)
  React.useEffect(() => {
    const handleSync = () => {
      fetchLiveNotifications();
    };
    window.addEventListener('sync-notifications', handleSync);
    return () => window.removeEventListener('sync-notifications', handleSync);
  }, [fetchLiveNotifications]);

  // Refresh live tournaments and invitations on window focus so completion state never stays stale
  React.useEffect(() => {
    if (
      state.currentUser?.isMock ||
      (SHOWCASE_MODE && showcaseExperienceRef.current) ||
      isShowcaseModeActive(state.currentUser)
    ) {
      return;
    }
    const handleWindowFocus = () => {
      fetchLiveTournaments();
      if (state.currentUser) {
        window.dispatchEvent(new Event("bc-refresh-invitations"));
      }
    };
    window.addEventListener("focus", handleWindowFocus);
    return () => window.removeEventListener("focus", handleWindowFocus);
  }, [fetchLiveTournaments, state.currentUser, showcaseExperience]);

  // --- BACKGROUND CLOUD PERSISTENCE AND OFFLINE WRITE QUEUE ---
  React.useEffect(() => {
    const isReset = typeof window !== "undefined" && localStorage.getItem("factoryResetCompleted") === "true";
    if (isReset) {
      return;
    }
    const isOnline = typeof window !== "undefined" && window.navigator ? window.navigator.onLine : true;
    const isAuthenticated = state.currentUser !== null;

    if (isAuthenticated && isOnline) {
      const currentStringified = JSON.stringify({
        tournaments: state.tournaments,
        teams: state.teams,
        users: state.users
      });

      if (lastUploadedStateRef.current !== currentStringified) {
        lastUploadedStateRef.current = currentStringified;
      }
    }
  }, [state]);

  const [activePerspective, setActivePerspective] = React.useState<'guest' | 'player' | 'organizer' | 'developer' | 'official'>('guest');
  // Officiating states
  const [selectedOfficiatingMatch, setSelectedOfficiatingMatch] = React.useState<Match | null>(null);
  const [selectedOfficiatingTournament, setSelectedOfficiatingTournament] = React.useState<Tournament | null>(null);
  const [activeTab, setActiveTab] = React.useState<string>(() =>
    initialRoute.type === 'tournaments' ? 'browse' : 'home'
  );

  // Synchronize notifications whenever the notifications tab is opened
  React.useEffect(() => {
    if (activeTab === 'notifications') {
      fetchLiveNotifications();
    }
  }, [activeTab, fetchLiveNotifications]);

  // Refresh live tournaments & referee invitations when entering official perspective
  React.useEffect(() => {
    if (activePerspective === 'official') {
      fetchLiveTournaments();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("bc-refresh-invitations"));
      }
    }
  }, [activePerspective, fetchLiveTournaments]);
  // Toast notifications state
  const [toasts, setToasts] = React.useState<Array<{ id: string; notification: AppNotification }>>([]);
  const [loginMode, setLoginMode] = React.useState<"login" | "signup">("signup");
  
  // Lifted state variables for notifications rendering to avoid violating Rules of Hooks inside IIFEs
  const [notifFilterCategoryPlayer, setNotifFilterCategoryPlayer] = React.useState<string>("All");
  const [notifViewModePlayer, setNotifViewModePlayer] = React.useState<"inbox" | "archive">("inbox");
  const [notifFilterCategoryOrg, setNotifFilterCategoryOrg] = React.useState<string>("All");
  const [notifViewModeOrg, setNotifViewModeOrg] = React.useState<"inbox" | "archive">("inbox");

  // Top-level state for Organizer "My Tournaments" directory view
  const [orgTourneySearch, setOrgTourneySearch] = React.useState<string>("");
  const [orgTourneyFilters, setOrgTourneyFilters] = React.useState<string[]>([]);
  const [orgTourneySort, setOrgTourneySort] = React.useState<string>("Newest");
  const [orgTourneyConfirm, setOrgTourneyConfirm] = React.useState<{
    isOpen: boolean;
    title: string;
    description: string;
    onConfirm: () => void;
    isDestructive?: boolean;
    confirmText?: string;
  }>({
    isOpen: false,
    title: "",
    description: "",
    onConfirm: () => {},
    isDestructive: false,
    confirmText: "Confirm"
  });

  const [showPublicHub, setShowPublicHub] = React.useState<boolean>(
    () => !initialRoute.identifier && !initialRoute.type
  );
  const [isTournamentsPageActive, setIsTournamentsPageActive] = React.useState<boolean>(
    () => initialRoute.type === 'tournaments'
  );
  const [publicPlayerIdentifier, setPublicPlayerIdentifier] = React.useState<string | null>(
    () => (initialRoute.type === 'player' ? initialRoute.identifier : null)
  );
  const [showLogin, setShowLogin] = React.useState(false);
  const [isSpectatorMode, setIsSpectatorMode] = React.useState<boolean>(
    () => initialRoute.isSpectator
  );
  const [selectedMatch, setSelectedMatch] = React.useState<Match | null>(null);
  const [activePlayerTab, setActivePlayerTab] = React.useState<'dashboard' | 'tournaments' | 'teams' | 'profile'>('dashboard');
  const [showTestDashboard, setShowTestDashboard] = React.useState(false);
  const [showAdminConsole, setShowAdminConsole] = React.useState(false);
  const [showSimulationViewer, setShowSimulationViewer] = React.useState(false);
  const [showRefereeOnboardingModal, setShowRefereeOnboardingModal] = React.useState(false);
  const [refereeInviteCode, setRefereeInviteCode] = React.useState<string>("");

  React.useEffect(() => {
    const handleCreateFromPlan = () => {
      setActivePerspective("organizer");
      setActiveTab("create-tournament");
      setShowPublicHub(false);
    };
    const handleOpenOnboarding = (e: any) => {
      if (e?.detail?.code) setRefereeInviteCode(e.detail.code);
      setShowRefereeOnboardingModal(true);
    };
    window.addEventListener("bc-create-tournament-from-plan", handleCreateFromPlan);
    window.addEventListener("bc-open-referee-onboarding", handleOpenOnboarding);
    return () => {
      window.removeEventListener("bc-create-tournament-from-plan", handleCreateFromPlan);
      window.removeEventListener("bc-open-referee-onboarding", handleOpenOnboarding);
    };
  }, []);

  const isDevEnv = React.useMemo(() => {
    return !!(
      (import.meta as any).env?.DEV ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1" ||
      window.location.hostname.includes("ais-dev")
    );
  }, []);

  const roleCapabilities = React.useMemo(() => {
    const user = state.currentUser;
    if (!user) {
      return {
        isGuest: true,
        isExactDev: false,
        canUseOrganizer: false,
        canUseOfficial: false,
        canUsePlayer: false,
      };
    }

    const emailLower = user.email?.toLowerCase() || "";
    const isRestrictedPlayerAccount = emailLower === "abcd@gmail.com";
    const rolesUpper = new Set<string>([
      String(user.role || "").toUpperCase(),
      ...(Array.isArray(user.platformRoles)
        ? user.platformRoles.map((r) => String(r).toUpperCase())
        : []),
    ]);

    const isExactDev = emailLower === "kau@dev.gg" && rolesUpper.has("DEVELOPER");

    const canUseOrganizer =
      !isRestrictedPlayerAccount &&
      (rolesUpper.has("ORGANIZER") ||
        rolesUpper.has("DEVELOPER") ||
        Boolean(user.organizerProfileId));

    const isAssignedTournamentOfficial =
      !isRestrictedPlayerAccount &&
      state.tournaments.some(
        (t) =>
          Array.isArray(t.officials) &&
          t.officials.some(
            (o: any) =>
              o.userId === user.id ||
              (o.email && o.email.toLowerCase() === emailLower)
          )
      );

    const canUseOfficial =
      !isRestrictedPlayerAccount &&
      (rolesUpper.has("OFFICIAL") ||
        rolesUpper.has("REFEREE") ||
        user.currentRole === "Match Official" ||
        isAssignedTournamentOfficial ||
        (SHOWCASE_MODE && showcaseExperience === "official"));

    return {
      isGuest: false,
      isExactDev,
      canUseOrganizer,
      canUseOfficial,
      canUsePlayer: true,
    };
  }, [state.currentUser, state.tournaments, showcaseExperience]);

  const playerWorkspace = usePlayerWorkspace({
    currentUser: state.currentUser,
    tournaments: state.tournaments,
    teams: state.teams,
    users: state.users,
  });

  // --- COMPREHENSIVE ROLE ROUTE SECURITY GUARD ---
  React.useEffect(() => {
    if (!state.currentUser) {
      // Guest security boundaries
      const allowedGuestTabs = ['home', 'browse'];
      if (!allowedGuestTabs.includes(activeTab)) {
        setActiveTab('home');
      }
      if (activePerspective !== 'guest') {
        setActivePerspective('guest');
      }
      return;
    }

    if (roleCapabilities.isExactDev) {
      // Developer role is strictly for developer tools and developer sub-tabs; no impersonation
      if (activePerspective !== 'developer') {
        setActivePerspective('developer');
      }
      const allowedDevTabs = ['developer-tools', 'simulation', 'diagnostics', 'tools', 'dashboard'];
      if (!allowedDevTabs.includes(activeTab)) {
        setActiveTab('developer-tools');
      }
      return;
    }

    const adminTabs = ['dashboard', 'my-tournaments', 'create-tournament', 'analytics'];
    const allowedPlayerTabs = [
      'home', 'my-dashboard', 'browse', 'my-registrations',
      'my-teams', 'my-matches', 'notifications', 'profile', 'settings'
    ];
    const allowedOrgTabs = [
      'dashboard', 'my-tournaments', 'create-tournament',
      'analytics', 'notifications', 'profile', 'settings'
    ];
    const allowedOfficialTabs = [
      'assigned-fixtures', 'notifications', 'profile', 'settings'
    ];

    // Enforce perspective access without snapping valid multi-role switches back
    if (activePerspective === 'guest' || activePerspective === 'developer') {
      const fallbackPerspective = roleCapabilities.canUseOrganizer
        ? 'organizer'
        : roleCapabilities.canUseOfficial && (String(state.currentUser.role || "").toUpperCase() === 'OFFICIAL' || (SHOWCASE_MODE && showcaseExperience === 'official'))
          ? 'official'
          : 'player';
      setActivePerspective(fallbackPerspective);
      return;
    }

    if (activePerspective === 'organizer' && !roleCapabilities.canUseOrganizer) {
      const warningLog = `[SECURITY WARNING] Competitor ${state.currentUser.email} attempted unauthorized access to administrative controls.`;
      console.warn(warningLog);
      addSystemLog(warningLog);
      setActivePerspective('player');
      setActiveTab('home');
      return;
    }

    if (activePerspective === 'official' && !roleCapabilities.canUseOfficial) {
      const warningLog = `[SECURITY WARNING] Competitor ${state.currentUser.email} attempted unauthorized access to official workspace.`;
      console.warn(warningLog);
      addSystemLog(warningLog);
      setActivePerspective('player');
      setActiveTab('home');
      return;
    }

    // Validate activeTab against the active authorized perspective
    if (activePerspective === 'player') {
      if (!roleCapabilities.canUseOrganizer && adminTabs.includes(activeTab)) {
        const warningLog = `[SECURITY WARNING] Competitor ${state.currentUser.email} attempted unauthorized access to administrative controls.`;
        console.warn(warningLog);
        addSystemLog(warningLog);
        setActiveTab('home');
      } else if (!allowedPlayerTabs.includes(activeTab)) {
        setActiveTab('home');
      }
    } else if (activePerspective === 'organizer') {
      if (!allowedOrgTabs.includes(activeTab)) {
        setActiveTab('dashboard');
      }
    } else if (activePerspective === 'official') {
      if (!allowedOfficialTabs.includes(activeTab)) {
        setActiveTab('assigned-fixtures');
      }
    }
  }, [state.currentUser, activeTab, activePerspective, roleCapabilities, showcaseExperience]);

  const logAuditEvent = React.useCallback((action: string, entity: string, entityId: string) => {
    const newLog: AuditLog = {
      id: `audit-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      timestamp: new Date().toISOString(),
      user: state.currentUser?.email || "anonymous-admin@bractrac.com",
      action,
      entity,
      entityId,
      ipPlaceholder: "192.168.1.12",
      devicePlaceholder: "Chrome 125 / macOS"
    };
    setState(prev => ({
      ...prev,
      auditLogs: [newLog, ...(prev.auditLogs || [])]
    }));
  }, [state.currentUser]);

  // Profile modal state
  const [viewingProfileId, setViewingProfileId] = React.useState<string | null>(null);
  const [viewingProfileType, setViewingProfileType] = React.useState<'player' | 'team' | 'organizer' | null>(null);
  const [viewingProfileNameFallback, setViewingProfileNameFallback] = React.useState<string | null>(null);
  const [viewingProfileMatchContext, setViewingProfileMatchContext] = React.useState<any | null>(null);

  const handleViewProfile = (id: string, type: 'player' | 'team' | 'organizer', nameFallback?: string, matchContext?: any) => {
    setViewingProfileId(id);
    setViewingProfileType(type);
    setViewingProfileNameFallback(nameFallback || null);
    setViewingProfileMatchContext(matchContext || null);
  };

  const [unsavedChangesTarget, setUnsavedChangesTarget] = React.useState<(() => void) | null>(null);

  const checkUnsavedChanges = React.useCallback((proceedAction: () => void) => {
    if ((window as any).bcHasUnsavedChanges) {
      setUnsavedChangesTarget(() => proceedAction);
    } else {
      proceedAction();
    }
  }, []);

  // Prevent browser close/refresh when editing
  React.useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if ((window as any).bcHasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = "You have unsaved changes. Discard changes?";
        return e.returnValue;
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  // Navigation push state when modal/overlay becomes active to facilitate browser Back integration
  const isInitialMountRef = React.useRef(true);
  React.useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    const hasActiveOverlay = !!(selectedMatch || viewingProfileId || showLogin || showAdminConsole || showSimulationViewer || showTestDashboard);
    if (hasActiveOverlay) {
      window.history.pushState({ appOverlay: true }, "");
    }
  }, [selectedMatch, viewingProfileId, showLogin, showAdminConsole, showSimulationViewer, showTestDashboard]);

  // Intercept browser back clicks for modal overlays
  React.useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      if ((window as any).bcHasUnsavedChanges) {
        // Push state back to prevent visual navigation immediately
        window.history.pushState({ appOverlay: true }, "");
        setUnsavedChangesTarget(() => {
          (window as any).bcHasUnsavedChanges = false;
          window.history.back();
        });
        return;
      }

      // Priority closing of modal overlays on browser Back
      if (selectedMatch) {
        setSelectedMatch(null);
      } else if (viewingProfileId) {
        setViewingProfileId(null);
        setViewingProfileType(null);
      } else if (showLogin) {
        setShowLogin(false);
      } else if (showAdminConsole) {
        setShowAdminConsole(false);
      } else if (showSimulationViewer) {
        setShowSimulationViewer(false);
      } else if (showTestDashboard) {
        setShowTestDashboard(false);
      } else {
        const currentRoute = parseAppRouteFromUrl();
        if (currentRoute.isHub) {
          const defaultTab =
            activePerspective === 'organizer'
              ? 'dashboard'
              : activePerspective === 'developer'
                ? 'developer-tools'
                : activePerspective === 'official'
                  ? 'assigned-fixtures'
                  : 'home';
          if (activeTab !== defaultTab) {
            setActiveTab(defaultTab);
          }
        }
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [
    selectedMatch,
    viewingProfileId,
    showLogin,
    showAdminConsole,
    showSimulationViewer,
    showTestDashboard,
    activeTab,
    activePerspective
  ]);

  const handleMainNavigation = React.useCallback((targetTab: string) => {
    const normalizedTab = targetTab === 'my-dashboard' ? 'home' : targetTab;

    _setSelectedTournamentId(null);
    setIsTournamentViewActive(false);
    setPublicPlayerIdentifier(null);
    setSelectedMatch(null);
    setIsSpectatorMode(false);
    setSelectedOfficiatingMatch(null);
    setSelectedOfficiatingTournament(null);

    if (normalizedTab !== 'profile') {
      setViewingProfileId(null);
      setViewingProfileType(null);
      setViewingProfileNameFallback(null);
      setViewingProfileMatchContext(null);
    }

    setShowLogin(false);
    setShowAdminConsole(false);
    setShowSimulationViewer(false);

    if (normalizedTab === 'browse') {
      setIsTournamentsPageActive(true);
      setShowPublicHub(false);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } else {
      setIsTournamentsPageActive(false);
      if (normalizedTab === 'home' && (!state.currentUser || activePerspective === 'guest')) {
        setShowPublicHub(true);
      }
    }

    setActiveTab(normalizedTab);

    if (normalizedTab === "profile" && state.currentUser) {
      let profileType: 'player' | 'organizer' = 'player';
      if (activePerspective === 'organizer') {
        profileType = 'organizer';
      } else if (activePerspective === 'player' || activePerspective === 'official') {
        profileType = 'player';
      } else {
        const isOrganizerOnly = (
          state.currentUser.role === UserRole.ORGANIZER ||
          (state.currentUser.role as string) === "ORGANIZER" ||
          state.currentUser.platformRoles?.includes(UserRole.ORGANIZER) ||
          (state.currentUser.platformRoles as string[])?.includes("ORGANIZER") ||
          !!state.currentUser.organizerProfileId
        ) && !state.currentUser.playerProfileId;
        profileType = isOrganizerOnly ? 'organizer' : 'player';
      }

      if (profileType === 'organizer') {
        handleViewProfile(state.currentUser.id, 'organizer', state.currentUser.name);
      }
    }
  }, [state.currentUser, activePerspective]);

  const handleSwitchPerspective = React.useCallback(
    (persp: 'player' | 'organizer' | 'developer' | 'official') => {
      if (persp === 'organizer' && !roleCapabilities.canUseOrganizer) {
        const warningLog = `[SECURITY WARNING] Competitor ${state.currentUser?.email || 'unknown'} attempted unauthorized access to administrative controls.`;
        console.warn(warningLog);
        addSystemLog(warningLog);
        return;
      }
      if (persp === 'official' && !roleCapabilities.canUseOfficial) {
        const warningLog = `[SECURITY WARNING] Competitor ${state.currentUser?.email || 'unknown'} attempted unauthorized access to official workspace.`;
        console.warn(warningLog);
        addSystemLog(warningLog);
        return;
      }
      checkUnsavedChanges(() => {
        setActivePerspective(persp);
        setSelectedOfficiatingMatch(null);
        setSelectedOfficiatingTournament(null);
        if (persp === 'organizer') {
          handleMainNavigation('dashboard');
        } else if (persp === 'player') {
          handleMainNavigation('home');
        } else if (persp === 'developer') {
          handleMainNavigation('developer-tools');
        } else if (persp === 'official') {
          handleMainNavigation('assigned-fixtures');
        }
      });
    },
    [roleCapabilities, state.currentUser, checkUnsavedChanges, handleMainNavigation]
  );

  const [localErrors, setLocalErrors] = React.useState<string[]>([]);

  const tournamentsRef = React.useRef(state.tournaments);
  tournamentsRef.current = state.tournaments;

  // Dedicated Tournament Fetcher & Slug/ID Resolver
  const fetchTournamentByIdOrSlug = React.useCallback(async (identifier: string) => {
    // 1. Check if already present in state.tournaments
    const existing = tournamentsRef.current.find(
      t => t.id === identifier || (t.slug && t.slug === identifier)
    );
    if (existing && !isBackendTournament(existing, currentUserRef.current)) {
      setIsTournamentLoading(false);
      setTournamentLoadError(null);
      return existing;
    }
    const hasOfficials = Array.isArray(existing?.officials) && existing!.officials.length > 0;
    if (existing && hasOfficials) {
      setIsTournamentLoading(false);
      setTournamentLoadError(null);
      // Background revalidation to refresh any newly enrolled referees or score updates
      tournamentService.getTournament(existing.id || identifier).then((refreshed) => {
        if (refreshed) {
          setState(prev => {
            const current = prev.tournaments.find(t => t.id === refreshed.id);
            if (current && JSON.stringify(current) === JSON.stringify(refreshed)) {
              return prev;
            }
            return {
              ...prev,
              tournaments: prev.tournaments.map(t =>
                t.id === refreshed.id ? mergeTournamentPreservingStageQualifiers(t, refreshed) : t
              )
            };
          });
        }
      }).catch(() => {});
      return existing;
    }

    if (!isBackendTournament(identifier, currentUserRef.current)) {
      setIsTournamentLoading(false);
      setTournamentLoadError(`Tournament "${identifier}" could not be found.`);
      return null;
    }

    setIsTournamentLoading(true);
    setTournamentLoadError(null);

    try {
      // 2. Direct fetch by ID or slug (backend /tournaments/:id)
      let fetched: Tournament | null = null;
      try {
        fetched = await tournamentService.getTournament(identifier);
      } catch (e) {
        // Continue to slug resolution
      }

      // 3. If not resolved directly, try deep link resolve (slug -> entity/id)
      if (!fetched) {
        try {
          const resolved = await deepLinkService.resolve(identifier, "tournament");
          if (resolved && resolved.success) {
            if (resolved.entityId) {
              fetched = await tournamentService.getTournament(resolved.entityId);
            } else if (resolved.entity) {
              fetched = normalizeTournamentDto(resolved.entity);
              if ((!fetched.officials || fetched.officials.length === 0) && fetched.id) {
                try {
                  const offs = await officialService.getTournamentOfficials(fetched.id);
                  if (Array.isArray(offs) && offs.length > 0) {
                    fetched.officials = offs as any;
                  }
                } catch {}
              }
            }
          }
        } catch (e) {
          // Continue to local match check
        }
      }

      if (fetched) {
        setState(prev => {
          const exists = prev.tournaments.some(t => t.id === fetched!.id);
          return {
            ...prev,
            tournaments: exists
              ? prev.tournaments.map(t =>
                  t.id === fetched!.id ? mergeTournamentPreservingStageQualifiers(t, fetched!) : t
                )
              : [...prev.tournaments, fetched!]
          };
        });
        setIsTournamentLoading(false);
        setTournamentLoadError(null);
        return fetched;
      }

      // 4. Double check local storage/state again
      const local = tournamentsRef.current.find(
        t => t.id === identifier || (t.slug && t.slug === identifier)
      );
      if (local) {
        setIsTournamentLoading(false);
        setTournamentLoadError(null);
        return local;
      }

      // 5. Genuine error after all API attempts complete
      setTournamentLoadError(`Tournament "${identifier}" could not be found.`);
      setIsTournamentLoading(false);
      return null;
    } catch (err: any) {
      console.warn("[App] Error fetching tournament:", identifier, err?.message || err);
      const local = tournamentsRef.current.find(
        t => t.id === identifier || (t.slug && t.slug === identifier)
      );
      if (local) {
        setIsTournamentLoading(false);
        setTournamentLoadError(null);
        return local;
      }
      setTournamentLoadError(err?.message || "Failed to load tournament data.");
      setIsTournamentLoading(false);
      return null;
    }
  }, []);

  // Stable refs for values used inside URL resolution to prevent stale closures and avoid re-triggering resolution
  const currentUserRef = React.useRef(state.currentUser);
  currentUserRef.current = state.currentUser;

  const fetchTournamentByIdOrSlugRef = React.useRef(fetchTournamentByIdOrSlug);
  fetchTournamentByIdOrSlugRef.current = fetchTournamentByIdOrSlug;

  // Stable URL resolution handler: parses current browser URL and syncs state
  const handleUrlResolution = React.useCallback(async () => {
    const parsed = parseAppRouteFromUrl();

    if (parsed.type === "tournament" && parsed.identifier) {
      setPublicPlayerIdentifier(null);
      setSelectedTournamentId(parsed.identifier);
      setIsTournamentViewActive(true);
      setIsTournamentsPageActive(false);
      setShowPublicHub(false);
      if (parsed.isSpectator || !currentUserRef.current) {
        setIsSpectatorMode(true);
      } else {
        setIsSpectatorMode(false);
      }
      await fetchTournamentByIdOrSlugRef.current(parsed.identifier);
    } else if (parsed.type === "tournaments") {
      setPublicPlayerIdentifier(null);
      setSelectedTournamentId(null);
      setIsTournamentViewActive(false);
      setIsSpectatorMode(false);
      setSelectedMatch(null);
      setViewingProfileId(null);
      setViewingProfileType(null);
      setIsTournamentsPageActive(true);
      setShowPublicHub(false);
      setActiveTab("browse");
    } else if (parsed.type === "team" && parsed.identifier) {
      setPublicPlayerIdentifier(null);
      setActivePerspective("player");
      setActivePlayerTab("teams");
      setActiveTab("my-teams");
      setIsTournamentsPageActive(false);
      setShowPublicHub(false);
      setSelectedTournamentId(null);
      setIsTournamentViewActive(false);
    } else if (parsed.type === "player" && parsed.identifier) {
      setPublicPlayerIdentifier(parsed.identifier);
      setIsTournamentsPageActive(false);
      setShowPublicHub(false);
      setSelectedTournamentId(null);
      setIsTournamentViewActive(false);
    } else if (parsed.type === "organizer" && parsed.identifier) {
      setPublicPlayerIdentifier(null);
      setActivePerspective("organizer");
      setActiveTab("dashboard");
      setIsTournamentsPageActive(false);
      setShowPublicHub(false);
      setSelectedTournamentId(null);
      setIsTournamentViewActive(false);
    } else if (parsed.isHub) {
      setPublicPlayerIdentifier(null);
      setIsTournamentsPageActive(false);
      setShowPublicHub(!currentUserRef.current);
      setSelectedTournamentId(null);
      setIsTournamentViewActive(false);
      setIsSpectatorMode(false);
      setActiveTab((prev) =>
        prev === "browse"
          ? currentUserRef.current?.role === UserRole.ORGANIZER
            ? "dashboard"
            : "home"
          : prev
      );
    }

    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const refParam = sp.get("code") || sp.get("token") || sp.get("refCode") || sp.get("inviteCode");
      if (window.location.pathname.includes("/officials/invite") || (refParam && (refParam.startsWith("REF-") || sp.get("officialInvite") === "true"))) {
        if (refParam) {
          setRefereeInviteCode(refParam);
        }
        setShowRefereeOnboardingModal(true);
      }
    }
  }, [
    setSelectedTournamentId,
    setIsTournamentViewActive,
    setShowPublicHub,
    setIsSpectatorMode,
    setActivePerspective,
    setActivePlayerTab
  ]);

  // Synchronize deep-linking with Canonical Slugs and URLs on mount & popstate
  React.useEffect(() => {
    handleUrlResolution();

    const handlePopState = () => handleUrlResolution();
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [handleUrlResolution]);

  // Ensure current tournament is refreshed when selected
  React.useEffect(() => {
    if (!selectedTournamentId) return;
    fetchTournamentByIdOrSlug(selectedTournamentId);
  }, [selectedTournamentId, fetchTournamentByIdOrSlug]);

  // Synchronize URL and page metadata
  React.useEffect(() => {
    if (SHOWCASE_MODE && showcaseExperience) return;

    if (selectedTournamentId) {
      const tourney = state.tournaments.find(
        t => t.id === selectedTournamentId || (t.slug && t.slug === selectedTournamentId)
      );
      const slug = tourney?.slug || (tourney?.name ? deepLinkService.slugify(tourney.name) : null) || selectedTournamentId;
      const canonicalPath = `/tournaments/${slug}`;

      const currentPath = window.location.pathname;
      const isAlreadyOnThisTournament =
        currentPath === canonicalPath ||
        currentPath === `/tournaments/${selectedTournamentId}` ||
        currentPath === `/tournament/${selectedTournamentId}` ||
        currentPath === `/tournament/${slug}`;

      // Only push canonical if user navigated from another page entirely
      if (!isAlreadyOnThisTournament && currentPath !== canonicalPath) {
        window.history.pushState(null, "", canonicalPath);
      }

      if (tourney) {
        deepLinkService.updateHeadMetadata({
          title: `${tourney.name} | BracTrac`,
          description: tourney.description || `Official tournament page for ${tourney.name}`,
          canonicalUrl: `${window.location.origin}${canonicalPath}`,
        });
      }
    } else if (publicPlayerIdentifier) {
      const encodedId = encodeURIComponent(publicPlayerIdentifier);
      const canonicalPath = `/players/${encodedId}`;
      const currentPath = window.location.pathname;
      const isAlreadyOnPlayer =
        currentPath === canonicalPath ||
        currentPath === `/players/${publicPlayerIdentifier}` ||
        currentPath === `/player/${publicPlayerIdentifier}` ||
        currentPath === `/player/${encodedId}`;

      if (!isAlreadyOnPlayer) {
        window.history.pushState(null, "", canonicalPath);
      }
    } else if (!selectedTournamentId) {
      const currentPath = window.location.pathname;
      const isTournamentPath = currentPath.startsWith("/tournaments/") || currentPath.startsWith("/tournament/");
      const isTournamentsListPath = currentPath === "/tournaments" || currentPath === "/tournaments/";
      const isPlayerPath = currentPath.startsWith("/players/") || currentPath.startsWith("/player/");
      if (isTournamentsPageActive) {
        if (currentPath !== "/tournaments") {
          window.history.pushState(null, "", "/tournaments");
        }
        deepLinkService.updateHeadMetadata({
          title: "Explore Tournaments | BracTrac",
          description: "Browse all public tournaments, live brackets, and open registrations on BracTrac.",
          canonicalUrl: `${window.location.origin}/tournaments`,
        });
      } else if (showPublicHub) {
        if (currentPath !== "/") {
          window.history.pushState(null, "", "/");
        }
        deepLinkService.updateHeadMetadata({
          title: "BracTrac Public Tournament Hub",
          description: "Discover live esports tournaments, brackets, and standings.",
          canonicalUrl: `${window.location.origin}/`,
        });
      } else if (isTournamentPath || isTournamentsListPath || isPlayerPath) {
        window.history.pushState(null, "", "/");
        deepLinkService.updateHeadMetadata({
          title: "BracTrac | Tournament Operations Platform",
          description: "Discover live esports tournaments, brackets, and standings.",
          canonicalUrl: `${window.location.origin}/`,
        });
      }
    }
  }, [selectedTournamentId, publicPlayerIdentifier, showPublicHub, isTournamentsPageActive, state.tournaments, showcaseExperience]);

  // Capture local component mounting failures safely
  React.useEffect(() => {
    if (globalErrors.length > 0) {
      setLocalErrors(globalErrors.map(e => `${e.type}: ${e.message}`));
    }
  }, [enabledModules]);

  const addSystemLog = (text: string) => {
    const formattedLog = `[${new Date().toLocaleTimeString()}] ${text}`;
    setState(prev => ({
      ...prev,
      systemLogs: [formattedLog, ...prev.systemLogs].slice(0, 100)
    }));
  };

  const addNotification = React.useCallback((category: NotificationCategory, title: string, message: string, userId: string = "all", extras?: { tournamentId?: string, teamId?: string, matchId?: string }) => {
    const newNotif: AppNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
      userId,
      title,
      message,
      category,
      isRead: false,
      createdAt: new Date().toISOString(),
      ...extras
    };
    setState(prev => {
      const currentNotifs = prev.notifications || [];
      const isDuplicate = currentNotifs.some(n => 
        n.title === title && 
        n.message === message && 
        n.userId === userId &&
        !n.isRead && 
        (Date.now() - new Date(n.createdAt).getTime()) < 2000
      );
      if (isDuplicate) return prev;
      return {
        ...prev,
        notifications: [newNotif, ...currentNotifs]
      };
    });
  }, []);

  // Manage in-app notification preferences
  const [preferences, setPreferences] = React.useState<NotificationPreferences>(() => {
    try {
      const stored = localStorage.getItem("bc_notification_preferences");
      return stored ? JSON.parse(stored) : DEFAULT_PREFERENCES;
    } catch {
      return DEFAULT_PREFERENCES;
    }
  });

  // Save preferences on change
  React.useEffect(() => {
    localStorage.setItem("bc_notification_preferences", JSON.stringify(preferences));
    const inShowcase =
      (SHOWCASE_MODE && (Boolean(showcaseExperienceRef.current) || isShowcaseModeActive(state.currentUser))) ||
      !state.currentUser ||
      state.currentUser.isMock === true;
    if (!inShowcase) {
      notificationService.updatePreferences(preferences).catch(err => console.warn("Failed to sync notification preferences to API:", err));
    }
  }, [preferences, state.currentUser]);

  // Hook up eventDispatcher to dynamically generate notifications from operations
  React.useEffect(() => {
    const unsubscribe = eventDispatcher.on('*', (event) => {
      // 1. Resolve category
      const category = mapEventToCategory(event.type);
      
      // 2. Check user notification preference
      if (!shouldDeliverNotification(category, preferences)) {
        return; // Declined by preference
      }

      // 3. Match against current user (all, or specific recipient ID)
      const currentUserId = state.currentUser?.id;
      const targetUserId = event.recipientId || 'all';
      
      if (targetUserId !== 'all' && targetUserId !== currentUserId) {
        return; // Not addressed to current user
      }

      // 4. Create notification
      const newNotif = createNotificationFromEvent(event);
      const inShowcase =
        (SHOWCASE_MODE && (Boolean(showcaseExperienceRef.current) || isShowcaseModeActive(state.currentUser))) ||
        !state.currentUser ||
        state.currentUser.isMock === true;
      if (!inShowcase) {
        notificationService.createNotification(newNotif).catch(err => console.warn("Failed to persist notification via API:", err));
      }

      // 5. Append to state
      setState(prev => {
        const currentNotifs = prev.notifications || [];
        // Prevent near-instant duplicates
        const isDuplicate = currentNotifs.some(n => 
          n.title === newNotif.title && 
          n.message === newNotif.message && 
          n.recipientId === newNotif.recipientId &&
          !n.readAt && !n.isRead &&
          (Date.now() - new Date(n.createdAt).getTime()) < 3000
        );
        if (isDuplicate) return prev;

        // Trigger Toast Notification
        setToasts(t => [...t, { id: newNotif.id, notification: newNotif }]);

        // Play notification sound
        try {
          notificationSoundManager.playSound(newNotif.category, newNotif.priority);
        } catch (e) {
          console.error("Failed to play notification sound:", e);
        }

        return {
          ...prev,
          notifications: [newNotif, ...currentNotifs]
        };
      });
    });

    return () => unsubscribe();
  }, [preferences, state.currentUser]);

  const handleMarkNotifAsRead = React.useCallback((id: string) => {
    setState(prev => ({
      ...prev,
      notifications: (prev.notifications || []).map(n => n.id === id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n)
    }));
    if (!(SHOWCASE_MODE && showcaseExperienceRef.current) && state.currentUser && !state.currentUser.isMock) {
      notificationService.markAsRead(id).catch(err => console.warn("Failed to mark notification as read via API:", err));
    }
  }, [state.currentUser]);

  const handleMarkAllNotifsAsRead = React.useCallback(() => {
    setState(prev => ({
      ...prev,
      notifications: (prev.notifications || []).map(n => ({ ...n, isRead: true, readAt: new Date().toISOString() }))
    }));
    if (!(SHOWCASE_MODE && showcaseExperienceRef.current) && state.currentUser && !state.currentUser.isMock) {
      notificationService.markAllAsRead().catch(err => console.warn("Failed to mark all notifications as read via API:", err));
    }
  }, [state.currentUser]);

  const handleDeleteNotif = React.useCallback((id: string) => {
    deletedNotifIdsRef.current.add(id);
    setState(prev => ({
      ...prev,
      notifications: (prev.notifications || []).filter(n => n.id !== id)
    }));
    if (!(SHOWCASE_MODE && showcaseExperienceRef.current) && state.currentUser && !state.currentUser.isMock) {
      notificationService.deleteNotification(id).catch(err => console.warn("Failed to delete notification via API:", err));
    }
  }, [state.currentUser]);

  const handleBulkDeleteNotifs = React.useCallback((ids: string[]) => {
    ids.forEach(id => deletedNotifIdsRef.current.add(id));
    setState(prev => ({
      ...prev,
      notifications: (prev.notifications || []).filter(n => !ids.includes(n.id))
    }));
    if (!(SHOWCASE_MODE && showcaseExperienceRef.current) && state.currentUser && !state.currentUser.isMock) {
      Promise.all(ids.map(id => notificationService.deleteNotification(id))).catch(err => console.warn("Failed bulk delete notifications via API:", err));
    }
  }, [state.currentUser]);

  const handleClearReadNotifs = React.useCallback(() => {
    setState(prev => ({
      ...prev,
      notifications: (prev.notifications || []).map(n => n.isRead ? { ...n, isArchived: true } : n)
    }));
  }, []);

  const getRelativeTime = React.useCallback((isoString: any): string => {
    try {
      if (!isoString || typeof isoString !== "string") {
        return "Just now";
      }
      const parsedTime = new Date(isoString).getTime();
      if (isNaN(parsedTime)) {
        return "Just now";
      }
      const diffMs = Date.now() - parsedTime;
      if (diffMs < 0) return "Just now";
      const mins = Math.floor(diffMs / 60000);
      if (mins < 1) return "Just now";
      if (mins < 60) return `${mins}m ago`;
      const hours = Math.floor(mins / 60);
      if (hours < 24) return `${hours}h ago`;
      const days = Math.floor(hours / 24);
      return `${days}d ago`;
    } catch {
      return "Just now";
    }
  }, []);

  React.useEffect(() => {
    const handleOnline = () => {
      addNotification("System", "Sync Completed", "Internet connection restored. Local changes synced to Firestore successfully.", "all");
    };
    const handleOffline = () => {
      addNotification("System", "Offline Mode Enabled", "Network connection lost. BracTrac is running in offline-first mode using local cache.", "all");
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [addNotification]);

  const selectedTournament = React.useMemo(() => {
    if (!enabledModules.tournaments || !state.tournaments || !selectedTournamentId) return null;
    return state.tournaments.find(
      t => t.id === selectedTournamentId || (t.slug && t.slug === selectedTournamentId)
    ) || null;
  }, [enabledModules.tournaments, state.tournaments, selectedTournamentId]);

  const resolveSelectedTournament = React.useCallback((): Tournament | null => {
    return (
      selectedTournament ||
      state.tournaments.find(
        t =>
          t.id === selectedTournamentId ||
          (t.slug && t.slug === selectedTournamentId)
      ) ||
      null
    );
  }, [selectedTournament, state.tournaments, selectedTournamentId]);

  const isOrganizerMode = React.useMemo(() => {
    return state.currentUser ? state.currentUser.role === UserRole.ORGANIZER : false;
  }, [state.currentUser]);

  const sanitizedNotifications = React.useMemo(() => {
    const rawNotifications = Array.isArray(state.notifications) ? state.notifications : [];
    return rawNotifications.map((n: any) => {
      if (!n || typeof n !== "object") return null;
      
      const id = typeof n.id === "string" ? n.id : (typeof n._id === "string" ? n._id : `notif-${Math.random()}`);
      
      const rawUserId = n.userId ?? n.recipientId ?? "all";
      const userId = typeof rawUserId === "string" ? rawUserId : "all";
      
      const title = typeof n.title === "string" ? n.title : (typeof n.type === "string" ? n.type : "Notification Alert");
      
      const message = typeof n.message === "string" ? n.message : (typeof n.body === "string" ? n.body : "");
      
      let rawCategory = n.category ?? n.type;
      let category: NotificationCategory = "System";
      if (typeof rawCategory === "string") {
        const lowerCat = rawCategory.toLowerCase();
        if (lowerCat.includes("tournament")) {
          category = "Tournament";
        } else if (lowerCat.includes("team")) {
          category = "Team";
        } else if (lowerCat.includes("match")) {
          category = "Match";
        } else if (lowerCat.includes("organizer")) {
          category = "Organizer";
        } else if (lowerCat.includes("system")) {
          category = "System";
        }
      }

      const isRead = n.isRead !== undefined ? !!n.isRead : (n.read !== undefined ? !!n.read : false);
      
      let createdAt = new Date().toISOString();
      const rawTime = n.createdAt ?? n.timestamp;
      if (rawTime) {
        if (typeof rawTime === "string") {
          createdAt = !isNaN(new Date(rawTime).getTime()) ? rawTime : new Date().toISOString();
        } else if (typeof rawTime === "number" || rawTime instanceof Date) {
          const d = new Date(rawTime);
          createdAt = !isNaN(d.getTime()) ? d.toISOString() : new Date().toISOString();
        }
      }

      const isArchived = n.isArchived !== undefined ? !!n.isArchived : (n.archived !== undefined ? !!n.archived : false);
      
      const meta = n.metadata && typeof n.metadata === "object" ? n.metadata : {};
      const tournamentId = typeof n.tournamentId === "string" ? n.tournamentId : (typeof meta.tournamentId === "string" ? meta.tournamentId : undefined);
      const teamId = typeof n.teamId === "string" ? n.teamId : (typeof meta.teamId === "string" ? meta.teamId : undefined);
      const matchId = typeof n.matchId === "string" ? n.matchId : (typeof meta.matchId === "string" ? meta.matchId : undefined);

      const notif: AppNotification = {
        id,
        userId,
        title,
        message,
        category,
        isRead,
        createdAt,
        isArchived,
        tournamentId,
        teamId,
        matchId
      };
      return notif;
    }).filter((n): n is AppNotification => n !== null);
  }, [state.notifications]);

  const userNotifications = React.useMemo(() => {
    const isNotificationExpired = (n: AppNotification) => {
      // 1. Explicit expiresAt check
      if (n.expiresAt && new Date(n.expiresAt).getTime() < Date.now()) {
        return true;
      }

      // 2. Tournament-dependent upcoming match expiration
      if (n.category === 'Match' && n.relatedMatchId && n.relatedTournamentId) {
        const t = state.tournaments.find(tourney => tourney.id === n.relatedTournamentId);
        if (t) {
          // Find the match
          let match: any = null;
          if (t.rounds) {
            t.rounds.forEach((r: any) => {
              const m = r.matches?.find((x: any) => x.id === n.relatedMatchId);
              if (m) match = m;
            });
          }
          if (!match && t.playoffRounds) {
            t.playoffRounds.forEach((r: any) => {
              const m = r.matches?.find((x: any) => x.id === n.relatedMatchId);
              if (m) match = m;
            });
          }
          // If match has started (LIVE or COMPLETED), the "Upcoming Match" notification is expired!
          if (match && (match.status === 'LIVE' || match.status === 'COMPLETED')) {
            return true;
          }
        }
      }

      // 3. Check-in Reminder expiration
      if (n.category === 'Check-in' && n.relatedTournamentId) {
        const t = state.tournaments.find(tourney => tourney.id === n.relatedTournamentId);
        if (t) {
          // If tournament status is past check-in (e.g. LIVE, COMPLETED)
          if (t.status === TournamentStatus.COMPLETED || t.status === TournamentStatus.LIVE) {
            return true;
          }
        }
      }

      return false;
    };

    // If there is no logged-in user, allow public broadcasts/announcements
    if (!state.currentUser) {
      return sanitizedNotifications.filter(n => {
        const isArchived = n.isArchived !== undefined ? !!n.isArchived : false;
        if (isArchived) return false;
        if (isNotificationExpired(n)) return false;
        
        return n.recipientId === 'all' || n.category === 'Announcement' || (typeof n.title === 'string' && n.title.toLowerCase().includes("announcement"));
      });
    }

    const role = state.currentUser.role;
    const userId = state.currentUser.id;

    const list = sanitizedNotifications.filter(n => {
      const isArchived = n.isArchived !== undefined ? !!n.isArchived : false;
      if (isArchived) return false;

      // Filter out dynamically expired notifications
      if (isNotificationExpired(n)) return false;

      const nTitle = typeof n.title === "string" ? n.title : "";
      const title = nTitle.toLowerCase();
      const nUserId = typeof n.userId === "string" ? n.userId : "all";
      const category = typeof n.category === "string" ? n.category : "System";

      // ALWAYS show broadcasts/announcements intended for everyone or for this specific user
      if (category === 'Announcement' || title.includes("announcement") || title.includes("broadcast")) {
        return n.recipientId === 'all' || n.recipientId === userId || nUserId === 'all' || nUserId === userId;
      }

      // Exclude developer-style technical messages
      if (
        title.includes("sync completed") || 
        title.includes("offline mode") || 
        title.includes("internet connection") || 
        title.includes("network connection") ||
        title.includes("fully loaded on client runtime")
      ) {
        return false;
      }

      if (role === UserRole.ORGANIZER) {
        // Organizer receives:
        // ✓ New registration request
        // ✓ Team joined tournament
        // ✓ Registration deadline warning
        // ✓ Low participation warning
        // ✓ Check-in summary
        // ✓ Bracket ready
        // ✓ Match dispute/report issue
        // ✓ Tournament completed
        //
        // Do NOT show: Player personal notifications.

        const isPlayerPersonal = 
          (title === "registration submitted" ||
          title === "registration approved" ||
          title === "registration rejected" ||
          title === "check-in completed" ||
          title === "match scheduled" ||
          title === "match updated" ||
          title === "opponent changed" ||
          title === "team created" ||
          title === "team updated" ||
          title === "team invitation accepted" ||
          title === "team joined") &&
          nUserId !== "user-organizer-1" &&
          nUserId !== userId &&
          n.recipientId !== userId;

        if (isPlayerPersonal) {
          return false;
        }

        const isAllowedOrganizer =
          category === "Organizer" ||
          category === "Registration" ||
          category === "Match" ||
          n.recipientType === "Organizer" ||
          title.includes("score submission") ||
          title.includes("pending review") ||
          nUserId === userId ||
          n.recipientId === userId ||
          title.includes("registration") ||
          title.includes("new registration") ||
          title.includes("registration request") ||
          title.includes("joined tournament") ||
          title.includes("deadline") ||
          title.includes("low participation") ||
          title.includes("check-in period") ||
          title.includes("check-in summary") ||
          title.includes("check-in ended") ||
          title.includes("bracket") ||
          title.includes("dispute") ||
          title.includes("completed");

        return isAllowedOrganizer;
      } else {
        // Player/Competitor receives:
        // Tournament:
        // ✓ Registration submitted
        // ✓ Registration approved/rejected
        // ✓ Check-in opened
        // ✓ Check-in reminder
        // ✓ Tournament started
        // ✓ Match ready
        // ✓ Opponent decided
        // ✓ Match result submitted
        // ✓ Tournament completed
        //
        // Teams:
        // ✓ Team invite received
        // ✓ Added to team
        // ✓ Removed from team
        // ✓ Captain transferred
        //
        // Do NOT show: Organizer internal actions.

        if (category === "Organizer") {
          return false;
        }

        if (nUserId !== "all" && nUserId !== userId) {
          return false;
        }

        const isAllowedPlayer =
          title.includes("registration") ||
          title.includes("check-in") ||
          title.includes("started") ||
          title.includes("match") ||
          title.includes("opponent") ||
          title.includes("completed") ||
          title.includes("invite") ||
          title.includes("invitation") ||
          title.includes("joined") ||
          title.includes("team") ||
          title.includes("added") ||
          title.includes("removed") ||
          title.includes("captain");

        return isAllowedPlayer;
      }
    });

    // Error-resistant sorting by date (newest first)
    list.sort((a, b) => {
      try {
        const dateA = a && a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const dateB = b && b.createdAt ? new Date(b.createdAt).getTime() : 0;
        const valA = isNaN(dateA) ? 0 : dateA;
        const valB = isNaN(dateB) ? 0 : dateB;
        return valB - valA;
      } catch {
        return 0;
      }
    });

    return list;
  }, [sanitizedNotifications, state.currentUser]);

  const archivedNotifications = React.useMemo(() => {
    if (!state.currentUser) return [];
    const role = state.currentUser.role;
    const userId = state.currentUser.id;

    const list = sanitizedNotifications.filter(n => {
      const isArchived = n.isArchived !== undefined ? !!n.isArchived : false;
      if (!isArchived) return false;

      const nTitle = typeof n.title === "string" ? n.title : "";
      const title = nTitle.toLowerCase();
      const nUserId = typeof n.userId === "string" ? n.userId : "all";
      const category = typeof n.category === "string" ? n.category : "System";

      if (
        title.includes("sync completed") || 
        title.includes("offline mode") || 
        title.includes("internet connection") || 
        title.includes("network connection") ||
        title.includes("fully loaded on client runtime")
      ) {
        return false;
      }

      if (role === UserRole.ORGANIZER) {
        const isPlayerPersonal = 
          title === "registration submitted" ||
          title === "registration approved" ||
          title === "registration rejected" ||
          title === "check-in completed" ||
          title === "match scheduled" ||
          title === "match updated" ||
          title === "opponent changed" ||
          title === "team created" ||
          title === "team updated" ||
          title === "team invitation accepted" ||
          title === "team joined";

        if (isPlayerPersonal && nUserId !== "user-organizer-1" && nUserId !== userId) {
          return false;
        }

        const isAllowedOrganizer =
          category === "Organizer" ||
          title.includes("new registration") ||
          title.includes("registration request") ||
          title.includes("joined tournament") ||
          title.includes("deadline") ||
          title.includes("low participation") ||
          title.includes("check-in period") ||
          title.includes("check-in summary") ||
          title.includes("check-in ended") ||
          title.includes("bracket") ||
          title.includes("dispute") ||
          title.includes("completed");

        return isAllowedOrganizer;
      } else {
        if (category === "Organizer") {
          return false;
        }

        if (nUserId !== "all" && nUserId !== userId) {
          return false;
        }

        const isAllowedPlayer =
          title.includes("registration") ||
          title.includes("check-in") ||
          title.includes("started") ||
          title.includes("match") ||
          title.includes("opponent") ||
          title.includes("completed") ||
          title.includes("invite") ||
          title.includes("invitation") ||
          title.includes("joined") ||
          title.includes("team") ||
          title.includes("added") ||
          title.includes("removed") ||
          title.includes("captain");

        return isAllowedPlayer;
      }
    });

    list.sort((a, b) => {
      try {
        const dateA = a && a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const dateB = b && b.createdAt ? new Date(b.createdAt).getTime() : 0;
        const valA = isNaN(dateA) ? 0 : dateA;
        const valB = isNaN(dateB) ? 0 : dateB;
        return valB - valA;
      } catch {
        return 0;
      }
    });

    return list;
  }, [sanitizedNotifications, state.currentUser]);

  const unreadCount = React.useMemo(() => {
    return userNotifications.filter(n => {
      if (!n) return false;
      const isRead = n.isRead !== undefined ? !!n.isRead : false;
      return !isRead;
    }).length;
  }, [userNotifications]);

  const handleRoleChange = (newRole: UserRole) => {
    if (!state.currentUser) return;
    if (newRole === UserRole.DEVELOPER || (state.currentUser.role as any) === "DEVELOPER") {
      return;
    }
    const updated = { ...state.currentUser, role: newRole };
    setState(prev => ({
      ...prev,
      currentUser: updated,
      users: prev.users.map(u => u.id === state.currentUser!.id ? updated : u)
    }));
  };

  const handleResetSystemAll = () => {
    setState(getInitialState());
  };

  const handleLogout = React.useCallback(async () => {
    try {
      await authService.logout();
    } catch (e) {
      console.warn("Sign out failed:", e);
    }
    setState(prev => {
      const next = { ...prev, currentUser: null };
      saveState(next);
      return next;
    });
    setActivePerspective('guest');
    setActiveTab('home');
    setSelectedTournamentId(null);
    setIsTournamentsPageActive(false);
    setShowPublicHub(true);
    setShowLogin(false);
    setIsTournamentViewActive(false);
    setSelectedMatch(null);
    setIsSpectatorMode(false);
    window.history.pushState(null, "", "/");
    deepLinkService.updateHeadMetadata({
      title: "BracTrac Public Tournament Hub",
      description: "Discover live esports tournaments, brackets, and standings.",
      canonicalUrl: `${window.location.origin}/`,
    });
  }, [setSelectedTournamentId]);

  const handleSelectTournament = (t: Tournament) => {
    setPublicPlayerIdentifier(null);
    if (state.currentUser) {
      const ownerId = t.ownerId || t.organizerId || t.organizerProfile?.userId;
      const ownerName = t.ownerName || t.organizerName;

      const staff = Array.isArray(t.staff) && t.staff.length > 0 ? t.staff : (ownerId ? [
        {
          userId: ownerId,
          userName: ownerName || "Organizer",
          role: StaffRole.OWNER,
          assignedAt: new Date().toISOString()
        }
      ] : []);

      const updated = {
        ...t,
        ownerId,
        ownerName,
        staff
      };

      setState(prev => ({
        ...prev,
        tournaments: prev.tournaments.map(curr => curr.id === updated.id ? updated : curr)
      }));

      setSelectedTournamentId(t.id);
      setIsSpectatorMode(false);
    } else {
      setSelectedTournamentId(t.id);
      setIsSpectatorMode(false);
    }
  };

  const handleNotificationClick = React.useCallback(async (route: string, notif: AppNotification) => {
    if (!notif) return;

    // 1. Mark notification read if unread
    if (notif.id && !notif.isRead && !notif.readAt) {
      handleMarkNotifAsRead(notif.id);
    }

    // 2. Direct ID extraction without parsing from display text
    const targetTournamentId = notif.relatedTournamentId || notif.tournamentId || notif.metadata?.tournamentId;
    const targetMatchId = notif.relatedMatchId || notif.matchId || notif.metadata?.matchId;

    if (!targetTournamentId) {
      console.warn("[handleNotificationClick] Missing tournamentId in notification:", notif);
      return;
    }

    // 3. Locate or fetch tournament
    let tourney = state.tournaments.find(t => t.id === targetTournamentId || t.slug === targetTournamentId);
    if (!tourney && isBackendTournament(targetTournamentId, state.currentUser)) {
      try {
        const fetched = await tournamentService.getTournament(targetTournamentId);
        if (fetched) {
          tourney = fetched;
          setState(prev => ({
            ...prev,
            tournaments: prev.tournaments.some(t => t.id === fetched.id)
              ? prev.tournaments.map(t => t.id === fetched.id ? fetched : t)
              : [...prev.tournaments, fetched]
          }));
        }
      } catch (err) {
        console.warn("[handleNotificationClick] Could not fetch tournament:", err);
      }
    }

    if (!tourney) {
      console.warn(`[handleNotificationClick] Tournament "${targetTournamentId}" could not be found.`);
      return;
    }

    // 4. Select tournament using existing web navigation architecture
    handleSelectTournament(tourney);

    // 5. If matchId is specified, navigate directly to that exact match and open review UI
    if (targetMatchId) {
      let targetMatch = findMatchInTournament(tourney, targetMatchId);
      if (!targetMatch && isBackendTournament(tourney, state.currentUser)) {
        try {
          const refreshed = await tournamentService.getTournament(tourney.id);
          if (refreshed) {
            tourney = refreshed;
            setState(prev => ({
              ...prev,
              tournaments: prev.tournaments.map(t => t.id === refreshed.id ? refreshed : t)
            }));
            targetMatch = findMatchInTournament(refreshed, targetMatchId);
          }
        } catch (e) {
          console.warn("[handleNotificationClick] Tournament refresh failed for match lookup:", e);
        }
      }

      if (!targetMatch) {
        // Fallback match object stub so MatchDetailsModal and MatchScoreSubmissionsReview can load submissions
        targetMatch = {
          id: targetMatchId,
          matchId: targetMatchId,
          tournamentId: tourney.id,
          roundName: "Score Review",
          round: 1,
          status: MatchStatus.SCHEDULED,
          player1: { id: "p1", name: "Player 1" },
          player2: { id: "p2", name: "Player 2" },
        } as any;
      }

      setSelectedMatch(targetMatch);
    }
  }, [state.tournaments, handleMarkNotifAsRead, handleSelectTournament]);

  const handleCreateTournament = async (newTourney: Tournament) => {
    if (!verifyActionAllowed("create tournament")) return;
    const ownerId = state.currentUser?.id;
    const ownerName = state.currentUser?.name;

    if (
      isShowcaseModeActive(state.currentUser, newTourney) ||
      !isBackendTournament(newTourney, state.currentUser)
    ) {
      const localId =
        newTourney.id &&
        (newTourney.id.startsWith("tourney-local-") || newTourney.id.startsWith("t-dup-"))
          ? newTourney.id
          : `tourney-local-${Date.now()}`;
      const enrichedLocal: Tournament = {
        ...newTourney,
        id: localId,
        isMock: true,
        ownerId: newTourney.ownerId || ownerId,
        ownerName: newTourney.ownerName || ownerName || "Organizer",
        organizerName: newTourney.organizerName || ownerName || "Organizer",
        staff:
          Array.isArray(newTourney.staff) && newTourney.staff.length > 0
            ? newTourney.staff
            : ownerId
              ? [
                  {
                    userId: ownerId,
                    userName: ownerName || "Organizer",
                    role: StaffRole.OWNER,
                    assignedAt: new Date().toISOString(),
                  },
                ]
              : [],
      };
      setState(prev => ({
        ...prev,
        tournaments: [enrichedLocal, ...prev.tournaments.filter(t => t.id !== enrichedLocal.id)],
      }));
      setSelectedTournamentId(enrichedLocal.id);
      logAuditEvent("Tournament Creation", "Tournament", enrichedLocal.id);
      addSystemLog(`[SHOWCASE] Tournament "${enrichedLocal.name}" created in browser memory.`);
      return;
    }

    try {
      // Create tournament on the live NestJS Render backend
      const created = await tournamentService.createTournament(newTourney);
      const enriched: Tournament = {
        ...newTourney,
        ...created,
        useBO5GrandFinal: created.useBO5GrandFinal ?? newTourney.useBO5GrandFinal,
        ownerId: created.ownerId || ownerId,
        ownerName: created.ownerName || ownerName || "Organizer",
        organizerName: created.organizerName || ownerName || "Organizer",
        staff: ownerId ? [
          {
            userId: ownerId,
            userName: ownerName || "Organizer",
            role: StaffRole.OWNER,
            assignedAt: new Date().toISOString()
          }
        ] : []
      };

      setState(prev => ({
        ...prev,
        tournaments: [enriched, ...prev.tournaments.filter(t => t.id !== enriched.id)]
      }));
      setSelectedTournamentId(enriched.id);
      logAuditEvent("Tournament Creation", "Tournament", enriched.id);
      addSystemLog(`[BACKEND] Tournament "${enriched.name}" successfully created on live Render backend.`);
    } catch (err: any) {
      console.error("[App] Live tournament creation failed:", err);
      logAuditEvent("Tournament Creation Failed", "Tournament", newTourney.id);
      throw err;
    }
  };

  const handleUpdateTournament = async (
    updated: Tournament,
    apiPayload?: UpdateTournamentDto | Partial<Tournament> | boolean | null
  ): Promise<void> => {
    console.log("[SHOWCASE_DIAG][handleUpdateTournament]", {
      reactPlaygroundEnabled: playgroundEnabled,
      sessionPlayground: typeof window !== "undefined" ? window.sessionStorage.getItem("bc_showcase_playground") : undefined,
      sessionExperience: typeof window !== "undefined" ? window.sessionStorage.getItem("bc_showcase_experience") : undefined,
      currentUserId: state.currentUser?.id,
      currentUserIsMock: state.currentUser?.isMock,
      tournamentId: updated?.id ?? selectedTournamentId,
    });
    if (!verifyActionAllowed("update tournament")) return;
    const existingCheck = state.tournaments.find(t => t.id === updated.id);
    if (existingCheck && (existingCheck.status === TournamentStatus.COMPLETED || existingCheck.isArchived)) {
      const isTransitioningToArchive = existingCheck.status === TournamentStatus.COMPLETED && !existingCheck.isArchived && updated.isArchived;
      if (!isTransitioningToArchive) {
        alert("Cannot update tournament: Completed or archived tournaments are read-only and cannot be modified.");
        return;
      }
    }
    if (state.currentUser && state.currentUser.role === UserRole.ORGANIZER) {
      if (existingCheck && permissions.getStaffRole(state.currentUser.id, existingCheck) === null) {
        alert("You do not have permission to manage this tournament.");
        return;
      }
    }

    let finalTournament = updated;
    const isBackendTourney = isBackendTournament(updated, state.currentUser);
    const shouldSkipBackendPut = apiPayload === false || apiPayload === null || Boolean((apiPayload as any)?.skipBackendPut);
    if (isBackendTourney && !shouldSkipBackendPut) {
      const payloadToSend: UpdateTournamentDto | Partial<Tournament> = (typeof apiPayload === 'object' && apiPayload !== null ? apiPayload : undefined) || (
        (!updated.isRegistrationOpen && updated.lifecycleState === 'REGISTRATION_CLOSED' && existingCheck?.isRegistrationOpen)
          ? { status: "REGISTRATION_CLOSED" as any }
          : (updated.isRegistrationOpen && updated.lifecycleState === 'REGISTRATION_OPEN' && existingCheck && (!existingCheck.isRegistrationOpen || existingCheck.lifecycleState === 'REGISTRATION_CLOSED'))
            ? (updated.settings?.registrationEnd || updated.registrationEndDate
                ? {
                    status: "REGISTRATION_OPEN",
                    settings: {
                      registrationEnd: updated.settings?.registrationEnd || (updated.registrationEndDate ? new Date(updated.registrationEndDate).toISOString() : undefined),
                    },
                  }
                : { status: "REGISTRATION_OPEN" })
            : updated
      );
      const savedTourney = await tournamentService.updateTournament(updated.id, payloadToSend);
      if (savedTourney) {
        const mergedRounds = (savedTourney.rounds && savedTourney.rounds.length > 0)
          ? savedTourney.rounds.map(sr => {
              const matchingUpdatedRound = updated.rounds?.find(ur => (ur as any).id === (sr as any).id || ur.roundNumber === sr.roundNumber);
              return {
                ...sr,
                matches: (sr.matches || []).map(sm => {
                  const matchingUpdatedMatch = matchingUpdatedRound?.matches?.find(um =>
                    um.id === sm.id ||
                    um.matchId === sm.id ||
                    (um.roundNumber === sm.roundNumber && (um.matchIndex === sm.matchIndex || um.matchNumber === sm.matchNumber))
                  );
                  return {
                    ...sm,
                    date: sm.date || matchingUpdatedMatch?.date,
                    time: sm.time || matchingUpdatedMatch?.time,
                    resource: sm.resource || matchingUpdatedMatch?.resource,
                    estimatedStartTime: sm.estimatedStartTime || matchingUpdatedMatch?.estimatedStartTime,
                    estimatedEndTime: sm.estimatedEndTime || matchingUpdatedMatch?.estimatedEndTime,
                    scheduledTime: (sm as any).scheduledTime || (matchingUpdatedMatch as any)?.scheduledTime,
                  } as any;
                })
              };
            })
          : (updated.rounds || []);

        const mergedStages = (savedTourney.stages && savedTourney.stages.length > 0)
          ? savedTourney.stages.map((st, idx) => {
              const matchingUpdatedStage = updated.stages?.find(us => us.id === st.id) || updated.stages?.[idx];
              return {
                ...st,
                rounds: (st.rounds && st.rounds.length > 0) ? st.rounds : (matchingUpdatedStage?.rounds || (idx === 0 ? mergedRounds : [])),
                qualifiedParticipantIds: (st.qualifiedParticipantIds && st.qualifiedParticipantIds.length > 0)
                  ? st.qualifiedParticipantIds
                  : matchingUpdatedStage?.qualifiedParticipantIds,
                qualifiedParticipants: (st.qualifiedParticipants && st.qualifiedParticipants.length > 0)
                  ? st.qualifiedParticipants
                  : matchingUpdatedStage?.qualifiedParticipants,
                matchFormat: st.matchFormat || matchingUpdatedStage?.matchFormat,
                ruleSet: st.ruleSet || matchingUpdatedStage?.ruleSet,
                stageOptions: Array.isArray(st.stageOptions?.tiebreakers)
                  ? st.stageOptions
                  : (matchingUpdatedStage?.stageOptions ?? st.stageOptions),
                options: Array.isArray(st.options?.tiebreakers)
                  ? st.options
                  : (matchingUpdatedStage?.options ? { ...matchingUpdatedStage.options, ...(st.options || {}) } : st.options),
              };
            })
          : (updated.stages || undefined);

        finalTournament = {
          ...updated,
          ...savedTourney,
          rounds: mergedRounds,
          groups: (savedTourney.groups && savedTourney.groups.length > 0)
            ? savedTourney.groups
            : (updated.groups || undefined),
          playoffRounds: (savedTourney.playoffRounds && savedTourney.playoffRounds.length > 0)
            ? savedTourney.playoffRounds
            : (updated.playoffRounds || undefined),
          stages: mergedStages,
        };
      }
    }

    setState(prev => {
      const existing = prev.tournaments.find(t => t.id === finalTournament.id);
      const newNotifs: AppNotification[] = [];

      const pushNotif = (category: NotificationCategory, title: string, message: string, userId: string = "all", extras?: { tournamentId?: string, teamId?: string, matchId?: string }) => {
        const isDuplicate = (prev.notifications || []).some(n => 
          n.title === title && 
          n.message === message && 
          n.userId === userId &&
          !n.isRead && 
          (Date.now() - new Date(n.createdAt).getTime()) < 2000
        ) || newNotifs.some(n =>
          n.title === title &&
          n.message === message &&
          n.userId === userId
        );
        if (isDuplicate) return;

        newNotifs.push({
          id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
          userId,
          title,
          message,
          category,
          isRead: false,
          createdAt: new Date().toISOString(),
          ...extras
        });
      };

      if (existing) {
        // 1. Check if check-in opened
        if (!existing.isCheckInActive && finalTournament.isCheckInActive) {
          pushNotif("Tournament", "Check-In Opened", `Check-in is now active for "${finalTournament.name}". Please check in before the deadline: ${finalTournament.checkInDeadline || "N/A"}.`, "all", { tournamentId: finalTournament.id });
          pushNotif("Organizer", "Check-In Period Active", `Check-in phase has begun for "${finalTournament.name}". Track competitor check-in statuses.`, "user-organizer-1", { tournamentId: finalTournament.id });
        }

        // 2. Check if tournament started
        if (existing.status === TournamentStatus.SETUP && finalTournament.status === TournamentStatus.LIVE) {
          pushNotif("Tournament", "Tournament Started", `"${finalTournament.name}" is now LIVE! Brackets have been generated and matches are starting.`, "all", { tournamentId: finalTournament.id });
        }

        // 3. Check if tournament completed
        if (existing.status === TournamentStatus.LIVE && finalTournament.status === TournamentStatus.COMPLETED) {
          pushNotif("Tournament", "Tournament Completed", `"${finalTournament.name}" has completed! Congratulations to the champions!`, "all", { tournamentId: finalTournament.id });
          pushNotif("Organizer", "Tournament Completed", `"${finalTournament.name}" has successfully finished. Final placements and audits are recorded.`, "user-organizer-1", { tournamentId: finalTournament.id });
        }

        // 4. Check if tournament is archived
        if (!existing.isArchived && finalTournament.isArchived) {
          pushNotif("Tournament", "Tournament Archived", `"${finalTournament.name}" has been archived.`, "all", { tournamentId: finalTournament.id });
        }

        // 5. Participants changes
        const prevParts = existing.participants || [];
        const currParts = finalTournament.participants || [];

        // Detect new registrations
        if (currParts.length > prevParts.length) {
          const added = currParts.filter(p => !prevParts.some(pp => pp.id === p.id));
          added.forEach(p => {
            pushNotif("Tournament", "Registration Submitted", `Your registration request for "${finalTournament.name}" has been submitted.`, p.id, { tournamentId: finalTournament.id });
            pushNotif("Organizer", "New Registration", `New participant "${p.name}" registered for "${finalTournament.name}".`, "user-organizer-1", { tournamentId: finalTournament.id });
          });
        }

        // Detect registration withdrawals
        if (currParts.length < prevParts.length) {
          const removed = prevParts.filter(p => !currParts.some(cc => cc.id === p.id));
          removed.forEach(p => {
            pushNotif("Organizer", "Registration Withdrawn", `Participant "${p.name}" withdrew from "${finalTournament.name}".`, "user-organizer-1", { tournamentId: finalTournament.id });
          });
        }

        // Detect approvals / check-in completions
        currParts.forEach(currP => {
          const prevP = prevParts.find(pp => pp.id === currP.id);
          if (prevP) {
            // Approved
            if (!prevP.registrationApproved && currP.registrationApproved) {
              pushNotif("Tournament", "Registration Approved", `Your entry for "${finalTournament.name}" has been APPROVED by the organizer!`, currP.id, { tournamentId: finalTournament.id });
              pushNotif("Organizer", "Registration Approved", `Entry for "${currP.name}" in "${finalTournament.name}" has been approved.`, "user-organizer-1", { tournamentId: finalTournament.id });
            }
            // Rejected
            if (prevP.registrationStatus !== 'Rejected' && currP.registrationStatus === 'Rejected') {
              pushNotif("Tournament", "Registration Rejected", `Your registration for "${finalTournament.name}" was not approved by the organizer.`, currP.id, { tournamentId: finalTournament.id });
            }
            // Check-in
            if (!prevP.checkedIn && currP.checkedIn) {
              pushNotif("Tournament", "Check-In Completed", `Successfully checked in for "${finalTournament.name}". Ready for match pairing.`, currP.id, { tournamentId: finalTournament.id });
              pushNotif("Organizer", "Check-In Completed", `Competitor "${currP.name}" has checked in for "${finalTournament.name}".`, "user-organizer-1", { tournamentId: finalTournament.id });
            }
          }
        });

        // 6. Check if brackets generated
        const prevHasRounds = (existing.rounds && existing.rounds.length > 0) || (existing.playoffRounds && existing.playoffRounds.length > 0);
        const currHasRounds = (finalTournament.rounds && finalTournament.rounds.length > 0) || (finalTournament.playoffRounds && finalTournament.playoffRounds.length > 0);
        if (!prevHasRounds && currHasRounds) {
          pushNotif("Tournament", "Brackets Generated", `Brackets and initial pairings are now live for "${finalTournament.name}".`, "all", { tournamentId: finalTournament.id });
        }

        // 7. Check matches
        const prevRounds = [
          ...(existing.rounds || []),
          ...(existing.groups?.flatMap(g => g.rounds || []) || []),
          ...(existing.playoffRounds || [])
        ];
        const currRounds = [
          ...(finalTournament.rounds || []),
          ...(finalTournament.groups?.flatMap(g => g.rounds || []) || []),
          ...(finalTournament.playoffRounds || [])
        ];

        const prevMatches = prevRounds.flatMap(r => r.matches || []);
        const currMatches = currRounds.flatMap(r => r.matches || []);

        currMatches.forEach(currM => {
          const prevM = prevMatches.find(pm => pm.id === currM.id);
          if (prevM) {
            const dateChanged = prevM.date !== currM.date;
            const statusChanged = prevM.status !== currM.status;
            const scoreChanged = prevM.scoreA !== currM.scoreA || prevM.scoreB !== currM.scoreB;
            const playersChanged = prevM.playerAId !== currM.playerAId || prevM.playerBId !== currM.playerBId;

            if (playersChanged && currM.playerAId && currM.playerBId) {
              [currM.playerAId, currM.playerBId].forEach(pId => {
                pushNotif("Match", "Opponent Changed", `Your opponent in match "${currM.roundName}" has changed to ${pId === currM.playerAId ? currM.playerBName : currM.playerAName}.`, pId, { tournamentId: finalTournament.id, matchId: currM.id });
              });
            }

            if (dateChanged && currM.date) {
              const players = [currM.playerAId, currM.playerBId].filter(Boolean) as string[];
              players.forEach(pId => {
                pushNotif("Match", "Match Scheduled", `Your match in "${finalTournament.name}" is scheduled for ${currM.date}.`, pId, { tournamentId: finalTournament.id, matchId: currM.id });
              });
            }

            if (scoreChanged || statusChanged) {
              const players = [currM.playerAId, currM.playerBId].filter(Boolean) as string[];
              players.forEach(pId => {
                pushNotif("Match", "Match Updated", `Match score updated in "${finalTournament.name}": ${currM.playerAName} (${currM.scoreA || 0}) vs ${currM.playerBName} (${currM.scoreB || 0}).`, pId, { tournamentId: finalTournament.id, matchId: currM.id });
              });
            }
          } else {
            if (currM.playerAId || currM.playerBId) {
              const players = [currM.playerAId, currM.playerBId].filter(Boolean) as string[];
              players.forEach(pId => {
                pushNotif("Match", "Match Scheduled", `A new match has been scheduled for you in "${finalTournament.name}".`, pId, { tournamentId: finalTournament.id, matchId: currM.id });
              });
            }
          }
        });

        // 8. Check-in closed summary
        if (existing.isCheckInActive && !finalTournament.isCheckInActive) {
          const totalCheckedIn = finalTournament.participants?.filter(p => p.checkedIn).length || 0;
          pushNotif("Organizer", "Check-In Ended Summary", `Check-in has concluded for "${finalTournament.name}". Total competitors checked in: ${totalCheckedIn}.`, "user-organizer-1", { tournamentId: finalTournament.id });
        }

        // 9. Check-in reminder
        if (finalTournament.lastCheckInReminderAt !== existing.lastCheckInReminderAt && finalTournament.lastCheckInReminderAt) {
          pushNotif("Tournament", "Check-In Reminder", `Reminder: Please check in for "${finalTournament.name}" if you haven't already. The deadline is ${finalTournament.checkInDeadline || "N/A"}.`, "all", { tournamentId: finalTournament.id });
        }

        // 10. Match disputes
        const prevDisputes = existing.disputes || [];
        const currDisputes = finalTournament.disputes || [];
        if (currDisputes.length > prevDisputes.length) {
          const addedDisputes = currDisputes.filter(d => !prevDisputes.some(pd => pd.timestamp === d.timestamp));
          addedDisputes.forEach(d => {
            pushNotif("Organizer", "Match Dispute", `Match Dispute: ${d.reason} (Filed by "${d.userName}" for Match ID ${d.matchId}).`, "user-organizer-1", { tournamentId: finalTournament.id, matchId: d.matchId });
          });
        }

        // 11. Low participation / registration deadline check
        if (existing.status === TournamentStatus.SETUP && finalTournament.status === TournamentStatus.SETUP) {
          const minRequired = finalTournament.minTeamSize || 4;
          const currentCount = finalTournament.participants?.length || 0;
          if (currentCount < minRequired && existing.participants?.length !== currentCount) {
            pushNotif("Organizer", "Low Participation Warning", `"${finalTournament.name}" currently has low participation: ${currentCount}/${minRequired} required. Consider extending registration.`, "user-organizer-1", { tournamentId: finalTournament.id });
          }
        }
      }

      return {
        ...prev,
        tournaments: prev.tournaments.map(t => t.id === finalTournament.id ? finalTournament : t),
        notifications: [...newNotifs, ...(prev.notifications || [])]
      };
    });
    if (selectedOfficiatingTournament?.id === finalTournament.id) {
      setSelectedOfficiatingTournament(finalTournament);
    }
    if (isTournamentClosed(finalTournament) && typeof window !== "undefined") {
      window.dispatchEvent(new Event("bc-refresh-invitations"));
    }
    logAuditEvent("Tournament Edit", "Tournament", finalTournament.id);
  };

  const handleUpdateTeams = (updatedTeams: Team[]) => {
    if (!verifyActionAllowed("update teams")) return;
    setState(prev => {
      const prevTeams = prev.teams || [];
      const newNotifs: AppNotification[] = [];

      const pushNotif = (category: NotificationCategory, title: string, message: string, userId: string = "all", extras?: { tournamentId?: string, teamId?: string, matchId?: string }) => {
        const isDuplicate = (prev.notifications || []).some(n => 
          n.title === title && 
          n.message === message && 
          n.userId === userId &&
          !n.isRead && 
          (Date.now() - new Date(n.createdAt).getTime()) < 2000
        ) || newNotifs.some(n =>
          n.title === title &&
          n.message === message &&
          n.userId === userId
        );
        if (isDuplicate) return;

        newNotifs.push({
          id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
          userId,
          title,
          message,
          category,
          isRead: false,
          createdAt: new Date().toISOString(),
          ...extras
        });
      };

      if (updatedTeams.length > prevTeams.length) {
        // New Team Created
        const added = updatedTeams.filter(t => !prevTeams.some(pt => pt.id === t.id));
        added.forEach(t => {
          pushNotif("Team", "Team Created", `Your team "${t.name}" [${t.tag || ""}] has been successfully created.`, t.captainId, { teamId: t.id });
          pushNotif("Organizer", "Team Created", `Roster team "${t.name}" [${t.tag || ""}] established on the platform.`, "user-organizer-1", { teamId: t.id });
        });
      } else if (updatedTeams.length === prevTeams.length) {
        // Team updated or player invitation/alignment changed
        updatedTeams.forEach(currT => {
          const prevT = prevTeams.find(pt => pt.id === currT.id);
          if (prevT) {
            // Check for team name/tag update
            if (prevT.name !== currT.name || prevT.tag !== currT.tag) {
              currT.players.forEach(p => {
                pushNotif("Team", "Team Updated", `Team profiles updated: "${prevT.name}" is now "${currT.name}".`, p.id, { teamId: currT.id });
              });
              pushNotif("Organizer", "Team Updated", `Team details updated: "${prevT.name}" [${prevT.tag || ""}] -> "${currT.name}" [${currT.tag || ""}].`, "user-organizer-1", { teamId: currT.id });
            }

            // Check for captain change
            if (prevT.captainId !== currT.captainId) {
              pushNotif("Team", "Captain Changed", `Captaincy for team "${currT.name}" has been transferred.`, currT.captainId, { teamId: currT.id });
              if (prevT.captainId) {
                pushNotif("Team", "Captain Changed", `You are no longer the captain of team "${currT.name}".`, prevT.captainId, { teamId: currT.id });
              }
            }

            // Check for player joins/leaves
            const prevPlayers = prevT.players || [];
            const currPlayers = currT.players || [];
            if (currPlayers.length > prevPlayers.length) {
              const joined = currPlayers.filter(p => !prevPlayers.some(pp => pp.id === p.id));
              joined.forEach(p => {
                pushNotif("Team", "Team Invitation Accepted", `Your invitation to join "${currT.name}" has been accepted.`, currT.captainId, { teamId: currT.id });
                pushNotif("Team", "Team Joined", `You have successfully joined the team "${currT.name}".`, p.id, { teamId: currT.id });
              });
            }
          }
        });
      }

      return {
        ...prev,
        teams: updatedTeams,
        notifications: [...newNotifs, ...(prev.notifications || [])]
      };
    });
  };

  const handleDeleteTournament = async (idToDelete: string): Promise<void> => {
    if (!verifyActionAllowed("delete tournament")) return;
    const existing = state.tournaments.find(t => t.id === idToDelete);
    if (state.currentUser && existing && !permissions.canDeleteTournament(state.currentUser.id, existing)) {
      alert("You do not have permission to manage this tournament.");
      return;
    }

    const isBackendTourney = isBackendTournament(existing || idToDelete, state.currentUser);
    if (isBackendTourney) {
      try {
        await tournamentService.deleteTournament(idToDelete);
      } catch (err: any) {
        console.error("[App] Failed to delete tournament on backend:", err);
        const errMsg = err?.response?.data?.message || err?.message || "Failed to delete tournament on backend.";
        alert(errMsg);
        throw err;
      }
    }

    setState(prev => ({
      ...prev,
      tournaments: prev.tournaments.filter(t => t.id !== idToDelete)
    }));

    if (selectedTournamentId === idToDelete) {
      setSelectedTournamentId(null);
      setIsTournamentViewActive(false);
      if (typeof window !== "undefined" && window.location.pathname.startsWith("/tournament")) {
        window.history.pushState(null, "", "/");
      }
    }

    logAuditEvent("Tournament Deletion", "Tournament", idToDelete);
  };

  const handleGenerateNextSwiss = (tournamentId: string) => {
    if (!verifyActionAllowed("generate next Swiss round")) return;
    const existing = state.tournaments.find(t => t.id === tournamentId);
    if (state.currentUser && existing && !permissions.canGenerateBracket(state.currentUser.id, existing)) {
      alert("You do not have permission to manage this tournament.");
      return;
    }
    setState(prev => {
      const updatedTournaments = prev.tournaments.map(t => {
        if (t.id !== tournamentId) return t;
        
        if (t.format === TournamentFormat.MULTI_STAGE) {
          const activeStageIndex = t.stages?.findIndex(s => s.id === t.currentStageId) ?? -1;
          if (activeStageIndex === -1 || !t.stages) return t;
          
          const updatedStages = JSON.parse(JSON.stringify(t.stages)) as Stage[];
          const activeStage = updatedStages[activeStageIndex];
          
          const roundsCopy = JSON.parse(JSON.stringify(activeStage.rounds || []));
          const stageParticipants = activeStage.qualifiedParticipantIds 
            ? t.participants.filter(p => activeStage.qualifiedParticipantIds?.includes(p.id))
            : t.participants;
          const participantsCopy = JSON.parse(JSON.stringify(stageParticipants));
          
          const nextRounds = generateNextSwissRound(roundsCopy, participantsCopy);
          activeStage.rounds = nextRounds;
          
          return {
            ...t,
            stages: updatedStages,
            rounds: nextRounds
          };
        } else {
          const roundsCopy = JSON.parse(JSON.stringify(t.rounds || []));
          const participantsCopy = JSON.parse(JSON.stringify(t.participants));
          const nextRounds = generateNextSwissRound(roundsCopy, participantsCopy);
          return {
            ...t,
            rounds: nextRounds
          };
        }
      });
      return {
        ...prev,
        tournaments: updatedTournaments
      };
    });
    addSystemLog(`Generated next Swiss round for tournament.`);
  };

  const handleAdvanceStage = async (
    tournamentId: string,
    sourceStageId: string,
    targetStageId?: string
  ) => {
    if (!verifyActionAllowed("advance stage")) {
      throw new Error("Permission denied: unable to advance stage.");
    }
    const existing = state.tournaments.find(t => t.id === tournamentId);
    if (state.currentUser && existing && !permissions.canGenerateBracket(state.currentUser.id, existing)) {
      const msg = "You do not have permission to manage stage advancement for this tournament.";
      addSystemLog(`[ERROR] ${msg}`);
      throw new Error(msg);
    }

    const isBackendTourney = isBackendTournament(existing || tournamentId, state.currentUser);
    if (!isBackendTourney) {
      throw new Error("Authoritative stage advancement requires a persisted backend tournament.");
    }

    const sourceStage = existing?.stages?.find(s => s.id === sourceStageId);

    try {
      const { advanceResult, tournament: merged } = await runBackendStageAdvancement(tournamentId, {
        sourceStageId,
        targetStageId,
        sourceStageStatus: sourceStage?.status,
      });

      await handleUpdateTournament(merged, false);
      addSystemLog(
        `Stage advanced via backend: ${advanceResult.qualifiedCount} qualified participants moved to stage ${advanceResult.targetStageId}.`
      );
      return advanceResult;
    } catch (apiErr: any) {
      const errMsg = apiErr?.message || "Stage advancement failed on server.";
      addSystemLog(`[ERROR] Stage advancement failed: ${errMsg}`);
      throw apiErr;
    }
  };

  const handlePropagateGroupPlayoffs = async (
    tournamentId: string,
    sourceStageId?: string,
    targetStageId?: string
  ) => {
    if (!verifyActionAllowed("propagate playoffs")) return;
    const existing = state.tournaments.find(t => t.id === tournamentId);
    if (state.currentUser && existing && !permissions.canGenerateBracket(state.currentUser.id, existing)) {
      const msg = "You do not have permission to manage this tournament.";
      addSystemLog(`[ERROR] ${msg}`);
      throw new Error(msg);
    }

    const isBackendTourney = isBackendTournament(existing || tournamentId, state.currentUser);
    if (isBackendTourney) {
      try {
        const targetTourney = existing || (await tournamentService.getTournament(tournamentId));
        const { tournament: merged } = await runBackendPlayoffPropagation(targetTourney, {
          sourceStageId,
          targetStageId,
        });
        await handleUpdateTournament(merged, false);
        addSystemLog(`Seed Playoffs Bracket completed successfully from backend.`);
        return;
      } catch (apiErr: any) {
        const errMsg = apiErr?.message || "Failed to propagate playoffs on server.";
        console.warn("Backend playoff generation API rejected/failed:", errMsg);
        addSystemLog(`[ERROR] Playoff advancement failed on backend: ${errMsg}`);
        throw apiErr; // Never silently fall back to client-side advancement on backend tournaments
      }
    }

    // Client-side generation & propagation strictly for non-backend Showcase / local demo tournaments
    setState(prev => {
      const updatedTournaments = prev.tournaments.map(t => {
        if (t.id !== tournamentId) return t;
        if (!t.groups || t.groups.length === 0) return t;

        const groupsCopy: Group[] = JSON.parse(JSON.stringify(t.groups));
        let playoffRoundsCopy: Round[] = t.playoffRounds && t.playoffRounds.length > 0
          ? JSON.parse(JSON.stringify(t.playoffRounds))
          : [];

        if (playoffRoundsCopy.length === 0) {
          const gen = generateGroupStageAndPlayoffs(t.participants, {
            numGroups: groupsCopy.length,
            qualifiersPerGroup: t.qualifiersPerGroup || 2
          });
          playoffRoundsCopy = gen.playoffRounds;
        }

        const success = propagateGroupStageToPlayoffs(groupsCopy, playoffRoundsCopy, t.participants, t);
        if (success) {
          const updatedStages = t.stages ? JSON.parse(JSON.stringify(t.stages)) : undefined;
          if (updatedStages && updatedStages.length > 1) {
            updatedStages[0].status = 'Completed' as any;
            updatedStages[1].status = 'Live' as any;
            updatedStages[1].rounds = playoffRoundsCopy;
            updatedStages[1].playoffRounds = playoffRoundsCopy;
          }
          const updated: Tournament = {
            ...t,
            groups: groupsCopy,
            playoffRounds: playoffRoundsCopy,
            stages: updatedStages,
            currentStageId: updatedStages?.[1]?.id || t.currentStageId
          };
          return updated;
        }
        return t;
      });
      return {
        ...prev,
        tournaments: updatedTournaments
      };
    });

    addSystemLog(`Seed Playoffs Bracket completed successfully.`);
  };

  const handleMatchSubmit = (scoreA: number, scoreB: number, notes: string, winnerAOrB: 'A' | 'B' | 'draw', screenshot?: string, screenshots?: MatchScreenshot[], structuredResult?: any) => {
    console.log("[SHOWCASE_DIAG][handleMatchSubmit]", {
      reactPlaygroundEnabled: playgroundEnabled,
      sessionPlayground: typeof window !== "undefined" ? window.sessionStorage.getItem("bc_showcase_playground") : undefined,
      sessionExperience: typeof window !== "undefined" ? window.sessionStorage.getItem("bc_showcase_experience") : undefined,
      currentUserId: state.currentUser?.id,
      currentUserIsMock: state.currentUser?.isMock,
      tournamentId: selectedTournamentId,
    });
    if (!verifyActionAllowed("submit match score")) return;
    if (!selectedMatch || !selectedTournamentId) return;

    // Find the tournament first to read its rules
    const targetTournament = resolveSelectedTournament();
    if (!targetTournament) return;
    const isTargetTournamentLive = targetTournament.status === TournamentStatus.LIVE;

    if (targetTournament.status === TournamentStatus.COMPLETED || targetTournament.isArchived) {
      alert("Cannot modify matches: This tournament has already been completed or archived.");
      return;
    }

    const isRealCompetitor = (id: string | undefined, name: string | undefined): boolean => {
      if (!id || !name) return false;
      const cleanId = id.trim().toUpperCase();
      const cleanName = name.trim().toUpperCase();
      if (cleanId === "" || cleanId === "TBD" || cleanId === "BYE") return false;
      if (cleanName === "" || cleanName === "TBD" || cleanName === "BYE") return false;
      return true;
    };

    if (!isRealCompetitor(selectedMatch.playerAId, selectedMatch.playerAName) || 
        !isRealCompetitor(selectedMatch.playerBId, selectedMatch.playerBName)) {
      alert("Error: Both participants must be real, populated competitors. Cannot record result against a placeholder (TBD/BYE).");
      return;
    }

    const isCompleted = selectedMatch.status === MatchStatus.COMPLETED;
    const isAuthorizedForMatch = permissions.canReportScoreForMatch(
      state.currentUser?.id,
      selectedMatch,
      targetTournament,
      state.currentUser
    );
    const hasPerm = isCompleted
      ? (permissions.canUndoScore(state.currentUser?.id, targetTournament) || isAuthorizedForMatch)
      : isAuthorizedForMatch;

    if (!hasPerm) {
      const errMsg = isCompleted
        ? "You do not have permission to edit or undo match scores for this tournament. Only Owner, Admin, and assigned match referees can perform updates."
        : "You do not have permission to report match scores for this tournament. Only Organizers and assigned match referees can report scores.";
      alert(errMsg);
      addSystemLog(`Permission Denied: User "${state.currentUser?.name || "Viewer"}" attempted to submit score for match "${selectedMatch.id}".`);
      return;
    }

    // Edit validation for all formats (including Double Elimination)
    if (selectedMatch.status === MatchStatus.COMPLETED) {
      const allRoundsList: Round[] = [];
      if (targetTournament.rounds) allRoundsList.push(...targetTournament.rounds);
      if (targetTournament.groups) {
        targetTournament.groups.forEach(g => {
          if (g.rounds) allRoundsList.push(...g.rounds);
        });
      }
      if (targetTournament.playoffRounds) allRoundsList.push(...targetTournament.playoffRounds);
      
      const allTourneyMatches = allRoundsList.flatMap(r => r.matches);
      
      const getDownstream = (mId: string): Match[] => {
        const list: Match[] = [];
        const visited = new Set<string>();
        const queue = [mId];
        while (queue.length > 0) {
          const currId = queue.shift()!;
          if (visited.has(currId)) continue;
          visited.add(currId);
          const curr = allTourneyMatches.find(m => m.id === currId);
          if (curr) {
            if (curr.nextMatchId) {
              const nxt = allTourneyMatches.find(m => m.id === curr.nextMatchId);
              if (nxt) {
                list.push(nxt);
                queue.push(nxt.id);
              }
            }
            if (curr.losersNextMatchId) {
              const nxtL = allTourneyMatches.find(m => m.id === curr.losersNextMatchId);
              if (nxtL) {
                list.push(nxtL);
                queue.push(nxtL.id);
              }
            }
          }
        }
        return list;
      };
      
      const downstream = getDownstream(selectedMatch.id);
      if (downstream.some(m => m.status === MatchStatus.COMPLETED)) {
        alert("This result cannot be edited because later matches have already been completed.");
        return;
      }
    }


    // Find the match's format using the universal tournament rules resolver
    const canonical = resolveGameRules(targetTournament.game);
    const format = resolveEffectiveMatchFormat(selectedMatch, targetTournament, canonical);

    const scoreRule = targetTournament.scoreRule || canonical.scoreRule;

    const activeStage = targetTournament?.stages?.find(s => s.id === targetTournament?.currentStageId);
    const actualFormat = (targetTournament?.format === TournamentFormat.MULTI_STAGE && activeStage) ? activeStage.format : targetTournament?.format;
    const isSwiss = actualFormat === TournamentFormat.SWISS;
    const allowDraws = Boolean(targetTournament?.ruleSet?.allowDraws || (gameSupportsDraws(targetTournament.game) && (isSwiss || targetTournament.format === TournamentFormat.GROUP_STAGE_PLAYOFFS || (selectedMatch as any)?.groupId)));

    // Validate score
    const validationError = validateMatchScore(scoreA, scoreB, format, scoreRule, allowDraws, structuredResult);
    if (validationError) {
      alert(`Invalid Score: ${validationError}`);
      return;
    }

    // Verify declared winner matches score
    if (scoreRule !== "BRACKET_WINNER_ONLY") {
      if (winnerAOrB === 'draw') {
        if (scoreA !== scoreB) {
          alert("Conflict: For a declared Draw, scores must be equal.");
          return;
        }
      } else {
        const winnerScore = winnerAOrB === 'A' ? scoreA : scoreB;
        const loserScore = winnerAOrB === 'A' ? scoreB : scoreA;
        if (winnerScore < loserScore) {
          alert("Conflict: The declared winner cannot have a lower score than the opponent.");
          return;
        }
      }
    }

    const isBackendTourney = isBackendTournament(targetTournament, state.currentUser);
    if (isBackendTourney) {
      matchService.submitScore({
        matchId: selectedMatch.matchId || selectedMatch.id,
        tournamentId: targetTournament.id,
        match: selectedMatch,
        scoreA,
        scoreB,
        winnerAOrB,
        notes,
        screenshot,
        screenshots,
        structuredResult
      }).then(async (response) => {
        // Handle pending player submission vs authoritative completion
        if (response && (response as any).status === 'PENDING') {
          alert((response as any).message || "Score submitted successfully. Pending organizer approval.");
          if (isTargetTournamentLive) {
            addSystemLog(`[MATCH SUBMISSION] Score submitted for Match "${selectedMatch.id}" [${scoreA} - ${scoreB}] - Pending organizer review.`);
          }
          eventDispatcher.emit({
            type: 'SCORE_SUBMISSION_PENDING',
            timestamp: new Date().toISOString(),
            recipientId: targetTournament.ownerId || targetTournament.organizerId || 'organizer',
            recipientType: 'Organizer',
            title: 'New Score Submission Pending Review',
            message: `A participant submitted scores (${scoreA} - ${scoreB}) for a match in "${targetTournament.name}". Review required.`,
            relatedTournamentId: targetTournament.id,
            relatedMatchId: selectedMatch.id,
            priority: 'HIGH',
            actionLabel: 'Review Submission',
            actionRoute: `/tournament/${targetTournament.id}?match=${selectedMatch.id}`,
            metadata: {
              tournamentId: targetTournament.id,
              matchId: selectedMatch.id,
              tournamentName: targetTournament.name,
            }
          });
          setSelectedMatch(null);
          return;
        }

        const refreshed = await tournamentService.getTournament(targetTournament.id);
        if (refreshed) {
          setState(prev => ({
            ...prev,
            tournaments: prev.tournaments.map(t => t.id === targetTournament.id ? refreshed : t)
          }));
          if (isTargetTournamentLive) {
            addSystemLog(`[MATCH SYNC] Match score for "${selectedMatch.id}" [${scoreA} - ${scoreB}] successfully saved and propagated on server.`);
            logAuditEvent("Match Reporting", "Match", selectedMatch.id);
          }
          setSelectedMatch(null);
        }
      }).catch((err: any) => {
        console.error("[handleMatchSubmit] Backend score submission failed:", err);
        alert(`Failed to save match score on server: ${err?.message || "Please check backend status and permissions."}`);
        if (isTargetTournamentLive) {
          addSystemLog(`[ERROR] Backend match score submission failed for Match ${selectedMatch.id}: ${err?.message}`);
        }
      });
      return;
    }

    let verificationLogs: string[] = [];

    setState(prev => {
      const updatedTournaments = prev.tournaments.map(t => {
        if (t.id !== targetTournament.id) return t;

        if (t.format === TournamentFormat.SWISS) {
          const swissEngine = TournamentEngineFactory.getEngine(TournamentFormat.SWISS);
          const result = swissEngine.reportMatch(t, selectedMatch.id, scoreA, scoreB, { notes, screenshot, screenshots, winnerAOrB, structuredResult });
          
          let updatedStatus = t.status;
          if (updatedStatus === TournamentStatus.SETUP) {
            updatedStatus = TournamentStatus.LIVE;
          }
          if (swissEngine.isTournamentComplete({ ...t, rounds: result.rounds, championId: result.championId })) {
            updatedStatus = TournamentStatus.COMPLETED;
          }

          verificationLogs.push(`Swiss Match updated: ${selectedMatch.id} [${scoreA} - ${scoreB}]`);
          verificationLogs.push(`State saved and Swiss bracket updated.`);

          return {
            ...t,
            status: updatedStatus,
            rounds: result.rounds,
            championId: result.championId || t.championId,
            runnerUpId: result.runnerUpId || t.runnerUpId
          };
        }

        if (t.format === TournamentFormat.MULTI_STAGE) {
          const multiStageEngine = TournamentEngineFactory.getEngine(TournamentFormat.MULTI_STAGE);
          const result = multiStageEngine.reportMatch(t, selectedMatch.id, scoreA, scoreB, { notes, screenshot, screenshots, winnerAOrB, structuredResult });
          
          let updatedStatus = t.status;
          if (updatedStatus === TournamentStatus.SETUP) {
            updatedStatus = TournamentStatus.LIVE;
          }
          if (multiStageEngine.isTournamentComplete({ ...t, stages: result.stages || t.stages })) {
            updatedStatus = TournamentStatus.COMPLETED;
          }

          verificationLogs.push(`Multi-Stage Match updated: ${selectedMatch.id} [${scoreA} - ${scoreB}]`);
          verificationLogs.push(`State saved and Multi-Stage bracket updated.`);

          return {
            ...t,
            status: updatedStatus,
            stages: result.stages || t.stages,
            currentStageId: result.currentStageId || t.currentStageId,
            rounds: result.rounds || [],
            groups: result.groups,
            playoffRounds: result.playoffRounds,
            championId: result.championId || t.championId,
            runnerUpId: result.runnerUpId || t.runnerUpId,
            placements: result.placements || t.placements,
            participantPlacements: result.participantPlacements || t.participantPlacements
          };
        }

        // 1. Locate and update the match in t.rounds (Single/Double/Swiss/Round Robin)
        const updatedRounds = t.rounds ? t.rounds.map(r => {
          const updatedMatches = r.matches.map(m => {
            if (m.id === selectedMatch.id) {
              return {
                ...m,
                scoreA,
                scoreB,
                notes,
                structuredResult,
                screenshot,
                screenshots,
                winnerAOrB,
                status: MatchStatus.COMPLETED,
                actualEndTime: new Date().toISOString(),
                winnerId: winnerAOrB === 'A' ? m.playerAId : m.playerBId
              };
            }
            return m;
          });
          return { ...r, matches: updatedMatches };
        }) : [];

        // 2. Locate and update the match in t.groups (Group stage of Group Stage + Playoffs)
        const updatedGroups = t.groups ? t.groups.map(g => {
          const updatedRoundsInGroup = g.rounds ? g.rounds.map(r => {
            const updatedMatches = r.matches.map(m => {
              if (m.id === selectedMatch.id) {
                return {
                  ...m,
                  scoreA,
                  scoreB,
                  notes,
                  structuredResult,
                  screenshot,
                  screenshots,
                  winnerAOrB,
                  status: MatchStatus.COMPLETED,
                  actualEndTime: new Date().toISOString(),
                  winnerId: winnerAOrB === 'A' ? m.playerAId : m.playerBId
                };
              }
              return m;
            });
            return { ...r, matches: updatedMatches };
          }) : [];
          return { ...g, rounds: updatedRoundsInGroup };
        }) : undefined;

        // 3. Locate and update the match in t.playoffRounds (Playoff phase of Group Stage + Playoffs)
        const updatedPlayoffRounds = t.playoffRounds ? t.playoffRounds.map(r => {
          const updatedMatches = r.matches.map(m => {
            if (m.id === selectedMatch.id) {
              return {
                ...m,
                scoreA,
                scoreB,
                notes,
                structuredResult,
                screenshot,
                screenshots,
                winnerAOrB,
                status: MatchStatus.COMPLETED,
                actualEndTime: new Date().toISOString(),
                winnerId: winnerAOrB === 'A' ? m.playerAId : m.playerBId
              };
            }
            return m;
          });
          return { ...r, matches: updatedMatches };
        }) : undefined;

        // Automatically generate tie-breakers for Round Robin tournaments if ties remain
        if (t.format === TournamentFormat.ROUND_ROBIN && updatedRounds) {
          const rrEngine = TournamentEngineFactory.getEngine(TournamentFormat.ROUND_ROBIN);
          const hasTieBreakerRound = updatedRounds.some(r => r.name === "Tie-Breakers");
          
          if (!hasTieBreakerRound) {
            const standardCompleted = updatedRounds.every(r => r.matches.every(m => m.status === MatchStatus.COMPLETED));
            if (standardCompleted && updatedRounds.length > 0) {
              const standings = rrEngine.getStandings({ ...t, rounds: updatedRounds });
              
              const ties: any[][] = [];
              let currentTie: any[] = [];
              for (let i = 0; i < standings.length; i++) {
                if (i === 0) {
                  currentTie.push(standings[i]);
                } else {
                  const prev = standings[i - 1];
                  const curr = standings[i];
                  const isTied = curr.points === prev.points && 
                                 curr.scoreDiff === prev.scoreDiff && 
                                 curr.wins === prev.wins;
                  if (isTied) {
                    currentTie.push(curr);
                  } else {
                    if (currentTie.length > 1) {
                      ties.push(currentTie);
                    }
                    currentTie = [curr];
                  }
                }
              }
              if (currentTie.length > 1) {
                ties.push(currentTie);
              }

              if (ties.length > 0) {
                const tieMatches: Match[] = [];
                ties.forEach((tieGroup, groupIdx) => {
                  for (let i = 0; i < tieGroup.length; i++) {
                    for (let j = i + 1; j < tieGroup.length; j++) {
                      const pA = tieGroup[i];
                      const pB = tieGroup[j];
                      const matchIdx = tieMatches.length;
                      tieMatches.push({
                        id: `tie-breaker-rr-${groupIdx}-${pA.participantId}-${pB.participantId}`,
                        playerAId: pA.participantId,
                        playerBId: pB.participantId,
                        playerAName: pA.name,
                        playerBName: pB.name,
                        status: MatchStatus.SCHEDULED,
                        scoreA: undefined,
                        scoreB: undefined,
                        roundNumber: updatedRounds.length + 1,
                        roundName: "Tie-Breakers",
                        matchIndex: matchIdx
                      });
                    }
                  }
                });

                if (tieMatches.length > 0) {
                  updatedRounds.push({
                    roundNumber: updatedRounds.length + 1,
                    name: "Tie-Breakers",
                    matches: tieMatches
                  });
                  verificationLogs.push(`Automatically generated ${tieMatches.length} tie-break matches to resolve standings ties.`);
                }
              }
            }
          }
        }

        // Collect all rounds from all active structures for propagation
        const allRounds: Round[] = [];
        if (updatedRounds) allRounds.push(...updatedRounds);
        if (updatedGroups) {
          updatedGroups.forEach(g => {
            if (g.rounds) allRounds.push(...g.rounds);
          });
        }
        if (updatedPlayoffRounds) allRounds.push(...updatedPlayoffRounds);

        // Reset all derived slots first so that any edit/re-propagation is absolutely fresh and accurate
        const derivedAs = new Set<string>();
        const derivedBs = new Set<string>();
        const allMatchesTemp = allRounds.flatMap(r => r.matches);
        allMatchesTemp.forEach(m => {
          if (m.nextMatchId) {
            if (m.nextMatchSlot === 'A') derivedAs.add(m.nextMatchId);
            if (m.nextMatchSlot === 'B') derivedBs.add(m.nextMatchId);
          }
          if (m.losersNextMatchId) {
            if (m.losersNextMatchSlot === 'A') derivedAs.add(m.losersNextMatchId);
            if (m.losersNextMatchSlot === 'B') derivedBs.add(m.losersNextMatchId);
          }
        });

        allMatchesTemp.forEach(m => {
          if (derivedAs.has(m.id)) {
            m.playerAId = undefined;
            m.playerAName = "TBD";
          }
          if (derivedBs.has(m.id)) {
            m.playerBId = undefined;
            m.playerBName = "TBD";
          }
          if (m.status !== MatchStatus.COMPLETED) {
            m.scoreA = undefined;
            m.scoreB = undefined;
            m.winnerId = undefined;
            m.winnerAOrB = undefined;
            m.status = MatchStatus.SCHEDULED;
          }
        });

        // Propagate winner advancements
        propagateAdvancements(allRounds);

        if (t.format === TournamentFormat.GROUP_STAGE_PLAYOFFS && updatedGroups && updatedPlayoffRounds) {
          propagateGroupStageToPlayoffs(updatedGroups, updatedPlayoffRounds, t.participants, t);
        }

        if (t.format === TournamentFormat.DOUBLE_ELIMINATION) {
          propagateDoubleElimination(allMatchesTemp, t.grandFinalFormat);
        }

        // Determine tournament status and set champion / runner-up
        let updatedStatus = t.status;
        if (updatedStatus === TournamentStatus.SETUP) {
          updatedStatus = TournamentStatus.LIVE;
        }
        let championId: string | undefined = undefined;
        let runnerUpId: string | undefined = undefined;

        const currentUpdatedMatch = allMatchesTemp.find(m => m.id === selectedMatch.id);
        if (currentUpdatedMatch && currentUpdatedMatch.status === MatchStatus.COMPLETED) {
          const winnerId = currentUpdatedMatch.winnerId;
          const winnerName = currentUpdatedMatch.winnerAOrB === 'A' ? currentUpdatedMatch.playerAName : currentUpdatedMatch.playerBName;

          verificationLogs.push(`Match updated: ${currentUpdatedMatch.id} [${scoreA} - ${scoreB}]`);
          verificationLogs.push(`Winner determined: ${winnerName} (ID: ${winnerId})`);
          verificationLogs.push(`Advancement applied to next match slots.`);
        }

        const hasPlayoffs = t.format === TournamentFormat.GROUP_STAGE_PLAYOFFS;
        const targetBracketRounds = hasPlayoffs ? updatedPlayoffRounds : updatedRounds;

        if (t.format === TournamentFormat.DOUBLE_ELIMINATION) {
          const gfRound = allRounds.find(r => r.name === "Grand Finals");
          const gfMatch1 = gfRound?.matches.find(m => m.id === "GF-M1");
          const gfMatch2 = gfRound?.matches.find(m => m.id === "GF-M2");

          if (gfMatch1 && gfMatch1.status === MatchStatus.COMPLETED) {
            if (gfMatch2 && gfMatch2.status === MatchStatus.COMPLETED) {
              championId = gfMatch2.winnerId || undefined;
              runnerUpId = gfMatch2.winnerAOrB === 'A' ? gfMatch2.playerBId : gfMatch2.playerAId;
              updatedStatus = TournamentStatus.COMPLETED;
              verificationLogs.push(`Grand Finals Match 2 completed. Champion: ${gfMatch2.winnerAOrB === 'A' ? gfMatch2.playerAName : gfMatch2.playerBName}`);
            } else {
              championId = gfMatch1.winnerId || undefined;
              runnerUpId = gfMatch1.winnerAOrB === 'A' ? gfMatch1.playerBId : gfMatch1.playerAId;
              updatedStatus = TournamentStatus.COMPLETED;
              verificationLogs.push(`Grand Finals completed. Champion: ${gfMatch1.winnerAOrB === 'A' ? gfMatch1.playerAName : gfMatch1.playerBName}`);
            }
          } else {
            updatedStatus = TournamentStatus.LIVE;
          }
        } else if (targetBracketRounds && targetBracketRounds.length > 0) {
          const finalRound = targetBracketRounds[targetBracketRounds.length - 1];
          const completedFinalMatch = finalRound.matches.find(m => m.status === MatchStatus.COMPLETED);
          if (completedFinalMatch) {
            championId = completedFinalMatch.winnerId || undefined;
            runnerUpId = completedFinalMatch.winnerAOrB === 'A' ? completedFinalMatch.playerBId : completedFinalMatch.playerAId;
            updatedStatus = TournamentStatus.COMPLETED;
            verificationLogs.push(`Finals completed. Champion set: ${completedFinalMatch.winnerAOrB === 'A' ? completedFinalMatch.playerAName : completedFinalMatch.playerBName}`);
          } else {
            updatedStatus = TournamentStatus.LIVE;
          }
        } else {
          // For Swiss or Round Robin, complete when all matches are done
          const allCompleted = allMatchesTemp.every(m => m.status === MatchStatus.COMPLETED);
          if (allCompleted && allMatchesTemp.length > 0) {
            const winCounts: Record<string, number> = {};
            allMatchesTemp.forEach(m => {
              if (m.winnerId) {
                winCounts[m.winnerId] = (winCounts[m.winnerId] || 0) + 1;
              }
            });

            let bestId: string | undefined;
            let maxWins = -1;
            Object.entries(winCounts).forEach(([pId, wins]) => {
              if (wins > maxWins) {
                maxWins = wins;
                bestId = pId;
              }
            });

            if (bestId) {
              championId = bestId;
              updatedStatus = TournamentStatus.COMPLETED;
              const champName = t.participants.find(p => p.id === bestId)?.name || "Championship Winner";
              verificationLogs.push(`All Swiss/RR matches completed. Champion determined by wins: ${champName}`);
            }
          } else {
            updatedStatus = TournamentStatus.LIVE;
          }
        }

        verificationLogs.push(`State saved and bracket re-render triggered.`);

        return {
          ...t,
          status: updatedStatus,
          championId,
          runnerUpId,
          rounds: updatedRounds,
          groups: updatedGroups,
          playoffRounds: updatedPlayoffRounds
        };
      });

      // Format log output
      const timeStr = new Date().toLocaleTimeString();
      const newLogs = verificationLogs.map(line => `[${timeStr}] [VERIFICATION] ${line}`);
      console.log(`[VERIFICATION TRACE]`, verificationLogs);

      return {
        ...prev,
        tournaments: updatedTournaments,
        systemLogs: isTargetTournamentLive ? [...newLogs, ...prev.systemLogs].slice(0, 100) : prev.systemLogs
      };
    });

    // Smart Next Match ETA & Live updates workflow intelligence
    const winningPlayerId = winnerAOrB === 'A' ? selectedMatch.playerAId : selectedMatch.playerBId;
    if (winningPlayerId) {
      setTimeout(() => {
        setState(current => {
          const t = current.tournaments.find(tourney => tourney.id === targetTournament.id || (tourney.slug && tourney.slug === selectedTournamentId));
          if (t) {
            // 1. Generate Next Match ETA notification for the winner
            generateNextMatchETA(t, selectedMatch, winningPlayerId, (text) => {
              if (isTargetTournamentLive) {
                current.systemLogs = [`[${new Date().toLocaleTimeString()}] [INTELLIGENCE] ${text}`, ...current.systemLogs];
              }
            });

            // 2. Trigger Live ETA updates for other waiting participants in this tournament
            triggerLiveETAUpdates(current.notifications, t, selectedMatch, (updatedNotifs) => {
              current.notifications = updatedNotifs;
            });
          }
          return { ...current };
        });
      }, 150);
    }

    if (isTargetTournamentLive) {
      logAuditEvent("Match Reporting", "Match", selectedMatch.id);
    }
    setSelectedMatch(null);
  };

  const handleMatchReset = async () => {
    if (!verifyActionAllowed("reset match result")) return;
    if (!selectedMatch || !selectedTournamentId) return;
    
    const targetTournament = resolveSelectedTournament();
    if (!targetTournament) return;
    const canLogOperationalReset =
      targetTournament.status === TournamentStatus.LIVE ||
      targetTournament.status === TournamentStatus.COMPLETED;
    
    if (!permissions.canUndoScore(state.currentUser?.id, targetTournament)) {
      alert("You do not have permission to edit or undo match scores for this tournament. Only Owner and Admin can perform undos.");
      addSystemLog(`Permission Denied: User "${state.currentUser?.name || "Viewer"}" attempted to reset match "${selectedMatch.id}".`);
      return;
    }

    // Validate that no downstream matches are already completed before resetting
    const allRoundsList: Round[] = [];
    if (targetTournament.rounds) allRoundsList.push(...targetTournament.rounds);
    if (targetTournament.groups) {
      targetTournament.groups.forEach(g => {
        if (g.rounds) allRoundsList.push(...g.rounds);
      });
    }
    if (targetTournament.playoffRounds) allRoundsList.push(...targetTournament.playoffRounds);
    
    const allTourneyMatches = allRoundsList.flatMap(r => r.matches);
    
    const getDownstream = (mId: string): Match[] => {
      const list: Match[] = [];
      const visited = new Set<string>();
      const queue = [mId];
      while (queue.length > 0) {
        const currId = queue.shift()!;
        if (visited.has(currId)) continue;
        visited.add(currId);
        const curr = allTourneyMatches.find(m => m.id === currId);
        if (curr) {
          if (curr.nextMatchId) {
            const nxt = allTourneyMatches.find(m => m.id === curr.nextMatchId);
            if (nxt) {
              list.push(nxt);
              queue.push(nxt.id);
            }
          }
          if (curr.losersNextMatchId) {
            const nxtL = allTourneyMatches.find(m => m.id === curr.losersNextMatchId);
            if (nxtL) {
              list.push(nxtL);
              queue.push(nxtL.id);
            }
          }
        }
      }
      return list;
    };
    
    const downstream = getDownstream(selectedMatch.id);
    if (downstream.some(m => m.status === MatchStatus.COMPLETED)) {
      alert("This result cannot be reset because later matches have already been completed.");
      return;
    }

    const isBackendTourney = isBackendTournament(targetTournament, state.currentUser);
    if (isBackendTourney) {
      try {
        await matchService.resetMatch(selectedMatch.id);
        const refreshed = await tournamentService.getTournament(targetTournament.id);
        if (refreshed) {
          setState(prev => ({
            ...prev,
            tournaments: prev.tournaments.map(t => t.id === targetTournament.id ? refreshed : t)
          }));
        }
        if (canLogOperationalReset) {
          addSystemLog(`[MATCH SYNC] Match result reset successfully on server for match: ${selectedMatch.id}`);
          logAuditEvent("Match Undo", "Match", selectedMatch.id);
        }
        setSelectedMatch(null);
      } catch (err: any) {
        console.error("[handleMatchReset] Backend match reset failed:", err);
        alert(`Failed to reset match result on server: ${err?.message || "Please check backend status and permissions."}`);
        if (canLogOperationalReset) {
          addSystemLog(`[ERROR] Backend match reset failed for Match ${selectedMatch.id}: ${err?.message}`);
        }
      }
      return;
    }
    
    setState(prev => {
      const updatedTournaments = prev.tournaments.map(t => {
        if (t.id !== targetTournament.id) return t;

        // Locate and reset the selected match
        const updatedRounds = t.rounds ? t.rounds.map(r => {
          const updatedMatches = r.matches.map(m => {
            if (m.id === selectedMatch.id) {
              return {
                ...m,
                scoreA: undefined,
                scoreB: undefined,
                notes: "",
                screenshot: undefined,
                winnerAOrB: undefined,
                status: MatchStatus.SCHEDULED,
                winnerId: undefined
              };
            }
            return m;
          });
          return { ...r, matches: updatedMatches };
        }) : [];

        const updatedGroups = t.groups ? t.groups.map(g => {
          const updatedRoundsInGroup = g.rounds ? g.rounds.map(r => {
            const updatedMatches = r.matches.map(m => {
              if (m.id === selectedMatch.id) {
                return {
                  ...m,
                  scoreA: undefined,
                  scoreB: undefined,
                  notes: "",
                  screenshot: undefined,
                  winnerAOrB: undefined,
                  status: MatchStatus.SCHEDULED,
                  winnerId: undefined
                };
              }
              return m;
            });
            return { ...r, matches: updatedMatches };
          }) : [];
          return { ...g, rounds: updatedRoundsInGroup };
        }) : undefined;

        const updatedPlayoffRounds = t.playoffRounds ? t.playoffRounds.map(r => {
          const updatedMatches = r.matches.map(m => {
            if (m.id === selectedMatch.id) {
              return {
                ...m,
                scoreA: undefined,
                scoreB: undefined,
                notes: "",
                screenshot: undefined,
                winnerAOrB: undefined,
                status: MatchStatus.SCHEDULED,
                winnerId: undefined
              };
            }
            return m;
          });
          return { ...r, matches: updatedMatches };
        }) : undefined;

        const allRounds: Round[] = [];
        if (updatedRounds) allRounds.push(...updatedRounds);
        if (updatedGroups) {
          updatedGroups.forEach(g => {
            if (g.rounds) allRounds.push(...g.rounds);
          });
        }
        if (updatedPlayoffRounds) allRounds.push(...updatedPlayoffRounds);

        // Reset all derived slots first
        const derivedAs = new Set<string>();
        const derivedBs = new Set<string>();
        const allMatchesTemp = allRounds.flatMap(r => r.matches);
        allMatchesTemp.forEach(m => {
          if (m.nextMatchId) {
            if (m.nextMatchSlot === 'A') derivedAs.add(m.nextMatchId);
            if (m.nextMatchSlot === 'B') derivedBs.add(m.nextMatchId);
          }
          if (m.losersNextMatchId) {
            if (m.losersNextMatchSlot === 'A') derivedAs.add(m.losersNextMatchId);
            if (m.losersNextMatchSlot === 'B') derivedBs.add(m.losersNextMatchId);
          }
        });

        allMatchesTemp.forEach(m => {
          if (derivedAs.has(m.id)) {
            m.playerAId = undefined;
            m.playerAName = "TBD";
          }
          if (derivedBs.has(m.id)) {
            m.playerBId = undefined;
            m.playerBName = "TBD";
          }
          if (m.status !== MatchStatus.COMPLETED) {
            m.scoreA = undefined;
            m.scoreB = undefined;
            m.winnerId = undefined;
            m.winnerAOrB = undefined;
            m.status = MatchStatus.SCHEDULED;
          }
        });

        // Re-propagate advancements
        propagateAdvancements(allRounds);

        if (t.format === TournamentFormat.GROUP_STAGE_PLAYOFFS && updatedGroups && updatedPlayoffRounds) {
          propagateGroupStageToPlayoffs(updatedGroups, updatedPlayoffRounds, t.participants, t);
        }

        if (t.format === TournamentFormat.DOUBLE_ELIMINATION) {
          propagateDoubleElimination(allMatchesTemp, t.grandFinalFormat);
        }

        // Make sure the reset match itself is set to READY if both player A and B are present!
        const resetMatch = allMatchesTemp.find(m => m.id === selectedMatch.id);
        if (resetMatch && resetMatch.playerAId && resetMatch.playerBId) {
          if (resetMatch.time || resetMatch.resource) {
            resetMatch.status = MatchStatus.SCHEDULED;
          } else {
            resetMatch.status = MatchStatus.READY;
          }
        }

        // Recalculate status, champion, runner-up
        let updatedStatus = TournamentStatus.LIVE;
        let championId = undefined;
        let runnerUpId = undefined;

        const hasPlayoffs = t.format === TournamentFormat.GROUP_STAGE_PLAYOFFS;
        const targetBracketRounds = hasPlayoffs ? updatedPlayoffRounds : updatedRounds;

        if (t.format === TournamentFormat.DOUBLE_ELIMINATION) {
          const gfRound = allRounds.find(r => r.name === "Grand Finals");
          const gfMatch1 = gfRound?.matches.find(m => m.id === "GF-M1");
          const gfMatch2 = gfRound?.matches.find(m => m.id === "GF-M2");

          if (gfMatch1 && gfMatch1.status === MatchStatus.COMPLETED) {
            if (gfMatch2 && gfMatch2.status === MatchStatus.COMPLETED) {
              championId = gfMatch2.winnerId || undefined;
              runnerUpId = gfMatch2.winnerAOrB === 'A' ? gfMatch2.playerBId : gfMatch2.playerAId;
              updatedStatus = TournamentStatus.COMPLETED;
            } else {
              championId = gfMatch1.winnerId || undefined;
              runnerUpId = gfMatch1.winnerAOrB === 'A' ? gfMatch1.playerBId : gfMatch1.playerAId;
              updatedStatus = TournamentStatus.COMPLETED;
            }
          } else {
            updatedStatus = TournamentStatus.LIVE;
          }
        } else if (targetBracketRounds && targetBracketRounds.length > 0) {
          const finalRound = targetBracketRounds[targetBracketRounds.length - 1];
          const completedFinalMatch = finalRound.matches.find(m => m.status === MatchStatus.COMPLETED);
          if (completedFinalMatch) {
            championId = completedFinalMatch.winnerId || undefined;
            runnerUpId = completedFinalMatch.winnerAOrB === 'A' ? completedFinalMatch.playerBId : completedFinalMatch.playerAId;
            updatedStatus = TournamentStatus.COMPLETED;
          }
        }

        return {
          ...t,
          status: updatedStatus,
          championId,
          runnerUpId,
          rounds: updatedRounds,
          groups: updatedGroups,
          playoffRounds: updatedPlayoffRounds
        };
      });

      return {
        ...prev,
        tournaments: updatedTournaments
      };
    });

    if (canLogOperationalReset) {
      addSystemLog(`Match result reset successfully for match: ${selectedMatch.id}`);
      logAuditEvent("Match Undo", "Match", selectedMatch.id);
    }
    setSelectedMatch(null);
  };

  const publicUsers = React.useMemo(() => {
    return state.users.filter(u => (u.role as any) !== "DEVELOPER" && u.email?.toLowerCase() !== "kau@dev.gg" && u.email?.toLowerCase() !== "kau@bc" && u.email?.toLowerCase() !== "kau@bc.dev");
  }, [state.users]);

  const isExactDevUser = !!(
    state.currentUser &&
    state.currentUser.email?.toLowerCase() === "kau@dev.gg" &&
    (
      state.currentUser.role === UserRole.DEVELOPER ||
      (state.currentUser.role as string) === "DEVELOPER" ||
      state.currentUser.platformRoles?.includes(UserRole.DEVELOPER) ||
      (state.currentUser.platformRoles as string[])?.includes("DEVELOPER")
    )
  );

  if (isAuthInitializing) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 relative overflow-hidden" id="auth-initializing-splash">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none"></div>
        
        <div className="flex flex-col items-center space-y-6 animate-fadeIn z-10">
          <div className="relative flex items-center justify-center h-16 w-16 rounded-2xl bg-gradient-to-br from-blue-700 to-indigo-700 font-black text-white text-2xl shadow-xl shadow-blue-500/20 border border-blue-400/30">
            <span className="italic font-black">B</span>
            <div className="absolute -inset-1 rounded-2xl bg-blue-500/20 blur-md -z-10 animate-pulse"></div>
          </div>

          <div className="text-center space-y-1.5">
            <h1 className="text-xl font-extrabold tracking-tight text-white font-sans">
              {BRAND_CONFIG.appName}
            </h1>
            <p className="text-xs text-slate-400 font-sans">
              Tournament Operations Platform
            </p>
          </div>

          <div className="flex items-center gap-3 px-4 py-2 rounded-full bg-slate-900/80 border border-slate-800 backdrop-blur shadow-inner">
            <Loader2 className="h-4 w-4 text-blue-400 animate-spin" />
            <span className="text-xs font-semibold text-slate-300 font-mono tracking-wide">
              Authenticating session...
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (isExactDevUser) {
    return (
      <DiagnosticErrorBoundary>
        <DeveloperSuite
          state={state}
          setState={setState}
          onLogout={handleLogout}
        />
      </DiagnosticErrorBoundary>
    );
  }

  return (
    <DiagnosticErrorBoundary>
      <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col font-sans relative" id="bracket-champ-root">
        
        {/* Showcase Banner & Experience Modal */}
        {SHOWCASE_MODE && showcaseExperience && showcaseExperience !== 'landing' && (
          <ShowcaseBanner
            experience={showcaseExperience}
            onExit={handleExitShowcase}
            onReset={handleResetShowcase}
            onChangeExperience={() => setIsChooseExperienceOpen(true)}
            playgroundEnabled={playgroundEnabled}
            onTogglePlayground={(nextVal) => setPlaygroundEnabledState(nextVal)}
          />
        )}

        {SHOWCASE_MODE && (
          <ChooseExperienceModal
            isOpen={isChooseExperienceOpen}
            onClose={() => setIsChooseExperienceOpen(false)}
            onSelect={handleSelectShowcaseExperience}
          />
        )}

        {/* Production-Ready Global Navigation Header */}
        <Header
          currentUser={state.currentUser}
          activePerspective={activePerspective}
          setPerspective={handleSwitchPerspective}
          activeTab={activeTab}
          setActiveTab={(tab) => {
            checkUnsavedChanges(() => {
              handleMainNavigation(tab);
            });
          }}
          unreadNotificationsCount={unreadCount}
          onLogout={handleLogout}
          onLoginClick={(mode) => {
            setLoginMode(mode);
            setShowLogin(true);
            setSelectedTournamentId(null);
            setPublicPlayerIdentifier(null);
          }}
          onViewProfile={handleViewProfile}
          onExploreShowcase={() => setIsChooseExperienceOpen(true)}
          devModeEnabled={(state.currentUser?.role as any) === "DEVELOPER"}
          hasOfficialRole={roleCapabilities.canUseOfficial}
          selectedTournamentName={selectedTournament?.name || null}
          onLogoClick={() => {
            checkUnsavedChanges(() => {
              // Reset overlay views, pages, spectator states, and profile viewers
              setShowLogin(false);
              setShowAdminConsole(false);
              setShowSimulationViewer(false);
              setShowTestDashboard(false);
              setSelectedTournamentId(null);
              setPublicPlayerIdentifier(null);
              setSelectedMatch(null);
              setSelectedOfficiatingMatch(null);
              setSelectedOfficiatingTournament(null);
              setIsSpectatorMode(false);
              setViewingProfileId(null);
              setViewingProfileType(null);
              setViewingProfileNameFallback(null);
              setIsTournamentsPageActive(false);

              // Determine perspective routing
              if (!state.currentUser || activePerspective === 'guest') {
                setActivePerspective('guest');
                setActiveTab('home');
                setShowPublicHub(true);
              } else if (activePerspective === 'player') {
                setActiveTab('home');
              } else if (activePerspective === 'organizer') {
                setActiveTab('dashboard');
              } else if (activePerspective === 'official') {
                setActiveTab('assigned-fixtures');
              } else if (activePerspective === 'developer') {
                setActiveTab('developer-tools');
              }
            });
          }}
        />

        {/* Workspace Display Area */}
        <main
          className={`flex-1 w-full mx-auto pb-20 ${
            selectedTournamentId || activePerspective === 'organizer' || activePerspective === 'guest' || activePerspective === 'player'
              ? "px-3 sm:px-5 lg:px-6 py-4 sm:py-5 md:pb-6"
              : "max-w-7xl px-4 sm:px-6 py-8 md:pb-8"
          }`}
        >
          
          {SHOWCASE_MODE && showcaseExperience === 'landing' ? (
            <DiagnosticErrorBoundary>
              <ShowcaseLanding onSelectExperience={handleSelectShowcaseExperience} />
            </DiagnosticErrorBoundary>
          ) : showAdminConsole && state.currentUser?.role === UserRole.ORGANIZER ? (
            <DiagnosticErrorBoundary>
              <AdminConsole
                state={state}
                onUpdateState={setState}
                onSystemLog={addSystemLog}
                onClose={() => setShowAdminConsole(false)}
                logAuditEvent={logAuditEvent}
                devModeEnabled={false}
              />
            </DiagnosticErrorBoundary>
          ) : showLogin && !state.currentUser ? (
            /* Main Production Entry Point (Unauthenticated Perspective) */
            <div className="max-w-md mx-auto space-y-6 py-12">
              <div className="text-center space-y-2 mb-8 animate-fadeIn">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-700 font-black text-white italic text-xl shadow-lg border border-blue-500/30">
                  B
                </div>
                <h1 className="text-2xl font-extrabold tracking-tight text-white font-sans mt-3">{BRAND_CONFIG.appName}</h1>
                <p className="text-xs text-slate-400">Sign in to manage, run, or browse tournament brackets</p>
              </div>

              <DiagnosticErrorBoundary>
                <LoginAuth
                  initialMode={loginMode}
                  onAuthSuccess={(user) => {
                     console.log("HYDRATED APP USER:", {
                       id: user.id,
                       email: user.email,
                       role: user.role,
                       platformRoles: user.platformRoles
                     });
                     setState(prev => ({ ...prev, currentUser: user }));
                     if (user.role === UserRole.DEVELOPER) {
                       setActivePerspective('developer');
                     } else if (user.role === UserRole.ORGANIZER) {
                       setActivePerspective('organizer');
                     } else if ((user.role as any) === 'OFFICIAL') {
                       setActivePerspective('official');
                     } else {
                       setActivePerspective('player');
                     }
                     logAuditEvent("Login", "User", user.id);
                     setShowLogin(false);
                     setIsTournamentsPageActive(false);
                     setShowPublicHub(false);
                  }}
                  registeredUsers={state.users}
                  onRegisterUser={(newUser) => {
                     console.log("HYDRATED APP USER:", {
                       id: newUser.id,
                       email: newUser.email,
                       role: newUser.role,
                       platformRoles: newUser.platformRoles
                     });
                     setState(prev => {
                       const formattedLog = `[${new Date().toLocaleTimeString()}] Registered user profile: ${newUser.name} [${newUser.role}]`;
                       return {
                         ...prev,
                         users: [...prev.users, newUser],
                         currentUser: newUser,
                         systemLogs: [formattedLog, ...prev.systemLogs].slice(0, 100)
                       };
                     });
                     if (newUser.role === UserRole.DEVELOPER) {
                       setActivePerspective('developer');
                     } else if (newUser.role === UserRole.ORGANIZER) {
                       setActivePerspective('organizer');
                     } else if ((newUser.role as any) === 'OFFICIAL') {
                       setActivePerspective('official');
                     } else {
                       setActivePerspective('player');
                     }
                     logAuditEvent("User Registration", "User", newUser.id);
                     setShowLogin(false);
                     setIsTournamentsPageActive(false);
                     setShowPublicHub(false);
                  }}
                  onMigrateUser={(oldId, migratedUser) => {
                     console.log("HYDRATED APP USER:", {
                       id: migratedUser.id,
                       email: migratedUser.email,
                       role: migratedUser.role,
                       platformRoles: migratedUser.platformRoles
                     });
                     setState(prev => {
                       const formattedLog = `[${new Date().toLocaleTimeString()}] Migrated local profile ${oldId} to Firebase: ${migratedUser.name}`;
                       
                       // 1. Update users list
                       let updatedUsers = prev.users ? [...prev.users] : [];
                       const userIdx = updatedUsers.findIndex(u => u.id === oldId || u.email.toLowerCase() === migratedUser.email.toLowerCase());
                       const existingUser = userIdx > -1 ? updatedUsers[userIdx] : null;
                       const isAbcd = migratedUser.email && migratedUser.email.toLowerCase() === 'abcd@gmail.com';
                       const effectiveRole = isAbcd ? UserRole.PLAYER : migratedUser.role;

                       const mergedMigratedUser: UserProfile = {
                         ...existingUser,
                         ...migratedUser,
                         role: effectiveRole,
                         platformRoles: isAbcd ? [UserRole.PLAYER] : (migratedUser.platformRoles || [effectiveRole]),
                         wins: existingUser?.wins ?? migratedUser.wins ?? 0,
                         losses: existingUser?.losses ?? migratedUser.losses ?? 0,
                         tournamentsPlayedCount: existingUser?.tournamentsPlayedCount ?? migratedUser.tournamentsPlayedCount ?? 0,
                       };

                       if (userIdx > -1) {
                         updatedUsers[userIdx] = mergedMigratedUser;
                       } else {
                         updatedUsers.push(mergedMigratedUser);
                       }
                       // Filter out duplicates
                       updatedUsers = updatedUsers.filter((u, index, self) => 
                         self.findIndex(t => t.id === u.id || t.email.toLowerCase() === u.email.toLowerCase()) === index
                       );

                       // 2. Update teams
                       const updatedTeams = prev.teams ? prev.teams.map(team => {
                         const isCaptain = team.captainId === oldId;
                         const updatedPlayers = team.players ? team.players.map(p => p.id === oldId ? migratedUser : p) : [];
                         const updatedSubstitutes = team.substitutePlayers ? team.substitutePlayers.map(p => p.id === oldId ? migratedUser : p) : undefined;
                         return {
                           ...team,
                           captainId: isCaptain ? migratedUser.id : team.captainId,
                           players: updatedPlayers,
                           substitutePlayers: updatedSubstitutes
                         };
                       }) : [];

                       // 3. Update tournaments & matches
                       const updatedTournaments = prev.tournaments ? prev.tournaments.map(tournament => {
                         const isOwner = tournament.ownerId === oldId;
                         const updatedRounds = tournament.rounds ? tournament.rounds.map(round => {
                           const updatedMatches = round.matches ? round.matches.map(match => {
                             return {
                               ...match,
                               playerAId: match.playerAId === oldId ? migratedUser.id : match.playerAId,
                               playerBId: match.playerBId === oldId ? migratedUser.id : match.playerBId,
                               winnerId: match.winnerId === oldId ? migratedUser.id : match.winnerId
                             };
                           }) : [];
                           return { ...round, matches: updatedMatches };
                         }) : undefined;

                         return {
                           ...tournament,
                           ownerId: isOwner ? migratedUser.id : tournament.ownerId,
                           rounds: updatedRounds
                         };
                       }) : [];

                       return {
                         ...prev,
                         users: updatedUsers,
                         teams: updatedTeams,
                         tournaments: updatedTournaments,
                         currentUser: migratedUser,
                         systemLogs: [formattedLog, ...prev.systemLogs].slice(0, 100)
                       };
                     });
                     if (migratedUser.role === UserRole.DEVELOPER) {
                       setActivePerspective('developer');
                     } else if (migratedUser.role === UserRole.ORGANIZER) {
                       setActivePerspective('organizer');
                     } else if ((migratedUser.role as any) === 'OFFICIAL') {
                       setActivePerspective('official');
                     } else {
                       setActivePerspective('player');
                     }
                     setShowLogin(false);
                     setIsTournamentsPageActive(false);
                     setShowPublicHub(false);
                  }}
                />
              </DiagnosticErrorBoundary>

              <div className="text-center mt-4 space-y-3 animate-fadeIn flex flex-col items-center">
                <button
                  onClick={() => {
                    setShowLogin(false);
                    setIsTournamentsPageActive(false);
                    setShowPublicHub(true);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-blue-600/10 hover:bg-blue-600/20 border border-blue-500/20 text-xs font-bold text-blue-400 rounded-xl transition cursor-pointer"
                  id="btn-login-browse-hub"
                >
                  <Compass className="h-4 w-4" />
                  Browse Public Tournaments as Spectator
                </button>
              </div>
            </div>
          ) : (
            /* Unified Perspective-Based Main Router */
            <DiagnosticErrorBoundary>
              {isTournamentViewActive && selectedTournamentId ? (
                /* 1. Active Tournament / Bracket Details view */
                <DiagnosticErrorBoundary>
                  {selectedTournament ? (
                    !state.currentUser || isSpectatorMode ? (
                      <PublicTournamentPage
                        tournament={selectedTournament}
                        onBack={() => {
                          setSelectedTournamentId(null);
                          if (activeTab === 'browse') {
                            setIsTournamentsPageActive(true);
                            setShowPublicHub(false);
                          } else if (!state.currentUser) {
                            setShowPublicHub(true);
                          }
                        }}
                        onViewProfile={handleViewProfile}
                        onLoginClick={() => {
                          setSelectedTournamentId(null);
                          setLoginMode("login");
                          setShowLogin(true);
                        }}
                        currentUser={state.currentUser}
                        teams={state.teams}
                        onUpdateTournament={handleUpdateTournament}
                        onSystemLog={addSystemLog}
                        onManageTournament={() => {
                          setIsSpectatorMode(false);
                        }}
                      />
                    ) : (
                      <TournamentDetails
                        tournament={selectedTournament}
                        currentUser={state.currentUser}
                        authLoading={isAuthInitializing}
                        isOrganizer={hasTournamentOrganizerAccess(state.currentUser, selectedTournament, activePerspective)}
                        onBack={() => {
                          setSelectedTournamentId(null);
                          if (activeTab === 'browse') {
                            setIsTournamentsPageActive(true);
                            setShowPublicHub(false);
                          } else if (!state.currentUser) {
                            setShowPublicHub(true);
                          }
                        }}
                        onUpdateTournament={handleUpdateTournament}
                        onDeleteTournament={handleDeleteTournament}
                        onCreateTournament={handleCreateTournament}
                        onMatchClick={(m) => setSelectedMatch(m)}
                        onGenerateNextSwiss={handleGenerateNextSwiss}
                        onPropagateGroupPlayoffs={handlePropagateGroupPlayoffs}
                        onAdvanceStage={handleAdvanceStage}
                        onSystemLog={addSystemLog}
                        teams={state.teams}
                        users={publicUsers}
                        systemLogs={state.systemLogs}
                        onViewPublicPage={(id) => {
                          setSelectedTournamentId(id);
                          setIsSpectatorMode(true);
                        }}
                        onViewProfile={handleViewProfile}
                      />
                    )
                  ) : tournamentLoadError ? (
                    <div className="max-w-lg mx-auto py-16 px-4 text-center space-y-6 animate-fadeIn" id="tournament-load-error">
                      <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
                        <AlertTriangle className="h-8 w-8" />
                      </div>
                      <div className="space-y-2">
                        <h2 className="text-2xl font-bold text-white tracking-tight">Tournament Unavailable</h2>
                        <p className="text-sm text-slate-400 max-w-sm mx-auto">
                          {tournamentLoadError}
                        </p>
                      </div>
                      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                        <button
                          onClick={() => {
                            if (selectedTournamentId) {
                              fetchTournamentByIdOrSlug(selectedTournamentId);
                            }
                          }}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-xl transition shadow-lg shadow-blue-500/20 cursor-pointer"
                          id="btn-retry-tournament-load"
                        >
                          <RotateCcw className="h-4 w-4" />
                          Retry
                        </button>
                        <button
                          onClick={() => {
                            handleMainNavigation('browse');
                          }}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-semibold rounded-xl border border-slate-700 transition cursor-pointer"
                          id="btn-back-to-hub-from-error"
                        >
                          <Compass className="h-4 w-4" />
                          Browse Tournaments
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Loading State Skeleton */
                    <div className="max-w-4xl mx-auto py-16 px-4 text-center space-y-6 animate-fadeIn" id="tournament-loading-view">
                      <div className="w-16 h-16 mx-auto rounded-2xl bg-blue-600/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
                        <Loader2 className="h-8 w-8 animate-spin" />
                      </div>
                      <div className="space-y-2">
                        <h2 className="text-xl font-bold text-white tracking-tight">Loading Tournament Details</h2>
                        <p className="text-xs text-slate-400">Fetching brackets, rules, and live match data...</p>
                      </div>
                      <div className="max-w-md mx-auto h-2 bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-blue-500 rounded-full animate-pulse w-2/3"></div>
                      </div>
                    </div>
                  )}
                </DiagnosticErrorBoundary>
              ) : publicPlayerIdentifier ? (
                /* 1a. Public Shareable Player Profile Route (/players/:usernameOrId) */
                <DiagnosticErrorBoundary>
                  <UnifiedPlayerProfileView
                    mode="public"
                    identifier={publicPlayerIdentifier}
                    currentUser={state.currentUser}
                    state={state}
                    isShowcase={Boolean(SHOWCASE_MODE && showcaseExperience)}
                    onBack={() => {
                      setPublicPlayerIdentifier(null);
                      if (!state.currentUser || activePerspective === 'guest') {
                        setShowPublicHub(true);
                      }
                    }}
                    onOpenMyProfile={() => {
                      setPublicPlayerIdentifier(null);
                      if (state.currentUser) {
                        setActivePerspective('player');
                        setActiveTab('profile');
                      }
                    }}
                    onSelectTournament={(tourneySlugOrId) => {
                      setPublicPlayerIdentifier(null);
                      const tourney = state.tournaments.find(
                        (t) => t.id === tourneySlugOrId || t.slug === tourneySlugOrId
                      );
                      if (tourney) {
                        handleSelectTournament(tourney);
                        if (!state.currentUser) setIsSpectatorMode(true);
                      } else {
                        setSelectedTournamentId(tourneySlugOrId);
                        setIsSpectatorMode(!state.currentUser);
                      }
                    }}
                    onViewTeam={(teamId, teamName) => {
                      handleViewProfile(teamId, "team", teamName);
                    }}
                    onViewPlayer={(usernameOrId) => {
                      setPublicPlayerIdentifier(usernameOrId);
                    }}
                    onRequireLogin={() => {
                      setPublicPlayerIdentifier(null);
                      setLoginMode("login");
                      setShowLogin(true);
                    }}
                  />
                </DiagnosticErrorBoundary>
              ) : isTournamentsPageActive ? (
                /* 1b. Dedicated Tournaments Listing Page (/tournaments) */
                <DiagnosticErrorBoundary>
                  <PublicHub
                    viewMode="directory"
                    tournaments={state.tournaments}
                    onSelectTournament={(id) => {
                      setSelectedTournamentId(id);
                      setIsSpectatorMode(true);
                    }}
                    onBackToDashboard={() => {
                      handleMainNavigation(
                        activePerspective === 'organizer'
                          ? 'dashboard'
                          : activePerspective === 'official'
                            ? 'assigned-fixtures'
                            : 'home'
                      );
                    }}
                    onBackToHome={() => {
                      handleMainNavigation(
                        activePerspective === 'organizer'
                          ? 'dashboard'
                          : activePerspective === 'official'
                            ? 'assigned-fixtures'
                            : 'home'
                      );
                    }}
                    currentUser={state.currentUser}
                    onLoginClick={() => {
                      setLoginMode("login");
                      setShowLogin(true);
                    }}
                    state={state}
                    onViewProfile={handleViewProfile}
                    onExploreShowcase={() => setIsChooseExperienceOpen(true)}
                    isShowcaseActive={Boolean(SHOWCASE_MODE && showcaseExperience)}
                  />
                </DiagnosticErrorBoundary>
              ) : (
                /* 2. Main Dashboard Views based on Active Perspective */
                <>
                  {/* GUEST PERSPECTIVE */}
                  {activePerspective === 'guest' && (
                    <DiagnosticErrorBoundary>
                      <PublicHub
                        viewMode="hub"
                        onNavigateToTournaments={() => handleMainNavigation('browse')}
                        onBackToHome={() => handleMainNavigation('home')}
                        tournaments={state.tournaments}
                        onSelectTournament={(id) => {
                          setSelectedTournamentId(id);
                          setIsSpectatorMode(true);
                        }}
                        onBackToDashboard={() => {}}
                        currentUser={state.currentUser}
                        onLoginClick={() => {
                          setLoginMode("login");
                          setShowLogin(true);
                        }}
                        state={state}
                        onViewProfile={handleViewProfile}
                        onExploreShowcase={() => setIsChooseExperienceOpen(true)}
                        isShowcaseActive={Boolean(SHOWCASE_MODE && showcaseExperience)}
                      />
                    </DiagnosticErrorBoundary>
                  )}

                  {/* PLAYER PERSPECTIVE */}
                  {activePerspective === 'player' && (
                    <DiagnosticErrorBoundary>
                      {(activeTab === 'home' || activeTab === 'my-dashboard') && (
                        <PlayerDashboard
                          currentUser={state.currentUser}
                          tournaments={state.tournaments}
                          teams={state.teams}
                          onSelectTournament={handleSelectTournament}
                          onSystemLog={addSystemLog}
                          onBrowseTournaments={() => handleMainNavigation('browse')}
                          onViewProfile={handleViewProfile}
                          onViewTeams={() => setActiveTab('my-teams')}
                          onViewMatches={() => setActiveTab('my-matches')}
                          onViewRegistrations={() => setActiveTab('my-registrations')}
                          notifications={userNotifications}
                          onNavigateToOfficialsHub={(tourneyId) => {
                            if (tourneyId) {
                              setSelectedTournamentId(tourneyId);
                            }
                            setActivePerspective('official');
                            setActiveTab('assigned-fixtures');
                          }}
                        />
                      )}
                      {activeTab === 'browse' && (
                        <PublicHub
                          viewMode="directory"
                          tournaments={state.tournaments}
                          onSelectTournament={(id) => {
                            setSelectedTournamentId(id);
                            setIsSpectatorMode(true);
                          }}
                          onBackToDashboard={() => handleMainNavigation('home')}
                          onBackToHome={() => handleMainNavigation('home')}
                          currentUser={state.currentUser}
                          state={state}
                          onViewProfile={handleViewProfile}
                          isShowcaseActive={Boolean(SHOWCASE_MODE && showcaseExperience)}
                        />
                      )}
                      {activeTab === 'my-registrations' && (
                        <div className="space-y-6 text-left">
                          <div className="border-b border-slate-800 pb-5">
                            <h2 className="text-xl font-bold text-slate-100 tracking-tight flex items-center gap-2 font-sans">
                              <List className="h-5 w-5 text-blue-400" />
                              My Registrations
                            </h2>
                            <p className="text-xs text-slate-400 mt-0.5 font-sans">Track and manage tournaments you've registered for as a competitor.</p>
                          </div>
                          {(() => {
                            const registeredTourneys = playerWorkspace.myRegisteredTournaments;
                            if (registeredTourneys.length === 0) {
                              return (
                                <div className="text-center py-12 bg-slate-950/20 border border-slate-850 rounded-2xl">
                                  <Trophy className="h-10 w-10 text-slate-500 mx-auto mb-3" />
                                  <p className="text-xs text-slate-400 font-sans">You haven't registered in any tournaments yet.</p>
                                  <button onClick={() => setActiveTab('browse')} className="mt-3 px-4 py-2 bg-blue-700 hover:bg-blue-800 text-[11px] font-bold text-white rounded-xl transition cursor-pointer">
                                    Browse Live Tournaments
                                  </button>
                                </div>
                              );
                            }
                            return (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {registeredTourneys.map(t => (
                                  <div key={t.id} className="p-5 bg-slate-950/40 rounded-2xl border border-slate-800/80 flex flex-col justify-between hover:border-slate-700 transition">
                                    <div>
                                      <div className="flex items-center justify-between mb-2">
                                        <span className={`px-2 py-0.5 text-[9px] font-mono font-bold rounded uppercase tracking-wider ${
                                          t.status === TournamentStatus.LIVE ? 'bg-red-500/10 text-red-400 border border-red-500/20' :
                                          t.status === TournamentStatus.COMPLETED ? 'bg-green-500/10 text-green-400 border border-green-500/20' :
                                          'bg-slate-800 text-slate-300'
                                        }`}>{t.status}</span>
                                        <span className="text-[10px] text-slate-500 font-mono">{t.type} format</span>
                                      </div>
                                      <h3 className="text-sm font-bold text-slate-100 line-clamp-1">{t.name}</h3>
                                      <p className="text-xs text-slate-400 mt-1.5 font-sans">Participants: {t.participants?.length || 0} / {t.maxParticipants}</p>
                                    </div>
                                    <button onClick={() => handleSelectTournament(t)} className="mt-4 w-full py-2 bg-slate-900 hover:bg-slate-850 border border-slate-850 hover:border-slate-750 text-[11px] font-bold text-slate-200 hover:text-white rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5">
                                      <span>Enter Arena Page</span>
                                      <Trophy className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            );
                          })()}
                        </div>
                      )}
                      {activeTab === 'my-teams' && (
                        <TeamDashboard
                          teams={state.teams}
                          tournaments={state.tournaments}
                          onSelectTournament={handleSelectTournament}
                          onSystemLog={addSystemLog}
                          currentUser={state.currentUser}
                          onUpdateTeams={handleUpdateTeams}
                        />
                      )}
                      {activeTab === 'my-matches' && (
                        <div className="space-y-6 text-left">
                          <div className="border-b border-slate-800 pb-5">
                            <h2 className="text-xl font-bold text-slate-100 tracking-tight flex items-center gap-2 font-sans">
                              <Gamepad2 className="h-5 w-5 text-emerald-400" />
                              My Match Hub
                            </h2>
                            <p className="text-xs text-slate-400 mt-0.5 font-sans">View scheduled bracket matchups, live arenas, and submit scores for confirmation.</p>
                          </div>
                          {(() => {
                            const matches = playerWorkspace.allMatches;
                            if (matches.length === 0) {
                              return (
                                <div className="text-center py-12 bg-slate-950/20 border border-slate-850 rounded-2xl">
                                  <Gamepad2 className="h-10 w-10 text-slate-500 mx-auto mb-3" />
                                  <p className="text-xs text-slate-400 font-sans">No active or historic match listings found.</p>
                                </div>
                              );
                            }
                            return (
                              <div className="space-y-4">
                                {matches.map(({ match: m, tournament, side }) => {
                                  const p1Name = m.playerAName || "TBD";
                                  const p2Name = m.playerBName || "TBD";
                                  const roleInMatch = side === "A" ? "p1" : "p2";
                                  return (
                                    <div key={`${tournament.id}-${m.id}`} className="p-4 bg-slate-950/40 border border-slate-800 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                      <div>
                                        <span className="text-[9px] font-mono text-slate-500 uppercase tracking-widest block mb-0.5">{tournament.name}</span>
                                        <div className="flex items-center gap-3 mt-1.5">
                                          <span className={`text-xs font-bold ${roleInMatch === "p1" ? "text-blue-400" : "text-slate-300"}`}>{p1Name}</span>
                                          <span className="text-[10px] text-slate-500 font-mono">VS</span>
                                          <span className={`text-xs font-bold ${roleInMatch === "p2" ? "text-blue-400" : "text-slate-300"}`}>{p2Name}</span>
                                        </div>
                                        {m.scoreA !== undefined && m.scoreB !== undefined && (
                                          <p className="text-xs font-mono text-slate-400 mt-2">Final Score: <span className="text-slate-200">{m.scoreA} - {m.scoreB}</span></p>
                                        )}
                                      </div>
                                      <button onClick={() => handleSelectTournament(tournament)} className="px-3.5 py-2 bg-slate-900 border border-slate-800 text-[10px] font-mono font-bold text-slate-300 rounded-xl hover:text-white hover:border-slate-700 transition">
                                        Match Center
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })()}
                        </div>
                      )}
                      {activeTab === 'notifications' && (
                        <DiagnosticErrorBoundary>
                          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
                            <div className="lg:col-span-2 space-y-6 animate-fade-in">
                              <NotificationCenter
                                notifications={userNotifications}
                                onMarkRead={handleMarkNotifAsRead}
                                onMarkAllRead={handleMarkAllNotifsAsRead}
                                onDelete={handleDeleteNotif}
                                onBulkDelete={handleBulkDeleteNotifs}
                                onActionClick={handleNotificationClick}
                                onClose={() => setActiveTab('home')}
                              />
                            </div>
                            <div className="space-y-6">
                              <NotificationPreferencesComponent
                                preferences={preferences}
                                onPreferencesChange={setPreferences}
                              />
                            </div>
                          </div>
                          {false && (
                            <div className="space-y-6 text-left">
                            <div className="border-b border-slate-800 pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                              <div>
                                <h2 className="text-xl font-bold text-slate-100 tracking-tight flex items-center gap-2 font-sans">
                                  <Sparkles className="h-5 w-5 text-indigo-400" />
                                  Competitor Notifications
                                </h2>
                                <p className="text-xs text-slate-400 mt-0.5 font-sans">Review tournament status, roster updates, match schedule updates, and system logs.</p>
                              </div>
                              {(() => {
                                const activeNotifs = userNotifications;
                                const hasUnread = activeNotifs.some(n => !n.isRead);
                                const hasRead = activeNotifs.some(n => n.isRead);
                                if (!hasUnread && !hasRead) return null;
                                return (
                                  <div className="flex items-center gap-2 flex-wrap self-start sm:self-center">
                                    {hasUnread && (
                                      <button
                                        onClick={handleMarkAllNotifsAsRead}
                                        className="px-3.5 py-1.5 bg-indigo-600/10 hover:bg-indigo-600/20 border border-indigo-500/20 text-[11px] font-semibold text-indigo-400 rounded-xl transition cursor-pointer"
                                        id="btn-mark-all-read"
                                      >
                                        Mark All as Read
                                      </button>
                                    )}
                                    {hasRead && (
                                      <button
                                        onClick={handleClearReadNotifs}
                                        className="px-3.5 py-1.5 bg-slate-800/60 hover:bg-slate-800 border border-slate-700/60 text-[11px] font-semibold text-slate-300 rounded-xl transition cursor-pointer"
                                        id="btn-clear-read-notifications"
                                      >
                                        Archive Read
                                      </button>
                                    )}
                                  </div>
                                );
                              })()}
                            </div>

                            {(() => {
                              const filterCategory = notifFilterCategoryPlayer;
                              const setFilterCategory = setNotifFilterCategoryPlayer;
                              const viewMode = notifViewModePlayer;
                              const setViewMode = setNotifViewModePlayer;
                              const activeNotifs = viewMode === "inbox" ? userNotifications : archivedNotifications;
                              const filtered = filterCategory === "All" ? activeNotifs : activeNotifs.filter(n => n.category === filterCategory);

                              const categories = ["All", "Tournament", "Team", "Match", "System"];

                              return (
                              <div className="space-y-4">
                                <div className="flex items-center justify-between border-b border-slate-900 pb-3 flex-wrap gap-3">
                                  <div className="flex flex-wrap gap-1.5">
                                    {categories.map(cat => {
                                      const count = cat === "All" ? activeNotifs.length : activeNotifs.filter(n => n.category === cat).length;
                                      const isSelected = filterCategory === cat;
                                      return (
                                        <button
                                          key={cat}
                                          onClick={() => setFilterCategory(cat)}
                                          className={`px-3 py-1 text-xs rounded-lg font-medium transition cursor-pointer flex items-center gap-1.5 ${
                                            isSelected 
                                              ? "bg-slate-800 text-slate-100 border border-slate-700" 
                                              : "bg-transparent text-slate-400 hover:text-slate-300 border border-transparent"
                                          }`}
                                        >
                                          <span>{cat}</span>
                                          {count > 0 && (
                                            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                                              isSelected ? "bg-slate-750 text-slate-300" : "bg-slate-900 text-slate-500"
                                            }`}>{count}</span>
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>

                                  <div className="flex bg-slate-950/40 border border-slate-800 p-1 rounded-xl">
                                    <button
                                      onClick={() => setViewMode("inbox")}
                                      className={`px-3 py-1 text-[10px] font-bold font-mono rounded-lg transition ${
                                        viewMode === "inbox"
                                          ? "bg-slate-800 text-slate-100"
                                          : "text-slate-400 hover:text-slate-300"
                                      }`}
                                    >
                                      Inbox ({userNotifications.length})
                                    </button>
                                    <button
                                      onClick={() => setViewMode("archive")}
                                      className={`px-3 py-1 text-[10px] font-bold font-mono rounded-lg transition ${
                                        viewMode === "archive"
                                          ? "bg-slate-800 text-slate-100"
                                          : "text-slate-400 hover:text-slate-300"
                                      }`}
                                    >
                                      Archive ({archivedNotifications.length})
                                    </button>
                                  </div>
                                </div>

                                {filtered.length === 0 ? (
                                  <div className="text-center py-16 bg-slate-950/20 border border-slate-850 rounded-2xl">
                                    <Sparkles className="h-10 w-10 text-slate-500 mx-auto mb-3" />
                                    <p className="text-sm font-semibold text-slate-300">Clean slate!</p>
                                    <p className="text-xs text-slate-500 font-sans mt-1">You have no real {filterCategory !== "All" ? `${filterCategory.toLowerCase()} ` : ""}notifications to view in your {viewMode} right now.</p>
                                  </div>
                                ) : (
                                  <div className="space-y-3">
                                    {filtered.map(notif => {
                                      let catIcon = <Sparkles className="h-3.5 w-3.5" />;
                                      let catColorClass = "text-slate-400 bg-slate-900/40";
                                      if (notif.category === "Tournament") {
                                        catIcon = <Trophy className="h-3.5 w-3.5" />;
                                        catColorClass = "text-amber-400 bg-amber-500/5 border-amber-500/10";
                                      } else if (notif.category === "Team") {
                                        catIcon = <Users className="h-3.5 w-3.5" />;
                                        catColorClass = "text-indigo-400 bg-indigo-500/5 border-indigo-500/10";
                                      } else if (notif.category === "Match") {
                                        catIcon = <Gamepad2 className="h-3.5 w-3.5" />;
                                        catColorClass = "text-emerald-400 bg-emerald-500/5 border-emerald-500/10";
                                      } else if (notif.category === "System") {
                                        catIcon = <Activity className="h-3.5 w-3.5" />;
                                        catColorClass = "text-red-400 bg-red-500/5 border-red-500/10";
                                      }

                                      return (
                                        <SilentErrorBoundary key={notif.id}>
                                          <div
                                            className={`p-4 border rounded-2xl flex items-start gap-3.5 transition ${
                                              notif.isRead 
                                                ? "bg-slate-950/10 border-slate-900" 
                                                : "bg-slate-950/40 border-slate-800 hover:border-slate-750"
                                            }`}
                                            id={`notif-card-${notif.id}`}
                                          >
                                            <div className={`p-2 rounded-xl shrink-0 border ${catColorClass}`}>
                                              {catIcon}
                                            </div>
                                            <div className="flex-1 space-y-1">
                                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                                <h4 className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                                                  {notif.title}
                                                  {!notif.isRead && (
                                                    <span className="h-1.5 w-1.5 bg-indigo-500 rounded-full animate-pulse" />
                                                  )}
                                                </h4>
                                                <span className="text-[9px] text-slate-500 font-mono">{getRelativeTime(notif.createdAt)}</span>
                                              </div>
                                              <p className="text-[11px] text-slate-400 leading-relaxed font-sans">{notif.message}</p>
                                              <div className="flex items-center gap-2 pt-1">
                                                {!notif.isRead && (
                                                  <button
                                                    onClick={() => handleMarkNotifAsRead(notif.id)}
                                                    className="text-[10px] text-indigo-400 hover:text-indigo-300 font-semibold cursor-pointer transition"
                                                  >
                                                    Mark as Read
                                                  </button>
                                                )}
                                                {(notif.tournamentId || notif.relatedTournamentId) && (
                                                  <button
                                                    onClick={() => {
                                                      handleNotificationClick(notif.actionRoute || "", notif);
                                                    }}
                                                    className="text-[10px] text-slate-400 hover:text-slate-300 cursor-pointer transition"
                                                  >
                                                    Go to Tournament
                                                  </button>
                                                )}
                                              </div>
                                            </div>
                                          </div>
                                        </SilentErrorBoundary>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                        )}
                        </DiagnosticErrorBoundary>
                      )}
                      {activeTab === 'profile' && (
                        <UnifiedPlayerProfileView
                          mode="self"
                          currentUser={state.currentUser}
                          state={state}
                          isShowcase={Boolean(SHOWCASE_MODE && (showcaseExperience || state.currentUser?.isMock))}
                          onOpenPublicProfile={(slugOrId) => {
                            setPublicPlayerIdentifier(slugOrId);
                          }}
                          onSelectTournament={(tourneySlugOrId) => {
                            const tourney = state.tournaments.find(
                              (t) => t.id === tourneySlugOrId || t.slug === tourneySlugOrId
                            );
                            if (tourney) {
                              handleSelectTournament(tourney);
                            } else {
                              setSelectedTournamentId(tourneySlugOrId);
                            }
                          }}
                          onViewTeam={(teamId, teamName) => {
                            handleViewProfile(teamId, "team", teamName);
                          }}
                          onViewPlayer={(usernameOrId) => {
                            setPublicPlayerIdentifier(usernameOrId);
                          }}
                          onUserIdentitySynced={(patch) => {
                            setState((prev) => {
                              if (!prev.currentUser) return prev;
                              const updatedCurrent: UserProfile = {
                                ...prev.currentUser,
                                ...(patch.name ? { name: patch.name } : {}),
                                ...(patch.avatarUrl !== undefined ? { avatarUrl: patch.avatarUrl } : {}),
                                ...(patch.bio !== undefined ? { bio: patch.bio } : {}),
                                ...(patch.country !== undefined ? { country: patch.country } : {}),
                              };
                              const next = {
                                ...prev,
                                currentUser: updatedCurrent,
                                users: prev.users.map((u) =>
                                  u.id === updatedCurrent.id ? updatedCurrent : u
                                ),
                              };
                              saveState(next);
                              return next;
                            });
                          }}
                          onRequireLogin={() => {
                            setLoginMode("login");
                            setShowLogin(true);
                          }}
                        />
                      )}
                      {activeTab === 'settings' && (
                        <AccountSettings
                          currentUser={state.currentUser!}
                          onUpdateUser={(updated) => {
                            const updatedUsers = state.users.map((u) => u.id === updated.id ? updated : u);
                            setState(prev => {
                              const next = {
                                ...prev,
                                currentUser: updated,
                                users: updatedUsers
                              };
                              saveState(next);
                              return next;
                            });
                          }}
                          onSystemLog={addSystemLog}
                        />
                      )}
                    </DiagnosticErrorBoundary>
                  )}

                  {/* ORGANIZER PERSPECTIVE */}
                  {activePerspective === 'organizer' && (
                    <DiagnosticErrorBoundary>
                      {activeTab === 'dashboard' && (
                        <OrganizerDashboard
                          key="organizer-overview"
                          tournaments={state.tournaments}
                          currentUser={state.currentUser}
                          teams={state.teams}
                          users={publicUsers}
                          onCreateTournament={handleCreateTournament}
                          onSelectTournament={handleSelectTournament}
                          onUpdateTournament={handleUpdateTournament}
                          onDeleteTournament={handleDeleteTournament}
                          onUpdateUsers={(u) => setState(prev => ({ ...prev, users: u }))}
                          onUpdateTeams={handleUpdateTeams}
                          onSystemLog={addSystemLog}
                          isOrganizer={true}
                          initialShowCreateForm={false}
                        />
                      )}
                      {activeTab === 'my-tournaments' && (
                        (() => {
                          const ownedTournaments = state.tournaments.filter(t => {
                            if (!state.currentUser) return false;
                            return (
                              t.ownerId === state.currentUser.id ||
                              (t as any).organizerId === state.currentUser.id ||
                              (t as any).createdBy === state.currentUser.id ||
                              (t as any).hostId === state.currentUser.id
                            );
                          });

                          const filteredTournaments = ownedTournaments.filter(t => {
                            if (orgTourneySearch.trim()) {
                              const s = orgTourneySearch.toLowerCase().trim();
                              const matchName = t.name.toLowerCase().includes(s);
                              const matchGame = (t.game || "").toLowerCase().includes(s);
                              const matchFormat = t.format.toLowerCase().includes(s);
                              const matchStatus = t.status.toLowerCase().includes(s);
                              if (!matchName && !matchGame && !matchFormat && !matchStatus) {
                                return false;
                              }
                            }

                            if (orgTourneyFilters.length > 0) {
                              return orgTourneyFilters.some(filter => {
                                if (filter === 'Archived') return !!t.isArchived;
                                if (t.isArchived) return false;
                                if (filter === 'Draft') return t.status === TournamentStatus.SETUP && !t.isRegistrationOpen;
                                if (filter === 'Registration Open') return t.status === TournamentStatus.SETUP && t.isRegistrationOpen;
                                if (filter === 'In Progress') return t.status === TournamentStatus.LIVE;
                                if (filter === 'Completed') return t.status === TournamentStatus.COMPLETED || (t as any).lifecycleState === 'COMPLETED';
                                return false;
                              });
                            }

                            return !t.isArchived;
                          });

                          const sortedTournaments = [...filteredTournaments].sort((a, b) => {
                            switch (orgTourneySort) {
                              case "Newest":
                                return b.id.localeCompare(a.id);
                              case "Oldest":
                                return a.id.localeCompare(b.id);
                              case "Alphabetical":
                                return a.name.localeCompare(b.name);
                              case "Last Updated": {
                                const dateA = a.updatedAt || a.id;
                                const dateB = b.updatedAt || b.id;
                                return dateB.localeCompare(dateA);
                              }
                              case "Number of Participants": {
                                const countA = getTournamentMetrics(a).totalRegistrations;
                                const countB = getTournamentMetrics(b).totalRegistrations;
                                return countA !== countB ? countB - countA : b.id.localeCompare(a.id);
                              }
                              default:
                                return 0;
                            }
                          });

                          const handleDuplicateFromList = (tourney: Tournament) => {
                            setOrgTourneyConfirm({
                              isOpen: true,
                              title: "Duplicate Tournament Settings?",
                              description: `Are you sure you want to duplicate "${tourney.name}"? This will copy all game configurations, rules, and formats to a new Setup draft without copying participants or scores.`,
                              confirmText: "Duplicate",
                              isDestructive: false,
                              onConfirm: () => {
                                const duplicated: Tournament = {
                                  id: `tourney-${Date.now()}`,
                                  name: `${tourney.name} (Copy)`,
                                  game: tourney.game,
                                  category: tourney.category,
                                  format: tourney.format,
                                  type: tourney.type,
                                  tournamentType: tourney.tournamentType,
                                  maxParticipants: tourney.maxParticipants,
                                  isRegistrationOpen: true,
                                  startDate: new Date().toISOString().split('T')[0],
                                  description: tourney.description || "",
                                  status: TournamentStatus.SETUP,
                                  organizerName: tourney.organizerName,
                                  ownerId: tourney.ownerId,
                                  ownerName: tourney.ownerName,
                                  staff: tourney.staff,
                                  announcements: [],
                                  participants: [],
                                  rounds: [],
                                  groups: undefined,
                                  playoffRounds: undefined,
                                  championId: undefined,
                                  runnerUpId: undefined,
                                  grandFinalFormat: tourney.grandFinalFormat,
                                  supportsBestOf: tourney.supportsBestOf,
                                  scoreRule: tourney.scoreRule,
                                  defaultMatchFormat: tourney.defaultMatchFormat,
                                  useBO5GrandFinal: tourney.useBO5GrandFinal,
                                  seedingMethod: tourney.seedingMethod,
                                  season: tourney.season,
                                  ruleSet: tourney.ruleSet
                                    ? (() => {
                                        const rs = { ...tourney.ruleSet };
                                        delete (rs as any).useBO5GrandFinal;
                                        return rs;
                                      })()
                                    : (tourney.defaultMatchFormat ? { matchFormat: tourney.defaultMatchFormat } : undefined),
                                  updatedAt: new Date().toISOString()
                                };
                                handleCreateTournament(duplicated);
                                addSystemLog(`Organizer duplicated tournament "${tourney.name}" to a new setup draft "${duplicated.name}".`);
                                setOrgTourneyConfirm(prev => ({ ...prev, isOpen: false }));
                              }
                            });
                          };

                          const handleArchiveFromList = (tourney: Tournament) => {
                            setOrgTourneyConfirm({
                              isOpen: true,
                              title: "Archive Tournament?",
                              description: `Are you sure you want to archive "${tourney.name}"? You can still filter by Archived and restore it at any time.`,
                              confirmText: "Archive",
                              isDestructive: true,
                              onConfirm: () => {
                                handleUpdateTournament({
                                  ...tourney,
                                  isArchived: true,
                                  updatedAt: new Date().toISOString()
                                });
                                addSystemLog(`Organizer archived tournament "${tourney.name}".`);
                                setOrgTourneyConfirm(prev => ({ ...prev, isOpen: false }));
                              }
                            });
                          };

                          const handleRestoreFromList = (tourney: Tournament) => {
                            setOrgTourneyConfirm({
                              isOpen: true,
                              title: "Restore Tournament?",
                              description: `Restore "${tourney.name}" back to your active tournaments list?`,
                              confirmText: "Restore",
                              isDestructive: false,
                              onConfirm: () => {
                                handleUpdateTournament({
                                  ...tourney,
                                  isArchived: false,
                                  updatedAt: new Date().toISOString()
                                });
                                addSystemLog(`Organizer restored tournament "${tourney.name}".`);
                                setOrgTourneyConfirm(prev => ({ ...prev, isOpen: false }));
                              }
                            });
                          };

                          return (
                            <div className="space-y-6 text-left" id="organizer-my-tournaments-view">
                              <div className="border-b border-slate-800 pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div>
                                  <h2 className="text-xl font-bold text-slate-100 tracking-tight flex items-center gap-2 font-sans">
                                    <Trophy className="h-5 w-5 text-orange-400" />
                                    My Tournaments
                                  </h2>
                                  <p className="text-xs text-slate-400 mt-0.5 font-sans">
                                    Browse, filter, and manage all events you host ({ownedTournaments.length} total).
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleMainNavigation('dashboard')}
                                    className="px-3.5 py-2 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-xs font-bold text-slate-300 rounded-xl transition cursor-pointer"
                                    id="btn-mytourneys-overview"
                                  >
                                    Overview
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleMainNavigation('create-tournament')}
                                    className="px-4 py-2 bg-orange-700 hover:bg-orange-800 text-xs font-bold text-white rounded-xl transition cursor-pointer flex items-center gap-1.5 shadow-lg shadow-orange-950/20"
                                    id="btn-mytourneys-create"
                                  >
                                    <PlusCircle className="h-3.5 w-3.5" />
                                    <span>Create Tournament</span>
                                  </button>
                                </div>
                              </div>

                              {/* Search & Filters */}
                              <div className="p-4 bg-slate-950/40 border border-slate-800 rounded-2xl space-y-3">
                                <div className="flex flex-col sm:flex-row gap-3">
                                  <div className="relative flex-1">
                                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                                    <input
                                      type="text"
                                      placeholder="Search tournament name, game, format, status..."
                                      value={orgTourneySearch}
                                      onChange={(e) => setOrgTourneySearch(e.target.value)}
                                      className="w-full pl-10 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 text-xs font-medium placeholder-slate-500 focus:outline-none focus:border-orange-500 transition"
                                      id="tournament-search-input"
                                    />
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-[9px] font-mono font-bold uppercase text-slate-500 shrink-0">Sort</span>
                                    <select
                                      value={orgTourneySort}
                                      onChange={(e) => setOrgTourneySort(e.target.value)}
                                      className="px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 font-semibold cursor-pointer focus:outline-none focus:border-orange-500 transition"
                                      id="tournament-sort-select"
                                    >
                                      <option value="Newest">Newest</option>
                                      <option value="Oldest">Oldest</option>
                                      <option value="Alphabetical">Alphabetical</option>
                                      <option value="Last Updated">Last Updated</option>
                                      <option value="Number of Participants">Participants</option>
                                    </select>
                                  </div>
                                </div>

                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-900/60 pt-3">
                                  <div className="flex flex-wrap gap-1.5 items-center">
                                    <span className="text-[9px] font-mono font-bold uppercase text-slate-500 mr-1.5 flex items-center gap-1">
                                      <Filter className="h-3 w-3" /> Filter:
                                    </span>
                                    {['Draft', 'Registration Open', 'In Progress', 'Completed', 'Archived'].map((f) => {
                                      const isActive = orgTourneyFilters.includes(f);
                                      return (
                                        <button
                                          key={f}
                                          type="button"
                                          onClick={() => {
                                            if (isActive) {
                                              setOrgTourneyFilters(orgTourneyFilters.filter(item => item !== f));
                                            } else {
                                              setOrgTourneyFilters([...orgTourneyFilters, f]);
                                            }
                                          }}
                                          className={`px-3 py-1 rounded-full text-[10px] font-bold tracking-tight border transition cursor-pointer ${
                                            isActive
                                              ? "bg-orange-500/15 border-orange-500 text-orange-400"
                                              : "bg-slate-950 border-slate-850 hover:bg-slate-900 text-slate-400 hover:text-slate-300"
                                          }`}
                                          id={`filter-pill-${f.toLowerCase().replace(" ", "-")}`}
                                        >
                                          {f}
                                        </button>
                                      );
                                    })}
                                  </div>
                                  {(orgTourneyFilters.length > 0 || orgTourneySearch) && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOrgTourneySearch("");
                                        setOrgTourneyFilters([]);
                                      }}
                                      className="text-[10px] font-bold text-red-400 hover:text-red-300 transition cursor-pointer px-2.5 py-1 bg-red-950/15 rounded-lg border border-red-900/20"
                                      id="btn-clear-filters-top"
                                    >
                                      Clear Filters
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Tournaments Grid */}
                              {sortedTournaments.length === 0 ? (
                                <div className="text-center py-16 border border-dashed border-slate-800 rounded-3xl flex flex-col items-center justify-center gap-4 bg-slate-950/20 max-w-2xl mx-auto" id="search-empty-state">
                                  <div className="h-12 w-12 rounded-2xl bg-slate-900 border border-slate-800 text-slate-500 flex items-center justify-center">
                                    <Trophy className="h-5 w-5" />
                                  </div>
                                  <div>
                                    <h3 className="text-sm font-bold text-slate-300 font-sans">
                                      {ownedTournaments.length === 0 ? "No hosted tournaments yet" : "No tournaments match your criteria"}
                                    </h3>
                                    <p className="text-xs text-slate-500 font-sans mt-1">
                                      {ownedTournaments.length === 0
                                        ? "Create your first tournament to set up brackets, schedules, and registrations."
                                        : "Try adjusting your search or clearing active filters."}
                                    </p>
                                  </div>
                                  {ownedTournaments.length === 0 ? (
                                    <button
                                      type="button"
                                      onClick={() => handleMainNavigation('create-tournament')}
                                      className="px-5 py-2 bg-orange-700 hover:bg-orange-800 text-xs font-bold text-white rounded-xl transition cursor-pointer"
                                    >
                                      Create Tournament
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOrgTourneySearch("");
                                        setOrgTourneyFilters([]);
                                      }}
                                      className="px-5 py-2 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-xs font-bold text-slate-300 rounded-xl transition cursor-pointer"
                                      id="btn-clear-filters-empty"
                                    >
                                      Reset Search Filters
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                  {sortedTournaments.map((tourney) => {
                                    const { totalRegistrations, capacity } = getTournamentMetrics(tourney);
                                    const totalRounds = tourney.rounds?.length || 1;
                                    const completedRounds = tourney.rounds?.filter(r => r.matches?.every(m => m.status === MatchStatus.COMPLETED)).length || 0;
                                    const progressPct = Math.round((completedRounds / totalRounds) * 100);

                                    return (
                                      <div
                                        key={tourney.id}
                                        className="border border-slate-800 bg-slate-950/45 p-5 rounded-2xl flex flex-col justify-between hover:bg-slate-950/90 hover:border-slate-700 transition text-left"
                                        id={`tourney-card-${tourney.id}`}
                                      >
                                        <div className="space-y-3">
                                          <div className="flex items-center justify-between gap-2">
                                            <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-md border border-slate-800 text-slate-400 bg-slate-900/40 uppercase tracking-wide">
                                              {tourney.format}
                                            </span>
                                            <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-md border uppercase ${
                                              tourney.isArchived
                                                ? "border-amber-800/40 text-amber-500 bg-amber-950/10"
                                                : tourney.status === TournamentStatus.LIVE
                                                  ? "border-blue-800/40 text-blue-400 bg-blue-950/10"
                                                  : tourney.status === TournamentStatus.COMPLETED
                                                    ? "border-emerald-800/40 text-emerald-400 bg-emerald-950/10"
                                                    : "border-slate-800 text-slate-400 bg-slate-900/40"
                                            }`}>
                                              {tourney.isArchived ? "Archived" : tourney.status}
                                            </span>
                                          </div>

                                          <div>
                                            <h3 className="text-sm font-black text-slate-100 font-sans tracking-tight line-clamp-1">{tourney.name}</h3>
                                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                              <span className="text-[9px] font-mono font-bold text-amber-500 bg-amber-500/5 px-1.5 py-0.5 rounded border border-amber-500/10 shrink-0">
                                                {tourney.game}{tourney.competitionMode ? ` • ${tourney.competitionMode}` : ""}
                                              </span>
                                              {tourney.startDate && (
                                                <span className="text-[10px] text-slate-500 font-mono">{tourney.startDate}</span>
                                              )}
                                            </div>
                                          </div>

                                          {tourney.status !== TournamentStatus.SETUP && (
                                            <div className="space-y-1 pt-1">
                                              <div className="flex items-center justify-between text-[9px] font-mono text-slate-500">
                                                <span>Bracket Progress</span>
                                                <span>{progressPct}%</span>
                                              </div>
                                              <div className="h-1 w-full bg-slate-900 rounded-full overflow-hidden">
                                                <div className="h-full bg-blue-500 rounded-full" style={{ width: `${progressPct}%` }} />
                                              </div>
                                            </div>
                                          )}
                                        </div>

                                        <div className="flex items-center justify-between border-t border-slate-900/80 pt-3 mt-4 gap-2">
                                          <span className="text-[10px] font-mono text-slate-500">
                                            {totalRegistrations} / {capacity} {tourney.tournamentType === 'TEAM' ? 'Teams' : 'Players'}
                                          </span>

                                          <div className="flex items-center gap-1.5">
                                            <button
                                              type="button"
                                              onClick={() => handleDuplicateFromList(tourney)}
                                              className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-850 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-slate-200 transition cursor-pointer"
                                              title="Duplicate settings & rules"
                                              id={`btn-duplicate-tourney-${tourney.id}`}
                                            >
                                              <Copy className="h-3.5 w-3.5" />
                                            </button>

                                            {tourney.status === TournamentStatus.COMPLETED && !tourney.isArchived && (
                                              <button
                                                type="button"
                                                onClick={() => handleArchiveFromList(tourney)}
                                                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-850 border border-slate-800 hover:border-slate-700 text-amber-500 hover:text-amber-400 transition cursor-pointer"
                                                title="Archive tournament"
                                                id={`btn-archive-tourney-${tourney.id}`}
                                              >
                                                <Archive className="h-3.5 w-3.5" />
                                              </button>
                                            )}

                                            {tourney.isArchived && (
                                              <button
                                                type="button"
                                                onClick={() => handleRestoreFromList(tourney)}
                                                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-850 border border-slate-800 hover:border-slate-700 text-emerald-500 hover:text-emerald-400 transition cursor-pointer"
                                                title="Restore archived tournament"
                                                id={`btn-restore-tourney-${tourney.id}`}
                                              >
                                                <RotateCcw className="h-3.5 w-3.5" />
                                              </button>
                                            )}

                                            <button
                                              type="button"
                                              onClick={() => {
                                                setSelectedTournamentId(tourney.id);
                                                setIsSpectatorMode(true);
                                              }}
                                              className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-850 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
                                              title="Open Public Spectator View"
                                            >
                                              <ExternalLink className="h-3.5 w-3.5" />
                                            </button>

                                            <a
                                              href={`/tournaments/${tourney.slug || tourney.id}`}
                                              onClick={(e) => {
                                                if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                                                  e.preventDefault();
                                                  handleSelectTournament(tourney);
                                                }
                                              }}
                                              className="flex items-center gap-1 py-1.5 px-3 bg-blue-700 hover:bg-blue-800 text-xs text-white font-bold rounded-lg transition cursor-pointer shadow-md shadow-blue-950/20"
                                            >
                                              <span>Manage</span>
                                              <ArrowRight className="h-3 w-3" />
                                            </a>
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              <ConfirmationModal
                                isOpen={orgTourneyConfirm.isOpen}
                                title={orgTourneyConfirm.title}
                                description={orgTourneyConfirm.description}
                                onConfirm={orgTourneyConfirm.onConfirm}
                                onCancel={() => setOrgTourneyConfirm(prev => ({ ...prev, isOpen: false }))}
                                isDestructive={orgTourneyConfirm.isDestructive}
                                confirmText={orgTourneyConfirm.confirmText}
                              />
                            </div>
                          );
                        })()
                      )}
                      {activeTab === 'create-tournament' && (
                        <OrganizerDashboard
                          key="organizer-create"
                          tournaments={state.tournaments}
                          currentUser={state.currentUser}
                          teams={state.teams}
                          users={publicUsers}
                          onCreateTournament={handleCreateTournament}
                          onSelectTournament={handleSelectTournament}
                          onUpdateTournament={handleUpdateTournament}
                          onDeleteTournament={handleDeleteTournament}
                          onUpdateUsers={(u) => setState(prev => ({ ...prev, users: u }))}
                          onUpdateTeams={handleUpdateTeams}
                          onSystemLog={addSystemLog}
                          isOrganizer={true}
                          initialShowCreateForm={true}
                        />
                      )}
                      {activeTab === 'analytics' && (
                        (() => {
                          const ownedTournaments = state.tournaments.filter(t => {
                            if (!state.currentUser) return false;
                            const isOwner = t.ownerId === state.currentUser.id ||
                                            (t as any).organizerId === state.currentUser.id ||
                                            (t as any).createdBy === state.currentUser.id ||
                                            (t as any).hostId === state.currentUser.id;
                            return isOwner;
                          });

                          const total = ownedTournaments.length;
                          const completed = ownedTournaments.filter(t => t.status === TournamentStatus.COMPLETED).length;
                          const completionRate = total === 0 ? "0%" : `${Math.round((completed / total) * 100)}%`;

                          const uniquePlayerIds = new Set<string>();
                          ownedTournaments.forEach(t => {
                            t.participants?.forEach(p => {
                              if (p.userId) uniquePlayerIds.add(p.userId);
                              if (p.players) p.players.forEach(pl => { if (pl.id) uniquePlayerIds.add(pl.id); });
                            });
                          });
                          const registeredPlayersCount = uniquePlayerIds.size;

                          return (
                            <div className="space-y-6 text-left">
                              <div className="border-b border-slate-800 pb-5">
                                <h2 className="text-xl font-bold text-slate-100 tracking-tight flex items-center gap-2 font-sans">
                                  <TrendingUp className="h-5 w-5 text-indigo-400" />
                                  Tournament Analytics
                                </h2>
                                <p className="text-xs text-slate-400 mt-0.5 font-sans">Review host performance metrics, arena attendance, and system health telemetry.</p>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div className="p-5 bg-slate-950/40 rounded-2xl border border-slate-800">
                                  <p className="text-[10px] font-mono text-slate-500 uppercase tracking-wider font-semibold">Total Hosted Arenas</p>
                                  <p className="text-2xl font-black text-slate-100 mt-2">{total}</p>
                                </div>
                                <div className="p-5 bg-slate-950/40 rounded-2xl border border-slate-800">
                                  <p className="text-[10px] font-mono text-slate-500 uppercase tracking-wider font-semibold">Registered Players</p>
                                  <p className="text-2xl font-black text-slate-100 mt-2">{registeredPlayersCount}</p>
                                </div>
                                <div className="p-5 bg-slate-950/40 rounded-2xl border border-slate-800">
                                  <p className="text-[10px] font-mono text-slate-500 uppercase tracking-wider font-semibold">Overall Completion Rate</p>
                                  <p className="text-2xl font-black text-slate-100 mt-2">
                                    {completionRate}
                                  </p>
                                </div>
                              </div>
                            </div>
                          );
                        })()
                      )}
                      {activeTab === 'notifications' && (
                        <DiagnosticErrorBoundary>
                          <div className="space-y-6 text-left">
                            <div className="border-b border-slate-800 pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                              <div>
                                <h2 className="text-xl font-bold text-slate-100 tracking-tight flex items-center gap-2 font-sans">
                                  <Sparkles className="h-5 w-5 text-indigo-400" />
                                  Host Notifications & Audits
                                </h2>
                                <p className="text-xs text-slate-400 mt-0.5 font-sans">Review tournament registrations, check-in completions, match results, and live system audit reports.</p>
                              </div>
                            {(() => {
                              const activeNotifs = userNotifications;
                              const hasUnread = activeNotifs.some(n => !n.isRead);
                              const hasRead = activeNotifs.some(n => n.isRead);
                              if (!hasUnread && !hasRead) return null;
                              return (
                                <div className="flex items-center gap-2 flex-wrap self-start sm:self-center">
                                  {hasUnread && (
                                    <button
                                      onClick={handleMarkAllNotifsAsRead}
                                      className="px-3.5 py-1.5 bg-indigo-600/10 hover:bg-indigo-600/20 border border-indigo-500/20 text-[11px] font-semibold text-indigo-400 rounded-xl transition cursor-pointer"
                                      id="btn-org-mark-all-read"
                                    >
                                      Mark All as Read
                                    </button>
                                  )}
                                  {hasRead && (
                                    <button
                                      onClick={handleClearReadNotifs}
                                      className="px-3.5 py-1.5 bg-slate-800/60 hover:bg-slate-800 border border-slate-700/60 text-[11px] font-semibold text-slate-300 rounded-xl transition cursor-pointer"
                                      id="btn-org-clear-read-notifications"
                                    >
                                      Archive Read
                                    </button>
                                  )}
                                </div>
                              );
                            })()}
                          </div>

                          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                            
                            {/* Left/Middle Column: Real Notifications with Category Filters */}
                            <div className="lg:col-span-2 space-y-6 animate-fade-in">
                              <NotificationCenter
                                notifications={userNotifications}
                                onMarkRead={handleMarkNotifAsRead}
                                onMarkAllRead={handleMarkAllNotifsAsRead}
                                onDelete={handleDeleteNotif}
                                onBulkDelete={handleBulkDeleteNotifs}
                                onActionClick={handleNotificationClick}
                                onClose={() => setActiveTab('dashboard')}
                              />
                            </div>
                            {false && (
                              <div className="lg:col-span-2 space-y-4">
                              {(() => {
                                const filterCategory = notifFilterCategoryOrg;
                                const setFilterCategory = setNotifFilterCategoryOrg;
                                const viewMode = notifViewModeOrg;
                                const setViewMode = setNotifViewModeOrg;
                                const activeNotifs = viewMode === "inbox" ? userNotifications : archivedNotifications;
                                const filtered = filterCategory === "All" ? activeNotifs : activeNotifs.filter(n => n.category === filterCategory);

                                const categories = ["All", "Tournament", "Team", "Match", "System", "Organizer"];

                                return (
                                  <div className="space-y-4">
                                    <div className="flex items-center justify-between border-b border-slate-900 pb-3 flex-wrap gap-3">
                                      <div className="flex flex-wrap gap-1.5">
                                        {categories.map(cat => {
                                          const count = cat === "All" ? activeNotifs.length : activeNotifs.filter(n => n.category === cat).length;
                                          const isSelected = filterCategory === cat;
                                          return (
                                            <button
                                              key={cat}
                                              onClick={() => setFilterCategory(cat)}
                                              className={`px-3 py-1 text-xs rounded-lg font-medium transition cursor-pointer flex items-center gap-1.5 ${
                                                isSelected 
                                                  ? "bg-slate-800 text-slate-100 border border-slate-700" 
                                                  : "bg-transparent text-slate-400 hover:text-slate-300 border border-transparent"
                                              }`}
                                            >
                                              <span>{cat}</span>
                                              {count > 0 && (
                                                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                                                  isSelected ? "bg-slate-750 text-slate-300" : "bg-slate-900 text-slate-500"
                                                }`}>{count}</span>
                                              )}
                                            </button>
                                          );
                                        })}
                                      </div>

                                      <div className="flex bg-slate-950/40 border border-slate-800 p-1 rounded-xl">
                                        <button
                                          onClick={() => setViewMode("inbox")}
                                          className={`px-3 py-1 text-[10px] font-bold font-mono rounded-lg transition ${
                                            viewMode === "inbox"
                                              ? "bg-slate-800 text-slate-100"
                                              : "text-slate-400 hover:text-slate-300"
                                          }`}
                                        >
                                          Inbox ({userNotifications.length})
                                        </button>
                                        <button
                                          onClick={() => setViewMode("archive")}
                                          className={`px-3 py-1 text-[10px] font-bold font-mono rounded-lg transition ${
                                            viewMode === "archive"
                                              ? "bg-slate-800 text-slate-100"
                                              : "text-slate-400 hover:text-slate-300"
                                          }`}
                                        >
                                          Archive ({archivedNotifications.length})
                                        </button>
                                      </div>
                                    </div>

                                    {filtered.length === 0 ? (
                                      <div className="text-center py-16 bg-slate-950/20 border border-slate-850 rounded-2xl">
                                        <Sparkles className="h-10 w-10 text-slate-500 mx-auto mb-3" />
                                        <p className="text-sm font-semibold text-slate-300">No notifications yet.</p>
                                        <p className="text-xs text-slate-500 font-sans mt-1">Real-time alerts for registrations, match disputes, check-ins, and tournament milestones will appear here in your {viewMode}.</p>
                                      </div>
                                    ) : (
                                      <div className="space-y-3">
                                        {filtered.map(notif => {
                                          let catIcon = <Sparkles className="h-3.5 w-3.5" />;
                                          let catColorClass = "text-slate-400 bg-slate-900/40";
                                          if (notif.category === "Tournament") {
                                            catIcon = <Trophy className="h-3.5 w-3.5" />;
                                            catColorClass = "text-amber-400 bg-amber-500/5 border-amber-500/10";
                                          } else if (notif.category === "Team") {
                                            catIcon = <Users className="h-3.5 w-3.5" />;
                                            catColorClass = "text-indigo-400 bg-indigo-500/5 border-indigo-500/10";
                                          } else if (notif.category === "Match") {
                                            catIcon = <Gamepad2 className="h-3.5 w-3.5" />;
                                            catColorClass = "text-emerald-400 bg-emerald-500/5 border-emerald-500/10";
                                          } else if (notif.category === "System") {
                                            catIcon = <Activity className="h-3.5 w-3.5" />;
                                            catColorClass = "text-red-400 bg-red-500/5 border-red-500/10";
                                          } else if (notif.category === "Organizer") {
                                            catIcon = <User className="h-3.5 w-3.5" />;
                                            catColorClass = "text-indigo-400 bg-indigo-500/5 border-indigo-500/10";
                                          }

                                          return (
                                            <SilentErrorBoundary key={notif.id}>
                                              <div
                                                className={`p-4 border rounded-2xl flex items-start gap-3.5 transition ${
                                                  notif.isRead 
                                                    ? "bg-slate-950/10 border-slate-900" 
                                                    : "bg-slate-950/40 border-slate-800 hover:border-slate-750"
                                                }`}
                                                id={`notif-card-org-${notif.id}`}
                                              >
                                                <div className={`p-2 rounded-xl shrink-0 border ${catColorClass}`}>
                                                  {catIcon}
                                                </div>
                                                <div className="flex-1 space-y-1">
                                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                                    <h4 className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                                                      {notif.title}
                                                      {!notif.isRead && (
                                                        <span className="h-1.5 w-1.5 bg-indigo-500 rounded-full animate-pulse" />
                                                      )}
                                                    </h4>
                                                    <span className="text-[9px] text-slate-500 font-mono">{getRelativeTime(notif.createdAt)}</span>
                                                  </div>
                                                  <p className="text-[11px] text-slate-400 leading-relaxed font-sans">{notif.message}</p>
                                                  <div className="flex items-center gap-2 pt-1">
                                                    {!notif.isRead && (
                                                      <button
                                                        onClick={() => handleMarkNotifAsRead(notif.id)}
                                                        className="text-[10px] text-indigo-400 hover:text-indigo-300 font-semibold cursor-pointer transition"
                                                      >
                                                        Mark as Read
                                                      </button>
                                                    )}
                                                    {(notif.tournamentId || notif.relatedTournamentId) && (
                                                      <button
                                                        onClick={() => {
                                                          handleNotificationClick(notif.actionRoute || "", notif);
                                                        }}
                                                        className="text-[10px] text-slate-400 hover:text-slate-300 cursor-pointer transition"
                                                      >
                                                        Go to Tournament
                                                      </button>
                                                    )}
                                                  </div>
                                                </div>
                                              </div>
                                            </SilentErrorBoundary>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                );
                              })()}
                            </div>
                            )}

                            {/* Right Column: Host Lifecycle Log + Preferences */}
                            <div className="space-y-6">
                              <div className="p-5 bg-slate-950/40 rounded-2xl border border-slate-800 space-y-4">
                                <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono flex items-center gap-2">
                                  <Activity className="h-4 w-4 text-emerald-400" />
                                  <span>Lifecycle Audit Log</span>
                                </h3>
                                <div className="space-y-3 max-h-[400px] overflow-y-auto no-scrollbar font-sans text-left">
                                  {state.systemLogs.length === 0 ? (
                                    <p className="text-xs text-slate-500 font-mono">No recent host events logged.</p>
                                  ) : (
                                    state.systemLogs.map((log, index) => (
                                      <div key={index} className="text-[10px] font-mono text-slate-400 border-b border-slate-900 pb-2">
                                        {log}
                                      </div>
                                    ))
                                  )}
                                </div>
                              </div>
                              <NotificationPreferencesComponent
                                preferences={preferences}
                                onPreferencesChange={setPreferences}
                              />
                            </div>

                          </div>
                        </div>
                        </DiagnosticErrorBoundary>
                      )}
                      {activeTab === 'profile' && (
                        <div className="space-y-6 text-left">
                          <div className="border-b border-slate-800 pb-5">
                            <h2 className="text-xl font-bold text-slate-100 tracking-tight flex items-center gap-2">
                              <User className="h-5 w-5 text-indigo-400" />
                              Organizer Profile
                            </h2>
                            <p className="text-xs text-slate-400 mt-0.5 font-sans">Manage your administrator preferences and credentials</p>
                          </div>
                          <div className="p-6 bg-slate-950/40 rounded-3xl border border-slate-800 max-w-xl mx-auto text-center space-y-4">
                            <img
                              src={state.currentUser?.avatarUrl || `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(state.currentUser?.name || "")}`}
                              alt="Avatar"
                              className="h-20 w-20 rounded-full border border-slate-800 mx-auto"
                            />
                            <div>
                              <h3 className="text-lg font-bold text-white">{state.currentUser?.name}</h3>
                              <p className="text-xs text-slate-500 font-mono">{state.currentUser?.email}</p>
                            </div>
                            <button
                              onClick={() => handleViewProfile(state.currentUser!.id, "organizer", state.currentUser!.name)}
                              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-xs font-bold text-white rounded-xl transition cursor-pointer"
                            >
                              View Organizer Profile Card
                            </button>
                          </div>
                        </div>
                      )}
                      {activeTab === 'settings' && (
                        <div className="space-y-6 text-left">
                          <div className="border-b border-slate-800 pb-5">
                            <h2 className="text-xl font-bold text-slate-100 tracking-tight flex items-center gap-2 font-sans">
                              <Sliders className="h-5 w-5 text-emerald-400" />
                              Host Settings
                            </h2>
                            <p className="text-xs text-slate-400 mt-0.5 font-sans">Configure platform defaults, security thresholds, and automatic matchmaking parameters.</p>
                          </div>
                          <div className="p-6 bg-slate-950/40 border border-slate-800 rounded-3xl space-y-6 max-w-xl mx-auto">
                            <div className="space-y-4">
                              <div>
                                <label className="text-xs font-bold text-slate-300 block mb-1.5 font-mono uppercase tracking-wider">Organizer Brand Name</label>
                                <input type="text" defaultValue={state.currentUser?.name} className="w-full bg-slate-900 border border-slate-800 px-3.5 py-2.5 rounded-xl text-xs text-white" />
                              </div>
                              <div>
                                <label className="text-xs font-bold text-slate-300 block mb-1.5 font-mono uppercase tracking-wider">Host Email</label>
                                <input type="email" defaultValue={state.currentUser?.email} disabled className="w-full bg-slate-950 border border-slate-900 px-3.5 py-2.5 rounded-xl text-xs text-slate-500" />
                              </div>
                            </div>
                            <button onClick={() => alert("Host preferences successfully updated!")} className="w-full py-2.5 bg-blue-700 hover:bg-blue-800 text-xs font-bold text-white rounded-xl transition cursor-pointer">
                              Save Configuration
                            </button>
                          </div>
                        </div>
                      )}
                    </DiagnosticErrorBoundary>
                  )}

                  {/* DEVELOPER PERSPECTIVE */}
                  {activePerspective === 'developer' && (
                    <DiagnosticErrorBoundary>
                      {activeTab === 'dashboard' && (
                        <div className="space-y-6">
                          <div className="text-left border-b border-slate-800 pb-5">
                            <h2 className="text-xl font-bold text-amber-400 tracking-tight flex items-center gap-2">
                              <Laptop className="h-5 w-5 animate-pulse" />
                              Developer Workbench
                            </h2>
                            <p className="text-xs text-slate-400 mt-0.5 font-sans">Run simulated environments, trigger stress tests, or inspect diagnostics logs</p>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {/* Simulation Card */}
                            <div className="p-6 bg-slate-950/40 rounded-3xl border border-slate-800 space-y-4 text-left">
                              <div className="flex items-center justify-between">
                                <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider font-mono">Simulation Viewer</h3>
                                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
                              </div>
                              <p className="text-xs text-slate-400 leading-relaxed font-sans">
                                Simulate high-throughput bracket configurations, double elimination dynamics, and round-robin scheduling algorithms in real-time.
                              </p>
                              <button
                                onClick={() => setActiveTab('simulation')}
                                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-xl transition cursor-pointer"
                              >
                                Launch Simulation Viewer
                              </button>
                            </div>

                            {/* Test Runner Card */}
                            <div className="p-6 bg-slate-950/40 rounded-3xl border border-slate-800 space-y-4 text-left">
                              <div className="flex items-center justify-between">
                                <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider font-mono">Test Runner Suite</h3>
                                <span className="text-[10px] font-mono text-indigo-400 border border-indigo-900/40 px-2 py-0.5 bg-indigo-950/40 rounded">
                                  Unit & Integration
                                </span>
                              </div>
                              <p className="text-xs text-slate-400 leading-relaxed font-sans">
                                Run direct assertions on Swiss matchmaking algorithms, scoring rule verifications, tie-breakers, and database schemas.
                              </p>
                              <button
                                onClick={() => setActiveTab('developer-tools')}
                                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition cursor-pointer"
                              >
                                Open Test Suite
                              </button>
                            </div>

                            {/* Diagnostics & Logs */}
                            <div className="p-6 bg-slate-950/40 rounded-3xl border border-slate-800 space-y-4 text-left md:col-span-2">
                              <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider font-mono">Diagnostics Terminal</h3>
                              <div className="h-48 bg-slate-950 rounded-2xl border border-slate-900 p-4 font-mono text-[10px] text-slate-400 overflow-y-auto space-y-1">
                                {state.systemLogs.map((log, index) => (
                                  <div key={index} className="hover:text-white transition">{log}</div>
                                ))}
                                {state.systemLogs.length === 0 && (
                                  <div className="text-slate-500">Diagnostics pipeline empty. Perform some operations to seed logs.</div>
                                )}
                              </div>
                              <button
                                onClick={() => setActiveTab('diagnostics')}
                                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-bold rounded-xl border border-slate-800 transition cursor-pointer"
                              >
                                Explore Complete Logs
                              </button>
                            </div>

                            {/* Secure Developer Purge Utility */}
                            <div className="md:col-span-2">
                              <DeveloperResetUtility
                                state={state}
                                setState={setState}
                                isDevEnv={isDevEnv}
                                devModeEnabled={true}
                                onSystemLog={addSystemLog}
                                setSelectedTournamentId={setSelectedTournamentId}
                                setSelectedMatch={setSelectedMatch}
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {activeTab === 'developer-tools' && (
                        <div className="space-y-8">
                          <div className="text-left border-b border-slate-800 pb-5">
                            <h2 className="text-xl font-bold text-slate-100 tracking-tight flex items-center gap-2">
                              <Code className="h-5 w-5 text-indigo-400" />
                              Developer Diagnostics & Suite
                            </h2>
                            <p className="text-xs text-slate-400 mt-0.5 font-sans">Inspect internal schemas and trigger test execution</p>
                          </div>

                          <TestRunnerDashboard onClose={() => setActiveTab('dashboard')} />
                        </div>
                      )}

                      {activeTab === 'simulation' && (
                        <div className="space-y-6">
                          <div className="text-left border-b border-slate-800 pb-5">
                            <h2 className="text-xl font-bold text-slate-100 tracking-tight flex items-center gap-2">
                              <Activity className="h-5 w-5 text-amber-500 animate-pulse" />
                              Simulation Workbench
                            </h2>
                            <p className="text-xs text-slate-400 mt-0.5 font-sans">Iterate, simulate, and inspect dynamic bracket generation algorithms</p>
                          </div>
                          <SimulationViewer onClose={() => setActiveTab('dashboard')} />
                        </div>
                      )}

                      {activeTab === 'diagnostics' && (
                        <div className="space-y-6">
                          <div className="text-left border-b border-slate-800 pb-5">
                            <h2 className="text-xl font-bold text-slate-100 tracking-tight flex items-center gap-2">
                              <FileText className="h-5 w-5 text-indigo-400" />
                              System Diagnostics Logs
                            </h2>
                            <p className="text-xs text-slate-400 mt-0.5 font-sans">Comprehensive audit trail and debugger telemetry</p>
                          </div>

                          <div className="p-6 bg-slate-950/80 rounded-3xl border border-slate-800 space-y-4 text-left">
                            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-500">Live Telemetry Console</h3>
                            <div className="h-96 bg-slate-950 rounded-2xl border border-slate-900 p-5 font-mono text-xs text-emerald-400 overflow-y-auto space-y-1">
                              {state.systemLogs.map((log, index) => (
                                <div key={index} className="hover:text-emerald-300 transition">{log}</div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </DiagnosticErrorBoundary>
                  )}

                  {/* MATCH OFFICIAL PERSPECTIVE */}
                  {activePerspective === 'official' && (
                    <DiagnosticErrorBoundary>
                      {activeTab === 'notifications' ? (
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
                          <div className="lg:col-span-2 space-y-6 animate-fade-in">
                            <NotificationCenter
                              notifications={userNotifications}
                              onMarkRead={handleMarkNotifAsRead}
                              onMarkAllRead={handleMarkAllNotifsAsRead}
                              onDelete={handleDeleteNotif}
                              onBulkDelete={handleBulkDeleteNotifs}
                              onActionClick={handleNotificationClick}
                              onClose={() => setActiveTab('assigned-fixtures')}
                            />
                          </div>
                          <div className="space-y-6">
                            <NotificationPreferencesComponent
                              preferences={preferences}
                              onPreferencesChange={setPreferences}
                            />
                          </div>
                        </div>
                      ) : activeTab === 'settings' ? (
                        <AccountSettings
                          currentUser={state.currentUser!}
                          onUpdateUser={(updated) => {
                            const updatedUsers = state.users.map((u) => u.id === updated.id ? updated : u);
                            setState(prev => {
                              const next = {
                                ...prev,
                                currentUser: updated,
                                users: updatedUsers
                              };
                              saveState(next);
                              return next;
                            });
                          }}
                          onSystemLog={addSystemLog}
                        />
                      ) : activeTab === 'profile' ? (
                        <UnifiedPlayerProfileView
                          mode="self"
                          currentUser={state.currentUser}
                          state={state}
                          isShowcase={Boolean(SHOWCASE_MODE && (showcaseExperience || state.currentUser?.isMock))}
                          onBack={() => setActiveTab('assigned-fixtures')}
                          onOpenPublicProfile={(slugOrId) => {
                            setPublicPlayerIdentifier(slugOrId);
                          }}
                          onSelectTournament={(tourneySlugOrId) => {
                            const tourney = state.tournaments.find(
                              (t) => t.id === tourneySlugOrId || t.slug === tourneySlugOrId
                            );
                            if (tourney) {
                              handleSelectTournament(tourney);
                            } else {
                              setSelectedTournamentId(tourneySlugOrId);
                            }
                          }}
                          onViewTeam={(teamId, teamName) => {
                            handleViewProfile(teamId, "team", teamName);
                          }}
                          onViewPlayer={(usernameOrId) => {
                            setPublicPlayerIdentifier(usernameOrId);
                          }}
                          onUserIdentitySynced={(patch) => {
                            setState((prev) => {
                              if (!prev.currentUser) return prev;
                              const updatedCurrent: UserProfile = {
                                ...prev.currentUser,
                                ...(patch.name ? { name: patch.name } : {}),
                                ...(patch.avatarUrl !== undefined ? { avatarUrl: patch.avatarUrl } : {}),
                                ...(patch.bio !== undefined ? { bio: patch.bio } : {}),
                                ...(patch.country !== undefined ? { country: patch.country } : {}),
                              };
                              const next = {
                                ...prev,
                                currentUser: updatedCurrent,
                                users: prev.users.map((u) =>
                                  u.id === updatedCurrent.id ? updatedCurrent : u
                                ),
                              };
                              saveState(next);
                              return next;
                            });
                          }}
                          onRequireLogin={() => {
                            setLoginMode("login");
                            setShowLogin(true);
                          }}
                        />
                      ) : selectedOfficiatingMatch ? (() => {
                        const liveOfficiatingTournament =
                          (selectedOfficiatingTournament &&
                            state.tournaments.find((t) => t.id === selectedOfficiatingTournament.id)) ||
                          selectedOfficiatingTournament!;
                        const liveOfficiatingMatch =
                          (liveOfficiatingTournament &&
                            findMatchInTournament(liveOfficiatingTournament, selectedOfficiatingMatch.id)) ||
                          selectedOfficiatingMatch;
                        return (
                          <MatchControlPanel
                            match={liveOfficiatingMatch}
                            tournament={liveOfficiatingTournament}
                            currentUser={state.currentUser}
                            onClose={() => {
                              setSelectedOfficiatingMatch(null);
                              setSelectedOfficiatingTournament(null);
                            }}
                            onUpdateMatch={(updatedMatch) => {
                              const nextTournaments = state.tournaments.map(t => {
                                if (t.id !== liveOfficiatingTournament.id) return t;

                                const updateMatches = (matches: Match[]) =>
                                  matches.map(m => m.id === updatedMatch.id ? updatedMatch : m);

                                const updatedRounds = t.rounds?.map(r => ({
                                  ...r,
                                  matches: updateMatches(r.matches)
                                }));

                                const updatedPlayoffRounds = t.playoffRounds?.map(r => ({
                                  ...r,
                                  matches: updateMatches(r.matches)
                                }));

                                const updatedGroups = t.groups?.map(g => ({
                                  ...g,
                                  rounds: g.rounds?.map(r => ({
                                    ...r,
                                    matches: updateMatches(r.matches)
                                  }))
                                }));

                                return {
                                  ...t,
                                  rounds: updatedRounds,
                                  playoffRounds: updatedPlayoffRounds,
                                  groups: updatedGroups
                                };
                              });

                              setState(prev => ({
                                ...prev,
                                tournaments: nextTournaments
                              }));

                              setSelectedOfficiatingMatch(updatedMatch);
                              if (liveOfficiatingTournament.status === TournamentStatus.LIVE) {
                                addSystemLog(`[OFFICIATING] Match #${updatedMatch.id} status is now ${updatedMatch.status}`);
                              }
                            }}
                          />
                        );
                      })() : (
                        <div className="space-y-6 text-left">
                          <div className="border-b border-slate-800 pb-5">
                            <h2 className="text-xl font-bold text-slate-100 tracking-tight flex items-center gap-2 font-sans">
                              <Trophy className="h-5 w-5 text-amber-500" />
                              Official Assigned Fixtures Queue
                            </h2>
                            <p className="text-xs text-slate-400 mt-0.5 font-sans">
                              Select a ready, scheduled, or live fixture to open the dedicated match officiating workspace.
                            </p>
                          </div>

                          {/* Stat Grid */}
                          {(() => {
                            const {
                              activeFixtures,
                              completedFixtures,
                              liveCount,
                              readyCount,
                              completedCount
                            } = getOfficialFixtureBuckets(state.tournaments);

                            return (
                              <div className="space-y-6">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                  <div className="p-4 bg-slate-950/40 border border-slate-800/80 rounded-2xl">
                                    <div className="text-[10px] font-mono font-bold text-emerald-400 uppercase tracking-widest">Live Matches</div>
                                    <div className="text-2xl font-extrabold text-white mt-1">{liveCount}</div>
                                  </div>
                                  <div className="p-4 bg-slate-950/40 border border-slate-800/80 rounded-2xl">
                                    <div className="text-[10px] font-mono font-bold text-amber-400 uppercase tracking-widest">Pending / Ready</div>
                                    <div className="text-2xl font-extrabold text-white mt-1">{readyCount}</div>
                                  </div>
                                  <div className="p-4 bg-slate-950/40 border border-slate-800/80 rounded-2xl">
                                    <div className="text-[10px] font-mono font-bold text-blue-400 uppercase tracking-widest">Completed</div>
                                    <div className="text-2xl font-extrabold text-white mt-1">{completedCount}</div>
                                  </div>
                                </div>

                                <div className="space-y-3">
                                  {activeFixtures.length > 0 ? (
                                    activeFixtures.map(({ match: m, tournament: t }, idx) => (
                                      <div 
                                        key={`${t.id}-${m.id}-${idx}`}
                                        className="p-5 bg-slate-950/45 border border-slate-800 hover:border-slate-750 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 transition"
                                      >
                                        <div className="space-y-1">
                                          <div className="flex items-center gap-2 text-[10px] font-mono text-slate-500 uppercase tracking-wider">
                                            <button 
                                              onClick={() => {
                                                setSelectedTournamentId(t.id);
                                                setIsSpectatorMode(false);
                                              }}
                                              className="text-amber-500 hover:text-amber-400 font-bold underline cursor-pointer bg-transparent border-none p-0"
                                              title="View Read-Only Tournament Bracket & Standings"
                                            >
                                              {t.name}
                                            </button>
                                            <span>•</span>
                                            <span>Round {m.roundNumber}</span>
                                            {!isOnlineOrEsportsTournament(t) && m.resource && (
                                              <>
                                                <span>•</span>
                                                <span className="text-slate-400">{m.resource}</span>
                                              </>
                                            )}
                                          </div>
                                          <h3 className="text-sm font-extrabold text-white">
                                            {m.playerAName} <span className="text-slate-500 font-normal font-mono text-xs">VS</span> {m.playerBName}
                                          </h3>
                                          <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono">
                                            <span>Status: </span>
                                            <span className={`font-bold uppercase ${
                                              m.status === MatchStatus.LIVE 
                                                ? "text-emerald-400 animate-pulse" 
                                                : "text-slate-400"
                                            }`}>
                                              {m.status}
                                            </span>
                                            {m.time && <span>• Scheduled: {m.time}</span>}
                                          </div>
                                        </div>

                                        <button
                                          onClick={() => {
                                            setSelectedOfficiatingMatch(m);
                                            setSelectedOfficiatingTournament(t);
                                          }}
                                          className="px-4 py-2 bg-slate-900 hover:bg-amber-600 hover:text-slate-950 text-slate-200 font-bold text-xs rounded-xl border border-slate-850 hover:border-amber-500 transition cursor-pointer shrink-0"
                                        >
                                          Open Match Workspace
                                        </button>
                                      </div>
                                    ))
                                  ) : (
                                    <div className="text-center py-12 bg-slate-950/20 border border-slate-850 rounded-2xl text-slate-500">
                                      No matches found currently ready for officiating.
                                    </div>
                                  )}
                                </div>

                                {completedFixtures.length > 0 && (
                                  <div className="space-y-3 pt-4 border-t border-slate-800/80">
                                    <div className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-widest">
                                      Completed Match History
                                    </div>
                                    {completedFixtures.map(({ match: m, tournament: t }, idx) => (
                                      <div 
                                        key={`hist-${t.id}-${m.id}-${idx}`}
                                        className="p-5 bg-slate-950/35 border border-slate-800/80 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 transition"
                                      >
                                        <div className="space-y-1">
                                          <div className="flex items-center gap-2 text-[10px] font-mono text-slate-500 uppercase tracking-wider">
                                            <button 
                                              onClick={() => {
                                                setSelectedTournamentId(t.id);
                                                setIsSpectatorMode(false);
                                              }}
                                              className="text-amber-500 hover:text-amber-400 font-bold underline cursor-pointer bg-transparent border-none p-0"
                                              title="View Read-Only Tournament Bracket & Standings"
                                            >
                                              {t.name}
                                            </button>
                                            <span>•</span>
                                            <span>Round {m.roundNumber}</span>
                                            {isTournamentClosed(t) && (
                                              <>
                                                <span>•</span>
                                                <span className="text-blue-400">Tournament Completed</span>
                                              </>
                                            )}
                                          </div>
                                          <h3 className="text-sm font-extrabold text-white">
                                            {m.playerAName} <span className="text-slate-500 font-normal font-mono text-xs">VS</span> {m.playerBName}
                                          </h3>
                                          <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono">
                                            <span>Status: </span>
                                            <span className="font-bold uppercase text-blue-400">
                                              {m.status}
                                            </span>
                                            {m.time && <span>• Scheduled: {m.time}</span>}
                                          </div>
                                        </div>

                                        <button
                                          onClick={() => {
                                            setSelectedOfficiatingMatch(m);
                                            setSelectedOfficiatingTournament(t);
                                          }}
                                          className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold text-xs rounded-xl border border-slate-800 transition cursor-pointer shrink-0"
                                        >
                                          View Record
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      )}
                    </DiagnosticErrorBoundary>
                  )}
                </>
              )}
            </DiagnosticErrorBoundary>
          )}

          {/* Match Score Submission Modal Overlay */}
          {selectedMatch && (() => {
            const tourney = resolveSelectedTournament();
            const scoreRule = tourney?.scoreRule || (GAME_RULES[tourney?.game || ""]?.scoreRule) || "BEST_OF_SERIES";
            
            // Calculate if the match can be edited
            let canEdit = true;
            if (tourney && selectedMatch.status === MatchStatus.COMPLETED) {
              const allRoundsList: Round[] = [];
              if (tourney.rounds) allRoundsList.push(...tourney.rounds);
              if (tourney.groups) {
                tourney.groups.forEach(g => {
                  if (g.rounds) allRoundsList.push(...g.rounds);
                });
              }
              if (tourney.playoffRounds) allRoundsList.push(...tourney.playoffRounds);
              
              const allTourneyMatches = allRoundsList.flatMap(r => r.matches);
              
              // Helper to find all downstream matches recursively
              const getDownstream = (mId: string): Match[] => {
                const list: Match[] = [];
                const visited = new Set<string>();
                const queue = [mId];
                while (queue.length > 0) {
                  const currId = queue.shift()!;
                  if (visited.has(currId)) continue;
                  visited.add(currId);
                  const curr = allTourneyMatches.find(m => m.id === currId);
                  if (curr) {
                    if (curr.nextMatchId) {
                      const nxt = allTourneyMatches.find(m => m.id === curr.nextMatchId);
                      if (nxt) {
                        list.push(nxt);
                        queue.push(nxt.id);
                      }
                    }
                    if (curr.losersNextMatchId) {
                      const nxtL = allTourneyMatches.find(m => m.id === curr.losersNextMatchId);
                      if (nxtL) {
                        list.push(nxtL);
                        queue.push(nxtL.id);
                      }
                    }
                  }
                }
                return list;
              };
              
              const downstream = getDownstream(selectedMatch.id);
              canEdit = !downstream.some(m => m.status === MatchStatus.COMPLETED);
            }

            const isTourneyFinished = tourney ? (tourney.status === TournamentStatus.COMPLETED || tourney.isArchived) : false;
            const isOrganizerStaff = !isTourneyFinished && tourney ? permissions.canReportScore(state.currentUser?.id, tourney) : false;
            const canUserUndo = !isTourneyFinished && tourney ? permissions.canUndoScore(state.currentUser?.id, tourney) : false;
            const isAssignedRef = permissions.isAssignedMatchReferee(state.currentUser, selectedMatch, tourney);
            const isCompleted = selectedMatch.status === MatchStatus.COMPLETED;
            const canRefEdit = isAssignedRef && !isTourneyFinished;

            const isPlayable = tourney ? isMatchPlayable(selectedMatch, tourney) : true;
            const lockedReason = tourney ? getMatchLockedReason(selectedMatch, tourney) : "Waiting for preceding matches";
            const activeStage = tourney?.stages?.find(s => s.id === tourney?.currentStageId);
            const actualFormat = (tourney?.format === TournamentFormat.MULTI_STAGE && activeStage) ? activeStage.format : tourney?.format;

            return (
              <MatchDetailsModal
                match={selectedMatch}
                scoreRule={scoreRule}
                onClose={() => setSelectedMatch(null)}
                onSubmit={handleMatchSubmit}
                onReset={handleMatchReset}
                isOrganizer={Boolean(isOrganizerStaff)}
                canEdit={canEdit && (isCompleted ? (canUserUndo || canRefEdit) : true)}
                currentUser={state.currentUser}
                isPlayable={isPlayable}
                lockedReason={lockedReason}
                disputes={tourney?.disputes || []}
                participants={tourney?.participants || []}
                isTeam={tourney ? (tourney.tournamentType === "TEAM" || tourney.type === "Team") : false}
                tournamentFormat={actualFormat}
                game={tourney?.game}
                tournamentId={tourney?.id}
                tournament={tourney}
                onRefreshTournament={async () => {
                  if (tourney?.id && isBackendTournament(tourney, state.currentUser)) {
                    const refreshed = await tournamentService.getTournament(tourney.id);
                    if (refreshed) {
                      handleUpdateTournament(refreshed);
                    }
                  }
                }}
                onResolveDispute={(matchId) => {
                  if (!tourney) return;
                  const updated = {
                    ...tourney,
                    disputes: (tourney.disputes || []).filter(d => d.matchId !== matchId)
                  };
                  addSystemLog(`Admin resolved match dispute for Match ID ${matchId}`);
                  handleUpdateTournament(updated);
                }}
                onReportDispute={(reason) => {
                  if (!state.currentUser) {
                    alert("You must be logged in to file a match dispute.");
                    return;
                  }
                  if (!tourney) return;
                  const userName = state.currentUser.name || state.currentUser.username || "Anonymous";
                  const newDispute = {
                    matchId: selectedMatch.id,
                    userId: state.currentUser.id,
                    userName,
                    reason,
                    timestamp: new Date().toISOString()
                  };
                  addSystemLog(`Competitor "${userName}" filed a match dispute for Match ID ${selectedMatch.id}: ${reason}`);
                  const updated = {
                    ...tourney,
                    disputes: [...(tourney.disputes || []), newDispute]
                  };
                  handleUpdateTournament(updated);
                }}
              />
            );
          })()}

          {/* Save Error notification */}
          {saveErrorNotification && (
            <div className="fixed bottom-6 left-6 z-50 max-w-md rounded-2xl border border-rose-950 bg-rose-950/95 p-4 shadow-2xl flex items-center justify-between gap-4 backdrop-blur animate-fadeIn" id="save-error-alert">
              <div className="flex items-center gap-2.5">
                <span className="flex h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
                <p className="text-xs font-semibold text-rose-200 leading-relaxed">{saveErrorNotification}</p>
              </div>
              <button
                onClick={() => setSaveErrorNotification(null)}
                className="text-[10px] font-mono text-rose-300 hover:text-white uppercase font-bold shrink-0 cursor-pointer"
                type="button"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Multi-Tab Sync toast alert */}
          {tabSyncNotification && (
            <div className="fixed bottom-6 right-6 z-50 max-w-sm rounded-2xl border border-blue-900 bg-blue-950/95 p-4 shadow-2xl animate-bounce flex items-center justify-between gap-4 backdrop-blur" id="multi-tab-sync-alert">
              <div className="flex items-center gap-2">
                <span className="flex h-2 w-2 rounded-full bg-blue-400 animate-pulse" />
                <p className="text-xs font-semibold text-slate-200">{tabSyncNotification}</p>
              </div>
              <button
                onClick={() => setTabSyncNotification(null)}
                className="text-[10px] font-mono text-slate-400 hover:text-white uppercase font-bold"
                type="button"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Real-time sync notification toast */}
          {remoteNotification && (
            <div className="fixed bottom-6 right-6 z-50 max-w-sm rounded-2xl border border-emerald-900 bg-emerald-950/95 p-4 shadow-2xl animate-bounce flex items-center justify-between gap-4 backdrop-blur" id="real-time-sync-alert">
              <div className="flex items-center gap-2">
                <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <p className="text-xs font-semibold text-slate-200">{remoteNotification}</p>
              </div>
              <button
                onClick={() => setRemoteNotification(null)}
                className="text-[10px] font-mono text-emerald-400 hover:text-white uppercase font-bold"
                type="button"
              >
                Dismiss
              </button>
            </div>
          )}
        </main>

        {showTestDashboard && (
          <TestRunnerDashboard onClose={() => setShowTestDashboard(false)} />
        )}

        {showSimulationViewer && (
          <SimulationViewer onClose={() => setShowSimulationViewer(false)} />
        )}

        {viewingProfileId && viewingProfileType && (
          <ProfileModal
            id={viewingProfileId}
            type={viewingProfileType}
            nameFallback={viewingProfileNameFallback || undefined}
            state={state}
            onClose={() => {
              setViewingProfileId(null);
              setViewingProfileType(null);
              setViewingProfileNameFallback(null);
              setViewingProfileMatchContext(null);
            }}
            matchContext={viewingProfileMatchContext}
            onMatchClick={(m) => {
              setSelectedMatch(m);
              setViewingProfileId(null);
              setViewingProfileType(null);
              setViewingProfileNameFallback(null);
              setViewingProfileMatchContext(null);
            }}
            currentUser={state.currentUser}
            onUpdateUser={(updated) => {
              setState(prev => ({
                ...prev,
                currentUser: prev.currentUser?.id === updated.id ? updated : prev.currentUser,
                users: prev.users.some(u => u.id === updated.id)
                  ? prev.users.map(u => u.id === updated.id ? updated : u)
                  : [...prev.users, updated]
              }));
            }}
            onUpdateTeam={(updated) => {
              setState(prev => ({
                ...prev,
                teams: prev.teams.map(t => t.id === updated.id ? updated : t)
              }));
            }}
            onViewProfile={handleViewProfile}
            onSelectTournament={(tourneyId) => {
              const tourney = state.tournaments.find(
                (t) => t.id === tourneyId || t.slug === tourneyId
              );
              if (tourney) {
                handleSelectTournament(tourney);
              } else {
                setSelectedTournamentId(tourneyId);
                setIsSpectatorMode(!state.currentUser);
              }
            }}
          />
        )}

        {/* Referee Invitation Onboarding Modal */}
        <RefereeOnboardingModal
          isOpen={showRefereeOnboardingModal}
          onClose={() => setShowRefereeOnboardingModal(false)}
          currentUser={state.currentUser}
          initialCodeOrToken={refereeInviteCode}
          onLoginRequired={() => {
            setShowLogin(true);
            setLoginMode("login");
          }}
          onAccepted={async (res) => {
            setShowRefereeOnboardingModal(false);
            if (res?.invitation?.tournamentId || res?.tournamentId) {
              const tid = res.invitation?.tournamentId || res.tournamentId;
              await fetchTournamentByIdOrSlugRef.current(tid);
              setSelectedTournamentId(tid);
              setIsTournamentViewActive(true);
              setShowPublicHub(false);
            }
          }}
        />

        {/* Mobile Bottom Tab Bar */}
        <MobileBottomNav
          currentUser={state.currentUser}
          activePerspective={activePerspective}
          activeTab={activeTab}
          setActiveTab={handleMainNavigation}
          setPerspective={handleSwitchPerspective}
          hasOfficialRole={roleCapabilities.canUseOfficial}
          unreadNotificationsCount={unreadCount}
          checkUnsavedChanges={checkUnsavedChanges}
        />

        {/* Unsaved Changes Prevention Modal Overlay */}
        {unsavedChangesTarget && (
          <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-fadeIn" id="unsaved-changes-dialog">
            <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl max-w-sm w-full space-y-4 shadow-2xl text-left">
              <div className="flex items-center gap-3 text-amber-500">
                <span className="p-2 rounded-xl bg-amber-500/10">
                  <span className="block h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                </span>
                <h3 className="text-sm font-extrabold text-slate-100 uppercase tracking-wider font-mono">Unsaved Changes</h3>
              </div>
              <p className="text-xs text-slate-400 font-sans leading-relaxed">
                You have unsaved changes in your active editing flow. Moving away will discard these modifications permanently.
              </p>
              <div className="flex items-center gap-3 pt-2">
                <button
                  onClick={() => {
                    (window as any).bcHasUnsavedChanges = false;
                    const target = unsavedChangesTarget;
                    setUnsavedChangesTarget(null);
                    target();
                  }}
                  className="flex-1 py-2.5 px-3 bg-amber-700 hover:bg-amber-800 text-white rounded-xl text-xs font-bold transition cursor-pointer text-center"
                  id="btn-discard-changes"
                >
                  Discard Changes
                </button>
                <button
                  onClick={() => {
                    setUnsavedChangesTarget(null);
                  }}
                  className="flex-1 py-2.5 px-3 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold border border-slate-700 transition cursor-pointer text-center"
                  id="btn-continue-editing"
                >
                  Continue Editing
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Floating Live Toast Notifications Container */}
        <div className="fixed top-4 left-4 right-4 md:top-6 md:right-6 md:left-auto md:mx-0 z-[100] flex flex-col gap-3 max-w-sm w-full pointer-events-none" id="live-toast-container">
          <AnimatePresence>
            {toasts.map(toast => {
              const { id, notification } = toast;
              const titleLower = (notification.title || "").toLowerCase();
              const messageLower = (notification.message || "").toLowerCase();
              const isCelebration = 
                (notification.category as string) === "Champion" || 
                (notification.category as string) === "Qualification" || 
                titleLower.includes("winner") || 
                titleLower.includes("champion") || 
                titleLower.includes("qualified") || 
                titleLower.includes("congratulations") ||
                messageLower.includes("congratulations");

              const getCategoryAccent = () => {
                switch (notification.category as string) {
                  case 'Registration': return { icon: <ClipboardList className="h-4 w-4" />, color: "text-sky-400 border-sky-500/20 bg-sky-500/5" };
                  case 'Check-in': return { icon: <UserCheck className="h-4 w-4" />, color: "text-teal-400 border-teal-500/20 bg-teal-500/5" };
                  case 'Tournament': return { icon: <Trophy className="h-4 w-4" />, color: "text-amber-400 border-amber-500/20 bg-amber-500/5" };
                  case 'Bracket': return { icon: <GitFork className="h-4 w-4" />, color: "text-purple-400 border-purple-500/20 bg-purple-500/5" };
                  case 'Match': return { icon: <Gamepad2 className="h-4 w-4" />, color: "text-emerald-400 border-emerald-500/20 bg-emerald-500/5" };
                  case 'Result': return { icon: <Award className="h-4 w-4" />, color: "text-indigo-400 border-indigo-500/20 bg-indigo-500/5" };
                  case 'Dispute': return { icon: <ShieldAlert className="h-4 w-4" />, color: "text-rose-400 border-rose-500/20 bg-rose-500/5" };
                  case 'System': return { icon: <Cpu className="h-4 w-4" />, color: "text-slate-400 border-slate-500/20 bg-slate-500/5" };
                  case 'Announcement': return { icon: <Megaphone className="h-4 w-4" />, color: "text-orange-400 border-orange-500/20 bg-orange-500/5" };
                  default: return { icon: <Bell className="h-4 w-4" />, color: "text-indigo-400 border-indigo-500/20 bg-indigo-500/5" };
                }
              };

              const accent = getCategoryAccent();

              return (
                <motion.div
                  key={id}
                  layout
                  initial={{ opacity: 0, y: -20, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.9 }}
                  transition={{ duration: 0.25, type: "spring", stiffness: 350, damping: 25 }}
                  onClick={() => {
                    setActiveTab("notifications");
                    setToasts(prev => prev.filter(t => t.id !== id));
                  }}
                  className={`pointer-events-auto cursor-pointer p-4 rounded-2xl border shadow-2xl flex items-start gap-3.5 transition-all duration-300 max-w-sm w-full relative overflow-hidden group select-none ${
                    isCelebration
                      ? "bg-gradient-to-r from-amber-950/95 via-slate-900/95 to-amber-950/90 border-amber-500/40 shadow-amber-950/20"
                      : notification.priority === "CRITICAL"
                        ? "bg-slate-900/95 border-rose-500/40 shadow-rose-950/10"
                        : "bg-slate-900/95 border-slate-800 hover:border-slate-700 shadow-indigo-950/15"
                  }`}
                >
                  {isCelebration && (
                    <div className="absolute top-0 right-0 w-16 h-16 bg-amber-500/10 rounded-full blur-xl pointer-events-none group-hover:scale-125 transition-transform" />
                  )}

                  <div className={`p-2 rounded-xl shrink-0 ${
                    isCelebration 
                      ? "bg-amber-500/15 border border-amber-500/30 text-amber-400" 
                      : accent.color
                  }`}>
                    {isCelebration ? <Crown className="h-4 w-4 text-amber-400 animate-pulse" /> : accent.icon}
                  </div>

                  <div className="flex-1 min-w-0 pr-4">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className={`text-xs font-black tracking-tight ${isCelebration ? "text-amber-300" : "text-slate-100"}`}>
                        {notification.title}
                      </p>
                      {notification.priority === "CRITICAL" && (
                        <span className="px-1.5 py-0.2 rounded bg-rose-500/20 border border-rose-500/35 text-[8px] font-bold text-rose-400 uppercase tracking-wider font-mono">
                          Alert
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-1 font-sans leading-relaxed truncate-2-lines">
                      {notification.message}
                    </p>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setToasts(prev => prev.filter(t => t.id !== id));
                    }}
                    className="p-1 rounded-lg hover:bg-slate-800 text-slate-500 hover:text-slate-300 transition cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="h-3 w-3" />
                  </button>

                  <ToastAutoDismiss id={id} onDismiss={(dismissId) => {
                    setToasts(prev => prev.filter(t => t.id !== dismissId));
                  }} />
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </div>
    </DiagnosticErrorBoundary>
  );
}
