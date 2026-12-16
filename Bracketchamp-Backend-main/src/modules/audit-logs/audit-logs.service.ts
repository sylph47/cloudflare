import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { GetAuditLogsQueryDto } from './dto/get-audit-logs-query.dto';

@Injectable()
export class AuditLogsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Centralized method to record an audit log.
   * Immutable after creation.
   */
  async recordLog(
    userId: string | null,
    action: string,
    entityType: string,
    entityId: string,
    metadata: Record<string, any>,
    tournamentId?: string,
    matchId?: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    return this.prisma.auditLog.create({
      data: {
        userId: userId || null,
        action,
        entityType,
        entityId,
        metadata: metadata || {},
        tournamentId: tournamentId || null,
        matchId: matchId || null,
        ipAddress: ipAddress || null,
        userAgent: userAgent || null,
      },
    });
  }

  /**
   * Retrieve list of audit logs with pagination and filters.
   */
  async findAll(query: GetAuditLogsQueryDto) {
    const { tournamentId, entityType, entityId, userId, action, page = 1, limit = 20 } = query;
    const where: any = {};

    if (tournamentId) {
      where.tournamentId = tournamentId;
    }
    if (entityType) {
      where.entityType = entityType;
    }
    if (entityId) {
      where.entityId = entityId;
    }
    if (userId) {
      where.userId = userId;
    }
    if (action) {
      where.action = action;
    }

    const skip = (page - 1) * limit;

    const [total, data] = await Promise.all([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              displayName: true,
              email: true,
              role: true,
            },
          },
        },
      }),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages,
      },
    };
  }
}
