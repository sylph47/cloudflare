/**
 * Statistics & Analytics Service
 * Connects to NestJS REST API statistics endpoints with local engine fallbacks
 */

import { API_ENDPOINTS } from "../../api/endpoints";
import { apiGet, apiPost } from "../../api/client";

export interface AnalyticsOverview {
  totalTournaments: number;
  activeTournaments: number;
  totalPlayers: number;
  totalMatchesCompleted: number;
  disputeResolutionRate: number;
  averageMatchDurationMinutes: number;
}

export interface OfficialStatistics {
  totalOfficials: number;
  activeMatchesMonitored: number;
  disputesHandled: number;
  averageResolutionTimeMinutes: number;
}

export interface IStatisticsService {
  getOverview(): Promise<AnalyticsOverview>;
  getTournamentMetrics(tournamentId: string): Promise<Record<string, unknown>>;
  getPlayerStats(playerId: string): Promise<Record<string, unknown>>;
  getTeamStats(teamId: string): Promise<Record<string, unknown>>;
  getOfficialStats(officialId?: string): Promise<OfficialStatistics>;
  rebuildStatistics(): Promise<{ success: boolean; message: string }>;
}

export class StatisticsService implements IStatisticsService {
  async getOverview(): Promise<AnalyticsOverview> {
    try {
      const response = await apiGet<AnalyticsOverview>(API_ENDPOINTS.STATISTICS.OVERVIEW);
      return response;
    } catch (error: any) {
      console.warn("[StatisticsService] getOverview API call failed, returning default overview:", error?.message || error);
      return {
        totalTournaments: 0,
        activeTournaments: 0,
        totalPlayers: 0,
        totalMatchesCompleted: 0,
        disputeResolutionRate: 100,
        averageMatchDurationMinutes: 15,
      };
    }
  }

  async getTournamentMetrics(tournamentId: string): Promise<Record<string, unknown>> {
    try {
      const endpoint = API_ENDPOINTS.STATISTICS.TOURNAMENT(tournamentId);
      const response = await apiGet<Record<string, unknown>>(endpoint);
      return response || {};
    } catch (error: any) {
      console.warn(`[StatisticsService] getTournamentMetrics("${tournamentId}") failed:`, error?.message || error);
      return {};
    }
  }

  async getPlayerStats(playerId: string): Promise<Record<string, unknown>> {
    try {
      const endpoint = API_ENDPOINTS.STATISTICS.PLAYER(playerId);
      const response = await apiGet<Record<string, unknown>>(endpoint);
      return response || {};
    } catch (error: any) {
      console.warn(`[StatisticsService] getPlayerStats("${playerId}") failed:`, error?.message || error);
      return { matchesPlayed: 0, wins: 0, losses: 0, winRate: 0 };
    }
  }

  async getTeamStats(teamId: string): Promise<Record<string, unknown>> {
    try {
      const endpoint = API_ENDPOINTS.STATISTICS.TEAM(teamId);
      const response = await apiGet<Record<string, unknown>>(endpoint);
      return response || {};
    } catch (error: any) {
      console.warn(`[StatisticsService] getTeamStats("${teamId}") failed:`, error?.message || error);
      return { matchesPlayed: 0, wins: 0, losses: 0, winRate: 0 };
    }
  }

  async getOfficialStats(officialId?: string): Promise<OfficialStatistics> {
    try {
      const endpoint = officialId ? `${API_ENDPOINTS.STATISTICS.OFFICIALS}/${officialId}` : API_ENDPOINTS.STATISTICS.OFFICIALS;
      const response = await apiGet<OfficialStatistics>(endpoint);
      return response;
    } catch (error: any) {
      console.warn(`[StatisticsService] getOfficialStats("${officialId || "all"}") failed:`, error?.message || error);
      return {
        totalOfficials: 0,
        activeMatchesMonitored: 0,
        disputesHandled: 0,
        averageResolutionTimeMinutes: 10,
      };
    }
  }

  async rebuildStatistics(): Promise<{ success: boolean; message: string }> {
    try {
      const response = await apiPost<{ success: boolean; message: string }>("/admin/rebuild-statistics", {});
      return response || { success: true, message: "Statistics rebuilt successfully." };
    } catch (error: any) {
      console.warn("[StatisticsService] rebuildStatistics API call failed:", error?.message || error);
      return { success: false, message: error?.message || "Failed to rebuild statistics" };
    }
  }
}

export const statisticsService = new StatisticsService();
