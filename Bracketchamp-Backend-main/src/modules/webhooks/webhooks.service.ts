import { Injectable, NotFoundException, ForbiddenException, ConflictException, Logger, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { CreateWebhookDto, WebhookEvent } from './dto/create-webhook.dto';
import { UpdateWebhookDto } from './dto/update-webhook.dto';
import { Role, User } from '@prisma/client';
import * as crypto from 'crypto';

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Helper to verify if the user has permission to manage a tournament's webhooks.
   * Admins have full access. Organizers must own the tournament.
   */
  private async checkTournamentAccess(user: User, tournamentId: string) {
    if (user.role === Role.ADMIN) {
      return;
    }

    if (user.role !== Role.ORGANIZER) {
      throw new ForbiddenException('Only organizers and admins can manage webhooks');
    }

    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: { organizerProfile: true },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    if (tournament.organizerProfile.userId !== user.id) {
      throw new ForbiddenException('You do not have permission to manage webhooks for this tournament');
    }
  }

  async create(user: User, dto: CreateWebhookDto) {
    // 1. Verify permissions
    await this.checkTournamentAccess(user, dto.tournamentId);

    // 2. Prevent duplicate webhook registrations for the same URL and tournament
    const existing = await this.prisma.webhook.findFirst({
      where: {
        tournamentId: dto.tournamentId,
        url: dto.url,
      },
    });

    if (existing) {
      throw new ConflictException('A webhook for this URL is already registered for this tournament');
    }

    // 3. Generate a secure random signing secret
    const secret = 'whsec_' + crypto.randomBytes(24).toString('hex');

    // 4. Create and persist
    return this.prisma.webhook.create({
      data: {
        tournamentId: dto.tournamentId,
        url: dto.url,
        secret,
        enabled: dto.enabled !== undefined ? dto.enabled : true,
        subscribedEvents: dto.subscribedEvents,
      },
    });
  }

  async findAll(user: User, tournamentId?: string) {
    if (!tournamentId) {
      // If no tournamentId is specified, admins can list all, organizers can only list their own
      if (user.role === Role.ADMIN) {
        return this.prisma.webhook.findMany();
      }

      // Find all tournaments owned by this organizer
      const organizerProfile = await this.prisma.organizerProfile.findUnique({
        where: { userId: user.id },
      });

      if (!organizerProfile) {
        return [];
      }

      return this.prisma.webhook.findMany({
        where: {
          tournament: {
            organizerProfileId: organizerProfile.id,
          },
        },
      });
    }

    // If tournamentId is provided, check permission
    await this.checkTournamentAccess(user, tournamentId);

    return this.prisma.webhook.findMany({
      where: { tournamentId },
    });
  }

  async findOne(user: User, id: string) {
    const webhook = await this.prisma.webhook.findUnique({
      where: { id },
    });

    if (!webhook) {
      throw new NotFoundException(`Webhook with ID ${id} not found`);
    }

    await this.checkTournamentAccess(user, webhook.tournamentId);

    return webhook;
  }

  async update(user: User, id: string, dto: UpdateWebhookDto) {
    const webhook = await this.prisma.webhook.findUnique({
      where: { id },
    });

    if (!webhook) {
      throw new NotFoundException(`Webhook with ID ${id} not found`);
    }

    await this.checkTournamentAccess(user, webhook.tournamentId);

    // If URL is being updated, verify uniqueness
    if (dto.url && dto.url !== webhook.url) {
      const duplicate = await this.prisma.webhook.findFirst({
        where: {
          tournamentId: webhook.tournamentId,
          url: dto.url,
        },
      });

      if (duplicate) {
        throw new ConflictException('A webhook for this URL is already registered for this tournament');
      }
    }

    return this.prisma.webhook.update({
      where: { id },
      data: {
        url: dto.url,
        enabled: dto.enabled,
        subscribedEvents: dto.subscribedEvents,
      },
    });
  }

  async delete(user: User, id: string) {
    const webhook = await this.prisma.webhook.findUnique({
      where: { id },
    });

    if (!webhook) {
      throw new NotFoundException(`Webhook with ID ${id} not found`);
    }

    await this.checkTournamentAccess(user, webhook.tournamentId);

    await this.prisma.webhook.delete({
      where: { id },
    });

    return { message: 'Webhook deleted successfully' };
  }

  /**
   * Reusable method to dispatch outbound webhook deliveries asynchronously (fire-and-forget).
   */
  async trigger(event: WebhookEvent, tournamentId: string, data: any) {
    // 1. Fetch all enabled webhooks for this tournament
    const webhooks = await this.prisma.webhook.findMany({
      where: {
        tournamentId,
        enabled: true,
      },
    });

    if (webhooks.length === 0) {
      return;
    }

    // 2. Filter webhooks that are subscribed to this event
    const subscribedWebhooks = webhooks.filter((wh) => {
      const events = wh.subscribedEvents as string[];
      return Array.isArray(events) && events.includes(event);
    });

    if (subscribedWebhooks.length === 0) {
      return;
    }

    this.logger.log(`Dispatching webhook event "${event}" to ${subscribedWebhooks.length} subscribers`);

    // 3. Send deliveries in background (fire-and-forget)
    for (const webhook of subscribedWebhooks) {
      const payload = {
        id: crypto.randomUUID(),
        event,
        timestamp: new Date().toISOString(),
        tournamentId,
        data,
      };

      const payloadString = JSON.stringify(payload);
      const signature = crypto
        .createHmac('sha256', webhook.secret)
        .update(payloadString)
        .digest('hex');

      // Async fire-and-forget fetch
      fetch(webhook.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-BracTrac-Signature': signature,
          'X-BracTrac-Event': event,
        },
        body: payloadString,
      })
        .then(async (res) => {
          this.logger.log(`Webhook triggered successfully for URL: ${webhook.url}, status: ${res.status}`);
          // Update lastTriggeredAt
          await this.prisma.webhook.update({
            where: { id: webhook.id },
            data: { lastTriggeredAt: new Date() },
          }).catch((err) => {
            this.logger.error(`Failed to update lastTriggeredAt for webhook ${webhook.id}: ${err.message}`);
          });
        })
        .catch((err) => {
          this.logger.error(`Error sending webhook payload to ${webhook.url}: ${err.message}`);
        });
    }
  }
}
