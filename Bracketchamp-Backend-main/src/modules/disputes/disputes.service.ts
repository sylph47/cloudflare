import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { User, DisputeStatus, MatchStatus, TournamentStatus } from '@prisma/client';
import { CreateDisputeDto } from './dto/create-dispute.dto';
import { ResolveDisputeDto } from './dto/resolve-dispute.dto';
import { RejectDisputeDto } from './dto/reject-dispute.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CacheService } from '../cache/cache.service';

@Injectable()
export class DisputesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
    private readonly auditLogsService: AuditLogsService,
    private readonly cacheService: CacheService,
  ) {}

  /**
   * Helper to identify if a user is an eligible participant in a match
   * and return their registration ID.
   */
  async getParticipantRegistrationForMatch(tx: any, match: any, userId: string): Promise<string> {
    const p1Reg = match.playerOneRegistration;
    const p2Reg = match.playerTwoRegistration;

    if (p1Reg) {
      if (p1Reg.playerProfile && p1Reg.playerProfile.userId === userId) {
        return p1Reg.id;
      }
      if (p1Reg.teamId) {
        const membership = await tx.teamMember.findFirst({
          where: {
            teamId: p1Reg.teamId,
            playerProfile: { userId },
            status: 'ACCEPTED',
          },
        });
        if (membership) return p1Reg.id;
      }
    }

    if (p2Reg) {
      if (p2Reg.playerProfile && p2Reg.playerProfile.userId === userId) {
        return p2Reg.id;
      }
      if (p2Reg.teamId) {
        const membership = await tx.teamMember.findFirst({
          where: {
            teamId: p2Reg.teamId,
            playerProfile: { userId },
            status: 'ACCEPTED',
          },
        });
        if (membership) return p2Reg.id;
      }
    }

    throw new ForbiddenException('Only tournament participants may submit disputes.');
  }

  /**
   * Helper to validate if the user is the tournament organizer or an administrator.
   */
  async validateOrganizerOrAdmin(tx: any, tournament: any, user: User) {
    if (user.role === 'ADMIN') {
      return;
    }
    if (tournament && tournament.organizerProfileId) {
      const organizer = await tx.organizerProfile.findUnique({
        where: { id: tournament.organizerProfileId },
      });
      if (organizer && organizer.userId === user.id) {
        return;
      }
    }
    throw new ForbiddenException('Only tournament organizers or administrators can perform this action.');
  }

  /**
   * Submit a new match dispute.
   */
  async submitDispute(matchId: string, user: User, dto: CreateDisputeDto) {
    const result = await this.prisma.$transaction(async (tx) => {
      // 1. Fetch match with participants and tournament details
      const match = await tx.bracketMatch.findUnique({
        where: { id: matchId },
        include: {
          playerOneRegistration: {
            include: {
              playerProfile: true,
            },
          },
          playerTwoRegistration: {
            include: {
              playerProfile: true,
            },
          },
          bracket: {
            include: {
              tournament: true,
            },
          },
          swissRound: {
            include: {
              stage: {
                include: {
                  tournament: true,
                },
              },
            },
          },
          roundRobinRound: {
            include: {
              stage: {
                include: {
                  tournament: true,
                },
              },
            },
          },
        },
      });

      if (!match) {
        throw new NotFoundException(`Match with ID ${matchId} not found.`);
      }

      // 2. Identify the tournament
      const tournament = match.bracket?.tournament ||
        match.swissRound?.stage?.tournament ||
        match.roundRobinRound?.stage?.tournament;

      if (!tournament) {
        throw new NotFoundException(`Tournament not found for match ${matchId}.`);
      }

      // 3. Prevent disputes after the tournament is completed/archived
      if (
        tournament.status === TournamentStatus.COMPLETED ||
        tournament.status === TournamentStatus.ARCHIVED
      ) {
        throw new BadRequestException('Cannot submit a dispute after the tournament has been completed.');
      }

      // 4. Prevent disputes on unfinished matches
      if (match.status !== MatchStatus.COMPLETED) {
        throw new BadRequestException('Cannot submit a dispute on an unfinished match.');
      }

      // 5. Check if user is an eligible participant
      const registrationId = await this.getParticipantRegistrationForMatch(tx, match, user.id);

      // 6. Prevent duplicate active disputes for the same match
      const activeDispute = await tx.matchDispute.findFirst({
        where: {
          matchId,
          status: { in: [DisputeStatus.OPEN, DisputeStatus.UNDER_REVIEW] },
        },
      });
      if (activeDispute) {
        throw new BadRequestException('An active dispute already exists for this match.');
      }

      // 7. Limit one dispute per eligible participant/registration per match
      const existingDisputeByReg = await tx.matchDispute.findFirst({
        where: {
          matchId,
          registrationId,
        },
      });
      if (existingDisputeByReg) {
        throw new BadRequestException('You have already submitted a dispute for this match.');
      }

      // 8. Create the dispute
      return tx.matchDispute.create({
        data: {
          matchId,
          registrationId,
          reason: dto.reason,
          evidenceUrls: dto.evidenceUrls || [],
          status: DisputeStatus.OPEN,
        },
        include: {
          match: true,
          registration: {
            include: {
              playerProfile: true,
            },
          },
        },
      });
    });

    try {
      const matchDetails = (await this.prisma.bracketMatch.findUnique({
        where: { id: matchId },
        include: {
          bracket: { include: { tournament: { include: { organizerProfile: true } } } },
          swissRound: { include: { stage: { include: { tournament: { include: { organizerProfile: true } } } } } },
          roundRobinRound: { include: { stage: { include: { tournament: { include: { organizerProfile: true } } } } } },
          playerOneRegistration: { include: { playerProfile: true } },
          playerTwoRegistration: { include: { playerProfile: true } },
        },
      })) as any;

      if (matchDetails) {
        const tournament = matchDetails.bracket?.tournament ||
                           matchDetails.swissRound?.stage?.tournament ||
                           matchDetails.roundRobinRound?.stage?.tournament;

        if (tournament) {
          // 1. Notify the organizer
          const organizerUserId = tournament.organizerProfile?.userId;
          if (organizerUserId) {
            await this.notificationsService.notify(
              organizerUserId,
              'DISPUTE_SUBMITTED',
              'Dispute Submitted',
              `A dispute has been submitted for a match in "${tournament.name}". Reason: ${dto.reason}.`,
              { tournamentId: tournament.id, matchId }
            );
          }

          // 2. Notify match participants
          let u1 = matchDetails.playerOneRegistration?.playerProfile?.userId || null;
          if (!u1 && matchDetails.playerOneRegistration?.teamId) {
            const team = await this.prisma.team.findUnique({
              where: { id: matchDetails.playerOneRegistration.teamId },
              include: { ownerPlayerProfile: true },
            });
            u1 = team?.ownerPlayerProfile?.userId || null;
          }

          let u2 = matchDetails.playerTwoRegistration?.playerProfile?.userId || null;
          if (!u2 && matchDetails.playerTwoRegistration?.teamId) {
            const team = await this.prisma.team.findUnique({
              where: { id: matchDetails.playerTwoRegistration.teamId },
              include: { ownerPlayerProfile: true },
            });
            u2 = team?.ownerPlayerProfile?.userId || null;
          }

          const recipientIds = [u1, u2].filter((id): id is string => !!id);

          for (const recipientId of recipientIds) {
            await this.notificationsService.notify(
              recipientId,
              'DISPUTE_SUBMITTED',
              'Dispute Submitted',
              `A dispute has been submitted for your match in "${tournament.name}".`,
              { tournamentId: tournament.id, matchId }
            );
          }
        }
      }
    } catch (err: any) {
      // safe fallback
    }

    // Record dispute submitted log
    let tId: string | undefined;
    try {
      const matchWithTournament = await this.prisma.bracketMatch.findUnique({
        where: { id: matchId },
        include: {
          bracket: true,
          swissRound: { include: { stage: true } },
          roundRobinRound: { include: { stage: true } },
        },
      });
      if (matchWithTournament) {
        tId = matchWithTournament.bracket?.tournamentId || 
              matchWithTournament.swissRound?.stage?.tournamentId || 
              matchWithTournament.roundRobinRound?.stage?.tournamentId || undefined;
      }
    } catch (_) {}

    await this.auditLogsService.recordLog(
      user.id,
      'DISPUTE_SUBMITTED',
      'MatchDispute',
      result.id,
      { reason: dto.reason },
      tId,
      matchId,
    );

    if (tId) {
      await this.cacheService.invalidateTournament(tId).catch(() => {});
    }

    return result;
  }

  /**
   * List disputes with optional filters.
   */
  async getDisputes(matchId?: string, tournamentId?: string) {
    const where: any = {};
    if (matchId) {
      where.matchId = matchId;
    }
    if (tournamentId) {
      where.match = {
        OR: [
          { bracket: { tournamentId } },
          { swissRound: { stage: { tournamentId } } },
          { roundRobinRound: { stage: { tournamentId } } },
        ],
      };
    }

    return this.prisma.matchDispute.findMany({
      where,
      include: {
        match: true,
        registration: {
          include: {
            playerProfile: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Get a specific dispute.
   */
  async getDisputeById(id: string, tx?: any) {
    const client = tx || this.prisma;
    const dispute = await client.matchDispute.findUnique({
      where: { id },
      include: {
        match: {
          include: {
            bracket: { include: { tournament: true } },
            swissRound: { include: { stage: { include: { tournament: true } } } },
            roundRobinRound: { include: { stage: { include: { tournament: true } } } },
          },
        },
        registration: {
          include: {
            playerProfile: true,
          },
        },
      },
    });

    if (!dispute) {
      throw new NotFoundException(`Dispute with ID ${id} not found.`);
    }

    return dispute;
  }

  /**
   * Transition dispute status to UNDER_REVIEW.
   */
  async putUnderReview(id: string, user: User) {
    const result = await this.prisma.$transaction(async (tx) => {
      const dispute = await this.getDisputeById(id, tx);
      const tournament = dispute.match.bracket?.tournament ||
        dispute.match.swissRound?.stage?.tournament ||
        dispute.match.roundRobinRound?.stage?.tournament;

      await this.validateOrganizerOrAdmin(tx, tournament, user);

      if (dispute.status === DisputeStatus.RESOLVED || dispute.status === DisputeStatus.REJECTED) {
        throw new BadRequestException(`Cannot change status of a completed dispute (${dispute.status}).`);
      }

      return tx.matchDispute.update({
        where: { id },
        data: { status: DisputeStatus.UNDER_REVIEW },
      });
    });

    try {
      const dispute = await this.prisma.matchDispute.findUnique({
        where: { id },
        include: {
          match: {
            include: {
              bracket: true,
              swissRound: { include: { stage: true } },
              roundRobinRound: { include: { stage: true } },
            },
          },
        },
      });
      const tId = dispute?.match.bracket?.tournamentId ||
                  dispute?.match.swissRound?.stage?.tournamentId ||
                  dispute?.match.roundRobinRound?.stage?.tournamentId;
      if (tId) {
        await this.cacheService.invalidateTournament(tId).catch(() => {});
      }
    } catch (_) {}

    return result;
  }

  /**
   * Resolve a dispute.
   */
  async resolveDispute(id: string, user: User, dto: ResolveDisputeDto) {
    const result = await this.prisma.$transaction(async (tx) => {
      const dispute = await this.getDisputeById(id, tx);
      const tournament = dispute.match.bracket?.tournament ||
        dispute.match.swissRound?.stage?.tournament ||
        dispute.match.roundRobinRound?.stage?.tournament;

      await this.validateOrganizerOrAdmin(tx, tournament, user);

      if (dispute.status === DisputeStatus.RESOLVED || dispute.status === DisputeStatus.REJECTED) {
        throw new BadRequestException(`Dispute is already completed with status ${dispute.status}.`);
      }

      return tx.matchDispute.update({
        where: { id },
        data: {
          status: DisputeStatus.RESOLVED,
          resolutionNotes: dto.resolutionNotes,
        },
      });
    });

    try {
      const resolvedDispute = (await this.prisma.matchDispute.findUnique({
        where: { id },
        include: {
          match: {
            include: {
              bracket: { include: { tournament: true } },
              swissRound: { include: { stage: { include: { tournament: true } } } },
              roundRobinRound: { include: { stage: { include: { tournament: true } } } },
              playerOneRegistration: { include: { playerProfile: true } },
              playerTwoRegistration: { include: { playerProfile: true } },
            },
          },
        },
      })) as any;

      if (resolvedDispute) {
        const tournament = resolvedDispute.match.bracket?.tournament ||
                           resolvedDispute.match.swissRound?.stage?.tournament ||
                           resolvedDispute.match.roundRobinRound?.stage?.tournament;

        if (tournament) {
          let u1 = resolvedDispute.match.playerOneRegistration?.playerProfile?.userId || null;
          if (!u1 && resolvedDispute.match.playerOneRegistration?.teamId) {
            const team = await this.prisma.team.findUnique({
              where: { id: resolvedDispute.match.playerOneRegistration.teamId },
              include: { ownerPlayerProfile: true },
            });
            u1 = team?.ownerPlayerProfile?.userId || null;
          }

          let u2 = resolvedDispute.match.playerTwoRegistration?.playerProfile?.userId || null;
          if (!u2 && resolvedDispute.match.playerTwoRegistration?.teamId) {
            const team = await this.prisma.team.findUnique({
              where: { id: resolvedDispute.match.playerTwoRegistration.teamId },
              include: { ownerPlayerProfile: true },
            });
            u2 = team?.ownerPlayerProfile?.userId || null;
          }

          const recipientIds = [u1, u2].filter((id): id is string => !!id);
          const noteText = dto.resolutionNotes ? ` Resolution notes: ${dto.resolutionNotes}` : '';

          for (const recipientId of recipientIds) {
            await this.notificationsService.notify(
              recipientId,
              'DISPUTE_RESOLVED',
              'Dispute Resolved',
              `The dispute for your match in "${tournament.name}" has been resolved.${noteText}`,
              { tournamentId: tournament.id, matchId: resolvedDispute.matchId }
            );
          }
        }
      }
    } catch (err: any) {
      // safe fallback
    }

    // Record dispute resolved log
    let tId: string | undefined;
    if (result) {
      try {
        const matchWithTournament = await this.prisma.bracketMatch.findUnique({
          where: { id: result.matchId },
          include: {
            bracket: true,
            swissRound: { include: { stage: true } },
            roundRobinRound: { include: { stage: true } },
          },
        });
        if (matchWithTournament) {
          tId = matchWithTournament.bracket?.tournamentId || 
                matchWithTournament.swissRound?.stage?.tournamentId || 
                matchWithTournament.roundRobinRound?.stage?.tournamentId || undefined;
        }
      } catch (_) {}
    }

    await this.auditLogsService.recordLog(
      user.id,
      'DISPUTE_RESOLVED',
      'MatchDispute',
      id,
      { resolutionNotes: dto.resolutionNotes },
      tId,
      result.matchId,
    );

    if (tId) {
      await this.cacheService.invalidateTournament(tId).catch(() => {});
    }

    return result;
  }

  /**
   * Reject a dispute.
   */
  async rejectDispute(id: string, user: User, dto: RejectDisputeDto) {
    const result = await this.prisma.$transaction(async (tx) => {
      const dispute = await this.getDisputeById(id, tx);
      const tournament = dispute.match.bracket?.tournament ||
        dispute.match.swissRound?.stage?.tournament ||
        dispute.match.roundRobinRound?.stage?.tournament;

      await this.validateOrganizerOrAdmin(tx, tournament, user);

      if (dispute.status === DisputeStatus.RESOLVED || dispute.status === DisputeStatus.REJECTED) {
        throw new BadRequestException(`Dispute is already completed with status ${dispute.status}.`);
      }

      return tx.matchDispute.update({
        where: { id },
        data: {
          status: DisputeStatus.REJECTED,
          resolutionNotes: dto.resolutionNotes,
        },
      });
    });

    try {
      const resolvedDispute = (await this.prisma.matchDispute.findUnique({
        where: { id },
        include: {
          match: {
            include: {
              bracket: { include: { tournament: true } },
              swissRound: { include: { stage: { include: { tournament: true } } } },
              roundRobinRound: { include: { stage: { include: { tournament: true } } } },
              playerOneRegistration: { include: { playerProfile: true } },
              playerTwoRegistration: { include: { playerProfile: true } },
            },
          },
        },
      })) as any;

      if (resolvedDispute) {
        const tournament = resolvedDispute.match.bracket?.tournament ||
                           resolvedDispute.match.swissRound?.stage?.tournament ||
                           resolvedDispute.match.roundRobinRound?.stage?.tournament;

        if (tournament) {
          let u1 = resolvedDispute.match.playerOneRegistration?.playerProfile?.userId || null;
          if (!u1 && resolvedDispute.match.playerOneRegistration?.teamId) {
            const team = await this.prisma.team.findUnique({
              where: { id: resolvedDispute.match.playerOneRegistration.teamId },
              include: { ownerPlayerProfile: true },
            });
            u1 = team?.ownerPlayerProfile?.userId || null;
          }

          let u2 = resolvedDispute.match.playerTwoRegistration?.playerProfile?.userId || null;
          if (!u2 && resolvedDispute.match.playerTwoRegistration?.teamId) {
            const team = await this.prisma.team.findUnique({
              where: { id: resolvedDispute.match.playerTwoRegistration.teamId },
              include: { ownerPlayerProfile: true },
            });
            u2 = team?.ownerPlayerProfile?.userId || null;
          }

          const recipientIds = [u1, u2].filter((id): id is string => !!id);
          const noteText = dto.resolutionNotes ? ` Resolution notes: ${dto.resolutionNotes}` : '';

          for (const recipientId of recipientIds) {
            await this.notificationsService.notify(
              recipientId,
              'DISPUTE_RESOLVED',
              'Dispute Rejected',
              `The dispute for your match in "${tournament.name}" has been rejected/resolved.${noteText}`,
              { tournamentId: tournament.id, matchId: resolvedDispute.matchId }
            );
          }
        }
      }
    } catch (err: any) {
      // safe fallback
    }

    // Record dispute rejected log
    let tIdReject: string | undefined;
    if (result) {
      try {
        const matchWithTournament = await this.prisma.bracketMatch.findUnique({
          where: { id: result.matchId },
          include: {
            bracket: true,
            swissRound: { include: { stage: true } },
            roundRobinRound: { include: { stage: true } },
          },
        });
        if (matchWithTournament) {
          tIdReject = matchWithTournament.bracket?.tournamentId || 
                      matchWithTournament.swissRound?.stage?.tournamentId || 
                      matchWithTournament.roundRobinRound?.stage?.tournamentId || undefined;
        }
      } catch (_) {}
    }

    await this.auditLogsService.recordLog(
      user.id,
      'DISPUTE_REJECTED',
      'MatchDispute',
      id,
      { resolutionNotes: dto.resolutionNotes },
      tIdReject,
      result.matchId,
    );

    if (tIdReject) {
      await this.cacheService.invalidateTournament(tIdReject).catch(() => {});
    }

    return result;
  }
}
