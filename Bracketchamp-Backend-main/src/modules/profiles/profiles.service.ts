import { Injectable, NotFoundException, ConflictException, BadRequestException, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { PlayerProfile, OrganizerProfile, OfficialProfile } from '@prisma/client';
import { CreatePlayerProfileDto, UpdatePlayerProfileDto } from './dto/player-profile.dto';
import { CreateOrganizerProfileDto, UpdateOrganizerProfileDto } from './dto/organizer-profile.dto';
import { CreateOfficialProfileDto, UpdateOfficialProfileDto } from './dto/official-profile.dto';
import { PlayerIdentityService } from './player-identity.service';

@Injectable()
export class ProfilesService {
  private readonly logger = new Logger(ProfilesService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly playerIdentityService?: PlayerIdentityService,
  ) {}

  private normalizeAvatarUrl(rawAvatar: string | null | undefined): string | null {
    if (rawAvatar === undefined || rawAvatar === null) {
      return null;
    }
    const trimmed = String(rawAvatar).trim();
    if (!trimmed) {
      return null;
    }
    if (trimmed.toLowerCase().startsWith('data:')) {
      throw new BadRequestException(
        'Base64 data URIs are not permitted for player avatars. Upload the image or provide a hosted https:// URL.',
      );
    }
    if (trimmed.length > 2048) {
      throw new BadRequestException('Avatar URL must be 2048 characters or fewer.');
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new BadRequestException('Avatar URL must use https:// or http://.');
      }
      return parsed.toString();
    } catch (err) {
      if (err instanceof BadRequestException) {
        throw err;
      }
      throw new BadRequestException('Invalid avatar URL format.');
    }
  }

  async getUnifiedPlayerProfile(userId: string) {
    if (!this.playerIdentityService) {
      throw new NotFoundException('Player identity service unavailable.');
    }
    return this.playerIdentityService.getUnifiedAuthenticatedProfile(userId);
  }

  async getUserProfiles(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        playerProfile: true,
        organizerProfile: true,
        officialProfile: true,
      },
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${userId} not found`);
    }

    return {
      player: user.playerProfile,
      organizer: user.organizerProfile,
      official: user.officialProfile,
    };
  }

  // --- Player Profile ---

  async createPlayerProfile(userId: string, dto: CreatePlayerProfileDto): Promise<PlayerProfile> {
    const existing = await this.prisma.playerProfile.findUnique({
      where: { userId },
    });

    if (existing) {
      throw new ConflictException('Player profile already exists for this user');
    }

    const normalizedAvatar = this.normalizeAvatarUrl(dto.avatar);
    const created = await this.prisma.playerProfile.create({
      data: {
        userId,
        displayName: dto.displayName,
        avatar: normalizedAvatar,
        country: dto.country || null,
        state: dto.state || null,
        city: dto.city || null,
        bio: dto.bio || null,
        favoriteGames: dto.favoriteGames || [],
        preferredPlatforms: dto.preferredPlatforms || [],
        visibility: dto.visibility || 'PUBLIC',
      },
    });

    if (normalizedAvatar && this.prisma.user?.update) {
      await this.prisma.user
        .update({
          where: { id: userId },
          data: { photoUrl: normalizedAvatar },
        })
        .catch(() => {});
    }

    return created;
  }

  async updatePlayerProfile(userId: string, dto: UpdatePlayerProfileDto): Promise<PlayerProfile> {
    const existing = await this.prisma.playerProfile.findUnique({
      where: { userId },
    });

    if (!existing) {
      throw new NotFoundException('Player profile does not exist. Please create one first.');
    }

    const nextAvatar =
      dto.avatar !== undefined ? this.normalizeAvatarUrl(dto.avatar) : existing.avatar;

    const updated = await this.prisma.playerProfile.update({
      where: { userId },
      data: {
        displayName: dto.displayName !== undefined ? dto.displayName : existing.displayName,
        avatar: nextAvatar,
        country: dto.country !== undefined ? dto.country : existing.country,
        state: dto.state !== undefined ? dto.state : existing.state,
        city: dto.city !== undefined ? dto.city : existing.city,
        bio: dto.bio !== undefined ? dto.bio : existing.bio,
        favoriteGames: dto.favoriteGames !== undefined ? dto.favoriteGames : existing.favoriteGames,
        preferredPlatforms: dto.preferredPlatforms !== undefined ? dto.preferredPlatforms : existing.preferredPlatforms,
        visibility: dto.visibility !== undefined ? dto.visibility : existing.visibility,
      },
    });

    if (dto.avatar !== undefined && this.prisma.user?.update) {
      await this.prisma.user
        .update({
          where: { id: userId },
          data: { photoUrl: nextAvatar },
        })
        .catch(() => {});
    }

    return updated;
  }

  // --- Organizer Profile ---

  async createOrganizerProfile(userId: string, dto: CreateOrganizerProfileDto): Promise<OrganizerProfile> {
    const existing = await this.prisma.organizerProfile.findUnique({
      where: { userId },
    });

    if (existing) {
      throw new ConflictException('Organizer profile already exists for this user');
    }

    const profile = await this.prisma.organizerProfile.create({
      data: {
        userId,
        organizationName: dto.organizationName,
        organizationLogo: dto.organizationLogo || null,
        website: dto.website || null,
        description: dto.description || null,
      },
    });

    // When an Organizer profile is provisioned, promote User.role to ORGANIZER if currently PLAYER
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true },
    });

    if (user && user.role === 'PLAYER') {
      await this.prisma.user.update({
        where: { id: userId },
        data: { role: 'ORGANIZER' },
      });
    }

    return profile;
  }

  async updateOrganizerProfile(userId: string, dto: UpdateOrganizerProfileDto): Promise<OrganizerProfile> {
    const existing = await this.prisma.organizerProfile.findUnique({
      where: { userId },
    });

    if (!existing) {
      throw new NotFoundException('Organizer profile does not exist. Please create one first.');
    }

    return this.prisma.organizerProfile.update({
      where: { userId },
      data: {
        organizationName: dto.organizationName !== undefined ? dto.organizationName : existing.organizationName,
        organizationLogo: dto.organizationLogo !== undefined ? dto.organizationLogo : existing.organizationLogo,
        website: dto.website !== undefined ? dto.website : existing.website,
        description: dto.description !== undefined ? dto.description : existing.description,
      },
    });
  }

  // --- Public Profile Lookups ---

  async getPlayerProfileByIdOrUsername(idOrUsername: string) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idOrUsername);
    const profile = await this.prisma.playerProfile.findFirst({
      where: isUuid
        ? { OR: [{ id: idOrUsername }, { userId: idOrUsername }] }
        : {
            OR: [
              { user: { username: { equals: idOrUsername, mode: 'insensitive' } } },
              { user: { bcid: { equals: idOrUsername, mode: 'insensitive' } } },
            ],
          },
      include: {
        user: {
          select: {
            id: true,
            displayName: true,
            username: true,
            bcid: true,
            photoUrl: true,
            status: true,
          },
        },
      },
    });

    if (!profile) {
      throw new NotFoundException(`Player profile with ID or username '${idOrUsername}' not found`);
    }

    const slug = profile.user?.username || profile.id;
    const baseUrl =
      process.env.FRONTEND_URL || process.env.APP_BASE_URL || 'http://localhost:3000';
    const canonicalUrl = `${baseUrl.replace(/\/+$/, '')}/players/${slug}`;

    const extensions = this.playerIdentityService
      ? await this.playerIdentityService
          .getPublicPlayerExtensions(profile.id, profile.visibility)
          .catch(() => null)
      : null;

    const isPublic = profile.visibility === 'PUBLIC';
    const sanitizedUser = profile.user
      ? {
          id: profile.user.id,
          displayName: profile.displayName || profile.user.displayName,
          username: profile.user.username,
          ...(isPublic ? { bcid: profile.user.bcid } : {}),
          photoUrl: profile.user.photoUrl,
          status: profile.user.status,
        }
      : null;

    return {
      ...profile,
      country: isPublic ? profile.country : null,
      state: isPublic ? profile.state : null,
      city: isPublic ? profile.city : null,
      bio: isPublic ? profile.bio : null,
      favoriteGames: isPublic ? profile.favoriteGames : [],
      preferredPlatforms: isPublic ? profile.preferredPlatforms : [],
      user: sanitizedUser,
      slug,
      canonicalUrl,
      shareUrl: canonicalUrl,
      ...(extensions
        ? {
            identity: {
              playerId: profile.id,
              userId: profile.userId,
              avatar: profile.avatar || profile.user?.photoUrl || null,
              displayName: profile.displayName || profile.user?.displayName || 'Player',
              username: profile.user?.username || null,
              accountStatus: profile.user?.status || 'ACTIVE',
              isVerified: Boolean(profile.isVerified),
              visibility: profile.visibility,
              country: isPublic ? profile.country || null : null,
              state: isPublic ? profile.state || null : null,
              city: isPublic ? profile.city || null : null,
              bio: isPublic ? profile.bio || null : null,
              slug,
              canonicalUrl,
              shareUrl: canonicalUrl,
            },
            ...extensions,
          }
        : {}),
    };
  }

  /**
   * @deprecated Backward compatibility alias for legacy callers
   */
  async getPlayerProfileByIdOrBcid(idOrBcid: string) {
    return this.getPlayerProfileByIdOrUsername(idOrBcid);
  }

  async getOrganizerProfileByIdOrOrg(idOrOrg: string) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idOrOrg);
    const profile = await this.prisma.organizerProfile.findFirst({
      where: isUuid
        ? { OR: [{ id: idOrOrg }, { userId: idOrOrg }] }
        : { organizationName: { equals: idOrOrg, mode: 'insensitive' } },
      include: {
        user: {
          select: {
            id: true,
            displayName: true,
            photoUrl: true,
          },
        },
      },
    });

    if (!profile) {
      throw new NotFoundException(`Organizer profile with ID or Name '${idOrOrg}' not found`);
    }

    const slug = profile.organizationName.toLowerCase().replace(/\s+/g, '-') || profile.id;
    const baseUrl =
      process.env.FRONTEND_URL || process.env.APP_BASE_URL || 'http://localhost:3000';
    const canonicalUrl = `${baseUrl.replace(/\/+$/, '')}/organizers/${slug}`;

    return {
      ...profile,
      slug,
      canonicalUrl,
      shareUrl: canonicalUrl,
    };
  }

  async createOfficialProfile(userId: string, dto: CreateOfficialProfileDto): Promise<OfficialProfile> {
    const existing = await this.prisma.officialProfile.findUnique({
      where: { userId },
    });

    if (existing) {
      throw new ConflictException('Official profile already exists for this user');
    }

    return this.prisma.officialProfile.create({
      data: {
        userId,
        certification: dto.certification || null,
        experience: dto.experience || null,
        bio: dto.bio || null,
      },
    });
  }

  async updateOfficialProfile(userId: string, dto: UpdateOfficialProfileDto): Promise<OfficialProfile> {
    const existing = await this.prisma.officialProfile.findUnique({
      where: { userId },
    });

    if (!existing) {
      throw new NotFoundException('Official profile does not exist. Please create one first.');
    }

    return this.prisma.officialProfile.update({
      where: { userId },
      data: {
        certification: dto.certification !== undefined ? dto.certification : existing.certification,
        experience: dto.experience !== undefined ? dto.experience : existing.experience,
        bio: dto.bio !== undefined ? dto.bio : existing.bio,
      },
    });
  }
}
