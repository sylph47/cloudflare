import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { NotificationType, NotificationStatus } from '@prisma/client';
import { UpdateNotificationPreferencesDto } from './dto/update-preferences.dto';
import { WebhooksService } from '../webhooks/webhooks.service';
import { WebhookEvent } from '../webhooks/dto/create-webhook.dto';
import { CacheService } from '../cache/cache.service';

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly webhooksService: WebhooksService,
    private readonly cacheService: CacheService,
  ) {}

  /**
   * Main notification sender method.
   * Can be invoked internally across modules to send in-app notifications.
   * It respects preferences and prevents duplicates.
   */
  async notify(
    recipientId: string,
    type: NotificationType,
    title: string,
    message: string,
    extra?: {
      tournamentId?: string;
      matchId?: string;
      registrationId?: string;
      eventKey?: string;
    }
  ) {
    // 1. Verify recipient exists
    const userExists = await this.prisma.user.findUnique({
      where: { id: recipientId },
    });
    if (!userExists) {
      return null;
    }

    // 2. Respect NotificationPreference
    const preference = await this.prisma.notificationPreference.findUnique({
      where: {
        userId_eventType: {
          userId: recipientId,
          eventType: type,
        },
      },
    });

    if (preference && !preference.enabled) {
      return null;
    }

    // 3. Establish stable eventKey whenever applicable (e.g. registration events)
    let eventKey: string | null = extra?.eventKey || null;
    if (!eventKey) {
      if (
        type === NotificationType.REGISTRATION_APPROVED ||
        type === NotificationType.REGISTRATION_REJECTED ||
        (type as any) === 'REGISTRATION_SUBMITTED'
      ) {
        // Use actual registration ID whenever available so separate registration attempts
        // (or distinct registrations) have separate event identities
        const qualifier = extra?.registrationId || extra?.tournamentId || 'global';
        eventKey = `reg:${type}:${qualifier}`;
      } else if (extra?.matchId) {
        eventKey = `match:${extra.matchId}:${type}:${title}:${message}`;
      }
    }

    // 4. Narrow deduplication for identical events:
    // - If eventKey is present: check by recipientId and eventKey.
    // - Otherwise: deduplicate ONLY if identical type, tournamentId, matchId, title, AND message
    //   were already sent recently (within 5 minutes). Distinct legitimate notifications with different
    //   titles/messages are NOT suppressed!
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    const duplicate = await this.prisma.notification.findFirst({
      where: eventKey
        ? {
            recipientId,
            eventKey,
          }
        : {
            recipientId,
            type,
            matchId: extra?.matchId || null,
            tournamentId: extra?.tournamentId || null,
            title,
            message,
            createdAt: { gte: fiveMinutesAgo },
          },
    });

    if (duplicate) {
      return duplicate;
    }

    // 5. Create and persist notification with database-level concurrency protection
    try {
      const notification = await this.prisma.notification.create({
        data: {
          recipientId,
          type,
          title,
          message,
          eventKey,
          tournamentId: extra?.tournamentId || null,
          matchId: extra?.matchId || null,
          status: NotificationStatus.SENT,
        },
      });

      // 6. Trigger Webhook Event if a tournament is associated
      if (extra?.tournamentId) {
        this.triggerWebhookEvent(type, extra.tournamentId, recipientId, extra.matchId).catch(() => {});
        this.cacheService.invalidateTournament(extra.tournamentId).catch(() => {});
      }

      return notification;
    } catch (err: any) {
      // If concurrent insertion occurred (e.g., P2002 on unique eventKey), return the existing notification
      const existing = await this.prisma.notification.findFirst({
        where: eventKey
          ? { recipientId, eventKey }
          : {
              recipientId,
              type,
              tournamentId: extra?.tournamentId || null,
              title,
              message,
            },
        orderBy: { createdAt: 'desc' },
      });
      if (existing) {
        return existing;
      }
      throw err;
    }
  }

  /**
   * List notifications for the current user.
   */
  async listNotifications(userId: string) {
    return this.prisma.notification.findMany({
      where: { recipientId: userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Mark notification as read.
   */
  async markAsRead(notificationId: string, userId: string) {
    const notification = await this.prisma.notification.findUnique({
      where: { id: notificationId },
    });

    if (!notification) {
      throw new NotFoundException(`Notification with ID ${notificationId} not found.`);
    }

    // Validation: Users may only access their own notifications.
    if (notification.recipientId !== userId) {
      throw new ForbiddenException('You may only access your own notifications.');
    }

    return this.prisma.notification.update({
      where: { id: notificationId },
      data: {
        status: NotificationStatus.READ,
        readAt: new Date(),
      },
    });
  }

  /**
   * Mark all notifications as read.
   */
  async markAllAsRead(userId: string) {
    return this.prisma.notification.updateMany({
      where: {
        recipientId: userId,
        status: { not: NotificationStatus.READ },
      },
      data: {
        status: NotificationStatus.READ,
        readAt: new Date(),
      },
    });
  }

  /**
   * Get notification preferences for the current user.
   */
  async getPreferences(userId: string) {
    const existing = await this.prisma.notificationPreference.findMany({
      where: { userId },
    });

    const map = new Map(existing.map((p) => [p.eventType, p.enabled]));

    return Object.values(NotificationType).map((type) => ({
      eventType: type,
      enabled: map.has(type) ? map.get(type)! : true,
    }));
  }

  /**
   * Update notification preferences.
   */
  async updatePreferences(userId: string, dto: UpdateNotificationPreferencesDto) {
    const results: any[] = [];
    for (const pref of dto.preferences) {
      const updated = await this.prisma.notificationPreference.upsert({
        where: {
          userId_eventType: {
            userId,
            eventType: pref.eventType,
          },
        },
        create: {
          userId,
          eventType: pref.eventType,
          enabled: pref.enabled,
        },
        update: {
          enabled: pref.enabled,
        },
      });
      results.push(updated);
    }
    return results;
  }

  /**
   * Translates internal NotificationType to WebhookEvent and retrieves full database payload
   */
  private async triggerWebhookEvent(
    type: NotificationType,
    tournamentId: string,
    recipientId: string,
    matchId?: string,
  ) {
    let event: WebhookEvent | null = null;
    let payload: any = null;

    switch (type) {
      case NotificationType.REGISTRATION_APPROVED:
        event = WebhookEvent.REGISTRATION_APPROVED;
        payload = await this.prisma.registration.findFirst({
          where: {
            tournamentId,
            playerProfile: {
              userId: recipientId,
            },
          },
          include: { playerProfile: true },
        });
        break;

      case NotificationType.REGISTRATION_REJECTED:
        event = WebhookEvent.REGISTRATION_REJECTED;
        payload = await this.prisma.registration.findFirst({
          where: {
            tournamentId,
            playerProfile: {
              userId: recipientId,
            },
          },
          include: { playerProfile: true },
        });
        break;

      case NotificationType.MATCH_SCHEDULED:
      case NotificationType.MATCH_RESCHEDULED:
        event = WebhookEvent.MATCH_SCHEDULED;
        if (matchId) {
          payload = await this.prisma.bracketMatch.findUnique({
            where: { id: matchId },
            include: {
              schedules: {
                include: { venue: true },
              },
            },
          });
        }
        break;

      case NotificationType.MATCH_COMPLETED:
        event = WebhookEvent.MATCH_COMPLETED;
        if (matchId) {
          payload = await this.prisma.bracketMatch.findUnique({
            where: { id: matchId },
          });
        }
        break;

      case NotificationType.DISPUTE_SUBMITTED:
        event = WebhookEvent.DISPUTE_SUBMITTED;
        if (matchId) {
          payload = await this.prisma.matchDispute.findFirst({
            where: { matchId },
            orderBy: { createdAt: 'desc' },
          });
        }
        break;

      case NotificationType.DISPUTE_RESOLVED:
        event = WebhookEvent.DISPUTE_RESOLVED;
        if (matchId) {
          payload = await this.prisma.matchDispute.findFirst({
            where: { matchId },
            orderBy: { updatedAt: 'desc' },
          });
        }
        break;

      case NotificationType.TOURNAMENT_COMPLETED:
        event = WebhookEvent.TOURNAMENT_COMPLETED;
        payload = await this.prisma.tournament.findUnique({
          where: { id: tournamentId },
          include: { settings: true, branding: true, metadata: true },
        });
        break;
    }

    if (event) {
      await this.webhooksService.trigger(event, tournamentId, payload || { tournamentId, recipientId, matchId });
    }
  }
}
