/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Tournament, Match, MatchStatus, TournamentStatus } from "../types";
import { OperationsStatusCard } from "./OperationsStatusCard";
import { OperationsMatchQueue } from "./OperationsMatchQueue";
import { OperationsOfficialsPanel } from "./OperationsOfficialsPanel";
import { OperationsIncidentPanel } from "./OperationsIncidentPanel";
import { OperationsAnnouncementsPanel } from "./OperationsAnnouncementsPanel";
import { getIncidentReports } from "../utils/officialEvidence";
import { AnnouncementManager } from "../AnnouncementManager";
import { 
  Play, Pause, AlertTriangle, Shield, ShieldAlert, Megaphone, 
  Settings, Layers, TrendingUp, BarChart4, Download, Radio, Users, HeartPulse, RefreshCw, Clock
} from "lucide-react";
import { MatchControlPanel } from "./MatchControlPanel";
import { schedulerService } from "../services/schedulerService";

interface TournamentOperationsCenterProps {
  tournament: Tournament;
  onUpdateTournament: (t: Tournament) => void;
  onSystemLog: (text: string) => void;
  currentUser: any;
  setActiveTab: (tab: any) => void;
}

export const TournamentOperationsCenter: React.FC<TournamentOperationsCenterProps> = ({
  tournament,
  onUpdateTournament,
  onSystemLog,
  currentUser,
  setActiveTab
}) => {
  const [selectedControlMatch, setSelectedControlMatch] = React.useState<Match | null>(null);
  const [incidentRefreshKey, setIncidentRefreshKey] = React.useState(0);

  // Derive flat match list from rounds
  const allMatches = React.useMemo(() => {
    const matches: Match[] = [];
    if (tournament.rounds) {
      tournament.rounds.forEach(r => {
        if (r.matches) {
          r.matches.forEach(m => {
            matches.push({
              ...m,
              roundName: r.name,
              roundNumber: r.roundNumber
            });
          });
        }
      });
    }
    // Also include stage rounds if multi-stage
    if (tournament.stages) {
      tournament.stages.forEach(st => {
        if (st.rounds) {
          st.rounds.forEach(r => {
            if (r.matches) {
              r.matches.forEach(m => {
                matches.push({
                  ...m,
                  roundName: `${st.name} - ${r.name}`,
                  roundNumber: r.roundNumber
                });
              });
            }
          });
        }
      });
    }
    return matches;
  }, [tournament]);

  // Operational metrics calculations
  const metrics = React.useMemo(() => {
    const total = allMatches.length;
    const completed = allMatches.filter(m => m.status === MatchStatus.COMPLETED).length;
    const live = allMatches.filter(m => m.status === MatchStatus.LIVE).length;
    const ready = allMatches.filter(m => m.status === MatchStatus.READY).length;
    const delayed = allMatches.filter(m => m.isDelayed).length;

    // Incidents count
    const incidents = getIncidentReports().filter(i => i.tournamentId === tournament.id && i.status === 'PENDING').length;

    // Announcements count
    const announcements = AnnouncementManager.getBroadcasts(tournament.id).length;

    // Completion percentage
    const completionPercentage = total > 0 ? Math.round((completed / total) * 100) : 0;

    // Average match delay (simulated or real)
    const delayedMatchesList = allMatches.filter(m => m.isDelayed);
    const averageDelay = delayedMatchesList.length > 0 ? 15 : 0; // standard 15 minute average delay if we have delays

    // Estimated finish time
    const matchesRemaining = total - completed;
    const duration = tournament.schedulingSettings?.matchDuration || 30; // default 30 mins
    const estimatedMinutesNeeded = Math.ceil((matchesRemaining * duration) / Math.max(1, live));
    
    const now = new Date();
    now.setMinutes(now.getMinutes() + (live > 0 ? estimatedMinutesNeeded : matchesRemaining * 10));
    const estimatedFinishString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    // Derive active officials count
    const uniqueOfficials = new Set<string>();
    allMatches.forEach(m => {
      if (m.referee) uniqueOfficials.add(m.referee);
    });
    const activeOfficials = Math.max(2, uniqueOfficials.size); // minimum 2 default refs

    return {
      total,
      completed,
      live,
      ready,
      delayed,
      incidents,
      announcements,
      completionPercentage,
      averageDelay,
      estimatedFinishString,
      activeOfficials
    };
  }, [allMatches, tournament]);

  // Tournament Health Indicators
  const healthIndicators = React.useMemo(() => {
    const isRegComplete = !tournament.isRegistrationOpen;
    const isBracketGenerated = allMatches.length > 0;
    const matchesWithRef = allMatches.filter(m => m.referee && m.referee !== "Default Ref").length;
    const refereeCoveragePercent = allMatches.length > 0 ? Math.round((matchesWithRef / allMatches.length) * 100) : 0;

    return {
      registration: isRegComplete ? 'GREEN' : 'YELLOW',
      bracket: isBracketGenerated ? 'GREEN' : 'RED',
      officials: refereeCoveragePercent > 40 ? 'GREEN' : (refereeCoveragePercent > 10 ? 'YELLOW' : 'RED'),
      disputes: metrics.incidents > 0 ? 'RED' : 'GREEN',
      refereeCoveragePercent
    };
  }, [tournament, allMatches, metrics]);

  // Export local backup file (JSON download)
  const handleExportTournament = () => {
    try {
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(tournament, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `bracket_champ_operations_backup_${tournament.id}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      onSystemLog("Tournament backup file exported successfully.");
    } catch (e) {
      console.error("Export error", e);
    }
  };

  // Generate next round logic helper (simulation/trigger)
  const handleGenerateNextRound = () => {
    // Look for ready matches to generate or prompt
    onSystemLog("Command requested: Generate Next Round.");
    alert("Brackets are evaluated dynamically based on match submissions! To generate or advance rounds, complete the active matches in the current round.");
  };

  const handleScrollToAnnouncements = () => {
    const elem = document.getElementById("operations-announcements-panel");
    if (elem) {
      elem.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16 animate-fadeIn font-sans text-left" id="tournament-operations-center-container">
      
      {/* HEADER AND QUICK INFORMATION */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-950 border border-slate-850 p-6 rounded-2xl shadow-2xl">
        <div className="space-y-1.5 text-left">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping"></span>
            <span className="text-[10px] font-mono tracking-wider font-bold uppercase text-rose-400">
              Live Tournament Command Center
            </span>
          </div>
          <h2 className="text-xl font-black text-slate-100 font-sans tracking-tight">
            {tournament.name} Operations Room
          </h2>
          <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
            Real-time control room for directors and tournament managers. Open this dashboard on-site or during livestreamed events to operate match flows, resolve disputes, and broadcast alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => {
              setIncidentRefreshKey(prev => prev + 1);
              onSystemLog("Refreshed live operations state.");
            }}
            className="h-10 px-4 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-xs font-bold rounded-xl transition cursor-pointer flex items-center gap-1.5 shadow-lg shadow-slate-950/20"
            title="Refresh Live Data Feed"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Refresh Room</span>
          </button>
          <button
            onClick={handleExportTournament}
            className="h-10 px-4 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-xs font-bold rounded-xl transition cursor-pointer flex items-center gap-1.5 shadow-lg shadow-slate-950/20"
            title="Export full tournament bracket JSON data file"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Backup Bracket</span>
          </button>
        </div>
      </div>

      {/* 1. RESPONSIVE KPI CARD GRID */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
        <OperationsStatusCard
          title="Live Matches"
          value={metrics.live}
          subtitle={`${metrics.completed}/${metrics.total} Completed`}
          icon={<Radio className="w-5 h-5" />}
          colorScheme="emerald"
          id="stat-live-matches"
        />
        <OperationsStatusCard
          title="Ready Matches"
          value={metrics.ready}
          subtitle="Waiting on official"
          icon={<Play className="w-5 h-5" />}
          colorScheme="blue"
          id="stat-ready-matches"
        />
        <OperationsStatusCard
          title="Delayed Matches"
          value={metrics.delayed}
          subtitle={`Avg Delay: ${metrics.averageDelay}m`}
          icon={<AlertTriangle className="w-5 h-5" />}
          colorScheme="amber"
          id="stat-delayed-matches"
        />
        <OperationsStatusCard
          title="Match Officials"
          value={metrics.activeOfficials}
          subtitle="Available / In-Match"
          icon={<Shield className="w-5 h-5" />}
          colorScheme="indigo"
          id="stat-active-officials"
        />
        <OperationsStatusCard
          title="Active Disputes"
          value={metrics.incidents}
          subtitle="Requires attention"
          icon={<ShieldAlert className="w-5 h-5" />}
          colorScheme="rose"
          id="stat-pending-incidents"
        />
        <OperationsStatusCard
          title="Broadcasts"
          value={metrics.announcements}
          subtitle="Public alerts sent"
          icon={<Megaphone className="w-5 h-5" />}
          colorScheme="violet"
          id="stat-announcements"
        />
      </div>

      {/* MAIN TWO COLUMN GRID LAYOUT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* COLUMN A: Matches Queue (7 cols on desktop) */}
        <div className="lg:col-span-8 space-y-6">
          <OperationsMatchQueue
            matches={allMatches}
            tournamentName={tournament.name}
            onOpenMatch={(m) => setSelectedControlMatch(m)}
            onOpenBracket={() => setActiveTab('brackets')}
            onSystemLog={onSystemLog}
          />

          <OperationsAnnouncementsPanel
            tournamentId={tournament.id}
            tournamentName={tournament.name}
            onSystemLog={onSystemLog}
          />
        </div>

        {/* COLUMN B: Side panels - Health, Officials, Incidents (4 cols on desktop) */}
        <div className="lg:col-span-4 space-y-6">
          
          {/* TOURNAMENT HEALTH RADAR CARD */}
          <div className="bg-slate-950 border border-slate-850 rounded-2xl p-5 shadow-2xl space-y-4 font-sans text-left" id="operations-health-card">
            <h3 className="text-sm font-bold text-slate-100 font-sans tracking-tight flex items-center gap-2">
              <HeartPulse className="w-4 h-4 text-rose-400" />
              Tournament Health Radar
            </h3>
            
            <div className="space-y-3">
              {/* Registration */}
              <div className="flex justify-between items-center text-xs pb-2.5 border-b border-slate-900">
                <span className="text-slate-400 font-medium">Registration Status</span>
                <div className="flex items-center gap-1.5">
                  <span className={`h-2.5 w-2.5 rounded-full ${healthIndicators.registration === 'GREEN' ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
                  <span className="font-mono text-[10px] font-bold text-slate-200">
                    {tournament.isRegistrationOpen ? 'REGISTRATION OPEN' : 'REGISTRATION CLOSED'}
                  </span>
                </div>
              </div>

              {/* Bracket Lock */}
              <div className="flex justify-between items-center text-xs pb-2.5 border-b border-slate-900">
                <span className="text-slate-400 font-medium">Bracket Generated</span>
                <div className="flex items-center gap-1.5">
                  <span className={`h-2.5 w-2.5 rounded-full ${healthIndicators.bracket === 'GREEN' ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
                  <span className="font-mono text-[10px] font-bold text-slate-200">
                    {healthIndicators.bracket === 'GREEN' ? 'BRACKET ACTIVE' : 'NO BRACKET'}
                  </span>
                </div>
              </div>

              {/* Officials Coverage */}
              <div className="flex justify-between items-center text-xs pb-2.5 border-b border-slate-900">
                <span className="text-slate-400 font-medium">Referee Coverage</span>
                <div className="flex items-center gap-1.5">
                  <span className={`h-2.5 w-2.5 rounded-full ${healthIndicators.officials === 'GREEN' ? 'bg-emerald-500' : (healthIndicators.officials === 'YELLOW' ? 'bg-amber-500' : 'bg-rose-500')}`}></span>
                  <span className="font-mono text-[10px] font-bold text-slate-200">
                    {healthIndicators.refereeCoveragePercent}% Covered
                  </span>
                </div>
              </div>

              {/* Live Disputes */}
              <div className="flex justify-between items-center text-xs pb-2.5 border-b border-slate-900">
                <span className="text-slate-400 font-medium">Unresolved Disputes</span>
                <div className="flex items-center gap-1.5">
                  <span className={`h-2.5 w-2.5 rounded-full ${healthIndicators.disputes === 'GREEN' ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
                  <span className="font-mono text-[10px] font-bold text-slate-200">
                    {metrics.incidents} Pending
                  </span>
                </div>
              </div>

              {/* Progress and Estimated Finish */}
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400 font-medium">Overall Progress</span>
                  <span className="font-mono font-bold text-sky-400">{metrics.completionPercentage}%</span>
                </div>
                <div className="w-full bg-slate-900 h-2 rounded-full border border-slate-800 overflow-hidden">
                  <div 
                    className="bg-sky-500 h-full rounded-full transition-all duration-500"
                    style={{ width: `${metrics.completionPercentage}%` }}
                  ></div>
                </div>
                <span className="text-[10px] text-slate-500 font-mono block text-right mt-1">
                  Est. Finish Time: {metrics.estimatedFinishString}
                </span>
              </div>
            </div>
          </div>

          {/* RUNTIME SCHEDULER & DELAY CONTROLLER */}
          <div className="bg-slate-950 border border-slate-850 rounded-2xl p-5 shadow-2xl space-y-4 font-sans text-left" id="operations-scheduler-card">
            <h3 className="text-sm font-bold text-slate-100 font-sans tracking-tight flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-400" />
              Runtime Scheduler & Delays
            </h3>
            
            <div className="space-y-4 text-xs">
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Adjust remaining match start times sequentially or inject tournament-wide delays with automatic notification alerts.
              </p>

              <div className="space-y-2.5">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">Delay Minutes</label>
                  <input
                    type="number"
                    id="scheduler-delay-minutes"
                    defaultValue="15"
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-slate-100 font-mono focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">Delay Reason</label>
                  <input
                    type="text"
                    id="scheduler-delay-reason"
                    placeholder="Technical difficulties, weather, etc."
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    onClick={() => {
                      const minsInput = document.getElementById("scheduler-delay-minutes") as HTMLInputElement;
                      const reasonInput = document.getElementById("scheduler-delay-reason") as HTMLInputElement;
                      const mins = parseInt(minsInput?.value || "15", 10);
                      const reason = reasonInput?.value || "Unscheduled tournament delay";
                      
                      const updated = schedulerService.propagateDelay(tournament, mins, reason);
                      onUpdateTournament(updated);
                      onSystemLog(`Propagated ${mins} minute delay: ${reason}`);
                      alert(`Successfully added a ${mins} minute delay to all remaining matches!`);
                      if (reasonInput) reasonInput.value = "";
                    }}
                    className="flex-1 h-9 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 font-bold rounded-lg transition text-center flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                    Inject Delay
                  </button>

                  <button
                    onClick={() => {
                      const updated = schedulerService.autoScheduleTournament(tournament);
                      onUpdateTournament(updated);
                      onSystemLog(`Recalculated sequential schedule and ETAs.`);
                      alert(`Sequential schedule and ETAs successfully recalculated!`);
                    }}
                    className="flex-1 h-9 bg-slate-900 hover:bg-slate-800 border border-slate-850 text-slate-300 hover:text-white font-bold rounded-lg transition text-center flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
                    Recalculate
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-900 flex justify-between items-center">
                <span className="text-[10px] font-mono text-slate-400">Execution Status</span>
                <button
                  onClick={() => {
                    const updated = schedulerService.resumeTournament(tournament);
                    onUpdateTournament(updated);
                    onSystemLog(`Resumed tournament schedule execution.`);
                    alert(`Tournament schedule has been resumed!`);
                  }}
                  className="px-2.5 py-1 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20 rounded-md transition font-mono font-bold text-[10px] flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-2.5 h-2.5 text-emerald-400" />
                  Resume Play
                </button>
              </div>
            </div>
          </div>

          <OperationsOfficialsPanel
            matches={allMatches}
            onOpenMatch={(m) => setSelectedControlMatch(m)}
            onSystemLog={onSystemLog}
            currentUser={currentUser}
            tournament={tournament}
          />

          <OperationsIncidentPanel
            key={incidentRefreshKey}
            matches={allMatches}
            tournamentId={tournament.id}
            onOpenMatch={(m) => setSelectedControlMatch(m)}
            onSystemLog={onSystemLog}
            onIncidentResolved={() => setIncidentRefreshKey(prev => prev + 1)}
          />

        </div>
      </div>

      {/* FLOATING QUICK ACTIONS BAR */}
      <div className="fixed bottom-6 right-6 z-40 bg-slate-950/90 backdrop-blur-md border border-slate-800 rounded-full py-2 px-5 shadow-2xl flex items-center gap-4 border-b-2 border-b-blue-500 animate-slideUp">
        <span className="text-[10px] font-mono tracking-wider font-black text-slate-400 uppercase hidden md:inline border-r border-slate-800 pr-3">
          Ops center
        </span>
        
        <button
          onClick={handleGenerateNextRound}
          className="p-2 text-slate-400 hover:text-white transition cursor-pointer flex flex-col items-center gap-0.5"
          title="Advance or generate next round bracket"
        >
          <Layers className="w-4 h-4 text-sky-400" />
          <span className="text-[8px] font-bold uppercase font-mono tracking-wide">Advance</span>
        </button>

        <button
          onClick={handleScrollToAnnouncements}
          className="p-2 text-slate-400 hover:text-white transition cursor-pointer flex flex-col items-center gap-0.5"
          title="Broadcast announcement to teams"
        >
          <Megaphone className="w-4 h-4 text-amber-400" />
          <span className="text-[8px] font-bold uppercase font-mono tracking-wide">Alert</span>
        </button>

        <button
          onClick={() => setActiveTab('brackets')}
          className="p-2 text-slate-400 hover:text-white transition cursor-pointer flex flex-col items-center gap-0.5"
          title="Open Tournament Bracket and Standings"
        >
          <BarChart4 className="w-4 h-4 text-indigo-400" />
          <span className="text-[8px] font-bold uppercase font-mono tracking-wide">Bracket</span>
        </button>
      </div>

      {/* REFEREE/MATCH CONTROL MODAL OVERLAY */}
      {selectedControlMatch && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/90 backdrop-blur-md overflow-y-auto p-4 sm:p-6 animate-fadeIn">
          <div className="w-full max-w-5xl rounded-3xl border border-slate-800 bg-slate-950 overflow-hidden shadow-2xl relative my-8">
            <div className="p-4 bg-slate-900 border-b border-slate-850 flex justify-between items-center">
              <span className="text-xs font-mono font-black text-slate-400 uppercase tracking-widest">
                Match Ops Control Dashboard • Match #{selectedControlMatch.matchNumber || selectedControlMatch.matchIndex}
              </span>
              <button
                onClick={() => {
                  setSelectedControlMatch(null);
                  setIncidentRefreshKey(prev => prev + 1); // Trigger incident/queue reload on close
                }}
                className="h-8 w-8 rounded-full bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-white transition cursor-pointer font-bold font-mono text-sm flex items-center justify-center border border-slate-850"
              >
                ✕
              </button>
            </div>

            {/* Embed MatchControlPanel directly in a read/write referee workspace modal */}
            <div className="p-6">
              <MatchControlPanel
                match={selectedControlMatch}
                tournament={tournament}
                onUpdateMatch={(updated) => {
                  // Propagate match updates back to the parent tournament state array
                  const updatedRounds = tournament.rounds.map(r => {
                    const foundIndex = r.matches.findIndex(m => m.id === selectedControlMatch.id);
                    if (foundIndex !== -1) {
                      const updatedMatches = [...r.matches];
                      updatedMatches[foundIndex] = {
                        ...updatedMatches[foundIndex],
                        status: updated.status,
                        scoreA: updated.scoreA,
                        scoreB: updated.scoreB,
                        winnerId: updated.winnerId,
                        winnerAOrB: updated.winnerAOrB,
                        isDelayed: updated.isDelayed,
                        delayReason: updated.delayReason,
                        referee: updated.referee,
                        resource: updated.resource
                      };
                      return { ...r, matches: updatedMatches };
                    }
                    return r;
                  });

                  onUpdateTournament({
                    ...tournament,
                    rounds: updatedRounds
                  });
                  if (tournament.status === TournamentStatus.LIVE) {
                    onSystemLog(`Match #${selectedControlMatch.matchNumber || selectedControlMatch.matchIndex} state modified in Live Operations.`);
                  }
                  setSelectedControlMatch(null);
                  setIncidentRefreshKey(prev => prev + 1);
                }}
                onClose={() => {
                  setSelectedControlMatch(null);
                  setIncidentRefreshKey(prev => prev + 1);
                }}
                currentUser={currentUser}
              />
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
