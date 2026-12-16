/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Match, Participant } from "../types";
import { MatchOfficial } from "./officialAssignments";

export interface ExecutiveKPIs {
  registeredParticipants: number;
  teamsCount: number;
  totalMatches: number;
  completedMatches: number;
  remainingMatches: number;
  progressPercent: number;
  averageMatchDurationMin: number;
  averageMatchDelayMin: number;
  noShowsCount: number;
  forfeitsCount: number;
  activeDisputesCount: number;
}

export interface ParticipantInsightsData {
  registrationDates: { date: string; count: number }[];
  checkInRate: number; // percentage
  attendanceRate: number; // percentage of registered who checked in & played
  dropoutsCount: number;
  returningPlayersCount: number;
  mostActivePlayers: { id: string; name: string; matchesPlayed: number; winRate: number }[];
}

export interface MatchInsightsData {
  averageMatchDurationMin: number;
  longestMatch: Match | null;
  shortestMatch: Match | null;
  matchesPerRound: { roundName: string; total: number; completed: number }[];
  roundCompletionTrend: { roundName: string; percent: number }[];
  delayDistribution: { reason: string; count: number }[];
}

export interface OfficialInsightsData {
  totalOfficials: number;
  matchesOfficiatedList: { officialName: string; count: number }[];
  averageMatchDurationList: { officialName: string; duration: number }[];
  incidentsHandledList: { officialName: string; count: number }[];
  evidenceUploadedList: { officialName: string; count: number }[];
  lateStartsList: { officialName: string; count: number }[];
  workloadDistribution: { name: string; activeMatches: number; rating: number; status: string }[];
}

export interface TimelineEventItem {
  id: string;
  timestamp: string; // ISO or human readable
  type: 'TOURNAMENT_CREATED' | 'REGISTRATION_OPEN' | 'REGISTRATION_CLOSED' | 'BRACKET_GENERATED' | 'ROUND_STARTED' | 'ANNOUNCEMENT' | 'INCIDENT' | 'CHAMPION_CROWNED';
  title: string;
  description: string;
  actor?: string;
  icon?: string;
}
