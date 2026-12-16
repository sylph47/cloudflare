/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Calendar, ChevronDown, ChevronUp, Clock, Info, ShieldAlert, SlidersHorizontal, Trophy } from "lucide-react";
import { ProfileTournamentRecord } from "./profileTypes";

interface PlayerTournamentHistoryProps {
  tournaments: ProfileTournamentRecord[];
}

export const PlayerTournamentHistory: React.FC<PlayerTournamentHistoryProps> = ({
  tournaments
}) => {
  const [sortOrder, setSortOrder] = React.useState<"newest" | "oldest">("newest");

  const sortedTournaments = React.useMemo(() => {
    return [...tournaments].sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();
      return sortOrder === "newest" ? dateB - dateA : dateA - dateB;
    });
  }, [tournaments, sortOrder]);

  const toggleSortOrder = () => {
    setSortOrder((prev) => (prev === "newest" ? "oldest" : "newest"));
  };

  if (tournaments.length === 0) {
    return (
      <div className="bg-slate-950/20 border border-slate-800/80 rounded-2xl p-8 text-center flex flex-col items-center justify-center space-y-3" id="tournament-history-empty">
        <Trophy className="h-8 w-8 text-slate-500 animate-pulse" />
        <p className="text-sm font-semibold text-slate-400">No Tournament Records Found</p>
        <p className="text-xs text-slate-500">This profile hasn't logged tournament placements for the selected game yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-left" id="tournament-history-section">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-extrabold text-white text-base flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-400" />
            <span>Tournament Record</span>
          </h3>
          <p className="text-[11px] text-slate-500 font-medium">Historical placements & finishes</p>
        </div>

        <button
          onClick={toggleSortOrder}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 border border-slate-800 hover:border-slate-700 hover:text-white rounded-xl text-xs font-bold text-slate-300 transition cursor-pointer"
          id="btn-sort-tournaments"
        >
          <SlidersHorizontal className="h-3 w-3 text-slate-400" />
          <span>Date: {sortOrder === "newest" ? "Newest First" : "Oldest First"}</span>
          {sortOrder === "newest" ? <ChevronDown className="h-3.5 w-3.5 text-slate-400" /> : <ChevronUp className="h-3.5 w-3.5 text-slate-400" />}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3">
        {sortedTournaments.map((record) => {
          const placementColor = 
            record.placement === "Champion" || record.placement === "1st Place"
              ? "bg-amber-400/10 text-amber-400 border-amber-500/25"
              : record.placement === "Runner-up" || record.placement === "2nd Place"
                ? "bg-slate-300/10 text-slate-300 border-slate-400/25"
                : record.placement.includes("3rd") || record.placement === "3rd Place"
                  ? "bg-orange-500/10 text-orange-400 border-orange-500/25"
                  : "bg-slate-900/80 text-slate-400 border-slate-800";

          const formattedDate = new Date(record.date).toLocaleDateString("en-US", {
            year: "numeric",
            month: "short",
            day: "numeric"
          });

          return (
            <div
              key={record.id}
              className="bg-slate-950/45 border border-slate-800/70 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-slate-800 transition duration-150"
              id={`tournament-record-${record.id}`}
            >
              <div className="space-y-1">
                <h4 className="font-extrabold text-slate-100 text-sm tracking-tight">{record.name}</h4>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-500 font-mono">
                  <span className="px-1.5 py-0.5 rounded bg-slate-900 text-slate-400 border border-slate-800">{record.format}</span>
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3 w-3 text-slate-500" />
                    <span>{formattedDate}</span>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 sm:text-right shrink-0">
                <div className="text-left sm:text-right">
                  <span className={`inline-flex items-center justify-center px-3 py-1 rounded-full border text-xs font-bold tracking-tight ${placementColor}`}>
                    {record.placement}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
