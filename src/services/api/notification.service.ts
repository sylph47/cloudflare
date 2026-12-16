/**
 * Notification Service Placeholder
 * Future NestJS endpoint integration
 */

import { apiClient } from "../../api/client";
import { API_ENDPOINTS } from "../../api/endpoints";
import { PaginatedResponse, PaginationQueryParams, ApiResponse } from "../../api/types";
import { AppNotification, DEFAULT_PREFERENCES, NotificationPreferences, NotificationCategory } from "../../notificationTypes";

export interface INotificationService {
  getNotifications(params?: PaginationQueryParams): Promise<PaginatedResponse<AppNotification>>;
  markAsRead(notificationId: string): Promise<void>;
  markAllAsRead(): Promise<void>;
  deleteNotification(notificationId: string): Promise<void>;
  getPreferences(): Promise<NotificationPreferences>;
  updatePreferences(preferences: Partial<NotificationPreferences>): Promise<NotificationPreferences>;
  createNotification(notification: Partial<AppNotification>): Promise<AppNotification>;
}

export function normalizeNotification(raw: any): AppNotification {
  if (!raw || typeof raw !== "object") {
    return raw;
  }
  let category: NotificationCategory = raw.category || "System";
  const type = String(raw.type || "").toUpperCase();

  const rawTitleLower = String(raw.title || "").toLowerCase();
  if (type.startsWith("REGISTRATION_")) {
    category = "Registration";
  } else if (type.startsWith("CHECK_IN_")) {
    category = "Check-in";
  } else if (type.startsWith("MATCH_") || type.startsWith("SCORE_SUBMISSION_") || rawTitleLower.includes("score submission")) {
    category = "Match";
  } else if (type.startsWith("DISPUTE_")) {
    category = "Dispute";
  } else if (type.startsWith("TOURNAMENT_")) {
    category = "Tournament";
  }

  const isRead = raw.isRead !== undefined ? Boolean(raw.isRead) : (raw.status === "READ" || Boolean(raw.readAt));

  // Extract registrationId from eventKey if present e.g. "reg:REGISTRATION_SUBMITTED:abc-123"
  let registrationId = raw.registrationId;
  if (!registrationId && raw.eventKey && typeof raw.eventKey === "string" && raw.eventKey.startsWith("reg:")) {
    const parts = raw.eventKey.split(":");
    if (parts.length >= 3 && parts[2] !== "global") {
      registrationId = parts[2];
    }
  }

  const tournamentId = raw.tournamentId || raw.relatedTournamentId || raw.metadata?.tournamentId;
  const matchId = raw.matchId || raw.relatedMatchId || raw.metadata?.matchId;

  // Derive sensible default actionLabel & actionRoute if not explicitly provided
  let actionLabel = raw.actionLabel;
  let actionRoute = raw.actionRoute;

  const isScoreSubmission = type.startsWith("SCORE_SUBMISSION_") || rawTitleLower.includes("score submission");

  if (!actionLabel) {
    if (isScoreSubmission) {
      actionLabel = "Review Submission";
    } else if (category === "Match" && matchId) {
      actionLabel = "View Match";
    } else if (category === "Registration") {
      actionLabel = "Manage Registrations";
    } else if (tournamentId) {
      actionLabel = "View Tournament";
    }
  }

  if (!actionRoute) {
    if (tournamentId && matchId) {
      actionRoute = `/tournament/${tournamentId}?match=${matchId}`;
    } else if (tournamentId) {
      if (category === "Registration") {
        actionRoute = `/tournament/${tournamentId}?tab=registrations`;
      } else {
        actionRoute = `/tournament/${tournamentId}`;
      }
    }
  }

  return {
    id: raw.id,
    recipientId: raw.recipientId || raw.userId,
    userId: raw.recipientId || raw.userId,
    recipientType: raw.recipientType,
    title: raw.title || "Notification",
    message: raw.message || "",
    category,
    priority: raw.priority || "NORMAL",
    actionLabel,
    actionRoute,
    relatedTournamentId: tournamentId,
    relatedMatchId: matchId,
    tournamentId,
    matchId,
    teamId: raw.teamId,
    icon: raw.icon || (category === "Registration" ? "ClipboardList" : category === "Match" ? "Gamepad2" : undefined),
    createdAt: raw.createdAt ? new Date(raw.createdAt).toISOString() : new Date().toISOString(),
    readAt: raw.readAt ? new Date(raw.readAt).toISOString() : undefined,
    isRead,
    isArchived: Boolean(raw.isArchived),
    metadata: {
      ...(raw.metadata || {}),
      tournamentId,
      matchId,
      registrationId: registrationId || raw.metadata?.registrationId,
    },
  };
}

