/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { motion } from "motion/react";
import { UserRole, UserProfile } from "../types";
import { BRAND_CONFIG } from "../config/brandConfig";
import { FEATURE_FLAGS } from "../utils/featureFlags";
import { SHOWCASE_MODE } from "../config/showcase";
import { 
  Trophy, 
  Compass, 
  Shield, 
  Activity, 
  Sparkles, 
  User, 
  LogOut, 
  Code, 
  Laptop,
  CheckCircle2,
  List,
  PlusCircle,
  FileText,
  Sliders,
  TrendingUp,
  Gamepad2,
  Users,
  ShieldAlert,
  Bell,
  Crown,
  Search,
  Menu,
  X,
  Calendar
} from "lucide-react";

interface HeaderProps {
  currentUser: UserProfile | null;
  activePerspective: 'guest' | 'player' | 'organizer' | 'developer' | 'official';
  setPerspective: (persp: 'player' | 'organizer' | 'developer' | 'official') => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onLogout: () => void;
  onLoginClick: (mode: "login" | "signup") => void;
  onViewProfile?: (id: string, type: 'player' | 'team' | 'organizer', nameFallback?: string) => void;
  devModeEnabled?: boolean;
  selectedTournamentName?: string | null;
  unreadNotificationsCount?: number;
  onLogoClick?: () => void;
  onExploreShowcase?: () => void;
  hasOfficialRole?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  currentUser,
  activePerspective,
  setPerspective,
  activeTab,
  setActiveTab,
  onLogout,
  onLoginClick,
  onViewProfile,
  devModeEnabled = false,
  selectedTournamentName,
  unreadNotificationsCount = 0,
  onLogoClick,
  onExploreShowcase,
  hasOfficialRole = false
}) => {
  // Clean the user's name if it is default
  const displayName = currentUser && currentUser.name === "Organizer Root Account" ? "Organizer" : currentUser?.name;
  const [showMoreMenu, setShowMoreMenu] = React.useState(false);
  const [showGuestMobileMenu, setShowGuestMobileMenu] = React.useState(false);

  React.useEffect(() => {
    setShowMoreMenu(false);
    setShowGuestMobileMenu(false);
  }, [activePerspective, activeTab]);

  const navigateGuestSection = React.useCallback((sectionId?: string, focusSearch?: boolean) => {
    const stayOnBrowse = focusSearch && activeTab === "browse";
    if (!stayOnBrowse) {
      setActiveTab("home");
    }
    setShowGuestMobileMenu(false);
    window.requestAnimationFrame(() => {
      if (!sectionId) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }
      if (focusSearch) {
        const input = document.getElementById("hero-quick-search") as HTMLInputElement | null;
        if (input) {
          input.focus({ preventScroll: true });
        }
      }
    });
  }, [setActiveTab, activeTab]);

  const roleStringsUpper = React.useMemo(() => {
    if (!currentUser) return new Set<string>();
    return new Set<string>([
      String(currentUser.role || "").toUpperCase(),
      ...(Array.isArray(currentUser.platformRoles)
        ? currentUser.platformRoles.map((r) => String(r).toUpperCase())
        : []),
    ]);
  }, [currentUser]);

  const isRestrictedPlayerAccount = currentUser?.email?.toLowerCase() === "abcd@gmail.com";
  const hasOrganizerAccess = Boolean(
    currentUser &&
      !isRestrictedPlayerAccount &&
      (roleStringsUpper.has("ORGANIZER") ||
        roleStringsUpper.has("DEVELOPER") ||
        Boolean(currentUser.organizerProfileId))
  );
  const hasOfficialAccess = Boolean(
    currentUser &&
      !isRestrictedPlayerAccount &&
      (hasOfficialRole ||
        roleStringsUpper.has("OFFICIAL") ||
        roleStringsUpper.has("REFEREE") ||
        currentUser.currentRole === "Match Official" ||
        activePerspective === "official")
  );

  // Pulse effect for new notifications only (not continuous)
  const [shouldPulse, setShouldPulse] = React.useState(false);
  const prevCountRef = React.useRef(unreadNotificationsCount);

  React.useEffect(() => {
    if (unreadNotificationsCount > prevCountRef.current) {
      setShouldPulse(true);
      const timer = setTimeout(() => setShouldPulse(false), 2000); // pulse for 2 seconds
      return () => clearTimeout(timer);
    }
    prevCountRef.current = unreadNotificationsCount;
  }, [unreadNotificationsCount]);

  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-800 bg-slate-900/95 backdrop-blur-md px-3 sm:px-5 lg:px-6 py-2" id="bracket-champ-header">
      <div className={`mx-auto flex items-center justify-between gap-2 lg:gap-4 ${(activePerspective === 'organizer' || activePerspective === 'guest' || activePerspective === 'player' || selectedTournamentName) ? "w-full" : "max-w-7xl"}`}>
        
        {/* Left Side: Branding & Brand Name */}
        <a 
          href="/"
          className="flex items-center gap-2 sm:gap-2.5 cursor-pointer group min-h-[44px] md:min-h-0 py-1.5 px-2 sm:px-2.5 -ml-2 sm:-ml-2.5 rounded-xl hover:bg-slate-800/40 active:scale-95 transition-all duration-200 select-none shrink-0" 
          onClick={(e) => {
            if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
              e.preventDefault();
              if (onLogoClick) {
                onLogoClick();
              } else {
                if (activePerspective === 'developer') {
                  setActiveTab("developer-tools");
                } else if (activePerspective === 'organizer') {
                  setActiveTab("dashboard");
                } else if (activePerspective === 'player') {
                  setActiveTab("home");
                } else if (activePerspective === 'official') {
                  setActiveTab("assigned-fixtures");
                } else {
                  setActiveTab("home");
                }
              }
            }
          }}
          id="header-branding"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-700 to-indigo-700 font-black text-white text-base italic shadow-md group-hover:scale-105 transition-transform" id="bc-logo-frame">
            {BRAND_CONFIG.logoText}
          </div>
          <div>
            <h1 className="text-sm font-black tracking-tight text-white font-sans flex items-center gap-1.5">
              <span>{BRAND_CONFIG.appName}</span>
              {activePerspective === 'developer' && (
                <span className="text-[9px] font-mono font-extrabold bg-amber-500/10 text-amber-400 border border-amber-500/20 px-1.5 py-0.5 rounded tracking-widest uppercase">
                  Dev Mode
                </span>
              )}
              {activePerspective === 'official' && (
                <span className="text-[9px] font-mono font-extrabold bg-amber-500/15 text-amber-400 border border-amber-500/30 px-1.5 py-0.5 rounded tracking-widest uppercase animate-pulse">
                  Referee Workspace
                </span>
              )}
            </h1>
          </div>
        </a>

        {/* Center: Navigation Links depending on Active Role / Perspective */}
        <nav className="hidden md:flex items-center gap-0.5 lg:gap-1 py-1 min-w-0" id="header-navigation-tabs">
          {activePerspective === 'guest' && (
            <>
              <button
                type="button"
                onClick={() => navigateGuestSection()}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === "home"
                    ? "text-white bg-slate-800/70"
                    : "text-slate-400 hover:text-white"
                }`}
                id="nav-guest-home"
              >
                Explore
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("browse");
                  setShowGuestMobileMenu(false);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === "browse"
                    ? "text-white bg-slate-800/70"
                    : "text-slate-400 hover:text-white"
                }`}
                id="nav-guest-tournaments"
              >
                Tournaments
              </button>
              <button
                type="button"
                onClick={() => navigateGuestSection("hub-featured-section")}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
                id="nav-guest-featured"
              >
                Featured
              </button>
              <button
                type="button"
                onClick={() => navigateGuestSection("hub-planner-strip")}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
                id="nav-guest-planner"
              >
                Planner
              </button>
            </>
          )}

          {activePerspective === 'player' && (
            <>
              {/* Core Player navigation items (Visible across tablet md and desktop lg+) */}
              <button
                onClick={() => setActiveTab("home")}
                className={`px-2 lg:px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 lg:gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === "home" || activeTab === "my-dashboard"
                    ? "bg-orange-500/10 text-orange-500 border border-orange-500/20"
                    : "text-slate-400 hover:text-white border border-transparent"
                }`}
                id="nav-player-home"
              >
                <Trophy className="h-3.5 w-3.5 hidden lg:block" />
                <span>Home</span>
              </button>
              <button
                onClick={() => setActiveTab("browse")}
                className={`px-2 lg:px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 lg:gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === "browse"
                    ? "bg-orange-500/10 text-orange-500 border border-orange-500/20"
                    : "text-slate-400 hover:text-white border border-transparent"
                }`}
                id="nav-player-browse"
              >
                <Compass className="h-3.5 w-3.5 hidden lg:block" />
                <span>Browse</span>
              </button>
              <button
                onClick={() => setActiveTab("my-matches")}
                className={`px-2 lg:px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 lg:gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === "my-matches"
                    ? "bg-orange-500/10 text-orange-500 border border-orange-500/20"
                    : "text-slate-400 hover:text-white border border-transparent"
                }`}
                id="nav-player-mymatches"
              >
                <Gamepad2 className="h-3.5 w-3.5 hidden lg:block" />
                <span>Matches</span>
              </button>
              <button
                onClick={() => setActiveTab("my-teams")}
                className={`px-2 lg:px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 lg:gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === "my-teams"
                    ? "bg-orange-500/10 text-orange-500 border border-orange-500/20"
                    : "text-slate-400 hover:text-white border border-transparent"
                }`}
                id="nav-player-myteams"
              >
                <Users className="h-3.5 w-3.5 hidden lg:block" />
                <span>Teams</span>
              </button>
              <button
                onClick={() => setActiveTab("my-registrations")}
                className={`px-2 lg:px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 lg:gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === "my-registrations"
                    ? "bg-orange-500/10 text-orange-500 border border-orange-500/20"
                    : "text-slate-400 hover:text-white border border-transparent"
                }`}
                id="nav-player-myregistrations"
              >
                <List className="h-3.5 w-3.5 hidden lg:block" />
                <span>Registrations</span>
              </button>
            </>
          )}

          {activePerspective === 'organizer' && (
            <>
              {/* Distinct Organizer sections: Overview, My Tournaments, Create, Analytics */}
              <button
                onClick={() => setActiveTab("dashboard")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  activeTab === "dashboard"
                    ? "bg-orange-500/10 text-orange-500 border border-orange-500/20"
                    : "text-slate-400 hover:text-white border border-transparent"
                }`}
                id="nav-org-dashboard"
              >
                <Trophy className="h-3.5 w-3.5" />
                <span>Overview</span>
              </button>
              <button
                onClick={() => setActiveTab("my-tournaments")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  activeTab === "my-tournaments"
                    ? "bg-orange-500/10 text-orange-500 border border-orange-500/20"
                    : "text-slate-400 hover:text-white border border-transparent"
                }`}
                id="nav-org-mytournaments"
              >
                <List className="h-3.5 w-3.5" />
                <span>My Tournaments</span>
              </button>
              <button
                onClick={() => setActiveTab("create-tournament")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  activeTab === "create-tournament"
                    ? "bg-orange-500/10 text-orange-500 border border-orange-500/20"
                    : "text-slate-400 hover:text-white border border-transparent"
                }`}
                id="nav-org-createtourney"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                <span>Create</span>
              </button>

              {/* Analytics (Visible on lg+, inside More on md) */}
              <button
                onClick={() => setActiveTab("analytics")}
                className={`hidden lg:flex px-3 py-1.5 rounded-xl text-xs font-bold transition items-center gap-1.5 shrink-0 cursor-pointer ${
                  activeTab === "analytics"
                    ? "bg-orange-500/10 text-orange-500 border border-orange-500/20"
                    : "text-slate-400 hover:text-white border border-transparent"
                }`}
                id="nav-org-analytics"
              >
                <TrendingUp className="h-3.5 w-3.5" />
                <span>Analytics</span>
              </button>

              {/* "More" dropdown for Organizer on md viewports */}
              <div className="relative lg:hidden">
                <button
                  onClick={() => setShowMoreMenu(!showMoreMenu)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer ${
                    ["analytics"].includes(activeTab)
                      ? "bg-orange-500/10 text-orange-500 border border-orange-500/20"
                      : "text-slate-400 hover:text-white border border-transparent"
                  }`}
                  id="nav-org-more"
                >
                  <span>More</span>
                  <span className="text-[10px]">▼</span>
                </button>

                {showMoreMenu && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setShowMoreMenu(false)} />
                    <div className="absolute left-0 mt-2 w-48 rounded-xl bg-slate-900 border border-slate-800 shadow-xl py-1.5 z-40">
                      <button
                        onClick={() => {
                          setActiveTab("analytics");
                          setShowMoreMenu(false);
                        }}
                        className={`w-full px-4 py-2 text-left text-xs font-bold transition flex items-center gap-2 ${
                          activeTab === "analytics" ? "text-orange-500 bg-orange-500/5" : "text-slate-400 hover:text-white hover:bg-slate-850"
                        }`}
                      >
                        <TrendingUp className="h-3.5 w-3.5" />
                        <span>Analytics</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </>
          )}

          {activePerspective === 'official' && (
            <>
              {/* Referee Officiating Workspace items */}
              <button
                onClick={() => setActiveTab("assigned-fixtures")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  activeTab === "assigned-fixtures"
                    ? "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                    : "text-slate-400 hover:text-white border border-transparent"
                }`}
                id="nav-off-fixtures"
              >
                <Trophy className="h-3.5 w-3.5" />
                <span>Assigned Fixtures</span>
              </button>
            </>
          )}
        </nav>

        {/* Right Side: Account Actions & Perspective Switcher */}
        <div className="flex items-center gap-2 shrink-0">
          
          {/* Active Tournament Indicator Badge (Desktop Only) */}
          {selectedTournamentName && (
            <div className="hidden lg:flex items-center gap-1.5 px-3 py-1 bg-slate-950 border border-slate-800 rounded-full text-[10px] mr-1" id="current-tournament-badge">
              <span className="text-slate-500 font-mono uppercase tracking-wider text-[8px] font-bold">Current Arena:</span>
              <span className="text-slate-200 font-semibold truncate max-w-[120px]">{selectedTournamentName}</span>
            </div>
          )}

          {currentUser ? (
            (() => {
              const hasMobileNavAccountControls =
                activePerspective === 'player' || activePerspective === 'organizer';
              const showMobilePerspectiveSwitcher = hasOrganizerAccess || hasOfficialAccess;

              return (
                <div className="flex items-center gap-1.5 sm:gap-2 text-xs">
                  {/* Perspective Switcher (Kept accessible on narrow mobile screens below 640px) */}
                  <div
                    className={`${
                      showMobilePerspectiveSwitcher ? "flex" : "hidden sm:flex"
                    } items-center min-h-[44px] md:min-h-0 bg-slate-950/60 p-0.5 rounded-xl border border-slate-800 text-[10px] font-mono mr-0.5 sm:mr-1`}
                  >
                    <button
                      type="button"
                      onClick={() => setPerspective('player')}
                      className={`min-h-[40px] md:min-h-0 px-2 lg:px-2.5 py-1 rounded-lg transition font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                        activePerspective === 'player'
                          ? 'bg-blue-700 text-white shadow-sm'
                          : 'text-slate-400 hover:text-white'
                      }`}
                      title="Switch to Competitor / Player Home"
                      id="perspective-switch-player"
                    >
                      <User className="h-3 w-3 hidden lg:block" />
                      <span>Player</span>
                    </button>
                    {hasOrganizerAccess && (
                      <button
                        type="button"
                        onClick={() => setPerspective('organizer')}
                        className={`min-h-[40px] md:min-h-0 px-2 lg:px-2.5 py-1 rounded-lg transition font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                          activePerspective === 'organizer'
                            ? 'bg-orange-700 text-white shadow-sm'
                            : 'text-slate-400 hover:text-white'
                        }`}
                        title="Switch to Tournament Organizer Hub"
                        id="perspective-switch-organizer"
                      >
                        <ShieldAlert className="h-3 w-3 hidden lg:block" />
                        <span>Organizer</span>
                      </button>
                    )}
                    {hasOfficialAccess && (
                      <button
                        type="button"
                        onClick={() => setPerspective('official')}
                        className={`min-h-[40px] md:min-h-0 px-2 lg:px-2.5 py-1 rounded-lg transition font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                          activePerspective === 'official'
                            ? 'bg-amber-500 text-slate-950 shadow-sm'
                            : 'text-slate-400 hover:text-white'
                        }`}
                        title="Switch to Referee Fixtures Workspace"
                        id="perspective-switch-official"
                      >
                        <Trophy className="h-3 w-3 hidden lg:block" />
                        <span>Referee</span>
                      </button>
                    )}
                  </div>

                  {/* Notifications Icon Button (Hidden on mobile when available in MobileBottomNav) */}
                  <button
                    onClick={() => setActiveTab("notifications")}
                    className={`${
                      hasMobileNavAccountControls ? "hidden md:inline-flex" : "inline-flex min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0"
                    } items-center justify-center p-2 rounded-xl transition relative border cursor-pointer ${
                      activeTab === "notifications"
                        ? "bg-orange-500/10 text-orange-500 border-orange-500/20"
                        : "bg-slate-950/45 text-slate-400 border-slate-800 hover:text-slate-200 hover:bg-slate-850"
                    } ${shouldPulse ? "animate-pulse ring-2 ring-indigo-500/40 border-indigo-500/30 scale-105" : ""}`}
                    title="Notifications"
                    aria-label="Notifications"
                    id="header-btn-notifications"
                  >
                    <Bell className={`h-4 w-4 transition-transform duration-300 ${shouldPulse ? "rotate-12 scale-110 text-indigo-400" : ""}`} />
                    {unreadNotificationsCount > 0 && (
                      <motion.span
                        key={unreadNotificationsCount}
                        initial={{ scale: 0.6, opacity: 0 }}
                        animate={{ scale: [1, 1.35, 1], opacity: 1 }}
                        transition={{ duration: 0.35, type: "tween", ease: "easeOut" }}
                        className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-700 px-1 text-[9px] font-bold text-white font-mono"
                      >
                        {unreadNotificationsCount}
                      </motion.span>
                    )}
                  </button>

                  {/* Settings Icon Button (Hidden on mobile when available in MobileBottomNav) */}
                  <button
                    onClick={() => setActiveTab("settings")}
                    className={`${
                      hasMobileNavAccountControls ? "hidden md:inline-flex" : "inline-flex min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0"
                    } items-center justify-center p-2 rounded-xl transition border cursor-pointer ${
                      activeTab === "settings"
                        ? "bg-orange-500/10 text-orange-500 border-orange-500/20"
                        : "bg-slate-950/45 text-slate-400 border-slate-800 hover:text-slate-200 hover:bg-slate-850"
                    }`}
                    title="Settings"
                    aria-label="Settings"
                    id="header-btn-settings"
                  >
                    <Sliders className="h-4 w-4" />
                  </button>

                  {/* User / Profile Widget (Hidden on mobile when available in MobileBottomNav) */}
                  <button
                    type="button"
                    className={`${
                      hasMobileNavAccountControls ? "hidden md:flex" : "flex min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0"
                    } items-center justify-center gap-2 p-1.5 rounded-xl border transition cursor-pointer select-none ${
                      activeTab === "profile"
                        ? "bg-orange-500/10 text-orange-500 border-orange-500/20"
                        : "bg-slate-950/45 text-slate-200 border-slate-800 hover:text-white hover:bg-slate-850"
                    }`}
                    onClick={() => setActiveTab("profile")}
                    title="View Profile"
                    aria-label="View Profile"
                    id="header-profile-widget"
                  >
                    <img
                      src={currentUser.avatarUrl || `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(currentUser.name)}`}
                      alt="Profile"
                      className="h-6 w-6 rounded-full border border-slate-800 bg-slate-900 shrink-0"
                      referrerPolicy="no-referrer"
                    />
                    <span className="hidden lg:inline font-bold text-slate-200 max-w-[100px] truncate">
                      {displayName}
                    </span>
                  </button>

                  {/* Logout Button */}
                  <button
                    onClick={onLogout}
                    className="min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0 flex items-center justify-center p-2 text-slate-400 hover:text-red-400 hover:bg-red-500/10 border border-slate-800 hover:border-red-500/20 bg-slate-950/45 rounded-xl transition cursor-pointer"
                    id="btn-logout"
                    title="Log out of application"
                    aria-label="Log out of application"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                </div>
              );
            })()
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigateGuestSection("hub-discovery-bar", true)}
                className="hidden sm:inline-flex p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70 transition cursor-pointer shrink-0"
                title="Search tournaments"
                aria-label="Search tournaments"
                id="header-btn-search"
              >
                <Search className="h-4 w-4" />
              </button>
              <div className="hidden sm:block h-4 w-px bg-slate-800 mx-0.5" aria-hidden="true" />
              {SHOWCASE_MODE && onExploreShowcase && (
                <button
                  type="button"
                  onClick={onExploreShowcase}
                  className="hidden lg:inline-flex px-3 py-1.5 text-slate-300 hover:text-white hover:bg-slate-800/70 border border-slate-800 text-xs font-semibold rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer items-center gap-1.5"
                  id="header-btn-explore-showcase"
                >
                  <Sparkles className="h-3.5 w-3.5 text-blue-400" />
                  <span>Showcase</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onLoginClick("login")}
                className="px-3 py-1.5 hover:bg-slate-800/70 text-slate-300 hover:text-white text-xs font-semibold rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer"
                id="header-btn-signin"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => onLoginClick("signup")}
                className="px-3.5 py-1.5 bg-blue-700 hover:bg-blue-800 text-xs font-bold text-white rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer"
                id="header-btn-register"
              >
                Register
              </button>
              <button
                type="button"
                onClick={() => setShowGuestMobileMenu((prev) => !prev)}
                className="md:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/70 border border-slate-800 transition cursor-pointer"
                aria-label="Toggle navigation menu"
                aria-expanded={showGuestMobileMenu}
                id="header-guest-mobile-toggle"
              >
                {showGuestMobileMenu ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Guest Navigation Drawer */}
      {!currentUser && activePerspective === 'guest' && showGuestMobileMenu && (
        <div className="md:hidden border-t border-slate-800 mt-2 pt-3 pb-2 px-1 space-y-1">
          <button
            type="button"
            onClick={() => navigateGuestSection()}
            className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-200 hover:bg-slate-800/70 rounded-lg flex items-center gap-2 cursor-pointer"
          >
            <Compass className="h-3.5 w-3.5 text-blue-400" />
            <span>Explore</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("browse");
              setShowGuestMobileMenu(false);
            }}
            className={`w-full px-3 py-2 text-left text-xs font-semibold rounded-lg flex items-center gap-2 cursor-pointer ${
              activeTab === "browse"
                ? "text-white bg-slate-800/70"
                : "text-slate-300 hover:bg-slate-800/70"
            }`}
          >
            <Trophy className="h-3.5 w-3.5 text-slate-400" />
            <span>Tournaments</span>
          </button>
          <button
            type="button"
            onClick={() => navigateGuestSection("hub-featured-section")}
            className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-300 hover:bg-slate-800/70 rounded-lg flex items-center gap-2 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-slate-400" />
            <span>Featured</span>
          </button>
          <button
            type="button"
            onClick={() => navigateGuestSection("hub-planner-strip")}
            className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-300 hover:bg-slate-800/70 rounded-lg flex items-center gap-2 cursor-pointer"
          >
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            <span>Tournament Planner</span>
          </button>
          {SHOWCASE_MODE && onExploreShowcase && (
            <button
              type="button"
              onClick={() => {
                setShowGuestMobileMenu(false);
                onExploreShowcase();
              }}
              className="w-full px-3 py-2 text-left text-xs font-semibold text-blue-400 hover:bg-slate-800/70 rounded-lg flex items-center gap-2 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Interactive Showcase</span>
            </button>
          )}
        </div>
      )}
    </header>
  );
};
