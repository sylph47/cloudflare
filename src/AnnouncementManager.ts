/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { eventDispatcher } from "./notificationEvents";
import { AppNotification, NotificationPriority } from "./notificationTypes";

export interface BroadcastAnnouncement {
  id: string;
  tournamentId: string;
  tournamentName: string;
  scope: 'all' | 'stage' | 'round' | 'group' | 'players' | 'teams' | 'referees';
  scopeId?: string; // ID of the specific target (e.g. Stage 1, Round 3)
  targetLabel?: string; // Readable name of target (e.g., "Semifinals", "Apex Gaming")
  targetIds?: string[]; // Specific participant user/team IDs if narrow scope
  message: string;
  priority: NotificationPriority;
  createdAt: string;
  senderName: string;
}

export class AnnouncementManager {
  private static announcements: BroadcastAnnouncement[] = [];

  /**
   * Broadcasts a new announcement and distributes it as notification events.
   */
  public static createBroadcast(announcement: Omit<BroadcastAnnouncement, 'id' | 'createdAt'>): BroadcastAnnouncement {
    const newBroadcast: BroadcastAnnouncement = {
      ...announcement,
      id: `broadcast-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      createdAt: new Date().toISOString()
    };

    this.announcements.unshift(newBroadcast);

    // Formulate a beautiful and descriptive title based on the priority and scope
    let prefix = "📢 Announcement";
    if (newBroadcast.priority === 'CRITICAL') {
      prefix = "🚨 CRITICAL BROADCAST";
    } else if (newBroadcast.priority === 'HIGH') {
      prefix = "⚠️ Important Broadcast";
    }

    let titleSuffix = "";
    if (newBroadcast.scope !== 'all') {
      titleSuffix = ` [To ${newBroadcast.scope.charAt(0).toUpperCase() + newBroadcast.scope.slice(1)}`;
      if (newBroadcast.targetLabel) {
        titleSuffix += `: ${newBroadcast.targetLabel}`;
      }
      titleSuffix += `]`;
    }

    const title = `${prefix}${titleSuffix} - ${newBroadcast.tournamentName}`;

    // Map targeted user roles
    let recipientType: 'Player' | 'Organizer' | 'Referee' = 'Player';
    if (newBroadcast.scope === 'referees') {
      recipientType = 'Referee';
    }

    // Dispatch the notification event to the dispatcher
    // This will broadcast to all active listeners in the application
    eventDispatcher.emit({
      type: 'SYSTEM_ALERT', // Or mapping it dynamically to trigger custom flows
      timestamp: newBroadcast.createdAt,
      recipientId: newBroadcast.scope === 'all' ? 'all' : (newBroadcast.targetIds && newBroadcast.targetIds.length === 1 ? newBroadcast.targetIds[0] : 'all'),
      recipientType,
      title,
      message: newBroadcast.message,
      relatedTournamentId: newBroadcast.tournamentId,
      priority: newBroadcast.priority,
      actionLabel: 'View Tournament',
      actionRoute: `/tournament/${newBroadcast.tournamentId}?tab=overview`,
      metadata: {
        broadcastId: newBroadcast.id,
        scope: newBroadcast.scope,
        scopeId: newBroadcast.scopeId,
        priority: newBroadcast.priority,
        sender: newBroadcast.senderName
      }
    });

    return newBroadcast;
  }

  /**
   * Get all broadcasts for a tournament
   */
  public static getBroadcasts(tournamentId: string): BroadcastAnnouncement[] {
    return this.announcements.filter(b => b.tournamentId === tournamentId);
  }

  /**
   * Seed some starting mock broadcasts for the showcase/demos
   */
  public static seedMockBroadcasts(): BroadcastAnnouncement[] {
    if (this.announcements.length > 0) return this.announcements;

    const mockData: BroadcastAnnouncement[] = [
      {
        id: "b-1",
        tournamentId: "demo-t-1-single",
        tournamentName: "Valorant Showcase Masters",
        scope: "all",
        message: "Welcome to Valorant Showcase Masters! Double check that your rosters are checked in. Round 1 starts in 10 minutes.",
        priority: "HIGH",
        createdAt: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
        senderName: "Chief Organizer"
      },
      {
        id: "b-2",
        tournamentId: "demo-t-1-single",
        tournamentName: "Valorant Showcase Masters",
        scope: "referees",
        targetLabel: "Referees",
        message: "All Referees please log into the admin console. A score conflict dispute has been opened for Match #18.",
        priority: "CRITICAL",
        createdAt: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
        senderName: "System Auditor"
      },
      {
        id: "b-3",
        tournamentId: "demo-t-2-double",
        tournamentName: "Rocket League Pro Cup",
        scope: "round",
        scopeId: "round-2",
        targetLabel: "Winners Semifinals",
        message: "Winners Semifinals matches are now live. Report your game scores with screenshot evidence directly within the active match details card.",
        priority: "NORMAL",
        createdAt: new Date(Date.now() - 1000 * 60 * 10).toISOString(),
        senderName: "Bracket Ref"
      }
    ];

    this.announcements = mockData;
    return this.announcements;
  }
}
