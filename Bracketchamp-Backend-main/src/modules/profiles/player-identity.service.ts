import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AccountLinkingService } from './account-linking.service';
import { GamesPlayedService, DerivedGamePlayedItem } from './games-played.service';

export interface UnifiedPlayerProfileResponse {
  identity: {
    playerId: string;
    userId: string;
    avatar: string | null;
    displayName: string;
    username: string | null;
    accountStatus: string;
    isVerified: boolean;
    isEmailVerified: boolean;
    visibility: string;
    country: string | null;
    state: string | null;
    city: string | null;
    bio: string | null;
    preferredPlatforms: string[];
    slug: string;
    canonicalUrl: string;
    shareUrl: string;
    createdAt: Date;
    updatedAt: Date;
  };
  connectedAccounts: {
    linked: any[];
    providers: Record<string, any>;
  };
  gamesPlayed: DerivedGamePlayedItem[];
  teams: {
    isIndependentCompetitor: boolean;
    competitorStatus: 'INDEPENDENT_COMPETITOR' | 'TEAM_ROSTER';
    activeTeams: any[];
    primaryTeam: any | null;
  };
  tournamentHistory: any[];
}

@Injectable()
export class PlayerIdentityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accountLinkingService: AccountLinkingService,
    private readonly gamesPlayedService: GamesPlayedService,
  ) {}

  private buildCanonicalUrl(slug: string): string {
    const baseUrl =
      process.env.FRONTEND_URL || process.env.APP_BASE_URL || 'http://localhost:3000';
    return `${baseUrl.replace(/\/+$/, '')}/players/${slug}`;
  }

  private async ensurePlayerProfileForUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { playerProfile: true },
    });

    if (!user) {
      throw new UnauthorizedException('Authenticated user not found in the database.');
    }

    if (user.playerProfile) {
      return { user, profile: user.playerProfile };
    }

    const profile = await this.prisma.playerProfile.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        displayName: user.displayName || user.username || 'BracTrac Player',
        avatar: user.photoUrl || null,
        favoriteGames: [],
        preferredPlatforms: [],
      },
      update: {},
    });

    return { user, profile };
  }

  private async loadTeamAllocation(playerProfileId: string) {
    const teams = this.prisma.team?.findMany
      ? await this.prisma.team
          .findMany({
            where: {
              status: { not: 'DISBANDED' },
              OR: [
                { ownerPlayerProfileId: playerProfileId },
                {
                  members: {
                    some: {
                      playerProfileId,
                      status: 'ACCEPTED',
                    },
                  },
                },
              ],
            },
            include: {
              members: {
                where: { status: 'ACCEPTED' },
                include: {
                  playerProfile: {
                    select: {
                      id: true,
                      displayName: true,
                      avatar: true,
                      user: {
                        select: {
                          username: true,
                          photoUrl: true,
                        },
                      },
                    },
                  },
                },
                orderBy: { createdAt: 'asc' },
              },
            },
            orderBy: { createdAt: 'desc' },
          })
          .catch(() => [])
      : [];

    const activeTeams = (teams || []).map((team: any) => {
      const acceptedMembers = Array.isArray(team.members) ? team.members : [];
      const selfMember = acceptedMembers.find(
        (m: any) => m.playerProfileId === playerProfileId,
      );
      const role =
        selfMember?.role ||
        (team.ownerPlayerProfileId === playerProfileId ? 'CAPTAIN' : 'PLAYER');

      return {
        teamId: team.id,
        name: team.name,
        tag: team.tag,
        logo: team.logo || null,
        description: team.description || null,
        status: team.status,
        role,
        joinedAt: selfMember?.joinedAt || team.createdAt || null,
        memberCount: acceptedMembers.length,
        roster: acceptedMembers.map((m: any) => ({
          playerId: m.playerProfileId,
          displayName: m.playerProfile?.displayName || 'Player',
          username: m.playerProfile?.user?.username || null,
          avatar: m.playerProfile?.avatar || m.playerProfile?.user?.photoUrl || null,
          role: m.role,
          joinedAt: m.joinedAt || null,
        })),
      };
    });

    return {
      isIndependentCompetitor: activeTeams.length === 0,
      competitorStatus:
        activeTeams.length === 0
          ? ('INDEPENDENT_COMPETITOR' as const)
          : ('TEAM_ROSTER' as const),
      activeTeams,
      primaryTeam: activeTeams[0] || null,
    };
  }

  private async loadTournamentHistory(
    playerProfileId: string,
    options: { includePrivate?: boolean } = {},
  ) {
    // Collect teams where player is currently owner or ACCEPTED member
    const teamIdSet = new Set<string>();
    if (this.prisma.teamMember?.findMany) {
      const memberships = await this.prisma.teamMember
        .findMany({
          where: {
            playerProfileId,
            status: 'ACCEPTED',
          },
          select: { teamId: true },
        })
        .catch(() => []);
      for (const m of memberships || []) {
        if (m?.teamId) teamIdSet.add(m.teamId);
      }
    }
    if (this.prisma.team?.findMany) {
      const owned = await this.prisma.team
        .findMany({
          where: { ownerPlayerProfileId: playerProfileId },
          select: { id: true },
        })
        .catch(() => []);
      for (const t of owned || []) {
        if (t?.id) teamIdSet.add(t.id);
      }
    }
    const teamIds = Array.from(teamIdSet);

    const orFilters: any[] = [{ participantType: 'PLAYER', playerProfileId }];
    if (teamIds.length > 0) {
      orFilters.push({ participantType: 'TEAM', teamId: { in: teamIds } });
    }

    const registrations = this.prisma.registration?.findMany
      ? await this.prisma.registration
          .findMany({
            where: {
              status: 'APPROVED',
              OR: orFilters,
            },
            include: {
              tournament: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  gameTitle: true,
                  bannerImage: true,
                  logoImage: true,
                  format: true,
                  type: true,
                  status: true,
                  visibility: true,
                  championRegistrationId: true,
                  currentStageId: true,
                  createdAt: true,
                  updatedAt: true,
                  stages: {
                    orderBy: { order: 'asc' },
                    select: {
                      id: true,
                      order: true,
                      format: true,
                    },
                  },
                  settings: {
                    select: {
                      tournamentStart: true,
                      tournamentEnd: true,
                    },
                  },
                },
              },
            },
            orderBy: { createdAt: 'desc' },
          })
          .catch(() => [])
      : [];

    if (!registrations || registrations.length === 0) {
      return [];
    }

    const regIds = registrations.map((r: any) => r.id);

    // Fetch non-cancelled/non-bye matches for win/loss/draw and placement inference
    const matches = this.prisma.bracketMatch?.findMany
      ? await this.prisma.bracketMatch
          .findMany({
            where: {
              OR: [
                { playerOneRegistrationId: { in: regIds } },
                { playerTwoRegistrationId: { in: regIds } },
              ],
            },
            select: {
              id: true,
              bracketId: true,
              stageId: true,
              round: true,
              status: true,
              isBye: true,
              nextMatchId: true,
              bracketSide: true,
              isGrandFinalReset: true,
              groupId: true,
              swissRoundId: true,
              roundRobinRoundId: true,
              playerOneRegistrationId: true,
              playerTwoRegistrationId: true,
              winnerRegistrationId: true,
              playerOneScore: true,
              playerTwoScore: true,
            },
          })
          .catch(() => [])
      : [];

    const allRegMatchesMap = new Map<string, any[]>();
    for (const m of matches || []) {
      if (m.playerOneRegistrationId && regIds.includes(m.playerOneRegistrationId)) {
        const list = allRegMatchesMap.get(m.playerOneRegistrationId) || [];
        list.push(m);
        allRegMatchesMap.set(m.playerOneRegistrationId, list);
      }
      if (m.playerTwoRegistrationId && regIds.includes(m.playerTwoRegistrationId)) {
        const list = allRegMatchesMap.get(m.playerTwoRegistrationId) || [];
        list.push(m);
        allRegMatchesMap.set(m.playerTwoRegistrationId, list);
      }
    }

    // Load Team info for team registrations
    const regTeamIds = Array.from(
      new Set(registrations.map((r: any) => r.teamId).filter(Boolean)),
    ) as string[];
    const teamsMap = new Map<string, any>();
    if (regTeamIds.length > 0 && this.prisma.team?.findMany) {
      const teamRows = await this.prisma.team
        .findMany({
          where: { id: { in: regTeamIds } },
          select: { id: true, name: true, tag: true, logo: true },
        })
        .catch(() => []);
      for (const tr of teamRows || []) {
        teamsMap.set(tr.id, tr);
      }
    }

    // Load Swiss and RoundRobin standings for accurate placement on completed stages
    const [swissStandings, rrStandings] = await Promise.all([
      this.prisma.swissStanding?.findMany
        ? this.prisma.swissStanding
            .findMany({
              where: { registrationId: { in: regIds } },
              select: { registrationId: true, currentRank: true, stageId: true },
            })
            .catch(() => [])
        : [],
      this.prisma.roundRobinStanding?.findMany
        ? this.prisma.roundRobinStanding
            .findMany({
              where: { registrationId: { in: regIds } },
              select: { registrationId: true, currentRank: true, stageId: true },
            })
            .catch(() => [])
        : [],
    ]);

    const standingsByReg = new Map<string, Array<{ stageId: string | null; currentRank: number }>>();
    for (const s of [...(swissStandings || []), ...(rrStandings || [])]) {
      if (s?.registrationId && typeof s.currentRank === 'number') {
        const list = standingsByReg.get(s.registrationId) || [];
        list.push({ stageId: s.stageId ?? null, currentRank: s.currentRank });
        standingsByReg.set(s.registrationId, list);
      }
    }

    const history: any[] = [];
    const seenTournaments = new Set<string>();

    for (const reg of registrations) {
      const t = reg.tournament;
      if (!t || seenTournaments.has(t.id)) continue;
      if (!options.includePrivate && t.visibility === 'PRIVATE') continue;

      const regMatches = allRegMatchesMap.get(reg.id) || [];
      const checkIn = String(reg.checkInStatus || '').toUpperCase();
      const hasCheckIn = checkIn === 'CHECKED_IN' || checkIn === 'AUTO_CHECKED_IN';
      const isActual =
        t.status === 'LIVE' ||
        t.status === 'COMPLETED' ||
        (t.status === 'ARCHIVED' && (Boolean(t.championRegistrationId) || hasCheckIn || regMatches.length > 0)) ||
        hasCheckIn ||
        regMatches.length > 0;

      if (!isActual) continue;
      seenTournaments.add(t.id);

      const resolvedGame = await this.gamesPlayedService.resolveCanonicalGameInfo(t.gameTitle);

      const completedMatches = regMatches.filter(
        (m: any) => m.status === 'COMPLETED' && !m.isBye,
      );
      let wins = 0;
      let losses = 0;
      let draws = 0;
      for (const m of completedMatches) {
        if (m.winnerRegistrationId === reg.id) {
          wins++;
        } else if (!m.winnerRegistrationId && m.playerOneScore === m.playerTwoScore) {
          draws++;
        } else {
          losses++;
        }
      }

      const isChampion = Boolean(t.championRegistrationId && t.championRegistrationId === reg.id);
      let placement: number | null = null;
      let outcome: 'CHAMPION' | 'RUNNER_UP' | 'COMPLETED' | 'IN_PROGRESS' | 'PARTICIPATED' =
        'PARTICIPATED';

      if (t.status === 'COMPLETED' || (t.status === 'ARCHIVED' && t.championRegistrationId)) {
        if (isChampion) {
          placement = 1;
          outcome = 'CHAMPION';
        } else {
          const hasGrandFinalReset = completedMatches.some(
            (m: any) => m.bracketSide === 'GRAND_FINAL' && Boolean(m.isGrandFinalReset),
          );
          const stagesList = Array.isArray(t.stages) ? t.stages : [];
          const finalStage =
            (t.currentStageId && stagesList.find((s: any) => s.id === t.currentStageId)) ||
            (stagesList.length > 0 ? stagesList[stagesList.length - 1] : null);

          const finalLoss = completedMatches.find((m: any) => {
            if (
              m.nextMatchId ||
              m.groupId ||
              m.swissRoundId ||
              m.roundRobinRoundId ||
              !m.winnerRegistrationId ||
              m.winnerRegistrationId === reg.id
            ) {
              return false;
            }
            if (m.bracketSide === 'GRAND_FINAL') {
              return !hasGrandFinalReset || Boolean(m.isGrandFinalReset);
            }
            if (t.format === 'SINGLE_ELIMINATION' || t.format === 'GROUP_STAGE_PLAYOFFS') {
              return m.bracketSide !== 'LOSERS';
            }
            if (t.format === 'MULTI_STAGE') {
              const inFinalStage = !finalStage || !m.stageId || m.stageId === finalStage.id;
              return inFinalStage && m.bracketSide !== 'LOSERS';
            }
            return false;
          });

          if (finalLoss) {
            placement = 2;
            outcome = 'RUNNER_UP';
          } else {
            const regStandings = standingsByReg.get(reg.id) || [];
            let matchedStandingRank: number | null = null;
            if (t.format === 'SWISS' || t.format === 'ROUND_ROBIN') {
              matchedStandingRank = regStandings[0]?.currentRank ?? null;
            } else if (
              t.format === 'MULTI_STAGE' &&
              finalStage &&
              (finalStage.format === 'SWISS' || finalStage.format === 'ROUND_ROBIN')
            ) {
              const stageStanding = regStandings.find((s) => s.stageId === finalStage.id);
              matchedStandingRank = stageStanding?.currentRank ?? null;
            }

            if (matchedStandingRank !== null) {
              placement = matchedStandingRank;
              outcome = 'COMPLETED';
            } else {
              outcome = 'COMPLETED';
            }
          }
        }
      } else if (t.status === 'LIVE') {
        outcome = 'IN_PROGRESS';
      }

      const team = reg.teamId ? teamsMap.get(reg.teamId) || null : null;

      history.push({
        tournamentId: t.id,
        name: t.name,
        slug: t.slug,
        gameId: resolvedGame?.gameId || null,
        gameIcon: resolvedGame?.icon || 'Gamepad2',
        bannerImage: t.bannerImage || null,
        logoImage: t.logoImage || null,
        format: t.format,
        type: t.type,
        tournamentStatus: t.status,
        participationType: reg.participantType,
        registrationId: reg.id,
        registrationStatus: reg.status,
        checkInStatus: reg.checkInStatus,
        team: team
          ? {
              teamId: team.id,
              name: team.name,
              tag: team.tag,
              logo: team.logo || null,
            }
          : null,
        participatedAt: t.settings?.tournamentStart || reg.checkedInAt || reg.approvedAt || reg.createdAt,
        completedAt: t.status === 'COMPLETED' ? t.settings?.tournamentEnd || t.updatedAt : null,
        result: {
          outcome,
          placement,
          isChampion,
          matchesPlayed: completedMatches.length,
          wins,
          losses,
          draws,
        },
      });
    }

    return history;
  }

  async getUnifiedAuthenticatedProfile(userId: string): Promise<UnifiedPlayerProfileResponse> {
    const { user, profile } = await this.ensurePlayerProfileForUser(userId);
    const slug = user.username || profile.id;
    const canonicalUrl = this.buildCanonicalUrl(slug);

    const [connectedRows, gamesPlayed, teams, tournamentHistory] = await Promise.all([
      (this.prisma as any).connectedAccount?.findMany
        ? (this.prisma as any).connectedAccount
            .findMany({
              where: { playerProfileId: profile.id },
              orderBy: { createdAt: 'asc' },
            })
            .catch(() => [])
        : [],
      this.gamesPlayedService.syncPlayerGamesPlayed(profile.id),
      this.loadTeamAllocation(profile.id),
      this.loadTournamentHistory(profile.id, { includePrivate: true }),
    ]);

    const connectedAccounts =
      this.accountLinkingService.formatConnectedAccountsResponse(connectedRows);

    return {
      identity: {
        playerId: profile.id,
        userId: user.id,
        avatar: profile.avatar || user.photoUrl || null,
        displayName: profile.displayName || user.displayName,
        username: user.username || null,
        accountStatus: user.status,
        isVerified: Boolean(profile.isVerified),
        isEmailVerified: Boolean(user.isEmailVerified),
        visibility: profile.visibility,
        country: profile.country || null,
        state: profile.state || null,
        city: profile.city || null,
        bio: profile.bio || null,
        preferredPlatforms: Array.isArray(profile.preferredPlatforms)
          ? profile.preferredPlatforms
          : [],
        slug,
        canonicalUrl,
        shareUrl: canonicalUrl,
        createdAt: profile.createdAt,
        updatedAt: profile.updatedAt,
      },
      connectedAccounts,
      gamesPlayed,
      teams,
      tournamentHistory,
    };
  }

  async getPublicPlayerExtensions(playerProfileId: string, visibility: string) {
    if (visibility === 'PRIVATE') {
      return {
        connectedAccounts: { linked: [], providers: {} },
        gamesPlayed: [],
        teams: {
          isIndependentCompetitor: true,
          competitorStatus: 'INDEPENDENT_COMPETITOR' as const,
          activeTeams: [],
          primaryTeam: null,
        },
        tournamentHistory: [],
      };
    }

    const [connectedRows, gamesPlayed, teams, tournamentHistory] = await Promise.all([
      (this.prisma as any).connectedAccount?.findMany
        ? (this.prisma as any).connectedAccount
            .findMany({
              where: { playerProfileId },
              orderBy: { createdAt: 'asc' },
            })
            .catch(() => [])
        : [],
      this.gamesPlayedService.syncPlayerGamesPlayed(playerProfileId),
      this.loadTeamAllocation(playerProfileId),
      this.loadTournamentHistory(playerProfileId, { includePrivate: false }),
    ]);

    const formatted =
      this.accountLinkingService.formatConnectedAccountsResponse(connectedRows);

    const publicHistory = tournamentHistory.filter((item) => item.tournamentStatus !== 'DRAFT');

    return {
      connectedAccounts: formatted,
      gamesPlayed,
      teams,
      tournamentHistory: publicHistory,
    };
  }
}
