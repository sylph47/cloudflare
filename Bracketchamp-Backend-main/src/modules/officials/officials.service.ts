import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { MatchStatus as PrismaMatchStatus, User } from '@prisma/client';
import * as crypto from 'crypto';
import { AddTournamentOfficialDto } from './dto/add-tournament-official.dto';
import { AssignMatchOfficialDto } from './dto/assign-match-official.dto';
import { InviteOfficialDto } from './dto/invite-official.dto';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';

export const OfficialInviteStatus = {
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  EXPIRED: 'EXPIRED',
  REVOKED: 'REVOKED',
  DECLINED: 'DECLINED',
} as const;
export type OfficialInviteStatus = (typeof OfficialInviteStatus)[keyof typeof OfficialInviteStatus];

export const Role = {
  PLAYER: 'PLAYER',
  ORGANIZER: 'ORGANIZER',
  OFFICIAL: 'OFFICIAL',
  ADMIN: 'ADMIN',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export const TournamentVisibility = {
  PUBLIC: 'PUBLIC',
  PRIVATE: 'PRIVATE',
} as const;
export type TournamentVisibility = (typeof TournamentVisibility)[keyof typeof TournamentVisibility];

export const MatchStatus = {
  PENDING: 'PENDING',
  READY: 'READY',
  SCHEDULED: 'SCHEDULED',
  LIVE: 'LIVE',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  WALKOVER: 'WALKOVER',
} as const;
export type MatchStatus = (typeof MatchStatus)[keyof typeof MatchStatus];

export const RegistrationStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  WAITLISTED: 'WAITLISTED',
  WITHDRAWN: 'WITHDRAWN',
} as const;
export type RegistrationStatus = (typeof RegistrationStatus)[keyof typeof RegistrationStatus];

export const InvitationStatus = {
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  DECLINED: 'DECLINED',
  REMOVED: 'REMOVED',
} as const;
export type InvitationStatus = (typeof InvitationStatus)[keyof typeof InvitationStatus];

