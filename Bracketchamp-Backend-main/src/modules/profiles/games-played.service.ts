import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { GamesService } from '../games/games.service';
import { resolveCanonicalGameRule } from '../rules/game-rules.validator';

export interface DerivedGamePlayedItem {
  gameId: string;
  icon: string;
  category: string;
  platform: string | null;
  firstParticipatedAt: Date;
  lastParticipatedAt: Date;
  tournamentsCount: number;
}

@Injectable()
export class GamesPlayedService {
  private readonly logger = new Logger(GamesPlayedService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly gamesService?: GamesService,
  ) {}

  /**
   * Resolves a tournament's gameTitle to a canonical Game.id + icon metadata.
   * Never creates duplicates for aliases/casing variations (e.g., "VAL" vs "Valorant" -> "valorant").
   */
  async resolveCanonicalGameInfo(gameTitle?: string | null): Promise<{
    gameId: string;
    icon: string;
    category: string;
    platform: string | null;
  } | null> {
    const raw = (gameTitle || '').trim();
    if (!raw) return null;

    if (this.gamesService?.findByIdOrAlias) {
      try {
        const catalogGame = await this.gamesService.findByIdOrAlias(raw);
        if (catalogGame?.id) {
          return {
            gameId: catalogGame.id,
            icon: catalogGame.icon || 'Gamepad2',
            category: catalogGame.category || 'Esports',
            platform: catalogGame.platform ?? null,
          };
        }
      } catch {
        // Fall through to deterministic canonical rule lookup
      }
    }

    const rule = resolveCanonicalGameRule(raw);
    const canonicalId = (rule.id || raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')) || 'custom';
    return {
      gameId: canonicalId,
      icon: 'Gamepad2',
      category: rule.category || 'Custom',
      platform: null,
    };
  }

  /**
   * Checks whether an approved registration counts as actual tournament participation:
   * - Registration status MUST be APPROVED (never PENDING, WAITLISTED, REJECTED, WITHDRAWN)
   * - AND at least one of:
   *   1) Tournament is LIVE or COMPLETED
   *   2) Tournament is ARCHIVED AND has champion / checked-in / match evidence
   *   3) Registration checkInStatus is CHECKED_IN or AUTO_CHECKED_IN
   *   4) Registration appeared in at least one BracketMatch
   */
  private isActualParticipation(
    registration: any,
    tournament: any,
    matchedRegIds: Set<string>,
  ): boolean {
    if (!registration || !tournament) return false;
    if (registration.status !== 'APPROVED') return false;

    const status = String(tournament.status || '').toUpperCase();
    const checkIn = String(registration.checkInStatus || '').toUpperCase();
    const hasCheckIn = checkIn === 'CHECKED_IN' || checkIn === 'AUTO_CHECKED_IN';
    const hasMatch = matchedRegIds.has(registration.id);

    if (status === 'LIVE' || status === 'COMPLETED') {
      return true;
    }

    if (status === 'ARCHIVED') {
      return Boolean(tournament.championRegistrationId) || hasCheckIn || hasMatch;
    }

    // Pre-start (e.g. REGISTRATION_CLOSED): only count once player actually checked in or played a match
    return hasCheckIn || hasMatch;
  }

  /**
   * Collects all valid team IDs that a player is actively participating in
   * (owner or ACCEPTED member on a non-disbanded team, or member records).
   */
  private async getPlayerTeamIds(playerProfileId: string): Promise<string[]> {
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
      const ownedTeams = await this.prisma.team
        .findMany({
          where: { ownerPlayerProfileId: playerProfileId },
          select: { id: true },
        })
        .catch(() => []);
      for (const t of ownedTeams || []) {
        if (t?.id) teamIdSet.add(t.id);
      }
    }

    return Array.from(teamIdSet);
  }

