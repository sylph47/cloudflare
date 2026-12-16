/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Match, MatchStatus } from "../types";
import { Play, Pause, AlertTriangle, CheckCircle, Clock, ExternalLink, ShieldAlert, Award, Search, User } from "lucide-react";

interface OperationsMatchQueueProps {
  matches: Match[];
  tournamentName: string;
  onOpenMatch: (match: Match) => void;
  onOpenBracket: () => void;
  onSystemLog: (text: string) => void;
}

export const OperationsMatchQueue: React.FC<OperationsMatchQueueProps> = ({
  matches,
  tournamentName,
  onOpenMatch,
  onOpenBracket,
  onSystemLog
}) => {
  const [activeTab, setActiveTab] = React.useState<'all' | 'ready' | 'live' | 'paused' | 'delayed' | 'completed'>('all');
  const [searchQuery, setSearchQuery] = React.useState('');

  // Determine if a match is paused based on localStorage timer activity
  const isMatchPaused = (m: Match): boolean => {
    if (m.status !== MatchStatus.LIVE) return false;
    if (typeof window !== "undefined") {
      const savedActive = localStorage.getItem(`ref_timer_active_${m.id}`);
      return savedActive === "false";
    }
    return false;
  };

  // Helper to get elapsed seconds if live
  const getMatchElapsed = (m: Match): string => {
    if (m.status !== MatchStatus.LIVE) return "";
    if (typeof window !== "undefined") {
      const savedSecs = localStorage.getItem(`ref_timer_seconds_${m.id}`);
      if (savedSecs) {
        const secs = parseInt(savedSecs);
        const mins = Math.floor(secs / 60);
        const remainingSecs = secs % 60;
        return `${mins.toString().padStart(2, '0')}:${remainingSecs.toString().padStart(2, '0')}`;
      }
    }
    return "00:00";
  };

  const filteredMatches = React.useMemo(() => {
    return matches.filter(m => {
      // 1. Group check
      const paused = isMatchPaused(m);
      if (activeTab === 'ready' && m.status !== MatchStatus.READY) return false;
      if (activeTab === 'live' && (m.status !== MatchStatus.LIVE || paused)) return false;
      if (activeTab === 'paused' && !paused) return false;
      if (activeTab === 'delayed' && !m.isDelayed) return false;
      if (activeTab === 'completed' && m.status !== MatchStatus.COMPLETED) return false;

      // 2. Search check
      if (searchQuery.trim() !== '') {
        const query = searchQuery.toLowerCase();
        const pA = (m.playerAName || '').toLowerCase();
        const pB = (m.playerBName || '').toLowerCase();
        const ref = (m.referee || '').toLowerCase();
        const rName = (m.roundName || '').toLowerCase();
        const mId = (m.id || '').toLowerCase();
        const st = (m.resource || '').toLowerCase();
        return pA.includes(query) || pB.includes(query) || ref.includes(query) || rName.includes(query) || mId.includes(query) || st.includes(query);
      }

      return true;
    });
  }, [matches, activeTab, searchQuery]);

  // Tab counts
  const counts = React.useMemo(() => {
    return {
      all: matches.length,
      ready: matches.filter(m => m.status === MatchStatus.READY).length,
      live: matches.filter(m => m.status === MatchStatus.LIVE && !isMatchPaused(m)).length,
      paused: matches.filter(m => isMatchPaused(m)).length,
      delayed: matches.filter(m => m.isDelayed).length,
      completed: matches.filter(m => m.status === MatchStatus.COMPLETED).length,
    };
  }, [matches]);

  return (
    <div className="bg-slate-950 border border-slate-850 rounded-2xl p-5 shadow-2xl space-y-4 font-sans text-left" id="operations-match-queue-panel">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h3 className="text-sm font-bold text-slate-100 font-sans tracking-tight flex items-center gap-2">
            <Clock className="w-4 h-4 text-sky-400 animate-pulse" />
            Live Match Queue
          </h3>
          <p className="text-[11px] text-slate-500 leading-none mt-1">
            Track and operate every match's schedule, assigned official, and station.
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
          <input
            type="text"
            placeholder="Search team, station, official..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 rounded-xl border border-slate-800 bg-slate-900 text-xs text-slate-200 outline-none focus:border-sky-500 transition"
          />
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex overflow-x-auto border-b border-slate-900 pb-1 scrollbar-none gap-2">
        {([
          { key: 'all', label: 'All', color: 'text-slate-400 border-slate-400' },
          { key: 'ready', label: 'Ready', color: 'text-blue-400 border-blue-400' },
          { key: 'live', label: 'Live', color: 'text-emerald-400 border-emerald-400' },
          { key: 'paused', label: 'Paused', color: 'text-amber-400 border-amber-400' },
          { key: 'delayed', label: 'Delayed', color: 'text-rose-400 border-rose-400' },
          { key: 'completed', label: 'Completed', color: 'text-slate-400 border-slate-400' }
        ] as const).map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-3 py-2 text-xs font-semibold border-b-2 transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              activeTab === tab.key
                ? 'border-sky-500 text-sky-400 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-300'
            }`}
          >
            <span>{tab.label}</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold ${
              activeTab === tab.key ? 'bg-sky-500/10 text-sky-400' : 'bg-slate-900 text-slate-500'
            }`}>
              {counts[tab.key]}
            </span>
          </button>
        ))}
      </div>

      {/* Match Queue Cards list */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[500px] overflow-y-auto pr-1">
        {filteredMatches.length === 0 ? (
          <div className="col-span-full py-12 text-center border border-dashed border-slate-850 rounded-2xl text-slate-500 space-y-2">
            <Award className="w-8 h-8 text-slate-500 mx-auto" />
            <p className="text-xs">No matches found in this category.</p>
          </div>
        ) : (
          filteredMatches.map((m) => {
            const isPaused = isMatchPaused(m);
            const isLive = m.status === MatchStatus.LIVE && !isPaused;
            const isDelayed = m.isDelayed;
            const isCompleted = m.status === MatchStatus.COMPLETED;

            return (
              <div
                key={m.id}
                className="bg-slate-900/60 border border-slate-850 rounded-xl p-4 space-y-3.5 hover:border-slate-800 transition shadow-md flex flex-col justify-between"
                id={`operations-match-card-${m.id}`}
              >
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-slate-500 bg-slate-950 border border-slate-850 px-2 py-0.5 rounded">
                      {m.roundName} • M#{m.matchNumber || m.matchIndex}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {isLive && (
                        <span className="flex items-center gap-1 text-[9px] font-bold font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-900/30 px-2 py-0.5 rounded-full animate-pulse">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
                          LIVE ({getMatchElapsed(m)})
                        </span>
                      )}
                      {isPaused && (
                        <span className="flex items-center gap-1 text-[9px] font-bold font-mono text-amber-400 bg-amber-500/10 border border-amber-900/30 px-2 py-0.5 rounded-full">
                          <Pause className="w-2 h-2" /> PAUSED
                        </span>
                      )}
                      {isDelayed && (
                        <span className="flex items-center gap-1 text-[9px] font-bold font-mono text-rose-400 bg-rose-500/10 border border-rose-900/30 px-2 py-0.5 rounded-full" title={m.delayReason}>
                          <AlertTriangle className="w-2 h-2" /> DELAYED
                        </span>
                      )}
                      {m.status === MatchStatus.READY && (
                        <span className="text-[9px] font-bold font-mono text-blue-400 bg-blue-500/10 border border-blue-900/30 px-2 py-0.5 rounded-full">
                          READY
                        </span>
                      )}
                      {isCompleted && (
                        <span className="flex items-center gap-1 text-[9px] font-bold font-mono text-slate-400 bg-slate-950 border border-slate-850 px-2 py-0.5 rounded-full">
                          <CheckCircle className="w-2.5 h-2.5 text-emerald-400" /> COMPLETED
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Competitors Display */}
                  <div className="flex items-center justify-between gap-3 font-semibold text-xs text-slate-200 bg-slate-950/40 p-2.5 rounded-xl border border-slate-850/50">
                    <div className="flex items-center gap-2 max-w-[45%] truncate">
                      <div className="h-5 w-5 rounded-full bg-slate-900 flex items-center justify-center border border-slate-800 text-[10px] font-mono text-slate-400 shrink-0">
                        {m.playerAName ? m.playerAName.charAt(0) : '?'}
                      </div>
                      <span className="truncate">{m.playerAName || "TBD"}</span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-mono font-bold">VS</span>
                    <div className="flex items-center gap-2 max-w-[45%] truncate justify-end">
                      <span className="truncate">{m.playerBName || "TBD"}</span>
                      <div className="h-5 w-5 rounded-full bg-slate-900 flex items-center justify-center border border-slate-800 text-[10px] font-mono text-slate-400 shrink-0">
                        {m.playerBName ? m.playerBName.charAt(0) : '?'}
                      </div>
                    </div>
                  </div>

                  {/* Scores if completed/live */}
                  {(isCompleted || isLive || isPaused) && (m.scoreA !== undefined || m.scoreB !== undefined) && (
                    <div className="text-center text-xs font-bold font-mono text-slate-400">
                      Score: <span className="text-slate-100">{m.scoreA ?? 0} - {m.scoreB ?? 0}</span>
                    </div>
                  )}

                  {/* Meta data */}
                  <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400 font-mono">
                    <div className="flex items-center gap-1 truncate" title="Assigned Official">
                      <User className="w-3 h-3 text-slate-500 shrink-0" />
                      <span className="text-slate-500 font-sans shrink-0">Ref:</span>
                      <span className="text-slate-300 font-semibold truncate">{m.referee || "Unassigned"}</span>
                    </div>
                    <div className="flex items-center gap-1 truncate" title="Station/Resource">
                      <ExternalLink className="w-3 h-3 text-slate-500 shrink-0" />
                      <span className="text-slate-500 font-sans shrink-0">Stn:</span>
                      <span className="text-slate-300 font-semibold truncate">{m.resource || "TBD"}</span>
                    </div>
                    <div className="flex items-center gap-1 col-span-2 truncate">
                      <Clock className="w-3 h-3 text-slate-500 shrink-0" />
                      <span className="text-slate-500 font-sans shrink-0">Schd:</span>
                      <span className="text-slate-300 truncate">{m.time ? `${m.time} (${m.date || 'TBD'})` : 'TBD'}</span>
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="flex items-center gap-2 pt-2 border-t border-slate-900">
                  <button
                    onClick={() => onOpenMatch(m)}
                    className="flex-1 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white font-bold text-[10px] rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 uppercase font-mono tracking-wider"
                    id={`btn-open-match-${m.id}`}
                  >
                    <span>{isCompleted ? 'View Result' : 'Open Match'}</span>
                  </button>
                  <button
                    onClick={onOpenBracket}
                    className="h-7 w-7 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-sky-400 rounded-lg transition cursor-pointer flex items-center justify-center"
                    id={`btn-view-bracket-${m.id}`}
                    title="Open Bracket View"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
