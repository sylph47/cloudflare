/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getActiveStorageProvider } from "./storageProvider";
import { Tournament, UserProfile, Team, Match, BracketChampState } from "../types";
import { tournamentService } from "../services/api/tournament.service";
import { teamService } from "../services/api/team.service";
import { playerService } from "../services/api/player.service";
import { matchService } from "../services/api/match.service";
import { isBackendTournament } from "../demo/showcaseManager";

/**
 * Repository to manage Tournaments in NestJS API with fallback to local or cloud storage.
 */
export class TournamentRepository {
  static async get(id: string): Promise<Tournament | null> {
    try {
      const tourney = await tournamentService.getTournamentById(id);
      if (tourney) return tourney;
    } catch (err) {
      console.warn("[TournamentRepository] NestJS API get failed, executing storage fallback:", err);
    }

    const provider = getActiveStorageProvider();
    if (provider.name === "Firestore") {
      return provider.getItem("tournaments", id);
    } else {
      const state = await provider.loadState() as BracketChampState;
      if (state && Array.isArray(state.tournaments)) {
        return state.tournaments.find(t => t.id === id) || null;
      }
      return null;
    }
  }

  static async save(tournament: Tournament): Promise<boolean> {
    let apiSuccess = false;
    try {
      const existing = await tournamentService.getTournamentById(tournament.id);
      if (existing) {
        await tournamentService.updateTournament(tournament.id, tournament);
      } else {
        await tournamentService.createTournament(tournament);
      }
      apiSuccess = true;
    } catch (err) {
      console.warn("[TournamentRepository] NestJS API save failed, saving to local/Firestore fallback:", err);
    }

    const provider = getActiveStorageProvider();
    if (provider.name === "Firestore") {
      await provider.saveItem("tournaments", tournament.id, tournament);
      return true;
    } else {
      const state = (await provider.loadState() as BracketChampState) || { 
        currentUser: null, 
        users: [], 
        teams: [], 
        tournaments: [], 
        systemLogs: [] 
      };
      const tournaments = state.tournaments ? [...state.tournaments] : [];
      const index = tournaments.findIndex(t => t.id === tournament.id);
      if (index > -1) {
        tournaments[index] = tournament;
      } else {
        tournaments.push(tournament);
      }
      state.tournaments = tournaments;
      await provider.saveState(state);
      return true;
    }
  }

  static async list(): Promise<Tournament[]> {
    try {
      const list = await tournamentService.listTournaments();
      if (list && list.length > 0) return list;
    } catch (err) {
      console.warn("[TournamentRepository] NestJS API list failed, executing storage fallback:", err);
    }

    const provider = getActiveStorageProvider();
    if (provider.name === "Firestore") {
      const list = await provider.listCollection("tournaments");
      return list as Tournament[];
    } else {
      const state = await provider.loadState() as BracketChampState;
      return state ? state.tournaments || [] : [];
    }
  }

  static async delete(id: string): Promise<boolean> {
    const isBackendTourney = isBackendTournament(id);
    if (isBackendTourney) {
      try {
        await tournamentService.deleteTournament(id);
      } catch (err) {
        console.warn("[TournamentRepository] NestJS API delete failed:", err);
        throw err;
      }
    }

    const provider = getActiveStorageProvider();
    if (provider.name === "Firestore") {
      return provider.deleteItem("tournaments", id);
    } else {
      const state = await provider.loadState() as BracketChampState;
      if (state && state.tournaments) {
        state.tournaments = state.tournaments.filter(t => t.id !== id);
        return provider.saveState(state);
      }
      return false;
    }
  }
}

/**
 * Repository to manage Users/Players and user statistics in NestJS API with local/cloud fallback.
 */