  /**
   * Fetches all actual tournament participations (solo + team) for a player profile
   * and synchronizes the PlayerPlayedGame table cleanly.
   */
  async syncPlayerGamesPlayed(playerProfileId: string): Promise<DerivedGamePlayedItem[]> {
    const teamIds = await this.getPlayerTeamIds(playerProfileId);

    const orFilters: any[] = [
      {
        participantType: 'PLAYER',
        playerProfileId,
      },
    ];
    if (teamIds.length > 0) {
      orFilters.push({
        participantType: 'TEAM',
        teamId: { in: teamIds },
      });
    }

    const registrations = this.prisma.registration?.findMany
      ? await this.prisma.registration.findMany({
          where: {
            status: 'APPROVED',
            OR: orFilters,
          },
          include: {
            tournament: {
              select: {
                id: true,
                gameTitle: true,
                status: true,
                championRegistrationId: true,
                createdAt: true,
                updatedAt: true,
                publishedAt: true,
                settings: {
                  select: {
                    tournamentStart: true,
                    tournamentEnd: true,
                  },
                },
              },
            },
          },
        })
      : [];

    const regIds = registrations.map((r: any) => r.id).filter(Boolean);
    const matchedRegIds = new Set<string>();
    if (regIds.length > 0 && this.prisma.bracketMatch?.findMany) {
      const matches = await this.prisma.bracketMatch
        .findMany({
          where: {
            OR: [
              { playerOneRegistrationId: { in: regIds } },
              { playerTwoRegistrationId: { in: regIds } },
            ],
          },
          select: {
            playerOneRegistrationId: true,
            playerTwoRegistrationId: true,
          },
        })
        .catch(() => []);
      for (const m of matches || []) {
        if (m.playerOneRegistrationId && regIds.includes(m.playerOneRegistrationId)) {
          matchedRegIds.add(m.playerOneRegistrationId);
        }
        if (m.playerTwoRegistrationId && regIds.includes(m.playerTwoRegistrationId)) {
          matchedRegIds.add(m.playerTwoRegistrationId);
        }
      }
    }

    // Aggregate canonical games across unique tournaments actually participated in
    const aggregated = new Map<
      string,
      {
        gameId: string;
        icon: string;
        category: string;
        platform: string | null;
        tournamentIds: Set<string>;
        firstParticipatedAt: Date;
        lastParticipatedAt: Date;
        lastTournamentId: string;
        hasCompletedTournament: boolean;
      }
    >();

    for (const reg of registrations || []) {
      const t = reg.tournament;
      if (!this.isActualParticipation(reg, t, matchedRegIds)) continue;

      const resolved = await this.resolveCanonicalGameInfo(t.gameTitle);
      if (!resolved) continue;

      const participationDate = new Date(
        t.settings?.tournamentStart || reg.checkedInAt || reg.approvedAt || reg.createdAt || t.createdAt || Date.now(),
      );
      const isCompleted =
        t.status === 'COMPLETED' || (t.status === 'ARCHIVED' && Boolean(t.championRegistrationId));

      const existing = aggregated.get(resolved.gameId);
      if (!existing) {
        aggregated.set(resolved.gameId, {
          gameId: resolved.gameId,
          icon: resolved.icon,
          category: resolved.category,
          platform: resolved.platform,
          tournamentIds: new Set([t.id]),
          firstParticipatedAt: participationDate,
          lastParticipatedAt: participationDate,
          lastTournamentId: t.id,
          hasCompletedTournament: isCompleted,
        });
      } else {
        existing.tournamentIds.add(t.id);
        if (participationDate < existing.firstParticipatedAt) {
          existing.firstParticipatedAt = participationDate;
        }
        if (participationDate >= existing.lastParticipatedAt) {
          existing.lastParticipatedAt = participationDate;
          existing.lastTournamentId = t.id;
        }
        if (isCompleted) {
          existing.hasCompletedTournament = true;
        }
      }
    }

    // Persist into PlayerPlayedGame when model is available
    const playedGameModel = (this.prisma as any).playerPlayedGame;
    if (playedGameModel?.findMany) {
      const existingRows: any[] = await playedGameModel
        .findMany({
          where: { playerProfileId },
        })
        .catch(() => []);

      const existingByGameId = new Map<string, any>(
        existingRows.map((row) => [row.gameId, row]),
      );

      for (const [gameId, entry] of aggregated.entries()) {
        const prev = existingByGameId.get(gameId);
        const mergedCompleted = entry.hasCompletedTournament || Boolean(prev?.hasCompletedTournament);
        const mergedFirst =
          prev?.firstParticipatedAt && new Date(prev.firstParticipatedAt) < entry.firstParticipatedAt
            ? new Date(prev.firstParticipatedAt)
            : entry.firstParticipatedAt;
        const mergedLast =
          prev?.lastParticipatedAt && new Date(prev.lastParticipatedAt) > entry.lastParticipatedAt
            ? new Date(prev.lastParticipatedAt)
            : entry.lastParticipatedAt;
        const mergedCount = entry.tournamentIds.size > 0 ? entry.tournamentIds.size : (prev?.tournamentsCount ?? 1);

        await playedGameModel.upsert({
          where: {
            playerProfileId_gameId: {
              playerProfileId,
              gameId,
            },
          },
          create: {
            playerProfileId,
            gameId,
            firstParticipatedAt: mergedFirst,
            lastParticipatedAt: mergedLast,
            tournamentsCount: entry.tournamentIds.size,
            lastTournamentId: entry.lastTournamentId,
            hasCompletedTournament: mergedCompleted,
          },
          update: {
            firstParticipatedAt: mergedFirst,
            lastParticipatedAt: mergedLast,
            tournamentsCount: mergedCount,
            lastTournamentId: entry.lastTournamentId,
            hasCompletedTournament: mergedCompleted,
          },
        });
      }

      // Clean up tentative non-completed rows whose participations were withdrawn/rejected/cancelled,
      // while preserving historical completed game associations.
      for (const prev of existingRows) {
        if (!aggregated.has(prev.gameId)) {
          if (prev.hasCompletedTournament) {
            const meta = await this.resolveCanonicalGameInfo(prev.gameId);
            aggregated.set(prev.gameId, {
              gameId: prev.gameId,
              icon: meta?.icon || 'Gamepad2',
              category: meta?.category || 'Esports',
              platform: meta?.platform ?? null,
              tournamentIds: new Set<string>(),
              firstParticipatedAt: new Date(prev.firstParticipatedAt),
              lastParticipatedAt: new Date(prev.lastParticipatedAt),
              lastTournamentId: prev.lastTournamentId || '',
              hasCompletedTournament: true,
            });
          } else {
            await playedGameModel
              .delete({
                where: {
                  playerProfileId_gameId: {
                    playerProfileId,
                    gameId: prev.gameId,
                  },
                },
              })
              .catch(() => {});
          }
        }
      }
    }

    const existingRowsPost = playedGameModel?.findMany
      ? await playedGameModel.findMany({ where: { playerProfileId } }).catch(() => [])
      : [];
    const persistedCountMap = new Map<string, number>(
      (existingRowsPost || []).map((r: any) => [r.gameId, r.tournamentsCount]),
    );

    return Array.from(aggregated.values())
      .map((entry) => ({
        gameId: entry.gameId,
        icon: entry.icon,
        category: entry.category,
        platform: entry.platform,
        firstParticipatedAt: entry.firstParticipatedAt,
        lastParticipatedAt: entry.lastParticipatedAt,
        tournamentsCount:
          entry.tournamentIds.size > 0
            ? Math.max(entry.tournamentIds.size, persistedCountMap.get(entry.gameId) ?? 0)
            : persistedCountMap.get(entry.gameId) ?? 1,
      }))
      .sort((a, b) => b.lastParticipatedAt.getTime() - a.lastParticipatedAt.getTime());
  }

