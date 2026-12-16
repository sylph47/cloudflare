/**
 * Official Service connected to live backend endpoints
 * Handles tournament match officials data loading, assignments, and verification.
 */

import { API_ENDPOINTS } from "../../api/endpoints";
import { apiGet, apiPost, apiDelete } from "../../api/client";
import { MatchOfficial, formatOfficialRole } from "../../utils/officialAssignments";

export class OfficialService {
  /**
   * Get match officials assigned to a tournament from the real backend API.
   * If the API returns an empty list, returns [].
   * If the API fails with a network or server error, re-throws to allow error/retry UI.
   */
  async getTournamentOfficials(tournamentId: string): Promise<MatchOfficial[]> {
    if (!tournamentId) return [];

    const endpoint = API_ENDPOINTS.TOURNAMENTS?.OFFICIALS 
      ? API_ENDPOINTS.TOURNAMENTS.OFFICIALS(tournamentId) 
      : `/tournaments/${tournamentId}/officials`;

    try {
      const response = await apiGet<any>(endpoint);
      if (Array.isArray(response)) {
        return response.map(r => this.normalizeOfficial(r));
      }
      if (response && Array.isArray(response.data)) {
        return response.data.map((r: any) => this.normalizeOfficial(r));
      }
      if (response && Array.isArray(response.officials)) {
        return response.officials.map((r: any) => this.normalizeOfficial(r));
      }
      return [];
    } catch (error: any) {
      const status = error?.statusCode || error?.response?.status;
      const statusText = error?.error || error?.response?.statusText || (status === 404 ? "Not Found" : status === 401 ? "Unauthorized" : "Error");
      const serverMessage = error?.details?.message || error?.response?.data?.message || error?.message || "Request failed";
      const diagnostic = `GET ${endpoint} failed (${status || 'Network Error'}${statusText ? ` ${statusText}` : ''}): ${serverMessage}`;

      const err = new Error(diagnostic);
      (err as any).statusCode = status;
      (err as any).originalError = error;
      console.warn(`[OfficialService] getTournamentOfficials("${tournamentId}") failed:`, diagnostic);
      throw err;
    }
  }

  /**
   * Add a real official to a tournament workforce roster via backend API
   */
  async addTournamentOfficial(tournamentId: string, userId: string, role?: string): Promise<MatchOfficial> {
    const endpoint = API_ENDPOINTS.TOURNAMENTS?.OFFICIALS
      ? API_ENDPOINTS.TOURNAMENTS.OFFICIALS(tournamentId)
      : `/tournaments/${tournamentId}/officials`;

    try {
      const response = await apiPost<any>(endpoint, { userId, role: role || 'REFEREE' });
      return this.normalizeOfficial(response);
    } catch (error: any) {
      console.warn(`[OfficialService] addTournamentOfficial("${tournamentId}", "${userId}") failed:`, error?.message || error);
      throw error;
    }
  }

  /**
   * Remove an official from the tournament workforce roster via backend API
   */
  async removeTournamentOfficial(tournamentId: string, officialId: string): Promise<any> {
    const endpoint = `/tournaments/${tournamentId}/officials/${encodeURIComponent(officialId)}`;
    try {
      return await apiDelete(endpoint);
    } catch (error: any) {
      console.warn(`[OfficialService] removeTournamentOfficial("${tournamentId}", "${officialId}") failed:`, error?.message || error);
      throw error;
    }
  }

  /**
   * Assign an official to a match via the backend API endpoint
   */
  async assignOfficialToMatch(matchId: string, officialId: string, role?: string): Promise<any> {
    const endpoint = API_ENDPOINTS.MATCHES?.OFFICIAL_ASSIGNMENT
      ? API_ENDPOINTS.MATCHES.OFFICIAL_ASSIGNMENT(matchId)
      : `/matches/${matchId}/officials`;

    try {
      return await apiPost(endpoint, { officialId, role });
    } catch (error: any) {
      console.warn(`[OfficialService] assignOfficialToMatch("${matchId}") failed:`, error?.message || error);
      throw error;
    }
  }

  /**
   * Unassign an official from a match via the backend API endpoint
   */
  async unassignOfficialFromMatch(matchId: string, officialId?: string): Promise<any> {
    const endpoint = API_ENDPOINTS.MATCHES?.OFFICIAL_ASSIGNMENT
      ? API_ENDPOINTS.MATCHES.OFFICIAL_ASSIGNMENT(matchId)
      : `/matches/${matchId}/officials`;

    try {
      const url = officialId ? `${endpoint}?officialId=${encodeURIComponent(officialId)}` : endpoint;
      return await apiDelete(url);
    } catch (error: any) {
      console.warn(`[OfficialService] unassignOfficialFromMatch("${matchId}") failed:`, error?.message || error);
      throw error;
    }
  }

