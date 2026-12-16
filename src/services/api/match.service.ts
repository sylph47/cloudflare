/**
 * NestJS Match Service Implementation with Fallback Compatibility
 */

import { API_ENDPOINTS } from "../../api/endpoints";
import { apiGet, apiPost, apiPut, apiPatch, apiDelete } from "../../api/client";
import { PaginatedResponse, PaginationQueryParams } from "../../api/types";
import { Match, MatchStatus, MatchScoreSubmission } from "../../types";

export interface SubmitScoreDto {
  matchId: string;
  score1?: number;
  score2?: number;
  scoreA?: number;
  scoreB?: number;
  winnerAOrB?: 'A' | 'B' | 'draw';
  winnerId?: string;
  submittedBy?: string;
  screenshot?: string;
  screenshots?: any[];
  notes?: string;
  structuredResult?: any;
  [key: string]: any;
}

export interface DisputeMatchDto {
  matchId: string;
  reason: string;
  evidenceUrls?: string[];
  submittedBy?: string;
}

export interface IMatchService {
  getMatches(params?: PaginationQueryParams & { tournamentId?: string }): Promise<PaginatedResponse<Match> | Match[]>;
  listMatches(tournamentId?: string): Promise<Match[]>;
  getMatchById(id: string): Promise<Match | null>;
  getMatch(id: string): Promise<Match | null>;
  createMatch(payload: Partial<Match>): Promise<Match>;
  updateMatch(id: string, payload: Partial<Match>): Promise<Match>;
  deleteMatch(id: string): Promise<void>;
  submitScore(payload: SubmitScoreDto): Promise<Match | { status: string; message: string; submission: any }>;
  getMatchSubmissions(matchId: string): Promise<MatchScoreSubmission[]>;
  approveScoreSubmission(matchId: string, submissionId: string): Promise<{ message: string; submission: MatchScoreSubmission; match: any }>;
  rejectScoreSubmission(matchId: string, submissionId: string, reason: string): Promise<{ rejectedSubmission: MatchScoreSubmission; tournamentId: string }>;
  resetMatch(matchId: string): Promise<Match>;
  revertMatch(matchId: string): Promise<Match>;
  disputeMatch(payload: DisputeMatchDto): Promise<Match>;
  assignOfficial(matchId: string, officialId: string): Promise<Match>;
  getTimeline(id: string): Promise<any>;
  getBracket(tournamentId: string): Promise<any>;
  advanceWinner(tournamentId: string): Promise<any>;
  scheduleBatch(tournamentId: string, schedules: any[]): Promise<any>;
}

/**
 * Adapter function ensuring backend match DTO matches frontend Match model requirements
 */
