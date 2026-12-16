import { Injectable, NotFoundException, Logger, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ConfigService } from '@nestjs/config';

export interface SeoMetadata {
  title: string;
  description: string;
  image?: string;
  ogType: string;
  canonicalUrl: string;
  siteName: string;
  twitterCard: string;
}

export interface DeepLinkResolutionResult {
  success: boolean;
  entityType: 'tournament' | 'team' | 'player' | 'organizer' | 'match' | 'invite';
  entityId: string;
  slug: string;
  canonicalUrl: string;
  shareUrl: string;
  isCanonical: boolean;
  redirectUrl?: string | null;
  visibility: string;
  metadata: SeoMetadata;
  entity: any;
}

@Injectable()
export class DeepLinkService {
  private readonly logger = new Logger(DeepLinkService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Helper to slugify a string for stable URL generation
   */
  slugify(text: string): string {
    if (!text) return '';
    return text
      .toString()
      .toLowerCase()
      .trim()
      .replace(/\s+/g, '-')
      .replace(/[^\w\-]+/g, '')
      .replace(/\-\-+/g, '-')
      .replace(/^-+/, '')
      .replace(/-+$/, '');
  }

  /**
   * Checks if string is a valid UUID v4 format
   */
  isUuid(str: string): boolean {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(str);
  }

  /**
   * Determine base frontend/backend URL
   */
  getBaseUrl(reqHost?: string): string {
    const configuredUrl = this.configService.get<string>('APP_BASE_URL');
    if (configuredUrl) return configuredUrl.replace(/\/$/, '');
    if (reqHost) {
      const protocol = reqHost.includes('localhost') || reqHost.includes('127.0.0.1') ? 'http' : 'https';
      return `${protocol}://${reqHost}`;
    }
    return 'http://localhost:3000';
  }

  /**
   * Generate canonical share URL
   */
  generateCanonicalUrl(
    entityType: 'tournament' | 'team' | 'player' | 'organizer' | 'match' | 'invite',
    entity: any,
    reqHost?: string,
  ): { canonicalUrl: string; shareUrl: string; slug: string } {
    const baseUrl = this.getBaseUrl(reqHost);
    let path = '';
    let slug = '';

    switch (entityType) {
      case 'tournament':
        slug = entity.slug || this.slugify(entity.name) || entity.id;
        path = `/tournaments/${slug}`;
        break;
      case 'team':
        slug = entity.slug || this.slugify(entity.name) || entity.tag?.toLowerCase() || entity.id;
        path = `/teams/${slug}`;
        break;
      case 'player':
        slug = entity.user?.username || entity.username || this.slugify(entity.displayName) || entity.id;
        path = `/players/${slug}`;
        break;
      case 'organizer':
        slug = this.slugify(entity.organizationName) || entity.id;
        path = `/organizers/${slug}`;
        break;
      case 'match':
        const tourneySlug = entity.tournamentSlug || 'tournament';
        path = `/tournaments/${tourneySlug}/matches/${entity.id}`;
        slug = entity.id;
        break;
      case 'invite':
        slug = entity.teamSlug || entity.teamId || entity.id;
        path = `/invite/team/${slug}`;
        break;
    }

    const canonicalUrl = `${baseUrl}${path}`;
    return {
      canonicalUrl,
      shareUrl: canonicalUrl,
      slug,
    };
  }

  /**
   * Generate SEO Meta tags for any resource
   */
  generateSeoMetadata(
    entityType: string,
    entity: any,
    canonicalUrl: string,
  ): SeoMetadata {
    const siteName = 'BracTrac Platform';
    const defaultImage = 'https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=1200&q=80';

    switch (entityType) {
      case 'tournament':
        return {
          title: `${entity.name} | ${entity.gameTitle || 'Tournament'} on BracTrac`,
          description: entity.description || `Official tournament bracket and live scores for ${entity.name}. Check standings, matches, and participant results.`,
          image: entity.bannerImage || entity.logoImage || defaultImage,
          ogType: 'website',
          canonicalUrl,
          siteName,
          twitterCard: 'summary_large_image',
        };
      case 'team':
        return {
          title: `${entity.name} [${entity.tag}] | Team Profile on BracTrac`,
          description: entity.description || `View team roster, tournament history, and competitive standings for ${entity.name}.`,
          image: entity.logo || defaultImage,
          ogType: 'profile',
          canonicalUrl,
          siteName,
          twitterCard: 'summary',
        };
      case 'player':
        const name = entity.displayName || entity.user?.displayName || 'Player';
        return {
          title: `${name} | Player Profile | BracTrac`,
          description: entity.bio || `Competitive player statistics, tournament record, and roster memberships for ${name}.`,
          image: entity.avatar || entity.user?.photoUrl || defaultImage,
          ogType: 'profile',
          canonicalUrl,
          siteName,
          twitterCard: 'summary',
        };
      case 'organizer':
        const orgName = entity.organizationName || 'Organizer';
        return {
          title: `${orgName} | Organizer Page | BracTrac`,
          description: entity.description || `Explore tournaments hosted by ${orgName}.`,
          image: entity.organizationLogo || defaultImage,
          ogType: 'profile',
          canonicalUrl,
          siteName,
          twitterCard: 'summary',
        };
      case 'match':
        return {
          title: `Match #${entity.matchNumber || entity.id} | BracTrac`,
          description: `Live match scores, player stats, and bracket advancement details.`,
          image: defaultImage,
          ogType: 'website',
          canonicalUrl,
          siteName,
          twitterCard: 'summary',
        };
      default:
        return {
          title: `BracTrac Esports & Tournament Operations`,
          description: `Production-ready tournament management platform with live brackets, automated pairings, and stats.`,
          image: defaultImage,
          ogType: 'website',
          canonicalUrl,
          siteName,
          twitterCard: 'summary_large_image',
        };
    }
  }

  /**
   * Universal resolution engine for incoming deep links or slugs
   */
  async resolveDeepLink(
    identifier: string,
    entityTypeHint?: string,
    reqHost?: string,
  ): Promise<DeepLinkResolutionResult> {
    let cleanId = identifier.trim().replace(/^\/+/, '').replace(/\/+$/, '');
    let resolvedHint = entityTypeHint;

    if (cleanId.startsWith('players/')) {
      cleanId = cleanId.substring('players/'.length);
      resolvedHint = resolvedHint || 'player';
    } else if (cleanId.startsWith('tournaments/')) {
      cleanId = cleanId.substring('tournaments/'.length);
      resolvedHint = resolvedHint || 'tournament';
    } else if (cleanId.startsWith('teams/')) {
      cleanId = cleanId.substring('teams/'.length);
      resolvedHint = resolvedHint || 'team';
    } else if (cleanId.startsWith('organizers/')) {
      cleanId = cleanId.substring('organizers/'.length);
      resolvedHint = resolvedHint || 'organizer';
    } else if (cleanId.startsWith('matches/')) {
      cleanId = cleanId.substring('matches/'.length);
      resolvedHint = resolvedHint || 'match';
    }

    // 1. Try Tournament lookup
    if (!resolvedHint || resolvedHint === 'tournament' || resolvedHint === 'tournaments') {
      const tournament = await this.prisma.tournament.findFirst({
        where: this.isUuid(cleanId) ? { OR: [{ id: cleanId }, { slug: cleanId }] } : { slug: cleanId },
        include: {
          branding: true,
          settings: true,
          metadata: true,
        },
      });

      if (tournament) {
        const { canonicalUrl, shareUrl, slug } = this.generateCanonicalUrl('tournament', tournament, reqHost);
        const isCanonical = cleanId === slug;
        const redirectUrl = isCanonical ? null : canonicalUrl;
        const metadata = this.generateSeoMetadata('tournament', tournament, canonicalUrl);

        return {
          success: true,
          entityType: 'tournament',
          entityId: tournament.id,
          slug,
          canonicalUrl,
          shareUrl,
          isCanonical,
          redirectUrl,
          visibility: tournament.visibility,
          metadata,
          entity: {
            ...tournament,
            canonicalUrl,
            shareUrl,
          },
        };
      }
    }

    // 2. Try Team lookup
    if (!resolvedHint || resolvedHint === 'team' || resolvedHint === 'teams') {
      const team = await this.prisma.team.findFirst({
        where: this.isUuid(cleanId)
          ? { id: cleanId }
          : { OR: [{ name: { equals: cleanId, mode: 'insensitive' } }, { tag: { equals: cleanId, mode: 'insensitive' } }] },
        include: {
          ownerPlayerProfile: true,
          members: {
            include: {
              playerProfile: true,
            },
          },
        },
      });

      if (team) {
        const { canonicalUrl, shareUrl, slug } = this.generateCanonicalUrl('team', team, reqHost);
        const isCanonical = cleanId.toLowerCase() === slug.toLowerCase() || cleanId.toLowerCase() === team.tag.toLowerCase();
        const redirectUrl = isCanonical ? null : canonicalUrl;
        const metadata = this.generateSeoMetadata('team', team, canonicalUrl);

        return {
          success: true,
          entityType: 'team',
          entityId: team.id,
          slug,
          canonicalUrl,
          shareUrl,
          isCanonical,
          redirectUrl,
          visibility: 'PUBLIC',
          metadata,
          entity: {
            ...team,
            canonicalUrl,
            shareUrl,
          },
        };
      }
    }

    // 3. Try Player Profile lookup
    if (!resolvedHint || resolvedHint === 'player' || resolvedHint === 'players') {
      const playerProfile = await this.prisma.playerProfile.findFirst({
        where: this.isUuid(cleanId)
          ? { OR: [{ id: cleanId }, { userId: cleanId }] }
          : {
              OR: [
                { user: { username: { equals: cleanId, mode: 'insensitive' } } },
                { user: { bcid: { equals: cleanId, mode: 'insensitive' } } },
              ],
            },
        include: {
          user: true,
        },
      });

      if (playerProfile) {
        const { canonicalUrl, shareUrl, slug } = this.generateCanonicalUrl('player', playerProfile, reqHost);
        const isCanonical = cleanId.toLowerCase() === slug.toLowerCase();
        const metadata = this.generateSeoMetadata('player', playerProfile, canonicalUrl);

        return {
          success: true,
          entityType: 'player',
          entityId: playerProfile.id,
          slug,
          canonicalUrl,
          shareUrl,
          isCanonical,
          redirectUrl: isCanonical ? null : canonicalUrl,
          visibility: playerProfile.visibility,
          metadata,
          entity: {
            ...playerProfile,
            canonicalUrl,
            shareUrl,
          },
        };
      }
    }

    // 4. Try Organizer Profile lookup
    if (!resolvedHint || resolvedHint === 'organizer' || resolvedHint === 'organizers') {
      const orgProfile = await this.prisma.organizerProfile.findFirst({
        where: this.isUuid(cleanId)
          ? { OR: [{ id: cleanId }, { userId: cleanId }] }
          : { organizationName: { equals: cleanId, mode: 'insensitive' } },
        include: {
          user: true,
        },
      });

      if (orgProfile) {
        const { canonicalUrl, shareUrl, slug } = this.generateCanonicalUrl('organizer', orgProfile, reqHost);
        const isCanonical = cleanId.toLowerCase() === slug.toLowerCase();
        const metadata = this.generateSeoMetadata('organizer', orgProfile, canonicalUrl);

        return {
          success: true,
          entityType: 'organizer',
          entityId: orgProfile.id,
          slug,
          canonicalUrl,
          shareUrl,
          isCanonical,
          redirectUrl: isCanonical ? null : canonicalUrl,
          visibility: 'PUBLIC',
          metadata,
          entity: {
            ...orgProfile,
            canonicalUrl,
            shareUrl,
          },
        };
      }
    }

    // 5. Try Match lookup
    if (!resolvedHint || resolvedHint === 'match' || resolvedHint === 'matches') {
      if (this.isUuid(cleanId)) {
        const match = await this.prisma.bracketMatch.findUnique({
          where: { id: cleanId },
          include: {
            bracket: {
              include: {
                tournament: true,
              },
            },
          },
        });

        if (match && match.bracket?.tournament) {
          const matchEntity = {
            ...match,
            tournamentSlug: match.bracket.tournament.slug,
          };
          const { canonicalUrl, shareUrl, slug } = this.generateCanonicalUrl('match', matchEntity, reqHost);
          const metadata = this.generateSeoMetadata('match', matchEntity, canonicalUrl);

          return {
            success: true,
            entityType: 'match',
            entityId: match.id,
            slug,
            canonicalUrl,
            shareUrl,
            isCanonical: true,
            redirectUrl: null,
            visibility: match.bracket.tournament.visibility,
            metadata,
            entity: {
              ...match,
              canonicalUrl,
              shareUrl,
            },
          };
        }
      }
    }

    // 6. Try Referee / Official Invitation lookup
    if (!resolvedHint || resolvedHint === 'invite' || resolvedHint === 'referee' || resolvedHint === 'official') {
      const isRefCode = cleanId.toUpperCase().startsWith('REF-');
      const isUuidId = this.isUuid(cleanId);
      if (isRefCode || isUuidId) {
        const inv = await this.prisma.officialInvitation.findFirst({
          where: {
            OR: [
              { inviteCode: cleanId.toUpperCase() },
              ...(isUuidId ? [{ id: cleanId }] : []),
            ],
          },
          include: {
            tournament: true,
          },
        });

        if (inv && inv.tournament) {
          const canonicalUrl = `${this.getBaseUrl(reqHost)}/invite/referee?code=${inv.inviteCode}`;
          return {
            success: true,
            entityType: 'invite',
            entityId: inv.id,
            slug: inv.inviteCode,
            canonicalUrl,
            shareUrl: canonicalUrl,
            isCanonical: true,
            redirectUrl: null,
            visibility: inv.tournament.visibility,
            metadata: {
              title: `Referee Invitation - ${inv.tournament.name} | BracTrac`,
              description: `You have been invited to officiate ${inv.tournament.name}. Join the workforce crew on BracTrac.`,
              ogType: 'website',
              canonicalUrl,
              siteName: 'BracTrac',
              twitterCard: 'summary',
            },
            entity: {
              ...inv,
              canonicalUrl,
              shareUrl: canonicalUrl,
            },
          };
        }
      }
    }

    throw new NotFoundException(`No resource found matching identifier: ${identifier}`);
  }

  /**
   * Android App Links assetlinks.json
   */
  getAndroidAssetLinks() {
    return [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'com.bractrac.app',
          sha256_cert_fingerprints: [
            '14:6D:E9:01:F5:A9:41:2B:B3:97:87:66:35:E1:5D:5F:AA:1C:CE:D7:91:27:0B:44:A2:3B:56:87:13:B4:EF:29',
          ],
        },
      },
    ];
  }

  /**
   * iOS Universal Links apple-app-site-association
   */
  getAppleAppSiteAssociation() {
    return {
      applinks: {
        apps: [],
        details: [
          {
            appID: '3X98AB3CDE.com.bractrac.app',
            paths: [
              '/tournaments/*',
              '/teams/*',
              '/players/*',
              '/organizers/*',
              '/matches/*',
              '/invite/*',
            ],
          },
        ],
      },
    };
  }
}
