/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";

interface OperationsStatusCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  colorScheme: 'emerald' | 'amber' | 'rose' | 'blue' | 'indigo' | 'violet';
  id?: string;
}

export const OperationsStatusCard: React.FC<OperationsStatusCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  colorScheme,
  id
}) => {
  const schemeClasses = {
    emerald: {
      border: "border-emerald-950 bg-emerald-950/10",
      iconBg: "bg-emerald-500/10 text-emerald-400 border-emerald-900/30",
      valueText: "text-emerald-400"
    },
    amber: {
      border: "border-amber-950 bg-amber-950/10",
      iconBg: "bg-amber-500/10 text-amber-400 border-amber-900/30",
      valueText: "text-amber-400"
    },
    rose: {
      border: "border-rose-950 bg-rose-950/10",
      iconBg: "bg-rose-500/10 text-rose-400 border-rose-900/30",
      valueText: "text-rose-400"
    },
    blue: {
      border: "border-blue-950 bg-blue-950/10",
      iconBg: "bg-blue-500/10 text-blue-400 border-blue-900/30",
      valueText: "text-blue-400"
    },
    indigo: {
      border: "border-indigo-950 bg-indigo-950/10",
      iconBg: "bg-indigo-500/10 text-indigo-400 border-indigo-900/30",
      valueText: "text-indigo-400"
    },
    violet: {
      border: "border-violet-950 bg-violet-950/10",
      iconBg: "bg-violet-500/10 text-violet-400 border-violet-900/30",
      valueText: "text-violet-400"
    }
  }[colorScheme];

  return (
    <div
      id={id}
      className={`p-4 rounded-2xl border ${schemeClasses.border} shadow-xl flex items-center justify-between gap-4 font-sans`}
    >
      <div className="space-y-1.5 text-left">
        <span className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400 block">
          {title}
        </span>
        <div className="flex items-baseline gap-1">
          <span className={`text-2xl font-bold font-mono leading-none tracking-tight ${schemeClasses.valueText}`}>
            {value}
          </span>
        </div>
        {subtitle && (
          <span className="text-[10px] text-slate-500 font-medium block leading-none">
            {subtitle}
          </span>
        )}
      </div>
      <div className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 border ${schemeClasses.iconBg}`}>
        {icon}
      </div>
    </div>
  );
};
