/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { 
  Users, ShieldAlert, Trophy, Play, CheckCircle, Clock, 
  AlertTriangle, Hourglass, Award, Ban, HelpCircle 
} from "lucide-react";
import { motion } from "motion/react";
import { ExecutiveKPIs } from "./analyticsTypes";

interface AnalyticsOverviewCardsProps {
  kpis: ExecutiveKPIs;
  onCardClick?: (cardId: string) => void;
}

export const AnalyticsOverviewCards: React.FC<AnalyticsOverviewCardsProps> = ({ kpis, onCardClick }) => {
  const cardData = [
    {
      id: "registered-participants",
      label: "Registered Participants",
      value: kpis.registeredParticipants,
      icon: Users,
      color: "from-blue-500/20 to-blue-600/10",
      borderColor: "border-blue-500/30",
      iconColor: "text-blue-400",
      subtext: "Approved & pending entries"
    },
    {
      id: "teams",
      label: "Teams / Squads",
      value: kpis.teamsCount,
      icon: Trophy,
      color: "from-indigo-500/20 to-indigo-600/10",
      borderColor: "border-indigo-500/30",
      iconColor: "text-indigo-400",
      subtext: "Registered groups"
    },
    {
      id: "total-matches",
      label: "Total Matches",
      value: kpis.totalMatches,
      icon: Play,
      color: "from-slate-500/20 to-slate-600/10",
      borderColor: "border-slate-850",
      iconColor: "text-slate-400",
      subtext: "Scheduled in bracket"
    },
    {
      id: "completed-matches",
      label: "Completed",
      value: kpis.completedMatches,
      icon: CheckCircle,
      color: "from-emerald-500/20 to-emerald-600/10",
      borderColor: "border-emerald-500/30",
      iconColor: "text-emerald-400",
      subtext: "Scores verified & recorded"
    },
    {
      id: "remaining-matches",
      label: "Remaining",
      value: kpis.remainingMatches,
      icon: Hourglass,
      color: "from-amber-500/20 to-amber-600/10",
      borderColor: "border-amber-500/30",
      iconColor: "text-amber-400",
      subtext: "Matches left to play"
    },
    {
      id: "progress",
      label: "Tournament Progress",
      value: `${kpis.progressPercent}%`,
      icon: Award,
      color: "from-purple-500/20 to-purple-600/10",
      borderColor: "border-purple-500/30",
      iconColor: "text-purple-400",
      subtext: "Completion rate"
    },
    {
      id: "avg-duration",
      label: "Avg Match Duration",
      value: `${kpis.averageMatchDurationMin} min`,
      icon: Clock,
      color: "from-cyan-500/20 to-cyan-600/10",
      borderColor: "border-cyan-500/30",
      iconColor: "text-cyan-400",
      subtext: "Calculated game time"
    },
    {
      id: "avg-delay",
      label: "Avg Match Delay",
      value: `${kpis.averageMatchDelayMin} min`,
      icon: AlertTriangle,
      color: "from-rose-500/20 to-rose-600/10",
      borderColor: "border-rose-500/30",
      iconColor: "text-rose-400",
      subtext: "Schedule offset variance"
    },
    {
      id: "no-shows",
      label: "No Shows",
      value: kpis.noShowsCount,
      icon: Ban,
      color: "from-slate-500/20 to-slate-700/10",
      borderColor: "border-slate-800",
      iconColor: "text-slate-400",
      subtext: "Absences documented"
    },
    {
      id: "forfeits",
      label: "Forfeits / DQs",
      value: kpis.forfeitsCount,
      icon: Ban,
      color: "from-red-500/20 to-red-600/10",
      borderColor: "border-red-500/20",
      iconColor: "text-red-400",
      subtext: "Voluntary forfeits & DQs"
    },
    {
      id: "active-disputes",
      label: "Active Disputes",
      value: kpis.activeDisputesCount,
      icon: ShieldAlert,
      color: kpis.activeDisputesCount > 0 
        ? "from-amber-500/30 to-red-500/20 animate-pulse border-amber-500/50" 
        : "from-emerald-500/10 to-teal-500/5",
      borderColor: kpis.activeDisputesCount > 0 ? "border-amber-500" : "border-slate-850",
      iconColor: kpis.activeDisputesCount > 0 ? "text-amber-400 font-bold" : "text-slate-400",
      subtext: kpis.activeDisputesCount > 0 ? "Requires referee action!" : "Clean record"
    }
  ];

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.04
      }
    }
  };

  const cardVariants = {
    hidden: { opacity: 0, y: 15 },
    show: { opacity: 1, y: 0, transition: { type: "spring" as const, stiffness: 100 } }
  };

  return (
    <motion.div 
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-11 gap-4"
      id="executive-kpis-grid"
    >
      {cardData.map((card) => {
        const Icon = card.icon;
        // Make the Active Disputes expand slightly more on desktop or have a solid badge
        const isCritical = card.id === "active-disputes" && kpis.activeDisputesCount > 0;
        
        return (
          <motion.div
            key={card.id}
            variants={cardVariants}
            whileTap={{ scale: 0.97 }}
            onClick={() => onCardClick?.(card.id)}
            className={`p-4 rounded-2xl bg-gradient-to-br ${card.color} border ${card.borderColor} flex flex-col justify-between shadow-lg relative overflow-hidden group hover:scale-[1.02] hover:shadow-2xl hover:border-indigo-500/50 cursor-pointer active:scale-95 transition-all duration-300 ${
              card.id === "active-disputes" ? "col-span-2 md:col-span-1 xl:col-span-1" : ""
            }`}
            id={`kpi-${card.id}`}
          >
            {/* Ambient Background Glow on Hover */}
            <div className="absolute -right-6 -bottom-6 w-24 h-24 rounded-full bg-white/5 blur-xl group-hover:bg-white/10 transition-all duration-500" />
            
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-sans font-extrabold uppercase tracking-widest text-slate-400 truncate">
                {card.label}
              </span>
              <Icon className={`w-4 h-4 shrink-0 ${card.iconColor}`} />
            </div>

            <div className="mt-4 mb-1">
              <span className="text-2xl md:text-3xl font-black font-mono tracking-tight text-slate-100 block">
                {card.value}
              </span>
            </div>

            <div className="text-[10px] text-slate-500 font-sans truncate">
              {card.subtext}
            </div>
          </motion.div>
        );
      })}
    </motion.div>
  );
};
