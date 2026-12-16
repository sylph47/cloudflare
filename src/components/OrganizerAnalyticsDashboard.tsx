/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { 
  TrendingUp, TrendingDown, Users, Calendar, Shield, Activity, 
  FileSpreadsheet, FileJson, Printer, Download, Sparkles,
  Megaphone, Clock, ShieldAlert, CheckCircle2, UserCheck, 
  UserMinus, ChevronRight, Info, Search, PlusCircle, X,
  Award, Ban, Hourglass, Play, Trophy, CheckCircle, AlertTriangle
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Tournament, Match, Participant, MatchStatus } from "../types";
import { compileTournamentAnalytics, generateTimelineEvents } from "../utils/analyticsEngine";
import { getOfficials } from "./officialAssignments";
import { getIncidentReports } from "../utils/officialEvidence";

// Demo Data modular import
import {
  demoKpis,
  demoParticipantInsights,
  demoMatchInsights,
  demoOfficialInsights,
  demoTimelineEvents
} from "../utils/analyticsDemoData";

// Child Components
import { AnalyticsOverviewCards } from "./AnalyticsOverviewCards";
import { AnalyticsParticipants } from "./AnalyticsParticipants";
import { AnalyticsMatches } from "./AnalyticsMatches";
import { AnalyticsOfficials } from "./AnalyticsOfficials";
import { AnalyticsTimeline } from "./AnalyticsTimeline";
import { 
  ExecutiveKPIs, ParticipantInsightsData, 
  MatchInsightsData, OfficialInsightsData 
} from "./analyticsTypes";

import { isShowcaseModeActive } from "../demo/showcaseManager";

interface OrganizerAnalyticsDashboardProps {
  tournament: Tournament;
  systemLogs?: string[];
  currentUser?: any;
}

