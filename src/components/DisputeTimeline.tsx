/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { DisputeTimelineEvent } from "./disputeTypes";
import { Clock, ShieldAlert, AlertCircle, FilePlus, MessageSquare, CheckCircle, RefreshCw } from "lucide-react";

interface DisputeTimelineProps {
  events: DisputeTimelineEvent[];
}

export const DisputeTimeline: React.FC<DisputeTimelineProps> = ({ events }) => {
  // Sort events chronologically (latest first, or oldest first? Chronological list is usually oldest first, but let's sort latest first so it reads naturally downwards)
  const sortedEvents = React.useMemo(() => {
    return [...events].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [events]);

  const getEventIcon = (type: DisputeTimelineEvent['type']) => {
    switch (type) {
      case 'CREATED':
        return <ShieldAlert className="h-3.5 w-3.5 text-blue-400" />;
      case 'STATUS_CHANGE':
        return <RefreshCw className="h-3.5 w-3.5 text-amber-400" />;
      case 'EVIDENCE_ADDED':
        return <FilePlus className="h-3.5 w-3.5 text-indigo-400" />;
      case 'NOTE_ADDED':
        return <MessageSquare className="h-3.5 w-3.5 text-slate-400" />;
      case 'RESOLUTION':
        return <CheckCircle className="h-3.5 w-3.5 text-emerald-400" />;
      case 'REOPENED':
        return <AlertCircle className="h-3.5 w-3.5 text-rose-400 animate-pulse" />;
      default:
        return <Clock className="h-3.5 w-3.5 text-slate-500" />;
    }
  };

  const getEventBadgeClass = (type: DisputeTimelineEvent['type']) => {
    switch (type) {
      case 'CREATED':
        return "bg-blue-950/40 border border-blue-900/50 text-blue-400";
      case 'STATUS_CHANGE':
        return "bg-amber-950/40 border border-amber-900/40 text-amber-400";
      case 'EVIDENCE_ADDED':
        return "bg-indigo-950/40 border border-indigo-900/40 text-indigo-400";
      case 'NOTE_ADDED':
        return "bg-slate-900 border border-slate-800 text-slate-400";
      case 'RESOLUTION':
        return "bg-emerald-950/40 border border-emerald-900/40 text-emerald-400";
      case 'REOPENED':
        return "bg-rose-950/40 border border-rose-900/40 text-rose-400";
      default:
        return "bg-slate-950 border border-slate-850 text-slate-400";
    }
  };

  if (events.length === 0) {
    return (
      <div className="text-center p-8 text-slate-500 font-sans text-xs">
        No case events recorded.
      </div>
    );
  }

  return (
    <div className="space-y-4 font-sans text-left" id="dispute-timeline-container">
      <h4 className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider mb-2">
        ⏳ Case Action Log & Timeline
      </h4>

      <div className="relative border-l border-slate-850 pl-4 ml-2.5 space-y-6">
        {sortedEvents.map((event, idx) => {
          const formattedTime = new Date(event.timestamp).toLocaleString([], {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
          });

          return (
            <div key={event.id || idx} className="relative group" id={`timeline-event-${event.id}`}>
              {/* Timeline dot */}
              <div className={`absolute -left-[25px] top-1 h-5 w-5 rounded-full flex items-center justify-center bg-slate-950 border border-slate-850 shadow-lg shrink-0 transition-transform group-hover:scale-105`}>
                {getEventIcon(event.type)}
              </div>

              {/* Event Content card */}
              <div className="bg-slate-900/20 border border-slate-850/60 rounded-xl p-3.5 space-y-1.5 transition hover:bg-slate-900/40">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-200">
                      {event.title}
                    </span>
                    <span className={`text-[8px] font-mono font-extrabold uppercase px-1.5 py-0.5 rounded tracking-wider ${getEventBadgeClass(event.type)}`}>
                      {event.type.replace('_', ' ')}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono font-semibold text-slate-500">
                    {formattedTime}
                  </span>
                </div>

                <p className="text-xs text-slate-400 leading-relaxed font-sans">
                  {event.description}
                </p>

                <div className="flex items-center justify-between pt-1 border-t border-slate-900/40 text-[9px] font-mono font-bold text-slate-500">
                  <span>Author: <span className="text-slate-400 font-semibold">{event.author}</span></span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