export class UserRepository {
  static async get(id: string): Promise<UserProfile | null> {
    try {
      const player = await playerService.getPlayerById(id);
      if (player) return player;
    } catch (err) {
      console.warn("[UserRepository] NestJS API get failed, executing storage fallback:", err);
    }

    const provider = getActiveStorageProvider();
    if (provider.name === "Firestore") {
      return provider.getItem("users", id);
    } else {
      const state = await provider.loadState() as BracketChampState;
      if (state && Array.isArray(state.users)) {
        return state.users.find(u => u.id === id) || null;
      }
      return null;
    }
  }

  static async save(user: UserProfile): Promise<boolean> {
    try {
      const existing = await playerService.getPlayerById(user.id);
      if (existing) {
        await playerService.updatePlayer(user.id, user);
      } else {
        await playerService.createPlayer(user);
      }
    } catch (err) {
      console.warn("[UserRepository] NestJS API save failed, saving to local/Firestore fallback:", err);
    }

    const provider = getActiveStorageProvider();
    if (provider.name === "Firestore") {
      await provider.saveItem("users", user.id, user);
      return true;
    } else {
      const state = (await provider.loadState() as BracketChampState) || { 
        currentUser: null, 
        users: [], 
        teams: [], 
        tournaments: [], 
        systemLogs: [] 
      };
      const users = state.users ? [...state.users] : [];
      const index = users.findIndex(u => u.id === user.id);
      if (index > -1) {
        users[index] = user;
      } else {
        users.push(user);
      }
      state.users = users;
      
      // Update currentUser session if matches the saved user
      if (state.currentUser && state.currentUser.id === user.id) {
        state.currentUser = user;
      }
      
      await provider.saveState(state);
      return true;
    }
  }

  static async list(): Promise<UserProfile[]> {
    try {
      const list = await playerService.listPlayers();
      if (list && list.length > 0) return list;
    } catch (err) {
      console.warn("[UserRepository] NestJS API list failed, executing storage fallback:", err);
    }

    const provider = getActiveStorageProvider();
    if (provider.name === "Firestore") {
      const list = await provider.listCollection("users");
      return list as UserProfile[];
    } else {
      const state = await provider.loadState() as BracketChampState;
      return state ? state.users || [] : [];
    }
  }

  static async delete(id: string): Promise<boolean> {
    try {
      await playerService.deletePlayer(id);
    } catch (err) {
      console.warn("[UserRepository] NestJS API delete failed, deleting from storage fallback:", err);
    }

    const provider = getActiveStorageProvider();
    if (provider.name === "Firestore") {
      return provider.deleteItem("users", id);
    } else {
      const state = await provider.loadState() as BracketChampState;
      if (state && state.users) {
        state.users = state.users.filter(u => u.id !== id);
        return provider.saveState(state);
      }
      return false;
    }
  }
}

export const PlayerRepository = UserRepository;

/**
 * Repository to manage Teams in NestJS API with fallback to local or cloud storage.
 */
export class TeamRepository {
  static async get(id: string): Promise<Team | null> {
    try {
      const team = await teamService.getTeamById(id);
      if (team) return team;
    } catch (err) {
      console.warn("[TeamRepository] NestJS API get failed, executing storage fallback:", err);
    }

    const provider = getActiveStorageProvider();
    if (provider.name === "Firestore") {
      return provider.getItem("teams", id);
    } else {
      const state = await provider.loadState() as BracketChampState;
      if (state && Array.isArray(state.teams)) {
        return state.teams.find(t => t.id === id) || null;
      }
      return null;
    }
  }

  static async save(team: Team): Promise<boolean> {
    try {
      const existing = await teamService.getTeamById(team.id);
      if (existing) {
        await teamService.updateTeam(team.id, team);
      } else {
        await teamService.createTeam(team);
      }
    } catch (err) {
      console.warn("[TeamRepository] NestJS API save failed, saving to local/Firestore fallback:", err);
    }

    const provider = getActiveStorageProvider();
    if (provider.name === "Firestore") {
      await provider.saveItem("teams", team.id, team);
      return true;
    } else {
      const state = (await provider.loadState() as BracketChampState) || { 
        currentUser: null, 
        users: [], 
        teams: [], 
        tournaments: [], 
        systemLogs: [] 
      };
      const teams = state.teams ? [...state.teams] : [];
      const index = teams.findIndex(t => t.id === team.id);
      if (index > -1) {
        teams[index] = team;
      } else {
        teams.push(team);
      }
      state.teams = teams;
      await provider.saveState(state);
      return true;
    }
  }

