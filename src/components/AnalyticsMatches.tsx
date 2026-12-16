/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { 
  Play, Calendar, Clock, AlertCircle, TrendingUp, Info, ArrowUpRight, Award 
} from "lucide-react";
import { motion } from "motion/react";
import { MatchInsightsData } from "./analyticsTypes";

interface AnalyticsMatchesProps {
  data: MatchInsightsData;
}

export const AnalyticsMatches: React.FC<AnalyticsMatchesProps> = ({ data }) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" id="analytics-matches-section">
      
      {/* LEFT: Duration Metrics & Extremes (4 cols) */}
      <div className="lg:col-span-4 flex flex-col gap-6">
        
        {/* Extremes Card */}
        <div className="bg-slate-950 border border-slate-850 p-6 rounded-2xl flex flex-col justify-between text-left space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <Clock className="w-4 h-4 text-cyan-400" />
              Match Game Lengths
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Extremes computed across reported matches.
            </p>
          </div>

          <div className="space-y-4 pt-2">
            {/* Longest Match */}
            {data.longestMatch ? (
              <div className="p-3 bg-slate-900/60 rounded-xl border border-slate-800">
                <div className="flex justify-between items-start">
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-400">Longest Match</span>
                  <span className="text-xs font-black font-mono text-amber-400">BO3 Series</span>
                </div>
                <div className="mt-1">
                  <p className="text-xs font-bold text-slate-200">
                    {data.longestMatch.playerAName || "TBD"} vs {data.longestMatch.playerBName || "TBD"}
                  </p>
                  <p className="text-[10px] text-slate-500 mt-1">
                    Score: {data.longestMatch.scoreA ?? 0} - {data.longestMatch.scoreB ?? 0} ({data.longestMatch.roundName})
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-3 bg-slate-900/60 rounded-xl border border-slate-800 text-center text-[10px] text-slate-500">
                No completed matches found for longest match estimation.
              </div>
            )}

            {/* Shortest Match */}
            {data.shortestMatch ? (
              <div className="p-3 bg-slate-900/60 rounded-xl border border-slate-800">
                <div className="flex justify-between items-start">
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-400">Shortest Match</span>
                  <span className="text-xs font-black font-mono text-emerald-400">BO1 Fast</span>
                </div>
                <div className="mt-1">
                  <p className="text-xs font-bold text-slate-200">
                    {data.shortestMatch.playerAName || "TBD"} vs {data.shortestMatch.playerBName || "TBD"}
                  </p>
                  <p className="text-[10px] text-slate-500 mt-1">
                    Score: {data.shortestMatch.scoreA ?? 0} - {data.shortestMatch.scoreB ?? 0} ({data.shortestMatch.roundName})
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-3 bg-slate-900/60 rounded-xl border border-slate-800 text-center text-[10px] text-slate-500">
                No completed matches found for shortest match estimation.
              </div>
            )}
          </div>
        </div>

      </div>

      {/* MID: Matches per Round & Completion (4 cols) */}
      <div className="lg:col-span-4 bg-slate-950 border border-slate-850 p-6 rounded-2xl flex flex-col justify-between text-left">
        <div>
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-indigo-400" />
            Bracket Rounds Status
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Progress and completed/remaining matches per round.
          </p>
        </div>

        <div className="space-y-4 my-4 overflow-y-auto max-h-[190px] pr-1">
          {data.matchesPerRound.length > 0 ? (
            data.matchesPerRound.map((round) => {
              const comp = round.completed;
              const tot = round.total;
              const percent = tot > 0 ? Math.round((comp / tot) * 100) : 0;
              
              return (
                <div key={round.roundName} className="space-y-1">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-slate-300">{round.roundName}</span>
                    <span className="font-mono font-bold text-slate-500">
                      {comp}/{tot} ({percent}%)
                    </span>
                  </div>
                  
                  {/* Custom Progress Bar */}
                  <div className="h-2 w-full bg-slate-900 rounded-full overflow-hidden">
                    <div 
                      className={`h-full rounded-full transition-all duration-1000 ${
                        percent === 100 ? "bg-emerald-500" : percent > 0 ? "bg-indigo-500" : "bg-slate-800"
                      }`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              );
            })
          ) : (
            <div className="py-12 text-center text-xs text-slate-500">
              No rounds or scheduled matches found in this bracket.
            </div>
          )}
        </div>

        <div className="text-[10px] text-slate-500 font-mono text-center">
          Durable progress syncs automatically on result validation
        </div>
      </div>

      {/* RIGHT: Delay Distribution (4 cols) */}
      <div className="lg:col-span-4 bg-slate-950 border border-slate-850 p-6 rounded-2xl flex flex-col justify-between text-left">
        <div>
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400" />
            Delay Distribution
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Distribution of recorded tournament delays.
          </p>
        </div>

        <div className="space-y-3.5 my-4 overflow-y-auto max-h-[190px] pr-1">
          {data.delayDistribution.length > 0 ? (
            data.delayDistribution.map((delay, idx) => {
              const maxDelay = Math.max(...data.delayDistribution.map(d => d.count), 1);
              const barWidth = Math.round((delay.count / maxDelay) * 100);
              
              return (
                <div key={idx} className="space-y-1">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-semibold text-slate-300 truncate max-w-[150px]" title={delay.reason}>
                      {delay.reason}
                    </span>
                    <span className="font-mono text-rose-400 font-bold">{delay.count} matches</span>
                  </div>
                  
                  {/* Bar indicator */}
                  <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-rose-500 rounded-full transition-all duration-1000"
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                </div>
              );
            })
          ) : (
            <div className="py-12 flex flex-col items-center justify-center text-center text-xs text-slate-500 space-y-2">
              <CheckCircleIcon className="w-8 h-8 text-emerald-400" />
              <span>Perfect schedule! Zero match delays registered.</span>
            </div>
          )}
        </div>

        <div className="bg-slate-900/40 border border-slate-800 p-2.5 rounded-xl text-[10px] text-slate-400 flex items-center gap-2">
          <Info className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span>Reducing player downtime improves user experience and stream timing.</span>
        </div>
      </div>

    </div>
  );
};

const CheckCircleIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor" {...props}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
  </svg>
);
