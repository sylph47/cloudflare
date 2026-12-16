/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { motion } from "motion/react";
import { Tournament, TournamentStatus, TournamentFormat, UserProfile, BracketChampState } from "../types";
import { SHOWCASE_MODE } from "../config/showcase";
import { isLocalOrDemoTournamentId, isShowcaseModeActive } from "../demo/showcaseManager";
import {
  Search,
  Compass,
  Trophy,
  Users,
  Calendar,
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  SlidersHorizontal,
  X,
  Swords,
  Gamepad2,
  Crown,
  Target,
  Activity,
  Flame,
  LayoutGrid,
  CheckCircle2,
} from "lucide-react";
import { TournamentPlanner } from "./TournamentPlanner";

interface PublicHubProps {
  tournaments: Tournament[];
  onSelectTournament: (id: string) => void;
  onBackToDashboard?: () => void;
  currentUser: UserProfile | null;
  onLoginClick?: () => void;
  state: BracketChampState;
  onViewProfile?: (id: string, type: "player" | "team") => void;
  onExploreShowcase?: () => void;
  viewMode?: "hub" | "directory";
  onNavigateToTournaments?: () => void;
  onBackToHome?: () => void;
  isShowcaseActive?: boolean;
}

interface GameTileConfig {
  label: string;
  query: string;
  accentClass: string;
  iconBgClass: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const getGameVisualMeta = (gameName: string, category?: string) => {
  const lower = gameName.toLowerCase();

  if (lower.includes("valorant") || lower.includes("counter") || lower.includes("cs2") || lower.includes("cs")) {
    return {
      bannerGradient: "from-[#3a161c] via-[#1c1a27] to-[#111216]",
      accentText: "text-rose-400",
      iconBg: "bg-rose-500/15 text-rose-400 border-rose-500/25",
      Icon: Swords,
    };
  }
  if (lower.includes("rocket") || lower.includes("apex") || lower.includes("fortnite") || lower.includes("bgmi") || lower.includes("pubg") || lower.includes("street fighter") || lower.includes("tekken")) {
    return {
      bannerGradient: "from-[#3f1f10] via-[#1f1b24] to-[#111216]",
      accentText: "text-blue-400",
      iconBg: "bg-blue-500/15 text-blue-400 border-blue-500/25",
      Icon: Flame,
    };
  }
  if (lower.includes("fifa") || lower.includes("ea fc") || lower.includes("football") || lower.includes("cricket") || lower.includes("badminton") || lower.includes("tennis") || category?.toUpperCase() === "SPORTS") {
    return {
      bannerGradient: "from-[#123328] via-[#172125] to-[#111216]",
      accentText: "text-emerald-400",
      iconBg: "bg-emerald-500/15 text-emerald-400 border-emerald-500/25",
      Icon: Activity,
    };
  }
  if (lower.includes("chess") || lower.includes("carrom") || lower.includes("poker")) {
    return {
      bannerGradient: "from-[#352b12] via-[#1e1d24] to-[#111216]",
      accentText: "text-amber-400",
      iconBg: "bg-amber-500/15 text-amber-400 border-amber-500/25",
      Icon: Crown,
    };
  }
  if (lower.includes("league") || lower.includes("dota") || lower.includes("mobile legends")) {
    return {
      bannerGradient: "from-[#1d223d] via-[#181b28] to-[#111216]",
      accentText: "text-indigo-300",
      iconBg: "bg-indigo-500/15 text-indigo-300 border-indigo-500/25",
      Icon: Target,
    };
  }

  return {
    bannerGradient: "from-[#22263a] via-[#171921] to-[#111216]",
    accentText: "text-slate-300",
    iconBg: "bg-slate-800 text-slate-300 border-slate-700",
    Icon: Gamepad2,
  };
};

const formatShortDate = (dateStr?: string) => {
  if (!dateStr) return "TBD";
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return "TBD";
  return parsed.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};

const formatCompactStructure = (t: Tournament) => {
  const mode = t.competitionMode || (t.tournamentType === "TEAM" || t.type === "Team" ? "Team" : "Solo");
  const formatShort =
    t.format === TournamentFormat.SINGLE_ELIMINATION
      ? "Single Elim"
      : t.format === TournamentFormat.DOUBLE_ELIMINATION
      ? "Double Elim"
      : t.format === TournamentFormat.GROUP_STAGE_PLAYOFFS
      ? "Groups + Playoffs"
      : t.format === TournamentFormat.BATTLE_ROYALE
      ? "Battle Royale"
      : t.format;
  return `${mode} · ${formatShort}`;
};

export function filterPublicDiscoverTournaments(
  tournaments: Tournament[],
  currentUser?: UserProfile | null,
  isShowcaseActive?: boolean
): Tournament[] {
  if (!Array.isArray(tournaments)) return [];
  const inShowcaseMode = Boolean(isShowcaseActive ?? isShowcaseModeActive(currentUser));
  if (inShowcaseMode) {
    return tournaments.filter((t) => t.isPublic === true || t.id === "t-1" || t.isMock === true);
  }
  return tournaments.filter(
    (t) =>
      t.isPublic === true &&
      (t as any).visibility !== "PRIVATE" &&
      !t.isArchived &&
      !t.isMock &&
      !isLocalOrDemoTournamentId(t.id)
  );
}

export const PublicHub: React.FC<PublicHubProps> = ({
  tournaments,
  onSelectTournament,
  onBackToDashboard,
  currentUser,
  onLoginClick,
  onExploreShowcase,
  viewMode = "hub",
  onNavigateToTournaments,
  onBackToHome,
  isShowcaseActive,
}) => {
  const [isPlannerOpen, setIsPlannerOpen] = React.useState(false);
  const [showFilters, setShowFilters] = React.useState(false);
  const [showAllFeatured, setShowAllFeatured] = React.useState(false);

  // Search & Filter States
  const [searchTerm, setSearchTerm] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<"all" | "upcoming" | "live" | "completed">("all");
  const [registrationFilter, setRegistrationFilter] = React.useState<"all" | "open" | "closed">("all");
  const [formatFilter, setFormatFilter] = React.useState<string>("all");
  const [categoryFilter, setCategoryFilter] = React.useState<string>("all");
  const [sortBy, setSortBy] = React.useState<"newest" | "oldest" | "participants" | "updated" | "alpha">("newest");

  // Incremental Load Pagination
  const defaultPageSize = viewMode === "directory" ? 24 : 8;
  const [pageSize, setPageSize] = React.useState(defaultPageSize);

  React.useEffect(() => {
    setPageSize(viewMode === "directory" ? 24 : 8);
  }, [viewMode]);

  const explorerRef = React.useRef<HTMLDivElement>(null);
  const handleBrowseTournaments = () => {
    if (viewMode === "hub" && onNavigateToTournaments) {
      onNavigateToTournaments();
      return;
    }
    explorerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleResetFilters = () => {
    setSearchTerm("");
    setStatusFilter("all");
    setRegistrationFilter("all");
    setFormatFilter("all");
    setCategoryFilter("all");
    setSortBy("newest");
    setPageSize(defaultPageSize);
  };

  const activeFilterCount = React.useMemo(() => {
    let count = 0;
    if (statusFilter !== "all") count += 1;
    if (registrationFilter !== "all") count += 1;
    if (formatFilter !== "all") count += 1;
    if (categoryFilter !== "all") count += 1;
    if (sortBy !== "newest") count += 1;
    return count;
  }, [statusFilter, registrationFilter, formatFilter, categoryFilter, sortBy]);

  // 1. Only PUBLIC real backend tournaments in normal mode; preserve seeded/demo entries only in deliberate Showcase Mode
  const publicOnlyTournaments = React.useMemo(() => {
    return filterPublicDiscoverTournaments(tournaments, currentUser, isShowcaseActive);
  }, [tournaments, currentUser, isShowcaseActive]);

  // 2. Search & Combine Filters
  const filteredAndSortedTournaments = React.useMemo(() => {
    const result = publicOnlyTournaments.filter((t) => {
      const query = searchTerm.toLowerCase().trim();
      const matchesSearch =
        !query ||
        t.name.toLowerCase().includes(query) ||
        t.organizerName.toLowerCase().includes(query) ||
        t.game.toLowerCase().includes(query);

      let matchesStatus = true;
      if (statusFilter === "upcoming") {
        matchesStatus = t.status === TournamentStatus.SETUP;
      } else if (statusFilter === "live") {
        matchesStatus = t.status === TournamentStatus.LIVE;
      } else if (statusFilter === "completed") {
        matchesStatus = t.status === TournamentStatus.COMPLETED;
      }

      let matchesRegistration = true;
      if (registrationFilter === "open") {
        matchesRegistration = t.isRegistrationOpen === true;
      } else if (registrationFilter === "closed") {
        matchesRegistration = t.isRegistrationOpen === false;
      }

      const matchesFormat = formatFilter === "all" || t.format === formatFilter;

      let matchesCategory = true;
      if (categoryFilter !== "all") {
        const cat = t.category?.toLowerCase() || "";
        if (categoryFilter === "Tabletop") {
          matchesCategory = cat.includes("tabletop") || cat.includes("board") || cat.includes("card");
        } else {
          matchesCategory = cat === categoryFilter.toLowerCase();
        }
      }

      return matchesSearch && matchesStatus && matchesRegistration && matchesFormat && matchesCategory;
    });

    result.sort((a, b) => {
      const dateA = new Date(a.startDate || 0).getTime();
      const dateB = new Date(b.startDate || 0).getTime();
      const updateA = new Date(a.updatedAt || a.startDate || 0).getTime();
      const updateB = new Date(b.updatedAt || b.startDate || 0).getTime();
      const partA = a.participants?.length || 0;
      const partB = b.participants?.length || 0;

      switch (sortBy) {
        case "oldest":
          return dateA - dateB;
        case "participants":
          return partB - partA;
        case "updated":
          return updateB - updateA;
        case "alpha":
          return a.name.localeCompare(b.name);
        case "newest":
        default:
          return dateB - dateA;
      }
    });

    return result;
  }, [publicOnlyTournaments, searchTerm, statusFilter, registrationFilter, formatFilter, categoryFilter, sortBy]);

  const paginatedTournaments = React.useMemo(() => {
    return filteredAndSortedTournaments.slice(0, pageSize);
  }, [filteredAndSortedTournaments, pageSize]);

  // 3. Featured Tournaments (prioritizing Live -> Open Registration -> Upcoming -> Completed)
  const featuredTournaments = React.useMemo(() => {
    const sorted = [...publicOnlyTournaments];
    sorted.sort((a, b) => {
      const getPriority = (t: Tournament) => {
        if (t.status === TournamentStatus.LIVE) return 1;
        if (t.status === TournamentStatus.SETUP && t.isRegistrationOpen) return 2;
        if (t.status === TournamentStatus.SETUP) return 3;
        if (t.status === TournamentStatus.COMPLETED) return 4;
        return 5;
      };

      const pA = getPriority(a);
      const pB = getPriority(b);
      if (pA !== pB) return pA - pB;

      const dateA = new Date(a.startDate || 0).getTime();
      const dateB = new Date(b.startDate || 0).getTime();
      return dateB - dateA;
    });
    return sorted;
  }, [publicOnlyTournaments]);

  const visibleFeaturedTournaments = React.useMemo(() => {
    return showAllFeatured ? featuredTournaments : featuredTournaments.slice(0, 4);
  }, [featuredTournaments, showAllFeatured]);

  // 4. Browse by Game tiles (derived from live public tournaments + flagship defaults)
  const gameTiles = React.useMemo<GameTileConfig[]>(() => {
    const counts = new Map<string, number>();
    publicOnlyTournaments.forEach((t) => {
      const name = t.game?.trim();
      if (!name) return;
      counts.set(name, (counts.get(name) || 0) + 1);
    });

    const rankedGames = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name);

    const fallbackGames = ["Valorant", "Rocket League", "Chess", "FIFA 23", "Cricket"];
    const merged: string[] = [];
    for (const g of [...rankedGames, ...fallbackGames]) {
      if (!merged.some((existing) => existing.toLowerCase() === g.toLowerCase())) {
        merged.push(g);
      }
      if (merged.length >= 5) break;
    }

    return merged.map((gameName) => {
      const meta = getGameVisualMeta(gameName);
      const shortLabel = gameName === "FIFA 23" ? "EA FC / FIFA" : gameName;
      const queryValue = gameName === "FIFA 23" ? "FIFA" : gameName;
      return {
        label: shortLabel,
        query: queryValue,
        accentClass: meta.accentText,
        iconBgClass: meta.iconBg,
        Icon: meta.Icon,
      };
    });
  }, [publicOnlyTournaments]);

  const handleSelectGameFilter = (query: string) => {
    const isAlreadySelected = searchTerm.trim().toLowerCase() === query.toLowerCase();
    setSearchTerm(isAlreadySelected ? "" : query);
    setPageSize(8);
    explorerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const renderTournamentCard = (t: Tournament) => {
    const isLive = t.status === TournamentStatus.LIVE;
    const isCompleted = t.status === TournamentStatus.COMPLETED;
    const isOpen = t.isRegistrationOpen === true && !isCompleted;
    const visual = getGameVisualMeta(t.game, t.category);
    const GameIcon = visual.Icon;

    let statusLabel = "Upcoming";
    let statusClass = "bg-slate-950/80 text-slate-200 border-slate-700/80";
    if (isLive) {
      statusLabel = "LIVE";
      statusClass = "bg-rose-700 text-white border-rose-500";
    } else if (isOpen) {
      statusLabel = "Open";
      statusClass = "bg-blue-700 text-white border-blue-500";
    } else if (isCompleted) {
      statusLabel = "Completed";
      statusClass = "bg-slate-950/85 text-slate-400 border-slate-800";
    }

    const ctaLabel = isCompleted ? "View Results" : isOpen ? "Register Now" : "View Bracket";
    const participantCount = t.participants?.length || 0;
    const capacityText = t.maxParticipants ? `${participantCount}/${t.maxParticipants}` : `${participantCount} joined`;

    return (
      <motion.article
        key={t.id}
        layout
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden hover:border-slate-700 transition-colors flex flex-col group"
      >
        {/* Atmospheric Card Banner */}
        <div className={`h-28 xl:h-32 relative p-3.5 flex flex-col justify-between overflow-hidden bg-gradient-to-br ${visual.bannerGradient}`}>
          <div className="absolute -right-4 -bottom-4 opacity-15 pointer-events-none">
            <GameIcon className="w-24 h-24 text-white" />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 via-slate-950/20 to-transparent pointer-events-none" />

          <div className="flex items-center justify-between relative z-10">
            <div className={`w-7 h-7 rounded-lg border flex items-center justify-center ${visual.iconBg}`}>
              <GameIcon className="w-3.5 h-3.5" />
            </div>
            <span className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-md border ${statusClass}`}>
              {statusLabel}
            </span>
          </div>

          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-xs font-bold tracking-wide text-white truncate">
              {t.game}
            </span>
            {t.category && (
              <span className="text-[10px] font-medium text-slate-200 uppercase tracking-wider shrink-0">
                {t.category}
              </span>
            )}
          </div>
        </div>

        {/* Card Content */}
        <div className="p-4 flex-1 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <h3 className="text-sm sm:text-[15px] font-bold text-slate-100 group-hover:text-blue-400 transition-colors leading-snug line-clamp-1">
              {t.name}
            </h3>

            <div className="space-y-1.5 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span className="truncate">{formatCompactStructure(t)}</span>
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span className="truncate">
                  {formatShortDate(t.startDate)} · {capacityText}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-1 space-y-2.5">
            <div className="flex items-center justify-between text-[11px] text-slate-500 border-t border-slate-800/80 pt-2.5">
              <span className="truncate">Host: <span className="text-slate-300 font-medium">{t.organizerName}</span></span>
            </div>

            <a
              href={`/tournaments/${t.slug || t.id}`}
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                  e.preventDefault();
                  onSelectTournament(t.id);
                }
              }}
              className={`w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border transition cursor-pointer whitespace-nowrap ${
                isOpen
                  ? "bg-blue-600/15 hover:bg-blue-700 text-blue-300 hover:text-white border-blue-500/35 hover:border-blue-600"
                  : "bg-slate-850 hover:bg-slate-800 text-slate-200 hover:text-white border-slate-700/80 hover:border-slate-600"
              }`}
            >
              <span>{ctaLabel}</span>
            </a>
          </div>
        </div>
      </motion.article>
    );
  };

  return (
    <div className="space-y-8 lg:space-y-10 animate-fadeIn w-full" id={viewMode === "directory" ? "tournaments-directory-root" : "public-hub-root"}>
      {viewMode === "directory" ? (
        /* 1. DEDICATED TOURNAMENTS DIRECTORY HEADER */
        <section
          className="rounded-3xl border border-slate-800 bg-slate-900 px-6 py-6 sm:px-8 sm:py-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          id="tournaments-directory-header"
        >
          <div className="space-y-2">
            <a
              href="/"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                  e.preventDefault();
                  if (onBackToHome) {
                    onBackToHome();
                  } else if (onBackToDashboard) {
                    onBackToDashboard();
                  }
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-950/70 hover:bg-slate-800 border border-slate-800 rounded-xl text-xs font-semibold text-slate-300 hover:text-white transition cursor-pointer"
              id="btn-directory-back-home"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Home</span>
            </a>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Explore Available Tournaments
              </h1>
              <span className="px-2.5 py-0.5 text-xs font-mono font-bold text-blue-300 bg-blue-600/15 border border-blue-500/30 rounded-lg">
                {publicOnlyTournaments.length} total
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 max-w-2xl">
              Browse all public competitions, filter by game, format, or registration status, and open live brackets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!currentUser && onLoginClick && (
              <button
                type="button"
                onClick={onLoginClick}
                className="px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-xs font-bold text-white rounded-xl transition whitespace-nowrap shrink-0 cursor-pointer"
                id="btn-directory-create"
              >
                Create Tournament
              </button>
            )}
          </div>
        </section>
      ) : (
        /* 1. CLEAN SPLIT HERO SECTION */
        <section className="relative rounded-3xl overflow-hidden border border-slate-800 bg-slate-900 px-6 py-8 sm:px-10 lg:px-12 sm:py-10 lg:py-12">
          {/* Subtle BracTrac Graphite + Championship Orange Atmospheric Lighting */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "radial-gradient(60% 90% at 85% 40%, rgba(249, 115, 22, 0.14), rgba(82, 90, 140, 0.08) 45%, transparent 75%)",
            }}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center relative z-10">
            {/* Left Column: Core Headline, Value Prop & Two Clear CTAs */}
            <div className="lg:col-span-7 space-y-5">
              {currentUser ? (
                <>
                  <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold tracking-tight text-white leading-[1.12] [text-wrap:balance]">
                    Tournaments Hub &amp;{" "}
                    <span className="text-blue-400">Live Brackets</span>
                  </h1>
                  <p className="text-slate-400 text-sm sm:text-base leading-relaxed max-w-xl">
                    Discover public competitions, follow live matches as brackets unfold, or jump straight back into your active dashboard.
                  </p>
                </>
              ) : (
                <>
                  <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold tracking-tight text-white leading-[1.12] [text-wrap:balance]">
                    Find, Join and Manage{" "}
                    <span className="text-blue-400">Tournaments</span>
                  </h1>
                  <p className="text-slate-400 text-sm sm:text-base leading-relaxed max-w-xl">
                    A clean competitive platform for players, teams, and organizers to run brackets and leagues of any size.
                  </p>
                </>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {!currentUser ? (
                  <>
                    {onNavigateToTournaments ? (
                      <a
                        href="/tournaments"
                        onClick={(e) => {
                          if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                            e.preventDefault();
                            handleBrowseTournaments();
                          }
                        }}
                        className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-xs sm:text-sm font-bold text-white rounded-xl inline-flex items-center gap-2 transition whitespace-nowrap shrink-0 cursor-pointer"
                        id="btn-hero-browse"
                      >
                        <span>Explore Tournaments</span>
                        <ArrowRight className="w-4 h-4" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={handleBrowseTournaments}
                        className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-xs sm:text-sm font-bold text-white rounded-xl inline-flex items-center gap-2 transition whitespace-nowrap shrink-0 cursor-pointer"
                        id="btn-hero-browse"
                      >
                        <span>Explore Tournaments</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onLoginClick}
                      className="px-5 py-2.5 bg-slate-950/60 hover:bg-slate-850 border border-slate-700 text-xs sm:text-sm font-semibold text-slate-100 rounded-xl inline-flex items-center gap-2 transition whitespace-nowrap shrink-0 cursor-pointer"
                      id="btn-hero-create"
                    >
                      <span>Create Tournament</span>
                    </button>
                    {SHOWCASE_MODE && onExploreShowcase && (
                      <button
                        type="button"
                        onClick={onExploreShowcase}
                        className="px-3 py-2 text-xs font-semibold text-slate-400 hover:text-blue-400 inline-flex items-center gap-1 transition whitespace-nowrap shrink-0 cursor-pointer"
                        id="btn-hero-explore-showcase"
                      >
                        <span>Interactive Showcase</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    {onNavigateToTournaments ? (
                      <a
                        href="/tournaments"
                        onClick={(e) => {
                          if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                            e.preventDefault();
                            handleBrowseTournaments();
                          }
                        }}
                        className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-xs sm:text-sm font-bold text-white rounded-xl inline-flex items-center gap-2 transition whitespace-nowrap shrink-0 cursor-pointer"
                        id="btn-hero-browse"
                      >
                        <span>Browse Tournaments</span>
                        <ArrowRight className="w-4 h-4" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={handleBrowseTournaments}
                        className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-xs sm:text-sm font-bold text-white rounded-xl inline-flex items-center gap-2 transition whitespace-nowrap shrink-0 cursor-pointer"
                        id="btn-hero-browse"
                      >
                        <span>Browse Tournaments</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onBackToDashboard}
                      className="px-5 py-2.5 bg-slate-950/60 hover:bg-slate-850 border border-slate-700 text-xs sm:text-sm font-semibold text-slate-100 rounded-xl inline-flex items-center gap-2 transition whitespace-nowrap shrink-0 cursor-pointer"
                      id="btn-hero-back-dash"
                    >
                      <span>Go to Dashboard</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Right Column: Clean Championship Trophy & Bracket Composition */}
            <div className="lg:col-span-5 hidden sm:flex items-center justify-end">
              <div className="relative w-full max-w-[440px] xl:max-w-[540px] h-52 sm:h-56 xl:h-64 rounded-2xl border border-slate-800/80 bg-slate-950/70 overflow-hidden flex items-center justify-center p-5 xl:p-6">
                {/* Architectural Bracket Geometry Backdrop */}
                <svg
                  viewBox="0 0 320 190"
                  className="w-full h-full"
                  fill="none"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="bt-bracket-accent" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#f97316" stopOpacity="0.85" />
                      <stop offset="100%" stopColor="#525a8c" stopOpacity="0.65" />
                    </linearGradient>
                    <radialGradient id="bt-trophy-glow" cx="50%" cy="45%" r="50%">
                      <stop offset="0%" stopColor="#f97316" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#111216" stopOpacity="0" />
                    </radialGradient>
                  </defs>

                  <rect x="0" y="0" width="320" height="190" fill="url(#bt-trophy-glow)" />

                  {/* Left Quarterfinal / Semifinal Bracket Lines */}
                  <rect x="16" y="24" width="64" height="22" rx="5" fill="#1e212b" stroke="#2f3342" />
                  <rect x="16" y="54" width="64" height="22" rx="5" fill="#1e212b" stroke="#2f3342" />
                  <path d="M80 35 H98 V65 H80" stroke="#3c4154" strokeWidth="1.5" />

                  <rect x="16" y="110" width="64" height="22" rx="5" fill="#1e212b" stroke="#2f3342" />
                  <rect x="16" y="140" width="64" height="22" rx="5" fill="#1e212b" stroke="#2f3342" />
                  <path d="M80 121 H98 V151 H80" stroke="#3c4154" strokeWidth="1.5" />

                  <path d="M98 50 H116 V136 H98" stroke="url(#bt-bracket-accent)" strokeWidth="1.75" />
                  <path d="M116 93 H136" stroke="#f97316" strokeWidth="2" />

                  {/* Right Mirrored Bracket Lines */}
                  <rect x="240" y="24" width="64" height="22" rx="5" fill="#1e212b" stroke="#2f3342" />
                  <rect x="240" y="54" width="64" height="22" rx="5" fill="#1e212b" stroke="#2f3342" />
                  <path d="M240 35 H222 V65 H240" stroke="#3c4154" strokeWidth="1.5" />

                  <rect x="240" y="110" width="64" height="22" rx="5" fill="#1e212b" stroke="#2f3342" />
                  <rect x="240" y="140" width="64" height="22" rx="5" fill="#1e212b" stroke="#2f3342" />
                  <path d="M240 121 H222 V151 H240" stroke="#3c4154" strokeWidth="1.5" />

                  <path d="M222 50 H204 V136 H222" stroke="#525a8c" strokeWidth="1.75" />
                  <path d="M204 93 H184" stroke="#747ba6" strokeWidth="1.75" />

                  {/* Center Championship Cup Ring */}
                  <circle cx="160" cy="93" r="28" fill="#171921" stroke="#f97316" strokeOpacity="0.45" strokeWidth="1.5" />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <Trophy className="w-7 h-7 text-blue-400" />
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 2. PROMINENT DISCOVERY SEARCH & FILTER BAR */}
      <section className="space-y-3" id="hub-discovery-bar">
        <div className="w-full flex items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 pointer-events-none" />
            <input
              type="text"
              placeholder="Search tournaments, games or organizers..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPageSize(8);
              }}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-11 pr-10 py-3 text-xs sm:text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 transition"
              id="hero-quick-search"
              aria-label="Search tournaments, games or organizers"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-200 rounded-lg cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowFilters((prev) => !prev)}
            className={`px-3.5 py-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition whitespace-nowrap shrink-0 cursor-pointer ${
              showFilters || activeFilterCount > 0
                ? "bg-blue-600/15 border-blue-500/40 text-blue-300"
                : "bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white"
            }`}
            aria-expanded={showFilters}
            aria-controls="explorer-controls-card"
            id="btn-toggle-filters"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="hidden sm:inline">Filters</span>
            {activeFilterCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-blue-700 text-white rounded-md leading-none">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Collapsible Clean Filter Controls */}
        {(showFilters || activeFilterCount > 0) && (
          <div
            className="w-full bg-slate-900/90 border border-slate-800 rounded-2xl p-4"
            id="explorer-controls-card"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Status</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as "all" | "upcoming" | "live" | "completed")}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-medium text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="all">All Statuses</option>
                  <option value="live">Live Now</option>
                  <option value="upcoming">Upcoming</option>
                  <option value="completed">Completed</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Format</label>
                <select
                  value={formatFilter}
                  onChange={(e) => setFormatFilter(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-medium text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="all">All Formats</option>
                  <option value={TournamentFormat.SINGLE_ELIMINATION}>Single Elimination</option>
                  <option value={TournamentFormat.DOUBLE_ELIMINATION}>Double Elimination</option>
                  <option value={TournamentFormat.SWISS}>Swiss System</option>
                  <option value={TournamentFormat.ROUND_ROBIN}>Round Robin</option>
                  <option value={TournamentFormat.GROUP_STAGE_PLAYOFFS}>Group + Playoffs</option>
                  <option value={TournamentFormat.BATTLE_ROYALE}>Battle Royale</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Registration</label>
                <select
                  value={registrationFilter}
                  onChange={(e) => setRegistrationFilter(e.target.value as "all" | "open" | "closed")}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-medium text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="all">Any Registration</option>
                  <option value="open">Open (Join Now)</option>
                  <option value="closed">Closed / Locked</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Discipline</label>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-medium text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="all">All Disciplines</option>
                  <option value="Esports">Esports (Gaming)</option>
                  <option value="Sports">Sports (Athletic)</option>
                  <option value="Tabletop">Board &amp; Tabletop</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Sort By</label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as "newest" | "oldest" | "participants" | "updated" | "alpha")}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-medium text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="newest">Newest First</option>
                  <option value="oldest">Oldest First</option>
                  <option value="participants">Most Registered</option>
                  <option value="updated">Recently Updated</option>
                  <option value="alpha">Alphabetical (A-Z)</option>
                </select>
              </div>

              <div>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="w-full px-3.5 py-2 text-xs font-semibold bg-slate-950 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 rounded-xl transition cursor-pointer"
                  id="btn-clear-filters"
                >
                  Reset
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {viewMode === "hub" && (
        <>
          {/* 3. FEATURED TOURNAMENTS */}
          <section className="space-y-4" id="hub-featured-section">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                Featured Tournaments
              </h2>
              {featuredTournaments.length > 4 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowAllFeatured((prev) => !prev);
                  }}
                  className="text-xs font-semibold text-blue-400 hover:text-blue-300 inline-flex items-center gap-1 transition whitespace-nowrap shrink-0 cursor-pointer"
                  id="btn-featured-view-all"
                >
                  <span>{showAllFeatured ? "Show Top 4" : "View All"}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {visibleFeaturedTournaments.length === 0 ? (
              <div className="text-center py-14 bg-slate-900/50 border border-slate-800 rounded-2xl" id="featured-empty-state">
                <Trophy className="h-10 w-10 text-slate-500 mx-auto mb-3" />
                <h3 className="text-sm font-bold text-slate-200 mb-1">No public tournaments available yet</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto mb-5">
                  Host a public tournament, generate a live bracket, and invite players or teams to compete.
                </p>
                {currentUser ? (
                  <button
                    type="button"
                    onClick={onBackToDashboard}
                    className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-xs font-bold text-white rounded-xl transition cursor-pointer"
                    id="btn-featured-create"
                  >
                    Create the First Tournament
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onLoginClick}
                    className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-xs font-bold text-white rounded-xl transition cursor-pointer"
                    id="btn-featured-signin"
                  >
                    Sign In to Create Tournament
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 xl:gap-6" id="featured-tournaments-cards-grid">
                {visibleFeaturedTournaments.map((t) => renderTournamentCard(t))}
              </div>
            )}
          </section>

          {/* 4. BROWSE BY GAME */}
          <section className="space-y-4" id="hub-browse-games">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                Browse by Game
              </h2>
              {onNavigateToTournaments ? (
                <a
                  href="/tournaments"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                      e.preventDefault();
                      handleResetFilters();
                      handleBrowseTournaments();
                    }
                  }}
                  className="text-xs font-semibold text-blue-400 hover:text-blue-300 inline-flex items-center gap-1 transition whitespace-nowrap shrink-0 cursor-pointer"
                  id="btn-browse-games-view-all"
                >
                  <span>View All</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    handleResetFilters();
                    handleBrowseTournaments();
                  }}
                  className="text-xs font-semibold text-blue-400 hover:text-blue-300 inline-flex items-center gap-1 transition whitespace-nowrap shrink-0 cursor-pointer"
                  id="btn-browse-games-view-all"
                >
                  <span>View All</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 xl:gap-4">
              {gameTiles.map((game) => {
                const Icon = game.Icon;
                const isSelected = searchTerm.trim().toLowerCase() === game.query.toLowerCase();
                return (
                  <button
                    key={game.label}
                    type="button"
                    onClick={() => handleSelectGameFilter(game.query)}
                    className={`px-3.5 py-3 rounded-xl border text-left flex items-center gap-3 transition cursor-pointer ${
                      isSelected
                        ? "bg-blue-600/15 border-blue-500 text-white"
                        : "bg-slate-900 border-slate-800 hover:border-slate-700 text-slate-200 hover:text-white"
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${game.iconBgClass}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-bold truncate">{game.label}</span>
                  </button>
                );
              })}

              {onNavigateToTournaments ? (
                <a
                  href="/tournaments"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                      e.preventDefault();
                      handleResetFilters();
                      handleBrowseTournaments();
                    }
                  }}
                  className={`px-3.5 py-3 rounded-xl border text-left flex items-center gap-3 transition cursor-pointer ${
                    !searchTerm && activeFilterCount === 0
                      ? "bg-slate-900 border-slate-700 text-white"
                      : "bg-slate-900 border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white"
                  }`}
                  id="btn-browse-all-games"
                >
                  <div className="w-8 h-8 rounded-lg border border-slate-700 bg-slate-850 text-blue-400 flex items-center justify-center shrink-0">
                    <LayoutGrid className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold truncate">All Games</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    handleResetFilters();
                    handleBrowseTournaments();
                  }}
                  className={`px-3.5 py-3 rounded-xl border text-left flex items-center gap-3 transition cursor-pointer ${
                    !searchTerm && activeFilterCount === 0
                      ? "bg-slate-900 border-slate-700 text-white"
                      : "bg-slate-900 border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white"
                  }`}
                  id="btn-browse-all-games"
                >
                  <div className="w-8 h-8 rounded-lg border border-slate-700 bg-slate-850 text-blue-400 flex items-center justify-center shrink-0">
                    <LayoutGrid className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold truncate">All Games</span>
                </button>
              )}
            </div>
          </section>
        </>
      )}

      {/* 5. ALL TOURNAMENTS DISCOVERY GRID */}
      <section className="space-y-5 pt-2" id="hub-tournaments-section" ref={explorerRef}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-3.5">
          <div className="flex items-baseline gap-2.5">
            <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              {searchTerm.trim() ? `Results for "${searchTerm.trim()}"` : "All Tournaments"}
            </h2>
            <span className="text-xs font-mono text-slate-500">
              ({filteredAndSortedTournaments.length})
            </span>
          </div>

          {/* Quick Inline Status & Registration Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setStatusFilter("all");
                setRegistrationFilter("all");
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                statusFilter === "all" && registrationFilter === "all"
                  ? "bg-blue-700 text-white"
                  : "bg-slate-900 text-slate-400 hover:text-white border border-slate-800"
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => {
                setStatusFilter("live");
                setRegistrationFilter("all");
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                statusFilter === "live"
                  ? "bg-blue-700 text-white"
                  : "bg-slate-900 text-slate-400 hover:text-white border border-slate-800"
              }`}
            >
              Live
            </button>
            <button
              type="button"
              onClick={() => {
                setStatusFilter("all");
                setRegistrationFilter(registrationFilter === "open" ? "all" : "open");
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap inline-flex items-center gap-1 ${
                registrationFilter === "open"
                  ? "bg-blue-700 text-white"
                  : "bg-slate-900 text-slate-400 hover:text-white border border-slate-800"
              }`}
            >
              {registrationFilter === "open" && <CheckCircle2 className="w-3 h-3" />}
              <span>Open Registration</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setStatusFilter("upcoming");
                setRegistrationFilter("all");
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                statusFilter === "upcoming"
                  ? "bg-blue-700 text-white"
                  : "bg-slate-900 text-slate-400 hover:text-white border border-slate-800"
              }`}
            >
              Upcoming
            </button>
            <button
              type="button"
              onClick={() => {
                setStatusFilter("completed");
                setRegistrationFilter("all");
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                statusFilter === "completed"
                  ? "bg-blue-700 text-white"
                  : "bg-slate-900 text-slate-400 hover:text-white border border-slate-800"
              }`}
            >
              Completed
            </button>
          </div>
        </div>

        {filteredAndSortedTournaments.length === 0 ? (
          <div className="text-center py-16 bg-slate-900/40 border border-slate-800 rounded-2xl" id="hub-empty-state">
            <Compass className="h-10 w-10 text-slate-500 mx-auto mb-3" />
            <h3 className="text-sm font-bold text-slate-200 mb-1">No matching tournaments found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto mb-4">
              No public tournaments matched your current search or filter criteria. Try broadening your filters.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="px-4 py-2 bg-blue-600/15 hover:bg-blue-600/25 text-blue-400 border border-blue-500/30 text-xs font-bold rounded-xl transition cursor-pointer"
            >
              Clear Search &amp; Filters
            </button>
          </div>
        ) : (
          <div className="space-y-6" id="hub-tournaments-cards-grid">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 xl:gap-6">
              {paginatedTournaments.map((t) => renderTournamentCard(t))}
            </div>

            {filteredAndSortedTournaments.length > pageSize && (
              <div className="text-center pt-1" id="pagination-row">
                <button
                  type="button"
                  onClick={() => setPageSize((prev) => prev + 8)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-slate-900 hover:bg-slate-850 text-xs font-semibold text-slate-200 border border-slate-800 hover:border-slate-700 rounded-xl transition cursor-pointer"
                  id="btn-load-more"
                >
                  <span>Load More Tournaments</span>
                  <ChevronRight className="h-4 w-4 text-blue-400" />
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {viewMode === "hub" && (
        /* 6. QUIET TOURNAMENT PLANNER UTILITY STRIP */
        <section
          className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          id="hub-planner-strip"
        >
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="p-2.5 bg-slate-850 border border-slate-700/80 text-blue-400 rounded-xl shrink-0">
              <Calendar className="h-5 w-5" />
            </div>
            <div className="space-y-0.5">
              <h3 className="text-sm font-bold text-slate-100">
                Planning an upcoming event?
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Estimate total match counts, required runtime, and station capacity before creating your bracket.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsPlannerOpen(true)}
            className="px-4 py-2.5 bg-slate-850 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-100 rounded-xl inline-flex items-center justify-center gap-2 transition shrink-0 whitespace-nowrap cursor-pointer"
            id="btn-open-planner"
          >
            <span>Plan My Tournament</span>
            <ArrowRight className="w-3.5 h-3.5 text-blue-400" />
          </button>
        </section>
      )}

      <TournamentPlanner
        isOpen={isPlannerOpen}
        onClose={() => setIsPlannerOpen(false)}
        currentUser={currentUser}
        onLoginClick={onLoginClick}
      />
    </div>
  );
};
