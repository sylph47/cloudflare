/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { motion } from "motion/react";
import { AppNotification } from "../notificationTypes";
import { 
  Trophy, 
  Gamepad2, 
  Award, 
  Clock, 
  UserPlus, 
  Layers, 
  TrendingUp, 
  ShieldAlert, 
  Users, 
  Cpu, 
  Megaphone, 
  Bell, 
  Check, 
  Trash2, 
  ArrowRight,
  Sparkles,
  Tv,
  Calendar,
  AlertTriangle,
  Crown,
  ClipboardList,
  UserCheck,
  GitFork,
  Zap
} from "lucide-react";

interface NotificationCardProps {
  notification: AppNotification;
  onMarkRead: (id: string) => void;
  onDelete: (id: string) => void;
  onActionClick?: (route: string, notification: AppNotification) => void;
}

export const NotificationCard = React.memo<NotificationCardProps>(({
  notification,
  onMarkRead,
  onDelete,
  onActionClick,
}) => {
  const {
    id,
    title,
    message,
    category,
    priority,
    actionLabel,
    actionRoute,
    createdAt,
    readAt,
    isRead,
    metadata
  } = notification;

  const actualRead = isRead || !!readAt;

  // Resolve visual categories and icons
  const getCategoryTheme = () => {
    const titleLower = title.toLowerCase();
    const messageLower = message.toLowerCase();
    const isCelebration = 
      (category as string) === "Champion" || 
      (category as string) === "Qualification" || 
      titleLower.includes("champion") || 
      titleLower.includes("victory") || 
      titleLower.includes("winner") || 
      titleLower.includes("qualified") || 
      titleLower.includes("congratulations") || 
      messageLower.includes("congratulations");

    if (isCelebration) {
      return {
        icon: <Crown className="h-4 w-4 text-amber-400 animate-pulse" />,
        colorClass: "text-amber-400 bg-amber-500/15 border-amber-500/25 shadow-sm shadow-amber-950/20",
        isCelebration: true
      };
    }

    switch (category as string) {
      case 'Registration':
        return {
          icon: <ClipboardList className="h-4 w-4" />,
          colorClass: "text-sky-400 bg-sky-500/5 border-sky-500/10",
        };
      case 'Check-in':
        return {
          icon: <UserCheck className="h-4 w-4" />,
          colorClass: "text-teal-400 bg-teal-500/5 border-teal-500/10",
        };
      case 'Tournament':
        return {
          icon: <Trophy className="h-4 w-4" />,
          colorClass: "text-amber-400 bg-amber-500/5 border-amber-500/10",
        };
      case 'Bracket':
        return {
          icon: <GitFork className="h-4 w-4" />,
          colorClass: "text-purple-400 bg-purple-500/5 border-purple-500/10",
        };
      case 'Match':
        return {
          icon: <Gamepad2 className="h-4 w-4" />,
          colorClass: "text-emerald-400 bg-emerald-500/5 border-emerald-500/10",
        };
      case 'Stage':
        return {
          icon: <Layers className="h-4 w-4" />,
          colorClass: "text-blue-400 bg-blue-500/5 border-blue-500/10",
        };
      case 'Result':
        return {
          icon: <Award className="h-4 w-4" />,
          colorClass: "text-indigo-400 bg-indigo-500/5 border-indigo-500/10",
        };
      case 'Qualification':
        return {
          icon: <Zap className="h-4 w-4" />,
          colorClass: "text-cyan-400 bg-cyan-500/5 border-cyan-500/10",
        };
      case 'Dispute':
        return {
          icon: <ShieldAlert className="h-4 w-4" />,
          colorClass: "text-rose-400 bg-rose-500/5 border-rose-500/10",
        };
      case 'Team':
        return {
          icon: <Users className="h-4 w-4" />,
          colorClass: "text-fuchsia-400 bg-fuchsia-500/5 border-fuchsia-500/10",
        };
      case 'System':
        return {
          icon: <Cpu className="h-4 w-4" />,
          colorClass: "text-slate-400 bg-slate-500/5 border-slate-500/10",
        };
      case 'Announcement':
      case 'Organizer':
        return {
          icon: <Megaphone className="h-4 w-4" />,
          colorClass: "text-orange-400 bg-orange-500/5 border-orange-500/10",
        };
      default:
        return {
          icon: <Bell className="h-4 w-4" />,
          colorClass: "text-indigo-400 bg-indigo-500/5 border-indigo-500/10",
        };
    }
  };

  const getPriorityBadge = () => {
    switch (priority) {
      case 'CRITICAL':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/25 animate-pulse uppercase tracking-wider font-mono">
            <AlertTriangle className="h-2.5 w-2.5" />
            Critical
          </span>
        );
      case 'HIGH':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/25 uppercase tracking-wider font-mono">
            High
          </span>
        );
      case 'LOW':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-400 border border-slate-700 uppercase tracking-wider font-mono">
            Low
          </span>
        );
      default:
        return null;
    }
  };

  const formatTimeStr = (isoString: string) => {
    try {
      const date = new Date(isoString);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / (1000 * 60));
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

      if (diffMins < 1) return "Just now";
      if (diffMins < 60) return `${diffMins}m ago`;
      if (diffHours < 24) return `${diffHours}h ago`;

      return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return "";
    }
  };

  const theme = getCategoryTheme();
  const [isExpanded, setIsExpanded] = React.useState(false);

  if ((notification as any).isGroup && (notification as any).subNotifications) {
    const subs = (notification as any).subNotifications as AppNotification[];
    return (
      <div 
        className={`rounded-2xl border transition-all duration-300 text-left overflow-hidden ${
          isExpanded 
            ? "bg-slate-900/60 border-slate-700/60 shadow-lg" 
            : "bg-slate-950/45 border-slate-800/80 hover:border-slate-700 hover:bg-slate-950/30 shadow-md"
        }`}
        id={`grouped-notif-card-${id}`}
      >
        {/* Accordion Header */}
        <div 
          className="p-5 flex items-center justify-between gap-4 cursor-pointer select-none"
          onClick={() => setIsExpanded(!isExpanded)}
        >
          <div className="flex items-start gap-4">
            <div className={`p-2.5 rounded-xl border shrink-0 ${theme.colorClass}`}>
              {theme.icon}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-sm font-black tracking-tight text-white">
                  {title}
                </h4>
                <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800/80 text-[10px] font-semibold text-slate-400 font-mono">
                  {category}
                </span>
                {getPriorityBadge()}
              </div>
              <p className="text-xs text-slate-400 mt-1">
                {message}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Mark All Read / Action Controls */}
            <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
              <button
                onClick={() => {
                  subs.forEach(sub => onMarkRead(sub.id));
                  onMarkRead(id);
                }}
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-emerald-500/10 text-slate-400 hover:text-emerald-400 border border-slate-800 transition text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                title="Mark all as read"
              >
                <Check className="h-3 w-3" />
                <span className="hidden sm:inline">Mark Group Read</span>
              </button>
              <button
                onClick={() => {
                  subs.forEach(sub => onDelete(sub.id));
                  onDelete(id);
                }}
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-500/10 text-slate-400 hover:text-rose-400 border border-slate-800 transition cursor-pointer"
                title="Dismiss Group"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
            {/* Chevron toggle */}
            <span className="text-xs text-slate-500 font-mono">
              {isExpanded ? "▲" : "▼"}
            </span>
          </div>
        </div>

        {/* Accordion Body */}
        {isExpanded && (
          <div className="px-5 pb-5 pt-1 border-t border-slate-900 bg-slate-950/80 space-y-3">
            <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest font-bold">Grouped Notifications</div>
            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
              {subs.map(sub => (
                <div 
                  key={sub.id} 
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest("button")) return;
                    if (onActionClick) {
                      onActionClick(sub.actionRoute || "", sub);
                    }
                  }}
                  className={`p-3.5 rounded-xl border flex items-start gap-3 text-left transition-all ${
                    onActionClick ? "cursor-pointer hover:border-indigo-500/40" : ""
                  } ${
                    sub.isRead || sub.readAt
                      ? "bg-slate-950/30 border-slate-900 text-slate-400"
                      : "bg-slate-900/60 border-slate-850 text-slate-200"
                  }`}
                >
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-200">{sub.title}</span>
                      <span className="text-[9px] font-mono text-slate-500 ml-auto">{formatTimeStr(sub.createdAt)}</span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">{sub.message}</p>
                    {sub.actionLabel && onActionClick && (
                      <div className="pt-1.5">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onActionClick(sub.actionRoute || "", sub);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 text-[10px] font-bold transition border border-indigo-500/20 cursor-pointer"
                        >
                          <span>{sub.actionLabel}</span>
                          <ArrowRight className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    {!(sub.isRead || sub.readAt) && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onMarkRead(sub.id);
                        }}
                        className="p-1 rounded bg-slate-950 hover:bg-emerald-500/10 text-slate-500 hover:text-emerald-400 border border-slate-850 cursor-pointer"
                      >
                        <Check className="h-3 w-3" />
                      </button>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(sub.id);
                      }}
                      className="p-1 rounded bg-slate-950 hover:bg-rose-500/10 text-slate-500 hover:text-rose-400 border border-slate-850 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.25 }}
      tabIndex={0}
      role="article"
      aria-label={`${category} notification: ${title}. ${message}`}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("button")) {
          return;
        }
        if (onActionClick) {
          onActionClick(actionRoute || "", notification);
        }
      }}
      className={`relative group rounded-2xl p-5 border transition-all duration-300 text-left focus:outline-none focus:ring-2 focus:ring-indigo-500/80 focus:ring-offset-2 focus:ring-offset-slate-950 ${
        onActionClick ? "cursor-pointer hover:border-indigo-500/40" : ""
      } ${
        actualRead 
          ? "bg-slate-950/25 border-slate-900/60 hover:bg-slate-950/35" 
          : theme.isCelebration
            ? "bg-gradient-to-r from-amber-950/20 via-slate-950/70 to-indigo-950/15 border-amber-500/35 shadow-lg shadow-amber-950/15 hover:border-amber-500/55"
            : priority === 'CRITICAL'
              ? "bg-rose-950/5 border-rose-500/30 shadow-md shadow-rose-950/5 hover:border-rose-500/50"
              : "bg-slate-950/55 border-slate-800/80 hover:border-slate-750 shadow-md hover:shadow-indigo-950/10 hover:shadow-lg"
      }`}
      id={`notif-card-${id}`}
    >
      {/* Dynamic Glow and Border indicators for Unread/Priorities */}
      {!actualRead && (
        <span className={`absolute top-4 left-4 h-2 w-2 rounded-full ring-4 ${
          theme.isCelebration 
            ? 'bg-amber-400 ring-amber-500/20' 
            : priority === 'CRITICAL' 
              ? 'bg-rose-500 ring-rose-500/20' 
              : 'bg-indigo-500 ring-indigo-500/20'
        }`} />
      )}

      <div className="flex items-start gap-4 pl-3.5">
        {/* Category Visual Circle */}
        <div className={`p-2.5 rounded-xl border shrink-0 ${theme.colorClass}`}>
          {theme.icon}
        </div>

        {/* Content Body */}
        <div className="flex-1 space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className={`text-sm font-bold tracking-tight ${actualRead ? "text-slate-300" : "text-white"}`}>
              {title}
            </h4>
            
            <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800/80 text-[10px] font-semibold text-slate-400 font-mono">
              {category}
            </span>

            {getPriorityBadge()}

            <span className="text-[10px] font-medium text-slate-500 ml-auto font-mono">
              {formatTimeStr(createdAt)}
            </span>
          </div>

          <p className={`text-xs sm:text-sm leading-relaxed ${actualRead ? "text-slate-400" : "text-slate-300"}`}>
            {message}
          </p>

          {/* BRACTRAC EXCLUSIVE: ESTIMATED NEXT MATCH DISPLAY */}
          {metadata && (metadata.nextRound || metadata.waitingFor) && (
            <div className="mt-4 p-4 rounded-xl bg-slate-950 border border-slate-850/80 relative overflow-hidden text-left shadow-inner">
              {/* Decorative mini orange/amber glow */}
              <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-full blur-xl pointer-events-none"></div>
              
              <div className="flex items-center gap-2 text-amber-400 font-bold text-xs uppercase tracking-wider mb-2 font-mono">
                <Sparkles className="h-3.5 w-3.5 text-amber-400 animate-pulse" />
                <span>Next Round Projection</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <span className="block text-[10px] text-slate-500 uppercase tracking-wide font-medium">Target Round</span>
                  <span className="font-bold text-slate-200">{metadata.nextRound || "Next Round"}</span>
                </div>
                
                {metadata.expectedOpponent ? (
                  <div>
                    <span className="block text-[10px] text-slate-500 uppercase tracking-wide font-medium">Projected Opponent</span>
                    <span className="font-bold text-emerald-400">{metadata.expectedOpponent}</span>
                  </div>
                ) : metadata.waitingFor ? (
                  <div>
                    <span className="block text-[10px] text-slate-500 uppercase tracking-wide font-medium">Waiting For</span>
                    <span className="font-semibold text-slate-400 italic">{metadata.waitingFor}</span>
                  </div>
                ) : null}

                {metadata.expectedStartTime && (
                  <div className="flex items-center gap-1.5 mt-1 sm:mt-0">
                    <Clock className="h-3.5 w-3.5 text-slate-500" />
                    <div>
                      <span className="block text-[10px] text-slate-500 uppercase tracking-wide font-medium">Est. Start Time</span>
                      <span className="font-bold text-slate-200">{metadata.expectedStartTime}</span>
                    </div>
                  </div>
                )}

                {metadata.station && (
                  <div className="flex items-center gap-1.5 mt-1 sm:mt-0">
                    <Tv className="h-3.5 w-3.5 text-slate-500" />
                    <div>
                      <span className="block text-[10px] text-slate-500 uppercase tracking-wide font-medium">Station / Court</span>
                      <span className="font-mono text-indigo-400 font-bold">{metadata.station}</span>
                    </div>
                  </div>
                )}
              </div>

              {metadata.expectedOpponent ? (
                <div className="mt-3 text-[10px] text-amber-400 italic font-medium font-sans">
                  We'll notify you automatically if this projections changes. Keep ready!
                </div>
              ) : metadata.estimatedOpponentAvailability ? (
                <div className="mt-3 text-[10px] text-slate-500 italic font-medium font-sans flex items-center gap-1">
                  <span>⏱️ Opponent match underway. Expected finish in</span>
                  <span className="text-amber-400 font-semibold">{metadata.estimatedOpponentAvailability}</span>
                </div>
              ) : null}
            </div>
          )}

          {/* CTA Smart Actions */}
          {actionLabel && onActionClick && (
            <div className="pt-3 flex">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onActionClick(actionRoute || "", notification);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shadow-lg shadow-indigo-950/20 group/btn cursor-pointer"
                id={`btn-action-${id}`}
              >
                <span>{actionLabel}</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover/btn:translate-x-1" />
              </button>
            </div>
          )}
        </div>

        {/* Action Controls Side Column (Visible on hover on desktop, always visible on touch) */}
        <div className="flex flex-col gap-1.5 shrink-0 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          {!actualRead && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onMarkRead(id);
              }}
              className="p-2 rounded-xl bg-slate-900/40 hover:bg-emerald-500/10 text-slate-400 hover:text-emerald-400 border border-slate-850 hover:border-emerald-500/20 transition cursor-pointer"
              title="Mark as Read"
              aria-label="Mark as Read"
              id={`btn-read-${id}`}
            >
              <Check className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete(id);
            }}
            className="p-2 rounded-xl bg-slate-900/40 hover:bg-rose-500/10 text-slate-400 hover:text-rose-400 border border-slate-850 hover:border-rose-500/20 transition cursor-pointer"
            title="Delete notification"
            aria-label="Delete notification"
            id={`btn-del-${id}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </motion.div>
  );
});
