/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from "react";
import { AppNotification, NotificationCategory } from "../notificationTypes";
import { NotificationCard } from "./NotificationCard";
import { buildPlayerJourney } from "../notificationTimeline";
import { 
  Bell, 
  CheckSquare, 
  Trash2, 
  Filter, 
  Layers, 
  Eye, 
  Calendar,
  Sparkles,
  Inbox,
  ClipboardList,
  CheckCircle,
  Clock,
  UserCheck,
  GitFork,
  Gamepad2,
  Award,
  TrendingUp,
  Zap,
  Trophy,
  Crown,
  ArrowRight
} from "lucide-react";

const getTimelineIcon = (iconName: string) => {
  switch (iconName) {
    case 'ClipboardList': return <ClipboardList className="h-4 w-4" />;
    case 'CheckCircle': return <CheckCircle className="h-4 w-4" />;
    case 'Clock': return <Clock className="h-4 w-4" />;
    case 'UserCheck': return <UserCheck className="h-4 w-4" />;
    case 'GitFork': return <GitFork className="h-4 w-4" />;
    case 'Gamepad2': return <Gamepad2 className="h-4 w-4" />;
    case 'Award': return <Award className="h-4 w-4" />;
    case 'TrendingUp': return <TrendingUp className="h-4 w-4" />;
    case 'Zap': return <Zap className="h-4 w-4" />;
    case 'Trophy': return <Trophy className="h-4 w-4" />;
    case 'Crown': return <Crown className="h-4 w-4" />;
    default: return <Sparkles className="h-4 w-4" />;
  }
};