export class NotificationService implements INotificationService {
  async getNotifications(params?: PaginationQueryParams): Promise<PaginatedResponse<AppNotification>> {
    try {
      const response = await apiClient.get<ApiResponse<PaginatedResponse<AppNotification>> | PaginatedResponse<AppNotification>>(
        API_ENDPOINTS.NOTIFICATIONS.BASE,
        { params }
      );
      const data = (response as any).data || response;
      if (data && typeof data === "object" && "items" in (data as any) && Array.isArray((data as any).items)) {
        const items = ((data as any).items as any[]).map(normalizeNotification);
        return {
          ...data,
          items,
        };
      }
      if (data && typeof data === "object" && "data" in (data as any) && Array.isArray((data as any).data)) {
        const items = ((data as any).data as any[]).map(normalizeNotification);
        return {
          items,
          total: items.length,
          page: params?.page || 1,
          pageSize: params?.limit || 20,
          totalPages: 1,
          hasNext: false,
          hasPrev: false,
        };
      }
      const rawArray = Array.isArray(data) ? data : [];
      const items = rawArray.map(normalizeNotification);
      return {
        items,
        total: items.length,
        page: params?.page || 1,
        pageSize: params?.limit || 20,
        totalPages: 1,
        hasNext: false,
        hasPrev: false,
      };
    } catch (error: any) {
      console.warn("[NotificationService] getNotifications API call failed, falling back to empty response:", error?.message || error);
      return {
        items: [],
        total: 0,
        page: params?.page || 1,
        pageSize: params?.limit || 20,
        totalPages: 1,
        hasNext: false,
        hasPrev: false,
      };
    }
  }

  async markAsRead(notificationId: string): Promise<void> {
    try {
      await apiClient.patch(API_ENDPOINTS.NOTIFICATIONS.MARK_READ(notificationId));
    } catch (error: any) {
      console.warn(`[NotificationService] markAsRead failed for "${notificationId}":`, error?.message || error);
    }
  }

  async markAllAsRead(): Promise<void> {
    try {
      await apiClient.patch(API_ENDPOINTS.NOTIFICATIONS.MARK_ALL_READ);
    } catch (error: any) {
      console.warn("[NotificationService] markAllAsRead failed:", error?.message || error);
    }
  }

  async deleteNotification(notificationId: string): Promise<void> {
    try {
      await apiClient.delete(`${API_ENDPOINTS.NOTIFICATIONS.BASE}/${encodeURIComponent(notificationId)}`);
    } catch (error: any) {
      console.warn(`[NotificationService] deleteNotification failed for "${notificationId}":`, error?.message || error);
    }
  }

  async getPreferences(): Promise<NotificationPreferences> {
    try {
      const response = await apiClient.get<ApiResponse<NotificationPreferences> | NotificationPreferences>(
        API_ENDPOINTS.NOTIFICATIONS.PREFERENCES
      );
      const data = (response as any).data || response;
      if (data && typeof data === "object" && "matchReminders" in (data as any)) {
        return data as unknown as NotificationPreferences;
      }
      return DEFAULT_PREFERENCES;
    } catch (error: any) {
      console.warn("[NotificationService] getPreferences failed, using defaults:", error?.message || error);
      return DEFAULT_PREFERENCES;
    }
  }

  async updatePreferences(preferences: Partial<NotificationPreferences>): Promise<NotificationPreferences> {
    try {
      const response = await apiClient.put<ApiResponse<NotificationPreferences> | NotificationPreferences>(
        API_ENDPOINTS.NOTIFICATIONS.PREFERENCES,
        preferences
      );
      const data = (response as any).data || response;
      if (data && typeof data === "object" && "matchReminders" in (data as any)) {
        return data as unknown as NotificationPreferences;
      }
      return { ...DEFAULT_PREFERENCES, ...preferences };
    } catch (error: any) {
      console.warn("[NotificationService] updatePreferences failed:", error?.message || error);
      return { ...DEFAULT_PREFERENCES, ...preferences };
    }
  }

  async createNotification(notification: Partial<AppNotification>): Promise<AppNotification> {
    const newNotif: AppNotification = {
      id: notification.id || `notif_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      title: notification.title || "Notification",
      message: notification.message || "",
      category: notification.category || "System",
      priority: notification.priority || "NORMAL",
      createdAt: notification.createdAt || new Date().toISOString(),
      ...notification,
    };

    try {
      const response = await apiClient.post<ApiResponse<AppNotification> | AppNotification>(
        API_ENDPOINTS.NOTIFICATIONS.BASE,
        newNotif
      );
      const data = (response as any).data || response;
      if (data && typeof data === "object" && "id" in (data as any)) {
        return data as unknown as AppNotification;
      }
    } catch (error: any) {
      console.warn("[NotificationService] createNotification API call failed, returning optimistic model:", error?.message || error);
    }

    return newNotif;
  }
}

export const notificationService = new NotificationService();