  static async list(): Promise<Team[]> {
    try {
      const list = await teamService.listTeams();
      if (list && list.length > 0) return list;
    } catch (err) {
      console.warn("[TeamRepository] NestJS API list failed, executing storage fallback:", err);
    }

    const provider = getActiveStorageProvider();
    if (provider.name === "Firestore") {
      const list = await provider.listCollection("teams");
      return list as Team[];
    } else {
      const state = await provider.loadState() as BracketChampState;
      return state ? state.teams || [] : [];
    }
  }

  static async delete(id: string): Promise<boolean> {
    try {
      await teamService.deleteTeam(id);
    } catch (err) {
      console.warn("[TeamRepository] NestJS API delete failed, deleting from storage fallback:", err);
    }

    const provider = getActiveStorageProvider();
    if (provider.name === "Firestore") {
      return provider.deleteItem("teams", id);
    } else {
      const state = await provider.loadState() as BracketChampState;
      if (state && state.teams) {
        state.teams = state.teams.filter(t => t.id !== id);
        return provider.saveState(state);
      }
      return false;
    }
  }
}

/**
 * Repository to manage individual Match states in NestJS API with fallback to local or cloud storage.
 */
export class MatchRepository {
  static async get(id: string): Promise<Match | null> {
    try {
      const match = await matchService.getMatchById(id);
      if (match) return match;
    } catch (err) {
      console.warn("[MatchRepository] NestJS API get failed, executing storage fallback:", err);
    }

    const provider = getActiveStorageProvider();
    if (provider.name === "Firestore") {
      return provider.getItem("matches", id);
    } else {
      // Offline fallback: find match across all local tournaments
      const state = await provider.loadState() as BracketChampState;
      if (state && Array.isArray(state.tournaments)) {
        for (const t of state.tournaments) {
          if (Array.isArray(t.rounds)) {
            for (const r of t.rounds) {
              const found = r.matches?.find(m => m.id === id);
              if (found) return found;
            }
          }
        }
      }
      return null;
    }
  }

  static async save(match: Match): Promise<boolean> {
    try {
      const existing = await matchService.getMatchById(match.id);
      if (existing) {
        await matchService.updateMatch(match.id, match);
      } else {
        await matchService.createMatch(match);
      }
    } catch (err) {
      console.warn("[MatchRepository] NestJS API save failed, saving to local/Firestore fallback:", err);
    }

    const provider = getActiveStorageProvider();
    if (provider.name === "Firestore") {
      await provider.saveItem("matches", match.id, match);
      return true;
    } else {
      // Matches in local storage are kept inline in the tournaments state
      // This is preserved by saving the respective Tournament using TournamentRepository.
      return true;
    }
  }

  static async list(tournamentId?: string): Promise<Match[]> {
    try {
      const list = await matchService.listMatches(tournamentId);
      if (list && list.length > 0) return list;
    } catch (err) {
      console.warn("[MatchRepository] NestJS API list failed, executing storage fallback:", err);
    }

    const provider = getActiveStorageProvider();
    if (provider.name === "Firestore") {
      const list = await provider.listCollection("matches");
      const matches = list as Match[];
      return matches;
    } else {
      const state = await provider.loadState() as BracketChampState;
      if (!state || !Array.isArray(state.tournaments)) return [];
      const matches: Match[] = [];
      const targets = tournamentId 
        ? state.tournaments.filter(t => t.id === tournamentId)
        : state.tournaments;
      for (const t of targets) {
        if (Array.isArray(t.rounds)) {
          for (const r of t.rounds) {
            if (Array.isArray(r.matches)) {
              matches.push(...r.matches);
            }
          }
        }
      }
      return matches;
    }
  }
}