@Injectable()
export class OfficialsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Helper to verify a user is not registered as a competitor in this tournament
   */
  async assertUserNotCompetitor(tournamentId: string, userId: string, actionName: string = 'serve as an official') {
    const playerProfile = await this.prisma.playerProfile.findUnique({
      where: { userId },
    });
    if (!playerProfile) return;

    // Solo registration check
    const soloReg = await this.prisma.registration.findFirst({
      where: {
        tournamentId,
        playerProfileId: playerProfile.id,
        status: { in: [RegistrationStatus.PENDING, RegistrationStatus.APPROVED, RegistrationStatus.WAITLISTED] as any },
      },
    });
    if (soloReg) {
      throw new ConflictException(`This user is registered as a competitor in this tournament and cannot ${actionName}.`);
    }

    // Team registration check
    const registeredTeams = await this.prisma.registration.findMany({
      where: {
        tournamentId,
        participantType: 'TEAM',
        status: { in: [RegistrationStatus.PENDING, RegistrationStatus.APPROVED, RegistrationStatus.WAITLISTED] as any },
        teamId: { not: null },
      },
      select: { teamId: true },
    });
    const registeredTeamIds = registeredTeams.map((r) => r.teamId as string).filter(Boolean);
    if (registeredTeamIds.length > 0) {
      const teamMember = await this.prisma.teamMember.findFirst({
        where: {
          playerProfileId: playerProfile.id,
          status: InvitationStatus.ACCEPTED,
          teamId: { in: registeredTeamIds },
        },
      });
      if (teamMember) {
        throw new ConflictException(`This user is a competitor on a registered team in this tournament and cannot ${actionName}.`);
      }
    }
  }

  /**
   * Retrieve officials assigned to a tournament
   */
  async getTournamentOfficials(tournamentId: string, currentUser?: User) {
    if (!tournamentId) {
      throw new BadRequestException('Tournament ID is required');
    }

    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        organizerProfile: true,
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    // Visibility / Authorization check for private tournaments
    if (tournament.visibility === TournamentVisibility.PRIVATE) {
      if (!currentUser) {
        throw new UnauthorizedException('Authentication required for private tournaments');
      }
      const isOrganizer = tournament.organizerProfile?.userId === currentUser.id;
      const isAdmin = currentUser.role === Role.ADMIN;
      if (!isOrganizer && !isAdmin) {
        const isAssigned = await this.prisma.tournamentOfficial.findUnique({
          where: {
            tournamentId_userId: {
              tournamentId,
              userId: currentUser.id,
            },
          },
        });
        if (!isAssigned) {
          throw new ForbiddenException('You do not have access to this private tournament');
        }
      }
    }

    // Retrieve tournament officials along with user profile and match assignments
    const tournamentOfficials = await this.prisma.tournamentOfficial.findMany({
      where: { tournamentId },
      include: {
        user: {
          include: {
            officialProfile: true,
          },
        },
        matchAssignments: {
          include: {
            match: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return tournamentOfficials.map(to => this.formatOfficialResponse(to, tournament));
  }

  /**
   * Add a real official to a tournament's workforce crew
   */
  async addTournamentOfficial(tournamentId: string, user: User, dto: AddTournamentOfficialDto) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        organizerProfile: true,
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    // Authorization: Only the tournament organizer or an ADMIN can add officials
    if (tournament.organizerProfile?.userId !== user.id && user.role !== Role.ADMIN) {
      throw new ForbiddenException('Only the tournament organizer can add match officials.');
    }

    // Verify official user exists
    const officialUser = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      include: {
        officialProfile: true,
      },
    });

    if (!officialUser) {
      throw new NotFoundException(`User with ID ${dto.userId} not found`);
    }

    // Check if already assigned to this tournament
    const existing = await this.prisma.tournamentOfficial.findUnique({
      where: {
        tournamentId_userId: {
          tournamentId,
          userId: dto.userId,
        },
      },
    });

    if (existing) {
      throw new ConflictException('Official is already assigned to this tournament.');
    }

    // Enforce Conflict Rule: A competitor registered in this tournament cannot be enrolled as an official
    await this.assertUserNotCompetitor(tournamentId, dto.userId, 'be enrolled as an official');

    const created = await this.prisma.tournamentOfficial.create({
      data: {
        tournamentId,
        userId: dto.userId,
        role: dto.role || 'REFEREE',
        status: dto.status || 'Available',
      },
      include: {
        user: {
          include: {
            officialProfile: true,
          },
        },
        matchAssignments: {
          include: {
            match: true,
          },
        },
      },
    });

    return this.formatOfficialResponse(created, tournament);
  }

  /**
   * Compatibility alias for addTournamentOfficial
   */
  async addOfficialToTournament(tournamentId: string, dto: AddTournamentOfficialDto, user?: User) {
    return this.addTournamentOfficial(tournamentId, user || ({ id: 'admin', role: Role.ADMIN } as any), dto);
  }

  /**
   * Remove an official from the tournament workforce crew
   */
  async removeTournamentOfficial(tournamentId: string, officialId: string, user: User) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        organizerProfile: true,
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    if (tournament.organizerProfile?.userId !== user.id && user.role !== Role.ADMIN) {
      throw new ForbiddenException('Only the tournament organizer can remove match officials.');
    }

    const targetOfficial = await this.prisma.tournamentOfficial.findFirst({
      where: {
        tournamentId,
        OR: [
          { id: officialId },
          { userId: officialId },
        ],
      },
    });

    if (!targetOfficial) {
      throw new NotFoundException(`Tournament official "${officialId}" not found in this tournament`);
    }

    await this.prisma.tournamentOfficial.delete({
      where: { id: targetOfficial.id },
    });

    return {
      success: true,
      message: 'Official removed from tournament workforce successfully.',
    };
  }

  /**
   * Assign an official to a specific match
   */
  async assignMatchOfficial(matchId: string, user: User, dto: AssignMatchOfficialDto) {
    const match = await this.prisma.bracketMatch.findUnique({
      where: { id: matchId },
      include: {
        bracket: {
          include: {
            tournament: {
              include: {
                organizerProfile: true,
              },
            },
          },
        },
        swissRound: {
          include: {
            stage: {
              include: {
                tournament: {
                  include: {
                    organizerProfile: true,
                  },
                },
              },
            },
          },
        },
        roundRobinRound: {
          include: {
            stage: {
              include: {
                tournament: {
                  include: {
                    organizerProfile: true,
                  },
                },
              },
            },
          },
        },
        group: {
          include: {
            tournament: {
              include: {
                organizerProfile: true,
              },
            },
          },
        },
        officialAssignments: true,
      },
    });

    if (!match) {
      throw new NotFoundException(`Match with ID ${matchId} not found`);
    }

    const tournament =
      match.bracket?.tournament ||
      match.swissRound?.stage?.tournament ||
      match.roundRobinRound?.stage?.tournament ||
      match.group?.tournament;

    if (!tournament) {
      throw new NotFoundException('Tournament associated with this match was not found');
    }

    // Verify organizer permission
    if (tournament.organizerProfile?.userId !== user.id && user.role !== Role.ADMIN) {
      throw new ForbiddenException('Only the tournament organizer can assign officials to matches.');
    }

    if (this.isTournamentClosedStatus(tournament.status)) {
      throw new BadRequestException('Cannot assign officials to matches in a completed or archived tournament.');
    }

    // Support explicit organizer-managed match reservation
    const isOrganizerManaged = dto.officialId === 'ORGANIZER' || dto.role === 'ORGANIZER_MANAGED';
    if (isOrganizerManaged) {
      let organizerOfficial = await this.prisma.tournamentOfficial.findFirst({
        where: {
          tournamentId: tournament.id,
          userId: user.id,
        },
        include: { user: true },
      });

      if (!organizerOfficial) {
        organizerOfficial = await this.prisma.tournamentOfficial.create({
          data: {
            tournamentId: tournament.id,
            userId: user.id,
            role: 'ORGANIZER',
            status: 'Available',
          },
          include: { user: true },
        });
      }

      // Remove any existing assignments for this match to ensure clean organizer-managed override
      await this.prisma.matchOfficialAssignment.deleteMany({
        where: { matchId: match.id },
      });

      const assignment = await this.prisma.matchOfficialAssignment.create({
        data: {
          matchId: match.id,
          tournamentOfficialId: organizerOfficial.id,
          role: 'ORGANIZER_MANAGED',
        },
      });

      return {
        success: true,
        assignmentId: assignment.id,
        matchId: match.id,
        officialId: organizerOfficial.id,
        officialUserId: user.id,
        officialName: user.displayName || 'Tournament Organizer',
        role: 'ORGANIZER_MANAGED',
        assignedAt: assignment.assignedAt,
      };
    }

    // Resolve official record
    let tournamentOfficial = await this.prisma.tournamentOfficial.findFirst({
      where: {
        tournamentId: tournament.id,
        OR: [
          { id: dto.officialId },
          { userId: dto.officialId },
        ],
      },
      include: {
        user: true,
      },
    });

    // If not yet part of the tournament, resolve from User and auto-enroll
    if (!tournamentOfficial) {
      const candidateUser = await this.prisma.user.findFirst({
        where: {
          OR: [
            { id: dto.officialId },
            { username: dto.officialId },
            { displayName: dto.officialId },
          ],
        },
      });

      if (!candidateUser) {
        throw new NotFoundException(`Official with ID or identifier "${dto.officialId}" not found`);
      }

      // Enforce Conflict Rule: A competitor registered in this tournament cannot be assigned as an official
      await this.assertUserNotCompetitor(tournament.id, candidateUser.id, 'be assigned to matches');

      tournamentOfficial = await this.prisma.tournamentOfficial.create({
        data: {
          tournamentId: tournament.id,
          userId: candidateUser.id,
          role: dto.role || 'REFEREE',
          status: 'Available',
        },
        include: {
          user: true,
        },
      });
    } else {
      // Enforce Conflict Rule: A competitor registered in this tournament cannot be assigned as an official
      await this.assertUserNotCompetitor(tournament.id, tournamentOfficial.userId, 'be assigned to matches');
    }

    // Clear any conflicting assignments on this match to ensure clean match-specific override
    await this.prisma.matchOfficialAssignment.deleteMany({
      where: {
        matchId: match.id,
        tournamentOfficialId: { not: tournamentOfficial.id },
      },
    });

    // Persist assignment
    const assignment = await this.prisma.matchOfficialAssignment.upsert({
      where: {
        matchId_tournamentOfficialId: {
          matchId: match.id,
          tournamentOfficialId: tournamentOfficial.id,
        },
      },
      create: {
        matchId: match.id,
        tournamentOfficialId: tournamentOfficial.id,
        role: dto.role || 'MAIN_REFEREE',
      },
      update: {
        role: dto.role || 'MAIN_REFEREE',
      },
    });

    // If the match is currently LIVE, update official status to Busy
    if (match.status === MatchStatus.LIVE) {
      await this.prisma.tournamentOfficial.update({
        where: { id: tournamentOfficial.id },
        data: { status: 'Busy' },
      });
    }

    const officialUser = tournamentOfficial.user || await this.prisma.user.findUnique({ where: { id: tournamentOfficial.userId } });

    return {
      success: true,
      assignmentId: assignment.id,
      matchId: match.id,
      officialId: tournamentOfficial.id,
      officialUserId: tournamentOfficial.userId,
      officialName: officialUser?.displayName || 'Match Official',
      role: assignment.role,
      assignedAt: assignment.assignedAt,
    };
  }

  /**
   * Unassign an official from a match
   */
  async unassignMatchOfficial(matchId: string, user: User, officialId?: string) {
    const match = await this.prisma.bracketMatch.findUnique({
      where: { id: matchId },
      include: {
        bracket: {
          include: {
            tournament: {
              include: {
                organizerProfile: true,
              },
            },
          },
        },
        swissRound: {
          include: {
            stage: {
              include: {
                tournament: {
                  include: {
                    organizerProfile: true,
                  },
                },
              },
            },
          },
        },
        roundRobinRound: {
          include: {
            stage: {
              include: {
                tournament: {
                  include: {
                    organizerProfile: true,
                  },
                },
              },
            },
          },
        },
        group: {
          include: {
            tournament: {
              include: {
                organizerProfile: true,
              },
            },
          },
        },
        officialAssignments: true,
      },
    });

    if (!match) {
      throw new NotFoundException(`Match with ID ${matchId} not found`);
    }

    const tournament =
      match.bracket?.tournament ||
      match.swissRound?.stage?.tournament ||
      match.roundRobinRound?.stage?.tournament ||
      match.group?.tournament;

    if (!tournament) {
      throw new NotFoundException('Tournament associated with this match was not found');
    }

    if (tournament.organizerProfile?.userId !== user.id && user.role !== Role.ADMIN) {
      throw new ForbiddenException('Only the tournament organizer can unassign officials from matches.');
    }

    if (officialId) {
      const targetAssignment = await this.prisma.matchOfficialAssignment.findFirst({
        where: {
          matchId,
          OR: [
            { tournamentOfficialId: officialId },
            { tournamentOfficial: { userId: officialId } },
          ],
        },
      });

      if (targetAssignment) {
        await this.prisma.matchOfficialAssignment.delete({
          where: { id: targetAssignment.id },
        });
      }
    } else {
      // Clear all assignments for this match
      await this.prisma.matchOfficialAssignment.deleteMany({
        where: { matchId },
      });
    }

    return {
      success: true,
      message: 'Official unassigned from match successfully.',
    };
  }

  /**
   * List available registered officials in the platform
   */
  async listAvailableOfficials(search?: string) {
    const whereClause: any = {
      OR: [
        { role: Role.OFFICIAL },
        { officialProfile: { isNot: null } },
      ],
    };

    if (search && search.trim() !== '') {
      whereClause.AND = [
        {
          OR: [
            { displayName: { contains: search, mode: 'insensitive' } },
            { username: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
          ],
        },
      ];
    }

    const users = await this.prisma.user.findMany({
      where: whereClause,
      include: {
        officialProfile: true,
      },
      take: 50,
      orderBy: { displayName: 'asc' },
    });

    return users.map(u => ({
      id: u.id,
      userId: u.id,
      name: u.displayName,
      username: u.username,
      avatarUrl: u.photoUrl || undefined,
      certificationLevel: u.officialProfile?.certification || 'Regional',
      bio: u.officialProfile?.bio || undefined,
      experience: u.officialProfile?.experience || undefined,
      verified: u.officialProfile?.verified ?? false,
      performanceRating: 0,
    }));
  }

  /**
   * Private helper to format a TournamentOfficial record for API consumers
   */
  private formatOfficialResponse(to: any, tournament: any) {
    const isClosed = this.isTournamentClosedStatus(tournament?.status);
    const assignedMatches = (to.matchAssignments || []).map((ma: any) => ma.match).filter(Boolean);
    const liveMatches = isClosed
      ? []
      : assignedMatches.filter((m: any) => m.status === MatchStatus.LIVE);
    const completedMatches = assignedMatches.filter((m: any) => m.status === MatchStatus.COMPLETED);

    let status = to.status || 'Available';
    if (isClosed && status === 'Busy') {
      status = 'Available';
    } else if (!isClosed && liveMatches.length > 0 && status === 'Available') {
      status = 'Busy';
    }

    return {
      id: to.id,
      userId: to.userId,
      name: to.user?.displayName || 'Match Official',
      username: to.user?.username,
      avatarUrl: to.user?.photoUrl || undefined,
      email: to.user?.email,
      status: status,
      role: to.role || 'REFEREE',
      assignedTournamentId: tournament.id,
      assignedTournamentName: tournament.name,
      tournamentStatus: tournament.status,
      certificationLevel: to.user?.officialProfile?.certification || 'Regional',
      bio: to.user?.officialProfile?.bio || undefined,
      experience: to.user?.officialProfile?.experience || undefined,
      verified: to.user?.officialProfile?.verified ?? false,
      // Real performance rating: 0 indicates unrated (never fabricated)
      performanceRating: 0,
      matchesToday: isClosed ? 0 : assignedMatches.length,
      matchesOfficiated: completedMatches.length,
      assignedMatches: assignedMatches.map((m: any) => ({
        id: m.id,
        round: m.round,
        matchNumber: m.matchNumber,
        status: m.status,
      })),
      hasTournamentAccess: true,
      isTournamentDefault: true,
      createdAt: to.createdAt,
      updatedAt: to.updatedAt,
    };
  }

  /**
   * Helper to hash an invitation token with SHA-256
   */
  hashToken(token: string): string {
    return crypto.createHash('sha256').update(token.trim()).digest('hex');
  }

  /**
   * Helper to generate a human-readable invite code
   */
  generateInviteCode(): string {
    return 'REF-' + crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  /**
   * Retrieve all referee invitations for a tournament (Organizer / Admin only)
   */
  async getTournamentInvitations(tournamentId: string, user: User) {
    if (!tournamentId) {
      throw new BadRequestException('Tournament ID is required');
    }

    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: { organizerProfile: true },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    if (tournament.organizerProfile?.userId !== user.id && user.role !== Role.ADMIN) {
      throw new ForbiddenException('Only the tournament organizer can view official invitations.');
    }

    const invitations = await this.prisma.officialInvitation.findMany({
      where: { tournamentId },
      include: {
        acceptedByUser: {
          select: {
            id: true,
            displayName: true,
            username: true,
            email: true,
            photoUrl: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const now = new Date();
    return invitations.map((inv) => {
      let status = inv.status;
      if (status === OfficialInviteStatus.PENDING && inv.expiresAt < now) {
        status = OfficialInviteStatus.EXPIRED;
      }

      return {
        id: inv.id,
        tournamentId: inv.tournamentId,
        tournamentName: tournament.name,
        name: inv.name,
        email: inv.email,
        phoneNumber: inv.phoneNumber,
        role: inv.role,
        status,
        inviteCode: inv.inviteCode,
        expiresAt: inv.expiresAt,
        acceptedAt: inv.acceptedAt,
        acceptedUser: inv.acceptedByUser,
        createdAt: inv.createdAt,
        updatedAt: inv.updatedAt,
      };
    });
  }

  /**
   * Create a new referee invitation (Organizer / Admin only)
   */
  async createOfficialInvitation(tournamentId: string, user: User, dto: InviteOfficialDto, reqHost?: string) {
    if (!tournamentId) {
      throw new BadRequestException('Tournament ID is required');
    }

    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: { organizerProfile: true },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    if (tournament.organizerProfile?.userId !== user.id && user.role !== Role.ADMIN) {
      throw new ForbiddenException('Only the tournament organizer can invite match officials.');
    }

    if (this.isTournamentClosedStatus(tournament.status)) {
      throw new BadRequestException('Cannot send referee invitations for a completed or archived tournament.');
    }

    const name = dto.name?.trim();
    if (!name || name.length < 2) {
      throw new BadRequestException('Referee name must be at least 2 characters long.');
    }

    const email = dto.email ? dto.email.trim().toLowerCase() : null;
    const phoneNumber = dto.phoneNumber ? dto.phoneNumber.trim() : null;

    if (!email && !phoneNumber) {
      throw new BadRequestException('At least an email address or phone number must be provided to send an invitation.');
    }

    // 1. Check if user already exists and is on the tournament roster
    if (email) {
      const existingUser = await this.prisma.user.findFirst({
        where: { email: { equals: email, mode: 'insensitive' as const } },
      });
      if (existingUser) {
        const onRoster = await this.prisma.tournamentOfficial.findUnique({
          where: {
            tournamentId_userId: {
              tournamentId,
              userId: existingUser.id,
            },
          },
        });
        if (onRoster) {
          throw new ConflictException(`Official "${name}" (${email}) is already an assigned member of this tournament roster.`);
        }

        // Enforce Conflict Rule: A competitor registered in this tournament cannot be invited as an official
        await this.assertUserNotCompetitor(tournamentId, existingUser.id, 'be invited as an official');
      }
    }

    // 2. Check for active duplicate pending invitation in this tournament
    const now = new Date();
    const existingPending = await this.prisma.officialInvitation.findFirst({
      where: {
        tournamentId,
        status: OfficialInviteStatus.PENDING,
        expiresAt: { gt: now },
        OR: [
          ...(email ? [{ email: { equals: email, mode: 'insensitive' as const } }] : []),
          ...(phoneNumber ? [{ phoneNumber }] : []),
        ],
      },
    });

    if (existingPending) {
      throw new ConflictException(
        `A pending invitation already exists for this referee (${email || phoneNumber}). You can resend or revoke the existing invitation.`,
      );
    }

    // Generate secure single-use token and code
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(token);
    const inviteCode = this.generateInviteCode();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    const created = await this.prisma.officialInvitation.create({
      data: {
        tournamentId,
        invitedByUserId: user.id,
        name,
        email,
        phoneNumber,
        role: dto.role || 'REFEREE',
        tokenHash,
        inviteCode,
        status: OfficialInviteStatus.PENDING,
        expiresAt,
      },
    });

    const host = reqHost || 'bractrac.com';
    const baseUrl = host.startsWith('http') ? host : `https://${host}`;
    const inviteUrl = `${baseUrl}/invite/referee?token=${token}&code=${inviteCode}`;
    const deepLinkUrl = `bractrac://invite/referee?token=${token}&code=${inviteCode}`;

    return {
      success: true,
      message: `Invitation generated successfully for ${name}.`,
      invitation: {
        id: created.id,
        tournamentId: created.tournamentId,
        tournamentName: tournament.name,
        name: created.name,
        email: created.email,
        phoneNumber: created.phoneNumber,
        role: created.role,
        status: created.status,
        inviteCode: created.inviteCode,
        expiresAt: created.expiresAt,
        createdAt: created.createdAt,
      },
      // Raw token is provided only in response to creator to share
      token,
      inviteUrl,
      deepLinkUrl,
    };
  }

  /**
   * Resend / renew an official invitation (Organizer / Admin only)
   */
  async resendOfficialInvitation(tournamentId: string, invitationId: string, user: User, reqHost?: string) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: { organizerProfile: true },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    if (tournament.organizerProfile?.userId !== user.id && user.role !== Role.ADMIN) {
      throw new ForbiddenException('Only the tournament organizer can manage invitations.');
    }

    if (this.isTournamentClosedStatus(tournament.status)) {
      throw new BadRequestException('Cannot resend referee invitations for a completed or archived tournament.');
    }

    const invitation = await this.prisma.officialInvitation.findFirst({
      where: { id: invitationId, tournamentId },
    });

    if (!invitation) {
      throw new NotFoundException(`Invitation with ID "${invitationId}" not found in this tournament`);
    }

    if (invitation.status === OfficialInviteStatus.ACCEPTED) {
      throw new ConflictException('Cannot resend an invitation that has already been accepted.');
    }

    if (invitation.status === OfficialInviteStatus.REVOKED) {
      throw new BadRequestException('Cannot resend a revoked invitation. Please create a new invitation.');
    }

    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(token);
    const inviteCode = this.generateInviteCode();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const updated = await this.prisma.officialInvitation.update({
      where: { id: invitation.id },
      data: {
        tokenHash,
        inviteCode,
        status: OfficialInviteStatus.PENDING,
        expiresAt,
      },
    });

    const host = reqHost || 'bractrac.com';
    const baseUrl = host.startsWith('http') ? host : `https://${host}`;
    const inviteUrl = `${baseUrl}/invite/referee?token=${token}&code=${inviteCode}`;
    const deepLinkUrl = `bractrac://invite/referee?token=${token}&code=${inviteCode}`;

    return {
      success: true,
      message: `Invitation resent and extended for ${updated.name}.`,
      invitation: {
        id: updated.id,
        tournamentId: updated.tournamentId,
        tournamentName: tournament.name,
        name: updated.name,
        email: updated.email,
        phoneNumber: updated.phoneNumber,
        role: updated.role,
        status: updated.status,
        inviteCode: updated.inviteCode,
        expiresAt: updated.expiresAt,
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
      },
      token,
      inviteUrl,
      deepLinkUrl,
    };
  }

  /**
   * Revoke an official invitation (Organizer / Admin only)
   */
  async revokeOfficialInvitation(tournamentId: string, invitationId: string, user: User) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: { organizerProfile: true },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    if (tournament.organizerProfile?.userId !== user.id && user.role !== Role.ADMIN) {
      throw new ForbiddenException('Only the tournament organizer can revoke invitations.');
    }

    const invitation = await this.prisma.officialInvitation.findFirst({
      where: { id: invitationId, tournamentId },
    });

    if (!invitation) {
      throw new NotFoundException(`Invitation with ID "${invitationId}" not found in this tournament`);
    }

    if (invitation.status === OfficialInviteStatus.ACCEPTED) {
      throw new BadRequestException('Cannot revoke an invitation that has already been accepted. Remove the official from the tournament roster instead.');
    }

    await this.prisma.officialInvitation.update({
      where: { id: invitation.id },
      data: { status: OfficialInviteStatus.REVOKED },
    });

    return {
      success: true,
      message: 'Invitation revoked successfully.',
    };
  }

  /**
   * Validate an invitation token or inviteCode (Public / Deep-Link Inspection)
   */
  async validateInvitationTokenOrCode(tokenOrCode: string) {
    if (!tokenOrCode || tokenOrCode.trim() === '') {
      throw new BadRequestException('Invitation token or code is required');
    }

    const trimmed = tokenOrCode.trim();
    const tokenHash = this.hashToken(trimmed);

    const invitation = await this.prisma.officialInvitation.findFirst({
      where: {
        OR: [
          { tokenHash },
          { inviteCode: trimmed.toUpperCase() },
          ...(this.isValidUuid(trimmed) ? [{ id: trimmed }] : []),
        ],
      },
      include: {
        tournament: {
          include: {
            organizerProfile: true,
          },
        },
      },
    });

    if (!invitation) {
      throw new NotFoundException('Invitation not found or invalid token/code.');
    }

    const now = new Date();
    const isExpired = invitation.status === OfficialInviteStatus.PENDING && invitation.expiresAt < now;
    const isRevoked = invitation.status === OfficialInviteStatus.REVOKED;
    const isAccepted = invitation.status === OfficialInviteStatus.ACCEPTED;
    const isTournamentClosed = this.isTournamentClosedStatus(invitation.tournament?.status);
    const isValid = !isExpired && !isRevoked && !isAccepted && !isTournamentClosed;

    let effectiveStatus = invitation.status;
    if (isExpired) effectiveStatus = OfficialInviteStatus.EXPIRED;

    return {
      valid: isValid,
      invitationId: invitation.id,
      tournamentId: invitation.tournamentId,
      tournamentName: invitation.tournament?.name || 'Tournament',
      tournamentStatus: invitation.tournament?.status,
      organizerName: invitation.tournament?.organizerProfile?.organizationName || 'Tournament Organizer',
      name: invitation.name,
      email: invitation.email,
      phoneNumber: invitation.phoneNumber,
      role: invitation.role,
      status: effectiveStatus,
      expiresAt: invitation.expiresAt,
      isExpired,
      isRevoked,
      isAccepted,
      isTournamentClosed,
    };
  }

  /**
   * Accept a referee invitation (Authenticated Referee - Web / Android)
   */
  async acceptOfficialInvitation(user: User, dto: AcceptInvitationDto) {
    if (!dto.token && !dto.inviteCode) {
      throw new BadRequestException('Either invitation token or inviteCode must be provided.');
    }

    let invitation: any = null;
    if (dto.token) {
      const tokenHash = this.hashToken(dto.token);
      invitation = await this.prisma.officialInvitation.findUnique({
        where: { tokenHash },
        include: {
          tournament: {
            include: { organizerProfile: true },
          },
        },
      });
    }

    if (!invitation && dto.inviteCode) {
      invitation = await this.prisma.officialInvitation.findUnique({
        where: { inviteCode: dto.inviteCode.trim().toUpperCase() },
        include: {
          tournament: {
            include: { organizerProfile: true },
          },
        },
      });
    }

    if (!invitation) {
      throw new NotFoundException('Invitation not found or invalid token/code.');
    }

    // Expiry check
    const now = new Date();
    if (invitation.status === OfficialInviteStatus.PENDING && invitation.expiresAt < now) {
      throw new BadRequestException('This invitation has expired. Please request a new invitation from the tournament organizer.');
    }

    if (invitation.status === OfficialInviteStatus.REVOKED) {
      throw new BadRequestException('This invitation has been revoked by the tournament organizer.');
    }

    if (invitation.status === OfficialInviteStatus.ACCEPTED) {
      throw new ConflictException('This invitation has already been accepted.');
    }

    if (this.isTournamentClosedStatus(invitation.tournament?.status)) {
      throw new BadRequestException('Cannot accept an invitation for a tournament that has already completed or been archived.');
    }

    // Identity validation / anti-impersonation:
    if (invitation.email && invitation.email.trim().toLowerCase() !== user.email.trim().toLowerCase()) {
      throw new ForbiddenException(
        `This invitation was issued to ${invitation.email}. You are currently logged in as ${user.email}. Please sign in with the invited email address.`,
      );
    }

    if (!invitation.email && invitation.phoneNumber) {
      const normInvitePhone = invitation.phoneNumber.replace(/\D/g, '');
      const normUserPhone = user.phoneNumber ? user.phoneNumber.replace(/\D/g, '') : '';
      const phonesMatch = normInvitePhone && normUserPhone && (
        normInvitePhone === normUserPhone ||
        (normInvitePhone.length >= 10 && normUserPhone.length >= 10 && normInvitePhone.slice(-10) === normUserPhone.slice(-10))
      );
      if (!phonesMatch) {
        throw new ForbiddenException(
          `This invitation was issued to phone number ${invitation.phoneNumber}. Please sign in with the matching verified account.`,
        );
      }
    }

    // Ensure email is verified (safe dev workflow for demo accounts without sending real emails)
    const isDevEnv = process.env.NODE_ENV !== 'production';
    const isDemoEmail = user.email.trim().toLowerCase().endsWith('@demo.com') ||
                        user.email.trim().toLowerCase().endsWith('@example.com');

    if (!user.isEmailVerified && process.env.SKIP_EMAIL_VERIFICATION !== 'true') {
      if (isDevEnv && isDemoEmail) {
        // Safe development workflow for demo accounts: auto-verify the demo account
        await this.prisma.user.update({
          where: { id: user.id },
          data: { isEmailVerified: true },
        });
        user.isEmailVerified = true;
      } else {
        throw new ForbiddenException('Your account email must be verified before accepting official appointments.');
      }
    }

    // Ensure user has OfficialProfile (without creating a duplicate or granting unauthorized admin roles)
    await this.prisma.officialProfile.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        certification: 'Regional',
        verified: false,
      },
      update: {},
    });

    // Enforce Conflict Rule: A competitor registered in this tournament cannot accept appointment as referee
    await this.assertUserNotCompetitor(invitation.tournamentId, user.id, 'serve as an official');

    // CRITICAL: Preserve PLAYER identity & capabilities!
    // Accepting a referee appointment MUST NOT replace PLAYER with an exclusive OFFICIAL role
    // or remove player capabilities, statistics, or history. The user remains a PLAYER, with referee
    // capability conferred via OfficialProfile and TournamentOfficial roster enrollment.

    // Enroll into tournament roster
    const tournamentOfficial = await this.prisma.tournamentOfficial.upsert({
      where: {
        tournamentId_userId: {
          tournamentId: invitation.tournamentId,
          userId: user.id,
        },
      },
      create: {
        tournamentId: invitation.tournamentId,
        userId: user.id,
        role: invitation.role || 'REFEREE',
        status: 'Available',
      },
      update: {
        role: invitation.role || 'REFEREE',
        status: 'Available',
      },
      include: {
        user: true,
      },
    });

    // Mark invitation as ACCEPTED
    await this.prisma.officialInvitation.update({
      where: { id: invitation.id },
      data: {
        status: OfficialInviteStatus.ACCEPTED,
        acceptedAt: new Date(),
        acceptedByUserId: user.id,
      },
    });

    return {
      success: true,
      message: `You have successfully accepted the invitation to officiate "${invitation.tournament?.name || 'Tournament'}".`,
      tournamentId: invitation.tournamentId,
      tournamentName: invitation.tournament?.name,
      officialId: tournamentOfficial.id,
      role: tournamentOfficial.role,
      status: tournamentOfficial.status,
    };
  }

  /**
   * Retrieve current user's referee invitations (Authenticated Referee - Web / Android)
   */
  async getMyOfficialInvitations(user: User) {
    const userEmail = user.email.trim().toLowerCase();
    const rawUserPhone = user.phoneNumber?.trim() || null;
    const digitsUserPhone = rawUserPhone ? rawUserPhone.replace(/\D/g, '') : null;

    const invitations = await this.prisma.officialInvitation.findMany({
      where: {
        OR: [
          { email: { equals: userEmail, mode: 'insensitive' as const } },
          ...(rawUserPhone ? [{ phoneNumber: rawUserPhone }] : []),
          ...(digitsUserPhone && digitsUserPhone !== rawUserPhone ? [{ phoneNumber: digitsUserPhone }] : []),
          { acceptedByUserId: user.id },
        ],
      },
      include: {
        tournament: {
          select: {
            id: true,
            name: true,
            gameTitle: true,
            status: true,
            logoImage: true,
            organizerProfile: {
              select: {
                organizationName: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const now = new Date();

    // Supplementary phone check for formatted vs unformatted phone numbers
    if (digitsUserPhone && digitsUserPhone.length >= 7) {
      const activePending = await this.prisma.officialInvitation.findMany({
        where: {
          phoneNumber: { not: null },
          status: OfficialInviteStatus.PENDING,
          expiresAt: { gt: now },
        },
        include: {
          tournament: {
            select: {
              id: true,
              name: true,
              gameTitle: true,
              status: true,
              logoImage: true,
              organizerProfile: {
                select: {
                  organizationName: true,
                },
              },
            },
          },
        },
      });
      for (const pinv of activePending) {
        if (pinv.phoneNumber) {
          const invDigits = pinv.phoneNumber.replace(/\D/g, '');
          if (
            invDigits === digitsUserPhone ||
            (invDigits.length >= 10 && digitsUserPhone.length >= 10 &&
              (invDigits.endsWith(digitsUserPhone.slice(-10)) || digitsUserPhone.endsWith(invDigits.slice(-10))))
          ) {
            if (!invitations.some(i => i.id === pinv.id)) {
              invitations.push(pinv);
            }
          }
        }
      }
    }

    return invitations
      .filter((inv) => {
        // Hide pending/unaccepted work-order invitations once a tournament has completed or been archived;
        // preserve ACCEPTED invitations as historical officiating records.
        if (
          this.isTournamentClosedStatus(inv.tournament?.status) &&
          inv.status !== OfficialInviteStatus.ACCEPTED
        ) {
          return false;
        }
        return true;
      })
      .map((inv) => {
        let status = inv.status;
        if (status === OfficialInviteStatus.PENDING && inv.expiresAt < now) {
          status = OfficialInviteStatus.EXPIRED;
        }
        return {
          id: inv.id,
          tournamentId: inv.tournamentId,
          tournamentName: inv.tournament?.name,
          tournamentStatus: inv.tournament?.status,
          gameTitle: inv.tournament?.gameTitle,
          organizerName: inv.tournament?.organizerProfile?.organizationName || 'Tournament Organizer',
          name: inv.name,
          email: inv.email,
          phoneNumber: inv.phoneNumber,
          role: inv.role,
          status,
          inviteCode: inv.inviteCode,
          expiresAt: inv.expiresAt,
          acceptedAt: inv.acceptedAt,
          createdAt: inv.createdAt,
        };
      });
  }

  /**
   * Retrieve current user's enrolled tournaments as an official (Authenticated Referee - Web / Android)
   */
  async getMyOfficialTournaments(user: User) {
    const tournamentOfficials = await this.prisma.tournamentOfficial.findMany({
      where: { userId: user.id },
      include: {
        tournament: {
          include: {
            organizerProfile: true,
            _count: {
              select: { registrations: true },
            },
          },
        },
        matchAssignments: {
          include: {
            match: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return tournamentOfficials.map((to) => {
      const assignedMatches = to.matchAssignments.map((ma) => ma.match).filter(Boolean);
      const isClosed = this.isTournamentClosedStatus(to.tournament?.status);
      const completedMatchesCount = assignedMatches.filter((m) => m.status === MatchStatus.COMPLETED).length;
      const liveMatchesCount = isClosed
        ? 0
        : assignedMatches.filter((m) => m.status === MatchStatus.LIVE).length;
      const pendingMatchesCount = isClosed
        ? 0
        : assignedMatches.filter(
            (m) =>
              m.status !== PrismaMatchStatus.COMPLETED &&
              m.status !== PrismaMatchStatus.BYE,
          ).length;
      const officialStatus = isClosed && to.status === 'Busy' ? 'Available' : to.status;

      return {
        officialRecordId: to.id,
        tournamentId: to.tournamentId,
        tournamentName: to.tournament.name,
        gameTitle: to.tournament.gameTitle,
        status: to.tournament.status,
        visibility: to.tournament.visibility,
        organizerName: to.tournament.organizerProfile?.organizationName || 'Organizer',
        role: to.role,
        officialStatus,
        participantCount: to.tournament._count?.registrations || 0,
        assignedMatchesCount: isClosed ? completedMatchesCount : assignedMatches.length,
        liveMatchesCount,
        pendingMatchesCount,
        completedMatchesCount,
        createdAt: to.createdAt,
      };
    });
  }

  /**
   * Retrieve current user's assigned matches (Authenticated Referee - Web / Android)
   */
  async getMyOfficialAssignedMatches(user: User, tournamentId?: string) {
    const whereClause: any = {
      tournamentOfficial: {
        userId: user.id,
        ...(tournamentId ? { tournamentId } : {}),
      },
    };

    const assignments = await this.prisma.matchOfficialAssignment.findMany({
      where: whereClause,
      include: {
        match: {
          include: {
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
            group: {
              include: {
                tournament: true,
              },
            },
          },
        },
        tournamentOfficial: {
          include: {
            tournament: true,
          },
        },
      },
      orderBy: { assignedAt: 'desc' },
    });

    return assignments
      .filter((a) => {
        const tourney =
          a.match?.bracket?.tournament ||
          (a.match as any)?.swissRound?.stage?.tournament ||
          (a.match as any)?.roundRobinRound?.stage?.tournament ||
          (a.match as any)?.group?.tournament ||
          a.tournamentOfficial?.tournament;
        const isClosed = this.isTournamentClosedStatus(tourney?.status);
        // Completed/archived tournaments must not expose active/pending work orders;
        // preserve completed match assignments as historical officiating records.
        if (isClosed && a.match?.status !== MatchStatus.COMPLETED) {
          return false;
        }
        return true;
      })
      .map((a) => {
        const tourney =
          a.match?.bracket?.tournament ||
          (a.match as any)?.swissRound?.stage?.tournament ||
          (a.match as any)?.roundRobinRound?.stage?.tournament ||
          (a.match as any)?.group?.tournament ||
          a.tournamentOfficial?.tournament;
        return {
          assignmentId: a.id,
          matchId: a.matchId,
          tournamentId: tourney?.id,
          tournamentName: tourney?.name,
          tournamentStatus: tourney?.status,
          round: a.match?.round,
          matchNumber: a.match?.matchNumber,
          status: a.match?.status,
          role: a.role,
          assignedAt: a.assignedAt,
          scheduledTime: (a.match as any)?.scheduledTime || null,
          player1Id: (a.match as any)?.player1Id || null,
          player2Id: (a.match as any)?.player2Id || null,
        };
      });
  }

  private isTournamentClosedStatus(status?: string | null): boolean {
    if (!status) return false;
    const upper = String(status).toUpperCase();
    return upper === 'COMPLETED' || upper === 'ARCHIVED' || upper === 'FINISHED' || upper === 'CANCELLED';
  }

  private isValidUuid(str: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(str);
  }
}