export function normalizeMatchDto(raw: any): Match {
  if (!raw) return raw;
  const statusVal: MatchStatus = raw.status || "pending";

  const activeSched = Array.isArray(raw.schedules) ? raw.schedules.find((s: any) => s.status !== 'CANCELLED') : null;
  const schedStart = activeSched?.scheduledStart || raw.scheduledTime;
  const schedEnd = activeSched?.scheduledEnd;
  const venueName = activeSched?.venue?.name || raw.resource || "";

  let matchDate = raw.date || raw.scheduledDate || "";
  let matchTime = raw.time || "";
  let estStart = raw.estimatedStartTime || "";
  let estEnd = raw.estimatedEndTime || "";

  if (schedStart) {
    const dt = new Date(schedStart);
    if (!isNaN(dt.getTime())) {
      if (!matchDate) matchDate = dt.toISOString().split('T')[0];
      if (!matchTime) {
        const h = dt.getHours();
        const min = dt.getMinutes();
        const ampm = h >= 12 ? "PM" : "AM";
        const dh = h % 12 === 0 ? 12 : h % 12;
        const dm = String(min).padStart(2, "0");
        matchTime = `${dh}:${dm} ${ampm}`;
      }
      if (!estStart) estStart = matchTime;
    }
  }

  if (schedEnd) {
    const dtEnd = new Date(schedEnd);
    if (!isNaN(dtEnd.getTime()) && !estEnd) {
      const h = dtEnd.getHours();
      const min = dtEnd.getMinutes();
      const ampm = h >= 12 ? "PM" : "AM";
      const dh = h % 12 === 0 ? 12 : h % 12;
      const dm = String(min).padStart(2, "0");
      estEnd = `${dh}:${dm} ${ampm}`;
    }
  }

  return {
    id: raw.id || raw.matchId || `match_${Date.now()}`,
    roundNumber: typeof raw.roundNumber === "number" ? raw.roundNumber : 1,
    roundName: raw.roundName || `Round ${raw.roundNumber || 1}`,
    matchIndex: typeof raw.matchIndex === "number" ? raw.matchIndex : 0,
    playerAId: raw.playerAId || raw.participantAId || raw.teamAId || undefined,
    playerBId: raw.playerBId || raw.participantBId || raw.teamBId || undefined,
    playerAName: raw.playerAName || raw.participantAName || raw.teamAName || "",
    playerBName: raw.playerBName || raw.participantBName || raw.teamBName || "",
    placeholderA: raw.placeholderA || "",
    placeholderB: raw.placeholderB || "",
    scoreA: typeof raw.scoreA === "number" ? raw.scoreA : typeof raw.score1 === "number" ? raw.score1 : 0,
    scoreB: typeof raw.scoreB === "number" ? raw.scoreB : typeof raw.score2 === "number" ? raw.score2 : 0,
    winnerAOrB: raw.winnerAOrB || (raw.winnerId && raw.winnerId === raw.playerAId ? 'A' : raw.winnerId && raw.winnerId === raw.playerBId ? 'B' : undefined),
    winnerId: raw.winnerId || undefined,
    notes: raw.notes || "",
    structuredResult: raw.structuredResult || undefined,
    screenshot: raw.screenshot || undefined,
    screenshots: Array.isArray(raw.screenshots) ? raw.screenshots : [],
    status: statusVal,
    date: matchDate,
    time: matchTime,
    resource: venueName,
    isDelayed: Boolean(raw.isDelayed),
    delayReason: raw.delayReason || "",
    referee: raw.referee || raw.officialId || "",
    refereeId: raw.refereeId || raw.officialAssignments?.[0]?.tournamentOfficial?.userId || raw.officialAssignments?.[0]?.userId || raw.officialAssignments?.[0]?.tournamentOfficialId || undefined,
    officialAssignments: Array.isArray(raw.officialAssignments) ? raw.officialAssignments : undefined,
    isOrganizerManaged: Boolean(raw.isOrganizerManaged || raw.referee === 'ORGANIZER_MANAGED' || raw.referee === 'Organizer Managed'),
    isWalkover: Boolean(raw.isWalkover),
    isForfeit: Boolean(raw.isForfeit),
    internalNotes: raw.internalNotes || "",
    nextMatchId: raw.nextMatchId || undefined,
    nextMatchSlot: raw.nextMatchSlot || undefined,
    losersNextMatchId: raw.losersNextMatchId || undefined,
    losersNextMatchSlot: raw.losersNextMatchSlot || undefined,
    matchFormat: raw.matchFormat || undefined,
    estimatedStartTime: estStart,
    estimatedEndTime: estEnd,
    actualEndTime: raw.actualEndTime || "",
    bracketType: raw.bracketType || undefined,
    matchId: raw.matchId || raw.id,
    matchNumber: raw.matchNumber || undefined,
    slotAFromMatchId: raw.slotAFromMatchId || undefined,
    slotBFromMatchId: raw.slotBFromMatchId || undefined,
    slotAIsLoserSource: Boolean(raw.slotAIsLoserSource),
    slotBIsLoserSource: Boolean(raw.slotBIsLoserSource),
  };
}

