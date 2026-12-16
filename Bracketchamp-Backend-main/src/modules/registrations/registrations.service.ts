import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
  Logger,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { RegisterPlayerDto } from './dto/register-player.dto';
import { RegisterTeamDto } from './dto/register-team.dto';
import { UpdateRegistrationStatusDto } from './dto/update-registration-status.dto';

export const Role = {
  PLAYER: 'PLAYER',
  ORGANIZER: 'ORGANIZER',
  OFFICIAL: 'OFFICIAL',
  ADMIN: 'ADMIN',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export const ParticipantType = {
  PLAYER: 'PLAYER',
  SOLO: 'PLAYER',
  TEAM: 'TEAM',
} as const;
export type ParticipantType = (typeof ParticipantType)[keyof typeof ParticipantType];

export const RegistrationStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  WAITLISTED: 'WAITLISTED',
  WITHDRAWN: 'WITHDRAWN',
} as const;
export type RegistrationStatus = (typeof RegistrationStatus)[keyof typeof RegistrationStatus];

export const CheckInStatus = {
  NOT_OPEN: 'NOT_OPEN',
  OPEN: 'OPEN',
  CHECKED_IN: 'CHECKED_IN',
  MISSED: 'MISSED',
  AUTO_CHECKED_IN: 'AUTO_CHECKED_IN',
  PENDING: 'NOT_OPEN',
} as const;
export type CheckInStatus = (typeof CheckInStatus)[keyof typeof CheckInStatus];

export const InvitationStatus = {
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  DECLINED: 'DECLINED',
  REMOVED: 'REMOVED',
  REVOKED: 'REVOKED',
} as const;
export type InvitationStatus = (typeof InvitationStatus)[keyof typeof InvitationStatus];

export const NotificationType = {
  REGISTRATION_SUBMITTED: 'REGISTRATION_SUBMITTED',
  REGISTRATION_APPROVED: 'REGISTRATION_APPROVED',
  REGISTRATION_REJECTED: 'REGISTRATION_REJECTED',
  MATCH_SCHEDULED: 'MATCH_SCHEDULED',
  MATCH_RESCHEDULED: 'MATCH_RESCHEDULED',
  MATCH_COMPLETED: 'MATCH_COMPLETED',
  DISPUTE_SUBMITTED: 'DISPUTE_SUBMITTED',
  DISPUTE_RESOLVED: 'DISPUTE_RESOLVED',
  TOURNAMENT_COMPLETED: 'TOURNAMENT_COMPLETED',
  SCORE_SUBMISSION_PENDING: 'SCORE_SUBMISSION_PENDING',
  SCORE_SUBMISSION_APPROVED: 'SCORE_SUBMISSION_APPROVED',
  SCORE_SUBMISSION_REJECTED: 'SCORE_SUBMISSION_REJECTED',
} as const;
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];

import { NotificationsService } from '../notifications/notifications.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CacheService } from '../cache/cache.service';
import { GamesPlayedService } from '../profiles/games-played.service';

