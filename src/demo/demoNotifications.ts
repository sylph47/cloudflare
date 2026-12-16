/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppNotification } from "../notificationTypes";

export const demoNotifications: AppNotification[] = [
  // --- PLAYER NOTIFICATIONS (Targeting demo-player-alex) ---
  {
    id: "notif-alex-reg-submit",
    recipientId: "demo-player-alex",
    recipientType: "Player",
    title: "Registration Submitted",
    message: "Your registration has been submitted for Valorant Showcase Masters.",
    category: "Registration",
    priority: "NORMAL",
    actionLabel: "View Tournament",
    actionRoute: "/tournament/demo-t-1-single",
    relatedTournamentId: "demo-t-1-single",
    icon: "ClipboardList",
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 30).toISOString(), // 30 hours ago
    isRead: true,
    isArchived: false
  },
  {
    id: "notif-alex-5",
    recipientId: "demo-player-alex",
    recipientType: "Player",
    title: "Registration Approved",
    message: "Your team 'Apex Gaming' has been approved to participate in Valorant Showcase Masters.",
    category: "Registration",
    priority: "NORMAL",
    actionLabel: "View Tournament",
    actionRoute: "/tournament/demo-t-1-single",
    relatedTournamentId: "demo-t-1-single",
    icon: "UserPlus",
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(), // 24 hours ago
    isRead: true,
    isArchived: false
  },
  {
    id: "notif-alex-4",
    recipientId: "demo-player-alex",
    recipientType: "Player",
    title: "Check-in Open",
    message: "Check-in is now officially open for Valorant Showcase Masters. Click to check in.",
    category: "Check-in",
    priority: "CRITICAL",
    actionLabel: "Check In",
    actionRoute: "/tournament/demo-t-1-single?tab=overview",
    relatedTournamentId: "demo-t-1-single",
    icon: "Clock",
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(), // 5 hours ago
    isRead: false,
    isArchived: false
  },
  {
    id: "notif-alex-checkin-done",
    recipientId: "demo-player-alex",
    recipientType: "Player",
    title: "Checked In Successfully",
    message: "Welcome! You have checked in for Valorant Showcase Masters.",
    category: "Check-in",
    priority: "NORMAL",
    actionLabel: "View Tournament",
    actionRoute: "/tournament/demo-t-1-single",
    relatedTournamentId: "demo-t-1-single",
    icon: "UserCheck",
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 4.9).toISOString(), // 4.9 hours ago
    isRead: true,
    isArchived: false
  },
  {
    id: "notif-alex-3",
    recipientId: "demo-player-alex",
    recipientType: "Player",
    title: "Bracket Generated",
    message: "The tournament bracket has been officially generated for Valorant Showcase Masters. Your first match is scheduled.",
    category: "Bracket",
    priority: "NORMAL",
    actionLabel: "Open Bracket",
    actionRoute: "/tournament/demo-t-1-single?tab=bracket",
    relatedTournamentId: "demo-t-1-single",
    icon: "GitFork",
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 4).toISOString(), // 4 hours ago
    isRead: false,
    isArchived: false
  },
  {
    id: "notif-alex-1",
    recipientId: "demo-player-alex",
    recipientType: "Player",
    title: "Upcoming Match",
    message: "Your Winners Semifinals match against G2 Stride is ready to play in Rocket League Pro Cup!",
    category: "Match",
    priority: "HIGH",
    actionLabel: "View Match",
    actionRoute: "/tournament/demo-t-2-double?match=r2-m1",
    relatedTournamentId: "demo-t-2-double",
    relatedMatchId: "r2-m1",
    icon: "Gamepad2",
    createdAt: new Date(Date.now() - 1000 * 60 * 15).toISOString(), // 15 mins ago
    isRead: false,
    isArchived: false,
    metadata: {
      opponentName: "G2 Stride",
      station: "Server 8"
    }
  },
  {
    id: "notif-alex-2",
    recipientId: "demo-player-alex",
    recipientType: "Player",
    title: "Victory Achieve!",
    message: "🏆 Congratulations! You defeated Sarah Smith 2-0 in Grandmaster Chess Showcase and advanced to Quarterfinals.",
    category: "Result",
    priority: "HIGH",
    actionLabel: "View Standings",
    actionRoute: "/tournament/demo-t-3-swiss?tab=standings",
    relatedTournamentId: "demo-t-3-swiss",
    icon: "Award",
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(), // 2 hours ago
    isRead: false,
    isArchived: false,
    metadata: {
      nextRound: "Quarterfinals",
      expectedOpponent: "Team Phoenix",
      expectedStartTime: "5:30 PM",
      station: "Server 8"
    }
  },

  // --- ORGANIZER NOTIFICATIONS (Targeting demo-organizer-main) ---
  {
    id: "notif-org-score-pending-review",
    recipientId: "demo-organizer-main",
    recipientType: "Organizer",
    title: "New Score Submission Pending Review",
    message: "A participant submitted scores (2 - 1) for a match in \"Rocket League Pro Cup\". Review required.",
    category: "Match",
    priority: "HIGH",
    actionLabel: "Review Submission",
    actionRoute: "/tournament/demo-t-2-double?match=r2-m1",
    relatedTournamentId: "demo-t-2-double",
    relatedMatchId: "r2-m1",
    tournamentId: "demo-t-2-double",
    matchId: "r2-m1",
    icon: "Gamepad2",
    createdAt: new Date(Date.now() - 1000 * 60 * 10).toISOString(), // 10 mins ago
    isRead: false,
    isArchived: false,
    metadata: {
      tournamentId: "demo-t-2-double",
      matchId: "r2-m1",
      tournamentName: "Rocket League Pro Cup"
    }
  },
  {
    id: "notif-org-1",
    recipientId: "demo-organizer-main",
    recipientType: "Organizer",
    title: "New Registration",
    message: "Alex Johnson (Apex Gaming) registered for Apex Legends Showdown.",
    category: "Registration",
    priority: "NORMAL",
    actionLabel: "Manage Registrations",
    actionRoute: "/tournament/demo-t-7-br?tab=registrations",
    relatedTournamentId: "demo-t-7-br",
    icon: "UserPlus",
    createdAt: new Date(Date.now() - 1000 * 60 * 30).toISOString(), // 30 mins ago
    isRead: false,
    isArchived: false
  },
  {
    id: "notif-org-2",
    recipientId: "demo-organizer-main",
    recipientType: "Organizer",
    title: "Stage Completed",
    message: "Group Play Stage has successfully completed for Rocket League Pro Cup. Brackets are ready to be generated for playoffs.",
    category: "Stage",
    priority: "HIGH",
    actionLabel: "Manage Stages",
    actionRoute: "/tournament/demo-t-2-double?tab=stages",
    relatedTournamentId: "demo-t-2-double",
    relatedStageId: "stage-groups",
    icon: "Layers",
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 1.5).toISOString(), // 1.5 hours ago
    isRead: false,
    isArchived: false
  },
  {
    id: "notif-org-3",
    recipientId: "demo-organizer-main",
    recipientType: "Organizer",
    title: "Low Registrations Alert",
    message: "⚠️ Street Fighter Arena has only 4 participants registered. The registration deadline is approaching in 2 days.",
    category: "Tournament",
    priority: "HIGH",
    actionLabel: "View Dashboard",
    actionRoute: "/tournament/demo-t-8-checkin",
    relatedTournamentId: "demo-t-8-checkin",
    icon: "Trophy",
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 6).toISOString(), // 6 hours ago
    isRead: false,
    isArchived: false
  },
  {
    id: "notif-org-4",
    recipientId: "demo-organizer-main",
    recipientType: "Organizer",
    title: "Match Dispute Received",
    message: "Valkyries vs Team Vitality reported a score conflict in Rocket League Pro Cup Winner Semis. Immediate arbitration required.",
    category: "Dispute",
    priority: "CRITICAL",
    actionLabel: "Open Dispute",
    actionRoute: "/tournament/demo-t-2-double?match=r2-m1&dispute=true",
    relatedTournamentId: "demo-t-2-double",
    relatedMatchId: "r2-m1",
    icon: "ShieldAlert",
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(), // 12 hours ago
    isRead: true,
    isArchived: false
  },

  // --- REFEREE NOTIFICATIONS (Targeting demo-referee-1) ---
  {
    id: "notif-ref-1",
    recipientId: "demo-referee-1",
    recipientType: "Referee",
    title: "Assigned Match Active",
    message: "You have been assigned to referee Match #18: Cloud9 vs Sentinels in Valorant Showcase Masters.",
    category: "Match",
    priority: "HIGH",
    actionLabel: "Manage Match",
    actionRoute: "/tournament/demo-t-1-single?match=r3-m2",
    relatedTournamentId: "demo-t-1-single",
    relatedMatchId: "r3-m2",
    icon: "Gamepad2",
    createdAt: new Date(Date.now() - 1000 * 60 * 45).toISOString(), // 45 mins ago
    isRead: false,
    isArchived: false
  }
];

export const demoSystemLogs: string[] = [
  "[10:15:00] [SYSTEM] Database health: normal.",
  "[11:30:00] [CRON] Check-in deadlines validated.",
  "[12:00:00] [AUDIT] Tournament SF-6 state set to CHECK_IN.",
  "[21:30:00] [REGISTRATION] Approved player 'Alex Johnson' on tournament Apex Legends Showdown.",
  "[22:00:00] [MATCH] Auto-scheduled Winners Semifinals in Rocket League Pro Cup."
];
