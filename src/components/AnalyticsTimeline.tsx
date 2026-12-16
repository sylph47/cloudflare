/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { 
  GitCommit, ChevronRight, Clock, Award, ShieldAlert, Users, PlusCircle,
  PlayCircle, CheckCircle2, Megaphone, HelpCircle, Activity 
} from "lucide-react";
import { motion } from "motion/react";
import { TimelineEvent } from "../utils/analyticsEngine";

interface AnalyticsTimelineProps {
  events: TimelineEvent[];
}

export const AnalyticsTimeline: React.FC<AnalyticsTimelineProps> = ({ events }) => {
  const [filterType, setFilterType] = React.useState<string>("all");

  const getEventIcon = (type: string) => {
    const t = type.toLowerCase();
    if (t.includes("create") || t.includes("register")) return PlusCircle;
    if (t.includes("approve") || t.includes("player")) return Users;
    if (t.includes("bracket") || t.includes("generate")) return Activity;
    if (t.includes("live") || t.includes("start")) return PlayCircle;
    if (t.includes("completed") || t.includes("finish")) return CheckCircle2;
    if (t.includes("champion") || t.includes("crown")) return Award;
    if (t.includes("staff")) return ShieldAlert;
    return Megaphone;
  };

  const getEventBadgeStyles = (type: string) => {
    const t = type.toLowerCase();
    if (t.includes("create") || t.includes("register")) return "bg-blue-900/20 text-blue-400 border-blue-900/50";
    if (t.includes("approve") || t.includes("player")) return "bg-sky-900/20 text-sky-400 border-sky-900/50";
    if (t.includes("bracket") || t.includes("generate")) return "bg-indigo-900/20 text-indigo-400 border-indigo-900/50";
    if (t.includes("live") || t.includes("start")) return "bg-amber-900/20 text-amber-400 border-amber-900/50";
    if (t.includes("completed") || t.includes("finish")) return "bg-emerald-900/20 text-emerald-400 border-emerald-900/50";
    if (t.includes("champion") || t.includes("crown")) return "bg-amber-500/10 text-amber-400 border-amber-500/30 font-bold animate-pulse";
    if (t.includes("staff")) return "bg-purple-900/20 text-purple-400 border-purple-900/50";
    return "bg-slate-900 text-slate-400 border-slate-800";
  };

  const filteredEvents = React.useMemo(() => {
    if (filterType === "all") return events;
    return events.filter(e => {
      const t = e.type.toLowerCase();
      if (filterType === "matches") return t.includes("match") || t.includes("live") || t.includes("completed");
      if (filterType === "participants") return t.includes("player") || t.includes("approve") || t.includes("register");
      if (filterType === "system") return t.includes("create") || t.includes("bracket") || t.includes("staff") || t.includes("champion");
      return true;
    });
  }, [events, filterType]);

  // Sort events chronologically (newest first or oldest first? Timelines are usually oldest to newest or newest to oldest. Let's do newest first for dashboard feeds!)
  const sortedEvents = React.useMemo(() => {
    return [...filteredEvents].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [filteredEvents]);

  return (
    <div className="space-y-6 text-left" id="analytics-timeline-root">
      
      {/* FILTER TABS */}
      <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-slate-900">
        <button
          onClick={() => setFilterType("all")}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border cursor-pointer ${
            filterType === "all" 
              ? "bg-slate-900 text-slate-100 border-slate-700" 
              : "bg-transparent text-slate-400 border-transparent hover:text-slate-300"
          }`}
          id="btn-timeline-filter-all"
        >
          All Activity ({events.length})
        </button>
        <button
          onClick={() => setFilterType("matches")}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border cursor-pointer ${
            filterType === "matches" 
              ? "bg-indigo-950 text-indigo-300 border-indigo-900/50" 
              : "bg-transparent text-slate-400 border-transparent hover:text-slate-300"
          }`}
          id="btn-timeline-filter-matches"
        >
          Match Operations
        </button>
        <button
          onClick={() => setFilterType("participants")}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border cursor-pointer ${
            filterType === "participants" 
              ? "bg-sky-950 text-sky-300 border-sky-900/50" 
              : "bg-transparent text-slate-400 border-transparent hover:text-slate-300"
          }`}
          id="btn-timeline-filter-participants"
        >
          Competitors
        </button>
        <button
          onClick={() => setFilterType("system")}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border cursor-pointer ${
            filterType === "system" 
              ? "bg-emerald-950 text-emerald-300 border-emerald-900/50" 
              : "bg-transparent text-slate-400 border-transparent hover:text-slate-300"
          }`}
          id="btn-timeline-filter-system"
        >
          Milestones & Staff
        </button>
      </div>

      {/* TIMELINE LIST */}
      <div className="relative pl-6 border-l border-slate-900 space-y-6" id="timeline-events-container">
        {sortedEvents.length > 0 ? (
          sortedEvents.map((event, idx) => {
            const IconComponent = getEventIcon(event.type);
            const isChampion = event.type.toLowerCase().includes("champion");
            
            return (
              <motion.div 
                key={event.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.2, delay: Math.min(idx * 0.02, 0.4) }}
                className="relative"
                id={`timeline-event-${event.id}`}
              >
                {/* Visual Timeline Marker */}
                <div className="absolute -left-[35px] top-1 bg-slate-950 p-1 rounded-full border border-slate-900 text-slate-400">
                  <IconComponent className={`w-4 h-4 ${isChampion ? 'text-amber-400 animate-spin-slow' : 'text-slate-400'}`} />
                </div>

                <div className={`p-4 rounded-2xl bg-slate-950 border ${isChampion ? 'border-amber-500/35 bg-gradient-to-r from-amber-950/10 to-slate-950' : 'border-slate-900'} hover:border-slate-800 transition shadow-sm space-y-2`}>
                  
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 text-[9px] font-extrabold uppercase rounded-md border ${getEventBadgeStyles(event.type)}`}>
                        {event.type}
                      </span>
                      {event.actor && (
                        <span className="text-[10px] text-slate-500 font-mono">
                          by <strong className="text-slate-400">{event.actor}</strong>
                        </span>
                      )}
                    </div>
                    
                    <div className="flex items-center gap-1 text-[10px] text-slate-500 font-mono">
                      <Clock className="w-3 h-3 text-slate-400" />
                      <span>{event.timeString || new Date(event.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 font-sans leading-relaxed">
                    {event.description}
                  </p>

                </div>
              </motion.div>
            );
          })
        ) : (
          <div className="py-12 text-center text-xs text-slate-500">
            No events registered matching this filter.
          </div>
        )}
      </div>

    </div>
  );
};
