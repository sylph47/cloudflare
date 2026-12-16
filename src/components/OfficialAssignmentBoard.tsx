/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { MatchOfficial, getOfficialWorkload, isTournamentClosed } from "./officialAssignments";
import { Tournament } from "../types";
import { 
  CheckCircle2, 
  Clock, 
  Play, 
  Coffee, 
  CloudOff, 
  AlertTriangle,
  User,
  ExternalLink
} from "lucide-react";

interface OfficialAssignmentBoardProps {
  officials: MatchOfficial[];
  tournament: Tournament;
  onAssignClick: (official: MatchOfficial) => void;
  onReassignClick: (official: MatchOfficial) => void;
  onRemoveClick: (official: MatchOfficial) => void;
  onViewWorkspace: (official: MatchOfficial) => void;
}

export const OfficialAssignmentBoard: React.FC<OfficialAssignmentBoardProps> = ({
  officials,
  tournament,
  onAssignClick,
  onReassignClick,
  onRemoveClick,
  onViewWorkspace
}) => {
  // Map officials into respective Kanban columns based on live assignments and status
  const columns = React.useMemo(() => {
    const cols = {
      available: [] as Array<{ official: MatchOfficial; workload: any }>,
      assigned: [] as Array<{ official: MatchOfficial; workload: any }>,
      live: [] as Array<{ official: MatchOfficial; workload: any }>,
      break: [] as Array<{ official: MatchOfficial; workload: any }>,
      offline: [] as Array<{ official: MatchOfficial; workload: any }>
    };

    const tourneyClosed = isTournamentClosed(tournament);

    officials.forEach(off => {
      const workload = getOfficialWorkload(off.name, tournament);
      
      if (off.status === 'Offline' || off.status === 'Unavailable') {
        cols.offline.push({ official: off, workload });
      } else if (off.status === 'Break') {
        cols.break.push({ official: off, workload });
      } else if (!tourneyClosed && (workload.currentMatch || off.status === 'Busy')) {
        cols.live.push({ official: off, workload });
      } else if (!tourneyClosed && workload.remainingMatchesCount > 0) {
        cols.assigned.push({ official: off, workload });
      } else {
        cols.available.push({ official: off, workload });
      }
    });

    return cols;
  }, [officials, tournament]);

  const columnHeaders = [
    {
      id: "available",
      title: "Available",
      description: "On-standby & ready for assignment",
      icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" />,
      items: columns.available,
      borderColor: "border-emerald-500/20",
      bgColor: "bg-emerald-500/5",
      accentColor: "text-emerald-400",
      badgeBg: "bg-emerald-500/10 text-emerald-400"
    },
    {
      id: "assigned",
      title: "Assigned",
      description: "Fixtures allocated, waiting to start",
      icon: <Clock className="w-4 h-4 text-blue-400" />,
      items: columns.assigned,
      borderColor: "border-blue-500/20",
      bgColor: "bg-blue-500/5",
      accentColor: "text-blue-400",
      badgeBg: "bg-blue-500/10 text-blue-400"
    },
    {
      id: "live",
      title: "Live Officiating",
      description: "Refereeing actively running match",
      icon: <Play className="w-4 h-4 text-amber-400 fill-amber-400" />,
      items: columns.live,
      borderColor: "border-amber-500/20",
      bgColor: "bg-amber-500/5",
      accentColor: "text-amber-400",
      badgeBg: "bg-amber-500/10 text-amber-400"
    },
    {
      id: "break",
      title: "On Break",
      description: "Rest interval between rotations",
      icon: <Coffee className="w-4 h-4 text-sky-400" />,
      items: columns.break,
      borderColor: "border-sky-500/20",
      bgColor: "bg-sky-500/5",
      accentColor: "text-sky-400",
      badgeBg: "bg-sky-500/10 text-sky-400"
    },
    {
      id: "offline",
      title: "Offline / Off-Duty",
      description: "Checked-out or unavailable",
      icon: <CloudOff className="w-4 h-4 text-slate-400" />,
      items: columns.offline,
      borderColor: "border-slate-800",
      bgColor: "bg-slate-950/20",
      accentColor: "text-slate-400",
      badgeBg: "bg-slate-800 text-slate-400"
    }
  ] as const;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4 overflow-x-auto pb-4 scrollbar-thin" id="official-assignment-kanban-board">
      {columnHeaders.map(col => (
        <div 
          key={col.id} 
          className={`flex flex-col rounded-2xl border ${col.borderColor} ${col.bgColor} min-w-[240px] h-[550px] overflow-hidden`}
        >
          {/* COLUMN HEADER */}
          <div className="p-3 border-b border-slate-900/60 flex items-center justify-between">
            <div className="flex items-center gap-2">
              {col.icon}
              <h5 className="font-sans font-extrabold text-xs text-slate-200 tracking-wide uppercase">{col.title}</h5>
            </div>
            <span className={`text-[10px] font-mono font-black px-2 py-0.5 rounded-full ${col.badgeBg}`}>
              {col.items.length}
            </span>
          </div>
          
          <p className="px-3 py-1.5 text-[9px] text-slate-500 font-sans border-b border-slate-900/30">
            {col.description}
          </p>

          {/* COLUMN BODY / ITEMS */}
          <div className="p-3 flex-1 overflow-y-auto space-y-2.5 scrollbar-thin">
            {col.items.length > 0 ? (
              col.items.map(({ official, workload }) => (
                <div 
                  key={official.id}
                  className="p-3 bg-slate-950/60 hover:bg-slate-950 border border-slate-800/80 hover:border-slate-700 rounded-xl transition duration-200 flex flex-col justify-between space-y-3"
                >
                  <div className="flex items-start gap-2.5">
                    <img 
                      src={official.avatarUrl || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=80&auto=format&fit=crop&q=80"} 
                      alt={official.name}
                      className="w-8 h-8 rounded-lg object-cover border border-slate-850"
                    />
                    <div className="truncate flex-1">
                      <div className="text-xs font-bold text-slate-200 truncate">{official.name}</div>
                      <div className="text-[9px] text-slate-500 font-mono mt-0.5 uppercase tracking-wider">{official.certificationLevel} • {official.venueAssignment || "Online"}</div>
                    </div>
                  </div>

                  {/* Context dynamic label */}
                  {col.id === 'live' && workload.currentMatch && (
                    <div className="p-2 rounded bg-amber-500/10 border border-amber-500/20 text-[10px] font-medium text-amber-400">
                      <div className="text-[8px] uppercase font-bold text-amber-300 tracking-wider">Live Match</div>
                      <div className="truncate font-semibold mt-0.5">{workload.currentMatch.playerAName} vs {workload.currentMatch.playerBName}</div>
                    </div>
                  )}

                  {col.id === 'assigned' && workload.nextMatch && (
                    <div className="p-2 rounded bg-blue-500/10 border border-blue-500/20 text-[10px] font-medium text-blue-400">
                      <div className="text-[8px] uppercase font-bold text-blue-300 tracking-wider">Next Assigned ({workload.remainingMatchesCount} left)</div>
                      <div className="truncate font-semibold mt-0.5">{workload.nextMatch.playerAName} vs {workload.nextMatch.playerBName}</div>
                    </div>
                  )}

                  {col.id === 'available' && (
                    <div className="p-2 rounded bg-emerald-500/5 border border-emerald-500/10 text-[9px] text-slate-500 italic">
                      No active schedules. Ready for quick assignments.
                    </div>
                  )}

                  {col.id === 'break' && (
                    <div className="p-2 rounded bg-sky-500/5 border border-sky-500/10 text-[9px] text-slate-500 italic">
                      Taking a resting block. Rotates back shortly.
                    </div>
                  )}

                  {col.id === 'offline' && (
                    <div className="p-2 rounded bg-slate-900/40 border border-slate-900 text-[9px] text-slate-500 italic">
                      Unavailable for fixtures.
                    </div>
                  )}

                  {/* Small Action buttons */}
                  <div className="flex items-center gap-1.5 pt-1 border-t border-slate-900">
                    <button
                      onClick={() => onViewWorkspace(official)}
                      className="text-[9px] font-bold text-slate-400 hover:text-white transition flex items-center gap-0.5"
                    >
                      Workspace
                      <ExternalLink className="w-2.5 h-2.5 text-slate-500" />
                    </button>
                    <span className="text-slate-500 text-[10px]" aria-hidden="true">•</span>
                    {col.id === 'live' || col.id === 'assigned' ? (
                      <>
                        <button
                          onClick={() => onReassignClick(official)}
                          className="text-[9px] font-bold text-blue-400 hover:text-blue-300 transition"
                        >
                          Reassign
                        </button>
                        <span className="text-slate-500 text-[10px]" aria-hidden="true">•</span>
                        <button
                          onClick={() => onRemoveClick(official)}
                          className="text-[9px] font-bold text-rose-400 hover:text-rose-300 transition"
                        >
                          Unassign
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => onAssignClick(official)}
                        disabled={official.status === 'Offline' || official.status === 'Unavailable'}
                        className={`text-[9px] font-bold transition ${
                          official.status === 'Offline' || official.status === 'Unavailable'
                            ? 'text-slate-500 cursor-not-allowed'
                            : 'text-emerald-400 hover:text-emerald-300'
                        }`}
                      >
                        Assign
                      </button>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="h-28 flex flex-col items-center justify-center border-2 border-dashed border-slate-900 rounded-xl text-slate-500 text-center p-3">
                <User className="w-5 h-5 text-slate-500 mb-1" />
                <p className="text-[9px] font-sans">No officials in this column</p>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};
