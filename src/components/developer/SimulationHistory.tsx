/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Play, Eye, Trash2, Trophy, Clock, Layers, HelpCircle, Activity } from "lucide-react";
import { SimulationResult } from "../../simulator/SimulationTypes";
import { Tournament } from "../../types";

interface SimulationHistoryProps {
  simulations: SimulationResult[];
  onViewDetails: (id: string) => void;
  onReplay: (id: string) => void;
  onDelete: (id: string) => void;
}

export function getRoundsCount(t?: Tournament): number {
  if (!t) return 0;
  let count = 0;
  if (t.rounds) count += t.rounds.length;
  if (t.groups) {
    t.groups.forEach(g => {
      if (g.rounds) count += g.rounds.length;
    });
  }
  if (t.stages) {
    t.stages.forEach(s => {
      if (s.rounds) count += s.rounds.length;
      if (s.groups) {
        s.groups.forEach(g => {
          if (g.rounds) count += g.rounds.length;
        });
      }
      if ((s as any).playoffRounds) {
        count += (s as any).playoffRounds.length;
      }
    });
  }
  if ((t as any).playoffRounds) {
    count += (t as any).playoffRounds.length;
  }
  return count;
}

export const SimulationHistory: React.FC<SimulationHistoryProps> = ({
  simulations,
  onViewDetails,
  onReplay,
  onDelete
}) => {
  if (simulations.length === 0) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center text-slate-500 font-sans shadow-xl max-w-xl mx-auto space-y-4" id="sim-history-empty-card">
        <div className="h-12 w-12 rounded-2xl bg-amber-600/10 border border-amber-500/20 flex items-center justify-center text-amber-400 mx-auto shadow-md">
          <Activity className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <h4 className="text-sm font-extrabold text-slate-200 tracking-wide uppercase">No Simulator Records Found</h4>
          <p className="text-xs text-slate-400">Run a single simulation or a batch stress test to generate and evaluate in-memory tournaments.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4" id="sim-history-list">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest font-mono">
          Last {simulations.length} Simulated Run{simulations.length > 1 ? "s" : ""} (Max 20 cached)
        </h3>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {simulations.map((sim) => {
          const t = sim.finalTournamentState;
          const config = sim.config;
          const summary = sim.summary;
          const roundsPlayed = getRoundsCount(t);
          const isFailed = sim.status === "FAILED" || (summary && !summary.validationPassed);
          const formattedTime = new Date(sim.summary?.durationMs ? Date.now() - sim.summary.durationMs : Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

          return (
            <div
              key={sim.simulationId}
              className={`bg-slate-900 border rounded-2xl p-5 shadow-lg transition duration-200 flex flex-col justify-between hover:border-slate-700 hover:shadow-xl ${
                isFailed ? "border-red-900/40 hover:border-red-900/80" : "border-slate-800"
              }`}
              id={`sim-card-${sim.simulationId}`}
            >
              {/* Card Header */}
              <div className="space-y-2">
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] font-bold text-slate-500">#{sim.simulationId}</span>
                      <span className="text-[10px] text-slate-400 font-medium font-sans">{formattedTime}</span>
                    </div>
                    <h4 className="text-sm font-extrabold text-white leading-tight font-sans tracking-tight">
                      {config.format}
                    </h4>
                  </div>
                  <div>
                    {isFailed ? (
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase font-mono tracking-wide bg-red-950 border border-red-900 text-red-400">
                        FAIL
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase font-mono tracking-wide bg-emerald-950 border border-emerald-900 text-emerald-400">
                        PASS
                      </span>
                    )}
                  </div>
                </div>

                {/* Grid Details */}
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-slate-850 pt-3 text-[11px] font-mono">
                  <div className="flex items-center gap-1.5 text-slate-400">
                    <Layers className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                    <span>Participants: <strong className="text-slate-200">{config.participantCount}</strong></span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-400">
                    <Clock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                    <span>Exec Time: <strong className="text-slate-200">{summary?.durationMs ?? "N/A"} ms</strong></span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-400">
                    <HelpCircle className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                    <span className="truncate">Seed: <strong className="text-slate-200" title={sim.config.tournamentId}>{sim.config.tournamentId || "Default"}</strong></span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-400">
                    <Activity className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                    <span>Rounds: <strong className="text-slate-200">{roundsPlayed}</strong> ({summary?.matchesPlayedCount ?? 0} matches)</span>
                  </div>
                </div>

                {/* Champion Line */}
                {!isFailed && summary?.championName && (
                  <div className="bg-amber-600/5 border border-amber-500/10 rounded-xl p-2.5 flex items-center justify-between text-xs font-sans text-amber-300">
                    <div className="flex items-center gap-2">
                      <Trophy className="h-4 w-4 text-amber-400 shrink-0 fill-amber-400/20" />
                      <span className="font-semibold truncate max-w-[200px]">Champ: {summary.championName}</span>
                    </div>
                    {summary.runnerUpName && (
                      <span className="text-[10px] text-amber-300 truncate max-w-[120px]">
                        Runner-up: {summary.runnerUpName}
                      </span>
                    )}
                  </div>
                )}

                {isFailed && sim.failure && (
                  <div className="bg-red-950/20 border border-red-900/30 rounded-xl p-2.5 text-[10px] font-mono text-red-400 leading-normal">
                    <strong>Error:</strong> {sim.failure.error || "Integrity verification failed during run."}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 border-t border-slate-850 pt-3.5 mt-4">
                <button
                  onClick={() => onViewDetails(sim.simulationId)}
                  className="flex-1 py-1.5 bg-slate-950 hover:bg-slate-850 text-slate-300 hover:text-white rounded-xl border border-slate-800 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                  id={`btn-view-${sim.simulationId}`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Details
                </button>
                <button
                  onClick={() => onReplay(sim.simulationId)}
                  disabled={isFailed || !sim.playedMatchesList || sim.playedMatchesList.length === 0}
                  className={`flex-1 py-1.5 text-xs font-bold rounded-xl border transition flex items-center justify-center gap-1.5 select-none ${
                    isFailed || !sim.playedMatchesList || sim.playedMatchesList.length === 0
                      ? "bg-slate-900 border-slate-900 text-slate-400 cursor-not-allowed"
                      : "bg-amber-600/10 border-amber-500/20 text-amber-400 hover:bg-amber-600/20 hover:text-amber-300 cursor-pointer"
                  }`}
                  id={`btn-replay-${sim.simulationId}`}
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Replay
                </button>
                <button
                  onClick={() => onDelete(sim.simulationId)}
                  className="px-3 py-1.5 bg-slate-950 hover:bg-red-950/20 text-slate-500 hover:text-red-400 rounded-xl border border-slate-800 hover:border-red-900/40 text-xs font-bold transition flex items-center justify-center cursor-pointer"
                  id={`btn-delete-${sim.simulationId}`}
                  title="Remove from history"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