  /**
   * List available registered platform officials
   */
  async listAvailableOfficials(search?: string): Promise<any[]> {
    try {
      const url = search ? `/officials?search=${encodeURIComponent(search)}` : `/officials`;
      const response = await apiGet<any>(url);
      if (Array.isArray(response)) return response;
      if (response && Array.isArray(response.data)) return response.data;
      return [];
    } catch (error: any) {
      console.warn(`[OfficialService] listAvailableOfficials failed:`, error?.message || error);
      return [];
    }
  }

  /**
   * Retrieve all referee invitations for a tournament (Organizer / Admin)
   */
  async getTournamentInvitations(tournamentId: string): Promise<OfficialInvitationItem[]> {
    if (!tournamentId) return [];
    try {
      const response = await apiGet<any>(`/tournaments/${tournamentId}/officials/invitations`);
      if (Array.isArray(response)) return response;
      if (response && Array.isArray(response.data)) return response.data;
      if (response && Array.isArray(response.invitations)) return response.invitations;
      return [];
    } catch (error: any) {
      console.warn(`[OfficialService] getTournamentInvitations("${tournamentId}") failed:`, error?.message || error);
      throw error;
    }
  }

  /**
   * Create a new referee invitation (Organizer / Admin)
   */
  async createOfficialInvitation(
    tournamentId: string,
    payload: { name: string; email?: string; phoneNumber?: string; role?: string }
  ): Promise<{ success: boolean; invitation: OfficialInvitationItem; inviteCode: string; webAcceptUrl: string; androidDeepLink: string }> {
    try {
      return await apiPost<any>(`/tournaments/${tournamentId}/officials/invitations`, payload);
    } catch (error: any) {
      console.warn(`[OfficialService] createOfficialInvitation("${tournamentId}") failed:`, error?.message || error);
      throw error;
    }
  }

  /**
   * Resend / renew an existing pending invitation
   */
  async resendOfficialInvitation(tournamentId: string, invitationId: string): Promise<any> {
    try {
      return await apiPost<any>(`/tournaments/${tournamentId}/officials/invitations/${encodeURIComponent(invitationId)}/resend`, {});
    } catch (error: any) {
      console.warn(`[OfficialService] resendOfficialInvitation("${invitationId}") failed:`, error?.message || error);
      throw error;
    }
  }

  /**
   * Revoke an active referee invitation
   */
  async revokeOfficialInvitation(tournamentId: string, invitationId: string): Promise<any> {
    try {
      return await apiDelete<any>(`/tournaments/${tournamentId}/officials/invitations/${encodeURIComponent(invitationId)}`);
    } catch (error: any) {
      console.warn(`[OfficialService] revokeOfficialInvitation("${invitationId}") failed:`, error?.message || error);
      throw error;
    }
  }

  /**
   * Validate an invitation token or invite code (Public / Deep-link verification)
   */
  async validateInvitation(tokenOrCode: string): Promise<any> {
    try {
      const isCode = tokenOrCode.startsWith('REF-') || tokenOrCode.length <= 12;
      const param = isCode ? `code=${encodeURIComponent(tokenOrCode)}` : `token=${encodeURIComponent(tokenOrCode)}`;
      return await apiGet<any>(`/officials/invitations/validate?${param}`);
    } catch (error: any) {
      console.warn(`[OfficialService] validateInvitation failed:`, error?.message || error);
      throw error;
    }
  }

  /**
   * Accept an invitation as an authenticated referee
   */
  async acceptOfficialInvitation(data: { token?: string; inviteCode?: string }): Promise<any> {
    try {
      return await apiPost<any>(`/officials/invitations/accept`, data);
    } catch (error: any) {
      console.warn(`[OfficialService] acceptOfficialInvitation failed:`, error?.message || error);
      throw error;
    }
  }

  /**
   * Get authenticated referee's received invitations (Web / Android)
   */
  async getMyOfficialInvitations(): Promise<OfficialInvitationItem[]> {
    try {
      const response = await apiGet<any>(`/officials/me/invitations`);
      const list = Array.isArray(response) ? response : response?.data || [];
      return list;
    } catch (error: any) {
      console.warn(`[OfficialService] getMyOfficialInvitations backend query failed:`, error?.message || error);
      if (typeof window !== "undefined") {
        try {
          const stored = JSON.parse(sessionStorage.getItem("bc_showcase_invitations") || "[]");
          if (Array.isArray(stored) && stored.length > 0) {
            return stored;
          }
        } catch {}
      }
      return [];
    }
  }