  /**
   * Synchronizes Games Played for all player profiles participating in a tournament.
   * Safe to invoke asynchronously/non-blockingly on tournament start, check-in, registration updates, or completion.
   */
  async syncTournamentParticipants(tournamentId: string): Promise<void> {
    if (!tournamentId || !this.prisma.registration?.findMany) return;

    try {
      const registrations = await this.prisma.registration.findMany({
        where: { tournamentId },
        select: {
          playerProfileId: true,
          teamId: true,
        },
      });

      const playerProfileIds = new Set<string>();
      const teamIds = new Set<string>();

      for (const r of registrations || []) {
        if (r.playerProfileId) playerProfileIds.add(r.playerProfileId);
        if (r.teamId) teamIds.add(r.teamId);
      }

      if (teamIds.size > 0) {
        const teamIdList = Array.from(teamIds);
        if (this.prisma.teamMember?.findMany) {
          const members = await this.prisma.teamMember
            .findMany({
              where: {
                teamId: { in: teamIdList },
                status: 'ACCEPTED',
              },
              select: { playerProfileId: true },
            })
            .catch(() => []);
          for (const m of members || []) {
            if (m?.playerProfileId) playerProfileIds.add(m.playerProfileId);
          }
        }
        if (this.prisma.team?.findMany) {
          const teams = await this.prisma.team
            .findMany({
              where: { id: { in: teamIdList } },
              select: { ownerPlayerProfileId: true },
            })
            .catch(() => []);
          for (const t of teams || []) {
            if (t?.ownerPlayerProfileId) playerProfileIds.add(t.ownerPlayerProfileId);
          }
        }
      }

      for (const ppId of playerProfileIds) {
        await this.syncPlayerGamesPlayed(ppId).catch((err) => {
          this.logger.warn(
            `Non-fatal GamesPlayed sync failure for player ${ppId}: ${err?.message || err}`,
          );
        });
      }
    } catch (err: any) {
      this.logger.warn(
        `Non-fatal tournament GamesPlayed sync failure (${tournamentId}): ${err?.message || err}`,
      );
    }
  }
}