function groupSimilarNotifications(notifs: AppNotification[]): AppNotification[] {
  // Group similar unread notifications for categories: 'Registration', 'Check-in', 'Dispute', 'Team'
  const groupableCategories = new Set<string>(['Registration', 'Check-in', 'Dispute', 'Team']);
  
  const unreadToGroup = notifs.filter(n => !n.isRead && !n.readAt);
  const others = notifs.filter(n => n.isRead || !!n.readAt);
  
  const groupedResult: AppNotification[] = [];
  const categoryBuckets: Record<string, AppNotification[]> = {};

  unreadToGroup.forEach(n => {
    if (!groupableCategories.has(n.category)) {
      groupedResult.push(n);
      return;
    }
    
    const bucketKey = n.category;
    if (!categoryBuckets[bucketKey]) {
      categoryBuckets[bucketKey] = [];
    }
    categoryBuckets[bucketKey].push(n);
  });

  // Process buckets
  Object.entries(categoryBuckets).forEach(([cat, items]) => {
    if (items.length <= 1) {
      groupedResult.push(...items);
      return;
    }

    // Sort items by date descending
    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const newestItem = items[0];
    const groupNotif: any = {
      id: `group-${cat}-${newestItem.id}`,
      title: `${items.length} New ${cat === 'Registration' ? 'Registrations' : cat === 'Check-in' ? 'Check-ins' : cat + 's'}`,
      message: `You have received ${items.length} unread updates regarding ${cat.toLowerCase()} activities. Click to expand and view details.`,
      category: cat,
      priority: items.some(item => item.priority === 'CRITICAL') ? 'CRITICAL' : items.some(item => item.priority === 'HIGH') ? 'HIGH' : 'NORMAL',
      createdAt: newestItem.createdAt,
      isRead: false,
      isGroup: true,
      subNotifications: items
    };

    groupedResult.push(groupNotif);
  });

  // Combine with read/other notifications
  const combined = [...groupedResult, ...others];

  // Re-sort: unread CRITICAL first, then newest first
  combined.sort((a, b) => {
    const aIsUnreadCritical = !a.isRead && !a.readAt && a.priority === 'CRITICAL';
    const bIsUnreadCritical = !b.isRead && !b.readAt && b.priority === 'CRITICAL';

    if (aIsUnreadCritical && !bIsUnreadCritical) return -1;
    if (!aIsUnreadCritical && bIsUnreadCritical) return 1;

    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  return combined;
}

interface NotificationCenterProps {
  notifications: AppNotification[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onDelete: (id: string) => void;
  onBulkDelete: (ids: string[]) => void;
  onActionClick?: (route: string, notification: AppNotification) => void;
  onClose?: () => void;
}

const NotificationSkeleton = () => (
  <div className="rounded-2xl p-5 border border-slate-900 bg-slate-950/40 space-y-3 animate-pulse">
    <div className="flex items-start gap-4">
      <div className="h-9 w-9 rounded-xl bg-slate-800 shrink-0" />
      <div className="flex-1 space-y-2">
        <div className="flex items-center gap-2">
          <div className="h-4 w-1/3 bg-slate-800 rounded" />
          <div className="h-3.5 w-16 bg-slate-800 rounded-md" />
          <div className="h-3.5 w-12 bg-slate-800 rounded ml-auto" />
        </div>
        <div className="h-3 w-5/6 bg-slate-800 rounded" />
        <div className="h-3 w-4/6 bg-slate-800 rounded" />
      </div>
    </div>
  </div>
);

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  notifications,
  onMarkRead,
  onMarkAllRead,
  onDelete,
  onBulkDelete,
  onActionClick,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<"feed" | "timeline">("feed");
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>("");
  const [isListLoading, setIsListLoading] = useState<boolean>(false);

  const uniqueTournaments = useMemo(() => {
    const tourneys: Record<string, string> = {};
    notifications.forEach(n => {
      const tId = n.relatedTournamentId || n.tournamentId;
      const tName = n.metadata?.tournamentName || "Tournament";
      if (tId) {
        tourneys[tId] = tName;
      }
    });
    return Object.entries(tourneys).map(([id, name]) => ({ id, name }));
  }, [notifications]);

  const [selectedCategory, setSelectedCategory] = useState<NotificationCategory | "All">("All");
  const [unreadOnly, setUnreadOnly] = useState<boolean>(false);
  const [visibleCount, setVisibleCount] = useState<number>(10);

  React.useEffect(() => {
    if (!selectedTournamentId && uniqueTournaments.length > 0) {
      setSelectedTournamentId(uniqueTournaments[0].id);
    }
  }, [uniqueTournaments, selectedTournamentId]);

  // Loading simulation on filter changes
  React.useEffect(() => {
    setIsListLoading(true);
    const timer = setTimeout(() => {
      setIsListLoading(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [selectedTournamentId, selectedCategory, unreadOnly, activeTab]);

  // ESC and Arrow Navigation Keyboard handler
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (onClose) {
          e.preventDefault();
          onClose();
        }
      }

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const cards = document.querySelectorAll('[id^="notif-card-"]');
        if (cards.length === 0) return;

        const activeEl = document.activeElement;
        let index = Array.from(cards).indexOf(activeEl as Element);

        if (e.key === "ArrowDown") {
          index = (index + 1) % cards.length;
        } else {
          index = (index - 1 + cards.length) % cards.length;
        }

        e.preventDefault();
        (cards[index] as HTMLElement).focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  // Available categories for filtering
  const categories: (NotificationCategory | "All")[] = [
    "All",
    "Registration",
    "Check-in",
    "Tournament",
    "Bracket",
    "Match",
    "Stage",
    "Result",
    "Qualification",
    "Dispute",
    "Team",
    "System",
    "Announcement"
  ];

  // Filter and sort notifications (newest first, CRITICAL priority floating to top if unread)
  const filteredNotifications = useMemo(() => {
    let result = [...notifications];

    // Filter by unread
    if (unreadOnly) {
      result = result.filter(n => !n.isRead && !n.readAt);
    }

    // Filter by category
    if (selectedCategory !== "All") {
      result = result.filter(n => n.category === selectedCategory);
    }

    // Sort by:
    // 1. Unread CRITICAL notifications first
    // 2. Then by date descending
    result.sort((a, b) => {
      const aIsUnreadCritical = !a.isRead && !a.readAt && a.priority === 'CRITICAL';
      const bIsUnreadCritical = !b.isRead && !b.readAt && b.priority === 'CRITICAL';

      if (aIsUnreadCritical && !bIsUnreadCritical) return -1;
      if (!aIsUnreadCritical && bIsUnreadCritical) return 1;

      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      return dateB - dateA;
    });

    return result;
  }, [notifications, selectedCategory, unreadOnly]);

  // Group similar notifications together (expandable accordions)
  const groupedSimilarList = useMemo(() => {
    return groupSimilarNotifications(filteredNotifications);
  }, [filteredNotifications]);

  // Group notifications chronologically
  const groupedNotifications = useMemo(() => {
    const today: AppNotification[] = [];
    const yesterday: AppNotification[] = [];
    const earlier: AppNotification[] = [];

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const yesterdayStart = todayStart - 24 * 60 * 60 * 1000;

    groupedSimilarList.slice(0, visibleCount).forEach(notif => {
      const notifTime = new Date(notif.createdAt).getTime();
      if (notifTime >= todayStart) {
        today.push(notif);
      } else if (notifTime >= yesterdayStart) {
        yesterday.push(notif);
      } else {
        earlier.push(notif);
      }
    });

    return { today, yesterday, earlier };
  }, [groupedSimilarList, visibleCount]);

  const totalUnreadCount = useMemo(() => {
    return notifications.filter(n => !n.isRead && !n.readAt).length;
  }, [notifications]);

  const handleBulkDeleteAction = () => {
    const idsToDelete = filteredNotifications.map(n => n.id);
    if (window.confirm(`Are you sure you want to delete all ${idsToDelete.length} matching notifications?`)) {
      onBulkDelete(idsToDelete);
    }
  };

  const journeySteps = useMemo(() => {
    return buildPlayerJourney(notifications, selectedTournamentId || undefined);
  }, [notifications, selectedTournamentId]);

  return (
    <div className="space-y-6 text-left" id="notification-center-dashboard">
      
      {/* Header Info Panel */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-900">
        <div>
          <h2 className="text-xl font-bold text-slate-100 tracking-tight flex items-center gap-2 font-sans">
            <Bell className="h-5 w-5 text-indigo-400" />
            BracTrac Notification Center
          </h2>
          <p className="text-xs text-slate-400 mt-1 font-sans leading-relaxed">
            Stay in sync with real-time tournament operations, bracket adjustments, and match confirmations.
          </p>
        </div>

        {/* Bulk Action Buttons (Only visible in feed tab) */}
        {activeTab === "feed" && (
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {totalUnreadCount > 0 && (
              <button
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600/10 hover:bg-indigo-600/20 border border-indigo-500/25 text-xs font-semibold text-indigo-400 rounded-xl transition cursor-pointer"
                id="btn-center-mark-all-read"
              >
                <CheckSquare className="h-3.5 w-3.5" />
                <span>Mark All as Read</span>
              </button>
            )}

            {filteredNotifications.length > 0 && (
              <button
                onClick={handleBulkDeleteAction}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-xs font-semibold text-rose-400 rounded-xl transition cursor-pointer"
                id="btn-center-bulk-delete"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Bulk Delete ({filteredNotifications.length})</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Tab Switcher */}
      <div className="flex border-b border-slate-900 gap-6">
        <button
          onClick={() => setActiveTab("feed")}
          className={`pb-3 text-sm font-bold transition-all relative cursor-pointer flex items-center gap-2 ${
            activeTab === "feed" ? "text-indigo-400 font-extrabold" : "text-slate-400 hover:text-slate-200"
          }`}
          id="btn-tab-inbox"
        >
          <span>Inbox Feed</span>
          {totalUnreadCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-indigo-600 text-white font-mono font-bold">
              {totalUnreadCount}
            </span>
          )}
          {activeTab === "feed" && (
            <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-indigo-500 rounded-full" />
          )}
        </button>

        <button
          onClick={() => setActiveTab("timeline")}
          className={`pb-3 text-sm font-bold transition-all relative cursor-pointer flex items-center gap-2 ${
            activeTab === "timeline" ? "text-indigo-400 font-extrabold" : "text-slate-400 hover:text-slate-200"
          }`}
          id="btn-tab-journey"
        >
          <Sparkles className="h-4 w-4 text-amber-400 animate-pulse shrink-0" />
          <span>My Journey Timeline</span>
          {activeTab === "timeline" && (
            <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-indigo-500 rounded-full" />
          )}
        </button>
      </div>

      {activeTab === "timeline" ? (
        <div className="space-y-6 bg-slate-950/25 border border-slate-900 rounded-3xl p-6 md:p-8" id="player-journey-timeline">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-900">
            <div>
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2 uppercase tracking-wide font-mono">
                <Sparkles className="h-4 w-4 text-amber-400 animate-pulse shrink-0" />
                Chronological Player Journey
              </h3>
              <p className="text-xs text-slate-400 mt-1 font-sans">
                Track your active status, historical milestones, and future projections for the tournament.
              </p>
            </div>

            {/* Tournament Selector Dropdown */}
            {uniqueTournaments.length > 0 && (
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs text-slate-500 font-mono">Select Tournament:</span>
                <select
                  value={selectedTournamentId}
                  onChange={(e) => setSelectedTournamentId(e.target.value)}
                  className="bg-slate-900 border border-slate-800 text-xs text-slate-300 rounded-xl px-3 py-1.5 focus:outline-none focus:border-indigo-500 cursor-pointer"
                >
                  {uniqueTournaments.map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Timeline Steps */}
          {journeySteps.length === 0 ? (
            <div className="text-center py-12 text-slate-500 text-xs">
              No milestones recorded for this tournament yet. Participate or simulate matches to build your journey.
            </div>
          ) : (
            <div className="relative pl-6 md:pl-8 border-l border-slate-850 space-y-6 mt-4 ml-3">
              {journeySteps.map((step) => {
                const isCompleted = step.status === 'completed';
                const isCurrent = step.status === 'current';
                const isUpcoming = step.status === 'upcoming';

                return (
                  <div key={step.id} className="relative group text-left">
                    {/* Timeline Indicator Dot */}
                    <span className={`absolute -left-[35px] md:-left-[43px] top-1 flex h-7 w-7 items-center justify-center rounded-full border text-[10px] font-bold transition-all duration-300 ${
                      isCompleted 
                        ? "bg-emerald-500/10 border-emerald-500 text-emerald-400 shadow-md shadow-emerald-950/30 ring-4 ring-emerald-500/5" 
                        : isCurrent 
                          ? "bg-indigo-600 border-indigo-500 text-white animate-pulse shadow-lg shadow-indigo-950/40 ring-4 ring-indigo-500/20" 
                          : "bg-slate-950 border-slate-900 text-slate-500"
                    }`}>
                      {getTimelineIcon(step.icon)}
                    </span>

                    {/* Step Content Card */}
                    <div className={`p-4 rounded-2xl border transition-all duration-300 ${
                      isCompleted 
                        ? "bg-slate-950/30 border-slate-900/40 text-slate-300 hover:border-slate-800" 
                        : isCurrent 
                          ? "bg-indigo-950/15 border-indigo-500/40 shadow-md text-slate-200" 
                          : "bg-slate-950/10 border-slate-950 text-slate-500"
                    }`}>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-xs font-extrabold ${isCurrent ? "text-indigo-400" : isCompleted ? "text-slate-200" : "text-slate-500"}`}>
                          {step.title}
                        </span>
                        
                        {isCompleted && (
                          <span className="px-1.5 py-0.2 bg-emerald-500/10 text-emerald-400 text-[8px] font-bold rounded font-mono uppercase tracking-wide">
                            Completed
                          </span>
                        )}
                        {isCurrent && (
                          <span className="px-1.5 py-0.2 bg-indigo-600 text-white text-[8px] font-black rounded font-mono uppercase tracking-wide animate-pulse">
                            Active Next
                          </span>
                        )}
                        {isUpcoming && (
                          <span className="px-1.5 py-0.2 bg-slate-900 text-slate-500 text-[8px] font-bold rounded font-mono uppercase tracking-wide">
                            Locked
                          </span>
                        )}

                        {step.timestamp && (
                          <span className="text-[10px] text-slate-500 font-mono ml-auto">
                            {new Date(step.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        )}
                      </div>

                      <p className={`text-xs mt-1.5 leading-relaxed font-sans ${isUpcoming ? "text-slate-500" : "text-slate-400"}`}>
                        {step.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Filter and Control Bar */}
          <div className="space-y-4 bg-slate-950/20 p-4 rounded-2xl border border-slate-900">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              
              {/* Quick toggle unread only */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setUnreadOnly(!unreadOnly)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border cursor-pointer ${
                    unreadOnly 
                      ? "bg-indigo-600 text-white border-indigo-500" 
                      : "bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200"
                  }`}
                  id="btn-toggle-unread"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Unread Only</span>
                  {totalUnreadCount > 0 && (
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${unreadOnly ? "bg-white text-indigo-600" : "bg-slate-800 text-indigo-400"}`}>
                      {totalUnreadCount}
                    </span>
                  )}
                </button>
              </div>

              <div className="text-xs text-slate-400 flex items-center gap-1.5 font-mono">
                <Filter className="h-3.5 w-3.5 text-slate-500" />
                <span>Category Filters:</span>
              </div>
            </div>

            {/* Horizontal Category Scroll */}
            <div className="flex gap-1.5 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
              {categories.map((cat) => {
                const count = cat === "All" 
                  ? notifications.length 
                  : notifications.filter(n => n.category === cat).length;
                const unreadCount = cat === "All"
                  ? totalUnreadCount
                  : notifications.filter(n => n.category === cat && !n.isRead && !n.readAt).length;

                const isSelected = selectedCategory === cat;
                if (count === 0 && cat !== "All") return null; // Only show active categories

                return (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 text-xs rounded-xl font-semibold transition cursor-pointer flex items-center gap-2 shrink-0 border ${
                      isSelected 
                        ? "bg-indigo-500/10 text-indigo-300 border-indigo-500/30 font-bold" 
                        : "bg-slate-900 text-slate-400 hover:text-slate-200 border-slate-850"
                    }`}
                    id={`filter-cat-${cat.toLowerCase()}`}
                  >
                    <span>{cat}</span>
                    {count > 0 && (
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                        isSelected 
                          ? "bg-indigo-600 text-white font-bold" 
                          : unreadCount > 0 
                            ? "bg-indigo-950 text-indigo-400 border border-indigo-500/25" 
                            : "bg-slate-950 text-slate-500"
                      }`}>
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main List Area */}
          {isListLoading ? (
            <div className="space-y-4">
              <NotificationSkeleton />
              <NotificationSkeleton />
              <NotificationSkeleton />
            </div>
          ) : groupedSimilarList.length === 0 ? (
            <div className="text-center py-20 bg-slate-950/25 border border-slate-900 rounded-3xl space-y-4" id="empty-state-card">
              <div className="p-4 rounded-full bg-slate-900 border border-slate-800 w-fit mx-auto text-emerald-400">
                <CheckCircle className="h-10 w-10 text-emerald-400 animate-pulse" />
              </div>
              <div className="space-y-1.5">
                <p className="text-base font-bold text-slate-200">You're all caught up.</p>
                <p className="text-xs text-slate-400 font-sans max-w-sm mx-auto leading-relaxed">
                  We'll let you know when something important happens.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-8">
              
              {/* Today Group */}
              {groupedNotifications.today.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-bold text-indigo-400 uppercase tracking-wider font-mono flex items-center gap-1.5 text-left">
                    <Calendar className="h-3.5 w-3.5" />
                    Today
                  </h3>
                  <div className="space-y-3">
                    {groupedNotifications.today.map(notif => (
                      <NotificationCard
                        key={notif.id}
                        notification={notif}
                        onMarkRead={onMarkRead}
                        onDelete={onDelete}
                        onActionClick={onActionClick}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Yesterday Group */}
              {groupedNotifications.yesterday.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono flex items-center gap-1.5 text-left">
                    <Calendar className="h-3.5 w-3.5" />
                    Yesterday
                  </h3>
                  <div className="space-y-3">
                    {groupedNotifications.yesterday.map(notif => (
                      <NotificationCard
                        key={notif.id}
                        notification={notif}
                        onMarkRead={onMarkRead}
                        onDelete={onDelete}
                        onActionClick={onActionClick}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Earlier Group */}
              {groupedNotifications.earlier.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider font-mono flex items-center gap-1.5 text-left">
                    <Calendar className="h-3.5 w-3.5" />
                    Earlier
                  </h3>
                  <div className="space-y-3">
                    {groupedNotifications.earlier.map(notif => (
                      <NotificationCard
                        key={notif.id}
                        notification={notif}
                        onMarkRead={onMarkRead}
                        onDelete={onDelete}
                        onActionClick={onActionClick}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Infinite Scroll / Load More Mock button */}
              {groupedSimilarList.length > visibleCount && (
                <div className="text-center pt-2">
                  <button
                    onClick={() => setVisibleCount(prev => prev + 10)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-850 border border-slate-800 text-xs font-bold text-slate-300 transition cursor-pointer"
                    id="btn-center-load-more"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>Load More Notifications</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
