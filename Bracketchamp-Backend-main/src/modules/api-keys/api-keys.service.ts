import { Injectable, NotFoundException, ForbiddenException, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { CreateApiKeyDto } from './dto/create-api-key.dto';
import { Role, User } from '@prisma/client';
import * as crypto from 'crypto';

@Injectable()
export class ApiKeysService {
  private readonly logger = new Logger(ApiKeysService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Helper to hash an API key using SHA-256
   */
  hashKey(rawKey: string): string {
    return crypto.createHash('sha256').update(rawKey).digest('hex');
  }

  /**
   * Helper to verify tournament ownership/access
   */
  private async checkTournamentAccess(user: User, tournamentId: string) {
    if (user.role === Role.ADMIN) {
      return;
    }

    if (user.role !== Role.ORGANIZER) {
      throw new ForbiddenException('Only organizers and admins can manage API keys');
    }

    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: { organizerProfile: true },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    if (tournament.organizerProfile.userId !== user.id) {
      throw new ForbiddenException('You do not have permission to manage API keys for this tournament');
    }
  }

  /**
   * Helper to verify key management permission (by key ID)
   */
  private async checkKeyAccess(user: User, apiKeyId: string) {
    const key = await this.prisma.apiKey.findUnique({
      where: { id: apiKeyId },
    });

    if (!key) {
      throw new NotFoundException(`API key with ID ${apiKeyId} not found`);
    }

    if (user.role === Role.ADMIN) {
      return key;
    }

    // Must be the creator of the key or the owner of the tournament
    if (key.userId === user.id) {
      return key;
    }

    if (key.tournamentId) {
      await this.checkTournamentAccess(user, key.tournamentId);
      return key;
    }

    throw new ForbiddenException('You do not have permission to manage this API key');
  }

  /**
   * Create a new API key, returning the raw key ONCE.
   */
  async create(user: User, dto: CreateApiKeyDto) {
    // 1. If tournamentId is specified, check access
    if (dto.tournamentId) {
      await this.checkTournamentAccess(user, dto.tournamentId);
    } else {
      // Global keys can only be created by Organizers and Admins
      if (user.role !== Role.ORGANIZER && user.role !== Role.ADMIN) {
        throw new ForbiddenException('Only organizers and admins can create global API keys');
      }
    }

    // 2. Generate secure raw API key
    const rawKey = 'bc_live_' + crypto.randomBytes(32).toString('hex');
    const keyHash = this.hashKey(rawKey);

    // 3. Save to DB
    const key = await this.prisma.apiKey.create({
      data: {
        tournamentId: dto.tournamentId || null,
        userId: user.id,
        name: dto.name,
        keyHash,
        permissions: dto.permissions,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      },
    });

    // 4. Return key record with raw key (displayed once)
    const { keyHash: _, ...rest } = key;
    return {
      ...rest,
      rawKey,
    };
  }

  /**
   * List API keys (with keyHash stripped)
   */
  async findAll(user: User, tournamentId?: string) {
    const where: any = {};

    if (tournamentId) {
      await this.checkTournamentAccess(user, tournamentId);
      where.tournamentId = tournamentId;
    } else {
      // If no tournament ID is passed, limit non-admins to their own keys or keys on their tournaments
      if (user.role !== Role.ADMIN) {
        // Find all tournaments owned by this organizer
        const organizerProfile = await this.prisma.organizerProfile.findUnique({
          where: { userId: user.id },
        });

        const ownedTournamentIds = organizerProfile
          ? (await this.prisma.tournament.findMany({
              where: { organizerProfileId: organizerProfile.id },
              select: { id: true },
            })).map((t) => t.id)
          : [];

        where.OR = [
          { userId: user.id },
          { tournamentId: { in: ownedTournamentIds } },
        ];
      }
    }

    const keys = await this.prisma.apiKey.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    // Strip keyHash from all returned items
    return keys.map(({ keyHash, ...rest }) => rest);
  }

  /**
   * Revoke/Delete an API key
   */
  async revoke(user: User, id: string) {
    await this.checkKeyAccess(user, id);

    await this.prisma.apiKey.delete({
      where: { id },
    });

    return { message: 'API key successfully revoked' };
  }

  /**
   * Regenerate an API key (generate new raw key, update hash, reset lastUsedAt)
   */
  async regenerate(user: User, id: string) {
    await this.checkKeyAccess(user, id);

    // Generate new raw key and hash
    const rawKey = 'bc_live_' + crypto.randomBytes(32).toString('hex');
    const keyHash = this.hashKey(rawKey);

    const updatedKey = await this.prisma.apiKey.update({
      where: { id },
      data: {
        keyHash,
        lastUsedAt: null,
        createdAt: new Date(), // Reset creation date
      },
    });

    const { keyHash: _, ...rest } = updatedKey;
    return {
      ...rest,
      rawKey,
    };
  }

  /**
   * Validate an API Key against database hashes and check standard permissions and expiration
   */
  async validateKeyAndPermissions(rawKey: string, requiredPermission: string, targetTournamentId?: string) {
    const keyHash = this.hashKey(rawKey);

    const apiKey = await this.prisma.apiKey.findUnique({
      where: { keyHash },
      include: { user: true },
    });

    if (!apiKey) {
      return null;
    }

    // 1. Check expiration
    if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
      return null;
    }

    // 2. Check tournament scoping if applicable
    if (apiKey.tournamentId && targetTournamentId && apiKey.tournamentId !== targetTournamentId) {
      return null;
    }

    // 3. Check permission
    const permissions = apiKey.permissions as string[];
    if (!Array.isArray(permissions) || !permissions.includes(requiredPermission)) {
      return null;
    }

    // 4. Update lastUsedAt in background
    this.prisma.apiKey
      .update({
        where: { id: apiKey.id },
        data: { lastUsedAt: new Date() },
      })
      .catch((err) => {
        this.logger.error(`Failed to update lastUsedAt for key ${apiKey.id}: ${err.message}`);
      });

    return apiKey;
  }
}
