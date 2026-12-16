/**
 * NestJS Player Service Implementation with Fallback Compatibility
 */

import { API_ENDPOINTS } from "../../api/endpoints";
import { apiGet, apiPost, apiPut, apiPatch, apiDelete } from "../../api/client";
import { PaginatedResponse, PaginationQueryParams } from "../../api/types";
import { UserProfile, UserRole } from "../../types";

export interface CreatePlayerDto {
  name?: string;
  email?: string;
  username?: string;
  gamerTag?: string;
  avatarUrl?: string;
  avatar?: string;
  bio?: string;
  teamId?: string;
  role?: string;
  [key: string]: any;
}

export interface UpdatePlayerDto extends Partial<CreatePlayerDto> {
  status?: string;
  rank?: string;
  rating?: number;
}

export interface IPlayerService {
  getPlayers(params?: PaginationQueryParams): Promise<PaginatedResponse<UserProfile> | UserProfile[]>;
  getPlayerById(id: string): Promise<UserProfile | null>;
  getPlayer(id: string): Promise<UserProfile | null>;
  getPublicPlayerProfile(idOrUsername: string): Promise<UserProfile | null>;
  createPlayer(payload: CreatePlayerDto | Partial<UserProfile>): Promise<UserProfile>;
  updatePlayer(id: string, payload: UpdatePlayerDto | Partial<UserProfile>): Promise<UserProfile>;
  deletePlayer(id: string): Promise<void>;
  searchPlayers(query: string): Promise<UserProfile[]>;
  getPlayerHistory(id: string): Promise<any>;
  getPlayerStatistics(id: string): Promise<any>;
  assignTeam(playerId: string, teamId: string): Promise<UserProfile>;
  removeTeam(playerId: string): Promise<UserProfile>;
}

/**
 * Adapter function ensuring backend DTO matches frontend UserProfile model requirements
 */
export function normalizePlayerDto(raw: any): UserProfile {
  if (!raw) return raw;
  const user = raw.user || {};
  const nameVal = raw.displayName || user.displayName || raw.name || user.username || raw.username || raw.gamerTag || "Unknown Player";
  const idVal = raw.userId || user.id || raw.id || `player_${Date.now()}`;
  return {
    id: idVal,
    playerProfileId: raw.id,
    userId: raw.userId || user.id,
    name: nameVal,
    email: raw.email || user.email || "",
    role: raw.role === "ORGANIZER" || user.role === "ORGANIZER" ? UserRole.ORGANIZER : raw.role === "DEVELOPER" || user.role === "DEVELOPER" ? UserRole.DEVELOPER : UserRole.PLAYER,
    avatarUrl: raw.avatarUrl || raw.avatar || user.photoUrl || "",
    wins: typeof raw.wins === "number" ? raw.wins : (raw.stats?.wins || 0),
    losses: typeof raw.losses === "number" ? raw.losses : (raw.stats?.losses || 0),
    tournamentsPlayedCount: typeof raw.tournamentsPlayedCount === "number" ? raw.tournamentsPlayedCount : (raw.stats?.matchesPlayed || 0),
    username: user.username || raw.username || user.bcid || raw.gamerTag || "",
    bio: raw.bio || "",
    favoriteGames: Array.isArray(raw.favoriteGames) ? raw.favoriteGames : undefined,
    preferredPlatforms: Array.isArray(raw.preferredPlatforms) ? raw.preferredPlatforms : undefined,
    slug: raw.slug || user.username || raw.id,
    canonicalUrl: raw.canonicalUrl,
    shareUrl: raw.shareUrl || raw.canonicalUrl,
    isMock: Boolean(raw.isMock),
    firebaseUid: raw.firebaseUid || user.firebaseUid,
    isMigrated: Boolean(raw.isMigrated),
    ...(raw.country ? { country: raw.country } : {}),
    ...(raw.mobileNumber ? { mobileNumber: raw.mobileNumber } : {}),
    ...(raw.discordUsername ? { discordUsername: raw.discordUsername } : {}),
  };
}

export class PlayerService implements IPlayerService {
  private getEndpointBase(): string {
    return (API_ENDPOINTS as any).PLAYERS?.BASE || (API_ENDPOINTS as any).USERS?.BASE || "/players";
  }

  private getEndpointById(id: string): string {
    if ((API_ENDPOINTS as any).PLAYERS?.BY_ID) {
      return (API_ENDPOINTS as any).PLAYERS.BY_ID(id);
    }
    if ((API_ENDPOINTS as any).USERS?.BY_ID) {
      return (API_ENDPOINTS as any).USERS.BY_ID(id);
    }
    return `/players/${id}`;
  }

  /**
   * Fetch all players from NestJS API
   */
  async getPlayers(params?: PaginationQueryParams): Promise<PaginatedResponse<UserProfile> | UserProfile[]> {
    try {
      const response = await apiGet<PaginatedResponse<any> | any[]>(
        this.getEndpointBase(),
        { params }
      );
      if (Array.isArray(response)) {
        return response.map(normalizePlayerDto);
      }
      if (response && Array.isArray((response as PaginatedResponse<any>).items)) {
        return {
          ...response,
          items: response.items.map(normalizePlayerDto),
        };
      }
      return response as any;
    } catch (error: any) {
      console.warn("[PlayerService] NestJS getPlayers API call failed:", error?.message);
      throw error;
    }
  }