  /**
   * Get authenticated referee's assigned tournaments (Web / Android)
   */
  async getMyOfficialTournaments(): Promise<any[]> {
    try {
      const response = await apiGet<any>(`/officials/me/tournaments`);
      return Array.isArray(response) ? response : response?.data || [];
    } catch (error: any) {
      console.warn(`[OfficialService] getMyOfficialTournaments failed:`, error?.message || error);
      throw error;
    }
  }

  /**
   * Get authenticated referee's assigned match fixtures (Web / Android)
   */
  async getMyOfficialAssignedMatches(tournamentId?: string): Promise<any[]> {
    try {
      const url = tournamentId ? `/officials/me/matches?tournamentId=${encodeURIComponent(tournamentId)}` : `/officials/me/matches`;
      const response = await apiGet<any>(url);
      return Array.isArray(response) ? response : response?.data || [];
    } catch (error: any) {
      console.warn(`[OfficialService] getMyOfficialAssignedMatches failed:`, error?.message || error);
      throw error;
    }
  }

  /**
   * Normalizes backend official record into the frontend MatchOfficial model
   */
  normalizeOfficial(raw: any): MatchOfficial {
    const rawRating = typeof raw.performanceRating === 'number'
      ? raw.performanceRating
      : typeof raw.rating === 'number'
      ? raw.rating
      : typeof raw.performanceRating === 'string'
      ? parseFloat(raw.performanceRating)
      : typeof raw.rating === 'string'
      ? parseFloat(raw.rating)
      : undefined;

    // Do NOT fabricate 5.0 rating; 0 represents unrated
    const validRating = (rawRating !== undefined && Number.isFinite(rawRating) && !isNaN(rawRating) && rawRating > 0)
      ? rawRating
      : 0;

    const rawStatus = raw.status ? String(raw.status).toLowerCase() : 'available';
    const normalizedStatus: MatchOfficial['status'] =
      rawStatus === 'busy' ? 'Busy' :
      rawStatus === 'break' ? 'Break' :
      rawStatus === 'offline' ? 'Offline' :
      rawStatus === 'unavailable' ? 'Unavailable' :
      'Available';

    const officialId = raw.id || raw.userId || `off-${Math.random().toString(36).substr(2, 6)}`;
    const userId = raw.userId || raw.user?.id || (typeof raw.id === 'string' && !raw.id.startsWith('to-') ? raw.id : undefined);
    const username = raw.username || raw.user?.username;
    const displayName = raw.name || raw.displayName || raw.user?.displayName || raw.user?.username || "Official";
    const email = raw.email || raw.user?.email;

    return {
      id: officialId,
      userId,
      username,
      displayName,
      email,
      name: displayName,
      role: formatOfficialRole(raw.role),
      user: raw.user,
      avatarUrl: raw.avatarUrl || raw.user?.photoUrl || undefined,
      status: normalizedStatus,
      assignedTournamentId: raw.assignedTournamentId || raw.tournamentId,
      assignedTournamentName: raw.assignedTournamentName || raw.tournamentName,
      matchesToday: raw.matchesToday ?? raw.matchesCount ?? 0,
      averageMatchDuration: raw.averageMatchDuration ?? 30,
      incidentsHandled: raw.incidentsHandled ?? 0,
      performanceRating: validRating,
      certificationLevel: raw.certificationLevel || raw.certification || "Regional",
      languages: Array.isArray(raw.languages) ? raw.languages : ["English"],
      venueAssignment: raw.venueAssignment,
      specializations: Array.isArray(raw.specializations) ? raw.specializations : [],
      skillLevel: raw.skillLevel ?? 8,
      matchesOfficiated: raw.matchesOfficiated ?? 0,
      lateStarts: raw.lateStarts ?? 0,
      evidenceUploaded: raw.evidenceUploaded ?? 0,
    };
  }
}

export interface OfficialInvitationItem {
  id: string;
  tournamentId: string;
  tournamentName?: string;
  tournamentStatus?: string;
  gameTitle?: string;
  organizerName?: string;
  name: string;
  email?: string | null;
  phoneNumber?: string | null;
  role: string;
  status: 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED' | 'DECLINED';
  inviteCode: string;
  expiresAt: string;
  createdAt: string;
  acceptedAt?: string | null;
  acceptedByUserId?: string | null;
  invitedByUser?: {
    id: string;
    displayName: string;
    email: string;
  };
}

export const officialService = new OfficialService();

