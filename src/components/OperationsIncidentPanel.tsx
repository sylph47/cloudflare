/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Match, MatchStatus } from "../types";
import { IncidentReport, getIncidentReports, resolveIncidentReport } from "../utils/officialEvidence";
import { AlertOctagon, CheckCircle2, ShieldAlert, Clock, User, MessageSquare, Check, X, Award } from "lucide-react";

interface OperationsIncidentPanelProps {
  matches: Match[];
  tournamentId: string;
  onOpenMatch: (match: Match) => void;
  onSystemLog: (text: string) => void;
  onIncidentResolved?: () => void;
}

export const OperationsIncidentPanel: React.FC<OperationsIncidentPanelProps> = ({
  matches,
  tournamentId,
  onOpenMatch,
  onSystemLog,
  onIncidentResolved
}) => {
  const [incidents, setIncidents] = React.useState<IncidentReport[]>([]);
  const [activeFilter, setActiveFilter] = React.useState<'all' | 'PENDING' | 'RESOLVED'>('all');
  const [resolvingIncidentId, setResolvingIncidentId] = React.useState<string | null>(null);
  const [resolutionNotes, setResolutionNotes] = React.useState("");

  const refreshIncidents = React.useCallback(() => {
    // Load incidents filtered by this tournament
    const all = getIncidentReports();
    const tourneyIncidents = all.filter(i => i.tournamentId === tournamentId);
    setIncidents(tourneyIncidents);
  }, [tournamentId]);

  React.useEffect(() => {
    refreshIncidents();
  }, [refreshIncidents]);

  // Exposed method to reload from parent
  React.useEffect(() => {
    const interval = setInterval(refreshIncidents, 3000); // Poll for new incidents
    return () => clearInterval(interval);
  }, [refreshIncidents]);

  const filteredIncidents = React.useMemo(() => {
    // Sort critical and high to top
    const sorted = [...incidents].sort((a, b) => {
      const priorityWeight = { CRITICAL: 4, HIGH: 3, NORMAL: 2, LOW: 1 };
      const wA = priorityWeight[a.priority as keyof typeof priorityWeight] || 1;
      const wB = priorityWeight[b.priority as keyof typeof priorityWeight] || 1;
      return wB - wA;
    });

    return sorted.filter(inc => {
      if (activeFilter === 'PENDING' && inc.status !== 'PENDING') return false;
      if (activeFilter === 'RESOLVED' && inc.status !== 'RESOLVED') return false;
      return true;
    });
  }, [incidents, activeFilter]);

  const handleResolveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingIncidentId) return;

    resolveIncidentReport(resolvingIncidentId, resolutionNotes || "Resolved by Tournament Operations Command Center.");
    onSystemLog(`Incident report ${resolvingIncidentId} marked as RESOLVED.`);
    setResolvingIncidentId(null);
    setResolutionNotes("");
    refreshIncidents();
    if (onIncidentResolved) onIncidentResolved();
  };

  const getPriorityColor = (priority: IncidentReport['priority']) => {
    switch (priority) {
      case 'CRITICAL': return 'bg-rose-500/10 text-rose-400 border-rose-900/30';
      case 'HIGH': return 'bg-amber-500/10 text-amber-400 border-amber-900/30';
      case 'NORMAL': return 'bg-blue-500/10 text-blue-400 border-blue-900/30';
      case 'LOW': return 'bg-slate-500/10 text-slate-400 border-slate-800';
    }
  };

  const getMatchName = (matchId: string) => {
    const found = matches.find(m => m.id === matchId);
    if (found) {
      return `Match #${found.matchNumber || found.matchIndex}: ${found.playerAName || "TBD"} vs ${found.playerBName || "TBD"} (${found.roundName})`;
    }
    return `Match ${matchId}`;
  };

  const handleFocusMatch = (matchId: string) => {
    const found = matches.find(m => m.id === matchId);
    if (found) {
      onOpenMatch(found);
    }
  };

  return (
    <div className="bg-slate-950 border border-slate-850 rounded-2xl p-5 shadow-2xl space-y-4 font-sans text-left" id="operations-incidents-panel">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-100 font-sans tracking-tight flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-400" />
            Dispute & Incident Center
          </h3>
          <p className="text-[11px] text-slate-500 leading-none mt-1">
            Review and resolve match disputes, conduct, and technical reports.
          </p>
        </div>

        {/* Status Filter */}
        <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800 self-start sm:self-auto">
          {([
            { key: 'all', label: 'All' },
            { key: 'PENDING', label: 'Pending' },
            { key: 'RESOLVED', label: 'Resolved' }
          ] as const).map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveFilter(tab.key as any)}
              className={`px-3 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                activeFilter === tab.key
                  ? 'bg-slate-950 text-slate-200 border border-slate-800'
                  : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      <div className="space-y-3 max-h-[400px] overflow-y-auto pr-1">
        {filteredIncidents.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-slate-850 rounded-2xl text-slate-500 space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
            <p className="text-xs">All clear! No incidents found.</p>
          </div>
        ) : (
          filteredIncidents.map((inc) => {
            const isPending = inc.status === 'PENDING';
            return (
              <div
                key={inc.id}
                className={`border rounded-xl p-4 space-y-3 transition ${
                  isPending
                    ? 'bg-slate-900/40 border-slate-850 hover:border-slate-800'
                    : 'bg-slate-950/20 border-slate-900 hover:border-slate-850'
                }`}
                id={`operations-incident-card-${inc.id}`}
              >
                <div className="flex justify-between items-start gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`text-[9px] font-bold font-mono px-2 py-0.5 rounded border uppercase tracking-wider ${getPriorityColor(inc.priority)}`}>
                      {inc.priority}
                    </span>
                    <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-slate-500 bg-slate-950 border border-slate-850 px-2 py-0.5 rounded">
                      {inc.type}
                    </span>
                  </div>

                  <span className="text-[10px] text-slate-500 font-mono flex items-center gap-1">
                    <Clock className="w-3 h-3 text-slate-500" />
                    {new Date(inc.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed text-left">
                  {inc.description}
                </p>

                {/* Match Focus and Action row */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pt-2.5 border-t border-slate-900">
                  <button
                    onClick={() => handleFocusMatch(inc.matchId)}
                    className="text-[10px] font-mono text-slate-400 hover:text-sky-400 underline transition cursor-pointer text-left truncate max-w-full block"
                  >
                    🎯 {getMatchName(inc.matchId)}
                  </button>

                  {isPending ? (
                    <button
                      onClick={() => setResolvingIncidentId(inc.id)}
                      className="h-6 px-3 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-900/30 font-bold text-[10px] font-mono rounded-lg transition cursor-pointer flex items-center gap-1 shrink-0 uppercase tracking-wider ml-auto sm:ml-0"
                    >
                      <Check className="w-3 h-3" /> Resolve
                    </button>
                  ) : (
                    <div className="text-[10px] text-emerald-400 flex items-center gap-1 ml-auto sm:ml-0 font-mono">
                      <CheckCircle2 className="w-3.5 h-3.5" /> RESOLVED BY {inc.resolvedBy || "Admin"}
                    </div>
                  )}
                </div>

                {/* Show resolution notes if resolved */}
                {!isPending && inc.resolutionNotes && (
                  <div className="mt-2 p-2.5 bg-slate-950/60 rounded-xl border border-slate-900 text-[11px] text-slate-400 leading-relaxed text-left font-sans">
                    <span className="font-bold text-slate-300 font-mono uppercase tracking-wider text-[9px] block mb-0.5 text-emerald-400">Resolution notes</span>
                    {inc.resolutionNotes}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Resolution Dialog Modal Overlay */}
      {resolvingIncidentId && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn font-sans">
          <form
            onSubmit={handleResolveSubmit}
            className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl space-y-4 text-left"
          >
            <div className="flex items-center justify-between border-b border-slate-850 pb-2.5">
              <div className="flex items-center gap-2 text-rose-400">
                <AlertOctagon className="w-5 h-5" />
                <h3 className="text-sm font-bold text-slate-100 font-sans leading-none">
                  Resolve Tournament Incident
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setResolvingIncidentId(null)}
                className="text-slate-500 hover:text-white text-xs font-bold"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              Submit resolution findings and decisions. This will log the incident as resolved and notify the referee.
            </p>

            <div className="space-y-1.5 text-left">
              <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400 block">
                Resolution Findings / Notes
              </label>
              <textarea
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                placeholder="e.g. Conduct warning issued to Player B. Verified screenshot discrepancy; match cleared to resume."
                required
                rows={4}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-rose-500 transition font-sans leading-relaxed"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setResolvingIncidentId(null)}
                className="h-9 px-4 text-slate-400 bg-slate-950 hover:bg-slate-800 border border-slate-850 text-xs font-semibold rounded-lg transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-4 text-xs font-bold text-white bg-rose-700 hover:bg-rose-800 rounded-lg transition cursor-pointer shadow-lg shadow-rose-950/20"
              >
                Mark as Resolved
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
