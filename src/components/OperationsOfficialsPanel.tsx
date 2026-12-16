/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Match, MatchStatus } from "../types";
import { OfficialActivity } from "./operationsTypes";
import { UserCheck, UserX, AlertCircle, Shield, Briefcase, Play, ArrowRight, ExternalLink } from "lucide-react";

import { isShowcaseModeActive } from "../demo/showcaseManager";
import { isTournamentClosed } from "../utils/officialAssignments";

interface OperationsOfficialsPanelProps {
  matches: Match[];
  onOpenMatch: (match: Match) => void;
  onSystemLog: (text: string) => void;
  currentUser?: any;
  tournament?: any;
}

export const OperationsOfficialsPanel: React.FC<OperationsOfficialsPanelProps> = ({
  matches,
  onOpenMatch,
  onSystemLog,
  currentUser,
  tournament
}) => {
  const isShowcase = isShowcaseModeActive(currentUser, tournament);

  // Derive officials list from assigned referees in matches
  const officials: OfficialActivity[] = React.useMemo(() => {
    // 1. Get unique referees assigned in matches
    const uniqueRefs = new Set<string>();
    matches.forEach(m => {
      if (m.referee && m.referee.trim() !== "") {
        uniqueRefs.add(m.referee.trim());
      }
    });

    // Add demo officials ONLY when Showcase Mode is explicitly active
    if (isShowcase) {
      const defaultRefs = ["Marcus Aurelius", "Julius Caesar", "Diana Prince", "Bruce Wayne"];
      defaultRefs.forEach(r => uniqueRefs.add(r));
    }

    const tourneyClosed = isTournamentClosed(tournament);

    return Array.from(uniqueRefs).map((refName, idx) => {
      // Find all matches assigned to this referee
      const refMatches = matches.filter(m => m.referee === refName);
      const activeMatch = tourneyClosed ? undefined : refMatches.find(m => m.status === MatchStatus.LIVE);
      const nextMatch = tourneyClosed ? undefined : refMatches.find(m => m.status === MatchStatus.READY || m.status === MatchStatus.SCHEDULED);

      // Determine availability status
      let status: 'AVAILABLE' | 'BUSY' | 'OFFLINE' = 'AVAILABLE';
      if (activeMatch) {
        status = 'BUSY';
      } else if (idx === 3 && isShowcase) {
        // Only mark offline for demo 4th referee in showcase
        status = 'OFFLINE';
      }

      return {
        id: `ref-${idx + 1}`,
        name: refName,
        status,
        currentMatchId: activeMatch?.id,
        currentMatchDetails: activeMatch ? `${activeMatch.playerAName || "TBD"} vs ${activeMatch.playerBName || "TBD"} (${activeMatch.roundName})` : undefined,
        assignedMatchCount: refMatches.length,
        nextMatchId: nextMatch?.id,
        nextMatchDetails: nextMatch ? `${nextMatch.playerAName || "TBD"} vs ${nextMatch.playerBName || "TBD"} (${nextMatch.roundName})` : undefined
      };
    });
  }, [matches, isShowcase, tournament]);

  const handleOpenRefereeMatch = (matchId: string) => {
    const found = matches.find(m => m.id === matchId);
    if (found) {
      onOpenMatch(found);
      onSystemLog(`Opening active workspace for match referee assignment: ${matchId}`);
    }
  };

  return (
    <div className="bg-slate-950 border border-slate-850 rounded-2xl p-5 shadow-2xl space-y-4 font-sans text-left" id="operations-officials-panel">
      <div>
        <h3 className="text-sm font-bold text-slate-100 font-sans tracking-tight flex items-center gap-2">
          <Shield className="w-4 h-4 text-emerald-400" />
          Active Match Officials
        </h3>
        <p className="text-[11px] text-slate-500 leading-none mt-1">
          Monitor referee availability, workloads, and active match workspaces.
        </p>
      </div>

      <div className="space-y-3 max-h-[400px] overflow-y-auto pr-1">
        {officials.length === 0 ? (
          <div className="py-8 px-4 text-center border border-dashed border-slate-850 rounded-xl space-y-1.5 bg-slate-900/20" id="operations-officials-empty">
            <Shield className="w-6 h-6 text-slate-500 mx-auto" />
            <p className="text-xs font-semibold text-slate-300">No Officials Assigned</p>
            <p className="text-[10px] text-slate-500 max-w-xs mx-auto">Referees assigned to live and scheduled matches will appear here.</p>
          </div>
        ) : (
          officials.map((off) => {
          return (
            <div
              key={off.id}
              className="bg-slate-900/60 border border-slate-850 rounded-xl p-3.5 space-y-3 hover:border-slate-800 transition"
              id={`operations-official-card-${off.id}`}
            >
              <div className="flex justify-between items-start gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center text-xs font-bold text-sky-400 font-mono">
                    {off.name.charAt(0)}
                  </div>
                  <div className="space-y-0.5 text-left">
                    <h4 className="text-xs font-bold text-slate-200">{off.name}</h4>
                    <span className="text-[10px] text-slate-500 flex items-center gap-1">
                      <Briefcase className="w-3 h-3 text-slate-500" /> {off.assignedMatchCount} matches assigned
                    </span>
                  </div>
                </div>

                {/* Availability status badge */}
                <div>
                  {off.status === 'AVAILABLE' && (
                    <span className="flex items-center gap-1 text-[9px] font-bold font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-900/30 px-2 py-0.5 rounded-full">
                      <UserCheck className="w-2.5 h-2.5" /> AVAILABLE
                    </span>
                  )}
                  {off.status === 'BUSY' && (
                    <span className="flex items-center gap-1 text-[9px] font-bold font-mono text-amber-400 bg-amber-500/10 border border-amber-900/30 px-2 py-0.5 rounded-full">
                      <AlertCircle className="w-2.5 h-2.5" /> IN MATCH
                    </span>
                  )}
                  {off.status === 'OFFLINE' && (
                    <span className="flex items-center gap-1 text-[9px] font-bold font-mono text-slate-500 bg-slate-950 border border-slate-850 px-2 py-0.5 rounded-full">
                      <UserX className="w-2.5 h-2.5" /> OFFLINE
                    </span>
                  )}
                </div>
              </div>

              {/* Assignment details */}
              <div className="bg-slate-950/40 rounded-xl p-2.5 border border-slate-850/50 space-y-2 text-[11px] font-sans">
                {off.currentMatchId ? (
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-slate-400 text-left truncate flex-1">
                      <span className="text-[9px] font-mono uppercase bg-amber-500/10 text-amber-400 border border-amber-900/30 px-1 py-0.2 rounded mr-1">LIVE</span>
                      <span className="font-semibold text-slate-200 truncate">{off.currentMatchDetails}</span>
                    </div>
                    <button
                      onClick={() => handleOpenRefereeMatch(off.currentMatchId!)}
                      className="text-sky-400 hover:text-sky-300 font-mono font-bold text-[10px] bg-sky-500/10 px-2 py-1 rounded hover:bg-sky-500/20 transition cursor-pointer flex items-center gap-1 shrink-0"
                    >
                      <Play className="w-2.5 h-2.5" /> Workspace
                    </button>
                  </div>
                ) : (
                  <div className="text-slate-500 text-left">
                    No active match session
                  </div>
                )}

                {off.nextMatchId && (
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-900 text-slate-400 text-left truncate">
                    <span className="text-[9px] font-mono uppercase bg-blue-500/10 text-blue-400 border border-blue-900/30 px-1 py-0.2 rounded mr-1">NEXT</span>
                    <span className="font-medium text-slate-300 truncate flex-1">{off.nextMatchDetails}</span>
                    <button
                      onClick={() => handleOpenRefereeMatch(off.nextMatchId!)}
                      className="text-slate-400 hover:text-slate-300 transition"
                      title="View Next Match Assignment"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        }))}
      </div>
    </div>
  );
};
