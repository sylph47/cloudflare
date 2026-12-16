/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { MatchOfficial, getOfficialWorkload } from "./officialAssignments";
import { Tournament, Match } from "../types";
import { 
  Star, 
  Clock, 
  AlertTriangle, 
  Award, 
  MapPin, 
  Languages, 
  CheckCircle, 
  Play, 
  LogOut, 
  Coffee, 
  Mail, 
  History, 
  Sliders, 
  UserMinus, 
  UserCheck 
} from "lucide-react";

interface OfficialPerformanceCardProps {
  official: MatchOfficial;
  tournament: Tournament;
  onAssignClick: (official: MatchOfficial) => void;
  onReassignClick: (official: MatchOfficial) => void;
  onRemoveClick: (official: MatchOfficial) => void;
  onStatusChange: (officialId: string, status: MatchOfficial['status']) => void;
  onViewWorkspaceClick: (official: MatchOfficial) => void;
  onViewHistoryClick: (official: MatchOfficial) => void;
  onMessageClick: (official: MatchOfficial) => void;
  onRemoveFromRosterClick?: (official: MatchOfficial) => void;
}

export const OfficialPerformanceCard: React.FC<OfficialPerformanceCardProps> = ({
  official,
  tournament,
  onAssignClick,
  onReassignClick,
  onRemoveClick,
  onStatusChange,
  onViewWorkspaceClick,
  onViewHistoryClick,
  onMessageClick,
  onRemoveFromRosterClick
}) => {
  // Real dynamic calculation coupled with showcase/historical data
  const workload = getOfficialWorkload(official.name, tournament);
  
  // Combine real with historical data to avoid fake values
  const totalOfficiated = official.matchesOfficiated + workload.completedMatchesCount;
  const totalIncidents = official.incidentsHandled + workload.incidentsSubmitted;
  
  // Color styling based on availability status
  const getStatusBadgeStyles = (status: MatchOfficial['status']) => {
    switch (status) {
      case "Available":
        return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
      case "Busy":
        return "bg-amber-500/10 text-amber-400 border-amber-500/20";
      case "Break":
        return "bg-sky-500/10 text-sky-400 border-sky-500/20";
      case "Offline":
        return "bg-slate-500/10 text-slate-400 border-slate-500/20";
      case "Unavailable":
        return "bg-rose-500/10 text-rose-400 border-rose-500/20";
      default:
        return "bg-slate-500/10 text-slate-400 border-slate-500/20";
    }
  };

  const getWorkloadStyles = (level: string) => {
    switch (level) {
      case "Overloaded":
        return "bg-rose-500/10 text-rose-400 border-rose-500/30 animate-pulse";
      case "High":
        return "bg-amber-500/10 text-amber-400 border-amber-500/25";
      case "Medium":
        return "bg-blue-500/10 text-blue-400 border-blue-500/20";
      default:
        return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
    }
  };

  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 hover:border-slate-700/80 transition-all duration-300 flex flex-col justify-between group" id={`official-card-${official.id}`}>
      {/* CARD HEADER: Profile Info */}
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="relative">
              <img 
                src={official.avatarUrl || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop&q=80"} 
                alt={official.name}
                className="w-12 h-12 rounded-xl object-cover border border-slate-700"
              />
              <span className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-slate-950 ${
                official.status === 'Available' ? 'bg-emerald-500' :
                official.status === 'Busy' ? 'bg-amber-500' :
                official.status === 'Break' ? 'bg-sky-500' :
                official.status === 'Offline' ? 'bg-slate-500' : 'bg-rose-500'
              }`} />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h4 className="font-sans font-bold text-slate-100 text-sm group-hover:text-blue-400 transition-colors">{official.name}</h4>
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20 uppercase tracking-wider flex items-center gap-1">
                  <Award className="w-2.5 h-2.5" />
                  {official.certificationLevel}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 font-mono mt-0.5 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-slate-500" />
                {official.venueAssignment || "Assigned Remotely"}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1.5">
            <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${getStatusBadgeStyles(official.status)}`}>
              {official.status}
            </span>
            <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded border uppercase ${getWorkloadStyles(workload.workloadLevel)}`}>
              Workload: {workload.workloadLevel}
            </span>
          </div>
        </div>

        {/* TOURNAMENT-WIDE DEFAULT STATUS BADGE */}
        <div className="bg-blue-950/30 border border-blue-900/40 rounded-xl px-3 py-2 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
            <span className="font-sans font-bold text-blue-300 text-[11px]">Tournament-Wide Access</span>
          </div>
          <span className="text-[10px] font-mono text-blue-400 bg-blue-900/30 px-2 py-0.5 rounded border border-blue-800/40">
            All Matches Default
          </span>
        </div>

        {/* CURRENT ASSIGNMENTS & STATUS */}
        <div className="bg-slate-950/40 border border-slate-800/85 rounded-xl p-3 space-y-2 text-xs font-sans">
          <div className="flex justify-between items-center text-slate-400 border-b border-slate-900/50 pb-1.5">
            <span className="font-medium text-slate-400">Specific Override:</span>
            <span className="font-mono font-bold text-slate-200 truncate max-w-[150px]">
              {workload.currentMatch ? (
                <span className="text-amber-400 flex items-center gap-1">
                  <Play className="w-3 h-3 fill-amber-400" />
                  {workload.currentMatch.playerAName} vs {workload.currentMatch.playerBName}
                </span>
              ) : workload.remainingMatchesCount > 0 ? (
                <span className="text-blue-400">
                  {workload.remainingMatchesCount} match{workload.remainingMatchesCount > 1 ? 'es' : ''} pinned
                </span>
              ) : (
                <span className="text-slate-500 font-normal">None (Inherits All Matches)</span>
              )}
            </span>
          </div>
          <div className="flex justify-between items-center text-slate-400">
            <span className="font-medium">Active Fixture:</span>
            <span className="font-mono font-bold text-slate-200 truncate max-w-[150px]">
              {workload.nextMatch ? (
                <span className="text-blue-400">
                  {workload.nextMatch.playerAName} vs {workload.nextMatch.playerBName}
                </span>
              ) : (
                <span className="text-emerald-400 font-semibold text-[11px]">✓ Ready to officiate any match</span>
              )}
            </span>
          </div>
        </div>

        {/* PERFORMANCE METRICS DASHBOARD */}
        <div className="grid grid-cols-3 gap-2.5 pt-1 border-t border-slate-800/60">
          <div className="bg-slate-950/30 p-2 rounded-lg border border-slate-800/50 text-center">
            <div className="text-[9px] font-mono font-semibold text-slate-500 uppercase tracking-wider">Officiated</div>
            <div className="text-sm font-extrabold text-slate-200 mt-0.5">{totalOfficiated}</div>
          </div>
          <div className="bg-slate-950/30 p-2 rounded-lg border border-slate-800/50 text-center">
            <div className="text-[9px] font-mono font-semibold text-slate-500 uppercase tracking-wider">Avg Duration</div>
            <div className="text-sm font-extrabold text-slate-200 mt-0.5 flex items-center justify-center gap-0.5">
              {official.averageMatchDuration}
              <span className="text-[9px] font-normal text-slate-500">m</span>
            </div>
          </div>
          <div className="bg-slate-950/30 p-2 rounded-lg border border-slate-800/50 text-center">
            <div className="text-[9px] font-mono font-semibold text-slate-500 uppercase tracking-wider">Incidents</div>
            <div className="text-sm font-extrabold text-slate-200 mt-0.5">{totalIncidents}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400 font-sans">
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span>Late Starts: <strong className="text-slate-200">{official.lateStarts}</strong></span>
          </div>
          <div className="flex items-center gap-1.5">
            <CheckCircle className="w-3.5 h-3.5 text-slate-500" />
            <span>Evidence Uploads: <strong className="text-slate-200">{official.evidenceUploaded + workload.completedMatchesCount}</strong></span>
          </div>
        </div>

        {/* FUTURE READY INFO (Languages, Specialization) */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          <div className="flex items-center gap-1 text-[9px] text-slate-500 font-medium mr-1">
            <Languages className="w-3 h-3 text-slate-500" />
            {official.languages.join(", ")}
          </div>
          <div className="flex items-center gap-1 text-[9px] text-slate-500 font-medium">
            <Sliders className="w-3 h-3 text-slate-500" />
            {official.specializations.join(" / ")}
          </div>
        </div>

        {/* ORGANIZER RATING (Rating Bar) */}
        <div className="flex items-center justify-between bg-slate-950/20 px-3 py-2 rounded-lg border border-slate-800/40">
          <span className="text-[10px] text-slate-400 font-medium">Organizer Rating:</span>
          <div className="flex items-center gap-1">
            {typeof official.performanceRating === 'number' && !isNaN(official.performanceRating) && official.performanceRating > 0 ? (
              <>
                <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                <span className="text-xs font-extrabold text-slate-200">{official.performanceRating.toFixed(2)}</span>
                <span className="text-[10px] text-slate-500">/ 5.00</span>
              </>
            ) : (
              <span className="text-xs font-bold text-slate-500">N/A</span>
            )}
          </div>
        </div>
      </div>

      {/* QUICK ACTIONS & INTERACTIVE BUTTONS */}
      <div className="mt-5 space-y-2 border-t border-slate-800/80 pt-4">
        {/* Status Quick Changer */}
        <div className="flex items-center justify-between text-[10px] font-sans text-slate-400 pb-1">
          <span>Set Status:</span>
          <div className="flex gap-1">
            <button 
              onClick={() => onStatusChange(official.id, "Available")}
              className={`px-1.5 py-0.5 rounded font-bold cursor-pointer transition ${
                official.status === 'Available' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-slate-950/40 text-slate-500 hover:text-slate-300'
              }`}
            >
              Avail
            </button>
            <button 
              onClick={() => onStatusChange(official.id, "Break")}
              className={`px-1.5 py-0.5 rounded font-bold cursor-pointer transition ${
                official.status === 'Break' ? 'bg-sky-500/20 text-sky-400 border border-sky-500/30' : 'bg-slate-950/40 text-slate-500 hover:text-slate-300'
              }`}
            >
              Break
            </button>
            <button 
              onClick={() => onStatusChange(official.id, "Offline")}
              className={`px-1.5 py-0.5 rounded font-bold cursor-pointer transition ${
                official.status === 'Offline' ? 'bg-slate-500/20 text-slate-300 border border-slate-500/30' : 'bg-slate-950/40 text-slate-500 hover:text-slate-300'
              }`}
            >
              Off
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {/* Assignment Actions */}
          {workload.currentMatch || workload.remainingMatchesCount > 0 ? (
            <>
              <button
                onClick={() => onReassignClick(official)}
                className="flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-bold cursor-pointer border border-slate-750 transition"
                title="Change match-specific override"
              >
                <Sliders className="w-3 h-3 text-slate-400" />
                Reassign Override
              </button>
              <button
                onClick={() => onRemoveClick(official)}
                className="flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-rose-950/30 hover:bg-rose-950/50 border border-rose-900/30 text-xs text-rose-400 font-bold cursor-pointer transition"
                title="Remove match override and restore tournament-wide default access"
              >
                <UserMinus className="w-3.5 h-3.5" />
                Reset to Default
              </button>
            </>
          ) : (
            <button
              onClick={() => onAssignClick(official)}
              disabled={official.status === "Offline" || official.status === "Unavailable"}
              className={`col-span-2 flex items-center justify-center gap-1 px-3 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                official.status === 'Offline' || official.status === 'Unavailable'
                  ? 'bg-slate-950/40 text-slate-500 border border-slate-900/45 cursor-not-allowed'
                  : 'bg-slate-800 hover:bg-slate-750 text-blue-300 hover:text-white border border-blue-500/30 shadow-sm'
              }`}
              title="Official already has access to all matches by default. Click to optionally pin them to a specific fixture."
            >
              <UserCheck className="w-3.5 h-3.5 text-blue-400" />
              Set Match Override (Optional)
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5 text-[10px] font-bold">
          <button
            onClick={() => onViewWorkspaceClick(official)}
            className="px-2 py-1.5 rounded-lg bg-slate-950/50 text-slate-300 hover:text-white border border-slate-850 hover:bg-slate-950 transition cursor-pointer text-center"
            title="Open digital official workspace"
          >
            Workspace
          </button>
          <button
            onClick={() => onViewHistoryClick(official)}
            className="px-2 py-1.5 rounded-lg bg-slate-950/50 text-slate-300 hover:text-white border border-slate-850 hover:bg-slate-950 transition cursor-pointer text-center flex items-center justify-center gap-1"
            title="View assignment log and incidents handled"
          >
            <History className="w-2.5 h-2.5" />
            History
          </button>
          <button
            onClick={() => onMessageClick(official)}
            className="px-2 py-1.5 rounded-lg bg-slate-950/50 text-slate-400 hover:text-slate-300 border border-slate-850 hover:bg-slate-950 transition cursor-pointer text-center flex items-center justify-center gap-1"
            title="Message staff member (placeholder)"
          >
            <Mail className="w-2.5 h-2.5 text-slate-500" />
            Chat
          </button>
        </div>

        {onRemoveFromRosterClick && (
          <div className="pt-2 border-t border-slate-850/60 flex justify-end">
            <button
              onClick={() => onRemoveFromRosterClick(official)}
              className="text-[10px] text-slate-500 hover:text-rose-400 font-semibold flex items-center gap-1 transition px-2 py-1 rounded hover:bg-rose-950/20 cursor-pointer"
              title="Remove this official from tournament workforce roster"
            >
              <UserMinus className="w-3 h-3" />
              Remove from Roster
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
