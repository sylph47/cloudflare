/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Trophy, Target, Award, Shield, Percent, TrendingUp } from "lucide-react";
import { GameSpecificTeamStats } from "./profileTypes";

interface TeamStatisticsProps {
  stats: GameSpecificTeamStats;
}

export const TeamStatistics: React.FC<TeamStatisticsProps> = ({ stats }) => {
  const cards = [
    {
      id: "team-stats-tournaments",
      label: "Tournaments",
      value: stats.tournamentsParticipated,
      icon: Trophy,
      iconColor: "text-amber-400 bg-amber-500/10 border-amber-500/20",
      description: "Registered events"
    },
    {
      id: "team-stats-matches",
      label: "Matches Played",
      value: stats.matchesPlayed,
      icon: Target,
      iconColor: "text-blue-400 bg-blue-500/10 border-blue-500/20",
      description: "Completed matchups"
    },
    {
      id: "team-stats-wins",
      label: "Wins",
      value: stats.wins,
      icon: Award,
      iconColor: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
      description: "Series victories"
    },
    {
      id: "team-stats-losses",
      label: "Losses",
      value: stats.losses,
      icon: Shield,
      iconColor: "text-rose-400 bg-rose-500/10 border-rose-500/20",
      description: "Series defeats"
    },
    {
      id: "team-stats-winrate",
      label: "Win Rate",
      value: stats.winRate,
      icon: Percent,
      iconColor: "text-indigo-400 bg-indigo-500/10 border-indigo-500/20",
      description: "Win percentage"
    },
    {
      id: "team-stats-finish",
      label: "Best Finish",
      value: stats.bestFinish || "None",
      icon: TrendingUp,
      iconColor: "text-teal-400 bg-teal-500/10 border-teal-500/20",
      description: "Highest rank attained"
    }
  ];

  return (
    <div className="space-y-6" id="team-statistics-section">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
          <Trophy className="h-5 w-5 text-emerald-400" />
          <span>Team Statistics</span>
        </h2>
        <p className="text-xs text-slate-400 mt-1">Official performance records across BracTrac for {stats.game}</p>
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
                  <p className="text-2xl font-black text-white tracking-tight group-hover:text-emerald-400 transition-colors duration-250">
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
