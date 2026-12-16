/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { UserProfile, Team, TournamentFormat, MatchStatus } from "../types";

export interface ProfileActivityRecord {
  id: string;
  type: "registration" | "match_completed" | "match_upcoming" | "active";
  title: string;
  description: string;
  date: string;
  game?: string;
  linkId?: string;
}

export interface ProfileMatchRecord {
  id: string;
  tournamentId: string;
  tournamentName: string;
  game: string;
  opponentId: string;
  opponentName: string;
  opponentLogo?: string;
  result: "Win" | "Loss" | "Draw";
  score: string;
  date: string;
  roundName: string;
}

export interface ProfileTournamentRecord {
  id: string;
  name: string;
  game: string;
  format: TournamentFormat;
  date: string;
  placement: string;
  status: string;
}

export interface GameSpecificPlayerStats {
  game: string;
  matchesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: string;
  tournamentsParticipated: number;
  bestFinish: string;
  currentTeam: { id: string; name: string; logo?: string } | null;
}

export interface GameSpecificTeamStats {
  game: string;
  matchesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: string;
  tournamentsParticipated: number;
  bestFinish: string;
}
