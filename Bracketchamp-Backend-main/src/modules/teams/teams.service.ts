import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  TeamStatus,
  TeamMemberRole,
  InvitationStatus,
  RegistrationStatus,
} from '@prisma/client';
import { CreateTeamDto } from './dto/create-team.dto';
import { UpdateTeamDto } from './dto/update-team.dto';
import { InviteMemberDto } from './dto/invite-member.dto';
import { RemoveMemberDto, PromoteMemberDto, TransferCaptainDto } from './dto/team-actions.dto';

const TEAM_MEMBER_ROLE = {
  CAPTAIN: (TeamMemberRole as any)?.CAPTAIN ?? 'CAPTAIN',
  CO_CAPTAIN: (TeamMemberRole as any)?.CO_CAPTAIN ?? 'CO_CAPTAIN',
  PLAYER: (TeamMemberRole as any)?.PLAYER ?? 'PLAYER',
};

const INVITATION_STATUS = {
  PENDING: (InvitationStatus as any)?.PENDING ?? 'PENDING',
  ACCEPTED: (InvitationStatus as any)?.ACCEPTED ?? 'ACCEPTED',
  DECLINED: (InvitationStatus as any)?.DECLINED ?? 'DECLINED',
  REMOVED: (InvitationStatus as any)?.REMOVED ?? 'REMOVED',
};

const REGISTRATION_STATUS = {
  PENDING: (RegistrationStatus as any)?.PENDING ?? 'PENDING',
  APPROVED: (RegistrationStatus as any)?.APPROVED ?? 'APPROVED',
  REJECTED: (RegistrationStatus as any)?.REJECTED ?? 'REJECTED',
  WAITLISTED: (RegistrationStatus as any)?.WAITLISTED ?? 'WAITLISTED',
  WITHDRAWN: (RegistrationStatus as any)?.WITHDRAWN ?? 'WITHDRAWN',
};

@Injectable()
export class TeamsService {
  private readonly logger = new Logger(TeamsService.name);

  constructor(private readonly prisma: PrismaService) {}

  private async isTournamentOwner(tournament: any, userId?: string): Promise<boolean> {
    if (!tournament || !userId) return false;
    if (tournament.organizerProfile?.userId) {
      return tournament.organizerProfile.userId === userId;
    }
    if (tournament.organizerProfileId && this.prisma.organizerProfile?.findUnique) {
      const org = await this.prisma.organizerProfile
        .findUnique({ where: { userId } })
        .catch(() => null);
      if (org && org.id === tournament.organizerProfileId) {
        return true;
      }
    }
    return false;
  }

