/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Tournament, Match, Round, Participant, MatchStatus, UserProfile } from "../types";
import { Trophy, Award, Medal, ChevronDown, ChevronUp, Clock, Compass, Grid, List, Table, Zap, Shield, CheckCircle, Play } from "lucide-react";
import { getFinalPlacements } from "../utils/tournamentEngine";
import { BracketMatchCard, isMyMatch, isUserInParticipant } from "./BracketView";
import { RoundRobinMatrix } from "./RoundRobinMatrix";

interface RoundRobinViewProps {
  tournament: Tournament;
  onMatchClick: (match: Match) => void;
  onViewProfile?: (id: string, type: 'player' | 'team', nameFallback?: string, matchContext?: any) => void;
  isOrganizer: boolean;
  currentUser?: UserProfile | null;
}

export const RoundRobinView: React.FC<RoundRobinViewProps> = ({
  tournament,
  onMatchClick,
  onViewProfile,
  isOrganizer,
  currentUser = null
}) => {
  const [activeTab, setActiveTab] = React.useState<string>("matrix");
  const [collapsedRounds, setCollapsedRounds] = React.useState<Record<number, boolean>>({});
  const [briefHighlightMatchId, setBriefHighlightMatchId] = React.useState<string | null>(null);

  const rounds = tournament.rounds || [];
  const participants = tournament.participants || [];

  // Collapsed status check helper
  const isRoundCollapsed = (roundNumber: number) => {
    return !!collapsedRounds[roundNumber];
  };

  const toggleRoundCollapse = (roundNumber: number) => {
    setCollapsedRounds(prev => ({
      ...prev,
      [roundNumber]: !prev[roundNumber]
    }));
  };

  const expandAllRounds = () => {
    setCollapsedRounds({});
  };

  const collapseAllRounds = () => {
    const nextCollapsed: Record<number, boolean> = {};
    rounds.forEach(r => {
      nextCollapsed[r.roundNumber] = true;
    });
    setCollapsedRounds(nextCollapsed);
  };

  // Find My Match functionality
  const userHasMatches = React.useMemo(() => {
    if (!currentUser) return false;
    return rounds.some(r =>
      r.matches.some(m => isMyMatch(m, tournament, currentUser))
    );
  }, [rounds, tournament, currentUser]);

  const handleFindMyMatch = () => {
    if (!currentUser) return;

    // Find the player's first active or upcoming match, or first match
    let targetMatch: Match | null = null;
    let targetRoundNumber = -1;

    // First, look for an active or ready match
    for (const r of rounds) {
      for (const m of r.matches) {
        if (isMyMatch(m, tournament, currentUser) && m.status !== MatchStatus.COMPLETED) {
          targetMatch = m;
          targetRoundNumber = r.roundNumber;
          break;
        }
      }
      if (targetMatch) break;
    }

    // If none, take any completed match
    if (!targetMatch) {
      for (const r of rounds) {
        for (const m of r.matches) {
          if (isMyMatch(m, tournament, currentUser)) {
            targetMatch = m;
            targetRoundNumber = r.roundNumber;
            break;
          }
        }
        if (targetMatch) break;
      }
    }

    if (targetMatch && targetRoundNumber !== -1) {
      // 1. Open target round tab
      setActiveTab(`round-${targetRoundNumber}`);

      // 2. Highlight and scroll
      const matchId = targetMatch.id;
      setBriefHighlightMatchId(matchId);

      setTimeout(() => {
        const element = document.getElementById(`match-card-${matchId}`);
        if (element) {
          element.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 150);

      // Clear highlight after 3 seconds
      setTimeout(() => {
        setBriefHighlightMatchId(null);
      }, 3000);
    }
  };

  // Jump to first unfinished match (for Organizer)
  const handleJumpToUnfinished = () => {
    let targetMatch: Match | null = null;
    let targetRoundNumber = -1;

    for (const r of rounds) {
      for (const m of r.matches) {
        if (m.status !== MatchStatus.COMPLETED) {
          targetMatch = m;
          targetRoundNumber = r.roundNumber;
          break;
        }
      }
      if (targetMatch) break;
    }

    if (targetMatch && targetRoundNumber !== -1) {
      setActiveTab(`round-${targetRoundNumber}`);

      const matchId = targetMatch.id;
      setBriefHighlightMatchId(matchId);

      setTimeout(() => {
        const element = document.getElementById(`match-card-${matchId}`);
        if (element) {
          element.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 150);

      setTimeout(() => {
        setBriefHighlightMatchId(null);
      }, 3000);
    }
  };

  // Jump to first live match shortcut
  const handleJumpToLive = () => {
    let targetMatch: Match | null = null;
    let targetRoundNumber = -1;

    for (const r of rounds) {
      for (const m of r.matches) {
        if (m.status === MatchStatus.LIVE) {
          targetMatch = m;
          targetRoundNumber = r.roundNumber;
          break;
        }
      }
      if (targetMatch) break;
    }

    if (targetMatch && targetRoundNumber !== -1) {
      setActiveTab(`round-${targetRoundNumber}`);

      const matchId = targetMatch.id;
      setBriefHighlightMatchId(matchId);

      setTimeout(() => {
        const element = document.getElementById(`match-card-${matchId}`);
        if (element) {
          element.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 150);

      setTimeout(() => {
        setBriefHighlightMatchId(null);
      }, 3000);
    }
  };

  // Check if there are any live matches in progress
  const hasLiveMatches = React.useMemo(() => {
    return rounds.some(r => r.matches?.some(m => m.status === MatchStatus.LIVE));
  }, [rounds]);

  // Overall Matrix Stats Calculations
  const totalMatches = React.useMemo(() => {
    return rounds.reduce((acc, r) => acc + (r.matches?.length || 0), 0);
  }, [rounds]);

  const completedMatches = React.useMemo(() => {
    return rounds.reduce((acc, r) => acc + (r.matches?.filter(m => m.status === MatchStatus.COMPLETED).length || 0), 0);
  }, [rounds]);

  const remainingMatches = totalMatches - completedMatches;

  const currentRoundText = React.useMemo(() => {
    if (rounds.length > 0) {
      const completedRounds = rounds.filter(r => r?.matches && r.matches.some(m => m?.status === MatchStatus.COMPLETED));
      if (completedRounds.length > 0) {
        const maxCompletedRoundIdx = Math.max(...rounds.map((r, i) => (r?.matches && r.matches.some(m => m?.status === MatchStatus.COMPLETED)) ? i : -1));
        if (maxCompletedRoundIdx >= 0 && maxCompletedRoundIdx < rounds.length) {
          if (maxCompletedRoundIdx < rounds.length - 1) {
            return rounds[maxCompletedRoundIdx + 1]?.name || `Round ${maxCompletedRoundIdx + 2}`;
          } else {
            return rounds[maxCompletedRoundIdx]?.name || `Round ${maxCompletedRoundIdx + 1}`;
          }
        }
      } else {
        return rounds[0]?.name || "Round 1";
      }
    }
    return "N/A";
  }, [rounds]);

  const nextScheduledMatch = React.useMemo(() => {
    for (const r of rounds) {
      for (const m of r.matches) {
        if (m.status !== MatchStatus.COMPLETED) {
          return { match: m, roundName: r.name || `Round ${r.roundNumber}` };
        }
      }
    }
    return null;
  }, [rounds]);

  return (
    <div className="space-y-6 select-none" id="round-robin-view-container">
      {/* Top Controls & Navigation Bar */}
      <div className="sticky top-0 z-30 bg-slate-950/95 backdrop-blur-md border border-slate-800 p-2 sm:p-3 rounded-2xl shadow-lg flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        {/* Navigation Tabs */}
        <div className="flex bg-slate-900 border border-slate-800/60 p-1 rounded-xl w-full md:w-auto">
          <button
            onClick={() => setActiveTab("matrix")}
            className={`flex-1 md:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-xs font-black rounded-lg transition-all uppercase tracking-wider ${
              activeTab === "matrix"
                ? "bg-amber-500 text-slate-950 shadow-md font-extrabold"
                : "text-slate-400 hover:text-slate-200"
            }`}
            id="tab-rr-matrix"
            type="button"
          >
            <Table className="h-3.5 w-3.5 shrink-0" />
            <span>Match Matrix</span>
          </button>
          <button
            onClick={() => setActiveTab("schedule")}
            className={`flex-1 md:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-xs font-black rounded-lg transition-all uppercase tracking-wider ${
              activeTab === "schedule"
                ? "bg-amber-500 text-slate-950 shadow-md font-extrabold"
                : "text-slate-400 hover:text-slate-200"
            }`}
            id="tab-rr-schedule"
            type="button"
          >
            <List className="h-3.5 w-3.5 shrink-0" />
            <span>Round Schedule</span>
          </button>
        </div>

        {/* Dynamic Buttons (Find My Match, Collapse/Expand, etc.) */}
        <div className="flex items-center gap-2 justify-end w-full md:w-auto flex-wrap">
          {activeTab === "schedule" && (
            <>
              <button
                onClick={expandAllRounds}
                className="px-2.5 py-1.5 border border-slate-800 bg-slate-900 text-[10px] sm:text-xs text-slate-400 font-bold hover:text-slate-200 rounded-lg transition cursor-pointer"
                type="button"
              >
                Expand All
              </button>
              <button
                onClick={collapseAllRounds}
                className="px-2.5 py-1.5 border border-slate-800 bg-slate-900 text-[10px] sm:text-xs text-slate-400 font-bold hover:text-slate-200 rounded-lg transition cursor-pointer"
                type="button"
              >
                Collapse All
              </button>
            </>
          )}

          {isOrganizer && activeTab === "schedule" && rounds.length > 0 && (
            <div className="flex gap-2">
              {hasLiveMatches && (
                <button
                  onClick={handleJumpToLive}
                  className="flex items-center gap-1 px-3 py-1.5 sm:py-2 bg-red-600/10 border border-red-500/20 text-red-400 hover:text-red-300 rounded-lg text-[10px] sm:text-xs font-black uppercase tracking-wider transition cursor-pointer animate-pulse"
                  id="btn-organizer-jump-live"
                  type="button"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>Jump To Live</span>
                </button>
              )}
              <button
                onClick={handleJumpToUnfinished}
                className="flex items-center gap-1 px-3 py-1.5 sm:py-2 bg-blue-600/10 border border-blue-500/20 text-blue-400 hover:text-blue-300 rounded-lg text-[10px] sm:text-xs font-black uppercase tracking-wider transition cursor-pointer"
                id="btn-organizer-jump"
                type="button"
              >
                <Compass className="h-3.5 w-3.5" />
                <span>Next Match</span>
              </button>
            </div>
          )}

          {currentUser && userHasMatches && (
            <button
              onClick={handleFindMyMatch}
              className="flex items-center gap-1 px-3 py-1.5 sm:py-2 bg-amber-500/10 border border-amber-500/30 text-amber-400 hover:text-amber-300 hover:bg-amber-500/15 rounded-lg text-[10px] sm:text-xs font-black uppercase tracking-wider transition shadow-[0_0_10px_rgba(245,158,11,0.1)] cursor-pointer"
              id="btn-find-my-match"
              type="button"
            >
              <Zap className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span>Find My Match</span>
            </button>
          )}
        </div>
      </div>

      {/* Tab Content rendering */}
      {activeTab === "matrix" ? (
        <div className="space-y-4 animate-fadeIn" id="rr-matrix-view">
          {participants.length === 0 ? (
            <div className="p-12 border border-dashed border-slate-800 rounded-2xl text-center text-slate-500 text-xs flex flex-col items-center gap-2">
              <Table className="w-8 h-8 text-slate-500" />
              <div>Results will populate as matches are completed.</div>
            </div>
          ) : (
            <div>
              <div className="overflow-x-auto scrollbar-thin border border-slate-800/80 bg-slate-950/40 rounded-2xl p-1">
                <RoundRobinMatrix
                  tournament={tournament}
                  onMatchClick={onMatchClick}
                  isCompact={true}
                />
              </div>

              {/* Matrix Stats Panel */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6 animate-fadeIn">
                {/* Completed Matches Card */}
                <div className="bg-slate-950/60 border border-slate-800/80 p-4 rounded-xl flex items-center gap-3 text-left">
                  <div className="h-10 w-10 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                    <CheckCircle className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500 font-mono uppercase font-bold tracking-wider">Matches Completed</p>
                    <p className="text-lg font-black text-slate-100 mt-0.5">{completedMatches} <span className="text-xs text-slate-500">/ {totalMatches}</span></p>
                  </div>
                </div>

                {/* Remaining Matches Card */}
                <div className="bg-slate-950/60 border border-slate-800/80 p-4 rounded-xl flex items-center gap-3 text-left">
                  <div className="h-10 w-10 rounded-lg bg-blue-500/10 flex items-center justify-center text-blue-400">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500 font-mono uppercase font-bold tracking-wider">Remaining Matches</p>
                    <p className="text-lg font-black text-slate-100 mt-0.5">{remainingMatches}</p>
                  </div>
                </div>

                {/* Current Active Round Card */}
                <div className="bg-slate-950/60 border border-slate-800/80 p-4 rounded-xl flex items-center gap-3 text-left">
                  <div className="h-10 w-10 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-400">
                    <Trophy className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500 font-mono uppercase font-bold tracking-wider">Current Round</p>
                    <p className="text-sm font-black text-slate-200 truncate max-w-[150px] mt-1" title={currentRoundText}>{currentRoundText}</p>
                  </div>
                </div>

                {/* Next Scheduled Match Card */}
                <div className="bg-slate-950/60 border border-slate-800/80 p-4 rounded-xl flex items-center gap-3 col-span-1 text-left">
                  <div className="h-10 w-10 rounded-lg bg-purple-500/10 flex items-center justify-center text-purple-400 shrink-0">
                    <Zap className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] text-slate-500 font-mono uppercase font-bold tracking-wider">Next Match</p>
                    {nextScheduledMatch ? (
                      <button
                        onClick={() => {
                          // Switch to the correct round tab, highlight the match!
                          const rNum = nextScheduledMatch.match.roundNumber;
                          setActiveTab(`round-${rNum}`);
                          setBriefHighlightMatchId(nextScheduledMatch.match.id);
                          setTimeout(() => {
                            const element = document.getElementById(`match-card-${nextScheduledMatch.match.id}`);
                            if (element) {
                              element.scrollIntoView({ behavior: "smooth", block: "center" });
                            }
                          }, 150);
                          setTimeout(() => setBriefHighlightMatchId(null), 3000);
                        }}
                        className="text-xs text-blue-400 font-bold hover:underline truncate block text-left w-full mt-1 cursor-pointer"
                        title={`${nextScheduledMatch.match.playerAName || "TBD"} vs ${nextScheduledMatch.match.playerBName || "TBD"} (${nextScheduledMatch.roundName})`}
                      >
                        <span className="truncate">{nextScheduledMatch.match.playerAName || "TBD"} vs {nextScheduledMatch.match.playerBName || "TBD"}</span>
                      </button>
                    ) : (
                      <p className="text-xs font-semibold text-slate-400 mt-1">None Pending</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : activeTab === "schedule" ? (
        /* Round Schedule tab (List of all rounds) */
        <div className="space-y-4 animate-fadeIn" id="rr-schedule-list-container">
          {rounds.map((round) => {
            const isCollapsed = isRoundCollapsed(round.roundNumber);
            const completedCount = round.matches?.filter(m => m.status === MatchStatus.COMPLETED).length || 0;
            const totalCount = round.matches?.length || 0;
            const isLive = round.matches?.some(m => m.status === MatchStatus.LIVE);
            const isCompleted = totalCount > 0 && completedCount === totalCount;
            const isUpcoming = !isLive && !isCompleted;

            return (
              <div key={round.roundNumber} className="bg-slate-950/40 border border-slate-800 rounded-2xl overflow-hidden" id={`schedule-round-card-${round.roundNumber}`}>
                {/* Round Header (Collapsable Trigger) */}
                <button
                  onClick={() => toggleRoundCollapse(round.roundNumber)}
                  className="w-full flex items-center justify-between p-4 bg-slate-900/40 hover:bg-slate-900/80 transition text-left cursor-pointer"
                  type="button"
                >
                  <div className="flex items-center gap-3">
                    {isCollapsed ? (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronUp className="h-4 w-4 text-slate-400" />
                    )}
                    <div>
                      <h4 className="text-xs sm:text-sm font-black text-slate-100 uppercase tracking-wide">
                        {round.name || `Round ${round.roundNumber}`}
                      </h4>
                      <p className="text-[10px] text-slate-500 font-sans mt-0.5">
                        {totalCount} Matches • {completedCount} Completed
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {isLive && (
                      <span className="flex items-center gap-1.5 text-[8px] bg-red-500/10 border border-red-500/30 text-red-400 font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider animate-pulse">
                        <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                        LIVE
                      </span>
                    )}
                    {isCompleted && (
                      <span className="text-[8px] bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                        ✓ Completed
                      </span>
                    )}
                    {isUpcoming && (
                      <span className="text-[8px] bg-slate-800 border border-slate-700 text-slate-400 font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                        ⏳ Upcoming
                      </span>
                    )}
                  </div>
                </button>

                {/* Round Matches List (Conditionally rendered based on collapse state) */}
                {!isCollapsed && (
                  <div className="p-4 border-t border-slate-800/80 bg-slate-950/10">
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                      {round.matches?.map(match => (
                        <div key={match.id} className="flex items-center justify-center">
                          <BracketMatchCard
                            m={match}
                            scoreRule={tournament.scoreRule || "BRACKET_WINNER_ONLY"}
                            tournamentType={tournament.type || "Solo"}
                            format={tournament.format}
                            onMatchClick={onMatchClick}
                            onViewProfile={onViewProfile}
                            isOrganizer={isOrganizer}
                            tournament={tournament}
                            currentUser={currentUser}
                            briefHighlightMatchId={briefHighlightMatchId}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* Round Tab (Single Round view from searches/finds) */
        (() => {
          const rNum = parseInt(activeTab.replace("round-", ""), 10);
          const round = rounds.find(r => r.roundNumber === rNum);
          if (!round) return null;

          const completedCount = round.matches?.filter(m => m.status === MatchStatus.COMPLETED).length || 0;
          const totalCount = round.matches?.length || 0;
          const isLive = round.matches?.some(m => m.status === MatchStatus.LIVE);
          const isCompleted = totalCount > 0 && completedCount === totalCount;
          const isUpcoming = !isLive && !isCompleted;

          return (
            <div className="space-y-4 animate-fadeIn text-left">
              <div className="bg-slate-950/40 border border-slate-800 p-4 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-xs sm:text-sm font-black text-slate-100 uppercase tracking-wide">
                    {round.name || `Round ${round.roundNumber}`}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-sans mt-0.5">
                    Fixtures and results for this round of the round robin tournament.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono text-slate-400 font-bold bg-slate-900/60 px-2 py-1 rounded border border-slate-800">
                    {completedCount} / {totalCount} Completed
                  </span>
                  {isLive && (
                    <span className="flex items-center gap-1.5 text-[8px] bg-red-500/10 border border-red-500/30 text-red-400 font-extrabold px-2 py-1 rounded-full uppercase tracking-wider animate-pulse">
                      <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                      LIVE
                    </span>
                  )}
                  {isCompleted && (
                    <span className="text-[8px] bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-bold px-2 py-1 rounded-full uppercase tracking-wider">
                      ✓ Completed
                    </span>
                  )}
                  {isUpcoming && (
                    <span className="text-[8px] bg-slate-800 border border-slate-700 text-slate-400 font-bold px-2 py-1 rounded-full uppercase tracking-wider">
                      ⏳ Upcoming
                    </span>
                  )}
                </div>
              </div>

              <div className="p-4 sm:p-5 bg-slate-950/10 border border-slate-850 rounded-2xl">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                  {round.matches?.map(match => (
                    <div key={match.id} className="flex items-center justify-center">
                      <BracketMatchCard
                        m={match}
                        scoreRule={tournament.scoreRule || "BRACKET_WINNER_ONLY"}
                        tournamentType={tournament.type || "Solo"}
                        format={tournament.format}
                        onMatchClick={onMatchClick}
                        onViewProfile={onViewProfile}
                        isOrganizer={isOrganizer}
                        tournament={tournament}
                        currentUser={currentUser}
                        briefHighlightMatchId={briefHighlightMatchId}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })()
      )}
    </div>
  );
};
