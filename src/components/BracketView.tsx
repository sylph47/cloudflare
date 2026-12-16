/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Match, Round, Tournament, TournamentStatus, TournamentFormat, Participant, MatchStatus, ScoreRule, UserProfile } from "../types";
import { Trophy, Star, Users, AlertCircle, ZoomIn, ZoomOut, Maximize2, RotateCcw, ChevronLeft, ChevronRight, Download, Compass, Play, Lock, Clock, SlidersHorizontal, Layers, ChevronDown, ChevronUp, Plus, Minus, MoreVertical } from "lucide-react";
import { getGroupStandings } from "../utils/bracketGenerator";
import { GAME_RULES } from "../utils/gameRules";
import { isMatchPlayable, getMatchLockedReason } from "../utils/lifecycleService";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { SwissView } from "./SwissView";
import { RoundRobinView } from "./RoundRobinView";
import { BattleRoyaleView } from "./BattleRoyaleView";
import { isOnlineOrEsportsTournament } from "../utils/tournamentResourceRules";
import { mapBackendFormatToFrontend } from "../services/api/tournament.service";



export const isUserInParticipant = (pId: string | undefined, pName: string | undefined, participants: Participant[], currentUser: UserProfile | null | undefined): boolean => {
  if (!currentUser || !pId) return false;
  if (pId === currentUser.id) return true;
  if (pName && pName.toLowerCase() === currentUser.name.toLowerCase()) return true;
  const part = participants.find(p => p.id === pId);
  if (part) {
    if (part.id === currentUser.id) return true;
    if (part.email && part.email.toLowerCase() === currentUser.email.toLowerCase()) return true;
    if (part.players?.some(pl => pl.id === currentUser.id)) return true;
  }
  return false;
};

export const isMyMatch = (m: Match, tournament: Tournament, currentUser: UserProfile | null | undefined): boolean => {
  if (!currentUser) return false;
  const isA = isUserInParticipant(m.playerAId, m.playerAName, tournament.participants || [], currentUser);
  const isB = isUserInParticipant(m.playerBId, m.playerBName, tournament.participants || [], currentUser);
  return isA || isB;
};

export interface BracketMatchCardProps {
  m: Match;
  scoreRule: string;
  tournamentType: string;
  format: TournamentFormat;
  onMatchClick: (match: Match) => void;
  onViewProfile?: (id: string, type: 'player' | 'team', nameFallback?: string, matchContext?: any) => void;
  isOrganizer: boolean;
  tournament: Tournament;
  currentUser?: UserProfile | null;
  briefHighlightMatchId?: string | null;
}

export const BracketMatchCard: React.FC<BracketMatchCardProps> = React.memo(({
  m,
  scoreRule,
  tournamentType,
  format,
  onMatchClick,
  onViewProfile,
  isOrganizer,
  tournament,
  currentUser = null,
  briefHighlightMatchId = null
}) => {
  const isCompleted = m.status === MatchStatus.COMPLETED;
  const isLive = m.status === MatchStatus.LIVE;
  const isPlayable = isMatchPlayable(m, tournament);
  
  const isWinnerA = isCompleted && m.winnerAOrB === 'A';
  const isWinnerB = isCompleted && m.winnerAOrB === 'B';

  const hasRealA = m.playerAName && m.playerAName !== "TBD" && m.playerAName !== "BYE";
  const hasRealB = m.playerBName && m.playerBName !== "TBD" && m.playerBName !== "BYE";

  const isPlaceholderA = !hasRealA && m.playerAName !== "BYE" && !!m.placeholderA && m.placeholderA !== "TBD";
  const isPlaceholderB = !hasRealB && m.playerBName !== "BYE" && !!m.placeholderB && m.placeholderB !== "TBD";

  const rawA = hasRealA ? m.playerAName! : (m.playerAName === "BYE" ? "BYE" : (m.placeholderA || "TBD"));
  const rawB = hasRealB ? m.playerBName! : (m.playerBName === "BYE" ? "BYE" : (m.placeholderB || "TBD"));
  
  const isBye = rawA === "BYE" || rawB === "BYE" || m.notes?.toLowerCase().includes("bye") || false;
  const scoreRuleText = m.matchFormat || "Single Match";

  const isHighlighted = briefHighlightMatchId === m.id;
  const myMatch = isMyMatch(m, tournament, currentUser);

  const cardBorderClass = isHighlighted
    ? "border-amber-500 ring-4 ring-amber-500/50 scale-[1.03] z-20 shadow-[0_0_20px_rgba(245,158,11,0.6)]"
    : myMatch
    ? "border-amber-500/85 bg-gradient-to-br from-slate-900 to-amber-950/20 shadow-[0_0_15px_rgba(245,158,11,0.35)]"
    : isLive
    ? "border-amber-600 bg-amber-950/5 shadow-[0_0_12px_rgba(245,158,11,0.2)]"
    : isCompleted
    ? "border-slate-850 bg-slate-950/40 opacity-90"
    : "border-slate-800 bg-slate-950/70 hover:border-slate-700";

  return (
    <div
      className={`w-[190px] rounded-xl border p-2 flex flex-col gap-1 transition-all duration-200 select-none focus-within:ring-2 focus-within:ring-amber-500/40 outline-none relative ${cardBorderClass}`}
      id={`match-card-${m.id}`}
      tabIndex={0}
      aria-label={`Match index ${m.matchIndex !== undefined ? m.matchIndex + 1 : ""}, ${rawA} versus ${rawB}. Status: ${isBye ? "BYE" : m.status}`}
    >
      {/* Personalized Tag */}
      {myMatch && (
        <span className="absolute -top-2 left-1/2 -translate-x-1/2 bg-amber-500 text-slate-950 font-mono text-[8px] font-extrabold px-1.5 py-0.5 rounded-full uppercase tracking-wider shadow border border-amber-400 z-10">
          My Match
        </span>
      )}

      {/* Schedule Bar */}
      {(() => {
        let displayDate = m.date || (m as any).scheduledDate || "";
        let displayTime = m.time || m.estimatedStartTime || "";
        const rawSched = Array.isArray((m as any).schedules) ? (m as any).schedules.find((s: any) => s.status !== 'CANCELLED') : null;
        const venue = m.resource || rawSched?.venue?.name || "";

        const schedTimestamp = (m as any).scheduledTime || rawSched?.scheduledStart;
        if (schedTimestamp) {
          const dt = new Date(schedTimestamp);
          if (!isNaN(dt.getTime())) {
            if (!displayDate) {
              displayDate = dt.toISOString().split('T')[0];
            }
            if (!displayTime) {
              const h = dt.getHours();
              const min = dt.getMinutes();
              const ampm = h >= 12 ? "PM" : "AM";
              const dh = h % 12 === 0 ? 12 : h % 12;
              const dm = String(min).padStart(2, "0");
              displayTime = `${dh}:${dm} ${ampm}`;
            }
          }
        }

        const isScheduled = Boolean(displayDate || displayTime);

        return (
          <div className="flex items-center justify-between text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-900/60 border border-slate-800/60 text-slate-400 mb-0.5">
            {isScheduled ? (
              <div className="flex items-center gap-1 truncate text-slate-300">
                <Clock className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                <span className="truncate">
                  {displayDate ? `${displayDate} ` : ""}{displayTime}
                </span>
              </div>
            ) : (
              <span className="text-slate-500 italic">Unscheduled</span>
            )}
            {venue && (
              <span className="text-[8px] bg-slate-800 px-1 py-0.2 rounded text-slate-400 shrink-0 ml-1">
                {venue}
              </span>
            )}
          </div>
        );
      })()}

      {/* Competitor A Row */}
      <div className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg transition ${
        isWinnerA 
          ? "bg-amber-500/5 text-slate-100" 
          : isCompleted 
          ? "text-slate-500" 
          : "text-slate-200"
      }`}>
        {hasRealA && m.playerAId && m.playerAId !== "TBD" && m.playerAId !== "bye-swiss" ? (
          <a
            href={`/${tournamentType === "Team" ? "teams" : "players"}/${m.playerAId}`}
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                e.preventDefault();
                e.stopPropagation();
                onViewProfile?.(m.playerAId!, tournamentType === "Team" ? "team" : "player", rawA, {
                  opponentName: rawB,
                  opponentId: m.playerBId || undefined,
                  tournamentName: tournament.name,
                  roundName: m.roundName || `Round ${m.roundNumber}`,
                  matchFormat: scoreRuleText,
                  scoreA: m.scoreA,
                  scoreB: m.scoreB,
                  status: m.status,
                  matchId: m.id,
                  playerAName: rawA,
                  playerBName: rawB,
                  playerAId: m.playerAId,
                  playerBId: m.playerBId
                });
              }
            }}
            className="flex items-center gap-1 min-w-0 flex-1 text-left select-text focus:outline-none cursor-pointer hover:text-amber-400"
            title={`View ${rawA} profile`}
          >
            {isWinnerA && <Trophy className="h-3 w-3 text-amber-400 shrink-0" />}
            <span className={`text-[11px] font-semibold truncate ${
              isWinnerA ? "text-amber-300 font-bold" : ""
            }`}>
              {rawA}
            </span>
          </a>
        ) : (
          <div className="flex items-center gap-1 min-w-0 flex-1 text-left select-text cursor-default">
            {isWinnerA && <Trophy className="h-3 w-3 text-amber-400 shrink-0" />}
            <span className={`truncate ${
              isPlaceholderA 
                ? "text-[10px] italic text-slate-400 font-medium" 
                : isBye 
                ? "text-[10px] text-purple-400 font-bold uppercase tracking-wider" 
                : "text-[11px] font-semibold text-slate-500"
            }`}>
              {rawA}
            </span>
          </div>
        )}
        <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded min-w-[18px] text-center ${
          isWinnerA 
            ? "text-amber-400 bg-amber-500/10 border border-amber-500/20" 
            : isCompleted 
            ? "text-slate-500 bg-slate-900/40" 
            : "text-slate-400 bg-slate-900/50"
        }`}>
          {scoreRule === "BRACKET_WINNER_ONLY"
            ? (isCompleted ? (isWinnerA ? "✓" : "-") : "-")
            : (m.scoreA !== undefined && m.scoreA !== null ? m.scoreA : "-")
          }
        </span>
      </div>

      {/* Center Action Button / VS badge */}
      <div className="relative h-4 flex items-center justify-center my-0.5">
        <div className="w-full border-t border-slate-900/60" />
        <button
          onClick={(e) => {
            e.stopPropagation();
            onMatchClick(m);
          }}
          className={`absolute bg-slate-900 hover:bg-slate-800 hover:text-amber-400 hover:scale-105 active:scale-95 text-[9px] font-extrabold border rounded-full h-4 px-2 flex items-center justify-center gap-1 cursor-pointer transition-all z-10 select-none shadow-md ${
            isLive 
              ? "text-amber-400 border-amber-500/50 shadow-[0_0_8px_rgba(245,158,11,0.3)] animate-pulse" 
              : "text-slate-500 border-slate-800"
          }`}
          title="Click to view/manage match"
          type="button"
        >
          {isCompleted ? (
            <span className="flex items-center gap-1">
              <span className="text-[8px] text-amber-400 font-bold">✓ VS</span>
            </span>
          ) : isLive ? (
            <span className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-ping" />
              <span className="text-red-400 font-bold uppercase tracking-wider text-[7px]">LIVE</span>
            </span>
          ) : isBye ? (
            <span className="text-[8px] text-purple-400 uppercase font-bold">BYE</span>
          ) : (!isPlayable && !isCompleted) ? (
            <span className="flex items-center gap-1 text-[8px] text-slate-400">
              <Lock className="h-2 w-2 text-slate-400" />
              <span>VS</span>
            </span>
          ) : (
            <span>VS</span>
          )}
        </button>
      </div>

      {/* Competitor B Row */}
      <div className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg transition ${
        isWinnerB 
          ? "bg-amber-500/5 text-slate-100" 
          : isCompleted 
          ? "text-slate-500" 
          : "text-slate-200"
      }`}>
        {hasRealB && m.playerBId && m.playerBId !== "TBD" && m.playerBId !== "bye-swiss" ? (
          <a
            href={`/${tournamentType === "Team" ? "teams" : "players"}/${m.playerBId}`}
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                e.preventDefault();
                e.stopPropagation();
                onViewProfile?.(m.playerBId!, tournamentType === "Team" ? "team" : "player", rawB, {
                  opponentName: rawA,
                  opponentId: m.playerAId || undefined,
                  tournamentName: tournament.name,
                  roundName: m.roundName || `Round ${m.roundNumber}`,
                  matchFormat: scoreRuleText,
                  scoreA: m.scoreA,
                  scoreB: m.scoreB,
                  status: m.status,
                  matchId: m.id,
                  playerAName: rawA,
                  playerBName: rawB,
                  playerAId: m.playerAId,
                  playerBId: m.playerBId
                });
              }
            }}
            className="flex items-center gap-1 min-w-0 flex-1 text-left select-text focus:outline-none cursor-pointer hover:text-amber-400"
            title={`View ${rawB} profile`}
          >
            {isWinnerB && <Trophy className="h-3 w-3 text-amber-400 shrink-0" />}
            <span className={`text-[11px] font-semibold truncate ${
              isWinnerB ? "text-amber-300 font-bold" : ""
            }`}>
              {rawB}
            </span>
          </a>
        ) : (
          <div className="flex items-center gap-1 min-w-0 flex-1 text-left select-text cursor-default">
            {isWinnerB && <Trophy className="h-3 w-3 text-amber-400 shrink-0" />}
            <span className={`truncate ${
              isPlaceholderB 
                ? "text-[10px] italic text-slate-400 font-medium" 
                : isBye 
                ? "text-[10px] text-purple-400 font-bold uppercase tracking-wider" 
                : "text-[11px] font-semibold text-slate-500"
            }`}>
              {rawB}
            </span>
          </div>
        )}
        <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded min-w-[18px] text-center ${
          isWinnerB 
            ? "text-amber-400 bg-amber-500/10 border border-amber-500/20" 
            : isCompleted 
            ? "text-slate-500 bg-slate-900/40" 
            : "text-slate-400 bg-slate-900/50"
        }`}>
          {scoreRule === "BRACKET_WINNER_ONLY"
            ? (isCompleted ? (isWinnerB ? "✓" : "-") : "-")
            : (m.scoreB !== undefined && m.scoreB !== null ? m.scoreB : "-")
          }
        </span>
      </div>
    </div>
  );
});

