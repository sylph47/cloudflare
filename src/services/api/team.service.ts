/**
 * NestJS Team Service Implementation with Fallback Compatibility
 */

import { API_ENDPOINTS } from "../../api/endpoints";
import { apiGet, apiPost, apiPut, apiPatch, apiDelete } from "../../api/client";
import { PaginatedResponse, PaginationQueryParams } from "../../api/types";
import { Team, UserProfile } from "../../types";

export interface CreateTeamDto {
  name?: string;
  teamName?: string;
  tag?: string;
  logoUrl?: string;
  logo?: string;
  captainId: string;
  players?: Partial<UserProfile>[];
  [key: string]: any;
}

export interface UpdateTeamDto extends Partial<CreateTeamDto> {
  members?: string[];
  substitutePlayers?: Partial<UserProfile>[];
}

export interface ITeamService {
  getTeams(params?: PaginationQueryParams): Promise<PaginatedResponse<Team> | Team[]>;
  getMyTeams(): Promise<Team[]>;
  getTeamById(id: string): Promise<Team | null>;
  getTeam(id: string): Promise<Team | null>;
  createTeam(payload: CreateTeamDto | Partial<Team>): Promise<Team>;
  updateTeam(id: string, payload: UpdateTeamDto | Partial<Team>): Promise<Team>;
  deleteTeam(id: string): Promise<void>;
  addMember(teamId: string, playerId: string): Promise<Team>;
  removeMember(teamId: string, playerId: string): Promise<Team>;
  searchTeams(query: string): Promise<Team[]>;
  getTeamStatistics(id: string): Promise<any>;
}

/**
 * Adapter function ensuring backend DTO matches frontend Team model requirements
 */
export function normalizeTeamDto(raw: any): Team {
  if (!raw) return raw;
  const nameVal = raw.teamName || raw.name || "Unnamed Team";

  const captainUserId =
    raw.captainId ||
    raw.captain?.id ||
    raw.ownerPlayerProfile?.user?.id ||
    raw.ownerPlayerProfile?.userId ||
    raw.members?.find((m: any) => m.role === "CAPTAIN" || m.role === "LEADER")?.playerProfile?.user?.id ||
    raw.members?.find((m: any) => m.role === "CAPTAIN" || m.role === "LEADER")?.playerProfile?.userId ||
    "";

  const captainPlayerProfileId =
    raw.captainPlayerProfileId ||
    raw.ownerPlayerProfileId ||
    raw.ownerPlayerProfile?.id ||
    raw.members?.find((m: any) => m.role === "CAPTAIN" || m.role === "LEADER")?.playerProfileId ||
    raw.members?.find((m: any) => m.role === "CAPTAIN" || m.role === "LEADER")?.playerProfile?.id ||
    "";

  const playersList: UserProfile[] = Array.isArray(raw.players) && raw.players.length > 0
    ? raw.players
    : Array.isArray(raw.members)
    ? raw.members.map((m: any) => ({
        id: m.playerProfile?.user?.id || m.playerProfile?.userId || m.playerProfileId || m.id,
        userId: m.playerProfile?.user?.id || m.playerProfile?.userId,
        playerProfileId: m.playerProfileId || m.playerProfile?.id,
        name: m.playerProfile?.displayName || m.playerProfile?.user?.displayName || "Player",
        email: m.playerProfile?.user?.email || "",
        role: "PLAYER" as any,
        wins: 0,
        losses: 0,
        tournamentsPlayedCount: 0,
      }))
    : [];

  return {
    id: raw.id || `team_${Date.now()}`,
    name: nameVal,
    teamName: nameVal,
    tag: raw.tag || "",
    captainId: captainUserId,
    captainPlayerProfileId: captainPlayerProfileId || undefined,
    players: playersList,
    substitutePlayers: Array.isArray(raw.substitutePlayers) ? raw.substitutePlayers : [],
    teamSize: raw.teamSize || (playersList.length > 0 ? playersList.length : 1),
    substituteLimit: raw.substituteLimit || 2,
    logo: raw.logo || raw.logoUrl || "",
    banner: raw.banner || "",
    seed: raw.seed,
    checkedIn: Boolean(raw.checkedIn),
    registrationApproved: raw.registrationApproved !== undefined ? Boolean(raw.registrationApproved) : true,
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || new Date().toISOString(),
    memberNames: Array.isArray(raw.memberNames)
      ? raw.memberNames
      : playersList.map((p: any) => p.name || p.displayName || "Player"),
    isMock: Boolean(raw.isMock),
    founderId: raw.founderId,
    founderName: raw.founderName,
  };
}

export class TeamService implements ITeamService {
  /**
   * Fetch all teams from NestJS API
   */
  async getTeams(params?: PaginationQueryParams): Promise<PaginatedResponse<Team> | Team[]> {
    try {
      const response = await apiGet<PaginatedResponse<any> | any[]>(
        API_ENDPOINTS.TEAMS.BASE,
        { params }
      );
      if (Array.isArray(response)) {
        return response.map(normalizeTeamDto);
      }
      if (response && Array.isArray((response as PaginatedResponse<any>).items)) {
        return {
          ...response,
          items: response.items.map(normalizeTeamDto),
        };
      }
      return response as any;
    } catch (error: any) {
      console.warn("[TeamService] NestJS getTeams API call failed:", error?.message);
      throw error;
    }
  }

