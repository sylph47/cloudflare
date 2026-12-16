/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type NotificationRecipientType = 'Player' | 'Organizer' | 'Referee';

export type NotificationCategory =
  | 'Registration'
  | 'Check-in'
  | 'Tournament'
  | 'Bracket'
  | 'Match'
  | 'Stage'
  | 'Result'
  | 'Qualification'
  | 'Dispute'
  | 'Team'
  | 'System'
  | 'Announcement'
  | 'Organizer';

export type NotificationPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';

export interface AppNotification {
  id: string;
  recipientId?: string; // userId, optional for backwards compatibility
  userId?: string; // For backwards compatibility
  recipientType?: NotificationRecipientType; // optional for backwards compatibility
  title: string;
  message: string;
  category: NotificationCategory;
  priority?: NotificationPriority; // optional for backwards compatibility
  actionLabel?: string;
  actionRoute?: string;
  relatedTournamentId?: string;
  relatedMatchId?: string;
  relatedStageId?: string;
  tournamentId?: string; // For backwards compatibility
  teamId?: string; // For backwards compatibility
  matchId?: string; // For backwards compatibility
  icon?: string; // Icon name from lucide-react or custom keyword
  createdAt: string;
  readAt?: string; // ISO string, undefined means unread
  expiresAt?: string;
  isRead?: boolean; // For backwards compatibility
  isArchived?: boolean; // For backwards compatibility
  metadata?: Record<string, any>;
}

export interface NotificationPreferences {
  matchReminders: boolean;
  tournamentAnnouncements: boolean;
  teamUpdates: boolean;
  results: boolean;
  qualification: boolean;
  organizerAnnouncements: boolean;
}

export const DEFAULT_PREFERENCES: NotificationPreferences = {
  matchReminders: true,
  tournamentAnnouncements: true,
  teamUpdates: true,
  results: true,
  qualification: true,
  organizerAnnouncements: true,
};