export class MatchService implements IMatchService {
  /**
   * Fetch matches from NestJS API
   */
  async getMatches(params?: PaginationQueryParams & { tournamentId?: string }): Promise<PaginatedResponse<Match> | Match[]> {
    try {
      const response = await apiGet<PaginatedResponse<any> | any[]>(
        API_ENDPOINTS.MATCHES.BASE,
        { params }
      );
      if (Array.isArray(response)) {
        return response.map(normalizeMatchDto);
      }
      if (response && Array.isArray((response as PaginatedResponse<any>).items)) {
        return {
          ...response,
          items: response.items.map(normalizeMatchDto),
        };
      }
      return response as any;
    } catch (error: any) {
      console.warn("[MatchService] NestJS getMatches API call failed:", error?.message);
      throw error;
    }
  }

  /**
   * List matches as an array
   */
  async listMatches(tournamentId?: string): Promise<Match[]> {
    try {
      const res = await this.getMatches(tournamentId ? { tournamentId } : undefined);
      if (Array.isArray(res)) return res;
      if (res && Array.isArray((res as PaginatedResponse<Match>).items)) {
        return (res as PaginatedResponse<Match>).items;
      }
      return [];
    } catch (error) {
      console.warn("[MatchService] listMatches fallback to empty array");
      return [];
    }
  }

  /**
   * Get match by ID
   */
  async getMatchById(id: string): Promise<Match | null> {
    return this.getMatch(id);
  }

  async getMatch(id: string): Promise<Match | null> {
    try {
      const response = await apiGet<any>(API_ENDPOINTS.MATCHES.BY_ID(id));
      return response ? normalizeMatchDto(response) : null;
    } catch (error: any) {
      console.warn(`[MatchService] NestJS getMatchById(${id}) failed:`, error?.message);
      return null;
    }
  }

  /**
   * Create new match
   */
  async createMatch(payload: Partial<Match>): Promise<Match> {
    try {
      const response = await apiPost<any>(API_ENDPOINTS.MATCHES.BASE, payload);
      return normalizeMatchDto(response);
    } catch (error: any) {
      console.warn("[MatchService] NestJS createMatch API call failed:", error?.message);
      throw error;
    }
  }

  /**
   * Update match
   */
  async updateMatch(id: string, payload: Partial<Match>): Promise<Match> {
    try {
      const response = await apiPatch<any>(API_ENDPOINTS.MATCHES.BY_ID(id), payload);
      return normalizeMatchDto(response);
    } catch (error: any) {
      try {
        const response = await apiPut<any>(API_ENDPOINTS.MATCHES.BY_ID(id), payload);
        return normalizeMatchDto(response);
      } catch (putErr: any) {
        console.warn(`[MatchService] NestJS updateMatch(${id}) failed:`, putErr?.message);
        throw putErr;
      }
    }
  }