  /**
   * List teams as array
   */
  async listTeams(): Promise<Team[]> {
    try {
      const res = await this.getTeams();
      if (Array.isArray(res)) return res;
      if (res && Array.isArray((res as PaginatedResponse<Team>).items)) {
        return (res as PaginatedResponse<Team>).items;
      }
      return [];
    } catch (error) {
      console.warn("[TeamService] listTeams fallback to empty list");
      return [];
    }
  }

  /**
   * Get teams the current user belongs to (GET /api/v1/teams/me)
   */
  async getMyTeams(): Promise<Team[]> {
    try {
      const response = await apiGet<any[]>(API_ENDPOINTS.TEAMS.ME);
      if (Array.isArray(response)) {
        return response.map(normalizeTeamDto);
      }
      return [];
    } catch (error: any) {
      console.warn("[TeamService] getMyTeams failed:", error?.message || error);
      return [];
    }
  }

  /**
   * Get team by ID
   */
  async getTeamById(id: string): Promise<Team | null> {
    return this.getTeam(id);
  }

  async getTeam(id: string): Promise<Team | null> {
    try {
      const response = await apiGet<any>(API_ENDPOINTS.TEAMS.BY_ID(id));
      return response ? normalizeTeamDto(response) : null;
    } catch (error: any) {
      console.warn(`[TeamService] NestJS getTeamById(${id}) failed:`, error?.message);
      return null;
    }
  }

  /**
   * Create new team
   */
  async createTeam(payload: CreateTeamDto | Partial<Team>): Promise<Team> {
    try {
      const teamName = payload.name || payload.teamName || "New Team";
      const rawTag = payload.tag || teamName.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 4) || "TEAM";
      const teamTag = rawTag.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);

      const body = {
        name: teamName,
        tag: teamTag.length >= 2 ? teamTag : `${teamTag}1`,
        logo: payload.logo || (payload as any).logoUrl,
        description: (payload as any).description || "",
      };

      const response = await apiPost<any>(API_ENDPOINTS.TEAMS.BASE, body);
      return normalizeTeamDto(response);
    } catch (error: any) {
      console.warn("[TeamService] NestJS createTeam API call failed:", error?.message);
      throw error;
    }
  }

  /**
   * Update existing team
   */
  async updateTeam(id: string, payload: UpdateTeamDto | Partial<Team>): Promise<Team> {
    try {
      const response = await apiPatch<any>(API_ENDPOINTS.TEAMS.BY_ID(id), payload);
      return normalizeTeamDto(response);
    } catch (error: any) {
      try {
        const response = await apiPut<any>(API_ENDPOINTS.TEAMS.BY_ID(id), payload);
        return normalizeTeamDto(response);
      } catch (putErr: any) {
        console.warn(`[TeamService] NestJS updateTeam(${id}) failed:`, putErr?.message);
        throw putErr;
      }
    }
  }

  /**
   * Delete team
   */
  async deleteTeam(id: string): Promise<void> {
    try {
      await apiDelete(API_ENDPOINTS.TEAMS.BY_ID(id));
    } catch (error: any) {
      console.warn(`[TeamService] NestJS deleteTeam(${id}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Add member to team
   */
  async addMember(teamId: string, playerId: string): Promise<Team> {
    try {
      const response = await apiPost<any>(API_ENDPOINTS.TEAMS.INVITE(teamId), { playerProfileId: playerId });
      return normalizeTeamDto(response);
    } catch (error: any) {
      console.warn(`[TeamService] NestJS addMember(${teamId}, ${playerId}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Remove member from team
   */
  async removeMember(teamId: string, playerId: string): Promise<Team> {
    try {
      const response = await apiPost<any>(API_ENDPOINTS.TEAMS.REMOVE_MEMBER(teamId), { playerProfileId: playerId });
      return normalizeTeamDto(response);
    } catch (error: any) {
      console.warn(`[TeamService] NestJS removeMember(${teamId}, ${playerId}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Search teams by name/tag
   */
  async searchTeams(query: string): Promise<Team[]> {
    try {
      const res = await apiGet<any[] | PaginatedResponse<any>>(API_ENDPOINTS.TEAMS.BASE, {
        params: { search: query },
      });
      if (Array.isArray(res)) return res.map(normalizeTeamDto);
      if (res && Array.isArray((res as PaginatedResponse<any>).items)) {
        return (res as PaginatedResponse<any>).items.map(normalizeTeamDto);
      }
      return [];
    } catch (error: any) {
      console.warn(`[TeamService] NestJS searchTeams("${query}") failed:`, error?.message);
      return [];
    }
  }

  /**
   * Fetch team statistics
   */
  async getTeamStatistics(id: string): Promise<any> {
    try {
      const response = await apiGet<any>(API_ENDPOINTS.STATISTICS.TEAM(id));
      return response;
    } catch (error: any) {
      console.warn(`[TeamService] NestJS getTeamStatistics(${id}) failed:`, error?.message);
      return { matchesPlayed: 0, wins: 0, losses: 0, winRate: 0 };
    }
  }
}

export const teamService = new TeamService();
