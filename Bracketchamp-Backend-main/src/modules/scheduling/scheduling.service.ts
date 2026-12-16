import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { User, TournamentStatus, MatchStatus, ScheduleStatus } from '@prisma/client';
import { CreateVenueDto } from './dto/create-venue.dto';
import { UpdateVenueDto } from './dto/update-venue.dto';
import { CreateScheduleDto } from './dto/create-schedule.dto';
import { UpdateScheduleDto } from './dto/update-schedule.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CacheService } from '../cache/cache.service';

@Injectable()
export class SchedulingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
    private readonly auditLogsService: AuditLogsService,
    private readonly cacheService: CacheService,
  ) {}

  /**
   * Helper to validate that a user is either an ADMIN or the organizer of the tournament.
   */
  async validateTournamentOrganizerOrAdmin(tournamentId: string, user: User): Promise<any> {
    if (user.role === 'ADMIN') {
      const tournament = await this.prisma.tournament.findUnique({
        where: { id: tournamentId },
        include: { organizerProfile: true },
      });
      if (!tournament) {
        throw new NotFoundException(`Tournament with ID ${tournamentId} not found.`);
      }
      return tournament;
    }

    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: { organizerProfile: true },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found.`);
    }

    if (tournament.organizerProfile.userId !== user.id) {
      throw new ForbiddenException('Only the tournament organizer or an administrator can perform this action.');
    }

    return tournament;
  }

  /**
   * Create a venue for a tournament.
   */
  async createVenue(tournamentId: string, user: User, dto: CreateVenueDto) {
    await this.validateTournamentOrganizerOrAdmin(tournamentId, user);

    const venue = await this.prisma.venue.create({
      data: {
        tournamentId,
        name: dto.name,
        location: dto.location,
        description: dto.description,
      },
    });

    await this.cacheService.invalidateTournament(tournamentId).catch(() => {});
    return venue;
  }

  /**
   * List all venues for a tournament.
   */
  async getVenuesByTournament(tournamentId: string) {
    const tournamentExists = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
    });
    if (!tournamentExists) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found.`);
    }

    return this.prisma.venue.findMany({
      where: { tournamentId },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Get details of a single venue.
   */
  async getVenueById(venueId: string) {
    const venue = await this.prisma.venue.findUnique({
      where: { id: venueId },
      include: { tournament: true },
    });

    if (!venue) {
      throw new NotFoundException(`Venue with ID ${venueId} not found.`);
    }

    return venue;
  }

  /**
   * Update a venue.
   */
  async updateVenue(venueId: string, user: User, dto: UpdateVenueDto) {
    const venue = await this.getVenueById(venueId);
    await this.validateTournamentOrganizerOrAdmin(venue.tournamentId, user);

    const updated = await this.prisma.venue.update({
      where: { id: venueId },
      data: {
        name: dto.name !== undefined ? dto.name : undefined,
        location: dto.location !== undefined ? dto.location : undefined,
        description: dto.description !== undefined ? dto.description : undefined,
      },
    });

    await this.cacheService.invalidateTournament(venue.tournamentId).catch(() => {});
    return updated;
  }

  /**
   * Delete a venue.
   */
  async deleteVenue(venueId: string, user: User) {
    const venue = await this.getVenueById(venueId);
    await this.validateTournamentOrganizerOrAdmin(venue.tournamentId, user);

    const deleted = await this.prisma.venue.delete({
      where: { id: venueId },
    });

    await this.cacheService.invalidateTournament(venue.tournamentId).catch(() => {});
    return deleted;
  }

  /**
   * Fetch match and its associated tournament.
   */
  async getMatchWithTournament(matchId: string) {
    const match = await this.prisma.bracketMatch.findUnique({
      where: { id: matchId },
      include: {
        bracket: {
          include: { tournament: { include: { organizerProfile: true } } },
        },
        swissRound: {
          include: { stage: { include: { tournament: { include: { organizerProfile: true } } } } },
        },
        roundRobinRound: {
          include: { stage: { include: { tournament: { include: { organizerProfile: true } } } } },
        },
        group: {
          include: { tournament: { include: { organizerProfile: true } } },
        },
        schedules: true,
      },
    });

    if (!match) {
      throw new NotFoundException(`Match with ID ${matchId} not found.`);
    }

    const tournament =
      match.bracket?.tournament ||
      match.swissRound?.stage?.tournament ||
      match.roundRobinRound?.stage?.tournament ||
      match.group?.tournament;

    if (!tournament) {
      throw new NotFoundException(`Tournament associated with match ${matchId} not found.`);
    }

    return { match, tournament };
  }

  /**
   * Create or assign a schedule to a match.
   */
  async createSchedule(matchId: string, user: User, dto: CreateScheduleDto) {
    const { match, tournament } = await this.getMatchWithTournament(matchId);

    // 1. Only organizers/admins may create/modify schedules
    if (user.role !== 'ADMIN' && tournament.organizerProfile.userId !== user.id) {
      throw new ForbiddenException('Only tournament organizers or administrators can perform this action.');
    }

    // 2. Prevent editing schedules for completed or cancelled tournaments
    if (
      tournament.status === TournamentStatus.COMPLETED ||
      tournament.status === TournamentStatus.ARCHIVED
    ) {
      throw new BadRequestException('Cannot edit schedules for completed or cancelled tournaments.');
    }

    // 3. Prevent scheduling completed matches
    if (match.status === MatchStatus.COMPLETED) {
      throw new BadRequestException('Cannot schedule a completed match.');
    }

    // 4. scheduledEnd must be after scheduledStart
    const start = new Date(dto.scheduledStart);
    const end = new Date(dto.scheduledEnd);
    if (end <= start) {
      throw new BadRequestException('scheduledEnd must be after scheduledStart.');
    }

    // 5. Verify venue exists and belongs to the same tournament
    const venue = await this.prisma.venue.findUnique({
      where: { id: dto.venueId },
    });
    if (!venue) {
      throw new NotFoundException(`Venue with ID ${dto.venueId} not found.`);
    }
    if (venue.tournamentId !== tournament.id) {
      throw new BadRequestException('The selected venue does not belong to this tournament.');
    }

    // 6. A match can have only one active schedule
    const activeSchedule = match.schedules.find((s) => s.status !== ScheduleStatus.CANCELLED);
    if (activeSchedule) {
      throw new BadRequestException(
        'A match can have only one active schedule. Please reschedule or cancel the existing schedule.'
      );
    }

    // 7. Reject overlapping bookings for the same venue
    const overlapping = await this.prisma.matchSchedule.findFirst({
      where: {
        venueId: dto.venueId,
        status: { not: ScheduleStatus.CANCELLED },
        scheduledStart: { lt: end },
        scheduledEnd: { gt: start },
      },
    });
    if (overlapping) {
      throw new BadRequestException('Reject overlapping bookings: Venue is already booked during this time.');
    }

    const schedule = await this.prisma.matchSchedule.create({
      data: {
        matchId,
        venueId: dto.venueId,
        scheduledStart: start,
        scheduledEnd: end,
        status: dto.status || ScheduleStatus.SCHEDULED,
      },
      include: {
        venue: true,
        match: true,
      },
    });

    // Notify match participants
    const matchDetails = (await this.prisma.bracketMatch.findUnique({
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
      },
    })) as any;

    if (matchDetails) {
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
          'MATCH_SCHEDULED',
          'Match Scheduled',
          `Your match has been scheduled at "${venue.name}" starting on ${start.toISOString()}.`,
          { tournamentId: tournament.id, matchId }
        );
      }
    }

    await this.cacheService.invalidateTournament(tournament.id).catch(() => {});
    return schedule;
  }

  /**
   * Reschedule / Update a schedule.
   */
  async updateSchedule(scheduleId: string, user: User, dto: UpdateScheduleDto) {
    const schedule = await this.prisma.matchSchedule.findUnique({
      where: { id: scheduleId },
      include: {
        match: {
          include: {
            bracket: {
              include: { tournament: { include: { organizerProfile: true } } },
            },
            swissRound: {
              include: { stage: { include: { tournament: { include: { organizerProfile: true } } } } },
            },
            roundRobinRound: {
              include: { stage: { include: { tournament: { include: { organizerProfile: true } } } } },
            },
            group: {
              include: { tournament: { include: { organizerProfile: true } } },
            },
          },
        },
      },
    });

    if (!schedule) {
      throw new NotFoundException(`Schedule with ID ${scheduleId} not found.`);
    }

    const tournament =
      schedule.match.bracket?.tournament ||
      schedule.match.swissRound?.stage?.tournament ||
      schedule.match.roundRobinRound?.stage?.tournament ||
      schedule.match.group?.tournament;

    if (!tournament) {
      throw new NotFoundException(`Tournament associated with schedule ${scheduleId} not found.`);
    }

    // 1. Only organizers/admins may create/modify schedules
    if (user.role !== 'ADMIN' && tournament.organizerProfile.userId !== user.id) {
      throw new ForbiddenException('Only tournament organizers or administrators can perform this action.');
    }

    // 2. Prevent editing schedules for completed or cancelled tournaments
    if (
      tournament.status === TournamentStatus.COMPLETED ||
      tournament.status === TournamentStatus.ARCHIVED
    ) {
      throw new BadRequestException('Cannot edit schedules for completed or cancelled tournaments.');
    }

    // 3. Allow rescheduling before the match starts (when status is SCHEDULED)
    if (schedule.status !== ScheduleStatus.SCHEDULED) {
      throw new BadRequestException('Schedules can only be edited or rescheduled before the match starts (status is SCHEDULED).');
    }

    // 4. Prevent scheduling completed matches
    if (schedule.match.status === MatchStatus.COMPLETED) {
      throw new BadRequestException('Cannot schedule a completed match.');
    }

    const targetStart = dto.scheduledStart ? new Date(dto.scheduledStart) : schedule.scheduledStart;
    const targetEnd = dto.scheduledEnd ? new Date(dto.scheduledEnd) : schedule.scheduledEnd;

    // 5. scheduledEnd must be after scheduledStart
    if (targetEnd <= targetStart) {
      throw new BadRequestException('scheduledEnd must be after scheduledStart.');
    }

    const targetVenueId = dto.venueId || schedule.venueId;

    // 6. Verify updated venue belongs to the tournament
    if (dto.venueId && dto.venueId !== schedule.venueId) {
      const venue = await this.prisma.venue.findUnique({
        where: { id: dto.venueId },
      });
      if (!venue) {
        throw new NotFoundException(`Venue with ID ${dto.venueId} not found.`);
      }
      if (venue.tournamentId !== tournament.id) {
        throw new BadRequestException('The selected venue does not belong to this tournament.');
      }
    }

    // 7. Reject overlapping bookings for the same venue (excluding current schedule)
    const overlapping = await this.prisma.matchSchedule.findFirst({
      where: {
        id: { not: scheduleId },
        venueId: targetVenueId,
        status: { not: ScheduleStatus.CANCELLED },
        scheduledStart: { lt: targetEnd },
        scheduledEnd: { gt: targetStart },
      },
    });
    if (overlapping) {
      throw new BadRequestException('Reject overlapping bookings: Venue is already booked during this time.');
    }

    const updatedSchedule = await this.prisma.matchSchedule.update({
      where: { id: scheduleId },
      data: {
        venueId: dto.venueId !== undefined ? dto.venueId : undefined,
        scheduledStart: dto.scheduledStart ? targetStart : undefined,
        scheduledEnd: dto.scheduledEnd ? targetEnd : undefined,
        status: dto.status !== undefined ? dto.status : undefined,
      },
      include: {
        venue: true,
        match: true,
      },
    });

    // Notify match participants
    const matchDetails = (await this.prisma.bracketMatch.findUnique({
      where: { id: schedule.matchId },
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
      },
    })) as any;

    if (matchDetails) {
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
          'MATCH_RESCHEDULED',
          'Match Rescheduled',
          `Your match has been rescheduled to start on ${targetStart.toISOString()} at "${updatedSchedule.venue.name}".`,
          { tournamentId: tournament.id, matchId: schedule.matchId }
        );
      }
    }

    await this.auditLogsService.recordLog(
      user.id,
      'MATCH_RESCHEDULED',
      'BracketMatch',
      schedule.matchId,
      { scheduledStart: targetStart, scheduledEnd: targetEnd, venueId: targetVenueId },
      tournament.id,
      schedule.matchId,
    );

    await this.cacheService.invalidateTournament(tournament.id).catch(() => {});
    return updatedSchedule;
  }

  /**
   * Get details of a single match schedule.
   */
  async getScheduleById(scheduleId: string) {
    const schedule = await this.prisma.matchSchedule.findUnique({
      where: { id: scheduleId },
      include: { venue: true, match: true },
    });

    if (!schedule) {
      throw new NotFoundException(`Schedule with ID ${scheduleId} not found.`);
    }

    return schedule;
  }

  /**
   * Cancel / Delete a schedule.
   */
  async deleteSchedule(scheduleId: string, user: User) {
    const schedule = await this.prisma.matchSchedule.findUnique({
      where: { id: scheduleId },
      include: {
        match: {
          include: {
            bracket: {
              include: { tournament: { include: { organizerProfile: true } } },
            },
            swissRound: {
              include: { stage: { include: { tournament: { include: { organizerProfile: true } } } } },
            },
            roundRobinRound: {
              include: { stage: { include: { tournament: { include: { organizerProfile: true } } } } },
            },
            group: {
              include: { tournament: { include: { organizerProfile: true } } },
            },
          },
        },
      },
    });

    if (!schedule) {
      throw new NotFoundException(`Schedule with ID ${scheduleId} not found.`);
    }

    const tournament =
      schedule.match.bracket?.tournament ||
      schedule.match.swissRound?.stage?.tournament ||
      schedule.match.roundRobinRound?.stage?.tournament ||
      schedule.match.group?.tournament;

    if (!tournament) {
      throw new NotFoundException(`Tournament associated with schedule ${scheduleId} not found.`);
    }

    // 1. Only organizers/admins may create/modify schedules
    if (user.role !== 'ADMIN' && tournament.organizerProfile.userId !== user.id) {
      throw new ForbiddenException('Only tournament organizers or administrators can perform this action.');
    }

    // 2. Prevent editing schedules for completed or cancelled tournaments
    if (
      tournament.status === TournamentStatus.COMPLETED ||
      tournament.status === TournamentStatus.ARCHIVED
    ) {
      throw new BadRequestException('Cannot edit schedules for completed or cancelled tournaments.');
    }

    const deleted = await this.prisma.matchSchedule.delete({
      where: { id: scheduleId },
    });

    await this.cacheService.invalidateTournament(tournament.id).catch(() => {});
    return deleted;
  }
}