BracketMatchCard.displayName = "BracketMatchCard";

interface BracketViewProps {
  tournament: Tournament;
  onMatchClick: (match: Match) => void;
  isOrganizer: boolean;
  onGenerateNextSwiss: (tournamentId: string) => void;
  onPropagateGroupPlayoffs: (tournamentId: string, sourceStageId?: string, targetStageId?: string) => Promise<void> | void;
  onViewProfile?: (id: string, type: 'player' | 'team', nameFallback?: string, matchContext?: any) => void;
  onGenerateBracket?: () => void;
  onResetBracket?: () => void;
  currentUser?: UserProfile | null;
}

export const BracketView: React.FC<BracketViewProps> = ({
  tournament,
  onMatchClick,
  isOrganizer,
  onGenerateNextSwiss,
  onPropagateGroupPlayoffs,
  onViewProfile,
  onGenerateBracket,
  onResetBracket,
  currentUser = null
}) => {
  const [activeGroupTab, setActiveGroupTab] = React.useState<'groups' | 'playoffs'>('groups');
  const [isPropagatingPlayoffs, setIsPropagatingPlayoffs] = React.useState(false);
  const [propagationError, setPropagationError] = React.useState<string | null>(null);
  const activeStage = 
    tournament.stages?.find(s => s.id === tournament.currentStageId) ||
    tournament.stages?.find(s => s.status === TournamentStatus.LIVE) ||
    tournament.stages?.[0];

  const resolvedStageFormat = activeStage?.format ? mapBackendFormatToFrontend(activeStage.format) : undefined;
  const isStageGroup = resolvedStageFormat === TournamentFormat.GROUP_STAGE_PLAYOFFS ||
                       Boolean(activeStage?.groups && activeStage.groups.length > 0);

  const resolvedTournament = (tournament.format === TournamentFormat.MULTI_STAGE && activeStage) ? {
    ...tournament,
    format: isStageGroup ? TournamentFormat.GROUP_STAGE_PLAYOFFS : (resolvedStageFormat || tournament.format),
    status: activeStage.status || tournament.status,
    defaultMatchFormat: activeStage.matchFormat || activeStage.ruleSet?.matchFormat || tournament.defaultMatchFormat,
    rounds: activeStage.rounds || [],
    groups: isStageGroup
      ? ((activeStage.groups && activeStage.groups.length > 0) ? activeStage.groups : tournament.groups?.filter(g => !g.stageId || g.stageId === activeStage.id))
      : activeStage.groups,
    playoffRounds: activeStage.playoffRounds,
    championId: activeStage.championId || tournament.championId,
    runnerUpId: activeStage.runnerUpId || tournament.runnerUpId
  } : tournament;

  const isOnline = isOnlineOrEsportsTournament(tournament);

  const { rounds = [], format: originalFormat, status, participants = [] } = resolvedTournament;
  const isTournamentCompleted =
    tournament.status === TournamentStatus.COMPLETED ||
    String(tournament.status).toUpperCase() === "COMPLETED";
  const rawFormat = resolvedTournament.format;
  const format = (rawFormat === TournamentFormat.BATTLE_ROYALE || (rawFormat as any) === "Battle Royale") ? TournamentFormat.SINGLE_ELIMINATION : rawFormat;

  // New states for Group Stage/Round Robin Match Fixtures UX
  const [selectedGroupFilter, setSelectedGroupFilter] = React.useState<string>("all");
  const [selectedRoundFilter, setSelectedRoundFilter] = React.useState<string>("all");
  const [selectedStatusFilter, setSelectedStatusFilter] = React.useState<string>("all");
  const [isCompactDensity, setIsCompactDensity] = React.useState<boolean>(true);
  const [collapsedGroups, setCollapsedGroups] = React.useState<Set<string>>(new Set());
  const [showViewOptions, setShowViewOptions] = React.useState(false);
  const viewOptionsRef = React.useRef<HTMLDivElement>(null);
  const viewportRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (viewOptionsRef.current && !viewOptionsRef.current.contains(e.target as Node)) {
        setShowViewOptions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const toggleGroupCollapse = (groupId: string) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  };

  // Helper lists for Round Robin and Group Stage Pools
  const allRoundNames = React.useMemo(() => {
    const namesSet = new Set<string>();
    if (format === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
      const gsGroups = (resolvedTournament.groups && resolvedTournament.groups.length > 0)
        ? resolvedTournament.groups
        : (tournament.stages && tournament.stages[0]?.groups && tournament.stages[0].groups.length > 0)
        ? tournament.stages[0].groups
        : [];
      gsGroups.forEach(g => {
        g.rounds?.forEach(r => {
          if (r.name) namesSet.add(r.name);
        });
      });
    } else if (format === TournamentFormat.ROUND_ROBIN) {
      rounds.forEach(r => {
        if (r.name) namesSet.add(r.name);
      });
    }
    return Array.from(namesSet).sort((a, b) => {
      const aNum = parseInt(a.replace(/^\D+/g, ''));
      const bNum = parseInt(b.replace(/^\D+/g, ''));
      if (!isNaN(aNum) && !isNaN(bNum)) return aNum - bNum;
      return a.localeCompare(b);
    });
  }, [resolvedTournament, tournament, format, rounds]);

  interface GroupedMatches {
    groupId: string;
    groupName: string;
    standings: any[];
    rounds: {
      roundNumber: number;
      roundName: string;
      matches: Match[];
    }[];
  }

  const structuredGroupedMatches = React.useMemo(() => {
    const list: GroupedMatches[] = [];

    if (format === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
      const gsGroups = (resolvedTournament.groups && resolvedTournament.groups.length > 0)
        ? resolvedTournament.groups
        : (tournament.stages && tournament.stages[0]?.groups && tournament.stages[0].groups.length > 0)
        ? tournament.stages[0].groups
        : [];
      gsGroups.forEach(g => {
        if (selectedGroupFilter !== "all" && g.id !== selectedGroupFilter) {
          return;
        }

        const groupRoundsFiltered: { roundNumber: number; roundName: string; matches: Match[] }[] = [];

        g.rounds?.forEach(r => {
          if (selectedRoundFilter !== "all" && r.name !== selectedRoundFilter) {
            return;
          }

          let filteredMatches = r.matches || [];
          if (selectedStatusFilter !== "all") {
            filteredMatches = filteredMatches.filter(m => m.status === selectedStatusFilter);
          }

          if (filteredMatches.length > 0) {
            groupRoundsFiltered.push({
              roundNumber: r.roundNumber,
              roundName: r.name,
              matches: filteredMatches
            });
          }
        });

        if (groupRoundsFiltered.length > 0) {
          list.push({
            groupId: g.id,
            groupName: g.name,
            standings: getGroupStandings(g, participants),
            rounds: groupRoundsFiltered
          });
        }
      });
    } else if (format === TournamentFormat.ROUND_ROBIN) {
      const groupRoundsFiltered: { roundNumber: number; roundName: string; matches: Match[] }[] = [];

      rounds.forEach(r => {
        if (selectedRoundFilter !== "all" && r.name !== selectedRoundFilter) {
          return;
        }

        let filteredMatches = r.matches || [];
        if (selectedStatusFilter !== "all") {
          filteredMatches = filteredMatches.filter(m => m.status === selectedStatusFilter);
        }

        if (filteredMatches.length > 0) {
          groupRoundsFiltered.push({
            roundNumber: r.roundNumber,
            roundName: r.name,
            matches: filteredMatches
          });
        }
      });

      if (groupRoundsFiltered.length > 0) {
        list.push({
          groupId: "rr-main-pool",
          groupName: "Round Robin Pool",
          standings: [],
          rounds: groupRoundsFiltered
        });
      }
    }

    return list;
  }, [tournament, format, rounds, selectedGroupFilter, selectedRoundFilter, selectedStatusFilter, participants]);

  const anyMatchReported = React.useMemo(() => {
    const rds = resolvedTournament.rounds || [];
    const grps = resolvedTournament.groups || [];
    const plyoffs = resolvedTournament.playoffRounds || [];

    const hasCompletedRoundMatch = rds.some(r => r.matches?.some(m => m.status === MatchStatus.COMPLETED));
    const hasCompletedGroupMatch = grps.some(g => g.rounds?.some(r => r.matches?.some(m => m.status === MatchStatus.COMPLETED)));
    const hasCompletedPlayoffMatch = plyoffs.some(r => r.matches?.some(m => m.status === MatchStatus.COMPLETED));

    return hasCompletedRoundMatch || hasCompletedGroupMatch || hasCompletedPlayoffMatch;
  }, [resolvedTournament]);

  const championName = React.useMemo(() => {
    if (!tournament.championId) return null;
    return tournament.participants.find(p => p.id === tournament.championId)?.name || tournament.championId;
  }, [tournament.championId, tournament.participants]);

  // Memoize round classifications to prevent repeated filtering on panning and zoom renders
  const { deWinnersRounds, deLosersRounds, deGrandFinalsRound } = React.useMemo(() => {
    if (format !== TournamentFormat.DOUBLE_ELIMINATION) {
      return { deWinnersRounds: [], deLosersRounds: [], deGrandFinalsRound: undefined };
    }

    // Check if any rounds have mixed winners/losers matches or unflagged sides
    const hasMixedRounds = rounds.some(r => {
      const sides = new Set(r.matches?.map(m => m.bracketType || (r.isLosersBracket ? 'losers' : 'winners')));
      return sides.size > 1;
    });

    if (!hasMixedRounds) {
      const wb = rounds.filter(r => !r.isLosersBracket && !r.name?.toLowerCase().includes("loser") && !r.name?.toLowerCase().includes("grand final"));
      const lb = rounds.filter(r => r.isLosersBracket || (r.name?.toLowerCase().includes("loser") && !r.name?.toLowerCase().includes("grand final")));
      const gf = rounds.find(r => r.name?.toLowerCase().includes("grand final") || r.matches?.some(m => m.bracketType === 'grand_final'));
      return { deWinnersRounds: wb, deLosersRounds: lb, deGrandFinalsRound: gf };
    }

    // Defensive partition for any legacy unseparated rounds
    const wbMatches: Match[] = [];
    const lbMatches: Match[] = [];
    const gfMatches: Match[] = [];

    rounds.forEach(r => {
      r.matches?.forEach(m => {
        if (m.bracketType === 'grand_final' || m.id?.startsWith('GF-') || r.name?.toLowerCase().includes("grand final")) {
          gfMatches.push(m);
        } else if (m.bracketType === 'losers' || m.id?.startsWith('LB-') || r.isLosersBracket || r.name?.toLowerCase().includes("loser")) {
          lbMatches.push(m);
        } else {
          wbMatches.push(m);
        }
      });
    });

    const groupMatchesIntoRounds = (matches: Match[], isLB: boolean) => {
      const map = new Map<number, { name: string; matches: Match[] }>();
      matches.forEach(m => {
        const rNum = m.roundNumber || 1;
        if (!map.has(rNum)) {
          map.set(rNum, { name: m.roundName || (isLB ? `Losers Round ${rNum}` : `Winners Round ${rNum}`), matches: [] });
        }
        map.get(rNum)!.matches.push(m);
      });
      return Array.from(map.entries())
        .sort(([a], [b]) => a - b)
        .map(([roundNumber, { name, matches }]) => ({
          roundNumber,
          name,
          matches,
          isLosersBracket: isLB,
        }));
    };

    const wb = groupMatchesIntoRounds(wbMatches, false);
    const lb = groupMatchesIntoRounds(lbMatches, true);
    const gf = gfMatches.length > 0 ? {
      roundNumber: (wb.length || 0) + (lb.length || 0) + 1,
      name: "Grand Finals",
      matches: gfMatches,
      isLosersBracket: false
    } : undefined;

    return { deWinnersRounds: wb, deLosersRounds: lb, deGrandFinalsRound: gf };
  }, [rounds, format]);

  const seWinnersRounds = React.useMemo(() => {
    if (format !== TournamentFormat.SINGLE_ELIMINATION) return [];
    return rounds.filter(r => !r.isLosersBracket);
  }, [rounds, format]);

  // Load saved scale if practical to preserve previous viewport states
  const [scale, setScale] = React.useState(() => {
    try {
      const saved = sessionStorage.getItem(`bracket-scale-${tournament.id}`);
      return saved ? parseFloat(saved) : 0.85; // default slightly zoomed out
    } catch (e) {
      return 0.85;
    }
  });

  React.useEffect(() => {
    try {
      sessionStorage.setItem(`bracket-scale-${tournament.id}`, scale.toString());
    } catch (e) {}
  }, [scale, tournament.id]);

  const [isExporting, setIsExporting] = React.useState(false);
  const [briefHighlightMatchId, setBriefHighlightMatchId] = React.useState<string | null>(null);

  const [userHasZoomed, setUserHasZoomed] = React.useState(false);

  const showZoomControls = React.useMemo(() => {
    const pCount = participants.length || 0;
    return pCount > 8;
  }, [participants.length]);

  const focusOnMatch = React.useCallback((matchId: string) => {
    const cardElement = document.getElementById(`match-card-${matchId}`);
    if (cardElement) {
      const targetScale = 1.15; // Elegant slight zoom on focus
      setScale(targetScale);

      // Smooth scroll the target card into the center of the scroll container
      cardElement.scrollIntoView({
        behavior: "smooth",
        block: "center",
        inline: "center",
      });

      setBriefHighlightMatchId(matchId);
      const timer = setTimeout(() => {
        setBriefHighlightMatchId(null);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, []);

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mId = params.get("matchId") || params.get("focusMatchId");
    if (mId) {
      const timer = setTimeout(() => {
        focusOnMatch(mId);
      }, 1000); // Allow complete mount & render
      return () => clearTimeout(timer);
    } else if (currentUser) {
      // Find current user's next or live match
      const userMatches: Match[] = [];
      rounds.forEach(r => {
        r.matches.forEach(m => {
          const isA = isUserInParticipant(m.playerAId, m.playerAName, participants, currentUser);
          const isB = isUserInParticipant(m.playerBId, m.playerBName, participants, currentUser);
          if (isA || isB) {
            userMatches.push(m);
          }
        });
      });

      const activeMatch = userMatches.find(m => m.status === MatchStatus.LIVE) || 
                          userMatches.find(m => m.status === MatchStatus.READY || m.status === MatchStatus.SCHEDULED);

      if (activeMatch) {
        const timer = setTimeout(() => {
          focusOnMatch(activeMatch.id);
        }, 1200);
        return () => clearTimeout(timer);
      }
    }
  }, [focusOnMatch, currentUser, rounds, participants]);

  // Scale Ref to allow non-passive event handlers to retrieve up-to-date state values
  const scaleRef = React.useRef(scale);

  React.useEffect(() => {
    scaleRef.current = scale;
  }, [scale]);

  React.useEffect(() => {
    const element = viewportRef.current;
    if (!element) return;

    let initialDist: number | null = null;
    let initialScale = 1.0;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        initialDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        initialScale = scaleRef.current;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && initialDist !== null) {
        if (e.cancelable) e.preventDefault();
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const ratio = dist / initialDist;
        const newScale = Math.min(Math.max(initialScale * ratio, 0.45), 2.5);
        setScale(newScale);
        setUserHasZoomed(true);
      }
    };

    const handleTouchEnd = () => {
      initialDist = null;
    };

    const handleWheelRaw = (e: WheelEvent) => {
      if (e.ctrlKey) {
        if (e.cancelable) e.preventDefault();
        const zoomFactor = 0.05;
        const direction = e.deltaY < 0 ? 1 : -1;
        const curScale = scaleRef.current;
        const newScale = Math.min(Math.max(curScale + direction * zoomFactor, 0.45), 2.5);
        setScale(newScale);
        setUserHasZoomed(true);
      }
    };

    element.addEventListener('touchstart', handleTouchStart, { passive: false });
    element.addEventListener('touchmove', handleTouchMove, { passive: false });
    element.addEventListener('touchend', handleTouchEnd);
    element.addEventListener('touchcancel', handleTouchEnd);
    element.addEventListener('wheel', handleWheelRaw, { passive: false });

    return () => {
      element.removeEventListener('touchstart', handleTouchStart);
      element.removeEventListener('touchmove', handleTouchMove);
      element.removeEventListener('touchend', handleTouchEnd);
      element.removeEventListener('touchcancel', handleTouchEnd);
      element.removeEventListener('wheel', handleWheelRaw);
    };
  }, []);



  const hasRounds = !!((rounds && rounds.length > 0) || (resolvedTournament.groups && resolvedTournament.groups.length > 0) || (resolvedTournament.playoffRounds && resolvedTournament.playoffRounds.length > 0));

  if (status === TournamentStatus.SETUP && !hasRounds) {
    const isSubsequentStage =
      tournament.format === TournamentFormat.MULTI_STAGE &&
      Boolean(activeStage) &&
      (activeStage!.participantSource === 'previous_stage' || (activeStage!.order ?? 1) > 1);
    const stageQualifiedIds = activeStage?.qualifiedParticipantIds || [];
    const stageSetupParticipants = isSubsequentStage
      ? participants.filter(p => stageQualifiedIds.includes(p.id) || (p.registrationId && stageQualifiedIds.includes(p.registrationId)))
      : participants;

    const isTournamentCreated = true;
    const isParticipantsAdded = isSubsequentStage
      ? stageSetupParticipants.length >= 2
      : participants.length >= 2;
    const isRegistrationClosed = !tournament.isRegistrationOpen;
    const isCheckinsComplete = isSubsequentStage
      ? stageSetupParticipants.length >= 2
      : (participants.length >= 2 && participants.every(p => p.registrationApproved));
    const isBracketGenerated = false;

    const checklist = [
      { id: "created", label: isSubsequentStage ? `Stage Ready (${activeStage?.name || 'Next Stage'})` : "Tournament Created", completed: isTournamentCreated, detail: isSubsequentStage ? `Stage format: ${activeStage?.format} (${resolvedTournament.defaultMatchFormat || 'BO1'})` : `Created successfully as "${tournament.name}"` },
      { id: "participants", label: isSubsequentStage ? "Stage Qualifiers Advanced" : "Participants Added", completed: isParticipantsAdded, detail: isSubsequentStage ? (stageSetupParticipants.length > 0 ? `${stageSetupParticipants.length} qualified participant(s) persisted from previous stage` : "Complete and advance the previous stage to populate qualified participants") : `${participants.length} / ${tournament.maxParticipants} slots filled (minimum 2 required)` },
      { id: "registration", label: "Registration Closed", completed: isRegistrationClosed, detail: isRegistrationClosed ? "Roster is locked for matches" : "Registration is currently OPEN" },
      { id: "checkins", label: isSubsequentStage ? "Stage Qualification Verified" : "Check-ins Complete", completed: isCheckinsComplete, detail: isSubsequentStage ? (isCheckinsComplete ? "Qualified competitors verified by backend standings" : "Awaiting previous stage completion & advancement") : (isCheckinsComplete ? "All players are confirmed and approved" : "Approve all participant entries in the 'Participants' tab") },
      { id: "bracket", label: "Generate Bracket", completed: isBracketGenerated, detail: isSubsequentStage ? "Click the button below to generate this stage's bracket from persisted qualifiers" : "Click the primary button below to analyze registered entries and generate matches" },
    ];

    const completedCount = checklist.filter(item => item.completed).length;

    return (
      <div className="max-w-3xl mx-auto py-8 px-4 space-y-6" id="bracket-setup-state">
        {/* Empty Bracket Heading */}
        <div className="flex flex-col items-center justify-center text-center p-6 bg-slate-950/20 border border-slate-800 rounded-2xl">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-950 border border-blue-800 text-blue-400 mb-3 animate-pulse">
            <Trophy className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-slate-100">Bracket Roster Pending</h3>
          <p className="mt-1.5 text-xs text-slate-400 max-w-md leading-relaxed">
            Matches and visual bracket tree will generate as soon as you complete the setup sequence.
          </p>
        </div>

        {/* Setup Checklist Panel */}
        <div className="border border-slate-800 bg-slate-950 p-6 rounded-2xl space-y-4 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-850 pb-3">
            <div>
              <h4 className="text-xs font-bold text-slate-300 font-mono tracking-wider uppercase">Bracket Setup Checklist</h4>
              <p className="text-[10px] text-slate-500 font-mono mt-0.5">FOLLOW THESE STEPS TO START THE BRACKET</p>
            </div>
            <span className="text-[10px] bg-blue-950/60 border border-blue-900/50 px-2.5 py-1 rounded-lg text-blue-400 font-mono font-bold">
              {completedCount} / {checklist.length} COMPLETE
            </span>
          </div>

          <div className="space-y-3">
            {checklist.map((item, index) => (
              <div
                key={item.id}
                className={`flex items-start gap-3 p-3 rounded-xl border transition ${
                  item.completed
                    ? "border-emerald-900/30 bg-emerald-950/10 text-emerald-300"
                    : "border-slate-850 bg-slate-950/40 text-slate-400"
                }`}
              >
                <div className="mt-0.5 shrink-0">
                  {item.completed ? (
                    <div className="h-4 w-4 rounded-full bg-emerald-500/20 border border-emerald-500 flex items-center justify-center">
                      <span className="text-[10px] font-black text-emerald-400 leading-none">✓</span>
                    </div>
                  ) : (
                    <div className="h-4 w-4 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center">
                      <span className="text-[9px] font-bold text-slate-400 leading-none">{index + 1}</span>
                    </div>
                  )}
                </div>
                <div className="text-left space-y-0.5">
                  <p className={`text-xs font-bold ${item.completed ? "text-emerald-200" : "text-slate-300"}`}>
                    {item.label}
                  </p>
                  <p className="text-[10px] text-slate-400 leading-normal">
                    {item.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {isOrganizer && onGenerateBracket && (
            <div className="pt-4 border-t border-slate-850 flex justify-end">
              <button
                onClick={onGenerateBracket}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white transition flex items-center gap-1.5 shadow cursor-pointer"
                id="btn-checklist-generate-bracket"
                title="Generate bracket and start tournament"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Generate Bracket Match Tree</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const jumpToCurrentRound = () => {
    const rounds = tournament.rounds || [];
    let activeRoundIdx = -1;
    for (let i = 0; i < rounds.length; i++) {
      if (rounds[i]?.matches && rounds[i].matches.some(m => m?.status === MatchStatus.LIVE || m?.status === MatchStatus.PENDING || m?.status === MatchStatus.READY)) {
        activeRoundIdx = i;
        break;
      }
    }
    
    const activeRoundNumber = activeRoundIdx !== -1 ? rounds[activeRoundIdx].roundNumber : (rounds[0]?.roundNumber || 1);
    
    const element = document.getElementById(`winners-round-${activeRoundNumber}`) || 
                    document.getElementById(`playoff-round-${activeRoundNumber}`) ||
                    document.getElementById(`losers-round-${activeRoundNumber}`);
    
    if (element) {
      setScale(1.0);
      element.scrollIntoView({
        behavior: "smooth",
        block: "center",
        inline: "center",
      });
    }
  };

  const zoomToFinal = () => {
    const element = document.getElementById("bracket-champion-card") || 
                    document.getElementById("playoff-champion-card") ||
                    document.getElementById("grand-finals-round");
    if (element) {
      setScale(1.2);
      element.scrollIntoView({
        behavior: "smooth",
        block: "center",
        inline: "center",
      });
    }
  };

  const fitToScreen = React.useCallback((retryCount = 0) => {
    const scrollContainer = document.getElementById("bracket-scroll-container");
    if (scrollContainer) {
      setScale(0.85); // Clean default zoom
      setUserHasZoomed(false);
      scrollContainer.scrollTo({
        left: 0,
        top: 0,
        behavior: "smooth"
      });
    }
  }, []);

  // Auto fit on first load for all interactive formats
  const lastAutoFittedRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    const isInteractive = format !== TournamentFormat.ROUND_ROBIN;
    
    if (isInteractive) {
      const key = `${tournament.id}-${format}-${activeGroupTab}-${rounds.length}`;
      if (lastAutoFittedRef.current !== key) {
        const timer = setTimeout(() => {
          fitToScreen();
          lastAutoFittedRef.current = key;
        }, 300);
        return () => clearTimeout(timer);
      }
    }
  }, [format, activeGroupTab, tournament.id, rounds.length, fitToScreen]);

  const handleExport = async (formatType: 'png' | 'pdf') => {
    const element = document.getElementById("bracket-transform-plane");
    if (!element) return;

    setIsExporting(true);
    try {
      // Temporarily store current transform state
      const currentScale = scale;

      // Reset transform so html2canvas renders full, un-shrunk dimensions correctly
      element.style.transform = "none";
      element.style.position = "static";

      // Allow a tiny delay for DOM to lay out fully
      await new Promise(resolve => setTimeout(resolve, 200));

      const canvas = await html2canvas(element, {
        backgroundColor: "#020617", // slate-950 color matching theme
        scale: 2, // Higher scale for high resolution
        logging: false,
        useCORS: true,
        allowTaint: true,
      });

      // Restore original transform
      element.style.transform = `scale(${currentScale})`;
      element.style.position = "";

      if (formatType === 'png') {
        const image = canvas.toDataURL("image/png");
        const link = document.createElement("a");
        link.download = `${tournament.name.toLowerCase().replace(/\s+/g, "-")}-bracket.png`;
        link.href = image;
        link.click();
      } else {
        const pdf = new jsPDF("l", "mm", "a4"); // Landscape
        
        // Add image to PDF, keeping ratio
        const pdfWidth = 287;
        const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
        pdf.addImage(canvas.toDataURL("image/png"), "PNG", 5, 5, pdfWidth, pdfHeight);
        pdf.save(`${tournament.name.toLowerCase().replace(/\s+/g, "-")}-bracket.pdf`);
      }
    } catch (error) {
      console.error("Failed to export bracket:", error);
    } finally {
      setIsExporting(false);
    }
  };

  // --- RENDERING ROUTINES BY FORMAT ---

  // Helper match card wrapper calling memoized component

  // Helper match card wrapper calling memoized component
  const renderMatchCard = (m: Match) => {
    const scoreRule = tournament.scoreRule || (GAME_RULES[tournament.game]?.scoreRule) || "BEST_OF_SERIES";
    return (
      <BracketMatchCard
        key={m.id}
        m={m}
        scoreRule={scoreRule}
        tournamentType={tournament.type}
        format={format}
        onMatchClick={onMatchClick}
        onViewProfile={onViewProfile}
        isOrganizer={isOrganizer}
        tournament={tournament}
        currentUser={currentUser}
        briefHighlightMatchId={briefHighlightMatchId}
      />
    );
  };

  const renderRROrGroupStageMatches = (isGroupStage: boolean) => {
    const gsGroups = (resolvedTournament.groups && resolvedTournament.groups.length > 0)
      ? resolvedTournament.groups
      : (tournament.stages && tournament.stages[0]?.groups && tournament.stages[0].groups.length > 0)
      ? tournament.stages[0].groups
      : [];
    const groupStageComplete = isGroupStage && gsGroups.length > 0 && gsGroups.every(g => (g?.rounds?.length || 0) > 0 && g?.rounds?.every(r => r?.matches?.every(m => m?.status === MatchStatus.COMPLETED)));
    const gsPlayoffs = resolvedTournament.playoffRounds || [];
    const isPlayoffPopulated = gsPlayoffs.length > 0 && gsPlayoffs[0]?.matches?.some(m => m?.playerAId || m?.playerBId);

    const handlePropagateClick = async () => {
      setPropagationError(null);
      setIsPropagatingPlayoffs(true);
      try {
        await onPropagateGroupPlayoffs(tournament.id, activeStage?.id);
      } catch (err: any) {
        setPropagationError(err?.message || "Failed to propagate playoffs on server.");
      } finally {
        setIsPropagatingPlayoffs(false);
      }
    };

    return (
      <div className="space-y-6" id="rr-gs-fixtures-view">
        {propagationError && (
          <div className="p-3.5 rounded-xl border border-red-800/80 bg-red-950/30 text-red-300 text-xs flex items-start justify-between gap-3 max-w-3xl" id="playoff-propagation-error">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
              <span>{propagationError}</span>
            </div>
            <button
              type="button"
              onClick={() => setPropagationError(null)}
              className="text-red-400 hover:text-red-200 text-[10px] font-bold uppercase cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Stage-level alert for seeding playoffs, if in group stage */}
        {isGroupStage && isOrganizer && groupStageComplete && !isPlayoffPopulated && (
          <div className="p-4 rounded-xl border border-emerald-850 bg-emerald-950/20 flex flex-col sm:flex-row items-center justify-between gap-4 max-w-3xl animate-fadeIn">
            <div>
              <h4 className="text-xs font-bold text-emerald-300">Group pools completed!</h4>
              <p className="text-[11px] text-emerald-400 font-sans mt-0.5">
                Advance verified qualifiers and generate the playoffs bracket.
              </p>
            </div>
            <button
              type="button"
              onClick={handlePropagateClick}
              disabled={isPropagatingPlayoffs}
              className="px-4 py-2 bg-emerald-700 text-white rounded-lg text-xs font-bold hover:bg-emerald-800 disabled:opacity-60 disabled:cursor-not-allowed transition shadow cursor-pointer"
              id="btn-propagate-gs"
            >
              {isPropagatingPlayoffs ? "Advancing..." : "Seed Playoffs Bracket"}
            </button>
          </div>
        )}

        {/* Header summary panel */}
        <div className="border border-slate-800 bg-slate-950/20 rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-slate-200">
              {isGroupStage ? "Group Stage Pools" : "Round Robin Tournament Fixtures"}
            </h3>
            <p className="text-xs text-slate-400 font-sans mt-1">
              {isGroupStage 
                ? "Compete inside assigned group pools. Top players advance to the championship playoffs phase." 
                : "All competitors face off against each other. Real-time ranking results are available in the Standings tab."
              }
            </p>
          </div>
          <div className="flex gap-2.5 font-mono text-xs">
            <span className="bg-slate-950 text-slate-300 border border-slate-800 px-3 py-1.5 rounded-xl">
              Pools: <span className="text-blue-400 font-bold">{isGroupStage ? gsGroups.length : 1}</span>
            </span>
            <span className="bg-slate-950 text-slate-300 border border-slate-800 px-3 py-1.5 rounded-xl">
              Rounds: <span className="text-blue-400 font-bold">{isGroupStage ? (gsGroups[0]?.rounds?.length || 0) : rounds.length}</span>
            </span>
          </div>
        </div>

        {/* Group Standings Summary Cards (only for group stage) */}
        {isGroupStage && gsGroups.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {gsGroups.map(group => {
              const standings = getGroupStandings(group, participants);
              return (
                <div key={group.id} className="border border-slate-800 bg-slate-950/30 p-4 rounded-2xl shadow-sm flex flex-col transition-all hover:border-slate-700">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2 mb-2">
                    <h4 className="text-xs font-extrabold text-slate-200 tracking-wider uppercase font-mono">
                      {group.name} Rank
                    </h4>
                    <span className="text-[9px] font-mono text-slate-500 font-bold uppercase">
                      {standings.length} Teams
                    </span>
                  </div>
                  <table className="w-full text-left text-xs font-sans">
                    <thead>
                      <tr className="border-b border-slate-900 font-mono text-[9px] text-slate-500 uppercase">
                        <th className="py-1 w-8">Pos</th>
                        <th className="py-1">Competitor</th>
                        <th className="py-1 text-right w-12">W-L</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900">
                      {standings.map((st, idx) => (
                        <tr key={st.id} className="hover:bg-slate-900/30">
                          <td className="py-1.5 font-mono text-slate-400">{idx + 1}</td>
                          <td className="py-1.5 font-bold text-slate-200 truncate max-w-[120px]" title={st.name}>
                            <div className="flex items-center gap-1.5">
                              <span className="truncate">
                                {onViewProfile ? (
                                  <a
                                    href={`/${tournament.type === "Team" ? "teams" : "players"}/${st.id}`}
                                    onClick={(e) => {
                                      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                                        e.preventDefault();
                                        onViewProfile(st.id, tournament.type === "Team" ? "team" : "player", st.name);
                                      }
                                    }}
                                    className="hover:underline hover:text-blue-400 text-left w-full truncate font-bold text-slate-200 focus:outline-none cursor-pointer"
                                  >
                                    {st.name}
                                  </a>
                                ) : (
                                  st.name
                                )}
                              </span>
                              {st.tiebreakReason && (
                                <span className="text-[8px] font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded px-1 shrink-0" title={`Advanced by ${st.tiebreakReason}`}>
                                  {st.tiebreakReason}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-1.5 text-right font-mono text-slate-300 font-medium">{st.wins}-{st.losses}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })}
          </div>
        )}

        {/* Sticky Filter Toolbar */}
        <div className="sticky top-0 z-20 bg-slate-950/90 backdrop-blur border border-slate-800 p-3 rounded-2xl shadow-md flex flex-wrap items-center justify-between gap-4" id="fixtures-sticky-filters">
          <div className="flex flex-wrap items-center gap-3">
            {/* Group Filter */}
            {isGroupStage && (
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-mono font-bold text-slate-500 uppercase tracking-wide">Pool:</span>
                <select
                  value={selectedGroupFilter}
                  onChange={(e) => setSelectedGroupFilter(e.target.value)}
                  className="bg-slate-900 hover:bg-slate-850 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500 transition cursor-pointer"
                >
                  <option value="all">All Groups</option>
                  {gsGroups.map(g => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Round Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-mono font-bold text-slate-500 uppercase tracking-wide">Round:</span>
              <select
                value={selectedRoundFilter}
                onChange={(e) => setSelectedRoundFilter(e.target.value)}
                className="bg-slate-900 hover:bg-slate-850 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500 transition cursor-pointer"
              >
                <option value="all">All Rounds</option>
                {allRoundNames.map(name => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-mono font-bold text-slate-500 uppercase tracking-wide">Status:</span>
              <select
                value={selectedStatusFilter}
                onChange={(e) => setSelectedStatusFilter(e.target.value)}
                className="bg-slate-900 hover:bg-slate-850 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500 transition cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value={MatchStatus.LOCKED}>Locked</option>
                <option value={MatchStatus.READY}>Ready</option>
                <option value={MatchStatus.SCHEDULED}>Scheduled</option>
                <option value={MatchStatus.LIVE}>Live</option>
                <option value={MatchStatus.COMPLETED}>Completed</option>
              </select>
            </div>
          </div>

          {/* Density Toggle and Expand/Collapse */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsCompactDensity(!isCompactDensity)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 hover:text-slate-100 transition cursor-pointer"
              title="Toggle match list row spacing"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-blue-400" />
              <span>{isCompactDensity ? "Compact Layout" : "Comfortable Layout"}</span>
            </button>
          </div>
        </div>

        {/* Full-width organized fixtures list */}
        {structuredGroupedMatches.length === 0 ? (
          <div className="py-12 border border-slate-850 border-dashed rounded-2xl bg-slate-950/10 text-center text-slate-500 text-xs font-sans">
            No matches found matching the filter parameters.
          </div>
        ) : (
          <div className="space-y-8" id="fixtures-groups-list">
            {structuredGroupedMatches.map((groupData) => {
              const isCollapsed = collapsedGroups.has(groupData.groupId);
              const showGroupHeader = isGroupStage; // only show group header if multiple groups

              return (
                <div key={groupData.groupId} className="border border-slate-800 bg-slate-950/20 rounded-2xl overflow-hidden shadow-sm transition-all" id={`group-block-${groupData.groupId}`}>
                  {showGroupHeader && (
                    <button
                      onClick={() => toggleGroupCollapse(groupData.groupId)}
                      className="w-full flex items-center justify-between bg-slate-900/40 hover:bg-slate-900/80 px-5 py-4 border-b border-slate-800 transition text-left cursor-pointer select-none"
                    >
                      <div className="flex items-center gap-2.5">
                        <Layers className="h-4 w-4 text-blue-400" />
                        <h3 className="text-sm font-black text-slate-100 tracking-wider uppercase font-sans">
                          {groupData.groupName}
                        </h3>
                        <span className="text-[10px] bg-blue-950 text-blue-400 px-2 py-0.5 rounded-full font-mono border border-blue-900/40">
                          {groupData.rounds.reduce((acc, r) => acc + r.matches.length, 0)} Matches
                        </span>
                      </div>
                      <div>
                        {isCollapsed ? (
                          <ChevronDown className="h-4 w-4 text-slate-400" />
                        ) : (
                          <ChevronUp className="h-4 w-4 text-slate-400" />
                        )}
                      </div>
                    </button>
                  )}

                  {!isCollapsed && (
                    <div className="p-5 space-y-6">
                      {groupData.rounds.map((roundData) => (
                        <div key={roundData.roundNumber} className="space-y-3">
                          <div className="flex items-center gap-2 border-b border-slate-850 pb-1.5">
                            <h4 className="text-xs font-mono font-extrabold text-slate-400 uppercase tracking-widest">
                              {roundData.roundName}
                            </h4>
                            <span className="text-[10px] text-slate-500 font-mono">
                              ({roundData.matches.length} matches)
                            </span>
                          </div>

                          {/* Desktop view (Professional Compact Table) */}
                          <div className="hidden md:block overflow-x-auto border border-slate-850 rounded-xl bg-slate-950/40 shadow-sm">
                            <table className="w-full text-left border-collapse">
                              <thead>
                                <tr className="border-b border-slate-850 bg-slate-900/20 font-mono text-[10px] text-slate-500 uppercase">
                                  <th className={`py-2 px-4 ${isCompactDensity ? 'py-1.5' : 'py-2.5'}`}>Round</th>
                                  <th className={`py-2 px-4 ${isCompactDensity ? 'py-1.5' : 'py-2.5'}`}>Time</th>
                                  <th className={`py-2 px-4 text-right w-1/3 ${isCompactDensity ? 'py-1.5' : 'py-2.5'}`}>Player/Team A</th>
                                  <th className={`py-2 px-4 text-center w-24 ${isCompactDensity ? 'py-1.5' : 'py-2.5'}`}>Score</th>
                                  <th className={`py-2 px-4 text-left w-1/3 ${isCompactDensity ? 'py-1.5' : 'py-2.5'}`}>Player/Team B</th>
                                  <th className={`py-2 px-4 text-center w-28 ${isCompactDensity ? 'py-1.5' : 'py-2.5'}`}>Status</th>
                                  {!isOnline && <th className={`py-2 px-4 ${isCompactDensity ? 'py-1.5' : 'py-2.5'}`}>Resource</th>}
                                  <th className={`py-2 px-4 text-right w-24 ${isCompactDensity ? 'py-1.5' : 'py-2.5'}`}>Action</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-900">
                                {roundData.matches.map((m) => {
                                  const isWinnerA = m.status === MatchStatus.COMPLETED && m.winnerAOrB === 'A';
                                  const isWinnerB = m.status === MatchStatus.COMPLETED && m.winnerAOrB === 'B';
                                  const rawA = m.playerAName || "TBD";
                                  const rawB = m.playerBName || "TBD";
                                  const isCompleted = m.status === MatchStatus.COMPLETED;
                                  const isLive = m.status === MatchStatus.LIVE;
                                  const myMatch = isMyMatch(m, tournament, currentUser);

                                  return (
                                    <tr 
                                      key={m.id} 
                                      className={`transition-colors font-sans border-l-2 ${
                                        myMatch 
                                          ? "border-l-amber-500 bg-amber-500/5 hover:bg-amber-500/10" 
                                          : "border-l-transparent hover:bg-slate-900/20"
                                      }`}
                                    >
                                      {/* Round Name */}
                                      <td className={`py-2.5 px-4 font-mono text-[11px] text-slate-400 ${isCompactDensity ? 'py-1.5' : 'py-3'}`}>
                                        {roundData.roundName}
                                      </td>

                                      {/* Time */}
                                      <td className={`py-2.5 px-4 font-mono text-[11px] text-slate-400 ${isCompactDensity ? 'py-1.5' : 'py-3'}`}>
                                        <div className="flex items-center gap-1.5">
                                          <Clock className="h-3 w-3 text-slate-500" />
                                          <span>{m.time || "--:--"}</span>
                                        </div>
                                      </td>

                                      {/* Team A */}
                                      <td className={`py-2.5 px-4 text-right font-semibold text-xs ${isCompactDensity ? 'py-1.5' : 'py-3'}`}>
                                        <div className="flex items-center justify-end gap-1.5">
                                          {isWinnerA && <Trophy className="h-3 w-3 text-emerald-400" />}
                                          {onViewProfile && m.playerAId && m.playerAId !== "TBD" ? (
                                            <a
                                              href={`/${tournament.type === "Team" ? "teams" : "players"}/${m.playerAId}`}
                                              onClick={(e) => {
                                                if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                                                  e.preventDefault();
                                                  onViewProfile(m.playerAId!, tournament.type === "Team" ? "team" : "player", rawA);
                                                }
                                              }}
                                              className={`hover:underline hover:text-blue-400 text-right font-bold truncate focus:outline-none cursor-pointer ${
                                                isWinnerA ? "text-emerald-300 font-extrabold" : "text-slate-300"
                                              }`}
                                            >
                                              {rawA}
                                            </a>
                                          ) : (
                                            <span className={`${isWinnerA ? "text-emerald-300 font-extrabold" : "text-slate-300"}`}>
                                              {rawA}
                                            </span>
                                          )}
                                        </div>
                                      </td>

                                      {/* Score */}
                                      <td className={`py-2.5 px-4 text-center ${isCompactDensity ? 'py-1.5' : 'py-3'}`}>
                                        {isCompleted ? (
                                          <span className="inline-block font-mono font-black text-xs px-2.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-200">
                                            {m.scoreA ?? 0} - {m.scoreB ?? 0}
                                          </span>
                                        ) : (
                                          <span className="font-mono text-[10px] text-slate-500 font-bold uppercase tracking-wider">VS</span>
                                        )}
                                      </td>

                                      {/* Team B */}
                                      <td className={`py-2.5 px-4 text-left font-semibold text-xs ${isCompactDensity ? 'py-1.5' : 'py-3'}`}>
                                        <div className="flex items-center gap-1.5">
                                          {onViewProfile && m.playerBId && m.playerBId !== "TBD" ? (
                                            <a
                                              href={`/${tournament.type === "Team" ? "teams" : "players"}/${m.playerBId}`}
                                              onClick={(e) => {
                                                if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                                                  e.preventDefault();
                                                  onViewProfile(m.playerBId!, tournament.type === "Team" ? "team" : "player", rawB);
                                                }
                                              }}
                                              className={`hover:underline hover:text-blue-400 text-left font-bold truncate focus:outline-none cursor-pointer ${
                                                isWinnerB ? "text-emerald-300 font-extrabold" : "text-slate-300"
                                              }`}
                                            >
                                              {rawB}
                                            </a>
                                          ) : (
                                            <span className={`${isWinnerB ? "text-emerald-300 font-extrabold" : "text-slate-300"}`}>
                                              {rawB}
                                            </span>
                                          )}
                                          {isWinnerB && <Trophy className="h-3 w-3 text-emerald-400" />}
                                        </div>
                                      </td>

                                      {/* Status */}
                                      <td className={`py-2.5 px-4 text-center ${isCompactDensity ? 'py-1.5' : 'py-3'}`}>
                                        <span className={`inline-block text-[9px] px-2 py-0.5 rounded font-bold uppercase tracking-wider ${
                                          isLive 
                                            ? "bg-emerald-900/20 text-emerald-400 animate-pulse border border-emerald-800/40" 
                                            : isCompleted 
                                            ? "bg-slate-900 text-slate-400 border border-slate-800/50" 
                                            : m.status === MatchStatus.READY
                                            ? "bg-blue-950/20 text-blue-400 border border-blue-900/30"
                                            : "bg-slate-950/50 text-slate-500 border border-slate-900"
                                        }`}>
                                          {m.status}
                                        </span>
                                      </td>

                                      {/* Resource */}
                                      {!isOnline && (
                                        <td className={`py-2.5 px-4 font-mono text-[11px] text-slate-400 ${isCompactDensity ? 'py-1.5' : 'py-3'}`}>
                                          {m.resource || "--"}
                                        </td>
                                      )}

                                      {/* Action */}
                                      <td className={`py-2.5 px-4 text-right ${isCompactDensity ? 'py-1.5' : 'py-3'}`}>
                                        <button
                                          onClick={() => onMatchClick(m)}
                                          className={`px-3 py-1 text-xs font-bold rounded-lg transition ${
                                            isOrganizer 
                                              ? "bg-blue-600/10 hover:bg-blue-700 text-blue-400 hover:text-white border border-blue-500/20 hover:border-transparent" 
                                              : "bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800"
                                          } cursor-pointer`}
                                        >
                                          {isOrganizer ? "Manage" : "View"}
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>

                          {/* Mobile view (Match Cards - No nested scroll bar!) */}
                          <div className="block md:hidden space-y-3">
                            {roundData.matches.map((m) => {
                              const isWinnerA = m.status === MatchStatus.COMPLETED && m.winnerAOrB === 'A';
                              const isWinnerB = m.status === MatchStatus.COMPLETED && m.winnerAOrB === 'B';
                              const isCompleted = m.status === MatchStatus.COMPLETED;
                              const isLive = m.status === MatchStatus.LIVE;
                              const myMatch = isMyMatch(m, tournament, currentUser);

                              return (
                                <div
                                  key={m.id}
                                  onClick={() => onMatchClick(m)}
                                  className={`border rounded-xl p-4 space-y-3 transition-all relative ${
                                    myMatch
                                      ? "border-amber-500 bg-gradient-to-br from-slate-900 to-amber-950/20 shadow-md shadow-amber-950/25"
                                      : isLive 
                                      ? "border-emerald-800/60 bg-emerald-950/5 shadow-md shadow-emerald-950/20" 
                                      : "border-slate-850 bg-slate-950/30"
                                  } ${isCompactDensity ? 'p-3' : 'p-4'}`}
                                >
                                  {myMatch && (
                                    <span className="absolute -top-2 left-1/2 -translate-x-1/2 bg-amber-500 text-slate-950 font-mono text-[8px] font-extrabold px-1.5 py-0.5 rounded-full uppercase tracking-wider z-10 border border-amber-400 shadow">
                                      My Match
                                    </span>
                                  )}
                                  {/* Header */}
                                  <div className="flex justify-between items-center border-b border-slate-900 pb-2">
                                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono">
                                      <Clock className="h-3 w-3 text-slate-500" />
                                      <span>{m.time || "--:--"}</span>
                                      {!isOnline && m.resource && (
                                        <>
                                          <span className="text-slate-500">•</span>
                                          <span className="text-blue-400 font-medium">{m.resource}</span>
                                        </>
                                      )}
                                    </div>
                                    <span className={`text-[9px] px-2 py-0.5 rounded font-bold uppercase tracking-wider ${
                                      isLive 
                                        ? "bg-emerald-900/20 text-emerald-400 animate-pulse border border-emerald-800/40" 
                                        : isCompleted 
                                        ? "bg-slate-900 text-slate-400 border border-slate-850" 
                                        : m.status === MatchStatus.READY
                                        ? "bg-blue-950/20 text-blue-400 border border-blue-900/30"
                                        : "bg-slate-950/50 text-slate-500 border border-slate-900"
                                    }`}>
                                      {m.status}
                                    </span>
                                  </div>

                                  {/* Competitors */}
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex-1 text-right font-bold text-xs truncate max-w-[40%] flex items-center justify-end gap-1">
                                      {isWinnerA && <Trophy className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                                      <span className={isWinnerA ? "text-emerald-300 font-extrabold" : "text-slate-200"}>
                                        {m.playerAName || "TBD"}
                                      </span>
                                    </div>

                                    <div className="flex-shrink-0 flex items-center justify-center">
                                      {isCompleted ? (
                                        <span className="font-mono font-black text-xs px-2.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-100">
                                          {m.scoreA ?? 0} - {m.scoreB ?? 0}
                                        </span>
                                      ) : (
                                        <span className="text-[10px] font-mono text-slate-500 font-bold uppercase tracking-widest px-2">VS</span>
                                      )}
                                    </div>

                                    <div className="flex-1 text-left font-bold text-xs truncate max-w-[40%] flex items-center justify-start gap-1">
                                      <span className={isWinnerB ? "text-emerald-300 font-extrabold" : "text-slate-200"}>
                                        {m.playerBName || "TBD"}
                                      </span>
                                      {isWinnerB && <Trophy className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                                    </div>
                                  </div>

                                  {/* Manage/View button */}
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onMatchClick(m);
                                    }}
                                    className={`w-full py-2 text-xs font-bold rounded-lg text-center transition ${
                                      isOrganizer 
                                        ? "bg-blue-600/10 hover:bg-blue-700 text-blue-400 hover:text-white border border-blue-500/20" 
                                        : "bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800"
                                    } cursor-pointer`}
                                  >
                                    {isOrganizer ? "Manage Match" : "View Details"}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderBracketContent = () => {
    // 1. DOUBLE ELIMINATION (Unified horizontal layout with Grand Final as the final column)
    if (format === TournamentFormat.DOUBLE_ELIMINATION) {
      const winnersRounds = deWinnersRounds;
      const losersRounds = deLosersRounds;
      const grandFinalsRound = deGrandFinalsRound;

      return (
        <div className="flex gap-16 items-center" id="elimination-bracket-container">
          {/* Left Block: Winners and Losers Brackets stacked vertically */}
          <div className="flex flex-col gap-10">
            {/* Winners Bracket */}
            <div>
              <h3 className="text-sm font-bold text-slate-300 uppercase tracking-wide font-sans mb-4 flex items-center gap-1.5 border-b border-slate-800 pb-2">
                <Star className="h-4 w-4 text-blue-400" />
                Winners Bracket
              </h3>
              <div className="flex gap-6 pb-4">
                {winnersRounds.map((round) => (
                  <div key={round.roundNumber} className="flex flex-col gap-3 w-[190px]" id={`winners-round-${round.roundNumber}`}>
                    <div className="bg-slate-900/95 px-3.5 py-2.5 rounded-2xl border border-slate-850 mb-2.5 shadow-md text-center">
                      <h4 className="text-xs font-extrabold text-slate-100 tracking-tight truncate font-sans" title={round.name}>
                        {round.name}
                      </h4>
                      <p className="text-[10px] text-slate-500 font-bold font-mono mt-0.5">
                        ({round.matches.length} {round.matches.length === 1 ? 'Match' : 'Matches'})
                      </p>
                    </div>
                    <div className="flex flex-col justify-around gap-4 h-full py-2">
                      {round.matches.map(m => renderMatchCard(m))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Losers Bracket */}
            {losersRounds.length > 0 && (
              <div>
                <h3 className="text-sm font-bold text-slate-300 uppercase tracking-wide font-sans mb-4 flex items-center gap-1.5 border-b border-slate-800 pb-2">
                  <Star className="h-4 w-4 text-amber-400" />
                  Losers Bracket
                </h3>
                <div className="flex gap-6 pb-4">
                  {losersRounds.map((round) => (
                    <div key={round.roundNumber} className="flex flex-col gap-3 w-[190px]" id={`losers-round-${round.roundNumber}`}>
                      <div className="bg-slate-900/95 px-3.5 py-2.5 rounded-2xl border border-slate-850 mb-2.5 shadow-md text-center">
                        <h4 className="text-xs font-extrabold text-slate-100 tracking-tight truncate font-sans" title={round.name}>
                          {round.name}
                        </h4>
                        <p className="text-[10px] text-slate-500 font-bold font-mono mt-0.5">
                          ({round.matches.length} {round.matches.length === 1 ? 'Match' : 'Matches'})
                        </p>
                      </div>
                      <div className="flex flex-col justify-around gap-4 h-full py-2">
                        {round.matches.map(m => renderMatchCard(m))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Block: Grand Final & Champion Column (The final column area) */}
          {grandFinalsRound && (() => {
            const matchesToRender = grandFinalsRound.matches.filter(m => {
              if (m.id === "GF-M2" || m.matchNumber === 2 || m.isGrandFinalReset) {
                return m.status === MatchStatus.COMPLETED;
              }
              return true;
            });

            return (
              <div className="flex gap-10 items-stretch relative border-l border-slate-850 pl-10" id="grand-finals-section">
                {/* Visual Connection paths from Winners Final & Losers Final to Grand Final */}
                <div className="absolute left-0 top-0 bottom-0 w-10 pointer-events-none -translate-x-full">
                  <svg className="w-full h-full stroke-slate-700/80 stroke-2 fill-none" viewBox="0 0 40 100" preserveAspectRatio="none">
                    {/* Winners Final to Grand Final top slot */}
                    <path d="M 0 25 C 20 25, 20 48, 40 48" />
                    {/* Losers Final to Grand Final bottom slot */}
                    <path d="M 0 75 C 20 75, 20 52, 40 52" />
                  </svg>
                </div>

                {/* Grand Final Column */}
                <div className="flex flex-col gap-3 w-[190px]" id="grand-finals-round">
                  <div className="bg-slate-900/95 px-3.5 py-2.5 rounded-2xl border border-slate-850 mb-2.5 shadow-md text-center">
                    <h4 className="text-xs font-extrabold text-slate-100 tracking-tight text-center font-sans">
                      {grandFinalsRound.name}
                    </h4>
                    <p className="text-[10px] text-slate-500 font-bold font-mono mt-0.5 text-center">
                      ({matchesToRender.length} {matchesToRender.length === 1 ? 'Match' : 'Matches'})
                    </p>
                  </div>
                  <div className="flex flex-col justify-around gap-4 h-full py-2">
                    {matchesToRender.map(m => renderMatchCard(m))}
                  </div>
                </div>

                {/* Champion Column */}
                <div className="flex flex-col gap-3 w-[190px]" id="bracket-champion-column">
                  <div className="bg-slate-900/95 px-3.5 py-2.5 rounded-2xl border border-slate-850 mb-2.5 shadow-md text-center">
                    <h4 className="text-xs font-extrabold text-slate-100 tracking-tight text-center font-sans">
                      Champion
                    </h4>
                    <p className="text-[10px] text-slate-500 font-bold font-mono mt-0.5 text-center">
                      (🏆 Podium)
                    </p>
                  </div>
                  <div className="flex flex-col justify-around gap-4 h-full py-2 relative">
                    <div className="absolute left-[-24px] w-[24px] top-1/2 h-0.5 bg-slate-800 -translate-y-1/2 z-0" />
                    <div className="relative z-10 w-full bg-slate-950 border border-slate-800 p-4 rounded-xl flex flex-col gap-2 transition select-none text-center" id="bracket-champion-card">
                      <span className="text-[10px] font-mono tracking-wider font-extrabold text-slate-400 uppercase text-center">
                        CHAMPION
                      </span>
                      <div className="text-xs font-bold text-slate-100 truncate w-full flex items-center justify-center gap-1.5" title={championName || "TBD"}>
                        <span>🏆</span>
                        <span className="truncate">{championName || "TBD"}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      );
    }

    // 2. SINGLE ELIMINATION
    if (format === TournamentFormat.SINGLE_ELIMINATION) {
      const winnersRounds = seWinnersRounds;

      return (
        <div className="space-y-8" id="elimination-bracket-container">
          {/* Winners / Main Bracket */}
          <div>
            <h3 className="text-sm font-bold text-slate-300 uppercase tracking-wide font-sans mb-4 flex items-center gap-1.5">
              <Star className="h-4 w-4 text-blue-400" />
              Bracket Tree
            </h3>

            <div className="flex gap-6 pb-4">
              {winnersRounds.map((round) => {
                return (
                  <div key={round.roundNumber} className="flex flex-col gap-3 w-[190px]" id={`winners-round-${round.roundNumber}`}>
                    <div className="bg-slate-900/95 px-3.5 py-2.5 rounded-2xl border border-slate-850 mb-2.5 shadow-md text-center">
                      <h4 className="text-xs font-extrabold text-slate-100 tracking-tight truncate font-sans" title={round.name}>
                        {round.name}
                      </h4>
                      <p className="text-[10px] text-slate-500 font-bold font-mono mt-0.5">
                        ({round.matches.length} {round.matches.length === 1 ? 'Match' : 'Matches'})
                      </p>
                    </div>
                    <div className="flex flex-col justify-around gap-4 h-full py-2">
                      {round.matches.map(m => renderMatchCard(m))}
                    </div>
                  </div>
                );
              })}

              {/* Extra Champion Column for Single Elimination */}
              <div className="flex flex-col gap-3 w-[230px]" id="bracket-champion-column">
                <div className="bg-slate-900/95 px-3.5 py-2.5 rounded-2xl border border-slate-850 mb-2.5 shadow-md text-center">
                  <h4 className="text-xs font-extrabold text-slate-100 tracking-tight text-center font-sans">
                    Champion
                  </h4>
                  <p className="text-[10px] text-slate-500 font-bold font-mono mt-0.5 text-center">
                    (🏆 Podium)
                  </p>
                </div>
                <div className="flex flex-col justify-around gap-4 h-full py-2 relative">
                  {/* Visual horizontal connector line */}
                  <div className="absolute left-[-24px] w-[24px] top-1/2 h-0.5 bg-slate-800 -translate-y-1/2 z-0" />
                  
                  {/* Champion Node (Styled exactly like a standard match card) */}
                  <div className="relative z-10 w-full bg-slate-950 border border-slate-800 p-4 rounded-xl flex flex-col gap-2 transition select-none text-center" id="bracket-champion-card">
                    <span className="text-[10px] font-mono tracking-wider font-extrabold text-slate-400 uppercase text-center">
                      CHAMPION
                    </span>
                    <div className="text-xs font-bold text-slate-100 truncate w-full flex items-center justify-center gap-1.5" title={championName || "TBD"}>
                      <span>🏆</span>
                      <span className="truncate">{championName || "TBD"}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // 3. ROUND ROBIN
    if (format === TournamentFormat.ROUND_ROBIN) {
      return (
        <RoundRobinView
          tournament={resolvedTournament}
          onMatchClick={onMatchClick}
          onViewProfile={onViewProfile}
          isOrganizer={isOrganizer}
          currentUser={currentUser}
        />
      );
    }

    // 4. SWISS MODE
    if (format === TournamentFormat.SWISS) {
      return (
        <SwissView
          tournament={resolvedTournament}
          onMatchClick={onMatchClick}
          isOrganizer={isOrganizer}
          onGenerateNextSwiss={onGenerateNextSwiss}
          onViewProfile={onViewProfile}
          currentUser={currentUser}
        />
      );
    }

    // 4b. BATTLE ROYALE MODE
    if (rawFormat === TournamentFormat.BATTLE_ROYALE || (rawFormat as any) === "Battle Royale") {
      return (
        <BattleRoyaleView
          tournament={resolvedTournament}
          onMatchClick={onMatchClick}
          isOrganizer={isOrganizer}
          onViewProfile={onViewProfile}
          currentUser={currentUser}
        />
      );
    }

    // 5. GROUP STAGE + PLAYOFFS
    if (format === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
      const gsGroups = (resolvedTournament.groups && resolvedTournament.groups.length > 0)
        ? resolvedTournament.groups
        : (tournament.stages && tournament.stages[0]?.groups && tournament.stages[0].groups.length > 0)
        ? tournament.stages[0].groups
        : [];
      const gsPlayoffs = resolvedTournament.playoffRounds || [];
      const isPlayoffPopulated = gsPlayoffs.length > 0 && gsPlayoffs[0]?.matches?.some(m => m?.playerAId || m?.playerBId);
      const groupStageComplete = gsGroups.length > 0 && gsGroups.every(g => (g?.rounds?.length || 0) > 0 && g?.rounds?.every(r => r?.matches?.every(m => m?.status === MatchStatus.COMPLETED)));

      return (
        <div className="space-y-6 animate-fadeIn" id="gs-playoffs-container">
          <div className="flex border-b border-slate-800/80">
            <button
              onClick={() => setActiveGroupTab('groups')}
              className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition ${
                activeGroupTab === 'groups'
                  ? "border-blue-600 text-slate-100"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
              id="tab-group-stage"
            >
              League Phase
            </button>
            <button
              onClick={() => setActiveGroupTab('playoffs')}
              className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition ${
                activeGroupTab === 'playoffs'
                  ? "border-blue-600 text-slate-100"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
              id="tab-playoffs"
            >
              Playoff Phase
              {isPlayoffPopulated && (
                <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              )}
            </button>
          </div>

          {activeGroupTab === 'groups' ? (
            renderRROrGroupStageMatches(true)
          ) : (
            <div id="gs-playoffs-view" className="space-y-4 text-left">
              {!isPlayoffPopulated && !isTournamentCompleted && (
                <div className="p-3.5 rounded-xl border border-blue-900/30 bg-blue-950/10 flex items-center gap-3 max-w-3xl mb-4 text-left">
                  <Lock className="h-4 w-4 text-blue-400 shrink-0" />
                  <div>
                    <h4 className="text-xs font-bold text-blue-300">Playoffs Bracket Locked</h4>
                    <p className="text-[11px] text-blue-400 font-sans mt-0.5">
                      League Phase is currently active. Once all round-robin matches inside the "League Phase" tab are completed, playoff slots will be resolved and activated automatically.
                    </p>
                  </div>
                </div>
              )}

              <div>
                <h4 className="text-xs font-mono font-extrabold tracking-wider uppercase text-slate-400 mb-4 inline-block border-b border-slate-800 pb-1">
                  Championship Playoffs Bracket
                </h4>
                <div className="flex gap-6 pb-4">
                  {gsPlayoffs.map((round) => {
                    return (
                      <div key={round.roundNumber} className="flex flex-col gap-3 w-[190px]" id={`playoff-round-${round.roundNumber}`}>
                        <div className="bg-slate-900/95 px-3.5 py-2.5 rounded-2xl border border-slate-850 mb-2.5 shadow-md text-center">
                          <h4 className="text-xs font-extrabold text-slate-100 tracking-tight text-center font-sans">
                            {round.name}
                          </h4>
                          <p className="text-[10px] text-slate-500 font-bold font-mono mt-0.5 text-center">
                            ({round.matches.length} {round.matches.length === 1 ? 'Match' : 'Matches'})
                          </p>
                        </div>
                        <div className="flex flex-col justify-around gap-4 h-full py-2">
                          {round.matches.map(m => renderMatchCard(m))}
                        </div>
                      </div>
                    );
                  })}

                  {/* Extra Champion Column for Playoff Bracket */}
                  <div className="flex flex-col gap-3 w-[190px]" id="playoff-champion-column">
                    <div className="bg-slate-900/95 px-3.5 py-2.5 rounded-2xl border border-slate-850 mb-2.5 shadow-md text-center">
                      <h4 className="text-xs font-extrabold text-slate-100 tracking-tight text-center font-sans">
                        Champion
                      </h4>
                      <p className="text-[10px] text-slate-500 font-bold font-mono mt-0.5 text-center">
                        (🏆 Podium)
                      </p>
                    </div>
                    <div className="flex flex-col justify-around gap-4 h-full py-2 relative">
                      {/* Visual horizontal connector line */}
                      <div className="absolute left-[-24px] w-[24px] top-1/2 h-0.5 bg-slate-800 -translate-y-1/2 z-0" />
                      
                      {/* Champion Node (Styled exactly like a standard match card) */}
                      <div className="relative z-10 w-full bg-slate-950 border border-slate-800 p-4 rounded-xl flex flex-col gap-2 transition select-none text-center" id="playoff-champion-card">
                        <span className="text-[10px] font-mono tracking-wider font-extrabold text-slate-400 uppercase text-center">
                          CHAMPION
                        </span>
                        <div className="text-xs font-bold text-slate-100 truncate w-full flex items-center justify-center gap-1.5" title={championName || "TBD"}>
                          <span>🏆</span>
                          <span className="truncate">{championName || "TBD"}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="p-4 text-center text-xs text-slate-400">
        Unsupported bracket format visualization configuration.
      </div>
    );
  };

  const isNonBracketFormat = 
    rawFormat === TournamentFormat.SWISS || 
    rawFormat === TournamentFormat.ROUND_ROBIN || 
    rawFormat === TournamentFormat.BATTLE_ROYALE ||
    (rawFormat as any) === "Battle Royale";

  const completedStatusBanner = isTournamentCompleted ? (
    <div className="p-4 bg-emerald-950/20 border border-emerald-800/50 rounded-2xl text-left text-emerald-300 flex items-start gap-3 animate-fadeIn" id="bracket-completed-alert">
      <Trophy className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
      <div className="space-y-1">
        <span className="text-xs font-bold font-sans flex items-center gap-1.5 uppercase tracking-wider text-emerald-300">
          TOURNAMENT COMPLETED
        </span>
        <p className="text-[11px] font-sans text-emerald-200 leading-relaxed">
          {championName
            ? `Champion: ${championName}. Final bracket results and placements are locked.`
            : "Final bracket results and match outcomes are recorded. Structural edits are disabled."}
        </p>
      </div>
    </div>
  ) : null;

  if (isNonBracketFormat) {
    return (
      <div className="w-full space-y-4 animate-fadeIn" id="bracket-navigation-wrapper">
        {completedStatusBanner}
        {renderBracketContent()}
      </div>
    );
  }

  return (
    <div className="flex flex-col space-y-4 w-full" id="bracket-navigation-wrapper">
      {isTournamentCompleted ? (
        completedStatusBanner
      ) : anyMatchReported ? (
        <div className="p-4 bg-amber-950/20 border border-amber-900/50 rounded-2xl text-left text-amber-300 flex items-start gap-3 animate-fadeIn" id="bracket-locked-alert">
          <Lock className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="text-xs font-bold font-sans flex items-center gap-1.5 uppercase tracking-wider text-amber-300">
              Bracket Locked
            </span>
            <p className="text-[11px] font-sans text-amber-400 leading-relaxed">
              Bracket structure is locked because match results have been recorded.
            </p>
          </div>
        </div>
      ) : null}

      {/* Control bar above the bracket */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-slate-900/35 border border-slate-850 p-3 rounded-2xl animate-fadeIn" id="bracket-control-bar">
        {/* Left Actions */}
        <div className="relative animate-fadeIn" ref={viewOptionsRef} id="viewport-view-options-wrapper">
          <button
            onClick={() => setShowViewOptions(prev => !prev)}
            className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-300 hover:text-white hover:bg-slate-850 transition cursor-pointer"
            id="btn-view-options-toggle"
          >
            <MoreVertical className="h-4 w-4 text-blue-400" />
            <span>Actions</span>
          </button>

          {showViewOptions && (
            <div className="absolute left-0 mt-2 w-52 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-1.5 flex flex-col gap-0.5 z-40 animate-fadeIn" id="view-options-dropdown">
              {/* Reset view */}
              <button
                onClick={() => {
                  fitToScreen();
                  setShowViewOptions(false);
                }}
                className="flex items-center gap-2 w-full px-3 py-2 rounded-xl text-left text-xs text-slate-300 hover:text-white hover:bg-slate-850/50 transition cursor-pointer"
              >
                <Maximize2 className="h-3.5 w-3.5 text-blue-400" />
                <span>Reset View</span>
              </button>

              {/* Jump to Round: Organizer only */}
              {isOrganizer && status !== TournamentStatus.COMPLETED && !isTournamentCompleted && !tournament.isArchived && hasRounds && (
                <button
                  onClick={() => {
                    jumpToCurrentRound();
                    setShowViewOptions(false);
                  }}
                  className="flex items-center gap-2 w-full px-3 py-2 rounded-xl text-left text-xs text-slate-300 hover:text-white hover:bg-slate-850/50 transition cursor-pointer"
                >
                  <Clock className="h-3.5 w-3.5 text-blue-400" />
                  <span>Jump to Round</span>
                </button>
              )}

              {/* Jump to Final */}
              <button
                onClick={() => {
                  zoomToFinal();
                  setShowViewOptions(false);
                }}
                className="flex items-center gap-2 w-full px-3 py-2 rounded-xl text-left text-xs text-slate-300 hover:text-white hover:bg-slate-850/50 transition cursor-pointer"
              >
                <Trophy className="h-3.5 w-3.5 text-amber-400" />
                <span>Jump to Final</span>
              </button>

              <div className="h-[1px] bg-slate-800 my-1" />

              {/* Export Actions */}
              <button
                onClick={() => {
                  handleExport('png');
                  setShowViewOptions(false);
                }}
                disabled={isExporting}
                className="flex items-center gap-2 w-full px-3 py-2 rounded-xl text-left text-xs text-slate-300 hover:text-white hover:bg-slate-850/50 transition cursor-pointer disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5 text-blue-400" />
                <span>Export PNG</span>
              </button>

              <button
                onClick={() => {
                  handleExport('pdf');
                  setShowViewOptions(false);
                }}
                disabled={isExporting}
                className="flex items-center gap-2 w-full px-3 py-2 rounded-xl text-left text-xs text-slate-300 hover:text-white hover:bg-slate-850/50 transition cursor-pointer disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5 text-emerald-400" />
                <span>Export PDF</span>
              </button>

              {/* Organizer-only bracket mutation controls */}
              {isOrganizer && status !== TournamentStatus.COMPLETED && !isTournamentCompleted && !tournament.isArchived && hasRounds && (
                <>
                  {!anyMatchReported ? (
                    <>
                      <div className="h-[1px] bg-slate-800 my-1" />
                      <button
                        onClick={() => {
                          if (onGenerateBracket) onGenerateBracket();
                          setShowViewOptions(false);
                        }}
                        className="flex items-center gap-2 w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-blue-400 hover:text-blue-300 hover:bg-slate-850/50 transition cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Regenerate Bracket</span>
                      </button>
                      {onResetBracket && (
                        <button
                          onClick={() => {
                            if (onResetBracket) onResetBracket();
                            setShowViewOptions(false);
                          }}
                          className="flex items-center gap-2 w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-red-400 hover:text-red-300 hover:bg-slate-850/50 transition cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Reset Bracket</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="h-[1px] bg-slate-800 my-1" />
                      <div className="flex items-center gap-2 w-full px-3 py-2 rounded-xl text-left text-xs text-amber-400 font-semibold">
                        <Lock className="h-3.5 w-3.5" />
                        <span>Bracket Locked</span>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Right Zoom Controls */}
        <div className="flex items-center gap-1.5" id="bracket-zoom-controls">
          <button
            onClick={() => setScale(prev => { setUserHasZoomed(true); return Math.max(prev - 0.1, 0.45); })}
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:bg-slate-850 transition cursor-pointer"
            title="Zoom Out"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="text-xs font-mono font-bold text-slate-400 w-12 text-center select-none">
            {Math.round(scale * 100)}%
          </span>
          <button
            onClick={() => setScale(prev => { setUserHasZoomed(true); return Math.min(prev + 0.1, 2.5); })}
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:bg-slate-850 transition cursor-pointer"
            title="Zoom In"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => fitToScreen()}
            className="flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-300 hover:text-white hover:bg-slate-850 transition cursor-pointer"
            title="Reset to original view"
          >
            <Maximize2 className="h-3.5 w-3.5 text-blue-400" />
            <span>Reset View</span>
          </button>
        </div>
      </div>

      {/* Bracket Board with native scrolling */}
      <div
        ref={viewportRef}
        className="w-full overflow-auto rounded-3xl border border-slate-800 bg-slate-950/20 relative shadow-inner p-6 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-slate-800"
        style={{ height: "650px" }}
        id="bracket-scroll-container"
      >
        <div
          className="origin-top-left transition-transform duration-75 ease-out"
          style={{
            transform: `scale(${scale})`,
            transformOrigin: "top left",
            width: "max-content",
            height: "max-content",
            marginRight: scale > 1 ? `calc(${scale - 1} * 100%)` : undefined,
            marginBottom: scale > 1 ? `calc(${scale - 1} * 100%)` : undefined,
          }}
          id="bracket-transform-plane"
        >
          {renderBracketContent()}
        </div>
      </div>
    </div>
  );
};

