/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { 
  Shield, Star, Zap, Clock, ShieldAlert, FileText, Check, AlertTriangle 
} from "lucide-react";
import { motion } from "motion/react";
import { OfficialInsightsData } from "./analyticsTypes";
import { MatchOfficial } from "./officialAssignments";

interface AnalyticsOfficialsProps {
  data: OfficialInsightsData;
}

export const AnalyticsOfficials: React.FC<AnalyticsOfficialsProps> = ({ data }) => {
  return (
    <div className="space-y-6" id="analytics-officials-section">
      
      {/* 1. TOP STATS HEADER SUMMARY */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4" id="officials-summary-strip">
        <div className="p-4 bg-slate-950 border border-slate-850 rounded-2xl text-left">
          <span className="text-[10px] text-slate-500 font-bold uppercase block">Active Referees</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-xl font-black font-mono text-slate-100">{data.totalOfficials}</span>
            <span className="text-[10px] text-emerald-400 font-mono font-bold">● STAFF</span>
          </div>
        </div>

        <div className="p-4 bg-slate-950 border border-slate-850 rounded-2xl text-left">
          <span className="text-[10px] text-slate-500 font-bold uppercase block">Incidents Handled</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-xl font-black font-mono text-slate-100">
              {data.incidentsHandledList.reduce((acc, curr) => acc + curr.count, 0)}
            </span>
            <span className="text-[10px] text-slate-500 font-mono">Total Reports</span>
          </div>
        </div>

        <div className="p-4 bg-slate-950 border border-slate-850 rounded-2xl text-left">
          <span className="text-[10px] text-slate-500 font-bold uppercase block">Evidence Files</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-xl font-black font-mono text-slate-100">
              {data.evidenceUploadedList.reduce((acc, curr) => acc + curr.count, 0)}
            </span>
            <span className="text-[10px] text-blue-400 font-mono font-semibold">Verified</span>
          </div>
        </div>

        <div className="p-4 bg-slate-950 border border-slate-850 rounded-2xl text-left">
          <span className="text-[10px] text-slate-500 font-bold uppercase block">Late Starts</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-xl font-black font-mono text-red-400">
              {data.lateStartsList.reduce((acc, curr) => acc + curr.count, 0)}
            </span>
            <span className="text-[10px] text-slate-500 font-mono">Offices noted</span>
          </div>
        </div>
      </div>

      {/* 2. MAIN HUB LIST */}
      <div className="bg-slate-950 border border-slate-850 rounded-2xl overflow-hidden text-left shadow-lg">
        <div className="p-5 border-b border-slate-900 bg-slate-950 flex flex-col sm:flex-row justify-between sm:items-center gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <Shield className="w-4 h-4 text-amber-400" />
              Match Official Workloads & Performance
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Individual staff performance audit compiled from tournament officiating records.
            </p>
          </div>
          <span className="px-3 py-1 bg-slate-900 border border-slate-800 text-[10px] font-bold text-slate-400 rounded-xl">
            Live Workforce Sync
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse font-sans text-xs">
            <thead>
              <tr className="border-b border-slate-900 text-slate-400 font-bold bg-slate-950/40">
                <th className="p-4 pl-6">Official Name</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-center">Matches</th>
                <th className="p-4 text-center">Avg Time</th>
                <th className="p-4 text-center">Incidents</th>
                <th className="p-4 text-center">Evidence</th>
                <th className="p-4 text-center">Late</th>
                <th className="p-4">Rating</th>
                <th className="p-4 pr-6">Workload Allocation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900">
              {data.workloadDistribution.length > 0 ? (
                data.workloadDistribution.map((off) => {
                  // Find related stats
                  const matchesCount = data.matchesOfficiatedList.find(m => m.officialName === off.name)?.count || 0;
                  const avgTime = data.averageMatchDurationList.find(m => m.officialName === off.name)?.duration || 0;
                  const incidents = data.incidentsHandledList.find(i => i.officialName === off.name)?.count || 0;
                  const evidence = data.evidenceUploadedList.find(e => e.officialName === off.name)?.count || 0;
                  const late = data.lateStartsList.find(l => l.officialName === off.name)?.count || 0;

                  // Workload Level
                  const workloadLevel = off.activeMatches > 3 ? "HIGH" : off.activeMatches > 1 ? "NORMAL" : "LOW";
                  const workloadColor = 
                    workloadLevel === "HIGH" ? "bg-rose-500/10 text-rose-400 border-rose-800/40" :
                    workloadLevel === "NORMAL" ? "bg-amber-500/10 text-amber-400 border-amber-800/40" :
                    "bg-emerald-500/10 text-emerald-400 border-emerald-800/40";

                  const statusColors: Record<string, string> = {
                    'Available': 'bg-emerald-500/10 text-emerald-400 border-emerald-800/40',
                    'Busy': 'bg-amber-500/10 text-amber-400 border-amber-800/40',
                    'Break': 'bg-blue-500/10 text-blue-400 border-blue-800/40',
                    'Offline': 'bg-slate-800 text-slate-400 border-slate-700/40',
                    'Unavailable': 'bg-rose-500/10 text-rose-400 border-rose-800/40',
                  };

                  return (
                    <tr 
                      key={off.name} 
                      className="hover:bg-slate-900/45 transition"
                      id={`official-row-${off.name.replace(/\s+/g, "-")}`}
                    >
                      <td className="p-4 pl-6 font-bold text-slate-200">{off.name}</td>
                      <td className="p-4">
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${statusColors[off.status] || 'bg-slate-800'}`}>
                          {off.status}
                        </span>
                      </td>
                      <td className="p-4 text-center font-mono font-medium text-slate-300">{matchesCount}</td>
                      <td className="p-4 text-center font-mono font-medium text-slate-300">{avgTime}m</td>
                      <td className="p-4 text-center font-mono font-medium text-slate-300">{incidents}</td>
                      <td className="p-4 text-center font-mono font-medium text-slate-300">{evidence}</td>
                      <td className="p-4 text-center font-mono font-medium text-red-400">{late}</td>
                      <td className="p-4">
                        <div className="flex items-center gap-1">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                          <span className="font-mono font-bold text-slate-200">{off.rating.toFixed(1)}</span>
                        </div>
                      </td>
                      <td className="p-4 pr-6">
                        <div className="flex items-center gap-3">
                          <div className="w-24 bg-slate-900 h-1.5 rounded-full overflow-hidden shrink-0">
                            <div 
                              className={`h-full rounded-full ${
                                workloadLevel === "HIGH" ? "bg-rose-500" : workloadLevel === "NORMAL" ? "bg-amber-500" : "bg-emerald-500"
                              }`} 
                              style={{ width: `${Math.min(off.activeMatches * 25, 100)}%` }} 
                            />
                          </div>
                          <span className={`px-2 py-0.5 rounded-md border text-[9px] font-extrabold ${workloadColor}`}>
                            {workloadLevel} ({off.activeMatches})
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-slate-500">
                    No active match official assignments found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
};