  /**
   * Delete match
   */
  async deleteMatch(id: string): Promise<void> {
    try {
      await apiDelete(API_ENDPOINTS.MATCHES.BY_ID(id));
    } catch (error: any) {
      console.warn(`[MatchService] NestJS deleteMatch(${id}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Submit match score
   */
  async submitScore(payload: SubmitScoreDto): Promise<Match | { status: string; message: string; submission: any }> {
    try {
      const isUuid = (str: any) => typeof str === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(str);
      const mObj = payload.match;

      let matchId = payload.matchId;
      if (!isUuid(matchId)) {
        if (mObj && isUuid(mObj.matchId)) {
          matchId = mObj.matchId;
        } else if (mObj && isUuid(mObj.id)) {
          matchId = mObj.id;
        }
      }

      const playerOneScore = typeof payload.scoreA === "number" ? payload.scoreA : typeof payload.score1 === "number" ? payload.score1 : (payload as any).playerOneScore ?? 0;
      const playerTwoScore = typeof payload.scoreB === "number" ? payload.scoreB : typeof payload.score2 === "number" ? payload.score2 : (payload as any).playerTwoScore ?? 0;

      const body: any = { playerOneScore, playerTwoScore };
      if (payload.winnerAOrB) body.winnerAOrB = payload.winnerAOrB;
      if (payload.notes) body.notes = payload.notes;
      if (payload.screenshot) body.screenshot = payload.screenshot;
      if (payload.screenshots) body.screenshots = payload.screenshots;
      if (payload.structuredResult) body.structuredResult = payload.structuredResult;

      // Safe reconciliation fields for legacy/client-generated match IDs
      const tId = payload.tournamentId || mObj?.tournamentId;
      if (tId) body.tournamentId = tId;
      if (payload.matchId) body.originalMatchId = payload.matchId;
      if (matchId) body.matchId = matchId;
      if (mObj?.roundNumber ?? payload.round !== undefined) body.round = mObj?.roundNumber ?? payload.round;
      if (mObj?.matchNumber ?? payload.matchNumber !== undefined) body.matchNumber = mObj?.matchNumber ?? payload.matchNumber;
      if (mObj?.bracketType) body.bracketSide = mObj.bracketType.toUpperCase();
      else if (payload.bracketSide) body.bracketSide = payload.bracketSide;
      if (mObj?.groupId || payload.groupId) body.groupId = mObj?.groupId || payload.groupId;
      if (mObj?.playerAId || payload.playerOneRegistrationId) body.playerOneRegistrationId = mObj?.playerAId || payload.playerOneRegistrationId;
      if (mObj?.playerBId || payload.playerTwoRegistrationId) body.playerTwoRegistrationId = mObj?.playerBId || payload.playerTwoRegistrationId;

      const response = await apiPost<any>(API_ENDPOINTS.MATCHES.SUBMIT_SCORE(matchId), body);
      if (response && response.status === 'PENDING') {
        return response;
      }
      const normalized = normalizeMatchDto(response);
      if (mObj && normalized?.id) {
        mObj.id = normalized.id;
        mObj.matchId = normalized.id;
      }
      return normalized;
    } catch (error: any) {
      console.warn(`[MatchService] NestJS submitScore(${payload.matchId}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Fetch all score submissions for a match (Organizer or Admin)
   */
  async getMatchSubmissions(matchId: string): Promise<MatchScoreSubmission[]> {
    try {
      const response = await apiGet<MatchScoreSubmission[]>(API_ENDPOINTS.MATCHES.SUBMISSIONS(matchId));
      return Array.isArray(response) ? response : [];
    } catch (error: any) {
      console.warn(`[MatchService] NestJS getMatchSubmissions(${matchId}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Approve a pending score submission and finalize match (Organizer or Admin)
   */
  async approveScoreSubmission(matchId: string, submissionId: string): Promise<{ message: string; submission: MatchScoreSubmission; match: any }> {
    try {
      const response = await apiPost<any>(API_ENDPOINTS.MATCHES.APPROVE_SUBMISSION(matchId, submissionId), {});
      return {
        message: response?.message || 'Score submission approved and match completed successfully.',
        submission: response?.submission,
        match: response?.match ? normalizeMatchDto(response.match) : response?.match,
      };
    } catch (error: any) {
      console.warn(`[MatchService] NestJS approveScoreSubmission(${matchId}, ${submissionId}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Reject a pending score submission with a reason (Organizer or Admin)
   */
  async rejectScoreSubmission(matchId: string, submissionId: string, reason: string): Promise<{ rejectedSubmission: MatchScoreSubmission; tournamentId: string }> {
    try {
      const response = await apiPost<any>(API_ENDPOINTS.MATCHES.REJECT_SUBMISSION(matchId, submissionId), { reason });
      return response;
    } catch (error: any) {
      console.warn(`[MatchService] NestJS rejectScoreSubmission(${matchId}, ${submissionId}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Complete match on backend
   */
  async completeMatch(payload: { matchId: string; winnerId?: string; winnerAOrB?: 'A' | 'B' | 'draw'; scoreA?: number; scoreB?: number; notes?: string }): Promise<Match> {
    try {
      const matchId = payload.matchId;
      const response = await apiPost<any>(API_ENDPOINTS.MATCHES.COMPLETE(matchId), payload);
      return normalizeMatchDto(response);
    } catch (error: any) {
      console.warn(`[MatchService] NestJS completeMatch(${payload.matchId}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Reset / revert a completed match result on backend
   */
  async resetMatch(matchId: string): Promise<Match> {
    try {
      const response = await apiPost<any>(API_ENDPOINTS.MATCHES.RESET(matchId), {});
      return normalizeMatchDto(response);
    } catch (error: any) {
      console.warn(`[MatchService] NestJS resetMatch(${matchId}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Revert match alias
   */
  async revertMatch(matchId: string): Promise<Match> {
    return this.resetMatch(matchId);
  }

  /**
   * Report match dispute
   */
  async disputeMatch(payload: DisputeMatchDto): Promise<Match> {
    try {
      const matchId = payload.matchId;
      const body = {
        reason: payload.reason,
        evidenceUrls: payload.evidenceUrls || (payload as any).screenshots || [],
      };
      const response = await apiPost<any>(API_ENDPOINTS.MATCHES.DISPUTE(matchId), body);
      return normalizeMatchDto(response);
    } catch (error: any) {
      console.warn(`[MatchService] NestJS disputeMatch(${payload.matchId}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Assign official referee to match
   */
  async assignOfficial(matchId: string, officialId: string): Promise<Match> {
    try {
      const response = await apiPost<any>(API_ENDPOINTS.MATCHES.OFFICIAL_ASSIGNMENT(matchId), { officialId });
      return normalizeMatchDto(response);
    } catch (error: any) {
      console.warn(`[MatchService] NestJS assignOfficial(${matchId}, ${officialId}) failed:`, error?.message);
      return this.updateMatch(matchId, { referee: officialId });
    }
  }

  /**
   * Get match timeline/events
   */
  async getTimeline(id: string): Promise<any> {
    try {
      const response = await apiGet<any>(API_ENDPOINTS.MATCHES.TIMELINE(id));
      return response;
    } catch (error: any) {
      console.warn(`[MatchService] NestJS getTimeline(${id}) failed:`, error?.message);
      return [];
    }
  }

  /**
   * Get tournament bracket via bracket endpoint
   */
  async getBracket(tournamentId: string): Promise<any> {
    try {
      const response = await apiGet<any>(API_ENDPOINTS.TOURNAMENTS.BRACKET(tournamentId));
      return response;
    } catch (error: any) {
      console.warn(`[MatchService] NestJS getBracket(${tournamentId}) failed:`, error?.message);
      return null;
    }
  }

  /**
   * Advance tournament winner
   */
  async advanceWinner(tournamentId: string): Promise<any> {
    try {
      const response = await apiPost<any>(API_ENDPOINTS.TOURNAMENTS.ADVANCE(tournamentId));
      return response;
    } catch (error: any) {
      console.warn(`[MatchService] NestJS advanceWinner(${tournamentId}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Batch schedule matches with calendar date, times, and venue/resource
   */
  async scheduleBatch(tournamentId: string, schedules: any[]): Promise<any> {
    try {
      const response = await apiPost<any>(API_ENDPOINTS.MATCHES.SCHEDULE_BATCH(tournamentId), { schedules });
      return response;
    } catch (error: any) {
      console.warn(`[MatchService] NestJS scheduleBatch failed, falling back to individual updates:`, error?.message);
      const results = await Promise.allSettled(
        schedules.map(item => this.updateMatch(item.matchId || item.id, item))
      );
      return {
        success: true,
        count: results.filter(r => r.status === 'fulfilled').length,
        total: schedules.length
      };
    }
  }
}

export const matchService = new MatchService();