  /**
   * List players as array
   */
  async listPlayers(): Promise<UserProfile[]> {
    try {
      const res = await this.getPlayers();
      if (Array.isArray(res)) return res;
      if (res && Array.isArray((res as PaginatedResponse<UserProfile>).items)) {
        return (res as PaginatedResponse<UserProfile>).items;
      }
      return [];
    } catch (error) {
      console.warn("[PlayerService] listPlayers fallback to empty list");
      return [];
    }
  }

  /**
   * Get single player by ID
   */
  async getPlayerById(id: string): Promise<UserProfile | null> {
    return this.getPlayer(id);
  }

  async getPlayer(id: string): Promise<UserProfile | null> {
    try {
      const response = await apiGet<any>(this.getEndpointById(id));
      return response ? normalizePlayerDto(response) : null;
    } catch (error: any) {
      console.warn(`[PlayerService] NestJS getPlayerById(${id}) failed:`, error?.message);
      return null;
    }
  }

  /**
   * Fetch public player profile by ID or username (unauthenticated endpoint)
   */
  async getPublicPlayerProfile(idOrUsername: string): Promise<UserProfile | null> {
    const endpoint = (API_ENDPOINTS.PROFILES as any)?.PLAYER_PUBLIC
      ? (API_ENDPOINTS.PROFILES as any).PLAYER_PUBLIC(idOrUsername)
      : `/profile/player/public/${encodeURIComponent(idOrUsername)}`;
    const response = await apiGet<any>(endpoint);
    return response ? normalizePlayerDto(response) : null;
  }

  /**
   * Create new player
   */
  async createPlayer(payload: CreatePlayerDto | Partial<UserProfile>): Promise<UserProfile> {
    try {
      const response = await apiPost<any>(this.getEndpointBase(), payload);
      return normalizePlayerDto(response);
    } catch (error: any) {
      console.warn("[PlayerService] NestJS createPlayer API call failed:", error?.message);
      throw error;
    }
  }

  /**
   * Update player profile
   */
  async updatePlayer(id: string, payload: UpdatePlayerDto | Partial<UserProfile>): Promise<UserProfile> {
    try {
      const response = await apiPatch<any>(this.getEndpointById(id), payload);
      return normalizePlayerDto(response);
    } catch (error: any) {
      try {
        const response = await apiPut<any>(this.getEndpointById(id), payload);
        return normalizePlayerDto(response);
      } catch (putErr: any) {
        console.warn(`[PlayerService] NestJS updatePlayer(${id}) failed:`, putErr?.message);
        throw putErr;
      }
    }
  }

  /**
   * Delete player profile
   */
  async deletePlayer(id: string): Promise<void> {
    try {
      await apiDelete(this.getEndpointById(id));
    } catch (error: any) {
      console.warn(`[PlayerService] NestJS deletePlayer(${id}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Search players by name/tag/email
   */
  async searchPlayers(query: string): Promise<UserProfile[]> {
    try {
      const res = await apiGet<any[] | PaginatedResponse<any>>(this.getEndpointBase(), {
        params: { search: query, q: query },
      });
      if (Array.isArray(res)) return res.map(normalizePlayerDto);
      if (res && Array.isArray((res as PaginatedResponse<any>).items)) {
        return (res as PaginatedResponse<any>).items.map(normalizePlayerDto);
      }
      return [];
    } catch (error: any) {
      console.warn(`[PlayerService] NestJS searchPlayers("${query}") failed:`, error?.message);
      return [];
    }
  }

  /**
   * Get player match history
   */
  async getPlayerHistory(id: string): Promise<any> {
    try {
      const endpoint = `${this.getEndpointById(id)}/history`;
      const response = await apiGet<any>(endpoint);
      return response;
    } catch (error: any) {
      console.warn(`[PlayerService] NestJS getPlayerHistory(${id}) failed:`, error?.message);
      return [];
    }
  }

  /**
   * Get player stats
   */
  async getPlayerStatistics(id: string): Promise<any> {
    try {
      const endpoint = API_ENDPOINTS.STATISTICS.PLAYER(id);
      const response = await apiGet<any>(endpoint);
      return response;
    } catch (error: any) {
      console.warn(`[PlayerService] NestJS getPlayerStatistics(${id}) failed:`, error?.message);
      return { matchesPlayed: 0, wins: 0, losses: 0, winRate: 0 };
    }
  }

  /**
   * Assign player to team
   */
  async assignTeam(playerId: string, teamId: string): Promise<UserProfile> {
    try {
      const endpoint = `${this.getEndpointById(playerId)}/team`;
      const response = await apiPost<any>(endpoint, { teamId });
      return normalizePlayerDto(response);
    } catch (error: any) {
      console.warn(`[PlayerService] NestJS assignTeam(${playerId}, ${teamId}) failed:`, error?.message);
      return this.updatePlayer(playerId, { teamId });
    }
  }

  /**
   * Remove player from team
   */
  async removeTeam(playerId: string): Promise<UserProfile> {
    try {
      const endpoint = `${this.getEndpointById(playerId)}/team`;
      const response = await apiDelete<any>(endpoint);
      return normalizePlayerDto(response);
    } catch (error: any) {
      console.warn(`[PlayerService] NestJS removeTeam(${playerId}) failed:`, error?.message);
      return this.updatePlayer(playerId, { teamId: undefined });
    }
  }
}

export const playerService = new PlayerService();
