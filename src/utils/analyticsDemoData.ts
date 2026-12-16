/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MatchStatus } from "../types";
import { 
  ExecutiveKPIs, ParticipantInsightsData, 
  MatchInsightsData, OfficialInsightsData 
} from "../components/analyticsTypes";

export const demoKpis: ExecutiveKPIs = {
  registeredParticipants: 128,
  teamsCount: 16,
  totalMatches: 63,
  completedMatches: 42,
  remainingMatches: 21,
  progressPercent: 67,
  averageMatchDurationMin: 28,
  averageMatchDelayMin: 4,
  noShowsCount: 2,
  forfeitsCount: 1,
  activeDisputesCount: 2
};

export const demoParticipantInsights: ParticipantInsightsData = {
  registrationDates: [
    { date: "07-10", count: 12 },
    { date: "07-11", count: 24 },
    { date: "07-12", count: 45 },
    { date: "07-13", count: 32 },
    { date: "07-14", count: 15 }
  ],
  checkInRate: 98,
  attendanceRate: 95,
  dropoutsCount: 1,
  returningPlayersCount: 58,
  mostActivePlayers: [
    { id: "p1", name: "Alex Mercer", matchesPlayed: 6, winRate: 100 },
    { id: "p2", name: "Marcus Vance", matchesPlayed: 5, winRate: 80 },
    { id: "p3", name: "Elena Rostova", matchesPlayed: 5, winRate: 80 },
    { id: "p4", name: "Darnell Carter", matchesPlayed: 4, winRate: 75 },
    { id: "p5", name: "Chloe Zhao", matchesPlayed: 4, winRate: 50 }
  ]
};

export const demoMatchInsights: MatchInsightsData = {
  averageMatchDurationMin: 28,
  longestMatch: {
    id: "m_long",
    roundNumber: 3,
    roundName: "Round 3",
    matchIndex: 1,
    playerAId: "p1",
    playerAName: "Alex Mercer",
    playerBId: "p2",
    playerBName: "Marcus Vance",
    scoreA: 2,
    scoreB: 1,
    status: MatchStatus.COMPLETED,
    winnerId: "p1",
    referee: "Sarah Jenkins",
    resource: "Court 1",
    notes: "Epic three-set decider with multiple deuces. Duration extended by 45 mins.",
    isDelayed: false,
    isForfeit: false
  },
  shortestMatch: {
    id: "m_short",
    roundNumber: 1,
    roundName: "Round 1",
    matchIndex: 1,
    playerAId: "p3",
    playerAName: "Elena Rostova",
    playerBId: "bye_id",
    playerBName: "BYE",
    scoreA: 1,
    scoreB: 0,
    status: MatchStatus.COMPLETED,
    winnerId: "p3",
    referee: "David Miller",
    resource: "Court 2",
    notes: "Automatic walkover bye round.",
    isDelayed: false,
    isForfeit: false
  },
  matchesPerRound: [
    { roundName: "Round 1", total: 32, completed: 32 },
    { roundName: "Round 2", total: 16, completed: 10 },
    { roundName: "Round 3", total: 8, completed: 0 },
    { roundName: "Quarterfinals", total: 4, completed: 0 },
    { roundName: "Semifinals", total: 2, completed: 0 },
    { roundName: "Finals", total: 1, completed: 0 }
  ],
  roundCompletionTrend: [
    { roundName: "Round 1", percent: 100 },
    { roundName: "Round 2", percent: 62 },
    { roundName: "Round 3", percent: 0 },
    { roundName: "Quarterfinals", percent: 0 },
    { roundName: "Semifinals", percent: 0 },
    { roundName: "Finals", percent: 0 }
  ],
  delayDistribution: [
    { reason: "Player Check-In Lag", count: 4 },
    { reason: "Technical & Stream Setup", count: 2 },
    { reason: "Referee Handover Delay", count: 1 }
  ]
};

export const demoOfficialInsights: OfficialInsightsData = {
  totalOfficials: 5,
  matchesOfficiatedList: [
    { officialName: "Sarah Jenkins", count: 14 },
    { officialName: "David Miller", count: 11 },
    { officialName: "Elena Cruz", count: 10 },
    { officialName: "Marcus Aurelius", count: 5 },
    { officialName: "James Sterling", count: 2 }
  ],
  averageMatchDurationList: [
    { officialName: "Sarah Jenkins", duration: 26 },
    { officialName: "David Miller", duration: 29 },
    { officialName: "Elena Cruz", duration: 31 },
    { officialName: "Marcus Aurelius", duration: 24 },
    { officialName: "James Sterling", duration: 28 }
  ],
  incidentsHandledList: [
    { officialName: "Sarah Jenkins", count: 2 },
    { officialName: "David Miller", count: 1 },
    { officialName: "Elena Cruz", count: 3 },
    { officialName: "Marcus Aurelius", count: 0 },
    { officialName: "James Sterling", count: 0 }
  ],
  evidenceUploadedList: [
    { officialName: "Sarah Jenkins", count: 4 },
    { officialName: "David Miller", count: 2 },
    { officialName: "Elena Cruz", count: 6 },
    { officialName: "Marcus Aurelius", count: 0 },
    { officialName: "James Sterling", count: 0 }
  ],
  lateStartsList: [
    { officialName: "Sarah Jenkins", count: 1 },
    { officialName: "David Miller", count: 0 },
    { officialName: "Elena Cruz", count: 2 },
    { officialName: "Marcus Aurelius", count: 0 },
    { officialName: "James Sterling", count: 0 }
  ],
  workloadDistribution: [
    { name: "Sarah Jenkins", activeMatches: 4, rating: 4.8, status: "Busy" },
    { name: "David Miller", activeMatches: 2, rating: 4.5, status: "Available" },
    { name: "Elena Cruz", activeMatches: 1, rating: 4.9, status: "Break" },
    { name: "Marcus Aurelius", activeMatches: 0, rating: 4.2, status: "Offline" },
    { name: "James Sterling", activeMatches: 0, rating: 4.6, status: "Offline" }
  ]
};

export const demoTimelineEvents = [
  {
    id: "e_1",
    timestamp: new Date(Date.now() - 4 * 3600000).toISOString(),
    timeString: "4 hrs ago",
    type: "SYSTEM",
    actor: "System Scheduler",
    description: "Bracket successfully compiled and populated for 128 registered players."
  },
  {
    id: "e_2",
    timestamp: new Date(Date.now() - 3.5 * 3600000).toISOString(),
    timeString: "3.5 hrs ago",
    type: "OFFICIAL",
    actor: "Sarah Jenkins",
    description: "Checked in and initialized Match Official Workspace on Court 1."
  },
  {
    id: "e_3",
    timestamp: new Date(Date.now() - 3 * 3600000).toISOString(),
    timeString: "3 hrs ago",
    type: "MATCH",
    actor: "Court 2",
    description: "Elena Rostova def. Samantha Reed (2-0). Scores verified and certified."
  },
  {
    id: "e_4",
    timestamp: new Date(Date.now() - 2.5 * 3600000).toISOString(),
    timeString: "2.5 hrs ago",
    type: "INCIDENT",
    actor: "Elena Cruz",
    description: "Dispute opened on Court 2 regarding line bounce decision. Escalated to head referee."
  },
  {
    id: "e_5",
    timestamp: new Date(Date.now() - 1 * 3600000).toISOString(),
    timeString: "1 hr ago",
    type: "MATCH",
    actor: "Court 1",
    description: "Alex Mercer def. Marcus Vance (2-1). Winner advanced to Round 3."
  }
];