function isValidUuid(id?: string): boolean {
  if (!id || typeof id !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}

@Injectable()
export class RegistrationsService {
  private readonly logger = new Logger(RegistrationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
    private readonly auditLogsService: AuditLogsService,
    private readonly cacheService: CacheService,
    @Optional() private readonly gamesPlayedService?: GamesPlayedService,
  ) {}

  private triggerGamesPlayedSyncForRegistration(registration: {
    tournamentId?: string | null;
    playerProfileId?: string | null;
  }) {
    if (!this.gamesPlayedService) return;
    if (registration.playerProfileId) {
      const ppId = registration.playerProfileId;
      void Promise.resolve()
        .then(() => this.gamesPlayedService?.syncPlayerGamesPlayed(ppId))
        .catch(() => {});
      return;
    }
    if (registration.tournamentId) {
      const tId = registration.tournamentId;
      void Promise.resolve()
        .then(() => this.gamesPlayedService?.syncTournamentParticipants(tId))
        .catch(() => {});
    }
  }

  /**
   * Helper function to emit authoritative REGISTRATION_SUBMITTED notification to tournament organizer.
   */
  private async notifyRegistrationSubmitted(
    tournament: any,
    registrationId: string,
    participantName: string,
    isTeam: boolean,
  ): Promise<void> {
    try {
      let organizerUserId = tournament.organizerProfile?.userId;
      if (!organizerUserId && tournament.organizerProfileId) {
        const org = await this.prisma.organizerProfile.findUnique({
          where: { id: tournament.organizerProfileId },
        });
        organizerUserId = org?.userId;
      }
      if (!organizerUserId && tournament.id) {
        const t = await this.prisma.tournament.findUnique({
          where: { id: tournament.id },
          include: { organizerProfile: true },
        });
        organizerUserId = t?.organizerProfile?.userId;
      }
      if (organizerUserId) {
        const title = isTeam ? 'New Team Registration' : 'New Player Registration';
        const message = `${participantName} registered for "${tournament.name}".`;
        await this.notificationsService.notify(
          organizerUserId,
          NotificationType.REGISTRATION_SUBMITTED,
          title,
          message,
          {
            tournamentId: tournament.id,
            registrationId,
          }
        );
      }
    } catch (notifErr: any) {
      this.logger.error(`Failed to send registration submitted notification: ${notifErr?.message || notifErr}`);
    }
  }

  /**
   * Helper function to determine if check-in is open for a tournament
   */
  isCheckInOpen(tournament: any, registration: any): boolean {
    const settings = tournament.settings;
    if (!settings || !settings.checkInRequired) {
      return false;
    }

    // If check-in status is explicitly set to OPEN, then check-in is open
    if (registration.checkInStatus === CheckInStatus.OPEN) {
      return true;
    }

    const now = new Date();

    // If tournament status is REGISTRATION_CLOSED or LIVE, check-in is open
    if (tournament.status === 'REGISTRATION_CLOSED' || tournament.status === 'LIVE') {
      return true;
    }

    // If current time is past registration end and before tournament end
    if (settings.registrationEnd && now >= new Date(settings.registrationEnd)) {
      return true;
    }

    return false;
  }

  private async isTournamentOwner(tournament: any, userId?: string): Promise<boolean> {
    if (!tournament || !userId) return false;
    if (tournament.organizerProfile?.userId) {
      return tournament.organizerProfile.userId === userId;
    }
    if (tournament.organizerProfileId && this.prisma.organizerProfile?.findUnique) {
      const candidateOrganizer = await this.prisma.organizerProfile
        .findUnique({ where: { userId } })
        .catch(() => null);
      if (candidateOrganizer && candidateOrganizer.id === tournament.organizerProfileId) {
        return true;
      }
    }
    return false;
  }

  private async isAssignedTournamentOfficial(tournamentId: string, userId?: string): Promise<boolean> {
    if (!isValidUuid(tournamentId) || !isValidUuid(userId)) return false;
    const officialModel = (this.prisma as any).tournamentOfficial;
    if (!officialModel?.findUnique) return false;
    const assignedOfficial = await officialModel.findUnique({
      where: {
        tournamentId_userId: {
          tournamentId,
          userId,
        },
      },
    });
    return Boolean(assignedOfficial);
  }

  async registerPlayer(tournamentId: string, userId: string, dto: RegisterPlayerDto) {
    // 1. Get Tournament and settings
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        settings: true,
        organizerProfile: true,
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    // Verify user exists and enforce tournament-ownership conflict rule
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found.');
    }
    if (await this.isTournamentOwner(tournament, userId)) {
      throw new ForbiddenException('Tournament organizers cannot participate in their own tournament.');
    }

    // 2. Verify solo registration is allowed
    const settings = tournament.settings;
    if (settings && settings.allowSoloPlayers === false) {
      if (settings.allowTeams) {
        throw new BadRequestException(
          'This tournament requires team registration. Please select or create a team to register.'
        );
      }
      throw new BadRequestException('Solo player registrations are not allowed for this tournament.');
    }

    // Enforce Conflict Rule: A referee assigned in this tournament cannot register as a competitor
    if (await this.isAssignedTournamentOfficial(tournamentId, userId)) {
      throw new ConflictException('Officials assigned to this tournament cannot register as competitors.');
    }

    // Verify user has a Player profile (or auto-provision for authenticated user)
    let playerProfile = await this.prisma.playerProfile.findUnique({
      where: { userId },
    });

    if (!playerProfile) {
      playerProfile = await this.prisma.playerProfile.create({
        data: {
          userId,
          displayName: user.displayName || user.username || (user.email ? user.email.split('@')[0] : 'Player'),
        },
      });
    }

    // Prevent solo registration if user is already an active member of any team in this tournament
    const registeredTeams = await this.prisma.registration.findMany({
      where: {
        tournamentId,
        participantType: ParticipantType.TEAM,
        status: { in: [RegistrationStatus.PENDING, RegistrationStatus.APPROVED, RegistrationStatus.WAITLISTED] },
        teamId: { not: null },
      },
      select: { teamId: true },
    });
    const registeredTeamIds = registeredTeams.map((r) => r.teamId as string).filter(Boolean);
    if (registeredTeamIds.length > 0) {
      const existingTeamMember = await this.prisma.teamMember.findFirst({
        where: {
          playerProfileId: playerProfile.id,
          status: InvitationStatus.ACCEPTED,
          teamId: { in: registeredTeamIds },
        },
      });
      if (existingTeamMember) {
        throw new ConflictException(
          'You are already a member of another team in this tournament. Leave that team before joining another.'
        );
      }
    }

    const now = new Date();

    // Check if registration has not opened yet
    if (settings?.registrationStart && now < new Date(settings.registrationStart)) {
      throw new BadRequestException('Registration has not opened yet for this tournament.');
    }

    // 3. Verify registration timing constraints
    const isLate =
      tournament.status === 'REGISTRATION_CLOSED' ||
      tournament.status === 'LIVE' ||
      tournament.status === 'COMPLETED' ||
      tournament.status === 'ARCHIVED' ||
      (settings?.registrationEnd && now > new Date(settings.registrationEnd));

    if (isLate && (!settings || !settings.allowLateRegistration)) {
      throw new BadRequestException('Registration has closed for this tournament.');
    }

    if (tournament.status !== 'REGISTRATION_OPEN' && !isLate) {
      throw new BadRequestException('Registration is not currently open for this tournament.');
    }

    // Check capacity limit
    if (typeof settings?.maxParticipants === 'number') {
      const currentCount = await this.prisma.registration.count({
        where: {
          tournamentId,
          status: { in: [RegistrationStatus.PENDING, RegistrationStatus.APPROVED] },
        },
      });
      if (currentCount >= settings.maxParticipants) {
        throw new BadRequestException('Tournament registration is full.');
      }
    }

    // 4. Check for duplicate registrations
    const existingRegistration = await this.prisma.registration.findFirst({
      where: {
        tournamentId,
        playerProfileId: playerProfile.id,
      },
    });

    if (existingRegistration) {
      // If they already have an active registration, prevent duplicate
      if (
        existingRegistration.status === RegistrationStatus.PENDING ||
        existingRegistration.status === RegistrationStatus.APPROVED ||
        existingRegistration.status === RegistrationStatus.WAITLISTED
      ) {
        throw new ConflictException('You are already registered for this tournament.');
      }

      // If they previously withdrew or were rejected, we can re-activate/upsert their registration
      try {
        const registration = await this.prisma.registration.update({
          where: { id: existingRegistration.id },
          data: {
            status: RegistrationStatus.PENDING,
            checkInStatus: CheckInStatus.NOT_OPEN,
            seed: null,
            approvedBy: null,
            approvedAt: null,
            checkedInAt: null,
            notes: dto.notes || null,
          },
        });
        await this.notifyRegistrationSubmitted(
          tournament,
          registration.id,
          playerProfile.displayName || 'Player',
          false,
        );
        await this.cacheService.invalidateTournament(tournamentId).catch(() => {});
        return registration;
      } catch (err: any) {
        if (err?.code === 'P2002' || err?.status === 409) {
          throw new ConflictException('You are already registered for this tournament.');
        }
        throw err;
      }
    }

    // 5. Create new Registration
    try {
      const registration = await this.prisma.registration.create({
        data: {
          tournamentId,
          participantType: ParticipantType.PLAYER,
          playerProfileId: playerProfile.id,
          status: RegistrationStatus.PENDING,
          checkInStatus: CheckInStatus.NOT_OPEN,
          notes: dto.notes || null,
        },
      });

      // Emit authoritative notification to tournament organizer
      await this.notifyRegistrationSubmitted(
        tournament,
        registration.id,
        playerProfile.displayName || 'Player',
        false,
      );

      await this.cacheService.invalidateTournament(tournamentId).catch(() => {});
      return registration;
    } catch (err: any) {
      if (err?.code === 'P2002' || err?.status === 409) {
        throw new ConflictException('You are already registered for this tournament.');
      }
      throw err;
    }
  }

  async registerTeam(tournamentId: string, userId: string, dto: RegisterTeamDto) {
    // 1. Get Tournament and settings
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        settings: true,
        organizerProfile: true,
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    // 2. Verify team registration is allowed
    const settings = tournament.settings;
    if (settings && settings.allowTeams === false) {
      throw new BadRequestException('Team registrations are not allowed for this tournament.');
    }

    // Verify caller exists and enforce tournament-ownership conflict rule
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found.');
    }
    if (await this.isTournamentOwner(tournament, userId)) {
      throw new ForbiddenException('Tournament organizers cannot register a team in their own tournament.');
    }

    // Enforce Conflict Rule: A referee assigned in this tournament cannot register teams
    if (await this.isAssignedTournamentOfficial(tournamentId, userId)) {
      throw new ConflictException('Officials assigned to this tournament cannot register teams.');
    }

    // Check if the registering user has a Player profile (or auto-provision for authenticated user)
    let playerProfile = await this.prisma.playerProfile.findUnique({
      where: { userId },
    });

    if (!playerProfile) {
      playerProfile = await this.prisma.playerProfile.create({
        data: {
          userId,
          displayName: user.displayName || user.username || (user.email ? user.email.split('@')[0] : 'Player'),
        },
      });
    }

    // Verify target team exists and includes active members
    const team = await this.prisma.team.findUnique({
      where: { id: dto.teamId },
      include: {
        ownerPlayerProfile: true,
        members: {
          where: { status: InvitationStatus.ACCEPTED },
          include: { playerProfile: true },
        },
      },
    });

    if (!team) {
      throw new NotFoundException(`Team with ID ${dto.teamId} not found.`);
    }

    // Verify the caller is the team captain or an active member
    const isCaptain = team.ownerPlayerProfileId === playerProfile.id;
    const isMember = team.members.some((m) => m.playerProfileId === playerProfile.id);
    if (!isCaptain && !isMember) {
      throw new ForbiddenException('Only a team member or captain can register this team.');
    }

    // Collect all active player profile IDs in this team (including captain)
    // Note: Teams do not need a complete roster at initial registration; incomplete teams are permitted while registration is open.
    const memberProfileIds = new Set<string>();
    if (team.ownerPlayerProfileId) {
      memberProfileIds.add(team.ownerPlayerProfileId);
    }
    for (const m of team.members) {
      memberProfileIds.add(m.playerProfileId);
    }
    const profileIdList = Array.from(memberProfileIds);

    // Check embedded captain/member profiles if available
    if (team.ownerPlayerProfile?.userId && (await this.isTournamentOwner(tournament, team.ownerPlayerProfile.userId))) {
      throw new ForbiddenException(
        'Tournament organizers cannot participate as a team captain or member in their own tournament.'
      );
    }
    for (const m of team.members) {
      const mUserId = m.playerProfile?.userId;
      if (mUserId && (await this.isTournamentOwner(tournament, mUserId))) {
        throw new ForbiddenException(
          'Tournament organizers cannot participate as a team captain or member in their own tournament.'
        );
      }
    }

    // Verify no member or captain of the team is the tournament owner or an assigned official in this tournament
    const memberProfiles = this.prisma.playerProfile?.findMany
      ? await this.prisma.playerProfile.findMany({
          where: { id: { in: profileIdList } },
          include: { user: true },
        })
      : await Promise.all(
          profileIdList.map((pid) => this.prisma.playerProfile.findUnique({ where: { id: pid } }))
        ).then((rows) => rows.filter(Boolean));

    for (const mp of memberProfiles) {
      if (!mp) continue;
      const memberUserId = mp.userId;
      if (memberUserId && (await this.isTournamentOwner(tournament, memberUserId))) {
        throw new ForbiddenException(
          `Tournament organizers (${mp.displayName || 'Organizer'}) cannot participate in a competing team in their own tournament.`
        );
      }
      if (memberUserId && (await this.isAssignedTournamentOfficial(tournamentId, memberUserId))) {
        throw new ConflictException(
          `Team member "${mp.displayName}" is assigned as an official for this tournament and cannot compete.`
        );
      }
    }

    // Rule 1 & Rule 6: Check if any active member of this team is already registered in another team for this tournament
    const registeredOtherTeams = await this.prisma.registration.findMany({
      where: {
        tournamentId,
        participantType: ParticipantType.TEAM,
        status: { in: [RegistrationStatus.PENDING, RegistrationStatus.APPROVED, RegistrationStatus.WAITLISTED] },
        teamId: { not: dto.teamId },
      },
      select: { teamId: true },
    });
    const otherTeamIds = registeredOtherTeams.map((r) => r.teamId as string).filter(Boolean);

    if (otherTeamIds.length > 0) {
      const conflictingMember = await this.prisma.teamMember.findFirst({
        where: {
          teamId: { in: otherTeamIds },
          playerProfileId: { in: profileIdList },
          status: InvitationStatus.ACCEPTED,
        },
        include: { playerProfile: true },
      });

      if (conflictingMember) {
        if (conflictingMember.playerProfileId === playerProfile.id) {
          throw new ConflictException(
            'You are already a member of another team in this tournament. Leave that team before joining another.'
          );
        }
        const memberName = conflictingMember.playerProfile?.displayName || 'A member of this team';
        throw new ConflictException(
          `${memberName} is already a member of another team in this tournament.`
        );
      }
    }

    // Check if any member of this team is registered as a solo player in this tournament
    const conflictingSoloReg = await this.prisma.registration.findFirst({
      where: {
        tournamentId,
        participantType: ParticipantType.PLAYER,
        playerProfileId: { in: profileIdList },
        status: { in: [RegistrationStatus.PENDING, RegistrationStatus.APPROVED, RegistrationStatus.WAITLISTED] },
      },
    });

    if (conflictingSoloReg) {
      if (conflictingSoloReg.playerProfileId === playerProfile.id) {
        throw new ConflictException('You are already registered as a solo player in this tournament.');
      }
      throw new ConflictException(
        'A member of this team is already registered as a solo player in this tournament.'
      );
    }

    const now = new Date();

    // Check if registration has not opened yet
    if (settings?.registrationStart && now < new Date(settings.registrationStart)) {
      throw new BadRequestException('Registration has not opened yet for this tournament.');
    }

    // 3. Verify registration timing constraints
    const isLate =
      tournament.status === 'REGISTRATION_CLOSED' ||
      tournament.status === 'LIVE' ||
      tournament.status === 'COMPLETED' ||
      tournament.status === 'ARCHIVED' ||
      (settings?.registrationEnd && now > new Date(settings.registrationEnd));

    if (isLate && (!settings || !settings.allowLateRegistration)) {
      throw new BadRequestException('Registration has closed for this tournament.');
    }

    if (tournament.status !== 'REGISTRATION_OPEN' && !isLate) {
      throw new BadRequestException('Registration is not currently open for this tournament.');
    }

    // Check capacity limit
    if (typeof settings?.maxParticipants === 'number') {
      const currentCount = await this.prisma.registration.count({
        where: {
          tournamentId,
          status: { in: [RegistrationStatus.PENDING, RegistrationStatus.APPROVED] },
        },
      });
      if (currentCount >= settings.maxParticipants) {
        throw new BadRequestException('Tournament registration is full.');
      }
    }

    // 4. Check for duplicate registrations for this team
    const existingRegistration = await this.prisma.registration.findFirst({
      where: {
        tournamentId,
        teamId: dto.teamId,
      },
    });

    if (existingRegistration) {
      if (
        existingRegistration.status === RegistrationStatus.PENDING ||
        existingRegistration.status === RegistrationStatus.APPROVED ||
        existingRegistration.status === RegistrationStatus.WAITLISTED
      ) {
        throw new ConflictException('This team is already registered for this tournament.');
      }

      // If they withdrew or were rejected, we can reactivate/upsert
      try {
        const registration = await this.prisma.registration.update({
          where: { id: existingRegistration.id },
          data: {
            status: RegistrationStatus.PENDING,
            checkInStatus: CheckInStatus.NOT_OPEN,
            seed: null,
            approvedBy: null,
            approvedAt: null,
            checkedInAt: null,
            notes: dto.notes || null,
          },
        });

        await this.notifyRegistrationSubmitted(
          tournament,
          registration.id,
          team.name,
          true,
        );

        await this.cacheService.invalidateTournament(tournamentId).catch(() => {});
        return registration;
      } catch (err: any) {
        if (err?.code === 'P2002' || err?.status === 409) {
          throw new ConflictException('This team is already registered for this tournament.');
        }
        throw err;
      }
    }

    // 5. Create new Registration
    try {
      const registration = await this.prisma.registration.create({
        data: {
          tournamentId,
          participantType: ParticipantType.TEAM,
          teamId: dto.teamId,
          status: RegistrationStatus.PENDING,
          checkInStatus: CheckInStatus.NOT_OPEN,
          notes: dto.notes || null,
        },
      });

      // Emit authoritative notification to tournament organizer
      await this.notifyRegistrationSubmitted(
        tournament,
        registration.id,
        team.name,
        true,
      );

      await this.cacheService.invalidateTournament(tournamentId).catch(() => {});
      return registration;
    } catch (err: any) {
      if (err?.code === 'P2002' || err?.status === 409) {
        throw new ConflictException('This team is already registered for this tournament.');
      }
      throw err;
    }
  }

  async getTournamentRegistrations(tournamentId: string, userId: string) {
    // 1. Get tournament and check existence
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    // 2. Check if user is the organizer of the tournament
    const organizer = await this.prisma.organizerProfile.findUnique({
      where: { userId },
    });

    if (!organizer || tournament.organizerProfileId !== organizer.id) {
      throw new ForbiddenException('Only the tournament organizer can view registrations.');
    }

    // 3. Retrieve all registrations
    return this.prisma.registration.findMany({
      where: { tournamentId },
      include: {
        playerProfile: {
          select: {
            id: true,
            displayName: true,
            avatar: true,
            user: {
              select: {
                id: true,
                displayName: true,
                email: true,
                username: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async getMyRegistrations(userId: string) {
    const playerProfile = await this.prisma.playerProfile.findUnique({
      where: { userId },
    });

    if (!playerProfile) {
      return [];
    }

    return this.prisma.registration.findMany({
      where: { playerProfileId: playerProfile.id },
      include: {
        tournament: {
          select: {
            id: true,
            name: true,
            slug: true,
            gameTitle: true,
            status: true,
            type: true,
            settings: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async approveRegistration(registrationId: string, userId: string, dto: UpdateRegistrationStatusDto) {
    const registration = await this.prisma.registration.findUnique({
      where: { id: registrationId },
      include: {
        tournament: {
          include: {
            organizerProfile: true,
          },
        },
        playerProfile: true,
      },
    });

    if (!registration) {
      throw new NotFoundException(`Registration with ID ${registrationId} not found`);
    }

    // Verify organizer permission
    const organizer = await this.prisma.organizerProfile.findUnique({
      where: { userId },
    });

    if (!organizer || registration.tournament.organizerProfileId !== organizer.id) {
      throw new ForbiddenException('You do not have permission to modify registrations for this tournament.');
    }

    // Prevent approval of withdrawn registrations
    if (registration.status === RegistrationStatus.WITHDRAWN) {
      throw new BadRequestException('Cannot approve a withdrawn registration.');
    }

    // Enforce tournament-ownership self-participation protection on approval
    const ownerUserId = registration.tournament?.organizerProfile?.userId || organizer.userId;

    let registrantUserId = registration.playerProfile?.userId || null;
    if (!registrantUserId && registration.playerProfileId && this.prisma.playerProfile?.findUnique) {
      const registrantProfile = await this.prisma.playerProfile
        .findUnique({ where: { id: registration.playerProfileId } })
        .catch(() => null);
      registrantUserId = registrantProfile?.userId || null;
    }

    if (registrantUserId && registrantUserId === ownerUserId) {
      throw new ForbiddenException('Tournament organizer cannot be approved as a competitor in their own tournament.');
    }

    let registeredTeam: any = null;
    if (registration.teamId && this.prisma.team?.findUnique) {
      registeredTeam = await this.prisma.team.findUnique({
        where: { id: registration.teamId },
        include: {
          ownerPlayerProfile: true,
          members: {
            where: { status: InvitationStatus.ACCEPTED },
            include: { playerProfile: true },
          },
        },
      });

      if (registeredTeam) {
        let captainUserId = registeredTeam.ownerPlayerProfile?.userId || null;
        if (!captainUserId && registeredTeam.ownerPlayerProfileId && this.prisma.playerProfile?.findUnique) {
          const captainProfile = await this.prisma.playerProfile
            .findUnique({ where: { id: registeredTeam.ownerPlayerProfileId } })
            .catch(() => null);
          captainUserId = captainProfile?.userId || null;
        }
        if (captainUserId && captainUserId === ownerUserId) {
          throw new ForbiddenException(
            'Tournament organizer cannot be approved as a team captain or member in their own tournament.'
          );
        }

        for (const member of registeredTeam.members || []) {
          let memberUserId = member.playerProfile?.userId || null;
          if (!memberUserId && member.playerProfileId && this.prisma.playerProfile?.findUnique) {
            const memberProfile = await this.prisma.playerProfile
              .findUnique({ where: { id: member.playerProfileId } })
              .catch(() => null);
            memberUserId = memberProfile?.userId || null;
          }
          if (memberUserId && memberUserId === ownerUserId) {
            throw new ForbiddenException(
              'Tournament organizer cannot be approved as a team captain or member in their own tournament.'
            );
          }
        }
      }
    }

    const updated = await this.prisma.registration.update({
      where: { id: registrationId },
      data: {
        status: RegistrationStatus.APPROVED,
        approvedBy: userId,
        approvedAt: new Date(),
        seed: dto.seed !== undefined ? dto.seed : undefined,
        notes: dto.notes !== undefined ? dto.notes : undefined,
      },
    });

    // Notify user
    let recipientId = registrantUserId;
    if (!recipientId && registration.teamId) {
      if (!registeredTeam) {
        registeredTeam = await this.prisma.team.findUnique({
          where: { id: registration.teamId },
          include: { ownerPlayerProfile: true },
        });
      }
      recipientId = registeredTeam?.ownerPlayerProfile?.userId || null;
      if (!recipientId && registeredTeam?.ownerPlayerProfileId && this.prisma.playerProfile?.findUnique) {
        const capProf = await this.prisma.playerProfile
          .findUnique({ where: { id: registeredTeam.ownerPlayerProfileId } })
          .catch(() => null);
        recipientId = capProf?.userId || null;
      }
    }

    if (recipientId) {
      await this.notificationsService.notify(
        recipientId,
        'REGISTRATION_APPROVED',
        'Registration Approved',
        `Your registration for the tournament "${registration.tournament.name}" has been approved.`,
        {
          tournamentId: registration.tournamentId,
          registrationId: registration.id,
        }
      );
    }

    await this.auditLogsService.recordLog(
      userId,
      'REGISTRATION_APPROVED',
      'Registration',
      registration.id,
      { notes: dto.notes, seed: dto.seed },
      registration.tournamentId,
    );

    await this.cacheService.invalidateTournament(registration.tournamentId).catch(() => {});
    this.triggerGamesPlayedSyncForRegistration(registration);
    return updated;
  }

  async rejectRegistration(registrationId: string, userId: string, dto: UpdateRegistrationStatusDto) {
    const registration = await this.prisma.registration.findUnique({
      where: { id: registrationId },
      include: {
        tournament: true,
        playerProfile: true,
      },
    });

    if (!registration) {
      throw new NotFoundException(`Registration with ID ${registrationId} not found`);
    }

    // Verify organizer permission
    const organizer = await this.prisma.organizerProfile.findUnique({
      where: { userId },
    });

    if (!organizer || registration.tournament.organizerProfileId !== organizer.id) {
      throw new ForbiddenException('You do not have permission to modify registrations for this tournament.');
    }

    // Prevent rejection of withdrawn registrations
    if (registration.status === RegistrationStatus.WITHDRAWN) {
      throw new BadRequestException('Cannot reject a withdrawn registration.');
    }

    const updated = await this.prisma.registration.update({
      where: { id: registrationId },
      data: {
        status: RegistrationStatus.REJECTED,
        notes: dto.notes !== undefined ? dto.notes : undefined,
      },
    });

    // Notify user
    let recipientId = registration.playerProfile?.userId || null;
    if (!recipientId && registration.teamId) {
      const team = await this.prisma.team.findUnique({
        where: { id: registration.teamId },
        include: { ownerPlayerProfile: true },
      });
      recipientId = team?.ownerPlayerProfile?.userId || null;
    }

    if (recipientId) {
      await this.notificationsService.notify(
        recipientId,
        'REGISTRATION_REJECTED',
        'Registration Rejected',
        `Your registration for the tournament "${registration.tournament.name}" was rejected.`,
        {
          tournamentId: registration.tournamentId,
          registrationId: registration.id,
        }
      );
    }

    await this.auditLogsService.recordLog(
      userId,
      'REGISTRATION_REJECTED',
      'Registration',
      registration.id,
      { notes: dto.notes },
      registration.tournamentId,
    );

    await this.cacheService.invalidateTournament(registration.tournamentId).catch(() => {});
    this.triggerGamesPlayedSyncForRegistration(registration);
    return updated;
  }

  async waitlistRegistration(registrationId: string, userId: string, dto: UpdateRegistrationStatusDto) {
    const registration = await this.prisma.registration.findUnique({
      where: { id: registrationId },
      include: { tournament: true },
    });

    if (!registration) {
      throw new NotFoundException(`Registration with ID ${registrationId} not found`);
    }

    // Verify organizer permission
    const organizer = await this.prisma.organizerProfile.findUnique({
      where: { userId },
    });

    if (!organizer || registration.tournament.organizerProfileId !== organizer.id) {
      throw new ForbiddenException('You do not have permission to modify registrations for this tournament.');
    }

    // Prevent waitlisting of withdrawn registrations
    if (registration.status === RegistrationStatus.WITHDRAWN) {
      throw new BadRequestException('Cannot waitlist a withdrawn registration.');
    }

    const updated = await this.prisma.registration.update({
      where: { id: registrationId },
      data: {
        status: RegistrationStatus.WAITLISTED,
        notes: dto.notes !== undefined ? dto.notes : undefined,
      },
    });

    await this.cacheService.invalidateTournament(registration.tournamentId).catch(() => {});
    this.triggerGamesPlayedSyncForRegistration(registration);
    return updated;
  }

  async withdrawRegistration(registrationId: string, userId: string) {
    const registration = await this.prisma.registration.findUnique({
      where: { id: registrationId },
      include: { tournament: true },
    });

    if (!registration) {
      throw new NotFoundException(`Registration with ID ${registrationId} not found`);
    }

    const organizer = await this.prisma.organizerProfile.findUnique({
      where: { userId },
    });
    const isOrganizer = organizer && registration.tournament.organizerProfileId === organizer.id;

    if (registration.participantType === ParticipantType.PLAYER) {
      // Find current user's PlayerProfile
      const playerProfile = await this.prisma.playerProfile.findUnique({
        where: { userId },
      });

      const isOwner = playerProfile && registration.playerProfileId === playerProfile.id;

      if (!isOwner && !isOrganizer) {
        throw new ForbiddenException('You can only withdraw your own registrations or registrations for your tournament.');
      }
    } else {
      let isCaptain = false;
      if (registration.teamId) {
        const team = await this.prisma.team.findUnique({
          where: { id: registration.teamId },
        });
        const playerProfile = await this.prisma.playerProfile.findUnique({
          where: { userId },
        });
        if (team && playerProfile && team.ownerPlayerProfileId === playerProfile.id) {
          isCaptain = true;
        }
      }

      if (!isOrganizer && !isCaptain) {
        throw new ForbiddenException(
          'Team registrations can only be withdrawn by the team captain or tournament organizer.'
        );
      }
    }

    const updated = await this.prisma.registration.update({
      where: { id: registrationId },
      data: {
        status: RegistrationStatus.WITHDRAWN,
      },
    });

    await this.cacheService.invalidateTournament(registration.tournamentId).catch(() => {});
    this.triggerGamesPlayedSyncForRegistration(registration);
    return updated;
  }

  async checkInRegistration(registrationId: string, userId: string) {
    const registration = await this.prisma.registration.findUnique({
      where: { id: registrationId },
      include: {
        tournament: {
          include: {
            settings: true,
          },
        },
      },
    });

    if (!registration) {
      throw new NotFoundException(`Registration with ID ${registrationId} not found`);
    }

    const playerProfile = await this.prisma.playerProfile.findUnique({
      where: { userId },
    });

    const organizer = await this.prisma.organizerProfile.findUnique({
      where: { userId },
    });

    const isPlayer = playerProfile && registration.playerProfileId === playerProfile.id;
    const isOrganizer = organizer && registration.tournament.organizerProfileId === organizer.id;

    if (!isPlayer && !isOrganizer) {
      throw new ForbiddenException('You do not have permission to check-in this registration.');
    }

    // For player checking in themselves:
    if (isPlayer && !isOrganizer) {
      // Only approved registrations can check-in
      if (registration.status !== RegistrationStatus.APPROVED) {
        throw new BadRequestException('Only approved registrations can check-in.');
      }

      // Check if check-in is open
      const isOpen = this.isCheckInOpen(registration.tournament, registration);
      if (!isOpen) {
        throw new BadRequestException('Check-in is not open yet.');
      }
    }

    // Organizers bypass checks for a force check-in, or players who meet requirements can check-in
    const updated = await this.prisma.registration.update({
      where: { id: registrationId },
      data: {
        checkInStatus: CheckInStatus.CHECKED_IN,
        checkedInAt: new Date(),
      },
    });

    await this.cacheService.invalidateTournament(registration.tournamentId).catch(() => {});
    this.triggerGamesPlayedSyncForRegistration(registration);
    return updated;
  }

  async syncRegistrations(
    tournamentId: string,
    userId: string,
    participants: Array<{ id?: string; name?: string; displayName?: string; seed?: number; isTeam?: boolean; teamName?: string; isMock?: boolean; email?: string }>
  ) {
    if (!isValidUuid(tournamentId)) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: { organizerProfile: true },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    const organizer = await this.prisma.organizerProfile.findUnique({
      where: { userId },
    });

    if (!organizer || tournament.organizerProfileId !== organizer.id) {
      throw new ForbiddenException('Only the tournament organizer can sync registrations.');
    }

    const organizerUserId = tournament.organizerProfile?.userId || organizer.userId || userId;
    const results: any[] = [];
    const usedPlayerProfileIds = new Set<string>();

    // Pass 1: Resolve participants and validate ownership / official conflict rules before any writes
    const resolvedItems: Array<{
      p: any;
      pName: string;
      seedNumber: number;
      reg: any;
      playerProfile: any;
    }> = [];

    for (let i = 0; i < participants.length; i++) {
      const p = participants[i];
      const pName = p.name || p.displayName || `Player ${i + 1}`;
      const seedNumber = p.seed !== undefined ? p.seed : i + 1;
      const isIdUuid = isValidUuid(p.id);

      // Direct user ID guard (catches organizer or assigned official even before profile resolution)
      if (p.id && p.id === organizerUserId) {
        throw new ForbiddenException(
          'Tournament organizer cannot be synced or registered as a competitor in their own tournament.'
        );
      }
      if (p.id && (await this.isAssignedTournamentOfficial(tournamentId, p.id))) {
        throw new ConflictException('Officials assigned to this tournament cannot be synced as competitors.');
      }

      // 1. Check if p.id refers directly to an existing Registration in this tournament
      let reg: any = null;
      if (isIdUuid) {
        reg = await this.prisma.registration.findFirst({
          where: {
            id: p.id,
            tournamentId,
          },
          include: {
            playerProfile: true,
          },
        });
      }

      if (reg) {
        const existingRegUserId =
          reg.playerProfile?.userId ||
          (reg.playerProfileId && this.prisma.playerProfile?.findUnique
            ? (await this.prisma.playerProfile.findUnique({ where: { id: reg.playerProfileId } }).catch(() => null))?.userId
            : null);

        if (existingRegUserId === organizerUserId) {
          throw new ForbiddenException(
            'Tournament organizer cannot be synced or registered as a competitor in their own tournament.'
          );
        }
        if (existingRegUserId && (await this.isAssignedTournamentOfficial(tournamentId, existingRegUserId))) {
          throw new ConflictException('Officials assigned to this tournament cannot be synced as competitors.');
        }

        if (reg.teamId && this.prisma.team?.findUnique) {
          const team = await this.prisma.team.findUnique({
            where: { id: reg.teamId },
            include: {
              ownerPlayerProfile: true,
              members: {
                where: { status: InvitationStatus.ACCEPTED },
                include: { playerProfile: true },
              },
            },
          });
          if (team) {
            const teamUserIds = new Set<string>();
            if (team.ownerPlayerProfile?.userId) {
              teamUserIds.add(team.ownerPlayerProfile.userId);
            } else if (team.ownerPlayerProfileId && this.prisma.playerProfile?.findUnique) {
              const capProf = await this.prisma.playerProfile
                .findUnique({ where: { id: team.ownerPlayerProfileId } })
                .catch(() => null);
              if (capProf?.userId) teamUserIds.add(capProf.userId);
            }
            for (const m of team.members || []) {
              if (m.playerProfile?.userId) {
                teamUserIds.add(m.playerProfile.userId);
              } else if (m.playerProfileId && this.prisma.playerProfile?.findUnique) {
                const memProf = await this.prisma.playerProfile
                  .findUnique({ where: { id: m.playerProfileId } })
                  .catch(() => null);
                if (memProf?.userId) teamUserIds.add(memProf.userId);
              }
            }
            if (teamUserIds.has(organizerUserId)) {
              throw new ForbiddenException(
                'Tournament organizer cannot be synced or registered as a competitor in their own tournament.'
              );
            }
            for (const uid of teamUserIds) {
              if (await this.isAssignedTournamentOfficial(tournamentId, uid)) {
                throw new ConflictException('Officials assigned to this tournament cannot be synced as competitors.');
              }
            }
          }
        }
      }

      let playerProfile: any = reg?.playerProfile || null;

      // 2. If no registration was matched by p.id, resolve existing PlayerProfile / User (without mutating yet)
      if (!playerProfile) {
        if (isIdUuid && this.prisma.playerProfile?.findFirst) {
          playerProfile = await this.prisma.playerProfile.findFirst({
            where: {
              OR: [
                { id: p.id },
                { userId: p.id },
              ],
            },
          });
        } else if (p.id && !isIdUuid && this.prisma.playerProfile?.findUnique) {
          playerProfile =
            (await this.prisma.playerProfile.findUnique({ where: { id: p.id } }).catch(() => null)) ||
            (await this.prisma.playerProfile.findUnique({ where: { userId: p.id } }).catch(() => null));
        }

        if (playerProfile?.userId === organizerUserId) {
          throw new ForbiddenException(
            'Tournament organizer cannot be synced or registered as a competitor in their own tournament.'
          );
        }
        if (playerProfile?.userId && (await this.isAssignedTournamentOfficial(tournamentId, playerProfile.userId))) {
          throw new ConflictException('Officials assigned to this tournament cannot be synced as competitors.');
        }

        // Avoid colliding player profiles in same tournament batch
        if (playerProfile && usedPlayerProfileIds.has(playerProfile.id)) {
          playerProfile = null;
        }

        // Check by email if real participant
        if (!playerProfile && p.email && !p.isMock && this.prisma.user?.findUnique) {
          const userByEmail = await this.prisma.user.findUnique({
            where: { email: p.email },
            include: { playerProfile: true },
          });
          if (userByEmail) {
            if (userByEmail.id === organizerUserId) {
              throw new ForbiddenException(
                'Tournament organizer cannot be synced or registered as a competitor in their own tournament.'
              );
            }
            if (await this.isAssignedTournamentOfficial(tournamentId, userByEmail.id)) {
              throw new ConflictException('Officials assigned to this tournament cannot be synced as competitors.');
            }
            if (userByEmail.playerProfile && !usedPlayerProfileIds.has(userByEmail.playerProfile.id)) {
              playerProfile = userByEmail.playerProfile;
            }
          }
        }

        // Check by displayName if not mock and not already used
        if (!playerProfile && !p.isMock && pName && this.prisma.playerProfile?.findFirst) {
          const profByName = await this.prisma.playerProfile.findFirst({
            where: { displayName: pName },
          });
          if (profByName) {
            if (profByName.userId === organizerUserId) {
              throw new ForbiddenException(
                'Tournament organizer cannot be synced or registered as a competitor in their own tournament.'
              );
            }
            if (profByName.userId && (await this.isAssignedTournamentOfficial(tournamentId, profByName.userId))) {
              throw new ConflictException('Officials assigned to this tournament cannot be synced as competitors.');
            }
            if (!usedPlayerProfileIds.has(profByName.id)) {
              playerProfile = profByName;
            }
          }
        }
      }

      // Final validation on resolved profile before writes
      if (playerProfile?.userId === organizerUserId) {
        throw new ForbiddenException(
          'Tournament organizer cannot be synced or registered as a competitor in their own tournament.'
        );
      }
      if (playerProfile?.userId && (await this.isAssignedTournamentOfficial(tournamentId, playerProfile.userId))) {
        throw new ConflictException('Officials assigned to this tournament cannot be synced as competitors.');
      }

      if (playerProfile) {
        usedPlayerProfileIds.add(playerProfile.id);
      }

      resolvedItems.push({ p, pName, seedNumber, reg, playerProfile });
    }

    // Pass 2: Persist mock profiles (when needed) and sync registrations
    for (let i = 0; i < resolvedItems.length; i++) {
      const { p, pName, seedNumber } = resolvedItems[i];
      let { reg, playerProfile } = resolvedItems[i];

      // If no player profile found, create a placeholder User & PlayerProfile with valid backend UUIDs
      if (!playerProfile) {
        const mockUsername = `mock_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 8).toLowerCase()}`;
        const mockEmail = `${mockUsername}@bracketchamp.internal`;
        const newUser = await this.prisma.user.create({
          data: {
            displayName: pName,
            email: mockEmail,
            username: mockUsername,
            bcid: null,
            role: 'PLAYER',
            status: 'ACTIVE',
            isEmailVerified: true,
            playerProfile: {
              create: {
                displayName: pName,
                isVerified: false,
              },
            },
          },
          include: { playerProfile: true },
        });
        playerProfile = newUser.playerProfile;
        if (playerProfile) {
          usedPlayerProfileIds.add(playerProfile.id);
        }
      }

      // 3. Find or create registration for tournament + playerProfile
      if (!reg && playerProfile) {
        reg = await this.prisma.registration.findFirst({
          where: {
            tournamentId,
            playerProfileId: playerProfile.id,
          },
          include: {
            playerProfile: true,
          },
        });
      }

      if (!reg) {
        reg = await this.prisma.registration.create({
          data: {
            tournamentId,
            participantType: p.isTeam ? ParticipantType.TEAM : ParticipantType.PLAYER,
            playerProfileId: playerProfile?.id || null,
            status: RegistrationStatus.APPROVED,
            checkInStatus: CheckInStatus.CHECKED_IN,
            seed: seedNumber,
            approvedBy: userId,
            approvedAt: new Date(),
            checkedInAt: new Date(),
            notes: pName,
          },
          include: {
            playerProfile: true,
          },
        });
      } else {
        reg = await this.prisma.registration.update({
          where: { id: reg.id },
          data: {
            status: RegistrationStatus.APPROVED,
            checkInStatus: CheckInStatus.CHECKED_IN,
            seed: seedNumber,
            approvedBy: userId,
            approvedAt: new Date(),
            checkedInAt: reg.checkedInAt || new Date(),
            notes: pName,
          },
          include: {
            playerProfile: true,
          },
        });
      }
      results.push(reg);
    }

    // Clean up any obsolete placeholder mock registrations for this tournament not in current batch
    const syncedRegistrationIds = results.map(r => r.id);
    await this.prisma.registration.deleteMany({
      where: {
        tournamentId,
        id: { notIn: syncedRegistrationIds },
        playerProfile: {
          user: {
            email: { contains: '@bracketchamp.internal' },
          },
        },
      },
    }).catch(() => {});

    // Any remaining PENDING registrations that were not included in the synced batch
    // should be transitioned to WAITLISTED so bracket generation is not blocked.
    await this.prisma.registration.updateMany({
      where: {
        tournamentId,
        status: RegistrationStatus.PENDING,
        id: { notIn: syncedRegistrationIds },
      },
      data: {
        status: RegistrationStatus.WAITLISTED,
      },
    }).catch(() => {});

    await this.cacheService.invalidateTournament(tournamentId).catch(() => {});
    if (this.gamesPlayedService) {
      void Promise.resolve()
        .then(() => this.gamesPlayedService?.syncTournamentParticipants(tournamentId))
        .catch(() => {});
    }
    return results;
  }
}
