import React from "react";
import { UserProfile } from "../types";
import { 
  Home, 
  Compass, 
  Gamepad2, 
  User, 
  LayoutGrid, 
  PlusCircle, 
  Trophy, 
  Code, 
  Activity, 
  CheckCircle2, 
  Sliders,
  Sparkles,
  Users,
  List,
  MoreHorizontal,
  TrendingUp
} from "lucide-react";

interface MobileBottomNavProps {
  currentUser: UserProfile | null;
  activePerspective: 'guest' | 'player' | 'organizer' | 'developer' | 'official';
  activeTab: string;
  setActiveTab: (tab: string) => void;
  setPerspective?: (persp: 'player' | 'organizer' | 'developer' | 'official') => void;
  hasOfficialRole?: boolean;
  unreadNotificationsCount?: number;
  checkUnsavedChanges: (action: () => void) => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentUser,
  activePerspective,
  activeTab,
  setActiveTab,
  setPerspective,
  hasOfficialRole = false,
  unreadNotificationsCount = 0,
  checkUnsavedChanges,
}) => {
  const [showMoreMobile, setShowMoreMobile] = React.useState(false);

  React.useEffect(() => {
    setShowMoreMobile(false);
  }, [activePerspective, activeTab]);

  if (!currentUser) return null;

  const roleStringsUpper = new Set<string>([
    String(currentUser.role || "").toUpperCase(),
    ...(Array.isArray(currentUser.platformRoles)
      ? currentUser.platformRoles.map((r) => String(r).toUpperCase())
      : []),
  ]);
  const isRestrictedPlayerAccount = currentUser.email?.toLowerCase() === "abcd@gmail.com";
  const hasOrganizerAccess =
    !isRestrictedPlayerAccount &&
    (roleStringsUpper.has("ORGANIZER") ||
      roleStringsUpper.has("DEVELOPER") ||
      Boolean(currentUser.organizerProfileId));
  const hasOfficialAccess =
    !isRestrictedPlayerAccount &&
    (hasOfficialRole ||
      roleStringsUpper.has("OFFICIAL") ||
      roleStringsUpper.has("REFEREE") ||
      currentUser.currentRole === "Match Official" ||
      activePerspective === "official");

  const handleTabChange = (tab: string) => {
    setShowMoreMobile(false);
    checkUnsavedChanges(() => {
      setActiveTab(tab);
    });
  };

  const handlePerspectiveChange = (persp: 'player' | 'organizer' | 'developer' | 'official') => {
    setShowMoreMobile(false);
    if (setPerspective) {
      setPerspective(persp);
    }
  };

  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-slate-900 border-t border-slate-800 pb-safe shadow-lg" id="mobile-bottom-navigation">
      
      {/* Mobile "More" Drawer Overlay */}
      {showMoreMobile && (
        <>
          <div className="fixed inset-0 z-30 bg-slate-950/80 backdrop-blur-sm" onClick={() => setShowMoreMobile(false)} />
          <div className="absolute bottom-16 left-4 right-4 z-40 bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-4 animate-in slide-in-from-bottom duration-200 space-y-4 max-h-[75vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-850">
              <h3 className="text-[10px] font-bold font-mono text-slate-400 uppercase tracking-wider">Navigation Menu</h3>
              <button 
                onClick={() => setShowMoreMobile(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-xs text-slate-400 hover:text-slate-200 font-bold px-3 py-1.5 hover:bg-slate-850 rounded-xl transition cursor-pointer"
              >
                Close
              </button>
            </div>
            
            <div className="grid grid-cols-2 gap-2">
              {activePerspective === 'player' && (
                <>
                  <button
                    onClick={() => handleTabChange("my-registrations")}
                    className={`min-h-[44px] flex items-center gap-2.5 p-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      activeTab === "my-registrations"
                        ? "bg-orange-500/10 text-orange-500 border-orange-500/20"
                        : "bg-slate-950/40 text-slate-300 border-slate-850 hover:bg-slate-800/40"
                    }`}
                    id="mobile-drawer-player-registrations"
                  >
                    <List className="h-4 w-4 shrink-0" />
                    <span>Registrations</span>
                  </button>
                  <button
                    onClick={() => handleTabChange("profile")}
                    className={`min-h-[44px] flex items-center gap-2.5 p-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      activeTab === "profile"
                        ? "bg-orange-500/10 text-orange-500 border-orange-500/20"
                        : "bg-slate-950/40 text-slate-300 border-slate-850 hover:bg-slate-800/40"
                    }`}
                    id="mobile-drawer-player-profile"
                  >
                    <User className="h-4 w-4 shrink-0" />
                    <span>Profile</span>
                  </button>
                  <button
                    onClick={() => handleTabChange("notifications")}
                    className={`min-h-[44px] flex items-center justify-between gap-2 p-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      activeTab === "notifications"
                        ? "bg-orange-500/10 text-orange-500 border-orange-500/20"
                        : "bg-slate-950/40 text-slate-300 border-slate-850 hover:bg-slate-800/40"
                    }`}
                    id="mobile-drawer-player-notifications"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Sparkles className="h-4 w-4 shrink-0" />
                      <span className="truncate">Notifications</span>
                    </span>
                    {unreadNotificationsCount > 0 && (
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-700 px-1.5 text-[10px] font-bold text-white font-mono shrink-0">
                        {unreadNotificationsCount}
                      </span>
                    )}
                  </button>
                  <button
                    onClick={() => handleTabChange("settings")}
                    className={`min-h-[44px] flex items-center gap-2.5 p-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      activeTab === "settings"
                        ? "bg-orange-500/10 text-orange-500 border-orange-500/20"
                        : "bg-slate-950/40 text-slate-300 border-slate-850 hover:bg-slate-800/40"
                    }`}
                    id="mobile-drawer-player-settings"
                  >
                    <Sliders className="h-4 w-4 shrink-0" />
                    <span>Settings</span>
                  </button>
                </>
              )}

              {activePerspective === 'organizer' && (
                <>
                  <button
                    onClick={() => handleTabChange("analytics")}
                    className={`min-h-[44px] flex items-center gap-2.5 p-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      activeTab === "analytics"
                        ? "bg-orange-500/10 text-orange-500 border-orange-500/20"
                        : "bg-slate-950/40 text-slate-300 border-slate-850 hover:bg-slate-800/40"
                    }`}
                    id="mobile-drawer-org-analytics"
                  >
                    <TrendingUp className="h-4 w-4 shrink-0" />
                    <span>Analytics</span>
                  </button>
                  <button
                    onClick={() => handleTabChange("notifications")}
                    className={`min-h-[44px] flex items-center justify-between gap-2 p-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      activeTab === "notifications"
                        ? "bg-orange-500/10 text-orange-500 border-orange-500/20"
                        : "bg-slate-950/40 text-slate-300 border-slate-850 hover:bg-slate-800/40"
                    }`}
                    id="mobile-drawer-org-notifications"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Sparkles className="h-4 w-4 shrink-0" />
                      <span className="truncate">Notifications</span>
                    </span>
                    {unreadNotificationsCount > 0 && (
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-700 px-1.5 text-[10px] font-bold text-white font-mono shrink-0">
                        {unreadNotificationsCount}
                      </span>
                    )}
                  </button>
                  <button
                    onClick={() => handleTabChange("settings")}
                    className={`min-h-[44px] flex items-center gap-2.5 p-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      activeTab === "settings"
                        ? "bg-orange-500/10 text-orange-500 border-orange-500/20"
                        : "bg-slate-950/40 text-slate-300 border-slate-850 hover:bg-slate-800/40"
                    }`}
                    id="mobile-drawer-org-settings"
                  >
                    <Sliders className="h-4 w-4 shrink-0" />
                    <span>Settings</span>
                  </button>
                </>
              )}
            </div>

            {/* Multi-role Workspace Switcher for Mobile */}
            {setPerspective && (hasOrganizerAccess || hasOfficialAccess) && (
              <div className="pt-2 border-t border-slate-850 space-y-2">
                <p className="text-[10px] font-bold font-mono text-slate-400 uppercase tracking-wider">Switch Role</p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handlePerspectiveChange('player')}
                    className={`flex-1 min-h-[44px] flex items-center justify-center py-2 px-2.5 rounded-xl text-xs font-bold transition border cursor-pointer ${
                      activePerspective === 'player'
                        ? 'bg-blue-700 text-white border-blue-500'
                        : 'bg-slate-950/50 text-slate-300 border-slate-800 hover:text-white'
                    }`}
                    id="mobile-perspective-switch-player"
                  >
                    Player
                  </button>
                  {hasOrganizerAccess && (
                    <button
                      type="button"
                      onClick={() => handlePerspectiveChange('organizer')}
                      className={`flex-1 min-h-[44px] flex items-center justify-center py-2 px-2.5 rounded-xl text-xs font-bold transition border cursor-pointer ${
                        activePerspective === 'organizer'
                          ? 'bg-orange-700 text-white border-orange-500'
                          : 'bg-slate-950/50 text-slate-300 border-slate-800 hover:text-white'
                      }`}
                      id="mobile-perspective-switch-organizer"
                    >
                      Organizer
                    </button>
                  )}
                  {hasOfficialAccess && (
                    <button
                      type="button"
                      onClick={() => handlePerspectiveChange('official')}
                      className={`flex-1 min-h-[44px] flex items-center justify-center py-2 px-2.5 rounded-xl text-xs font-bold transition border cursor-pointer ${
                        activePerspective === 'official'
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-slate-950/50 text-slate-300 border-slate-800 hover:text-white'
                      }`}
                      id="mobile-perspective-switch-official"
                    >
                      Referee
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Main Bottom Nav Bar */}
      <div className="flex items-center justify-around h-14 px-2">
        {activePerspective === 'player' && (
          <>
            <button
              onClick={() => handleTabChange("home")}
              className={`flex flex-col items-center justify-center flex-1 min-w-[44px] h-full gap-1 transition-colors duration-150 cursor-pointer ${
                activeTab === "home" || activeTab === "my-dashboard" ? "text-orange-500" : "text-slate-400 hover:text-slate-200"
              }`}
              id="mobile-nav-player-home"
            >
              <Home className="h-4 w-4" />
              <span className="text-[10px] font-bold font-sans">Home</span>
            </button>
            <button
              onClick={() => handleTabChange("browse")}
              className={`flex flex-col items-center justify-center flex-1 min-w-[44px] h-full gap-1 transition-colors duration-150 cursor-pointer ${
                activeTab === "browse" ? "text-orange-500" : "text-slate-400 hover:text-slate-200"
              }`}
              id="mobile-nav-player-browse"
            >
              <Compass className="h-4 w-4" />
              <span className="text-[10px] font-bold font-sans">Browse</span>
            </button>
            <button
              onClick={() => handleTabChange("my-matches")}
              className={`flex flex-col items-center justify-center flex-1 min-w-[44px] h-full gap-1 transition-colors duration-150 cursor-pointer ${
                activeTab === "my-matches" ? "text-orange-500" : "text-slate-400 hover:text-slate-200"
              }`}
              id="mobile-nav-player-matches"
            >
              <Gamepad2 className="h-4 w-4" />
              <span className="text-[10px] font-bold font-sans">Matches</span>
            </button>
            <button
              onClick={() => handleTabChange("my-teams")}
              className={`flex flex-col items-center justify-center flex-1 min-w-[44px] h-full gap-1 transition-colors duration-150 cursor-pointer ${
                activeTab === "my-teams" ? "text-orange-500" : "text-slate-400 hover:text-slate-200"
              }`}
              id="mobile-nav-player-teams"
            >
              <Users className="h-4 w-4" />
              <span className="text-[10px] font-bold font-sans">Teams</span>
            </button>
            <button
              onClick={() => setShowMoreMobile(!showMoreMobile)}
              className={`flex flex-col items-center justify-center flex-1 min-w-[44px] h-full gap-1 transition-colors duration-150 cursor-pointer ${
                showMoreMobile || ["my-registrations", "profile", "notifications", "settings"].includes(activeTab) 
                  ? "text-orange-500" 
                  : "text-slate-400 hover:text-slate-200"
              }`}
              id="mobile-nav-player-more"
            >
              <span className="relative">
                <MoreHorizontal className="h-4 w-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-0.5 -right-1.5 h-2 w-2 rounded-full bg-rose-500" aria-hidden="true" />
                )}
              </span>
              <span className="text-[10px] font-bold font-sans">More</span>
            </button>
          </>
        )}

        {activePerspective === 'organizer' && (
          <>
            <button
              onClick={() => handleTabChange("dashboard")}
              className={`flex flex-col items-center justify-center flex-1 min-w-[44px] h-full gap-1 transition-colors duration-150 cursor-pointer ${
                activeTab === "dashboard" ? "text-orange-500" : "text-slate-400 hover:text-slate-200"
              }`}
              id="mobile-nav-org-dashboard"
            >
              <LayoutGrid className="h-4 w-4" />
              <span className="text-[10px] font-bold font-sans">Overview</span>
            </button>
            <button
              onClick={() => handleTabChange("my-tournaments")}
              className={`flex flex-col items-center justify-center flex-1 min-w-[44px] h-full gap-1 transition-colors duration-150 cursor-pointer ${
                activeTab === "my-tournaments" ? "text-orange-500" : "text-slate-400 hover:text-slate-200"
              }`}
              id="mobile-nav-org-tournaments"
            >
              <Trophy className="h-4 w-4" />
              <span className="text-[10px] font-bold font-sans">Tournaments</span>
            </button>
            <button
              onClick={() => handleTabChange("create-tournament")}
              className={`flex flex-col items-center justify-center flex-1 min-w-[44px] h-full gap-1 transition-colors duration-150 cursor-pointer ${
                activeTab === "create-tournament" ? "text-orange-500" : "text-slate-400 hover:text-slate-200"
              }`}
              id="mobile-nav-org-create"
            >
              <PlusCircle className="h-4 w-4" />
              <span className="text-[10px] font-bold font-sans">Create</span>
            </button>
            <button
              onClick={() => handleTabChange("profile")}
              className={`flex flex-col items-center justify-center flex-1 min-w-[44px] h-full gap-1 transition-colors duration-150 cursor-pointer ${
                activeTab === "profile" ? "text-orange-500" : "text-slate-400 hover:text-slate-200"
              }`}
              id="mobile-nav-org-profile"
            >
              <User className="h-4 w-4" />
              <span className="text-[10px] font-bold font-sans">Profile</span>
            </button>
            <button
              onClick={() => setShowMoreMobile(!showMoreMobile)}
              className={`flex flex-col items-center justify-center flex-1 min-w-[44px] h-full gap-1 transition-colors duration-150 cursor-pointer ${
                showMoreMobile || ["analytics", "notifications", "settings"].includes(activeTab) 
                  ? "text-orange-500" 
                  : "text-slate-400 hover:text-slate-200"
              }`}
              id="mobile-nav-org-more"
            >
              <span className="relative">
                <MoreHorizontal className="h-4 w-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-0.5 -right-1.5 h-2 w-2 rounded-full bg-rose-500" aria-hidden="true" />
                )}
              </span>
              <span className="text-[10px] font-bold font-sans">More</span>
            </button>
          </>
        )}

        {activePerspective === 'developer' && (
          <>
            <button
              onClick={() => handleTabChange("developer-tools")}
              className={`flex flex-col items-center justify-center w-16 h-full gap-1 transition-colors duration-150 cursor-pointer ${
                activeTab === "developer-tools" ? "text-orange-500" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Code className="h-4 w-4" />
              <span className="text-[10px] font-bold font-sans">Dashboard</span>
            </button>
            <button
              onClick={() => handleTabChange("simulation")}
              className={`flex flex-col items-center justify-center w-16 h-full gap-1 transition-colors duration-150 cursor-pointer ${
                activeTab === "simulation" ? "text-orange-500" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Activity className="h-4 w-4" />
              <span className="text-[10px] font-bold font-sans">Simulator</span>
            </button>
            <button
              onClick={() => handleTabChange("diagnostics")}
              className={`flex flex-col items-center justify-center w-16 h-full gap-1 transition-colors duration-150 cursor-pointer ${
                activeTab === "diagnostics" ? "text-orange-500" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              <span className="text-[10px] font-bold font-sans">Tests</span>
            </button>
            <button
              onClick={() => handleTabChange("developer-tools")}
              className={`flex flex-col items-center justify-center w-16 h-full gap-1 transition-colors duration-150 cursor-pointer ${
                activeTab === "tools" ? "text-orange-500" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Sliders className="h-4 w-4" />
              <span className="text-[10px] font-bold font-sans">Tools</span>
            </button>
          </>
        )}

        {activePerspective === 'official' && (
          <>
            <button
              onClick={() => handleTabChange("assigned-fixtures")}
              className={`flex flex-col items-center justify-center flex-1 h-full gap-1 transition-colors duration-150 cursor-pointer ${
                activeTab === "assigned-fixtures" ? "text-amber-500 bg-amber-500/5" : "text-slate-400 hover:text-slate-200"
              }`}
              id="mobile-nav-off-fixtures"
            >
              <Trophy className="h-4 w-4 text-amber-500" />
              <span className="text-[10px] font-bold font-sans">Assigned Fixtures</span>
            </button>
            {setPerspective && (
              <button
                onClick={() => setShowMoreMobile(!showMoreMobile)}
                className={`flex flex-col items-center justify-center w-20 h-full gap-1 transition-colors duration-150 cursor-pointer ${
                  showMoreMobile ? "text-amber-400" : "text-slate-400 hover:text-slate-200"
                }`}
                id="mobile-nav-off-switch"
              >
                <MoreHorizontal className="h-4 w-4" />
                <span className="text-[10px] font-bold font-sans">Switch Role</span>
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};