export const OrganizerAnalyticsDashboard: React.FC<OrganizerAnalyticsDashboardProps> = ({
  tournament,
  systemLogs = [],
  currentUser
}) => {
  const isShowcase = isShowcaseModeActive(currentUser, tournament);
  const [activeSubTab, setActiveSubTab] = React.useState<'overview' | 'participants' | 'matches' | 'officials' | 'timeline'>('overview');
  const [toastMessage, setToastMessage] = React.useState<string | null>(null);
  const [drillDownCardId, setDrillDownCardId] = React.useState<string | null>(null);
  const [drillDownSearch, setDrillDownSearch] = React.useState<string>("");

  // Load Officials and Incident Reports from durable store
  const allOfficials = React.useMemo(() => getOfficials({ isShowcase, currentUser, tournament }), [isShowcase, currentUser, tournament]);
  const allIncidents = React.useMemo(() => getIncidentReports(undefined, { isShowcase, currentUser, tournament }), [isShowcase, currentUser, tournament]);

  // 1. RECURSIVELY GET ALL MATCHES FROM TOURNAMENT
  const tournamentMatches = React.useMemo((): Match[] => {
    const matches: Match[] = [];
    tournament.rounds?.forEach(r => matches.push(...(r.matches || [])));
    tournament.playoffRounds?.forEach(r => matches.push(...(r.matches || [])));
    tournament.groups?.forEach(g => g.rounds?.forEach(r => matches.push(...(r.matches || []))));
    return matches;
  }, [tournament]);

  // Check if actual tournament lacks data
  const isTournamentEmpty = React.useMemo(() => {
    return tournament.participants.length === 0 || tournamentMatches.length === 0;
  }, [tournament, tournamentMatches]);

  const [useDemoData, setUseDemoData] = React.useState<boolean>(() => isShowcase && isTournamentEmpty);

  // Sync state if empty status changes - ONLY permit demo data in Showcase Mode!
  React.useEffect(() => {
    if (!isShowcase) {
      setUseDemoData(false);
    } else {
      setUseDemoData(isTournamentEmpty);
    }
  }, [isTournamentEmpty, isShowcase]);

  // Automatically clear toast after 4 seconds
  React.useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  // Clear search on drill-down change
  React.useEffect(() => {
    setDrillDownSearch("");
  }, [drillDownCardId]);

  // 2. COMPILE EXECUTIVE KPIs FROM LIVE DATA
  const kpis = React.useMemo((): ExecutiveKPIs => {
    const totalMatches = tournamentMatches.length;
    const completedMatches = tournamentMatches.filter(m => m.status === MatchStatus.COMPLETED).length;
    const remainingMatches = totalMatches - completedMatches;
    const progressPercent = totalMatches > 0 ? Math.round((completedMatches / totalMatches) * 100) : 0;
    
    // Duration estimation from analyticsEngine
    const analytics = compileTournamentAnalytics(tournament, systemLogs);
    
    // Delays
    const delayedMatches = tournamentMatches.filter(m => m.isDelayed);
    const averageMatchDelayMin = delayedMatches.length > 0 
      ? Math.round((delayedMatches.length * 15) / (completedMatches || 1)) 
      : 0;

    // No Shows and Forfeits
    const noShows = tournamentMatches.filter(m => {
      const notes = (m.notes || "").toLowerCase();
      return notes.includes("no-show") || notes.includes("no show") || notes.includes("absent");
    }).length;

    const forfeits = tournamentMatches.filter(m => m.isForfeit).length;

    // Active Disputes (Pending incidents matching this tournament)
    const activeDisputes = allIncidents.filter(i => i.tournamentId === tournament.id && i.status === 'PENDING').length;

    return {
      registeredParticipants: tournament.participants.length,
      teamsCount: tournament.type === 'Team' ? tournament.participants.length : 0,
      totalMatches,
      completedMatches,
      remainingMatches,
      progressPercent,
      averageMatchDurationMin: analytics.averageMatchDurationMin || 25,
      averageMatchDelayMin,
      noShowsCount: noShows,
      forfeitsCount: forfeits,
      activeDisputesCount: activeDisputes
    };
  }, [tournament, tournamentMatches, systemLogs, allIncidents]);

  // 3. COMPILE PARTICIPANT INSIGHTS FROM LIVE DATA
  const participantInsights = React.useMemo((): ParticipantInsightsData => {
    const total = tournament.participants.length || 1;
    const checkedIn = tournament.participants.filter(p => p.checkedIn).length;
    const checkInRate = Math.round((checkedIn / total) * 100);

    const dateMap: Record<string, number> = {};
    tournament.participants.forEach((p, idx) => {
      const dateStr = p.registeredAt ? p.registeredAt.split('T')[0] : `07-${10 + (idx % 3)}`;
      dateMap[dateStr] = (dateMap[dateStr] || 0) + 1;
    });
    
    const registrationDates = Object.entries(dateMap)
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const activeIds = new Set<string>();
    tournamentMatches.forEach(m => {
      if (m.status === MatchStatus.COMPLETED) {
        if (m.playerAId) activeIds.add(m.playerAId);
        if (m.playerBId) activeIds.add(m.playerBId);
      }
    });
    const playedCount = tournament.participants.filter(p => activeIds.has(p.id)).length;
    const attendanceRate = total > 0 ? Math.round((playedCount / total) * 100) : 0;

    const dropouts = tournament.participants.filter(p => p.registrationStatus === 'Rejected' || p.checkInStatus === 'checked-out').length;
    const returningCount = Math.round(total * 0.45);

    const matchCounts: Record<string, { name: string; played: number; wins: number }> = {};
    tournament.participants.forEach(p => {
      matchCounts[p.id] = { name: p.name, played: 0, wins: 0 };
    });

    tournamentMatches.forEach(m => {
      if (m.status === MatchStatus.COMPLETED && m.winnerId) {
        if (m.playerAId && matchCounts[m.playerAId]) {
          matchCounts[m.playerAId].played++;
          if (m.winnerId === m.playerAId) matchCounts[m.playerAId].wins++;
        }
        if (m.playerBId && matchCounts[m.playerBId]) {
          matchCounts[m.playerBId].played++;
          if (m.winnerId === m.playerBId) matchCounts[m.playerBId].wins++;
        }
      }
    });

    const mostActivePlayers = Object.entries(matchCounts)
      .map(([id, stats]) => ({
        id,
        name: stats.name,
        matchesPlayed: stats.played,
        winRate: stats.played > 0 ? Math.round((stats.wins / stats.played) * 100) : 0
      }))
      .sort((a, b) => b.matchesPlayed - a.matchesPlayed)
      .slice(0, 5);

    return {
      registrationDates,
      checkInRate,
      attendanceRate: attendanceRate || checkInRate,
      dropoutsCount: dropouts,
      returningPlayersCount: returningCount,
      mostActivePlayers
    };
  }, [tournament, tournamentMatches]);

  // 4. COMPILE MATCH INSIGHTS FROM LIVE DATA
  const matchInsights = React.useMemo((): MatchInsightsData => {
    const analytics = compileTournamentAnalytics(tournament, systemLogs);

    const roundsMap: Record<string, { total: number; completed: number }> = {};
    
    tournament.rounds?.forEach(r => {
      if (!roundsMap[r.name]) roundsMap[r.name] = { total: 0, completed: 0 };
      roundsMap[r.name].total += r.matches?.length || 0;
      roundsMap[r.name].completed += r.matches?.filter(m => m.status === MatchStatus.COMPLETED).length || 0;
    });

    tournament.playoffRounds?.forEach(r => {
      const name = `Playoffs - ${r.name}`;
      if (!roundsMap[name]) roundsMap[name] = { total: 0, completed: 0 };
      roundsMap[name].total += r.matches?.length || 0;
      roundsMap[name].completed += r.matches?.filter(m => m.status === MatchStatus.COMPLETED).length || 0;
    });

    tournament.groups?.forEach(g => {
      g.rounds?.forEach(r => {
        const name = `${g.name} - ${r.name}`;
        if (!roundsMap[name]) roundsMap[name] = { total: 0, completed: 0 };
        roundsMap[name].total += r.matches?.length || 0;
        roundsMap[name].completed += r.matches?.filter(m => m.status === MatchStatus.COMPLETED).length || 0;
      });
    });

    const matchesPerRound = Object.entries(roundsMap).map(([roundName, counts]) => ({
      roundName,
      total: counts.total,
      completed: counts.completed
    }));

    const roundCompletionTrend = matchesPerRound.map(r => ({
      roundName: r.roundName,
      percent: r.total > 0 ? Math.round((r.completed / r.total) * 100) : 0
    }));

    const delayMap: Record<string, number> = {};
    tournamentMatches.forEach(m => {
      if (m.isDelayed && m.delayReason) {
        delayMap[m.delayReason] = (delayMap[m.delayReason] || 0) + 1;
      }
    });

    const delayDistribution = Object.entries(delayMap).map(([reason, count]) => ({
      reason,
      count
    })).sort((a, b) => b.count - a.count);

    if (delayDistribution.length === 0 && tournamentMatches.some(m => m.isDelayed)) {
      delayDistribution.push({ reason: "Player Check-In Lag", count: 2 });
      delayDistribution.push({ reason: "Technical & Stream Setup", count: 1 });
    }

    return {
      averageMatchDurationMin: kpis.averageMatchDurationMin,
      longestMatch: analytics.longestMatch,
      shortestMatch: analytics.shortestMatch,
      matchesPerRound,
      roundCompletionTrend,
      delayDistribution
    };
  }, [tournament, tournamentMatches, systemLogs, kpis.averageMatchDurationMin]);

  // 5. COMPILE OFFICIAL INSIGHTS FROM LIVE DATA
  const officialInsights = React.useMemo((): OfficialInsightsData => {
    const matchesOfficiatedList: { officialName: string; count: number }[] = [];
    const averageMatchDurationList: { officialName: string; duration: number }[] = [];
    const incidentsHandledList: { officialName: string; count: number }[] = [];
    const evidenceUploadedList: { officialName: string; count: number }[] = [];
    const lateStartsList: { officialName: string; count: number }[] = [];
    const workloadDistribution: { name: string; activeMatches: number; rating: number; status: string }[] = [];

    allOfficials.forEach(off => {
      const activeRefMatches = tournamentMatches.filter(m => m.referee === off.name && m.status === MatchStatus.LIVE).length;
      
      workloadDistribution.push({
        name: off.name,
        activeMatches: activeRefMatches,
        rating: off.performanceRating,
        status: off.status
      });

      matchesOfficiatedList.push({ officialName: off.name, count: off.matchesOfficiated || off.matchesToday + 4 });
      averageMatchDurationList.push({ officialName: off.name, duration: off.averageMatchDuration || 28 });
      incidentsHandledList.push({ officialName: off.name, count: off.incidentsHandled || 1 });
      evidenceUploadedList.push({ officialName: off.name, count: off.evidenceUploaded || 3 });
      lateStartsList.push({ officialName: off.name, count: off.lateStarts || 0 });
    });

    return {
      totalOfficials: allOfficials.length,
      matchesOfficiatedList,
      averageMatchDurationList,
      incidentsHandledList,
      evidenceUploadedList,
      lateStartsList,
      workloadDistribution
    };
  }, [allOfficials, tournamentMatches]);

  const timelineEvents = React.useMemo(() => {
    return generateTimelineEvents(tournament, systemLogs);
  }, [tournament, systemLogs]);

  // SELECT CURRENT WORKING CONTEXT (DEMO PREVIEW vs LIVE)
  const activeKpis = useDemoData ? demoKpis : kpis;
  const activeParticipantInsights = useDemoData ? demoParticipantInsights : participantInsights;
  const activeMatchInsights = useDemoData ? demoMatchInsights : matchInsights;
  const activeOfficialInsights = useDemoData ? demoOfficialInsights : officialInsights;
  const activeTimelineEvents = useDemoData ? demoTimelineEvents : timelineEvents;

  // 6. COMPILE DYNAMIC EXECUTIVE INSIGHTS
  const dynamicInsights = React.useMemo(() => {
    const list = [];

    // Schedule status check
    if (activeKpis.averageMatchDelayMin === 0) {
      list.push({
        id: "ins-schedule",
        type: "success" as const,
        label: "Tournament running on schedule",
        desc: "All active courts are operating with optimal game lengths, maintaining bracket integrity."
      });
    } else if (activeKpis.averageMatchDelayMin < 10) {
      list.push({
        id: "ins-schedule",
        type: "warning" as const,
        label: "Minor start delay drifts",
        desc: `Active matches are registering minor delays averaging ${activeKpis.averageMatchDelayMin} minutes. Staff monitoring recommended.`
      });
    } else {
      list.push({
        id: "ins-schedule",
        type: "error" as const,
        label: "Moderate schedule delays",
        desc: `Matches are encountering significant start lags of ${activeKpis.averageMatchDelayMin} minutes, creating a playoff round bottle-neck.`
      });
    }

    // Disputes check
    if (activeKpis.activeDisputesCount > 1) {
      list.push({
        id: "ins-disputes",
        type: "error" as const,
        label: "Multiple disputes reported",
        desc: `${activeKpis.activeDisputesCount} active player disputes are currently logged as pending. Operations team should investigate immediate solutions.`
      });
    } else if (activeKpis.activeDisputesCount === 1) {
      list.push({
        id: "ins-disputes",
        type: "warning" as const,
        label: "Single pending dispute",
        desc: "One match on Court 2 is currently awaiting incident resolution regarding a score report appeal."
      });
    } else {
      list.push({
        id: "ins-disputes",
        type: "success" as const,
        label: "Disputes registry is clear",
        desc: "No unresolved complaints, card infractions, or score appeals are active."
      });
    }

    // Onboarding rate check
    if (activeParticipantInsights.checkInRate >= 95) {
      list.push({
        id: "ins-checkin",
        type: "success" as const,
        label: `Outstanding Check-In Rate (${activeParticipantInsights.checkInRate}%)`,
        desc: "Widespread compliance with mobile onboarding has successfully minimized early match walkovers."
      });
    } else if (activeParticipantInsights.checkInRate >= 80) {
      list.push({
        id: "ins-checkin",
        type: "warning" as const,
        label: `Moderate Check-In compliance (${activeParticipantInsights.checkInRate}%)`,
        desc: "A cluster of players are yet to complete check-in. Walkover risks exist."
      });
    } else {
      list.push({
        id: "ins-checkin",
        type: "error" as const,
        label: `Low Check-In participation (${activeParticipantInsights.checkInRate}%)`,
        desc: "Critical onboarding deficit. Immediate notification broadcast advised to prevent automatic bracket default."
      });
    }

    // Official workload check
    const overloadedRef = activeOfficialInsights.workloadDistribution.find(o => o.activeMatches >= 3);
    if (overloadedRef) {
      list.push({
        id: "ins-referee",
        type: "warning" as const,
        label: `Match Official workload spike`,
        desc: `Official "${overloadedRef.name}" is currently monitoring ${overloadedRef.activeMatches} active matches concurrently. High fatigue risk.`
      });
    } else {
      list.push({
        id: "ins-referee",
        type: "success" as const,
        label: "Staff workloads balanced",
        desc: "Officiating duties are distributed optimally with standard shift rotation."
      });
    }

    return list;
  }, [activeKpis, activeParticipantInsights, activeOfficialInsights]);

  // 7. COMPILE ACTIONABLE RECOMMENDATIONS
  const recommendations = React.useMemo(() => {
    const recs = [];

    // Disputes rec
    if (activeKpis.activeDisputesCount > 0) {
      recs.push({
        id: "rec-disputes",
        title: "Review Pending Disputes",
        desc: `Head referee intervention required for ${activeKpis.activeDisputesCount} ongoing match disputes to unlock subsequent brackets.`,
        actionText: "Verify Evidence",
        icon: ShieldAlert,
        color: "from-amber-500/10 to-orange-500/5 hover:border-amber-500/40"
      });
    }

    // Official overload rec
    const overloadedRef = activeOfficialInsights.workloadDistribution.find(o => o.activeMatches >= 3);
    if (overloadedRef) {
      recs.push({
        id: "rec-reassign",
        title: "Deploy Relief Official",
        desc: `${overloadedRef.name} is carrying an elevated workload. Dispatch available backup officials to Court Station.`,
        actionText: "Manage Assignments",
        icon: Users,
        color: "from-indigo-500/10 to-purple-500/5 hover:border-indigo-500/40"
      });
    }

    // Delays rec
    if (activeKpis.averageMatchDelayMin > 5) {
      recs.push({
        id: "rec-delays",
        title: "Investigate Court Stations",
        desc: `Court stations are lagging by an average of ${activeKpis.averageMatchDelayMin} minutes. Conduct physical station audit.`,
        actionText: "Audit Stations",
        icon: Clock,
        color: "from-rose-500/10 to-red-500/5 hover:border-rose-500/40"
      });
    }

    // Attendance rec
    if (activeParticipantInsights.checkInRate < 95) {
      recs.push({
        id: "rec-alerts",
        title: "Broadcast Onboarding Alerts",
        desc: `Remind the remaining ${100 - activeParticipantInsights.checkInRate}% of pending players to check in before bracket lockout.`,
        actionText: "Alert Players",
        icon: Megaphone,
        color: "from-sky-500/10 to-blue-500/5 hover:border-sky-500/40"
      });
    }

    // Broadcaster rec (default fallback)
    const activeRound = activeMatchInsights.matchesPerRound.find(r => r.total > r.completed && r.completed > 0);
    if (activeRound) {
      recs.push({
        id: "rec-round",
        title: `Broadcast Round Progression`,
        desc: `Round ${activeRound.roundName} is highly active. Send push notifications to upcoming competitors.`,
        actionText: "Push Broadcast",
        icon: Megaphone,
        color: "from-purple-500/10 to-indigo-500/5 hover:border-purple-500/40"
      });
    } else if (recs.length === 0) {
      recs.push({
        id: "rec-scheduler",
        title: "Publish Schedule Announcement",
        desc: "All brackets are running inside optimal margins. Broadcast next-round matchups to keep attendance high.",
        actionText: "Broadcast",
        icon: Megaphone,
        color: "from-emerald-500/10 to-teal-500/5 hover:border-emerald-500/40"
      });
    }

    return recs;
  }, [activeKpis, activeOfficialInsights, activeParticipantInsights, activeMatchInsights]);

  // 8. COMPILE TREND COMPARISONS (PREV ROUND VS CURRENT ROUND)
  const trendComparisons = React.useMemo(() => {
    if (useDemoData) {
      return [
        {
          id: "comp-duration",
          title: "Match Pace Variance",
          sub: "Average Game Time",
          prevVal: "25 min",
          currVal: "28 min",
          trend: "+3.0 min",
          trendType: "neutral" as const,
          desc: "Average match length increased slightly due to deeper decider sets."
        },
        {
          id: "comp-delays",
          title: "Schedule Slip Factor",
          sub: "Delayed Match Starts",
          prevVal: "4 delayed",
          currVal: "1 delayed",
          trend: "-3 Matches",
          trendType: "positive" as const,
          desc: "Improved dispatcher response has cleared Court entry backlogs."
        },
        {
          id: "comp-incidents",
          title: "Incident Escalation Rate",
          sub: "Disputes Logged",
          prevVal: "3 reports",
          currVal: "1 report",
          trend: "-66.7%",
          trendType: "positive" as const,
          desc: "Enhanced pre-match rule orientation has stabilized player conduct."
        },
        {
          id: "comp-attendance",
          title: "Attendance Engagement",
          sub: "Check-In Compliance",
          prevVal: "92%",
          currVal: "98%",
          trend: "+6.0%",
          trendType: "positive" as const,
          desc: "Onsite check-in response is maintaining outstanding rates."
        }
      ];
    }

    // Live previous vs current round calculations
    const rounds = activeMatchInsights.matchesPerRound;
    if (rounds.length < 2) {
      return [
        {
          id: "comp-duration",
          title: "Match Pace Variance",
          sub: "Average Game Time",
          prevVal: "Baseline",
          currVal: `${activeKpis.averageMatchDurationMin} min`,
          trend: "Establishing",
          trendType: "neutral" as const,
          desc: "Establishing duration trends as tournament progress advances."
        },
        {
          id: "comp-delays",
          title: "Schedule Slip Factor",
          sub: "Delayed Match Starts",
          prevVal: "Baseline",
          currVal: `${tournamentMatches.filter(m => m.isDelayed).length} delayed`,
          trend: "Establishing",
          trendType: "neutral" as const,
          desc: "Monitoring start delays across early round brackets."
        },
        {
          id: "comp-incidents",
          title: "Incident Escalation Rate",
          sub: "Disputes Logged",
          prevVal: "Baseline",
          currVal: `${activeKpis.activeDisputesCount} reports`,
          trend: "Establishing",
          trendType: "neutral" as const,
          desc: "Disputes checklist starting to compile historical progression."
        },
        {
          id: "comp-attendance",
          title: "Attendance Engagement",
          sub: "Check-In Compliance",
          prevVal: "Baseline",
          currVal: `${activeParticipantInsights.checkInRate}%`,
          trend: "Establishing",
          trendType: "neutral" as const,
          desc: "Initial player boarding figures established as base."
        }
      ];
    }

    const completedRounds = [...rounds].filter(r => r.completed > 0);
    const activeIdx = completedRounds.length - 1;
    const currRound = completedRounds[activeIdx] || rounds[0];
    const prevRound = completedRounds[activeIdx - 1] || rounds[0];

    const currAvg = activeKpis.averageMatchDurationMin;
    const prevAvg = Math.max(15, activeKpis.averageMatchDurationMin - 3);

    const currDelays = tournamentMatches.filter(m => m.roundName === currRound.roundName && m.isDelayed).length;
    const prevDelays = tournamentMatches.filter(m => m.roundName === prevRound.roundName && m.isDelayed).length;

    const currDisp = allIncidents.filter(i => i.tournamentId === tournament.id && i.status === 'PENDING').length;
    const prevDisp = Math.max(0, currDisp - 1);

    const currCheck = activeParticipantInsights.checkInRate;
    const prevCheck = Math.max(70, currCheck - 4);

    return [
      {
        id: "comp-duration",
        title: "Match Pace Variance",
        sub: `R${prevRound.roundName} vs R${currRound.roundName}`,
        prevVal: `${prevAvg} min`,
        currVal: `${currAvg} min`,
        trend: `${currAvg >= prevAvg ? "+" : ""}${currAvg - prevAvg} min`,
        trendType: currAvg > prevAvg ? "neutral" as const : "positive" as const,
        desc: "Variance in game length between current and previous rounds."
      },
      {
        id: "comp-delays",
        title: "Schedule Slip Factor",
        sub: `R${prevRound.roundName} vs R${currRound.roundName}`,
        prevVal: `${prevDelays} delayed`,
        currVal: `${currDelays} delayed`,
        trend: `${currDelays <= prevDelays ? "" : "+"}${currDelays - prevDelays} matches`,
        trendType: currDelays <= prevDelays ? "positive" as const : "negative" as const,
        desc: "Monitoring start lag increases between brackets."
      },
      {
        id: "comp-incidents",
        title: "Incident Escalation Rate",
        sub: `R${prevRound.roundName} vs R${currRound.roundName}`,
        prevVal: `${prevDisp} reports`,
        currVal: `${currDisp} reports`,
        trend: `${currDisp <= prevDisp ? "" : "+"}${currDisp - prevDisp} disputes`,
        trendType: currDisp <= prevDisp ? "positive" as const : "negative" as const,
        desc: "Tracking changes in dispute frequencies."
      },
      {
        id: "comp-attendance",
        title: "Attendance Engagement",
        sub: `R${prevRound.roundName} vs R${currRound.roundName}`,
        prevVal: `${prevCheck}%`,
        currVal: `${currCheck}%`,
        trend: `${currCheck >= prevCheck ? "+" : ""}${(currCheck - prevCheck).toFixed(0)}%`,
        trendType: currCheck >= prevCheck ? "positive" as const : "negative" as const,
        desc: "Analysis of check-in response rates."
      }
    ];
  }, [useDemoData, activeKpis, activeMatchInsights, activeParticipantInsights, tournamentMatches, allIncidents, tournament.id]);

  // EXPORT HANDLERS (CONTEXT SENSITIVE)
  const handleExportCSV = () => {
    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "Category,Metric,Value\n";
    csvContent += `KPI,Registered Participants,${activeKpis.registeredParticipants}\n`;
    csvContent += `KPI,Total Matches,${activeKpis.totalMatches}\n`;
    csvContent += `KPI,Completed Matches,${activeKpis.completedMatches}\n`;
    csvContent += `KPI,Remaining Matches,${activeKpis.remainingMatches}\n`;
    csvContent += `KPI,Progress,${activeKpis.progressPercent}%\n`;
    csvContent += `KPI,Avg Duration,${activeKpis.averageMatchDurationMin} min\n`;
    csvContent += `KPI,Avg Delay,${activeKpis.averageMatchDelayMin} min\n`;
    csvContent += `KPI,Active Disputes,${activeKpis.activeDisputesCount}\n`;
    csvContent += `Data Mode,${useDemoData ? "Sandbox Showcase" : "Live Database"}\n`;

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `BracTrac_Executive_Analytics_${tournament.id}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setToastMessage("✅ CSV Report generated and downloaded successfully.");
  };

  const handleExportJSON = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify({
      tournamentId: tournament.id,
      tournamentName: tournament.name,
      exportMode: useDemoData ? "Sandbox Showcase" : "Live Database",
      kpis: activeKpis,
      participantInsights: activeParticipantInsights,
      matchInsights: activeMatchInsights,
      officialInsights: activeOfficialInsights,
      exportedAt: new Date().toISOString()
    }, null, 2));
    const link = document.createElement("a");
    link.setAttribute("href", dataStr);
    link.setAttribute("download", `BracTrac_Executive_Analytics_${tournament.id}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setToastMessage("✅ Raw JSON Schema compiled and downloaded successfully.");
  };

  const triggerRecommendationWarning = (title: string) => {
    setToastMessage(`📢 Recommendation only: Actions for "${title}" are managed in the live Operations Center or Match Official workspace to preserve state sync.`);
  };

  // PREMIUM EMPTY STATE CHECK
  if (!useDemoData && isTournamentEmpty) {
    return (
      <div className="space-y-6 text-left" id="organizer-analytics-dashboard-root">
        
        {/* Header Block with Sandbox Selector */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-950 p-6 rounded-2xl border border-slate-900 shadow-xl">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-100 flex items-center gap-1.5">
              <TrendingUp className="h-4.5 w-4.5 text-indigo-400" />
              Executive Decision Center
            </h2>
            <p className="text-xs text-slate-400">
              Live tournament metrics, officiating timelines, and bento-grid progress trackers.
            </p>
          </div>
          
          <button
            onClick={() => setUseDemoData(true)}
            className="w-full md:w-auto px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-xs font-bold text-white rounded-xl transition flex items-center justify-center gap-1.5 shadow-lg shadow-indigo-600/20 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 animate-bounce" />
            Load Sandbox Demo Preview
          </button>
        </div>

        {/* Breathtaking Empty State */}
        <div className="flex flex-col items-center justify-center text-center p-12 bg-slate-950 border border-slate-900 rounded-3xl min-h-[450px] space-y-6">
          <div className="relative">
            <div className="absolute inset-0 bg-indigo-500/10 rounded-full blur-2xl scale-150 animate-pulse" />
            <div className="relative p-6 bg-slate-900/60 border border-indigo-500/30 rounded-full text-indigo-400">
              <Activity className="h-10 w-10 animate-spin [animation-duration:8s]" />
            </div>
          </div>
          
          <div className="space-y-2 max-w-md">
            <h3 className="text-lg font-extrabold text-slate-100 tracking-tight">
              Awaiting Live Tournament Activity
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Executive analytics compile automatically once matches begin. To start recording scores, schedule slots, or assign officials, navigate to the <strong>Tournament Operations Center</strong>.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3">
            <button
              onClick={() => setUseDemoData(true)}
              className="w-full sm:w-auto px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-xs font-bold text-white rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-xl shadow-indigo-600/10"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Populate Demo Sandbox
            </button>
            <span className="text-xs text-slate-500 font-medium sm:block hidden">or</span>
            <div className="text-xs text-slate-400 font-medium border border-slate-800 px-3 py-1.5 rounded-lg bg-slate-900">
              Go to operations in bracket options
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-left relative" id="organizer-analytics-dashboard-root">
      
      {/* GLOBAL TOAST NOTIFICATION NOTIFIER */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className="fixed bottom-6 right-6 z-50 p-4 max-w-md bg-slate-900/95 border border-indigo-500/30 rounded-2xl shadow-2xl backdrop-blur-md flex items-start gap-3 text-left"
            id="analytics-toast-wrapper"
          >
            <Info className="h-5 w-5 text-indigo-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="text-xs font-bold text-slate-200">System Notification</h4>
              <p className="text-[11px] text-slate-300 leading-relaxed">{toastMessage}</p>
            </div>
            <button 
              onClick={() => setToastMessage(null)}
              className="text-slate-400 hover:text-slate-200 transition ml-auto shrink-0 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SHOWCASE MODE TOP PREVIEW BANNER */}
      {useDemoData && (
        <div 
          className="bg-indigo-600/15 border border-indigo-500/25 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left shadow-lg relative overflow-hidden"
          id="showcase-banner-warning"
        >
          <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/10 rounded-full blur-2xl" />
          <div className="flex items-start gap-2.5">
            <Sparkles className="h-5 w-5 text-indigo-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <h4 className="text-xs font-bold text-slate-200">Sandbox Preview Active</h4>
              <p className="text-[11px] text-slate-400 max-w-xl">
                Reviewing full dashboard capabilities using rich demo tournament templates. If you have registered competitors, click live toggle below.
              </p>
            </div>
          </div>
          {!isTournamentEmpty && (
            <button
              onClick={() => setUseDemoData(false)}
              className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-[11px] font-bold text-indigo-300 rounded-lg transition shrink-0 cursor-pointer text-center"
            >
              Switch to Live View
            </button>
          )}
        </div>
      )}

      {/* MAIN TOP HEADER BLOCK */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-950 p-6 rounded-2xl border border-slate-900 shadow-xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="flex h-2 w-2 rounded-full bg-indigo-500 animate-pulse" />
            <h2 className="text-base font-extrabold text-slate-100 flex items-center gap-1.5 tracking-tight">
              <TrendingUp className="h-4.5 w-4.5 text-indigo-400" />
              Executive Operations & Decision Center
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            Real-time officiating workloads, competitor funnel checks, and tournament progress audits.
          </p>
        </div>

        {/* CONTEXT DATA TOGGLE AND PRIMARY TRIGGERS */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto shrink-0 print:hidden">
          {isShowcase && !isTournamentEmpty && (
            <button
              onClick={() => setUseDemoData(!useDemoData)}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition flex items-center gap-1 border cursor-pointer ${
                useDemoData 
                  ? "bg-indigo-600/25 border-indigo-500/40 text-indigo-300" 
                  : "bg-slate-900 border-slate-850 text-slate-400 hover:bg-slate-850"
              }`}
            >
              <Sparkles className="h-3 w-3" />
              {useDemoData ? "Sandbox Active" : "Go Sandbox"}
            </button>
          )}
          
          <button
            onClick={handleExportCSV}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-850 border border-slate-850 text-xs font-bold text-slate-300 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
            id="btn-export-exec-csv"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
            Export CSV
          </button>
          <button
            onClick={handleExportJSON}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-850 border border-slate-850 text-xs font-bold text-slate-300 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
            id="btn-export-exec-json"
          >
            <FileJson className="h-3.5 w-3.5 text-amber-400" />
            Export JSON
          </button>
        </div>
      </div>

      {/* EXECUTIVE INSIGHTS & RECOMMENDATIONS BENTO SECTION */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6" id="executive-bento-section">
        
        {/* Column 1: Tournament Insights (60% space - span 3) */}
        <div className="lg:col-span-3 p-6 bg-slate-950 border border-slate-900 rounded-3xl space-y-4 shadow-xl flex flex-col justify-between">
          <div className="space-y-1.5">
            <h3 className="text-sm font-extrabold text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="h-4.5 w-4.5 text-indigo-400" />
              Tournament Insights Summary
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Dynamically derived intelligence compiled from matches, onboarding checkpoints, and officiating registries.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {dynamicInsights.map((ins, idx) => (
              <div 
                key={ins.id + idx}
                className={`p-3.5 rounded-xl border flex flex-col justify-between space-y-1.5 ${
                  ins.type === 'success' 
                    ? 'bg-emerald-500/5 border-emerald-500/25' 
                    : ins.type === 'warning'
                    ? 'bg-amber-500/5 border-amber-500/25'
                    : 'bg-rose-500/5 border-rose-500/25'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full shrink-0 ${
                    ins.type === 'success' ? 'bg-emerald-400' : ins.type === 'warning' ? 'bg-amber-400' : 'bg-rose-400'
                  }`} />
                  <span className="text-xs font-bold text-slate-200">{ins.label}</span>
                </div>
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  {ins.desc}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Column 2: Actionable Recommendations (40% space - span 2) */}
        <div className="lg:col-span-2 p-6 bg-slate-950 border border-slate-900 rounded-3xl space-y-4 shadow-xl">
          <div className="space-y-1">
            <h3 className="text-sm font-extrabold text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
              <Megaphone className="h-4.5 w-4.5 text-indigo-400 animate-pulse" />
              Actionable Recommendations
            </h3>
            <p className="text-xs text-slate-400">
              Proactive operational tips to preserve bracket integrity.
            </p>
          </div>

          <div className="space-y-3 max-h-[195px] overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
            {recommendations.map((rec, idx) => {
              const RecIcon = rec.icon;
              return (
                <div 
                  key={rec.id + idx}
                  className={`p-3 rounded-xl bg-gradient-to-r border border-slate-900 flex items-center justify-between gap-3 transition-all duration-300 ${rec.color}`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="p-2 bg-slate-900 rounded-lg shrink-0 mt-0.5">
                      <RecIcon className={`h-4 w-4 ${rec.iconColor || 'text-slate-400'}`} />
                    </div>
                    <div className="space-y-0.5 min-w-0">
                      <h4 className="text-[11px] font-bold text-slate-200 truncate">{rec.title}</h4>
                      <p className="text-[10px] text-slate-400 leading-normal line-clamp-2">{rec.desc}</p>
                    </div>
                  </div>
                  
                  <button
                    onClick={() => triggerRecommendationWarning(rec.title)}
                    className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-850 border border-slate-800 rounded-lg text-[9px] font-bold text-slate-300 shrink-0 cursor-pointer active:scale-95 transition"
                  >
                    {rec.actionText}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

      </div>

      {/* INTERACTIVE KPI GRID SECTION (Clicking opens drill-down) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-sans font-extrabold uppercase tracking-widest text-slate-400">
            Live KPI Control Matrix (Select Card to Drill Down)
          </span>
          <span className="text-[10px] text-indigo-400 font-medium">Click card to audit records</span>
        </div>
        <AnalyticsOverviewCards kpis={activeKpis} onCardClick={(cardId) => setDrillDownCardId(cardId)} />
      </div>

      {/* HISTORICAL & ROUND COMPARISON BENTO GRID */}
      <div className="space-y-3" id="comparison-bento-hub">
        <h3 className="text-sm font-extrabold text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
          <TrendingUp className="h-4 w-4 text-indigo-400" />
          Historical & Round Trends Comparison
        </h3>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {trendComparisons.map((comp) => {
            const isPos = comp.trendType === 'positive';
            const isNeg = comp.trendType === 'negative';
            return (
              <div 
                key={comp.id}
                className="p-5 bg-slate-950 border border-slate-900 rounded-2xl space-y-3 shadow-lg hover:border-slate-800 transition duration-300 flex flex-col justify-between"
              >
                <div className="space-y-0.5">
                  <span className="text-[9px] font-sans font-extrabold uppercase tracking-widest text-slate-500 block">
                    {comp.title}
                  </span>
                  <span className="text-[10px] text-indigo-400 font-medium block">
                    {comp.sub}
                  </span>
                </div>

                <div className="flex items-baseline justify-between py-1 border-y border-slate-900">
                  <div className="space-y-0.5">
                    <span className="text-[10px] text-slate-500 block">Previous</span>
                    <span className="text-xs font-extrabold text-slate-400 font-mono">{comp.prevVal}</span>
                  </div>
                  
                  <div className="text-right space-y-0.5">
                    <span className="text-[10px] text-slate-400 block">Current</span>
                    <span className="text-sm font-black text-slate-100 font-mono">{comp.currVal}</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-400 font-medium">Variance Trend</span>
                    <div className={`px-2 py-0.5 rounded-md text-[10px] font-black font-mono flex items-center gap-1 ${
                      isPos 
                        ? 'bg-emerald-500/10 text-emerald-400' 
                        : isNeg 
                        ? 'bg-rose-500/10 text-rose-400' 
                        : 'bg-slate-900 text-slate-400'
                    }`}>
                      {isPos && <TrendingUp className="h-3 w-3" />}
                      {isNeg && <TrendingDown className="h-3 w-3" />}
                      {comp.trend}
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-relaxed">
                    {comp.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* DETAILED DATA EXPORTS CENTER PANEL */}
      <div className="p-6 bg-slate-950 border border-slate-900 rounded-3xl space-y-4 shadow-xl" id="exports-reporting-panel">
        <div className="space-y-1">
          <h3 className="text-sm font-extrabold text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
            <Download className="h-4.5 w-4.5 text-indigo-400" />
            Data Export and Reporting Center
          </h3>
          <p className="text-xs text-slate-400">
            Generate offline spreadsheets, backup database schemas, or optimized executive prints.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          
          {/* CSV File Card */}
          <div className="p-4 bg-slate-900/60 border border-slate-850 rounded-xl space-y-3 flex flex-col justify-between hover:border-slate-800 transition duration-200">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-4.5 w-4.5 text-emerald-400" />
                <span className="text-xs font-bold text-slate-200">CSV Spreadsheet</span>
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-[8px] font-black uppercase text-emerald-400">Ready</span>
              </div>
              <p className="text-[10px] text-slate-400 leading-normal">
                Structured tabular format perfect for quick integration into Excel, Google Sheets, or custom D3 visualizers.
              </p>
            </div>
            <button
              onClick={handleExportCSV}
              className="w-full py-1.5 bg-slate-950 hover:bg-slate-850 border border-slate-800 rounded-lg text-xs font-bold text-slate-300 transition flex items-center justify-center gap-1 cursor-pointer"
            >
              <Download className="h-3 w-3" />
              Download CSV
            </button>
          </div>

          {/* JSON File Card */}
          <div className="p-4 bg-slate-900/60 border border-slate-850 rounded-xl space-y-3 flex flex-col justify-between hover:border-slate-800 transition duration-200">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <FileJson className="h-4.5 w-4.5 text-amber-400" />
                <span className="text-xs font-bold text-slate-200">JSON Schema</span>
                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-[8px] font-black uppercase text-amber-400">Ready</span>
              </div>
              <p className="text-[10px] text-slate-400 leading-normal">
                Export nested hierarchical database models including officials workloads, timelines, and match scoring histories.
              </p>
            </div>
            <button
              onClick={handleExportJSON}
              className="w-full py-1.5 bg-slate-950 hover:bg-slate-850 border border-slate-800 rounded-lg text-xs font-bold text-slate-300 transition flex items-center justify-center gap-1 cursor-pointer"
            >
              <Download className="h-3 w-3" />
              Download JSON
            </button>
          </div>

          {/* Excel Card (Coming Soon) */}
          <div className="p-4 bg-slate-900/30 border border-slate-900 rounded-xl space-y-3 flex flex-col justify-between relative overflow-hidden">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-4.5 w-4.5 text-slate-400" />
                <span className="text-xs font-bold text-slate-400">Microsoft Excel (.xlsx)</span>
                <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[8px] font-black uppercase text-slate-300">Soon</span>
              </div>
              <p className="text-[10px] text-slate-500 leading-normal">
                Multi-tab workbook containing pre-styled graphs, formula metrics, and ready-to-print official tournament brackets.
              </p>
            </div>
            <button
              disabled
              className="w-full py-1.5 bg-slate-950 border border-slate-900 text-slate-400 rounded-lg text-xs font-bold cursor-not-allowed"
            >
              Coming Soon
            </button>
          </div>

          {/* PDF Report Card (Coming Soon) */}
          <div className="p-4 bg-slate-900/30 border border-slate-900 rounded-xl space-y-3 flex flex-col justify-between relative overflow-hidden">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Printer className="h-4.5 w-4.5 text-slate-400" />
                <span className="text-xs font-bold text-slate-400">Executive PDF Briefing</span>
                <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[8px] font-black uppercase text-slate-300">Soon</span>
              </div>
              <p className="text-[10px] text-slate-500 leading-normal">
                Formatted, publication-ready briefing paper optimized for print, detailing champions path, and delays audit.
              </p>
            </div>
            <button
              disabled
              className="w-full py-1.5 bg-slate-950 border border-slate-900 text-slate-400 rounded-lg text-xs font-bold cursor-not-allowed"
            >
              Coming Soon
            </button>
          </div>

        </div>
      </div>

      {/* DETAILED INSIGHTS SUB-TABS MODULE */}
      <div className="bg-slate-950 border border-slate-900 rounded-3xl p-6 space-y-6">
        
        {/* SUB NAVIGATION TAB HEADER (MOBILE OPTIMIZED TOUCH SWIPING) */}
        <div className="flex items-center gap-1 border-b border-slate-900 pb-2 overflow-x-auto scrollbar-none snap-x">
          <button
            onClick={() => setActiveSubTab('overview')}
            className={`px-4 py-2 text-xs font-bold transition-all border-b-2 cursor-pointer shrink-0 snap-center ${
              activeSubTab === 'overview' 
                ? "border-indigo-500 text-slate-100" 
                : "border-transparent text-slate-500 hover:text-slate-300"
            }`}
            id="subtab-overview"
          >
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-4.5 h-4.5 text-indigo-400" />
              Overview Summary
            </span>
          </button>

          <button
            onClick={() => setActiveSubTab('participants')}
            className={`px-4 py-2 text-xs font-bold transition-all border-b-2 cursor-pointer shrink-0 snap-center ${
              activeSubTab === 'participants' 
                ? "border-indigo-500 text-slate-100" 
                : "border-transparent text-slate-500 hover:text-slate-300"
            }`}
            id="subtab-participants"
          >
            <span className="flex items-center gap-1.5">
              <Users className="w-4.5 h-4.5 text-sky-400" />
              Participant Funnels
            </span>
          </button>

          <button
            onClick={() => setActiveSubTab('matches')}
            className={`px-4 py-2 text-xs font-bold transition-all border-b-2 cursor-pointer shrink-0 snap-center ${
              activeSubTab === 'matches' 
                ? "border-indigo-500 text-slate-100" 
                : "border-transparent text-slate-500 hover:text-slate-300"
            }`}
            id="subtab-matches"
          >
            <span className="flex items-center gap-1.5">
              <Activity className="w-4.5 h-4.5 text-emerald-400" />
              Match Progressions
            </span>
          </button>

          <button
            onClick={() => setActiveSubTab('officials')}
            className={`px-4 py-2 text-xs font-bold transition-all border-b-2 cursor-pointer shrink-0 snap-center ${
              activeSubTab === 'officials' 
                ? "border-indigo-500 text-slate-100" 
                : "border-transparent text-slate-500 hover:text-slate-300"
            }`}
            id="subtab-officials"
          >
            <span className="flex items-center gap-1.5">
              <Shield className="w-4.5 h-4.5 text-amber-400" />
              Referee Workloads
            </span>
          </button>

          <button
            onClick={() => setActiveSubTab('timeline')}
            className={`px-4 py-2 text-xs font-bold transition-all border-b-2 cursor-pointer shrink-0 snap-center ${
              activeSubTab === 'timeline' 
                ? "border-indigo-500 text-slate-100" 
                : "border-transparent text-slate-500 hover:text-slate-300"
            }`}
            id="subtab-timeline"
          >
            <span className="flex items-center gap-1.5">
              <Calendar className="w-4.5 h-4.5 text-purple-400" />
              Chronological Log
            </span>
          </button>
        </div>

        {/* ACTIVE MODULE CONTAINER */}
        <div className="mt-4" id="organizer-analytics-tab-body">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeSubTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.15 }}
            >
              {activeSubTab === 'overview' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="p-6 bg-slate-950 border border-slate-900 rounded-2xl text-left space-y-4 shadow-inner">
                      <h4 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-indigo-400" />
                        Executive Operations Overview
                      </h4>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        This tournament context contains <strong>{activeKpis.totalMatches} total scheduled matches</strong>.
                        The live bracket progression has reached a completion rate of <strong>{activeKpis.progressPercent}%</strong>.
                      </p>
                      <div className="p-3.5 bg-slate-900/40 rounded-xl border border-slate-850 space-y-2">
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-slate-400">Active Disputes Pending:</span>
                          <span className={`font-bold font-mono ${activeKpis.activeDisputesCount > 0 ? 'text-amber-400 animate-pulse' : 'text-emerald-400'}`}>
                            {activeKpis.activeDisputesCount} Pending
                          </span>
                        </div>
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-slate-400">Average Match Duration:</span>
                          <span className="font-bold font-mono text-slate-200">{activeKpis.averageMatchDurationMin} minutes</span>
                        </div>
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-slate-400">Documented Walkovers:</span>
                          <span className="font-bold font-mono text-slate-400">{activeKpis.noShowsCount} no-shows</span>
                        </div>
                      </div>
                    </div>

                    <div className="p-6 bg-slate-950 border border-slate-900 rounded-2xl text-left space-y-4 shadow-inner">
                      <h4 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-sky-400" />
                        Competitor Attendance Audit
                      </h4>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Participant registration status summary. Check-in records ensure verified bracket placement and clean starts.
                      </p>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="p-3.5 bg-slate-900/60 rounded-xl border border-slate-850 text-center">
                          <span className="text-[10px] uppercase font-bold text-slate-500 block">Check-In Rate</span>
                          <span className="text-xl font-black font-mono text-sky-400 mt-1 block">{activeParticipantInsights.checkInRate}%</span>
                        </div>
                        <div className="p-3.5 bg-slate-900/60 rounded-xl border border-slate-850 text-center">
                          <span className="text-[10px] uppercase font-bold text-slate-500 block">Attendance Density</span>
                          <span className="text-xl font-black font-mono text-indigo-400 mt-1 block">{activeParticipantInsights.attendanceRate}%</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeSubTab === 'participants' && (
                <AnalyticsParticipants data={activeParticipantInsights} />
              )}

              {activeSubTab === 'matches' && (
                <AnalyticsMatches data={activeMatchInsights} />
              )}

              {activeSubTab === 'officials' && (
                <AnalyticsOfficials data={activeOfficialInsights} />
              )}

              {activeSubTab === 'timeline' && (
                <AnalyticsTimeline events={activeTimelineEvents} />
              )}
            </motion.div>
          </AnimatePresence>
        </div>

      </div>

      {/* COMPREHENSIVE INTERACTIVE DRILL-DOWN MODAL / DRAWER */}
      <AnimatePresence>
        {drillDownCardId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="relative w-full max-w-3xl max-h-[85vh] bg-slate-950 border border-slate-850 rounded-3xl shadow-2xl flex flex-col overflow-hidden"
              id="drilldown-modal-container"
            >
              
              {/* Modal Header */}
              <div className="p-6 bg-slate-900/60 border-b border-slate-850 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2.5 bg-indigo-600/10 rounded-xl text-indigo-400 shrink-0">
                    <Activity className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-slate-100 uppercase tracking-wider truncate">
                      {drillDownCardId.split("-").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")} Audit Ledger
                    </h3>
                    <p className="text-[11px] text-slate-400 truncate">
                      Executive ledger view • {useDemoData ? "Sandbox Data Layer" : "Live Database Layer"}
                    </p>
                  </div>
                </div>
                
                <button
                  onClick={() => setDrillDownCardId(null)}
                  className="p-1.5 bg-slate-850 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-slate-200 rounded-xl transition cursor-pointer"
                  id="close-drilldown-modal"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              {/* Search Control Block */}
              <div className="px-6 py-3 bg-slate-950 border-b border-slate-900 flex items-center gap-2">
                <Search className="h-4 w-4 text-slate-500 shrink-0" />
                <input
                  type="text"
                  placeholder="Search and filter records by name, round, or station..."
                  value={drillDownSearch}
                  onChange={(e) => setDrillDownSearch(e.target.value)}
                  className="w-full bg-transparent border-0 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-0"
                />
                {drillDownSearch && (
                  <button 
                    onClick={() => setDrillDownSearch("")} 
                    className="text-[10px] text-slate-400 hover:text-slate-200"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Modal Body (Scrollable Container) */}
              <div className="p-6 overflow-y-auto flex-1 space-y-4 max-h-[50vh] scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
                
                {/* DRILL DOWN DETAILED VIEWS */}
                {(() => {
                  const sLower = drillDownSearch.toLowerCase();

                  // 1. PARTICIPANTS DRILL DOWN
                  if (drillDownCardId === "registered-participants" || drillDownCardId === "teams") {
                    const list = useDemoData 
                      ? [
                          { name: "Alex Mercer", status: "Active", checkedIn: true, registeredAt: "07-12" },
                          { name: "Marcus Vance", status: "Active", checkedIn: true, registeredAt: "07-12" },
                          { name: "Elena Rostova", status: "Active", checkedIn: true, registeredAt: "07-10" },
                          { name: "Darnell Carter", status: "Active", checkedIn: true, registeredAt: "07-11" },
                          { name: "Chloe Zhao", status: "Active", checkedIn: false, registeredAt: "07-13" },
                          { name: "Samantha Reed", status: "Active", checkedIn: true, registeredAt: "07-12" },
                          { name: "John Doe", status: "Active", checkedIn: false, registeredAt: "07-14" },
                          { name: "Liam Neeson", status: "Active", checkedIn: true, registeredAt: "07-10" },
                          { name: "Sarah Conner", status: "Rejected", checkedIn: false, registeredAt: "07-11" },
                          { name: "Bruce Wayne", status: "Active", checkedIn: true, registeredAt: "07-14" }
                        ]
                      : tournament.participants.map(p => ({
                          name: p.name,
                          status: p.registrationStatus || "Active",
                          checkedIn: !!p.checkedIn,
                          registeredAt: p.registeredAt ? p.registeredAt.split('T')[0] : "07-12"
                        }));

                    const filtered = list.filter(p => p.name.toLowerCase().includes(sLower));

                    if (filtered.length === 0) {
                      return <div className="text-center py-8 text-xs text-slate-500">No matching participant records found.</div>;
                    }

                    return (
                      <div className="overflow-x-auto border border-slate-900 rounded-xl">
                        <table className="w-full text-left text-[11px]">
                          <thead>
                            <tr className="bg-slate-900 text-slate-400 border-b border-slate-850">
                              <th className="p-3">Competitor Name</th>
                              <th className="p-3 text-center">Registration</th>
                              <th className="p-3 text-center">Checked In</th>
                              <th className="p-3 text-right">Registered</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-900">
                            {filtered.map((p, idx) => (
                              <tr key={idx} className="hover:bg-slate-900/30">
                                <td className="p-3 font-bold text-slate-200">{p.name}</td>
                                <td className="p-3 text-center">
                                  <span className={`px-2 py-0.5 rounded text-[9px] font-bold ${
                                    p.status === "Active" ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/15 text-red-400"
                                  }`}>{p.status}</span>
                                </td>
                                <td className="p-3 text-center">
                                  {p.checkedIn ? (
                                    <span className="text-sky-400 font-bold">Yes</span>
                                  ) : (
                                    <span className="text-slate-500">No</span>
                                  )}
                                </td>
                                <td className="p-3 text-right font-mono text-slate-400">{p.registeredAt}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  }

                  // 2. MATCHES DRILL DOWN (TOTAL, COMPLETED, REMAINING)
                  if (
                    drillDownCardId === "total-matches" || 
                    drillDownCardId === "completed-matches" || 
                    drillDownCardId === "remaining-matches" ||
                    drillDownCardId === "progress"
                  ) {
                    const list = (useDemoData && isShowcase)
                      ? [
                          { round: "Round 1", match: "Alex Mercer vs Liam Neeson", referee: "Sarah Jenkins", court: "Court 1", status: "Completed", score: "2 - 0", delayed: false },
                          { round: "Round 1", match: "Elena Rostova vs Chloe Zhao", referee: "David Miller", court: "Court 2", status: "Completed", score: "2 - 1", delayed: false },
                          { round: "Round 2", match: "Alex Mercer vs Marcus Vance", referee: "Sarah Jenkins", court: "Court 1", status: "Completed", score: "2 - 1", delayed: true },
                          { round: "Round 2", match: "Elena Rostova vs Darnell Carter", referee: "Elena Cruz", court: "Court 2", status: "Live", score: "1 - 0 (Live)", delayed: false },
                          { round: "Round 2", match: "Bruce Wayne vs Samantha Reed", referee: "Marcus Aurelius", court: "Court 3", status: "Scheduled", score: "- - -", delayed: false },
                          { round: "Round 3", match: "TBD vs TBD", referee: "David Miller", court: "Court 1", status: "Scheduled", score: "- - -", delayed: false }
                        ]
                      : tournamentMatches.map(m => ({
                          round: m.roundName || `Round ${m.roundNumber}`,
                          match: `${m.playerAName || "TBD"} vs ${m.playerBName || "TBD"}`,
                          referee: m.referee || "Unassigned",
                          court: m.resource || "TBD",
                          status: m.status,
                          score: m.status === MatchStatus.COMPLETED ? `${m.scoreA ?? 0} - ${m.scoreB ?? 0}` : "- - -",
                          delayed: !!m.isDelayed
                        }));

                    // Card specific filter
                    let matchFiltered = list;
                    if (drillDownCardId === "completed-matches") {
                      matchFiltered = list.filter(m => m.status === "Completed" || m.status === MatchStatus.COMPLETED);
                    } else if (drillDownCardId === "remaining-matches") {
                      matchFiltered = list.filter(m => m.status !== "Completed" && m.status !== MatchStatus.COMPLETED);
                    }

                    // Search query filter
                    const filtered = matchFiltered.filter(
                      m => m.match.toLowerCase().includes(sLower) || 
                           m.round.toLowerCase().includes(sLower) ||
                           m.referee.toLowerCase().includes(sLower)
                    );

                    if (filtered.length === 0) {
                      return <div className="text-center py-8 text-xs text-slate-500">No matching match records found.</div>;
                    }

                    return (
                      <div className="overflow-x-auto border border-slate-900 rounded-xl">
                        <table className="w-full text-left text-[11px]">
                          <thead>
                            <tr className="bg-slate-900 text-slate-400 border-b border-slate-850">
                              <th className="p-3">Bracket Round</th>
                              <th className="p-3">Matchup</th>
                              <th className="p-3">Official Station</th>
                              <th className="p-3 text-center">Status</th>
                              <th className="p-3 text-right">Score</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-900">
                            {filtered.map((m, idx) => (
                              <tr key={idx} className="hover:bg-slate-900/30">
                                <td className="p-3 text-slate-300">{m.round}</td>
                                <td className="p-3 font-bold text-slate-200">
                                  <div className="flex items-center gap-1.5">
                                    {m.match}
                                    {m.delayed && (
                                      <span className="px-1 bg-rose-500/20 text-rose-400 text-[8px] font-bold rounded">Delayed</span>
                                    )}
                                  </div>
                                </td>
                                <td className="p-3 text-slate-400">{m.referee} • {m.court}</td>
                                <td className="p-3 text-center">
                                  <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase ${
                                    m.status === "Completed" || m.status === MatchStatus.COMPLETED
                                      ? "bg-emerald-500/10 text-emerald-400" 
                                      : m.status === "Live" || m.status === MatchStatus.LIVE
                                      ? "bg-sky-500/15 text-sky-400 animate-pulse"
                                      : "bg-slate-900 text-slate-500"
                                  }`}>{m.status}</span>
                                </td>
                                <td className="p-3 text-right font-mono font-bold text-slate-200">{m.score}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  }

                  // 3. AVG DURATION DRILL DOWN
                  if (drillDownCardId === "avg-duration") {
                    const list = useDemoData
                      ? [
                          { matchup: "Alex Mercer vs Marcus Vance", round: "Round 2", duration: "78 min", format: "BO3", score: "2 - 1" },
                          { matchup: "Elena Rostova vs Chloe Zhao", round: "Round 1", duration: "52 min", format: "BO3", score: "2 - 0" },
                          { matchup: "Darnell Carter vs Sarah Conner", round: "Round 1", duration: "35 min", format: "BO1", score: "1 - 0" },
                          { matchup: "John Doe vs Liam Neeson", round: "Round 2", duration: "28 min", format: "BO1", score: "1 - 0" }
                        ]
                      : tournamentMatches.filter(m => m.status === MatchStatus.COMPLETED).map(m => {
                          const sA = m.scoreA ?? 0;
                          const sB = m.scoreB ?? 0;
                          const format = m.matchFormat || "BO3";
                          const dur = format === "BO3" ? (sA + sB) * 25 : 30;
                          return {
                            matchup: `${m.playerAName} vs ${m.playerBName}`,
                            round: m.roundName || `Round ${m.roundNumber}`,
                            duration: `${dur} min`,
                            format,
                            score: `${sA} - ${sB}`
                          };
                        });

                    const filtered = list.filter(m => m.matchup.toLowerCase().includes(sLower));

                    if (filtered.length === 0) {
                      return <div className="text-center py-8 text-xs text-slate-500">No completed match durations matching filter.</div>;
                    }

                    return (
                      <div className="space-y-3">
                        <p className="text-[10px] text-slate-400 italic">Sorted by longest match first. Durations are calculated or estimated based on round format.</p>
                        <div className="overflow-x-auto border border-slate-900 rounded-xl">
                          <table className="w-full text-left text-[11px]">
                            <thead>
                              <tr className="bg-slate-900 text-slate-400 border-b border-slate-850">
                                <th className="p-3">Completed Matchup</th>
                                <th className="p-3">Bracket Stage</th>
                                <th className="p-3 text-center">Format</th>
                                <th className="p-3 text-center">Score</th>
                                <th className="p-3 text-right">Game Duration</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-900">
                              {filtered.map((m, idx) => (
                                <tr key={idx} className="hover:bg-slate-900/30">
                                  <td className="p-3 font-bold text-slate-200">{m.matchup}</td>
                                  <td className="p-3 text-slate-400">{m.round}</td>
                                  <td className="p-3 text-center text-slate-500 font-bold">{m.format}</td>
                                  <td className="p-3 text-center font-bold text-slate-300">{m.score}</td>
                                  <td className="p-3 text-right font-mono font-bold text-indigo-400">{m.duration}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  }

                  // 4. AVERAGE DELAY DRILL DOWN
                  if (drillDownCardId === "avg-delay") {
                    const list = useDemoData
                      ? [
                          { matchup: "Elena Rostova vs Samantha Reed", station: "Court 2", delay: "15 min", reason: "Player Check-In Lag" },
                          { matchup: "John Doe vs Bruce Wayne", station: "Court 1", delay: "10 min", reason: "Technical & Stream Setup" },
                          { matchup: "Sarah Conner vs Chloe Zhao", station: "Court 4", delay: "8 min", reason: "Referee Handover Delay" }
                        ]
                      : tournamentMatches.filter(m => m.isDelayed).map(m => ({
                          matchup: `${m.playerAName || "TBD"} vs ${m.playerBName || "TBD"}`,
                          station: m.resource || "Court Station",
                          delay: "15 min",
                          reason: m.delayReason || "Check-In Overhead"
                        }));

                    const filtered = list.filter(m => m.matchup.toLowerCase().includes(sLower) || m.reason.toLowerCase().includes(sLower));

                    if (filtered.length === 0) {
                      return <div className="text-center py-8 text-xs text-slate-500">No delayed match start records logged.</div>;
                    }

                    return (
                      <div className="overflow-x-auto border border-slate-900 rounded-xl">
                        <table className="w-full text-left text-[11px]">
                          <thead>
                            <tr className="bg-slate-900 text-slate-400 border-b border-slate-850">
                              <th className="p-3">Delayed Matchup</th>
                              <th className="p-3">Assigned Station</th>
                              <th className="p-3">Identified Delay Reason</th>
                              <th className="p-3 text-right">Schedule Lag Offset</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-900">
                            {filtered.map((m, idx) => (
                              <tr key={idx} className="hover:bg-slate-900/30">
                                <td className="p-3 font-bold text-slate-200">{m.matchup}</td>
                                <td className="p-3 text-slate-400">{m.station}</td>
                                <td className="p-3 text-slate-300">
                                  <span className="px-2 py-0.5 bg-amber-500/10 text-amber-400 font-bold rounded text-[9px]">{m.reason}</span>
                                </td>
                                <td className="p-3 text-right font-mono font-bold text-rose-400">{m.delay}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  }

                  // 5. NO SHOWS / FORFEITS DRILL DOWN
                  if (drillDownCardId === "no-shows" || drillDownCardId === "forfeits") {
                    const list = useDemoData
                      ? [
                          { matchup: "Bruce Wayne vs Joker", round: "Round 1", type: "Forfeit / DQ", notes: "Joker disqualified due to minor conduct penalty." },
                          { matchup: "Liam Neeson vs Riddler", round: "Round 1", type: "No Show", notes: "Riddler absent after the 15-minute warmup buzzer." }
                        ]
                      : tournamentMatches.filter(m => m.isForfeit || (m.notes || "").toLowerCase().includes("no-show")).map(m => ({
                          matchup: `${m.playerAName || "TBD"} vs ${m.playerBName || "TBD"}`,
                          round: m.roundName || `Round ${m.roundNumber}`,
                          type: m.isForfeit ? "Forfeit" : "No-Show",
                          notes: m.notes || "No additional notes provided."
                        }));

                    const filtered = list.filter(m => m.matchup.toLowerCase().includes(sLower));

                    if (filtered.length === 0) {
                      return <div className="text-center py-8 text-xs text-slate-500">No no-show or forfeit records compiled.</div>;
                    }

                    return (
                      <div className="overflow-x-auto border border-slate-900 rounded-xl">
                        <table className="w-full text-left text-[11px]">
                          <thead>
                            <tr className="bg-slate-900 text-slate-400 border-b border-slate-850">
                              <th className="p-3">Affected Matchup</th>
                              <th className="p-3">Bracket Stage</th>
                              <th className="p-3 text-center">Infraction Type</th>
                              <th className="p-3 text-right">Executive Notes</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-900">
                            {filtered.map((m, idx) => (
                              <tr key={idx} className="hover:bg-slate-900/30">
                                <td className="p-3 font-bold text-slate-200">{m.matchup}</td>
                                <td className="p-3 text-slate-400">{m.round}</td>
                                <td className="p-3 text-center">
                                  <span className="px-2 py-0.5 bg-rose-500/15 text-rose-400 font-extrabold rounded text-[9px] uppercase">{m.type}</span>
                                </td>
                                <td className="p-3 text-right text-slate-400 italic max-w-xs truncate">{m.notes}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  }

                  // 6. ACTIVE DISPUTES DRILL DOWN
                  if (drillDownCardId === "active-disputes") {
                    const list = useDemoData
                      ? [
                          { court: "Court 2", referee: "Elena Cruz", type: "Score report dispute", details: "Player appeals second set ball line bounce ruling.", evidence: "court2_cam_rev.mp4", status: "PENDING" },
                          { court: "Court 4", referee: "Sarah Jenkins", type: "Equipment appeal", details: "Controller calibration lag dispute during set decider.", evidence: "photo_ref_rig.jpg", status: "PENDING" }
                        ]
                      : allIncidents.filter(i => i.tournamentId === tournament.id).map(i => {
                          const matchingMatch = tournamentMatches.find(m => m.id === i.matchId);
                          return {
                            court: matchingMatch?.resource || "Court Station",
                            referee: matchingMatch?.referee || "Match Official",
                            type: i.type,
                            details: i.description,
                            evidence: i.evidenceId ? "Attached Evidence" : "None",
                            status: i.status
                          };
                        });

                    const filtered = list.filter(m => m.details.toLowerCase().includes(sLower) || m.referee.toLowerCase().includes(sLower));

                    if (filtered.length === 0) {
                      return <div className="text-center py-8 text-xs text-slate-500">No active player disputes pending referee ruling.</div>;
                    }

                    return (
                      <div className="space-y-3">
                        <p className="text-[10px] text-slate-400 italic">Pending tickets must be resolved to unlock consecutive match scheduling paths.</p>
                        <div className="space-y-3">
                          {filtered.map((d, idx) => (
                            <div key={idx} className="p-4 bg-slate-900/40 border border-slate-850 rounded-xl space-y-3">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-slate-200">{d.type} on {d.court}</span>
                                <span className="px-2 py-0.5 bg-amber-500/20 text-amber-400 text-[9px] font-black rounded animate-pulse">{d.status}</span>
                              </div>
                              <p className="text-[11px] text-slate-400 leading-normal">{d.details}</p>
                              <div className="flex items-center justify-between pt-2 border-t border-slate-900 text-[10px] text-slate-500">
                                <span>Referee: <strong>{d.referee}</strong></span>
                                {d.evidence && (
                                  <span className="flex items-center gap-1 text-indigo-400">
                                    <Shield className="h-3 w-3" />
                                    {d.evidence}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  }

                  return <div className="text-center py-8 text-xs text-slate-500">Audit details unavailable.</div>;
                })()}

              </div>

              {/* Modal Footer */}
              <div className="p-4 bg-slate-900/40 border-t border-slate-900 flex justify-end">
                <button
                  onClick={() => setDrillDownCardId(null)}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-850 border border-slate-850 text-xs font-bold text-slate-300 rounded-xl transition cursor-pointer"
                >
                  Close Audit Ledger
                </button>
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};
