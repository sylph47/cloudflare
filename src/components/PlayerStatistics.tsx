/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Trophy, Target, TrendingUp, Shield, Users, Award, Percent } from "lucide-react";
import { GameSpecificPlayerStats } from "./profileTypes";

interface PlayerStatisticsProps {
  stats: GameSpecificPlayerStats;
  onViewTeam?: (teamId: string) => void;
}

export const PlayerStatistics: React.FC<PlayerStatisticsProps> = ({
  stats,
  onViewTeam
}) => {
  const cards = [
    {
      id: "stats-tournaments",
      label: "Tournaments",
      value: stats.tournamentsParticipated,
      icon: Trophy,
      iconColor: "text-amber-400 bg-amber-500/10 border-amber-500/20",
      description: "Events registered"
    },
    {
      id: "stats-matches",
      label: "Matches Played",
      value: stats.matchesPlayed,
      icon: Target,
      iconColor: "text-blue-400 bg-blue-500/10 border-blue-500/20",
      description: "Completed series"
    },
    {
      id: "stats-wins",
      label: "Wins",
      value: stats.wins,
      icon: Award,
      iconColor: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
      description: "Matches won"
    },
    {
      id: "stats-losses",
      label: "Losses",
      value: stats.losses,
      icon: Shield,
      iconColor: "text-rose-400 bg-rose-500/10 border-rose-500/20",
      description: "Matches lost"
    },
    {
      id: "stats-winrate",
      label: "Win Rate",
      value: stats.winRate,
      icon: Percent,
      iconColor: "text-indigo-400 bg-indigo-500/10 border-indigo-500/20",
      description: "Victory ratio"
    },
    {
      id: "stats-finish",
      label: "Best Finish",
      value: stats.bestFinish || "None",
      icon: TrendingUp,
      iconColor: "text-teal-400 bg-teal-500/10 border-teal-500/20",
      description: "Highest rank attained"
    }
  ];

  return (
    <div className="space-y-6" id="player-statistics-section">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
            <Target className="h-5 w-5 text-blue-400" />
            <span>Game Performance Insights</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">Real-time statistics recorded on BracTrac for {stats.game}</p>
        </div>

        {/* Current Team Sub-section */}
        <div className="shrink-0 flex items-center gap-3 bg-slate-900 border border-slate-800 px-4 py-2.5 rounded-2xl">
          <Users className="h-4 w-4 text-emerald-400" />
          <div className="text-left">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">Current Team</p>
            {stats.currentTeam ? (
              <a
                href={`/teams/${stats.currentTeam.id}`}
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                    e.preventDefault();
                    onViewTeam?.(stats.currentTeam!.id);
                  }
                }}
                className="text-xs font-bold text-emerald-400 hover:text-emerald-300 transition hover:underline text-left block cursor-pointer"
              >
                {stats.currentTeam.name}
              </a>
            ) : (
              <p className="text-xs font-bold text-slate-300 font-sans">Independent Player</p>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.id}
              className="bg-slate-950/40 border border-slate-800/85 p-5 rounded-2xl flex flex-col justify-between hover:border-slate-700/80 transition duration-250 group relative overflow-hidden"
              id={card.id}
            >
              <div className="flex justify-between items-start gap-3">
                <div className="space-y-1 text-left">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">{card.label}</p>
                  <p className="text-2xl font-black text-white tracking-tight group-hover:text-blue-400 transition-colors duration-250">
                    {card.value}
                  </p>
                </div>
                <div className={`p-2.5 rounded-xl border shrink-0 ${card.iconColor}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="text-[11px] text-slate-500 mt-3 font-medium text-left">{card.description}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
};
