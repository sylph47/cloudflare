/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Tournament, Team, UserProfile, MatchStatus, TournamentStatus, AppNotification } from "../types";
import {
  Trophy,
  Calendar,
  Users,
  Clock,
  ArrowRight,
  Compass,
  History,
  ChevronRight,
  MapPin,
  ClipboardList,
  Bell
} from "lucide-react";

import { getTournamentMetrics } from "../utils/tournamentMetrics";
import { isOnlineOrEsportsTournament } from "../utils/tournamentResourceRules";
import { RefereeInvitationsSection } from "./RefereeInvitationsSection";
import { usePlayerWorkspace } from "../hooks/usePlayerWorkspace";

interface PlayerDashboardProps {
  currentUser: UserProfile | null | undefined;
  tournaments: Tournament[];
  teams: Team[];
  onSelectTournament: (tourney: Tournament) => void;
  onSystemLog: (text: string) => void;
  onBrowseTournaments: () => void;
  onViewProfile?: (id: string, type: 'player' | 'team', nameFallback?: string) => void;
  onViewTeams?: () => void;
  onViewMatches?: () => void;
  onViewRegistrations?: () => void;
  notifications?: AppNotification[];
  onNavigateToOfficialsHub?: (tournamentId?: string) => void;
}

export const PlayerDashboard: React.FC<PlayerDashboardProps> = ({
  currentUser,
  tournaments,
  teams,
  onSelectTournament,
  onSystemLog,
  onBrowseTournaments,
  onViewProfile,
  onViewTeams,
  onViewMatches,
  onViewRegistrations,
  notifications = [],
  onNavigateToOfficialsHub,
}) => {
  const {
    playerName,
    myActiveTeams,
    myRegisteredTournaments,
    upcomingMatches,
    recentResults,
    checkInRequiredTournaments,
    openPublicTournaments,
    playerStats,
    getResultOutcome,
  } = usePlayerWorkspace({
    currentUser,
    tournaments,
    teams,
  });

  const getRelativeTime = React.useCallback((isoString: string): string => {
    try {
      const diffMs = Date.now() - new Date(isoString).getTime();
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

  if (!currentUser) {
    return (
      <div
        className="flex flex-col items-center justify-center min-h-[320px] text-center p-8 bg-slate-900 rounded-2xl border border-slate-800"
        id="player-unauthorized"
      >
        <Trophy className="h-10 w-10 text-slate-500 mb-3" />
        <h3 className="text-base font-bold text-slate-200">Sign In Required</h3>
        <p className="text-xs text-slate-400 mt-1.5 max-w-xs leading-relaxed">
          Sign in to view your upcoming matches, registered tournaments, and recent results.
        </p>
      </div>
    );
  }

  const { totalWins, totalMatches, winRate } = playerStats;

  const formatTournamentStatus = (t: Tournament) => {
    if (t.userRegistrationStatus === "PENDING") return "Pending Approval";
    if (t.status === TournamentStatus.LIVE) return "Live";
    if (t.status === TournamentStatus.COMPLETED) return "Completed";
    return t.isRegistrationOpen ? "Registration Open" : "Upcoming";
  };

  const featuredMatch = upcomingMatches[0] || null;
  const remainingUpcoming = upcomingMatches.slice(1, 4);

  const quickActions = [
    {
      id: "player-qa-join-tournament",
      label: "Explore Tournaments",
      meta: openPublicTournaments.length > 0 ? `${openPublicTournaments.length} open` : "Browse events",
      icon: Compass,
      accentClass: "text-orange-400 bg-orange-500/10 border-orange-500/20",
      onClick: onBrowseTournaments,
    },
    {
      id: "player-qa-view-matches",
      label: "My Matches",
      meta: upcomingMatches.length > 0 ? `${upcomingMatches.length} upcoming` : `${totalMatches} played`,
      icon: Calendar,
      accentClass: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
      onClick: onViewMatches || onBrowseTournaments,
    },
    {
      id: "player-qa-create-team",
      label: "My Teams",
      meta: myActiveTeams.length === 1 ? "1 active team" : `${myActiveTeams.length} teams`,
      icon: Users,
      accentClass: "text-slate-200 bg-slate-850 border-slate-750",
      onClick: onViewTeams || onBrowseTournaments,
    },
    {
      id: "player-qa-registrations",
      label: "My Registrations",
      meta: myRegisteredTournaments.length === 1 ? "1 tournament" : `${myRegisteredTournaments.length} joined`,
      icon: ClipboardList,
      accentClass: "text-amber-400 bg-amber-500/10 border-amber-500/20",
      onClick: onViewRegistrations || onBrowseTournaments,
    },
  ];

  return (
    <div className="space-y-6 text-left" id="player-dashboard-root">
      {/* 1. Welcome Section & Player Statistics */}
      <section
        className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6"
        aria-labelledby="heading-player-welcome"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-2xl bg-slate-850 border border-slate-750 flex items-center justify-center overflow-hidden shrink-0">
              {currentUser.avatarUrl ? (
                <img
                  src={currentUser.avatarUrl}
                  alt={playerName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-sm sm:text-base font-bold text-slate-100 tabular-nums">
                  {playerName.slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-400">Welcome back</p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-0.5">
                <h1
                  id="heading-player-welcome"
                  className="text-xl sm:text-2xl font-bold tracking-tight text-slate-100 truncate"
                >
                  {playerName}
                </h1>
                {onViewProfile && (
                  <button
                    type="button"
                    onClick={() => onViewProfile(currentUser.id, "player", currentUser.name)}
                    className="min-h-[32px] text-xs font-semibold text-orange-400 hover:text-orange-300 transition-colors cursor-pointer"
                  >
                    View Profile
                  </button>
                )}
              </div>
            </div>
          </div>

          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 lg:min-w-[440px]">
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
              <dt className="text-[11px] font-medium text-slate-400">Matches</dt>
              <dd className="text-lg sm:text-xl font-bold text-slate-100 tabular-nums mt-0.5">
                {totalMatches}
              </dd>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
              <dt className="text-[11px] font-medium text-slate-400">Wins</dt>
              <dd className="text-lg sm:text-xl font-bold text-emerald-400 tabular-nums mt-0.5">
                {totalWins}
              </dd>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
              <dt className="text-[11px] font-medium text-slate-400">Win Rate</dt>
              <dd className="text-lg sm:text-xl font-bold text-slate-100 tabular-nums mt-0.5">
                {winRate}%
              </dd>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
              <dt className="text-[11px] font-medium text-slate-400">Tournaments</dt>
              <dd className="text-lg sm:text-xl font-bold text-orange-400 tabular-nums mt-0.5">
                {myRegisteredTournaments.length}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* 2. Four Quick-Action Tiles (2x2 on mobile, 4-across on desktop) */}
      <section aria-label="Quick actions">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                id={action.id}
                type="button"
                onClick={action.onClick}
                className="min-h-[84px] sm:min-h-[88px] p-4 bg-slate-900 hover:bg-slate-850 border border-slate-800 hover:border-slate-700 rounded-2xl transition-colors flex flex-col justify-between gap-3 text-left group cursor-pointer"
              >
                <div className="flex items-center justify-between w-full">
                  <div className={`h-9 w-9 rounded-xl border flex items-center justify-center shrink-0 ${action.accentClass}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <ChevronRight className="h-4 w-4 text-slate-500 group-hover:text-slate-300 transition-colors shrink-0" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-100 group-hover:text-white truncate">
                    {action.label}
                  </p>
                  <p className="text-xs text-slate-400 tabular-nums mt-0.5 truncate">
                    {action.meta}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Check-in Notice (only when player check-in is currently open) */}
      {checkInRequiredTournaments.length > 0 && (
        <section className="p-4 bg-amber-500/10 border border-amber-500/25 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <Clock className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-amber-300">
                Check-in Open · {checkInRequiredTournaments[0].name}
              </p>
              <p className="text-xs text-slate-300 mt-0.5">
                Confirm your attendance before registration closes to lock your spot in the bracket.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelectTournament(checkInRequiredTournaments[0])}
            className="min-h-[44px] px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Check In Now</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>
      )}

      {/* Referee Invitations & Appointments (renders null when none exist) */}
      <RefereeInvitationsSection
        currentUser={currentUser}
        tournaments={tournaments}
        onSelectTournament={(tourneyId) => {
          const t = tournaments.find((x) => x.id === tourneyId);
          if (t) onSelectTournament(t);
        }}
        onInvitationAccepted={(res) => {
          onSystemLog(`Referee appointment accepted for ${res?.tournamentName || 'tournament'}!`);
          if (onNavigateToOfficialsHub) {
            onNavigateToOfficialsHub(res?.tournamentId);
          }
        }}
        onNavigateToOfficialsHub={onNavigateToOfficialsHub}
      />

      {/* 3. Upcoming Match (Primary visual priority) */}
      <section className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden" aria-labelledby="heading-upcoming-matches">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-orange-400 shrink-0" />
            <h2 id="heading-upcoming-matches" className="text-sm font-bold text-slate-100">
              Upcoming Match
            </h2>
            {upcomingMatches.length > 0 && (
              <span className="text-xs text-slate-400 tabular-nums">
                · {upcomingMatches.length} scheduled
              </span>
            )}
          </div>
          {onViewMatches && (
            <button
              type="button"
              onClick={onViewMatches}
              className="min-h-[36px] px-2 text-xs font-semibold text-slate-400 hover:text-white transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>All Matches</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {!featuredMatch ? (
          <div className="px-5 py-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-200">No upcoming matches scheduled</p>
            <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
              Your next fixture will appear here once you register for a tournament and brackets are generated.
            </p>
            <button
              type="button"
              onClick={onBrowseTournaments}
              className="min-h-[44px] px-4 py-2 bg-orange-700 hover:bg-orange-800 rounded-xl text-xs font-bold text-white transition-colors cursor-pointer"
            >
              Explore Tournaments
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {(() => {
              const { match, tournament, side } = featuredMatch;
              const myRosterName = side === "A" ? (match.playerAName || playerName) : (match.playerBName || playerName);
              const opponentName = side === "A" ? (match.playerBName || "TBD") : (match.playerAName || "TBD");
              const isLive = match.status === MatchStatus.LIVE;
              const statusLabel = isLive ? "Live Match" : match.status === MatchStatus.READY ? "Ready to Play" : "Scheduled";
              const showVenue = !isOnlineOrEsportsTournament(tournament) && Boolean(match.resource);

              return (
                <div className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
                  <div className="space-y-2.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                      <span className={`font-bold ${isLive ? "text-emerald-400" : match.status === MatchStatus.READY ? "text-orange-400" : "text-slate-200"}`}>
                        {statusLabel}
                      </span>
                      <span aria-hidden="true" className="text-slate-500">·</span>
                      <span className="font-medium text-slate-200 truncate">{tournament.name}</span>
                      <span aria-hidden="true" className="text-slate-500">·</span>
                      <span>{tournament.game}</span>
                      {match.roundName && (
                        <>
                          <span aria-hidden="true" className="text-slate-500">·</span>
                          <span>{match.roundName}</span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="text-base sm:text-xl font-bold text-orange-400 truncate max-w-[260px]">
                        {myRosterName}
                      </span>
                      <span className="text-xs font-mono uppercase tracking-wider text-slate-500">vs</span>
                      <span className="text-base sm:text-xl font-bold text-slate-100 truncate max-w-[260px]">
                        {opponentName}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 tabular-nums">
                      {(match.date || match.time) ? (
                        <span className="flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-slate-500" />
                          <span>{[match.date, match.time].filter(Boolean).join(" · ")}</span>
                        </span>
                      ) : (
                        <span className="flex items-center gap-1.5 text-slate-500">
                          <Clock className="h-3.5 w-3.5" />
                          <span>Schedule TBD</span>
                        </span>
                      )}
                      {showVenue && (
                        <span className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-slate-500" />
                          <span>{match.resource}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <a
                    href={`/tournaments/${tournament.slug || tournament.id}`}
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                        e.preventDefault();
                        onSelectTournament(tournament);
                      }
                    }}
                    className="min-h-[44px] px-5 py-2.5 bg-orange-700 hover:bg-orange-800 text-xs font-bold text-white rounded-xl transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Open Match</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              );
            })()}

            {remainingUpcoming.map(({ match, tournament, side }) => {
              const myRosterName = side === "A" ? (match.playerAName || playerName) : (match.playerBName || playerName);
              const opponentName = side === "A" ? (match.playerBName || "TBD") : (match.playerAName || "TBD");
              const isLive = match.status === MatchStatus.LIVE;

              return (
                <a
                  key={`${tournament.id}-${match.id}`}
                  href={`/tournaments/${tournament.slug || tournament.id}`}
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                      e.preventDefault();
                      onSelectTournament(tournament);
                    }
                  }}
                  className="px-5 py-3.5 hover:bg-slate-850/60 transition-colors flex items-center justify-between gap-4 min-h-[56px]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-400 truncate">
                      <span className={isLive ? "text-emerald-400 font-semibold" : "text-slate-300"}>
                        {isLive ? "Live" : match.status === MatchStatus.READY ? "Ready" : "Scheduled"}
                      </span>
                      <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span>
                      <span>{tournament.name}</span>
                      {match.roundName && (
                        <>
                          <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span>
                          <span>{match.roundName}</span>
                        </>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-slate-100 truncate mt-0.5">
                      {myRosterName} vs {opponentName}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-400 tabular-nums shrink-0">
                    {(match.date || match.time) && (
                      <span className="hidden sm:inline">{[match.date, match.time].filter(Boolean).join(" · ")}</span>
                    )}
                    <ChevronRight className="h-4 w-4 text-slate-500" />
                  </div>
                </a>
              );
            })}
          </div>
        )}
      </section>

      {/* 4 & 5. My Tournaments + Recent Results */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* 4. My Tournaments */}
        <section
          className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden"
          aria-labelledby="heading-my-tournaments"
        >
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-orange-400 shrink-0" />
              <h2 id="heading-my-tournaments" className="text-sm font-bold text-slate-100">
                My Tournaments
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-400 tabular-nums">
                {myRegisteredTournaments.length} joined
              </span>
              {onViewRegistrations && myRegisteredTournaments.length > 0 && (
                <button
                  type="button"
                  onClick={onViewRegistrations}
                  className="min-h-[36px] text-xs font-semibold text-slate-400 hover:text-white transition-colors flex items-center gap-0.5 whitespace-nowrap cursor-pointer"
                >
                  <span>View All</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {myRegisteredTournaments.length === 0 ? (
            <div className="px-5 py-10 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-200">You have not joined any tournaments yet</p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
                Register for an open tournament to track schedules, brackets, and standings here.
              </p>
              <button
                type="button"
                onClick={onBrowseTournaments}
                className="min-h-[44px] px-4 py-2 bg-orange-700 hover:bg-orange-800 text-xs font-bold text-white rounded-xl transition-colors cursor-pointer"
              >
                Explore Tournaments
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {myRegisteredTournaments.map((t) => {
                const metrics = getTournamentMetrics(t);
                const totalRounds = t.rounds?.length || 0;
                const completedRounds =
                  t.rounds?.filter((r) => r.matches?.length && r.matches.every((m) => m.status === MatchStatus.COMPLETED)).length || 0;
                const progressPct = totalRounds > 0 ? Math.round((completedRounds / totalRounds) * 100) : 0;
                const statusText = formatTournamentStatus(t);

                return (
                  <a
                    key={t.id}
                    href={`/tournaments/${t.slug || t.id}`}
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                        e.preventDefault();
                        onSelectTournament(t);
                      }
                    }}
                    className="block px-5 py-4 hover:bg-slate-850/60 transition-colors group"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                          <span>{t.game}</span>
                          <span aria-hidden="true" className="text-slate-500">·</span>
                          <span>{t.format}</span>
                          <span aria-hidden="true" className="text-slate-500">·</span>
                          <span
                            className={
                              t.status === TournamentStatus.LIVE
                                ? "text-emerald-400 font-semibold"
                                : t.userRegistrationStatus === "PENDING"
                                  ? "text-amber-400 font-semibold"
                                  : t.status === TournamentStatus.COMPLETED
                                    ? "text-slate-400"
                                    : "text-orange-400 font-semibold"
                            }
                          >
                            {statusText}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-slate-100 group-hover:text-orange-400 transition-colors truncate">
                          {t.name}
                        </h3>
                        <div className="flex items-center gap-3 text-xs text-slate-400 tabular-nums pt-0.5">
                          <span>{metrics.approvedRegistrations} entries</span>
                          {totalRounds > 0 && (
                            <>
                              <span aria-hidden="true" className="text-slate-500">·</span>
                              <span>
                                Round {completedRounds}/{totalRounds}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <ChevronRight className="h-4 w-4 text-slate-500 group-hover:text-slate-300 shrink-0 mt-1" />
                    </div>

                    {totalRounds > 0 && t.status !== TournamentStatus.SETUP && (
                      <div className="mt-3 h-1 w-full bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-orange-500 rounded-full"
                          style={{ width: `${Math.max(progressPct, 4)}%` }}
                        />
                      </div>
                    )}
                  </a>
                );
              })}
            </div>
          )}
        </section>

        {/* 5. Recent Results (+ compact Updates when present) */}
        <div className="lg:col-span-5 space-y-6">
          <section
            className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden"
            aria-labelledby="heading-recent-results"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-slate-300 shrink-0" />
                <h2 id="heading-recent-results" className="text-sm font-bold text-slate-100">
                  Recent Results
                </h2>
              </div>
              {recentResults.length > 0 && onViewMatches && (
                <button
                  type="button"
                  onClick={onViewMatches}
                  className="min-h-[36px] text-xs font-semibold text-slate-400 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Match History
                </button>
              )}
            </div>

            {recentResults.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <p className="text-xs font-semibold text-slate-300">No completed matches yet</p>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Scores and outcomes from your finished matches will appear here.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {recentResults.map(({ match, tournament, side }) => {
                  const outcome = getResultOutcome(match, side);
                  const outcomeColor =
                    outcome === "Won"
                      ? "text-emerald-400"
                      : outcome === "Draw"
                        ? "text-amber-400"
                        : "text-rose-400";

                  return (
                    <a
                      key={`${tournament.id}-${match.id}`}
                      href={`/tournaments/${tournament.slug || tournament.id}`}
                      onClick={(e) => {
                        if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                          e.preventDefault();
                          onSelectTournament(tournament);
                        }
                      }}
                      className="px-5 py-3.5 hover:bg-slate-850/60 transition-colors flex items-center justify-between gap-3 min-h-[56px]"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-slate-400 truncate">
                          {tournament.name}
                          {match.roundName ? ` · ${match.roundName}` : ""}
                        </p>
                        <p className="text-sm font-semibold text-slate-100 truncate mt-0.5">
                          {match.playerAName || "TBD"} vs {match.playerBName || "TBD"}
                        </p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p className="text-sm font-bold font-mono text-slate-100">
                          {match.scoreA ?? 0} - {match.scoreB ?? 0}
                        </p>
                        <p className={`text-xs font-semibold ${outcomeColor}`}>{outcome}</p>
                      </div>
                    </a>
                  );
                })}
              </div>
            )}
          </section>

          {notifications.length > 0 && (
            <section
              className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden"
              aria-labelledby="heading-player-updates"
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-slate-300 shrink-0" />
                  <h2 id="heading-player-updates" className="text-sm font-bold text-slate-100">
                    Updates
                  </h2>
                </div>
                <span className="text-xs text-slate-400 tabular-nums">
                  {notifications.length}
                </span>
              </div>
              <div className="divide-y divide-slate-800/80">
                {notifications.slice(0, 3).map((notif) => (
                  <div key={notif.id} className="px-5 py-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-200 truncate">{notif.title}</span>
                      <span className="text-slate-500 tabular-nums shrink-0">
                        {getRelativeTime(notif.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                      {notif.message}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