  /**
   * Helper to fetch the player profile of a user
   */
  private async getPlayerProfile(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found.');
    }
    const playerProfile = await this.prisma.playerProfile.findUnique({
      where: { userId },
    });
    if (!playerProfile) {
      throw new ForbiddenException(
        'Only users with a Player profile can perform this action. Please create a Player profile first.'
      );
    }
    return playerProfile;
  }

  /**
   * Create a new team
   */
  async create(userId: string, dto: CreateTeamDto) {
    const playerProfile = await this.getPlayerProfile(userId);

    try {
      return await this.prisma.$transaction(async (tx) => {
        // Create the team
        const team = await tx.team.create({
          data: {
            name: dto.name,
            tag: dto.tag.toUpperCase(),
            logo: dto.logo || null,
            description: dto.description || null,
            ownerPlayerProfileId: playerProfile.id,
          },
        });

        // Add the creator as the Captain member
        await tx.teamMember.create({
          data: {
            teamId: team.id,
            playerProfileId: playerProfile.id,
            role: TEAM_MEMBER_ROLE.CAPTAIN,
            status: INVITATION_STATUS.ACCEPTED,
            joinedAt: new Date(),
          },
        });

        return team;
      });
    } catch (error: any) {
      if (error.code === 'P2002') {
        const target = error.meta?.target as string[];
        if (target?.includes('name')) {
          throw new ConflictException('A team with this name already exists.');
        }
        if (target?.includes('tag')) {
          throw new ConflictException('A team with this tag already exists.');
        }
      }
      throw error;
    }
  }

  /**
   * Retrieve all teams
   */
  async findAll(query?: { name?: string; tag?: string; status?: TeamStatus }) {
    const where: any = {};
    if (query?.status) {
      where.status = query.status;
    }
    if (query?.name) {
      where.name = {
        contains: query.name,
        mode: 'insensitive',
      };
    }
    if (query?.tag) {
      where.tag = {
        contains: query.tag,
        mode: 'insensitive',
      };
    }

    return this.prisma.team.findMany({
      where,
      include: {
        ownerPlayerProfile: {
          select: {
            id: true,
            displayName: true,
            avatar: true,
          },
        },
        _count: {
          select: {
            members: {
              where: { status: INVITATION_STATUS.ACCEPTED },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  /**
   * Find team by ID, tag, or name slug
   */
  async findOne(idOrSlug: string) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idOrSlug);
    const team = await this.prisma.team.findFirst({
      where: isUuid
        ? { id: idOrSlug }
        : {
            OR: [
              { name: { equals: idOrSlug, mode: 'insensitive' } },
              { tag: { equals: idOrSlug, mode: 'insensitive' } },
            ],
          },
      include: {
        ownerPlayerProfile: {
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
        members: {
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
        },
      },
    });

    if (!team) {
      throw new NotFoundException(`Team with ID or Tag '${idOrSlug}' not found`);
    }

    const slug = team.tag?.toLowerCase() || team.name.toLowerCase().replace(/\s+/g, '-');
    const baseUrl = process.env.APP_BASE_URL || 'http://localhost:3000';
    const canonicalUrl = `${baseUrl.replace(/\/$/, '')}/teams/${slug}`;

    return {
      ...team,
      slug,
      canonicalUrl,
      shareUrl: canonicalUrl,
    };
  }

  /**
   * Update team info (Only Captain/Owner can update)
   */
  async update(id: string, userId: string, dto: UpdateTeamDto) {
    const playerProfile = await this.getPlayerProfile(userId);
    const team = await this.findOne(id);

    if (team.ownerPlayerProfileId !== playerProfile.id) {
      throw new ForbiddenException('Only the team captain can modify team settings.');
    }

    try {
      return await this.prisma.team.update({
        where: { id },
        data: {
          name: dto.name,
          tag: dto.tag ? dto.tag.toUpperCase() : undefined,
          logo: dto.logo,
          description: dto.description,
          status: dto.status,
        },
      });
    } catch (error: any) {
      if (error.code === 'P2002') {
        const target = error.meta?.target as string[];
        if (target?.includes('name')) {
          throw new ConflictException('A team with this name already exists.');
        }
        if (target?.includes('tag')) {
          throw new ConflictException('A team with this tag already exists.');
        }
      }
      throw error;
    }
  }

  /**
   * Delete team (Only Captain/Owner can delete)
   */
  async delete(id: string, userId: string) {
    const playerProfile = await this.getPlayerProfile(userId);
    const team = await this.findOne(id);

    if (team.ownerPlayerProfileId !== playerProfile.id) {
      throw new ForbiddenException('Only the team captain can delete the team.');
    }

    await this.prisma.team.delete({
      where: { id },
    });

    return { message: 'Team deleted successfully' };
  }

  /**
   * Helper to check tournament roster lock and duplicate memberships for a team
   */
  private async validateTournamentRosterRules(teamId: string, targetPlayerProfileId: string) {
    const activeRegistrations = await this.prisma.registration.findMany({
      where: {
        teamId,
        status: { in: [REGISTRATION_STATUS.PENDING, REGISTRATION_STATUS.APPROVED, REGISTRATION_STATUS.WAITLISTED] },
      },
      include: {
        tournament: {
          include: {
            settings: true,
            organizerProfile: true,
          },
        },
      },
    });

    for (const reg of activeRegistrations) {
      const tournament = reg.tournament;
      const settings = tournament.settings;
      const now = new Date();

      // Rule 8: Existing roster-lock rules continue to apply
      const isLate =
        tournament.status === 'REGISTRATION_CLOSED' ||
        tournament.status === 'LIVE' ||
        tournament.status === 'COMPLETED' ||
        tournament.status === 'ARCHIVED' ||
        (settings?.registrationEnd && now > new Date(settings.registrationEnd));

      if (isLate && (!settings || !settings.allowLateRegistration)) {
        throw new BadRequestException(
          `Roster changes are locked for tournament "${tournament.name}".`
        );
      }

      if (tournament.status !== 'REGISTRATION_OPEN' && !isLate) {
        throw new BadRequestException(
          `Registration is not currently open for tournament "${tournament.name}".`
        );
      }

      // Rule 1 & Rule 6: A player may belong to ONLY ONE team within a single tournament
      const otherTeamRegistrations = await this.prisma.registration.findMany({
        where: {
          tournamentId: tournament.id,
          participantType: 'TEAM',
          status: { in: [REGISTRATION_STATUS.PENDING, REGISTRATION_STATUS.APPROVED, REGISTRATION_STATUS.WAITLISTED] },
          teamId: { not: teamId },
        },
        select: { teamId: true },
      });
      const otherTeamIds = otherTeamRegistrations.map((r) => r.teamId as string).filter(Boolean);

      if (otherTeamIds.length > 0) {
        const conflictingMember = await this.prisma.teamMember.findFirst({
          where: {
            teamId: { in: otherTeamIds },
            playerProfileId: targetPlayerProfileId,
            status: INVITATION_STATUS.ACCEPTED,
          },
        });

        if (conflictingMember) {
          throw new ConflictException(
            'You are already a member of another team in this tournament. Leave that team before joining another.'
          );
        }
      }

      // Check if registered as solo player in this tournament
      const soloReg = await this.prisma.registration.findFirst({
        where: {
          tournamentId: tournament.id,
          participantType: 'PLAYER',
          playerProfileId: targetPlayerProfileId,
          status: { in: [REGISTRATION_STATUS.PENDING, REGISTRATION_STATUS.APPROVED, REGISTRATION_STATUS.WAITLISTED] },
        },
      });

      if (soloReg) {
        throw new ConflictException(
          'You are already registered as a solo player in this tournament.'
        );
      }

      // Check if target player is the tournament owner or assigned as an official for this tournament
      const targetPP = await this.prisma.playerProfile.findUnique({
        where: { id: targetPlayerProfileId },
        include: { user: true },
      });
      if (targetPP) {
        if (await this.isTournamentOwner(tournament, targetPP.userId)) {
          throw new ForbiddenException(
            `Tournament organizer cannot join a team competing in their own tournament "${tournament.name}".`
          );
        }
        const officialModel = (this.prisma as any).tournamentOfficial;
        const officialConflict = officialModel?.findUnique
          ? await officialModel.findUnique({
              where: {
                tournamentId_userId: {
                  tournamentId: tournament.id,
                  userId: targetPP.userId,
                },
              },
            })
          : null;
        if (officialConflict) {
          throw new ConflictException(
            `You are assigned as an official for tournament "${tournament.name}" and cannot join a competing team.`
          );
        }
      }
    }
  }

  /**
   * Invite player to the team (Only Captain can invite)
   */
  async inviteMember(teamId: string, userId: string, dto: InviteMemberDto) {
    const playerProfile = await this.getPlayerProfile(userId);
    const team = await this.findOne(teamId);

    // Verify current user is captain (owner of the team)
    if (team.ownerPlayerProfileId !== playerProfile.id) {
      throw new ForbiddenException('Only the team captain can invite members.');
    }

    // Verify target profile exists
    const targetProfile = await this.prisma.playerProfile.findUnique({
      where: { id: dto.playerProfileId },
    });

    if (!targetProfile) {
      throw new NotFoundException('Target Player Profile not found.');
    }

    // Verify target player is not already in another team in tournaments this team is registered in,
    // is not the tournament owner or official, and verify roster changes are not locked
    const activeRegistrations = await this.prisma.registration.findMany({
      where: {
        teamId,
        status: { in: [REGISTRATION_STATUS.PENDING, REGISTRATION_STATUS.APPROVED, REGISTRATION_STATUS.WAITLISTED] },
      },
      include: {
        tournament: {
          include: {
            settings: true,
            organizerProfile: true,
          },
        },
      },
    });

    for (const reg of activeRegistrations) {
      const tournament = reg.tournament;
      const settings = tournament.settings;
      const now = new Date();

      const isLate =
        tournament.status === 'REGISTRATION_CLOSED' ||
        tournament.status === 'LIVE' ||
        tournament.status === 'COMPLETED' ||
        tournament.status === 'ARCHIVED' ||
        (settings?.registrationEnd && now > new Date(settings.registrationEnd));

      if (isLate && (!settings || !settings.allowLateRegistration)) {
        throw new BadRequestException(
          `Roster changes are locked for tournament "${tournament.name}".`
        );
      }

      // Tournament owner cannot join a team competing in their own tournament
      if (await this.isTournamentOwner(tournament, targetProfile.userId)) {
        throw new ForbiddenException(
          `Tournament organizer cannot be invited to a team competing in their own tournament "${tournament.name}".`
        );
      }

      const otherTeamRegistrations = await this.prisma.registration.findMany({
        where: {
          tournamentId: tournament.id,
          participantType: 'TEAM',
          status: { in: [REGISTRATION_STATUS.PENDING, REGISTRATION_STATUS.APPROVED, REGISTRATION_STATUS.WAITLISTED] },
          teamId: { not: teamId },
        },
        select: { teamId: true },
      });
      const otherTeamIds = otherTeamRegistrations.map((r) => r.teamId as string).filter(Boolean);

      if (otherTeamIds.length > 0) {
        const conflictingMember = await this.prisma.teamMember.findFirst({
          where: {
            teamId: { in: otherTeamIds },
            playerProfileId: dto.playerProfileId,
            status: INVITATION_STATUS.ACCEPTED,
          },
        });

        if (conflictingMember) {
          throw new ConflictException(
            `Player is already a member of another team in tournament "${tournament.name}".`
          );
        }
      }

      // Check if player is assigned as an official for this tournament
      const officialModel = (this.prisma as any).tournamentOfficial;
      const officialConflict = officialModel?.findUnique
        ? await officialModel.findUnique({
            where: {
              tournamentId_userId: {
                tournamentId: tournament.id,
                userId: targetProfile.userId,
              },
            },
          })
        : null;
      if (officialConflict) {
        throw new ConflictException(
          `Player is assigned as an official for tournament "${tournament.name}" and cannot join a competing team.`
        );
      }
    }

    // Check for existing membership or invitation
    const existingMember = await this.prisma.teamMember.findUnique({
      where: {
        teamId_playerProfileId: {
          teamId,
          playerProfileId: dto.playerProfileId,
        },
      },
    });

    if (existingMember) {
      if (existingMember.status === INVITATION_STATUS.ACCEPTED) {
        throw new ConflictException('Player is already a member of this team.');
      }
      if (existingMember.status === INVITATION_STATUS.PENDING) {
        throw new ConflictException('An invitation is already pending for this player.');
      }

      // If previously declined or removed, update to pending
      return this.prisma.teamMember.update({
        where: { id: existingMember.id },
        data: {
          status: INVITATION_STATUS.PENDING,
          role: TEAM_MEMBER_ROLE.PLAYER,
          joinedAt: null,
        },
      });
    }

    return this.prisma.teamMember.create({
      data: {
        teamId,
        playerProfileId: dto.playerProfileId,
        role: TEAM_MEMBER_ROLE.PLAYER,
        status: INVITATION_STATUS.PENDING,
      },
    });
  }

  /**
   * Accept an invitation (Only invited player can accept)
   */
  async acceptInvitation(teamId: string, userId: string) {
    const playerProfile = await this.getPlayerProfile(userId);
    const team = await this.findOne(teamId);

    const membership = await this.prisma.teamMember.findUnique({
      where: {
        teamId_playerProfileId: {
          teamId,
          playerProfileId: playerProfile.id,
        },
      },
    });

    if (!membership || membership.status !== INVITATION_STATUS.PENDING) {
      throw new BadRequestException('No pending invitation found for this team.');
    }

    // Validate tournament rules: roster lock, one-team-per-tournament, and ownership/official conflicts
    await this.validateTournamentRosterRules(teamId, playerProfile.id);

    return this.prisma.teamMember.update({
      where: { id: membership.id },
      data: {
        status: INVITATION_STATUS.ACCEPTED,
        joinedAt: new Date(),
      },
    });
  }

  /**
   * Decline an invitation (Only invited player can decline)
   */
  async declineInvitation(teamId: string, userId: string) {
    const playerProfile = await this.getPlayerProfile(userId);
    const team = await this.findOne(teamId);

    const membership = await this.prisma.teamMember.findUnique({
      where: {
        teamId_playerProfileId: {
          teamId,
          playerProfileId: playerProfile.id,
        },
      },
    });

    if (!membership || membership.status !== INVITATION_STATUS.PENDING) {
      throw new BadRequestException('No pending invitation found for this team.');
    }

    return this.prisma.teamMember.update({
      where: { id: membership.id },
      data: {
        status: INVITATION_STATUS.DECLINED,
      },
    });
  }

  /**
   * Remove a member from the team (Only captain can remove)
   */
  async removeMember(teamId: string, userId: string, dto: RemoveMemberDto) {
    const playerProfile = await this.getPlayerProfile(userId);
    const team = await this.findOne(teamId);

    // Verify current user is captain
    if (team.ownerPlayerProfileId !== playerProfile.id) {
      throw new ForbiddenException('Only the team captain can remove members.');
    }

    // Verify target is not the captain
    if (dto.playerProfileId === playerProfile.id) {
      throw new BadRequestException('Cannot remove yourself from the team as captain. Transfer captaincy first.');
    }

    const membership = await this.prisma.teamMember.findUnique({
      where: {
        teamId_playerProfileId: {
          teamId,
          playerProfileId: dto.playerProfileId,
        },
      },
    });

    if (!membership || membership.status !== INVITATION_STATUS.ACCEPTED) {
      throw new NotFoundException('Active member not found in this team.');
    }

    // Verify roster changes are not locked for any tournament this team is registered in
    const activeRegistrations = await this.prisma.registration.findMany({
      where: {
        teamId,
        status: { in: [REGISTRATION_STATUS.PENDING, REGISTRATION_STATUS.APPROVED, REGISTRATION_STATUS.WAITLISTED] },
      },
      include: { tournament: { include: { settings: true } } },
    });

    for (const reg of activeRegistrations) {
      const tournament = reg.tournament;
      const settings = tournament.settings;
      const now = new Date();
      const isLate =
        tournament.status === 'REGISTRATION_CLOSED' ||
        tournament.status === 'LIVE' ||
        tournament.status === 'COMPLETED' ||
        tournament.status === 'ARCHIVED' ||
        (settings?.registrationEnd && now > new Date(settings.registrationEnd));

      if (isLate && (!settings || !settings.allowLateRegistration)) {
        throw new BadRequestException(
          `Cannot remove member: roster changes are locked for tournament "${tournament.name}".`
        );
      }
    }

    return this.prisma.teamMember.update({
      where: { id: membership.id },
      data: {
        status: INVITATION_STATUS.REMOVED,
        role: TEAM_MEMBER_ROLE.PLAYER, // Reset role on removal
      },
    });
  }

  /**
   * Leave a team (Non-captain members only)
   * Rule 7: If a player leaves Team A while changes are allowed, they can join/create Team B in that same tournament.
   */
  async leaveTeam(teamId: string, userId: string) {
    const playerProfile = await this.getPlayerProfile(userId);
    const team = await this.findOne(teamId);

    if (team.ownerPlayerProfileId === playerProfile.id) {
      throw new BadRequestException('Captain cannot leave the team. Transfer captaincy first or delete the team.');
    }

    const membership = await this.prisma.teamMember.findUnique({
      where: {
        teamId_playerProfileId: {
          teamId,
          playerProfileId: playerProfile.id,
        },
      },
    });

    if (!membership || membership.status !== INVITATION_STATUS.ACCEPTED) {
      throw new NotFoundException('Active membership not found in this team.');
    }

    // Check roster lock for tournaments team is registered in
    const activeRegistrations = await this.prisma.registration.findMany({
      where: {
        teamId,
        status: { in: [REGISTRATION_STATUS.PENDING, REGISTRATION_STATUS.APPROVED, REGISTRATION_STATUS.WAITLISTED] },
      },
      include: { tournament: { include: { settings: true } } },
    });

    for (const reg of activeRegistrations) {
      const tournament = reg.tournament;
      const settings = tournament.settings;
      const now = new Date();
      const isLate =
        tournament.status === 'REGISTRATION_CLOSED' ||
        tournament.status === 'LIVE' ||
        tournament.status === 'COMPLETED' ||
        tournament.status === 'ARCHIVED' ||
        (settings?.registrationEnd && now > new Date(settings.registrationEnd));

      if (isLate && (!settings || !settings.allowLateRegistration)) {
        throw new BadRequestException(
          `Cannot leave team: roster changes are locked for tournament "${tournament.name}".`
        );
      }
    }

    return this.prisma.teamMember.update({
      where: { id: membership.id },
      data: {
        status: INVITATION_STATUS.REMOVED,
        role: TEAM_MEMBER_ROLE.PLAYER,
      },
    });
  }

  /**
   * Promote/Demote a member (Only captain can promote)
   */
  async promoteMember(teamId: string, userId: string, dto: PromoteMemberDto) {
    const playerProfile = await this.getPlayerProfile(userId);
    const team = await this.findOne(teamId);

    // Verify current user is captain
    if (team.ownerPlayerProfileId !== playerProfile.id) {
      throw new ForbiddenException('Only the team captain can promote members.');
    }

    // Verify target is not the captain
    if (dto.playerProfileId === playerProfile.id) {
      throw new BadRequestException('Cannot change your own captain role here. Use transfer-captain instead.');
    }

    if (dto.role === TEAM_MEMBER_ROLE.CAPTAIN) {
      throw new BadRequestException('Cannot promote directly to captain. Use transfer-captain instead.');
    }

    const membership = await this.prisma.teamMember.findUnique({
      where: {
        teamId_playerProfileId: {
          teamId,
          playerProfileId: dto.playerProfileId,
        },
      },
    });

    if (!membership || membership.status !== INVITATION_STATUS.ACCEPTED) {
      throw new NotFoundException('Active member not found in this team.');
    }

    return this.prisma.teamMember.update({
      where: { id: membership.id },
      data: {
        role: dto.role,
      },
    });
  }

  /**
   * Transfer captain role (Only captain can transfer)
   */
  async transferCaptain(teamId: string, userId: string, dto: TransferCaptainDto) {
    const playerProfile = await this.getPlayerProfile(userId);
    const team = await this.findOne(teamId);

    // Verify current user is captain
    if (team.ownerPlayerProfileId !== playerProfile.id) {
      throw new ForbiddenException('Only the team captain can transfer ownership.');
    }

    // Verify target is not the current captain
    if (dto.playerProfileId === playerProfile.id) {
      throw new BadRequestException('You are already the captain.');
    }

    // Verify target is an active accepted member of the team
    const targetMembership = await this.prisma.teamMember.findUnique({
      where: {
        teamId_playerProfileId: {
          teamId,
          playerProfileId: dto.playerProfileId,
        },
      },
    });

    if (!targetMembership || targetMembership.status !== INVITATION_STATUS.ACCEPTED) {
      throw new NotFoundException('Active target member not found in this team.');
    }

    return this.prisma.$transaction(async (tx) => {
      // 1. Update Team owner ID
      await tx.team.update({
        where: { id: teamId },
        data: {
          ownerPlayerProfileId: dto.playerProfileId,
        },
      });

      // 2. Update new captain's role
      await tx.teamMember.update({
        where: { id: targetMembership.id },
        data: {
          role: TEAM_MEMBER_ROLE.CAPTAIN,
        },
      });

      // 3. Update old captain's role to PLAYER
      const oldCaptainMembership = await tx.teamMember.findUnique({
        where: {
          teamId_playerProfileId: {
            teamId,
            playerProfileId: playerProfile.id,
          },
        },
      });

      if (oldCaptainMembership) {
        await tx.teamMember.update({
          where: { id: oldCaptainMembership.id },
          data: {
            role: TEAM_MEMBER_ROLE.PLAYER,
          },
        });
      }

      return { message: 'Captain status transferred successfully' };
    });
  }

  /**
   * Get all teams current user is a member of (where status is ACCEPTED)
   */
  async getMyTeams(userId: string) {
    const playerProfile = await this.prisma.playerProfile.findUnique({
      where: { userId },
    });

    if (!playerProfile) {
      return [];
    }

    return this.prisma.team.findMany({
      where: {
        members: {
          some: {
            playerProfileId: playerProfile.id,
            status: INVITATION_STATUS.ACCEPTED,
          },
        },
      },
      include: {
        ownerPlayerProfile: {
          select: {
            id: true,
            displayName: true,
            avatar: true,
          },
        },
        _count: {
          select: {
            members: {
              where: { status: INVITATION_STATUS.ACCEPTED },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }
}
