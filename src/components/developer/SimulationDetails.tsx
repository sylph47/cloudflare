/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { 
  ArrowLeft, Search, Filter, Terminal, ShieldAlert, CheckCircle, Database, 
  Clock, Trophy, User, Calendar, Bug, AlertTriangle, ArrowRight, GitCommit, 
  ChevronRight, ChevronDown, CheckCircle2, XCircle, Info, Activity, RefreshCw, LayoutDashboard,
  Wrench
} from "lucide-react";
import { SimulationResult, SimulationLogLevel } from "../../simulator/SimulationTypes";
import { Tournament, Match, MatchStatus } from "../../types";
import { getRoundsCount } from "./SimulationHistory";
import { TournamentRepairDiagnostic } from "./TournamentRepairDiagnostic";

interface SimulationDetailsProps {
  simulation: SimulationResult;
  onBack: () => void;
}

/**
 * Traverses all potential structures in a tournament object to fetch a complete deduplicated list of matches.
 */
const getAllTournamentMatches = (t?: Tournament): Match[] => {
  if (!t) return [];
  const matches: Match[] = [];
  
  if (t.rounds) {
    t.rounds.forEach(r => matches.push(...(r.matches || [])));
  }
  if (t.groups) {
    t.groups.forEach(g => {
      if (g.rounds) {
        g.rounds.forEach(r => matches.push(...(r.matches || [])));
      }
    });
  }
  if (t.stages) {
    t.stages.forEach(s => {
      if (s.rounds) s.rounds.forEach(r => matches.push(...(r.matches || [])));
      if (s.groups) {
        s.groups.forEach(g => {
          if (g.rounds) g.rounds.forEach(r => matches.push(...(r.matches || [])));
        });
      }
      if ((s as any).playoffRounds) {
        (s as any).playoffRounds.forEach((r: any) => matches.push(...(r.matches || [])));
      }
    });
  }
  if ((t as any).playoffRounds) {
    (t as any).playoffRounds.forEach((r: any) => matches.push(...(r.matches || [])));
  }

  // Deduplicate
  const seen = new Set<string>();
  return matches.filter(m => {
    const id = m.id || m.matchId;
    if (!id) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
};

/**
 * Determines the bracket type and name of a match dynamically.
 */
const getMatchBracketLabel = (match: Match): string => {
  if (match.bracketType) {
    if (match.bracketType === 'winners') return "Winners Bracket";
    if (match.bracketType === 'losers') return "Losers Bracket";
    if (match.bracketType === 'grand_final') {
      const isReset = match.id.toLowerCase().includes("reset") || match.roundName?.toLowerCase().includes("reset");
      return isReset ? "Grand Final Reset" : "Grand Final";
    }
  }

  const id = (match.id || "").toLowerCase();
  const name = (match.roundName || "").toLowerCase();
  
  if (id.includes("reset") || name.includes("reset")) return "Grand Final Reset";
  if (id.includes("gf") || id.includes("grandfinal") || name.includes("grand final")) return "Grand Final";
  if (id.includes("lb") || id.includes("loser") || name.includes("loser")) return "Losers Bracket";
  if (id.includes("wb") || id.includes("winner") || name.includes("winner")) return "Winners Bracket";
  
  return "Main Bracket";
};

/**
 * Explains why a participant is currently missing for a specific slot.
 */
const getParticipantExplanation = (match: Match, slot: 'A' | 'B', format: string) => {
  const isA = slot === 'A';
  const playerId = isA ? match.playerAId : match.playerBId;
  const playerName = isA ? match.playerAName : match.playerBName;
  const sourceMatchId = isA ? match.slotAFromMatchId : match.slotBFromMatchId;
  const isLoserSource = isA ? match.slotAIsLoserSource : match.slotBIsLoserSource;

  if (playerId || playerName === "BYE") {
    return `Assigned: ${playerName || `Player ${slot}`}`;
  }

  if (sourceMatchId) {
    if (isLoserSource) {
      return `Waiting for loser of ${sourceMatchId}`;
    } else {
      return `Waiting for winner of ${sourceMatchId}`;
    }
  }

  if (format === "Swiss") {
    return "Waiting for Swiss pairing generation";
  }

  if (format === "Group Stage + Playoffs" || format === "Group Stage") {
    return "Waiting for Group Stage completion";
  }

  return "Awaiting tournament seeding or bracket assignment";
};

interface TimelineEvent {
  title: string;
  description: string;
  timestamp: string;
  type: 'info' | 'success' | 'warn' | 'error';
  meta?: string;
}

export const SimulationDetails: React.FC<SimulationDetailsProps> = ({
  simulation,
  onBack
}) => {
  const [activeTab, setActiveTab] = React.useState<"metrics" | "inspector">("metrics");
  const [inspectorSubTab, setInspectorSubTab] = React.useState<"deadlock" | "matches" | "propagation" | "timeline" | "recovery">("deadlock");
  
  // Tab 1 state
  const [logLevelFilter, setLogLevelFilter] = React.useState<"ALL" | SimulationLogLevel>("ALL");
  const [logSearch, setLogSearch] = React.useState<string>("");

  // Tab 2 state
  const [matchSearch, setMatchSearch] = React.useState<string>("");
  const [bracketFilter, setBracketFilter] = React.useState<string>("All");

  const config = simulation.config;
  const summary = simulation.summary;
  const t = simulation.finalTournamentState || simulation.failure?.partialTournament;

  // Filter logs
  const filteredLogs = React.useMemo(() => {
    return simulation.logs.filter(log => {
      const matchesLevel = logLevelFilter === "ALL" || log.level === logLevelFilter;
      const matchesSearch = log.message.toLowerCase().includes(logSearch.toLowerCase());
      return matchesLevel && matchesSearch;
    });
  }, [simulation.logs, logLevelFilter, logSearch]);

  const matchesPlayed = summary?.matchesPlayedCount ?? 0;
  const duration = summary?.durationMs ?? 0;
  const speed = duration > 0 ? ((matchesPlayed / duration) * 1000).toFixed(1) : "0.0";

  // Gather all tournament matches
  const allMatches = React.useMemo(() => getAllTournamentMatches(t), [t]);

  // Check if simulation failed on deadlock
  const isDeadlocked = React.useMemo(() => {
    const errorMsg = simulation.failure?.error || "";
    return simulation.status === "FAILED" && errorMsg.toLowerCase().includes("deadlock");
  }, [simulation.status, simulation.failure]);

  // Compute stats for deadlock inspector
  const totalCompletedMatches = React.useMemo(() => allMatches.filter(m => m.status === MatchStatus.COMPLETED).length, [allMatches]);
  const totalPendingMatches = React.useMemo(() => allMatches.filter(m => m.status !== MatchStatus.COMPLETED).length, [allMatches]);
  
  const playableMatches = React.useMemo(() => {
    return allMatches.filter(m => {
      if (m.status === MatchStatus.COMPLETED) return false;
      const playerAOk = !!m.playerAId || m.playerAName === "BYE";
      const playerBOk = !!m.playerBId || m.playerBName === "BYE";
      return playerAOk && playerBOk;
    });
  }, [allMatches]);

  const playableMatchesCount = playableMatches.length;

  const currentRoundName = React.useMemo(() => {
    if (!t) return "N/A";
    const pending = allMatches.filter(m => m.status !== MatchStatus.COMPLETED);
    if (pending.length === 0) return "All Rounds Completed";
    
    // Find earliest round amongst pending matches
    const minRound = Math.min(...pending.map(m => m.roundNumber || 1));
    const firstPendingMatch = pending.find(m => m.roundNumber === minRound);
    return firstPendingMatch ? `${firstPendingMatch.roundName || `Round ${minRound}`}` : `Round ${minRound}`;
  }, [allMatches, t]);

  const currentStageName = React.useMemo(() => {
    if (!t) return "N/A";
    if (t.currentStageId) {
      const activeStage = t.stages?.find(s => s.id === t.currentStageId);
      if (activeStage) return activeStage.name;
    }
    return t.stages?.[0]?.name || "Main Stage";
  }, [t]);

  const lastCompletedMatchText = React.useMemo(() => {
    if (!simulation.playedMatchesList || simulation.playedMatchesList.length === 0) return "None";
    const lastPlayed = simulation.playedMatchesList[simulation.playedMatchesList.length - 1];
    return `${lastPlayed.matchId}: ${lastPlayed.playerAName} vs ${lastPlayed.playerBName} (${lastPlayed.scoreA}-${lastPlayed.scoreB})`;
  }, [simulation.playedMatchesList]);

  // Filter Match Inspector results
  const filteredMatches = React.useMemo(() => {
    return allMatches.filter(m => {
      // Pending only
      if (m.status === MatchStatus.COMPLETED) return false;

      // Bracket filter
      const bracket = getMatchBracketLabel(m);
      if (bracketFilter !== "All" && bracket !== bracketFilter) return false;

      // Search term
      if (!matchSearch) return true;
      const searchLower = matchSearch.toLowerCase();
      return (
        m.id.toLowerCase().includes(searchLower) ||
        (m.playerAName || "").toLowerCase().includes(searchLower) ||
        (m.playerBName || "").toLowerCase().includes(searchLower) ||
        (m.roundName || "").toLowerCase().includes(searchLower)
      );
    });
  }, [allMatches, bracketFilter, matchSearch]);

  // Sort completed matches for propagation traces chronologically by play order
  const completedMatchesSorted = React.useMemo(() => {
    const playedInOrder = simulation.playedMatchesList || [];
    const completedMatches = allMatches.filter(m => m.status === MatchStatus.COMPLETED);

    // Sort completed matches by their occurrence in playedMatchesList
    return [...completedMatches].sort((a, b) => {
      const idxA = playedInOrder.findIndex(p => p.matchId === a.id);
      const idxB = playedInOrder.findIndex(p => p.matchId === b.id);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return (a.roundNumber || 0) - (b.roundNumber || 0);
    });
  }, [allMatches, simulation.playedMatchesList]);

  // Construct Simulation Timeline
  const timelineEvents = React.useMemo<TimelineEvent[]>(() => {
    const events: TimelineEvent[] = [];
    if (simulation.logs.length === 0) return [];
    
    // 1. Initial Tournament Creation
    const startLog = simulation.logs.find(l => l.message.includes("Starting simulation") || l.message.includes("Tournament generated successfully"));
    events.push({
      title: "Tournament Created",
      description: "In-memory isolated tournament instance successfully initialized.",
      timestamp: startLog ? startLog.timestamp : simulation.logs[0].timestamp,
      type: 'info',
      meta: `Seed: ${config.tournamentId || "default"}`
    });

    // 2. Bracket Generation
    const bracketLog = simulation.logs.find(l => l.message.includes("Bracket generated") || l.message.includes("Resolving tournament"));
    events.push({
      title: "Bracket Generated",
      description: `Production engines successfully calculated structure.`,
      timestamp: bracketLog ? bracketLog.timestamp : new Date(new Date(simulation.logs[0].timestamp).getTime() + 10).toISOString(),
      type: 'info',
      meta: `Format: ${config.format} | Participants: ${config.participantCount}`
    });

    // 3. Round Generations & Matches
    simulation.logs.forEach(l => {
      if (l.message.includes("Round/Iteration")) {
        events.push({
          title: "Round Generated",
          description: l.message,
          timestamp: l.timestamp,
          type: 'success'
        });
      } else if (l.message.includes("Simulation deadlock")) {
        events.push({
          title: "Simulation Deadlock",
          description: l.message,
          timestamp: l.timestamp,
          type: 'error'
        });
      } else if (l.message.includes("Tournament completed successfully")) {
        events.push({
          title: "Tournament Concluded",
          description: "All matches completed. Champion crowned successfully.",
          timestamp: l.timestamp,
          type: 'success',
          meta: `Winner: ${summary?.championName || "Determined"}`
        });
      } else if (l.message.includes("validation failed") || l.message.includes("Validation failed")) {
        events.push({
          title: "Validation Check Failed",
          description: "Structure audit flagged critical validation anomalies.",
          timestamp: l.timestamp,
          type: 'error'
        });
      } else if (l.message.includes("validation passed") || l.message.includes("Validation passed") || l.message.includes("validated successfully")) {
        events.push({
          title: "Integrity Verified",
          description: "Structure check: pass. Rules constraints 100% compliant.",
          timestamp: l.timestamp,
          type: 'success'
        });
      }
    });

    // Deduplicate identical sequential events if any and sort
    return events.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }, [simulation.logs, config, summary]);

  return (
    <div className="space-y-6 animate-fade-in" id="sim-details-container">
      {/* Back Button & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white rounded-xl border border-slate-800 transition cursor-pointer"
            id="btn-details-back"
            title="Back to history"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-slate-500 font-bold">#{simulation.simulationId}</span>
              {simulation.status === "COMPLETED" && summary?.validationPassed ? (
                <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase font-mono tracking-wide bg-emerald-950 border border-emerald-900 text-emerald-400">
                  Validated Pass
                </span>
              ) : isDeadlocked ? (
                <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase font-mono tracking-wide bg-amber-950 border border-amber-900 text-amber-400 animate-pulse">
                  Simulation Deadlock
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase font-mono tracking-wide bg-red-950 border border-red-900 text-red-400">
                  Verification Failure
                </span>
              )}
            </div>
            <h2 className="text-lg font-black text-white font-sans tracking-tight">Simulation Metrics & Inspector</h2>
          </div>
        </div>

        {/* Primary Tabs */}
        <div className="flex bg-slate-950 p-1 rounded-2xl border border-slate-850 self-start sm:self-center">
          <button
            onClick={() => setActiveTab("metrics")}
            className={`px-4 py-2 rounded-xl text-xs font-bold font-mono transition flex items-center gap-2 cursor-pointer ${
              activeTab === "metrics" 
                ? "bg-slate-800 text-white shadow-md" 
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            Metrics & Logs
          </button>
          <button
            onClick={() => setActiveTab("inspector")}
            className={`px-4 py-2 rounded-xl text-xs font-bold font-mono transition flex items-center gap-2 cursor-pointer ${
              activeTab === "inspector" 
                ? "bg-amber-500/20 text-amber-400 border border-amber-500/10 shadow-md" 
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Bug className="h-3.5 w-3.5" />
            Debug Inspector
          </button>
        </div>
      </div>

      {activeTab === "metrics" ? (
        /* TAB 1: METRICS & CONSOLE LOGS */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Side: Parameters, Standings, and Validation */}
          <div className="lg:col-span-1 space-y-6">
            {/* Tournament Specs */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
              <h3 className="text-xs font-bold text-slate-300 uppercase tracking-widest font-mono flex items-center gap-2">
                <Database className="h-4 w-4 text-amber-400" />
                Tournament Specs
              </h3>
              <div className="divide-y divide-slate-850 text-xs font-sans">
                <div className="flex justify-between py-2">
                  <span className="text-slate-400">Format:</span>
                  <span className="font-bold text-white">{config.format}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-slate-400">Roster:</span>
                  <span className="font-bold text-slate-200">{config.isTeamBased ? "Teams" : "Individual players"}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-slate-400">Participant Count:</span>
                  <span className="font-bold text-slate-200">{config.participantCount}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-slate-400">Randomized Scores:</span>
                  <span className="font-bold text-slate-200">{config.randomizeScores ? "Yes" : "No"}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-slate-400">Seed Method:</span>
                  <span className="font-mono text-slate-300 font-bold">{config.seedMethod || "Random"}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-slate-400">Random Seed:</span>
                  <span className="font-mono text-slate-300 truncate max-w-[150px]" title={config.tournamentId}>{config.tournamentId || "Default"}</span>
                </div>
              </div>
            </div>

            {/* Execution Performance Timeline */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
              <h3 className="text-xs font-bold text-slate-300 uppercase tracking-widest font-mono flex items-center gap-2">
                <Clock className="h-4 w-4 text-indigo-400" />
                Execution Timeline
              </h3>
              <div className="space-y-3 font-mono text-[11px] text-slate-300">
                <div className="p-3 bg-slate-950/40 border border-slate-850 rounded-xl flex justify-between items-center">
                  <span>Total Exec Duration:</span>
                  <span className="text-indigo-400 font-bold">{duration} ms</span>
                </div>
                <div className="p-3 bg-slate-950/40 border border-slate-850 rounded-xl flex justify-between items-center">
                  <span>Simulation Speed:</span>
                  <span className="text-emerald-400 font-bold">{speed} matches/sec</span>
                </div>
                <div className="p-3 bg-slate-950/40 border border-slate-850 rounded-xl flex justify-between items-center">
                  <span>Matches Logged:</span>
                  <span className="text-amber-400 font-bold">{matchesPlayed} played</span>
                </div>
                <div className="p-3 bg-slate-950/40 border border-slate-850 rounded-xl flex justify-between items-center">
                  <span>Rounds Calculated:</span>
                  <span className="text-purple-400 font-bold">{getRoundsCount(t)} rounds</span>
                </div>
              </div>
            </div>

            {/* Placement Standings */}
            {summary?.championName && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
                <h3 className="text-xs font-bold text-slate-300 uppercase tracking-widest font-mono flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-amber-400 fill-amber-400/10" />
                  Standing Leaders
                </h3>
                <div className="space-y-2.5">
                  <div className="flex items-center gap-3 p-3 bg-amber-600/5 border border-amber-500/20 rounded-xl">
                    <div className="h-7 w-7 rounded bg-amber-500/10 border border-amber-500/30 flex items-center justify-center font-bold text-amber-400 text-xs shrink-0">1</div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-amber-400 font-bold font-mono">Champion</p>
                      <p className="text-xs font-extrabold text-white truncate">{summary.championName}</p>
                    </div>
                  </div>

                  {summary.runnerUpName && (
                    <div className="flex items-center gap-3 p-3 bg-slate-950/40 border border-slate-850 rounded-xl">
                      <div className="h-7 w-7 rounded bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-slate-400 text-xs shrink-0">2</div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold font-mono">Runner-up</p>
                        <p className="text-xs font-extrabold text-slate-200 truncate">{summary.runnerUpName}</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right Side: Interactive logs, validation problems */}
          <div className="lg:col-span-2 space-y-6">
            {/* Validation report details if failed */}
            {(!summary?.validationPassed || simulation.status === "FAILED") && (
              <div className="bg-red-950/10 border border-red-900/40 rounded-2xl p-5 space-y-3 shadow-xl">
                <div className="flex items-center gap-2 text-red-400">
                  <ShieldAlert className="h-5 w-5 shrink-0" />
                  <h4 className="text-xs font-extrabold uppercase tracking-widest font-mono">Validator Anomalies Detected</h4>
                </div>
                <p className="text-xs text-slate-400 font-sans">
                  The automatic tournament validation audit flagged structural anomalies or rule breaks during simulation replay:
                </p>
                {simulation.failure ? (
                  <div className="bg-black/40 p-3 rounded-xl border border-red-950/50 font-mono text-[11px] text-red-300 leading-normal whitespace-pre-wrap">
                    {simulation.failure.error}
                    {simulation.failure.stack && (
                      <span className="block mt-2 text-[10px] text-red-400 max-h-32 overflow-y-auto whitespace-pre font-sans">
                        {simulation.failure.stack}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="bg-black/40 p-3 rounded-xl border border-red-950/50 font-mono text-[11px] text-red-300">
                    Critical validation threshold broken: Tournament engine completed without generating final champions, or double-reported completed nodes.
                  </div>
                )}
              </div>
            )}

            {/* Developer Interactive Console Logs */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl flex flex-col h-[500px]" id="sim-details-logs-panel">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3 shrink-0">
                <div className="flex items-center gap-2">
                  <Terminal className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-xs font-bold text-slate-300 uppercase tracking-widest font-mono">Simulator Terminal Log</h3>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-slate-500 font-bold">{simulation.logs.length} entries</span>
                </div>
              </div>

              {/* Terminal Filters */}
              <div className="flex flex-col sm:flex-row gap-2 shrink-0">
                <div className="flex-1 relative">
                  <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
                  <input
                    type="text"
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="Filter logs by message string..."
                    className="w-full pl-8 pr-2.5 py-1.5 bg-slate-950 border border-slate-850 rounded-lg text-[11px] font-mono text-white focus:outline-none focus:border-emerald-500 placeholder-slate-500"
                    id="sim-terminal-search"
                  />
                </div>
                <select
                  value={logLevelFilter}
                  onChange={(e) => setLogLevelFilter(e.target.value as any)}
                  className="px-2.5 py-1.5 bg-slate-950 border border-slate-850 rounded-lg text-[10px] font-bold font-mono text-slate-300 focus:outline-none focus:border-emerald-500"
                  id="sim-terminal-filter-level"
                >
                  <option value="ALL">ALL LEVELS</option>
                  <option value={SimulationLogLevel.INFO}>INFO</option>
                  <option value={SimulationLogLevel.WARN}>WARN</option>
                  <option value={SimulationLogLevel.ERROR}>ERROR</option>
                  <option value={SimulationLogLevel.DEBUG}>DEBUG</option>
                </select>
              </div>

              {/* Logs Window */}
              <div className="flex-1 bg-slate-950 border border-slate-850 rounded-xl overflow-y-auto p-4 font-mono text-xs text-slate-300 space-y-1.5" id="sim-terminal-screen">
                {filteredLogs.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-slate-400 italic">
                    No matching log entries found.
                  </div>
                ) : (
                  filteredLogs.map((log, idx) => {
                    let color = "text-slate-300";
                    let bg = "";
                    if (log.level === SimulationLogLevel.ERROR) {
                      color = "text-red-400";
                      bg = "bg-red-950/20";
                    } else if (log.level === SimulationLogLevel.WARN) {
                      color = "text-amber-400";
                      bg = "bg-amber-950/20";
                    } else if (log.level === SimulationLogLevel.DEBUG) {
                      color = "text-blue-400";
                    } else if (log.level === SimulationLogLevel.INFO) {
                      color = "text-emerald-400";
                    }

                    const timeStr = new Date(log.timestamp).toLocaleTimeString([], { hour12: false });

                    return (
                      <div key={log.id || idx} className={`p-1 rounded flex gap-2 font-mono items-start ${bg}`} id={`log-row-${log.id}`}>
                        <span className="text-slate-500 select-none font-bold shrink-0">{timeStr}</span>
                        <span className={`font-black shrink-0 uppercase text-[10px] tracking-wide w-12 ${color}`}>
                          [{log.level}]
                        </span>
                        <span className="text-slate-300 break-all leading-normal flex-1">
                          {log.message}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* TAB 2: COMPREHENSIVE SIMULATION DEBUG INSPECTOR */
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          
          {/* Lateral Sub-tab navigation */}
          <div className="lg:col-span-1 space-y-2">
            <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest px-3 font-bold">Inspector Sub-Modules</div>
            
            <button
              onClick={() => setInspectorSubTab("deadlock")}
              className={`w-full px-4 py-3 text-left rounded-xl text-xs font-bold font-mono transition flex items-center justify-between border cursor-pointer ${
                inspectorSubTab === "deadlock" 
                  ? "bg-slate-800 text-white border-slate-700 shadow-md" 
                  : "bg-transparent text-slate-400 border-transparent hover:text-slate-200"
              }`}
            >
              <span className="flex items-center gap-2">
                <AlertTriangle className={`h-4 w-4 ${isDeadlocked ? "text-amber-400 animate-pulse" : "text-indigo-400"}`} />
                Deadlock & Diagnostics
              </span>
              {isDeadlocked && <span className="h-2 w-2 rounded-full bg-amber-500 animate-ping" />}
            </button>

            <button
              onClick={() => setInspectorSubTab("matches")}
              className={`w-full px-4 py-3 text-left rounded-xl text-xs font-bold font-mono transition flex items-center justify-between border cursor-pointer ${
                inspectorSubTab === "matches" 
                  ? "bg-slate-800 text-white border-slate-700 shadow-md" 
                  : "bg-transparent text-slate-400 border-transparent hover:text-slate-200"
              }`}
            >
              <span className="flex items-center gap-2">
                <Search className="h-4 w-4 text-blue-400" />
                Pending Match Inspector
              </span>
              <span className="px-1.5 py-0.5 bg-slate-950 text-[10px] text-slate-400 rounded-lg font-bold border border-slate-850">
                {totalPendingMatches}
              </span>
            </button>

            <button
              onClick={() => setInspectorSubTab("propagation")}
              className={`w-full px-4 py-3 text-left rounded-xl text-xs font-bold font-mono transition flex items-center justify-between border cursor-pointer ${
                inspectorSubTab === "propagation" 
                  ? "bg-slate-800 text-white border-slate-700 shadow-md" 
                  : "bg-transparent text-slate-400 border-transparent hover:text-slate-200"
              }`}
            >
              <span className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-purple-400" />
                Propagation Traces
              </span>
              <span className="px-1.5 py-0.5 bg-slate-950 text-[10px] text-slate-400 rounded-lg font-bold border border-slate-850">
                {totalCompletedMatches}
              </span>
            </button>

            <button
              onClick={() => setInspectorSubTab("timeline")}
              className={`w-full px-4 py-3 text-left rounded-xl text-xs font-bold font-mono transition flex items-center justify-between border cursor-pointer ${
                inspectorSubTab === "timeline" 
                  ? "bg-slate-800 text-white border-slate-700 shadow-md" 
                  : "bg-transparent text-slate-400 border-transparent hover:text-slate-200"
              }`}
            >
              <span className="flex items-center gap-2">
                <GitCommit className="h-4 w-4 text-emerald-400" />
                Simulation Timeline
              </span>
              <span className="px-1.5 py-0.5 bg-slate-950 text-[10px] text-slate-400 rounded-lg font-bold border border-slate-850">
                {timelineEvents.length}
              </span>
            </button>

            <button
              onClick={() => setInspectorSubTab("recovery")}
              className={`w-full px-4 py-3 text-left rounded-xl text-xs font-bold font-mono transition flex items-center justify-between border cursor-pointer ${
                inspectorSubTab === "recovery" 
                  ? "bg-slate-800 text-white border-slate-700 shadow-md" 
                  : "bg-transparent text-slate-400 border-transparent hover:text-slate-200"
              }`}
              id="btn-subtab-recovery"
            >
              <span className="flex items-center gap-2">
                <Wrench className="h-4 w-4 text-amber-400 animate-pulse" />
                Recovery & Repair
              </span>
              <span className="px-1.5 py-0.5 bg-slate-950 text-[10px] text-slate-400 rounded-lg font-bold border border-slate-850">
                Diagnostic
              </span>
            </button>
          </div>

          {/* Sub-tab view contents */}
          <div className="lg:col-span-3 space-y-6">
            
            {/* SUB-TAB 1: DEADLOCK & DIAGNOSTICS */}
            {inspectorSubTab === "deadlock" && (
              <div className="space-y-6 animate-fade-in">
                
                {/* Is Deadlocked warning banner */}
                {isDeadlocked ? (
                  <div className="p-6 bg-amber-950/15 border-2 border-amber-500/30 rounded-3xl space-y-3 relative overflow-hidden shadow-2xl">
                    <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
                      <AlertTriangle className="h-32 w-32 text-amber-500" />
                    </div>
                    <div className="flex items-center gap-2.5 text-amber-400">
                      <ShieldAlert className="h-6 w-6 animate-bounce" />
                      <h4 className="text-sm font-black uppercase tracking-wider font-mono">Critical Deadlock Detected</h4>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed font-sans max-w-2xl">
                      The simulation was forced to halt prematurely because it reached a terminal state with no playable matches available, but the bracket remains incomplete. Review the telemetry report below to diagnose matchmaking blockages.
                    </p>
                  </div>
                ) : (
                  <div className="p-4 bg-slate-900 border border-slate-800 rounded-3xl flex items-center gap-3">
                    <CheckCircle className="h-5 w-5 text-emerald-400 shrink-0" />
                    <div>
                      <h4 className="text-xs font-extrabold text-white font-mono uppercase leading-tight">Match Permutations Safe</h4>
                      <p className="text-[10px] text-slate-400">Simulation finished without deadlocking. Brackets resolved successfully.</p>
                    </div>
                  </div>
                )}

                {/* Detailed Diagnostic Report */}
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-6">
                  <div>
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest font-mono flex items-center gap-2">
                      <LayoutDashboard className="h-4 w-4 text-indigo-400" />
                      Telemetry Diagnostic Report
                    </h3>
                    <p className="text-[10px] text-slate-500 mt-1">Live telemetry indicators extracted dynamically from the tournament memory instance.</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    
                    {/* Item 1 */}
                    <div className="p-4 bg-slate-950/40 rounded-2xl border border-slate-850 flex items-center justify-between">
                      <span className="text-[11px] font-mono text-slate-400">Simulation ID</span>
                      <span className="text-xs font-mono font-bold text-white bg-slate-900 px-2 py-1 rounded border border-slate-800">
                        {simulation.simulationId}
                      </span>
                    </div>

                    {/* Item 2 */}
                    <div className="p-4 bg-slate-950/40 rounded-2xl border border-slate-850 flex items-center justify-between">
                      <span className="text-[11px] font-mono text-slate-400">Tournament Format</span>
                      <span className="text-xs font-bold text-slate-200">
                        {config.format}
                      </span>
                    </div>

                    {/* Item 3 */}
                    <div className="p-4 bg-slate-950/40 rounded-2xl border border-slate-850 flex items-center justify-between">
                      <span className="text-[11px] font-mono text-slate-400">Tournament Status</span>
                      <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded-lg ${
                        t?.status === "Completed" 
                          ? "bg-emerald-950/40 text-emerald-400 border border-emerald-900/30" 
                          : "bg-blue-950/40 text-blue-400 border border-blue-900/30"
                      }`}>
                        {t?.status || "Unknown"}
                      </span>
                    </div>

                    {/* Item 4 */}
                    <div className="p-4 bg-slate-950/40 rounded-2xl border border-slate-850 flex items-center justify-between">
                      <span className="text-[11px] font-mono text-slate-400">Current Stage</span>
                      <span className="text-xs font-bold text-slate-200 truncate max-w-[150px]" title={currentStageName}>
                        {currentStageName}
                      </span>
                    </div>

                    {/* Item 5 */}
                    <div className="p-4 bg-slate-950/40 rounded-2xl border border-slate-850 flex items-center justify-between">
                      <span className="text-[11px] font-mono text-slate-400">Current Round</span>
                      <span className="text-xs font-bold text-slate-200">
                        {currentRoundName}
                      </span>
                    </div>

                    {/* Item 6 */}
                    <div className="p-4 bg-slate-950/40 rounded-2xl border border-slate-850 flex items-center justify-between md:col-span-2">
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">Last Successfully Completed Match</span>
                      <span className="text-xs font-mono text-amber-400 truncate max-w-[300px] md:max-w-md font-bold" title={lastCompletedMatchText}>
                        {lastCompletedMatchText}
                      </span>
                    </div>

                    {/* Item 7 */}
                    <div className="p-4 bg-slate-950/40 rounded-2xl border border-slate-850 flex items-center justify-between">
                      <span className="text-[11px] font-mono text-slate-400">Total Completed Matches</span>
                      <span className="text-xs font-mono font-bold text-emerald-400">
                        {totalCompletedMatches} played
                      </span>
                    </div>

                    {/* Item 8 */}
                    <div className="p-4 bg-slate-950/40 rounded-2xl border border-slate-850 flex items-center justify-between">
                      <span className="text-[11px] font-mono text-slate-400">Remaining Pending Matches</span>
                      <span className="text-xs font-mono font-bold text-slate-400">
                        {totalPendingMatches} pending
                      </span>
                    </div>

                    {/* Item 9 */}
                    <div className="p-4 bg-slate-950/40 rounded-2xl border border-slate-850 flex items-center justify-between">
                      <span className="text-[11px] font-mono text-slate-400">Playable Matches (Now)</span>
                      <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded-lg ${
                        playableMatchesCount > 0 
                          ? "bg-indigo-950 text-indigo-400 border border-indigo-900/30" 
                          : "bg-red-950 text-red-400 border border-red-900/30 font-extrabold"
                      }`}>
                        {playableMatchesCount} active
                      </span>
                    </div>

                    {/* Item 10 */}
                    <div className="p-4 bg-slate-950/40 rounded-2xl border border-slate-850 flex items-center justify-between">
                      <span className="text-[11px] font-mono text-slate-400">Champion</span>
                      <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5 truncate">
                        <Trophy className="h-3 w-3 shrink-0" />
                        {summary?.championName || "Undetermined"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SUB-TAB 2: MATCH INSPECTOR (PENDING ONLY) */}
            {inspectorSubTab === "matches" && (
              <div className="space-y-6 animate-fade-in">
                
                {/* Search & Filters */}
                <div className="flex flex-col sm:flex-row gap-3 bg-slate-900 border border-slate-850 p-4 rounded-2xl shrink-0 shadow-lg">
                  <div className="flex-1 relative">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                    <input
                      type="text"
                      value={matchSearch}
                      onChange={(e) => setMatchSearch(e.target.value)}
                      placeholder="Search pending matches by player or ID..."
                      className="w-full pl-9 pr-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-white focus:outline-none focus:border-amber-500 placeholder-slate-500"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <Filter className="h-3.5 w-3.5 text-slate-400" />
                    <select
                      value={bracketFilter}
                      onChange={(e) => setBracketFilter(e.target.value)}
                      className="px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-[11px] font-bold font-mono text-slate-300 focus:outline-none focus:border-amber-500"
                    >
                      <option value="All">All Brackets</option>
                      <option value="Winners Bracket">Winners Bracket</option>
                      <option value="Losers Bracket">Losers Bracket</option>
                      <option value="Grand Final">Grand Final</option>
                      <option value="Grand Final Reset">Grand Final Reset</option>
                      <option value="Main Bracket">Main Bracket</option>
                    </select>
                  </div>
                </div>

                {/* Match Lists */}
                <div className="space-y-4">
                  {filteredMatches.length === 0 ? (
                    <div className="text-center py-12 bg-slate-900/35 rounded-3xl border border-slate-850 border-dashed text-slate-500 font-mono text-xs">
                      No matching pending matches found.
                    </div>
                  ) : (
                    filteredMatches.map(m => {
                      const bracketLabel = getMatchBracketLabel(m);
                      
                      // Highlight color based on bracket
                      let bracketColor = "bg-blue-950/40 text-blue-400 border-blue-900/30";
                      if (bracketLabel.includes("Loser")) bracketColor = "bg-amber-950/40 text-amber-400 border-amber-900/30";
                      else if (bracketLabel.includes("Reset")) bracketColor = "bg-red-950/40 text-red-400 border-red-900/30";
                      else if (bracketLabel.includes("Grand")) bracketColor = "bg-purple-950/40 text-purple-400 border-purple-900/30";

                      return (
                        <div key={m.id || m.matchId} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 hover:border-slate-750 transition space-y-4">
                          
                          {/* Match Header */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-850 pb-3">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono font-black text-slate-300">
                                {m.id || m.matchId}
                              </span>
                              <span className={`px-2 py-0.5 rounded-md text-[9px] font-mono font-bold border ${bracketColor}`}>
                                {bracketLabel}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-500 font-mono">
                              {m.roundName || `Round ${m.roundNumber}`}
                            </div>
                          </div>

                          {/* Players slots with reasoning */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            
                            {/* Player A Slot */}
                            <div className="p-3.5 bg-slate-950/60 rounded-xl border border-slate-850/65 space-y-2">
                              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold font-mono">Player A Slot</div>
                              {m.playerAId ? (
                                <div className="text-xs font-bold text-white flex items-center gap-2">
                                  <div className="h-2 w-2 rounded-full bg-emerald-500" />
                                  {m.playerAName}
                                  <span className="text-[9px] text-slate-500 font-mono">ID: {m.playerAId}</span>
                                </div>
                              ) : (
                                <div className="space-y-1">
                                  <div className="text-xs text-slate-400 font-bold italic">Unassigned (TBD)</div>
                                  <div className="px-2 py-1 bg-amber-500/5 border border-amber-500/10 text-[10px] text-amber-400 font-mono rounded flex items-center gap-1.5">
                                    <Info className="h-3 w-3 shrink-0" />
                                    {getParticipantExplanation(m, 'A', config.format)}
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Player B Slot */}
                            <div className="p-3.5 bg-slate-950/60 rounded-xl border border-slate-850/65 space-y-2">
                              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold font-mono">Player B Slot</div>
                              {m.playerBId ? (
                                <div className="text-xs font-bold text-white flex items-center gap-2">
                                  <div className="h-2 w-2 rounded-full bg-emerald-500" />
                                  {m.playerBName}
                                  <span className="text-[9px] text-slate-500 font-mono">ID: {m.playerBId}</span>
                                </div>
                              ) : (
                                <div className="space-y-1">
                                  <div className="text-xs text-slate-400 font-bold italic">Unassigned (TBD)</div>
                                  <div className="px-2 py-1 bg-amber-500/5 border border-amber-500/10 text-[10px] text-amber-400 font-mono rounded flex items-center gap-1.5">
                                    <Info className="h-3 w-3 shrink-0" />
                                    {getParticipantExplanation(m, 'B', config.format)}
                                  </div>
                                </div>
                              )}
                            </div>

                          </div>

                          {/* Destinations */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[10px] font-mono text-slate-400 bg-slate-950/20 p-3 rounded-xl border border-slate-850/40">
                            <div className="flex items-center gap-2">
                              <span className="text-slate-500">Winner Destination:</span>
                              <span className="font-bold text-white flex items-center gap-1">
                                <ArrowRight className="h-3 w-3 text-emerald-400" />
                                {m.nextMatchId ? `${m.nextMatchId} (Slot ${m.nextMatchSlot || "A"})` : "None (Championship Match)"}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-slate-500">Loser Destination:</span>
                              <span className="font-bold text-slate-300 flex items-center gap-1">
                                <ArrowRight className="h-3 w-3 text-red-400" />
                                {m.losersNextMatchId ? `${m.losersNextMatchId} (Slot ${m.losersNextMatchSlot || "A"})` : "None (Elimination)"}
                              </span>
                            </div>
                          </div>

                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* SUB-TAB 3: PROPAGATION TRACES */}
            {inspectorSubTab === "propagation" && (
              <div className="space-y-6 animate-fade-in">
                
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-lg space-y-3">
                  <h4 className="text-xs font-bold font-mono uppercase text-slate-300">Match Advancement Audit Trail</h4>
                  <p className="text-xs text-slate-400 font-sans leading-relaxed">
                    Trace the exact routing triggers fired by match scores to verify standard propagation channels.
                  </p>
                </div>

                <div className="space-y-4">
                  {completedMatchesSorted.length === 0 ? (
                    <div className="text-center py-12 bg-slate-900/35 rounded-3xl border border-slate-850 border-dashed text-slate-500 font-mono text-xs">
                      No completed matches have been traced yet. Complete some rounds to trace logic.
                    </div>
                  ) : (
                    completedMatchesSorted.map((m, idx) => {
                      const winnerName = m.winnerId === m.playerAId ? m.playerAName : m.playerBName;
                      const winnerId = m.winnerId;
                      const loserName = m.winnerId === m.playerAId ? m.playerBName : m.playerAId;
                      const loserId = m.winnerId === m.playerAId ? m.playerBId : m.playerAId;

                      // Winner Destination Trace details
                      const nextMatchId = m.nextMatchId;
                      const nextMatchSlot = m.nextMatchSlot;
                      let winnerTraceStatus = "No winner propagation target defined (Possible championship or final slot).";
                      let winnerSuccess = true;
                      
                      if (nextMatchId && winnerId) {
                        const target = allMatches.find(tm => tm.id === nextMatchId);
                        if (!target) {
                          winnerTraceStatus = `❌ Propagation failed: Target match [${nextMatchId}] does not exist in structure.`;
                          winnerSuccess = false;
                        } else {
                          const actualId = nextMatchSlot === 'B' ? target.playerBId : target.playerAId;
                          if (actualId === winnerId) {
                            winnerTraceStatus = `✅ Successfully propagated to [${nextMatchId}] Slot ${nextMatchSlot || 'A'}`;
                          } else if (actualId) {
                            const actualName = nextMatchSlot === 'B' ? target.playerBName : target.playerAName;
                            winnerTraceStatus = `❌ Propagation mismatch: Expected ${winnerName} in [${nextMatchId}] Slot ${nextMatchSlot || 'A'}, but found ${actualName}.`;
                            winnerSuccess = false;
                          } else {
                            winnerTraceStatus = `⏳ Propagation pending: Slot ${nextMatchSlot || 'A'} in [${nextMatchId}] remains empty (Possible queue hold or manual override).`;
                            winnerSuccess = false;
                          }
                        }
                      }

                      // Loser Destination Trace details
                      const losersNextMatchId = m.losersNextMatchId;
                      const losersNextMatchSlot = m.losersNextMatchSlot;
                      let loserTraceStatus = "💀 Eliminated from tournament (Single elimination bracket - no losers bracket propagation).";
                      let loserSuccess = true;

                      if (losersNextMatchId && loserId) {
                        const target = allMatches.find(tm => tm.id === losersNextMatchId);
                        if (!target) {
                          loserTraceStatus = `❌ Propagation failed: Target losers match [${losersNextMatchId}] does not exist.`;
                          loserSuccess = false;
                        } else {
                          const actualId = losersNextMatchSlot === 'B' ? target.playerBId : target.playerAId;
                          if (actualId === loserId) {
                            loserTraceStatus = `✅ Successfully propagated to losers [${losersNextMatchId}] Slot ${losersNextMatchSlot || 'A'}`;
                          } else if (actualId) {
                            const actualName = losersNextMatchSlot === 'B' ? target.playerBName : target.playerAName;
                            loserTraceStatus = `❌ Propagation mismatch: Expected ${loserName} in losers [${losersNextMatchId}] Slot ${losersNextMatchSlot || 'A'}, but found ${actualName}.`;
                            loserSuccess = false;
                          } else {
                            loserTraceStatus = `⏳ Propagation pending: Slot ${losersNextMatchSlot || 'A'} in losers [${losersNextMatchId}] remains empty.`;
                            loserSuccess = false;
                          }
                        }
                      }

                      return (
                        <div key={m.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 hover:border-slate-750 transition space-y-4">
                          
                          {/* Match Header */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-850 pb-3">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono font-black text-emerald-400">
                                Trace #{idx + 1}: {m.id}
                              </span>
                              <span className="px-1.5 py-0.5 bg-slate-950 text-[9px] font-mono font-bold text-slate-500 rounded border border-slate-850">
                                {getMatchBracketLabel(m)}
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {m.playerAName} ({m.scoreA}) vs {m.playerBName} ({m.scoreB})
                            </span>
                          </div>

                          {/* Propagation Diagram flows */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            
                            {/* Winner Advancement Flow */}
                            <div className="p-4 bg-slate-950/50 rounded-xl border border-slate-850 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-mono text-emerald-400 font-bold uppercase tracking-wider">Advancement (Winner)</span>
                                <span className="text-xs font-bold text-white">{winnerName || "Determined"}</span>
                              </div>
                              <div className="font-mono text-[10px] text-slate-400 space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <span>Routing Target:</span>
                                  <span className="text-slate-200">{nextMatchId ? `${nextMatchId} Slot ${nextMatchSlot || 'A'}` : "None"}</span>
                                </div>
                                <div className={`p-2 rounded-lg border text-[10px] mt-2 flex items-center gap-1.5 ${
                                  winnerSuccess 
                                    ? "bg-emerald-950/15 border-emerald-900/30 text-emerald-400" 
                                    : "bg-red-950/15 border-red-900/30 text-red-400"
                                }`}>
                                  {winnerSuccess ? <CheckCircle2 className="h-3 w-3 shrink-0" /> : <XCircle className="h-3 w-3 shrink-0" />}
                                  <span>{winnerTraceStatus}</span>
                                </div>
                              </div>
                            </div>

                            {/* Loser Elimination / Consolidation Flow */}
                            <div className="p-4 bg-slate-950/50 rounded-xl border border-slate-850 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-mono text-red-400 font-bold uppercase tracking-wider font-mono">Advancement (Loser)</span>
                                <span className="text-xs font-bold text-slate-300">{loserName || "Determined"}</span>
                              </div>
                              <div className="font-mono text-[10px] text-slate-400 space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <span>Routing Target:</span>
                                  <span className="text-slate-200">{losersNextMatchId ? `${losersNextMatchId} Slot ${losersNextMatchSlot || 'A'}` : "None"}</span>
                                </div>
                                <div className={`p-2 rounded-lg border text-[10px] mt-2 flex items-center gap-1.5 ${
                                  loserSuccess 
                                    ? loserTraceStatus.includes("Eliminated") 
                                      ? "bg-slate-900/50 border-slate-800 text-slate-400" 
                                      : "bg-emerald-950/15 border-emerald-900/30 text-emerald-400"
                                    : "bg-red-950/15 border-red-900/30 text-red-400"
                                }`}>
                                  {loserSuccess ? <CheckCircle2 className="h-3 w-3 shrink-0" /> : <XCircle className="h-3 w-3 shrink-0" />}
                                  <span>{loserTraceStatus}</span>
                                </div>
                              </div>
                            </div>

                          </div>

                        </div>
                      );
                    })
                  )}
                </div>

              </div>
            )}

            {/* SUB-TAB 4: SIMULATION TIMELINE */}
            {inspectorSubTab === "timeline" && (
              <div className="space-y-6 animate-fade-in">
                
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
                  <h4 className="text-xs font-bold font-mono uppercase text-slate-300 mb-4 flex items-center gap-2">
                    <Activity className="h-4 w-4 text-emerald-400 animate-pulse" />
                    Permutations Chronology
                  </h4>

                  <div className="relative border-l border-slate-800 pl-6 ml-3 space-y-8 py-2">
                    {timelineEvents.map((event, index) => {
                      // Icon style mapping
                      let iconColor = "bg-indigo-950 text-indigo-400 border-indigo-800/30";
                      if (event.type === 'success') iconColor = "bg-emerald-950 text-emerald-400 border-emerald-800/30";
                      else if (event.type === 'error') iconColor = "bg-red-950 text-red-400 border-red-800/30";
                      else if (event.type === 'warn') iconColor = "bg-amber-950 text-amber-400 border-amber-800/30";

                      const timeStr = new Date(event.timestamp).toLocaleTimeString([], { hour12: false });

                      return (
                        <div key={index} className="relative group">
                          
                          {/* Circle indicator */}
                          <div className={`absolute -left-[35px] top-0 h-6 w-6 rounded-full border flex items-center justify-center font-bold font-mono text-[10px] shadow-sm ${iconColor}`}>
                            {index + 1}
                          </div>

                          {/* Event info */}
                          <div className="space-y-1.5 text-left">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono font-black text-white uppercase tracking-wider">
                                {event.title}
                              </span>
                              <span className="text-[9px] text-slate-500 font-mono font-bold">
                                {timeStr}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 font-sans leading-relaxed">
                              {event.description}
                            </p>
                            {event.meta && (
                              <div className="p-2 bg-slate-950 rounded-xl border border-slate-850 inline-block font-mono text-[10px] text-slate-400">
                                {event.meta}
                              </div>
                            )}
                          </div>

                        </div>
                      );
                    })}
                  </div>
                </div>

              </div>
            )}

            {inspectorSubTab === "recovery" && (
              <TournamentRepairDiagnostic
                initialTournament={t}
                format={config.format}
                simulationId={simulation.simulationId}
                logs={simulation.logs}
              />
            )}

          </div>

        </div>
      )}
    </div>
  );
};
