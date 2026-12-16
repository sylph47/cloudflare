/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { 
  Users, UserCheck, UserMinus, ArrowUpRight, Award, Trophy,
  ChevronRight, Sparkles, TrendingUp, HelpCircle
} from "lucide-react";
import { motion } from "motion/react";
import { ParticipantInsightsData } from "./analyticsTypes";

interface AnalyticsParticipantsProps {
  data: ParticipantInsightsData;
}

export const AnalyticsParticipants: React.FC<AnalyticsParticipantsProps> = ({ data }) => {
  // SVG Area Chart points calculation for Registration Trend
  const chartWidth = 500;
  const chartHeight = 150;
  const padding = 20;

  const dates = data.registrationDates || [];
  const maxCount = Math.max(...dates.map(d => d.count), 1);
  
  const points = dates.map((d, index) => {
    const x = padding + (index * (chartWidth - padding * 2)) / Math.max(dates.length - 1, 1);
    const y = chartHeight - padding - (d.count * (chartHeight - padding * 2)) / maxCount;
    return { x, y, label: d.date, value: d.count };
  });

  const pathD = points.length > 0 
    ? `M ${points[0].x} ${points[0].y} ` + points.slice(1).map(p => `L ${p.x} ${p.y}`).join(" ")
    : "";

  const areaD = points.length > 0
    ? `${pathD} L ${points[points.length - 1].x} ${chartHeight - padding} L ${points[0].x} ${chartHeight - padding} Z`
    : "";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" id="analytics-participants-section">
      
      {/* LEFT: Participant Core Funnel (4 cols) */}
      <div className="lg:col-span-4 flex flex-col gap-6">
        
        {/* Core Funnel Panel */}
        <div className="bg-slate-950 border border-slate-850 p-6 rounded-2xl flex flex-col justify-between text-left space-y-6">
          <div>
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-400" />
              Check-In & Attendance
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Registration to active player participation funnel.
            </p>
          </div>

          <div className="flex justify-around items-center gap-4 py-4">
            {/* Radial Check-in % */}
            <div className="flex flex-col items-center space-y-2">
              <div className="relative w-24 h-24 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                  <path
                    className="text-slate-900"
                    strokeWidth="3.5"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                  <path
                    className="text-emerald-500 transition-all duration-1000"
                    strokeDasharray={`${data.checkInRate}, 100`}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                </svg>
                <div className="absolute text-center">
                  <span className="text-lg font-black font-mono text-slate-100">{data.checkInRate}%</span>
                </div>
              </div>
              <span className="text-xs font-bold text-slate-400">Check-in Rate</span>
            </div>

            {/* Radial Attendance % */}
            <div className="flex flex-col items-center space-y-2">
              <div className="relative w-24 h-24 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                  <path
                    className="text-slate-900"
                    strokeWidth="3.5"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                  <path
                    className="text-indigo-500 transition-all duration-1000"
                    strokeDasharray={`${data.attendanceRate}, 100`}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                </svg>
                <div className="absolute text-center">
                  <span className="text-lg font-black font-mono text-slate-100">{data.attendanceRate}%</span>
                </div>
              </div>
              <span className="text-xs font-bold text-slate-400">Attendance</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-900">
            <div className="p-3 bg-slate-900/60 rounded-xl">
              <span className="text-[10px] text-slate-500 font-bold uppercase block">Dropouts</span>
              <div className="flex items-center gap-1.5 mt-1">
                <UserMinus className="w-3.5 h-3.5 text-rose-400" />
                <span className="text-base font-black font-mono text-rose-400">{data.dropoutsCount}</span>
              </div>
            </div>

            <div className="p-3 bg-slate-900/60 rounded-xl">
              <span className="text-[10px] text-slate-500 font-bold uppercase block">Returning</span>
              <div className="flex items-center gap-1.5 mt-1">
                <Users className="w-3.5 h-3.5 text-blue-400" />
                <span className="text-base font-black font-mono text-blue-400">{data.returningPlayersCount}</span>
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* MID: Registration Trend Chart (4 cols) */}
      <div className="lg:col-span-4 bg-slate-950 border border-slate-850 p-6 rounded-2xl flex flex-col justify-between text-left">
        <div>
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-blue-400" />
            Registration Trend
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Chronological cumulative player approvals.
          </p>
        </div>

        {/* SVG Sparkline Area Chart */}
        <div className="w-full h-40 mt-4 relative">
          <svg className="w-full h-full" viewBox={`0 0 ${chartWidth} ${chartHeight}`} preserveAspectRatio="none">
            <defs>
              <linearGradient id="regGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.0" />
              </linearGradient>
            </defs>
            
            {/* Grid Lines */}
            <line x1={padding} y1={chartHeight/2} x2={chartWidth - padding} y2={chartHeight/2} stroke="#1e293b" strokeDasharray="3,3" />
            
            {/* Area Path */}
            {areaD && <path d={areaD} fill="url(#regGradient)" />}
            
            {/* Stroke Path */}
            {pathD && <path d={pathD} fill="none" stroke="#3b82f6" strokeWidth="2.5" strokeLinecap="round" />}
            
            {/* Bullet points */}
            {points.map((p, idx) => (
              <g key={idx}>
                <circle cx={p.x} cy={p.y} r="3.5" fill="#1e293b" stroke="#3b82f6" strokeWidth="1.5" className="hover:scale-150 transition" />
              </g>
            ))}
          </svg>
          
          {/* X Axis Labels */}
          <div className="flex justify-between text-[8px] font-mono font-bold text-slate-500 px-2 mt-1">
            {dates.map((d, idx) => (
              <span key={idx} className={idx % 2 !== 0 && dates.length > 5 ? 'hidden sm:inline' : ''}>{d.date}</span>
            ))}
          </div>
        </div>

        <div className="bg-slate-900/40 border border-slate-800 p-3 rounded-xl mt-4 text-[10px] text-slate-400 flex items-center gap-2 leading-relaxed">
          <Sparkles className="w-4 h-4 text-blue-400 shrink-0" />
          <span>Registrations peaked in the last 48 hours leading to the lock threshold.</span>
        </div>
      </div>

      {/* RIGHT: Most Active Players (4 cols) */}
      <div className="lg:col-span-4 bg-slate-950 border border-slate-850 p-6 rounded-2xl flex flex-col justify-between text-left">
        <div>
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-400" />
            Most Active Competitors
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Active players sorted by bracket matches played.
          </p>
        </div>

        <div className="space-y-3.5 my-4 overflow-y-auto max-h-[190px] pr-1 scrollbar-thin">
          {data.mostActivePlayers.length > 0 ? (
            data.mostActivePlayers.map((player, idx) => (
              <div 
                key={player.id}
                className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/50 hover:bg-slate-900 border border-slate-850 hover:border-slate-800 transition"
                id={`active-player-${player.id}`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center text-[10px] font-mono font-bold text-slate-300">
                    #{idx + 1}
                  </div>
                  <div className="text-left">
                    <span className="text-xs font-bold text-slate-200 block max-w-[130px] truncate">{player.name}</span>
                    <span className="text-[9px] text-slate-500 font-mono">Matches: {player.matchesPlayed}</span>
                  </div>
                </div>
                
                <div className="text-right">
                  <span className="text-xs font-mono font-black text-amber-400">{player.winRate}%</span>
                  <span className="text-[9px] text-slate-500 font-mono block">Win Rate</span>
                </div>
              </div>
            ))
          ) : (
            <div className="py-8 text-center text-xs text-slate-500">
              No participant activity registered.
            </div>
          )}
        </div>

        <div className="text-[10px] text-slate-500 text-center font-mono">
          Updated live after every reported match
        </div>
      </div>

    </div>
  );
};
