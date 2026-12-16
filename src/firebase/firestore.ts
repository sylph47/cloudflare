/**
 * Firestore Service Adapter routing to NestJS REST API
 */

import { UserProfile, Team, Tournament, Match } from "../types";
import { playerService } from "../services/api/player.service";
import { teamService } from "../services/api/team.service";
import { tournamentService } from "../services/api/tournament.service";
import { matchService } from "../services/api/match.service";

export const COLLECTIONS = {
  USERS: "users",
  TEAMS: "teams",
  TOURNAMENTS: "tournaments",
  MATCHES: "matches",
  SEASONS: "seasons",
  CAREER_STATS: "careerStats",
  ANALYTICS_SNAPSHOTS: "analyticsSnapshots"
};

export function removeUndefinedFields<T>(obj: T): T {
  if (obj === null || obj === undefined) {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(item => removeUndefinedFields(item)) as any;
  }
  if (typeof obj === "object") {
    const cleaned: any = {};
    for (const key of Object.keys(obj as any)) {
      const val = (obj as any)[key];
      if (val !== undefined) {
        cleaned[key] = removeUndefinedFields(val);
      }
    }
    return cleaned;
  }
  return obj;
}

export const saveFirestoreUser = async (user: UserProfile): Promise<boolean> => {
  try {
    const existing = await playerService.getPlayerById(user.id);
    if (existing) {
      await playerService.updatePlayer(user.id, user);
    } else {
      await playerService.createPlayer(user);
    }
    return true;
  } catch (err) {
    console.warn("[FirestoreAdapter] Save user error:", err);
    return false;
  }
};

export const getFirestoreUser = async (userId: string): Promise<UserProfile | null> => {
  try {
    return await playerService.getPlayerById(userId);
  } catch (err) {
    console.warn("[FirestoreAdapter] Get user error:", err);
    return null;
  }
};

export const saveFirestoreTeam = async (team: Team): Promise<boolean> => {
  try {
    const existing = await teamService.getTeamById(team.id);
    if (existing) {
      await teamService.updateTeam(team.id, team);
    } else {
      await teamService.createTeam(team);
    }
    return true;
  } catch (err) {
    console.warn("[FirestoreAdapter] Save team error:", err);
    return false;
  }
};

export const getFirestoreTeam = async (teamId: string): Promise<Team | null> => {
  try {
    return await teamService.getTeamById(teamId);
  } catch (err) {
    console.warn("[FirestoreAdapter] Get team error:", err);
    return null;
  }
};

export const listFirestoreTeams = async (): Promise<Team[]> => {
  try {
    const res = await teamService.getTeams();
    return Array.isArray(res) ? res : (res as any)?.items || [];
  } catch (err) {
    console.warn("[FirestoreAdapter] List teams error:", err);
    return [];
  }
};

export const saveFirestoreTournament = async (tournament: Tournament): Promise<boolean> => {
  try {
    const existing = await tournamentService.getTournamentById(tournament.id);
    if (existing) {
      await tournamentService.updateTournament(tournament.id, tournament);
    } else {
      await tournamentService.createTournament(tournament);
    }
    return true;
  } catch (err) {
    console.warn("[FirestoreAdapter] Save tournament error:", err);
    return false;
  }
};

export const getFirestoreTournament = async (tournamentId: string): Promise<Tournament | null> => {
  try {
    return await tournamentService.getTournamentById(tournamentId);
  } catch (err) {
    console.warn("[FirestoreAdapter] Get tournament error:", err);
    return null;
  }
};

export const listFirestoreTournaments = async (): Promise<Tournament[]> => {
  try {
    const res = await tournamentService.getTournaments();
    return Array.isArray(res) ? res : (res as any)?.items || [];
  } catch (err) {
    console.warn("[FirestoreAdapter] List tournaments error:", err);
    return [];
  }
};

export const saveFirestoreMatch = async (match: Match): Promise<boolean> => {
  try {
    const existing = await matchService.getMatchById(match.id);
    if (existing) {
      await matchService.updateMatch(match.id, match);
    } else {
      await matchService.createMatch(match);
    }
    return true;
  } catch (err) {
    console.warn("[FirestoreAdapter] Save match error:", err);
    return false;
  }
};

export const getFirestoreMatch = async (matchId: string): Promise<Match | null> => {
  try {
    return await matchService.getMatchById(matchId);
  } catch (err) {
    console.warn("[FirestoreAdapter] Get match error:", err);
    return null;
  }
};

export interface SeasonData {
  id: string;
  name: string;
  status: string;
  [key: string]: any;
}

export const saveFirestoreSeason = async (season: SeasonData): Promise<boolean> => {
  return true;
};

export interface CareerStats {
  userId: string;
  wins: number;
  losses: number;
  [key: string]: any;
}

export const saveFirestoreCareerStats = async (stats: CareerStats): Promise<boolean> => {
  return true;
};

export interface AnalyticsSnapshot {
  id: string;
  timestamp: string;
  [key: string]: any;
}

export const saveFirestoreAnalyticsSnapshot = async (snapshot: AnalyticsSnapshot): Promise<boolean> => {
  return true;
};
