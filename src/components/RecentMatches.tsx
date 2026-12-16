/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Calendar, ChevronRight, Gamepad2, Trophy, Clock, XCircle, CheckCircle2, HelpCircle } from "lucide-react";
import { ProfileMatchRecord } from "./profileTypes";

interface RecentMatchesProps {
  matches: ProfileMatchRecord[];
  onMatchClick?: (matchId: string, tournamentId: string) => void;
}

export const RecentMatches: React.FC<RecentMatchesProps> = ({
  matches,
  onMatchClick
}) => {
  const displayMatches = React.useMemo(() => {
    return matches.slice(0, 10);
  }, [matches]);

  if (displayMatches.length === 0) {
    return (
      <div className="bg-slate-950/20 border border-slate-800/80 rounded-2xl p-8 text-center flex flex-col items-center justify-center space-y-3" id="recent-matches-empty">
        <Gamepad2 className="h-8 w-8 text-slate-500 animate-pulse" />
        <p className="text-sm font-semibold text-slate-400">No Recent Match History</p>
        <p className="text-xs text-slate-500">There are no completed matches on record for this selected game yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-left" id="recent-matches-section">
      <div>
        <h3 className="font-extrabold text-white text-base flex items-center gap-2">
          <Gamepad2 className="h-4 w-4 text-indigo-400" />
          <span>Recent Match Results</span>
        </h3>
        <p className="text-[11px] text-slate-500 font-medium">Last {displayMatches.length} completed series</p>
      </div>

      <div className="grid grid-cols-1 gap-3">
        {displayMatches.map((match) => {
          const isWin = match.result === "Win";
          const isDraw = match.result === "Draw";

          const resultBadgeColor = isWin
            ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/25"
            : isDraw
              ? "bg-amber-500/10 text-amber-400 border-amber-500/25"
              : "bg-rose-500/10 text-rose-400 border-rose-500/25";

          const formattedDate = new Date(match.date).toLocaleDateString("en-US", {
            year: "numeric",
            month: "short",
            day: "numeric"
          });

          return (
            <a
              key={match.id}
              href={`/tournaments/${match.tournamentId}`}
              onClick={(e) => {
                if (onMatchClick) {
                  if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                    e.preventDefault();
                    onMatchClick(match.id, match.tournamentId);
                  }
                }
              }}
              className={`bg-slate-950/45 border border-slate-800/75 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition duration-200 block ${
                onMatchClick ? "hover:border-slate-700 hover:bg-slate-900/40 cursor-pointer" : "hover:border-slate-800"
              }`}
              id={`recent-match-${match.id}`}
            >
              <div className="flex items-center gap-3.5">
                {/* Win / Loss Icon Indicator */}
                <div className="shrink-0">
                  {isWin ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  ) : isDraw ? (
                    <HelpCircle className="h-5 w-5 text-amber-400" />
                  ) : (
                    <XCircle className="h-5 w-5 text-rose-400" />
                  )}
                </div>

                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-slate-400 font-semibold">vs</span>
                    <span className="font-extrabold text-slate-200 text-sm tracking-tight">{match.opponentName}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-500 font-mono">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Trophy className="h-3 w-3 text-amber-400" />
                      <span>{match.tournamentName}</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-slate-500" />
                      <span>{formattedDate}</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-6 sm:text-right">
                <div className="space-y-1 text-left sm:text-right font-mono">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Score</p>
                  <p className="text-xs font-black text-slate-300">{match.score}</p>
                </div>

                <div className="flex items-center gap-3">
                  <span className={`inline-flex items-center justify-center px-2.5 py-1 text-[11px] font-extrabold rounded-full border tracking-wide uppercase ${resultBadgeColor}`}>
                    {match.result}
                  </span>
                  {onMatchClick && (
                    <ChevronRight className="h-4 w-4 text-slate-500" />
                  )}
                </div>
              </div>
            </a>
          );
        })}
      </div>
    </div>
  );
};
