import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { TournamentFormat, MatchStatus, User, Registration, BracketMatch } from '@prisma/client';
import { CacheService } from '../cache/cache.service';
import { CacheKeys } from '../cache/cache.keys';
import { ConfigService } from '@nestjs/config';

export interface Streak {
  type: 'WIN' | 'LOSS' | 'DRAW' | 'NONE';
  count: number;
  formatted: string;
}

@Injectable()
export class StatisticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cacheService: CacheService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Helper to check if a match is considered cancelled.
   */
  private isCancelledMatch(match: any): boolean {
    if (!match.schedules || match.schedules.length === 0) {
      return false;
    }
    // A match is cancelled if it has schedules and all of them are CANCELLED
    return match.schedules.every((s: any) => s.status === 'CANCELLED');
  }

  /**
   * Helper to compute duration of a match in minutes.
   */
  private calculateMatchDuration(match: any): number | null {
    if (!match.completedAt) return null;

    let start = match.scheduledTime;
    if (!start && match.schedules && match.schedules.length > 0) {
      const activeSchedule = match.schedules.find((s: any) => s.status !== 'CANCELLED');
      if (activeSchedule) {
        start = activeSchedule.scheduledStart;
      }
    }
    if (!start) {
      start = match.createdAt;
    }

    if (!start) return null;

    const diffMs = new Date(match.completedAt).getTime() - new Date(start).getTime();
    const diffMins = diffMs / (1000 * 60);
    return diffMins > 0 ? parseFloat(diffMins.toFixed(1)) : null;
  }

  /**
   * Asserts whether the requesting user has access to a tournament.
   */
  async checkTournamentAccess(tournamentId: string, user?: User): Promise<void> {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        organizerProfile: true,
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found.`);
    }

    if (tournament.visibility !== 'PRIVATE') {
      return;
    }

    if (!user) {
      throw new ForbiddenException('This is a private tournament and requires authentication.');
    }

    if (user.role === 'ADMIN') {
      return;
    }

    if (tournament.organizerProfile.userId === user.id) {
      return;
    }

    // Check if player is registered in the tournament
    const isRegistered = await this.prisma.registration.findFirst({
      where: {
        tournamentId,
        status: 'APPROVED',
        playerProfile: { userId: user.id },
      },
    });

    if (isRegistered) {
      return;
    }

    // Check if team member of registered team
    const teamRegistrations = await this.prisma.registration.findMany({
      where: { tournamentId, status: 'APPROVED', teamId: { not: null } },
      select: { teamId: true },
    });
    const registeredTeamIds = teamRegistrations.map((r) => r.teamId).filter(Boolean) as string[];

    if (registeredTeamIds.length > 0) {
      const membership = await this.prisma.teamMember.findFirst({
        where: {
          teamId: { in: registeredTeamIds },
          status: 'ACCEPTED',
          playerProfile: { userId: user.id },
        },
      });
      if (membership) {
        return;
      }
    }

    throw new ForbiddenException('You do not have permission to view statistics for this private tournament.');
  }

  /**
   * Helper to retrieve team name from cache or database.
   */
  private async getTeamName(teamId: string): Promise<string> {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      select: { name: true },
    });
    return team?.name || 'Unknown Team';
  }

  /**
   * Get tournament participant details mapper.
   */
  private async getParticipantDetailsMapper(tournamentId: string) {
    const registrations = await this.prisma.registration.findMany({
      where: { tournamentId },
      select: { id: true, playerProfileId: true, teamId: true, participantType: true },
    });

    const playerProfileIds = registrations.map((r) => r.playerProfileId).filter(Boolean) as string[];
    const teamIds = registrations.map((r) => r.teamId).filter(Boolean) as string[];

    const [players, teams] = await Promise.all([
      playerProfileIds.length > 0
        ? this.prisma.playerProfile.findMany({ where: { id: { in: playerProfileIds } } })
        : [],
      teamIds.length > 0
        ? this.prisma.team.findMany({ where: { id: { in: teamIds } } })
        : [],
    ]);

    const playerMap = new Map<string, any>();
    for (const p of players) {
      playerMap.set(p.id, p);
    }

    const teamMap = new Map<string, any>();
    for (const t of teams) {
      teamMap.set(t.id, t);
    }

    return {
      getName: (reg: any) => {
        if (!reg) return 'Unknown';
        if (reg.playerProfileId && playerMap.has(reg.playerProfileId)) {
          return playerMap.get(reg.playerProfileId)!.displayName;
        }
        if (reg.teamId && teamMap.has(reg.teamId)) {
          return teamMap.get(reg.teamId)!.name;
        }
        return 'Unknown';
      },
      getLogo: (reg: any) => {
        if (!reg) return null;
        if (reg.playerProfileId && playerMap.has(reg.playerProfileId)) {
          return playerMap.get(reg.playerProfileId)!.avatar;
        }
        if (reg.teamId && teamMap.has(reg.teamId)) {
          return teamMap.get(reg.teamId)!.logo;
        }
        return null;
      },
    };
  }

  /**
   * Calculate stats for a list of matches and a set of registration IDs.
   */
  private calculateParticipantStats(matches: any[], registrationIds: string[]) {
    let matchesPlayed = 0;
    let wins = 0;
    let losses = 0;
    let draws = 0;
    let pointsScored = 0;
    let pointsConceded = 0;

    const streakArray: ('W' | 'L' | 'D')[] = [];

    // Chronological sorting of matches
    const sortedMatches = [...matches].sort(
      (a, b) => new Date(a.completedAt || 0).getTime() - new Date(b.completedAt || 0).getTime()
    );

    for (const match of sortedMatches) {
      const isP1 = registrationIds.includes(match.playerOneRegistrationId);
      const isP2 = registrationIds.includes(match.playerTwoRegistrationId);

      if (!isP1 && !isP2) continue;

      matchesPlayed++;

      const p1Score = match.playerOneScore || 0;
      const p2Score = match.playerTwoScore || 0;

      if (isP1) {
        pointsScored += p1Score;
        pointsConceded += p2Score;
      } else {
        pointsScored += p2Score;
        pointsConceded += p1Score;
      }

      const isWin = match.winnerRegistrationId && registrationIds.includes(match.winnerRegistrationId);
      const isDraw = !match.winnerRegistrationId && p1Score === p2Score;

      if (isWin) {
        wins++;
        streakArray.push('W');
      } else if (isDraw) {
        draws++;
        streakArray.push('D');
      } else {
        losses++;
        streakArray.push('L');
      }
    }

    const winRate = matchesPlayed > 0 ? parseFloat(((wins / matchesPlayed) * 100).toFixed(2)) : 0.0;
    const scoreDifferential = pointsScored - pointsConceded;
    const averagePointsScored = matchesPlayed > 0 ? parseFloat((pointsScored / matchesPlayed).toFixed(2)) : 0.0;
    const averagePointsConceded = matchesPlayed > 0 ? parseFloat((pointsConceded / matchesPlayed).toFixed(2)) : 0.0;

    // Calculate streaks
    let currentStreakType: 'WIN' | 'LOSS' | 'DRAW' | 'NONE' = 'NONE';
    let currentStreakCount = 0;

    if (streakArray.length > 0) {
      const lastResult = streakArray[streakArray.length - 1];
      currentStreakType = lastResult === 'W' ? 'WIN' : lastResult === 'L' ? 'LOSS' : 'DRAW';
      
      for (let i = streakArray.length - 1; i >= 0; i--) {
        if (streakArray[i] === lastResult) {
          currentStreakCount++;
        } else {
          break;
        }
      }
    }

    const currentStreakFormatted = currentStreakCount > 0 
      ? `${currentStreakCount}${currentStreakType === 'WIN' ? 'W' : currentStreakType === 'LOSS' ? 'L' : 'D'}`
      : '0';

    let longestWinStreak = 0;
    let tempWinStreak = 0;
    for (const result of streakArray) {
      if (result === 'W') {
        tempWinStreak++;
        if (tempWinStreak > longestWinStreak) {
          longestWinStreak = tempWinStreak;
        }
      } else {
        tempWinStreak = 0;
      }
    }

    return {
      matchesPlayed,
      wins,
      losses,
      draws,
      winRate,
      scoreDifferential,
      averagePointsScored,
      averagePointsConceded,
      currentStreak: {
        type: currentStreakType,
        count: currentStreakCount,
        formatted: currentStreakFormatted,
      },
      longestWinStreak,
    };
  }

  /**
   * Filter matches based on requesting user visibility access.
   */
  private async filterMatchesByAccess(matches: any[], user?: User): Promise<any[]> {
    const allowedMatches: any[] = [];
    const tournamentAccessMap = new Map<string, boolean>();

    for (const match of matches) {
      const tournament = match.bracket?.tournament ||
                         match.swissRound?.stage?.tournament ||
                         match.roundRobinRound?.stage?.tournament ||
                         match.group?.tournament;
      if (!tournament) continue;

      if (tournament.visibility !== 'PRIVATE') {
        allowedMatches.push(match);
        continue;
      }

      if (tournamentAccessMap.has(tournament.id)) {
        if (tournamentAccessMap.get(tournament.id)) {
          allowedMatches.push(match);
        }
        continue;
      }

      try {
        await this.checkTournamentAccess(tournament.id, user);
        tournamentAccessMap.set(tournament.id, true);
        allowedMatches.push(match);
      } catch (_) {
        tournamentAccessMap.set(tournament.id, false);
      }
    }

    return allowedMatches;
  }

  // ==========================================
  // PUBLIC ENDPOINTS API
  // ==========================================

  /**
   * Tournament statistics retrieval.
   */
  async getTournamentStats(tournamentId: string, user?: User) {
    await this.checkTournamentAccess(tournamentId, user);

    const tournamentMeta = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      select: { visibility: true },
    });

    const isPublic = tournamentMeta?.visibility === 'PUBLIC';

    const getFreshStats = async () => {
      const tournament = await this.prisma.tournament.findUnique({
        where: { id: tournamentId },
        include: {
          settings: true,
          championRegistration: true,
          brackets: {
            orderBy: { createdAt: 'asc' },
            include: {
              matches: {
                include: { schedules: true },
              },
            },
          },
        },
      });

      if (!tournament) {
        throw new NotFoundException(`Tournament with ID ${tournamentId} not found.`);
      }

      // Registrations metrics breakdown
      const [totalRegistrations, approvedRegistrations, checkedInCount] = await Promise.all([
        this.prisma.registration.count({
          where: { tournamentId },
        }),
        this.prisma.registration.count({
          where: { tournamentId, status: 'APPROVED' },
        }),
        this.prisma.registration.count({
          where: {
            tournamentId,
            status: 'APPROVED',
            OR: [
              { checkInStatus: 'CHECKED_IN' },
              { checkedInAt: { not: null } },
            ],
          },
        }),
      ]);

      const totalParticipants = approvedRegistrations;
      const pendingRegistrations = Math.max(0, totalRegistrations - approvedRegistrations);
      const capacity = tournament.settings?.maxParticipants || 8;
      const availableSlots = Math.max(0, capacity - approvedRegistrations);
      const registrationProgress = capacity > 0 ? Math.round((totalRegistrations / capacity) * 100) : 0;
      const checkInProgress = approvedRegistrations > 0 ? Math.round((checkedInCount / approvedRegistrations) * 100) : 0;

      // Fetch all tournament matches
      const allMatches = await this.prisma.bracketMatch.findMany({
        where: {
          OR: [
            { bracket: { tournamentId } },
            { swissRound: { stage: { tournamentId } } },
            { roundRobinRound: { stage: { tournamentId } } },
            { group: { tournamentId } },
          ],
        },
        include: {
          schedules: true,
          disputes: true,
        },
      });

      // Filter out cancelled matches
      const activeMatches = allMatches.filter((m) => !this.isCancelledMatch(m));

      const completedMatchesList = activeMatches.filter((m) => m.status === 'COMPLETED');
      const completedMatches = completedMatchesList.length;

      const pendingMatches = activeMatches.filter(
        (m) => m.status === 'PENDING' || m.status === 'READY' || m.status === 'LIVE'
      ).length;

      const totalBYEs = activeMatches.filter((m) => m.isBye || m.status === 'BYE').length;

      const totalMatches = activeMatches.length;

      // Calculate completion percentage
      // completions + byes vs total matches
      const completedOrByesCount = completedMatches + totalBYEs;
      const tournamentCompletionPercentage = totalMatches > 0 
        ? parseFloat(((completedOrByesCount / totalMatches) * 100).toFixed(2))
        : 0.0;

      // Calculate average match duration
      let durationSum = 0;
      let durationCount = 0;
      for (const match of completedMatchesList) {
        const dur = this.calculateMatchDuration(match);
        if (dur !== null) {
          durationSum += dur;
          durationCount++;
        }
      }
      const averageMatchDuration = durationCount > 0 
        ? parseFloat((durationSum / durationCount).toFixed(1))
        : null;

      // Count disputes
      const totalDisputes = await this.prisma.matchDispute.count({
        where: {
          match: {
            OR: [
              { bracket: { tournamentId } },
              { swissRound: { stage: { tournamentId } } },
              { roundRobinRound: { stage: { tournamentId } } },
              { group: { tournamentId } },
            ],
          },
        },
      });

      // Bracket-specific stats
      let bracketStats: any = null;
      const allTournamentBrackets =
        (tournament as any).brackets ||
        ((tournament as any).bracket ? [(tournament as any).bracket] : []);
      if (allTournamentBrackets.length > 0) {
        const bracketMatches: any[] = allTournamentBrackets
          .flatMap((b: any) => b.matches || [])
          .filter((m: any) => !this.isCancelledMatch(m));
        const remainingMatches = bracketMatches.filter(
          (m: any) => m.status === 'PENDING' || m.status === 'READY' || m.status === 'LIVE'
        ).length;

        // Group by round
        const rounds: number[] = Array.from(
          new Set<number>(bracketMatches.map((m: any) => m.round))
        ).sort((a, b) => a - b);
        const roundCompletionRates = rounds.map((r) => {
          const roundMatches = bracketMatches.filter((m: any) => m.round === r);
          const total = roundMatches.length;
          const completed = roundMatches.filter((m: any) => m.status === 'COMPLETED' || m.status === 'BYE').length;
          const completionPercentage = total > 0 ? parseFloat(((completed / total) * 100).toFixed(2)) : 0.0;
          return { round: r, completionPercentage };
        });

        // Champion info
        let champion: any = null;
        if (tournament.championRegistrationId) {
          const mapper = await this.getParticipantDetailsMapper(tournamentId);
          champion = {
            registrationId: tournament.championRegistrationId,
            name: mapper.getName(tournament.championRegistration),
            type: tournament.championRegistration?.participantType,
          };
        }

        bracketStats = {
          roundCompletionRates,
          remainingMatches,
          champion,
        };
      }

      return {
        // Original backend properties
        totalParticipants,
        totalMatches,
        completedMatches,
        pendingMatches,
        averageMatchDuration,
        totalDisputes,
        totalBYEs,
        tournamentCompletionPercentage,
        bracket: bracketStats,

        // Frontend tournament metrics properties
        totalRegistrations,
        approvedRegistrations,
        pendingRegistrations,
        checkedInCount,
        capacity,
        availableSlots,
        registrationProgress,
        checkInProgress,

        // Frontend ExecutiveKPIs & dashboard aliases
        registeredParticipants: totalParticipants,
        remainingMatches: pendingMatches,
        progressPercent: tournamentCompletionPercentage,
        averageMatchDurationMin: averageMatchDuration ?? 0,
        activeDisputesCount: totalDisputes,
      };
    };

    if (isPublic) {
      const key = CacheKeys.getStatisticsKey(tournamentId);
      const ttl = this.configService.get<number>('app.cache.ttl.statistics', 600);
      return this.cacheService.wrap(key, ttl, getFreshStats);
    }

    return getFreshStats();
  }

  /**
   * Tournament leaderboard generation.
   */
  async getTournamentLeaderboard(tournamentId: string, user?: User, stageId?: string) {
    await this.checkTournamentAccess(tournamentId, user);

    const tournamentMeta = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      select: { visibility: true },
    });

    const isPublic = tournamentMeta?.visibility === 'PUBLIC';

    const getFreshLeaderboard = async () => {
      const tournament = (await this.prisma.tournament.findUnique({
        where: { id: tournamentId },
        include: {
          ruleSet: true,
          stages: {
            orderBy: { order: 'asc' },
            include: { ruleSet: true },
          },
        },
      })) as any;

      if (!tournament) {
        throw new NotFoundException(`Tournament with ID ${tournamentId} not found.`);
      }

      const stages: any[] = Array.isArray(tournament.stages) ? tournament.stages : [];
      if (stageId) {
        const targetStage = stages.find((s: any) => s.id === stageId);
        if (!targetStage) {
          throw new NotFoundException(`Stage with ID ${stageId} not found for tournament ${tournamentId}.`);
        }
      }

      const stageMetaMap = new Map<string, any>(stages.map((s: any) => [s.id, s]));

      // Fetch approved participants
      const regs = await this.prisma.registration.findMany({
        where: { tournamentId, status: 'APPROVED' },
      });

      const mapper = await this.getParticipantDetailsMapper(tournamentId);

      // Fetch completed matches (strictly stage-scoped when stageId is specified)
      const allMatches = (await this.prisma.bracketMatch.findMany({
        where: {
          ...(stageId
            ? {
                OR: [
                  { stageId },
                  { bracket: { tournamentId, stageId } },
                  { swissRound: { stageId } },
                  { roundRobinRound: { stageId } },
                  { group: { tournamentId, stageId } },
                ],
              }
            : {
                OR: [
                  { stage: { tournamentId } },
                  { bracket: { tournamentId } },
                  { swissRound: { stage: { tournamentId } } },
                  { roundRobinRound: { stage: { tournamentId } } },
                  { group: { tournamentId } },
                ],
              }),
          status: 'COMPLETED',
        },
        include: {
          schedules: true,
          bracket: { select: { stageId: true } },
          swissRound: { select: { stageId: true } },
          roundRobinRound: { select: { stageId: true } },
          group: { select: { stageId: true } },
        },
      })) as any[];

      const activeCompletedMatches = allMatches.filter((m) => !this.isCancelledMatch(m));

      // Load stage-scoped standings without ever overwriting across different stages
      const swissStandings = await this.prisma.swissStanding.findMany({
        where: stageId ? { stageId } : { stage: { tournamentId } },
      });
      const rrStandings = await this.prisma.roundRobinStanding.findMany({
        where: stageId ? { stageId } : { stage: { tournamentId } },
      });

      const standingsByReg = new Map<
        string,
        Map<
          string,
          {
            stageId: string;
            stageName: string;
            stageOrder: number;
            format: string;
            points: number;
            rank: number;
            wins: number;
            losses: number;
            draws: number;
          }
        >
      >();

      const recordStageStanding = (row: any, fallbackFormat: string) => {
        const sId = row.stageId || 'default';
        const sMeta = stageMetaMap.get(sId);
        let perReg = standingsByReg.get(row.registrationId);
        if (!perReg) {
          perReg = new Map();
          standingsByReg.set(row.registrationId, perReg);
        }
        perReg.set(sId, {
          stageId: sId,
          stageName: sMeta?.name ?? fallbackFormat,
          stageOrder: sMeta?.order ?? 1,
          format: sMeta?.format ?? fallbackFormat,
          points: row.points,
          rank: row.currentRank,
          wins: row.wins ?? 0,
          losses: row.losses ?? 0,
          draws: row.draws ?? 0,
        });
      };

      for (const ss of swissStandings) {
        recordStageStanding(ss, TournamentFormat.SWISS);
      }
      for (const rrs of rrStandings) {
        recordStageStanding(rrs, TournamentFormat.ROUND_ROBIN);
      }

      const resolveMatchStageId = (m: any): string | null =>
        m.stageId ||
        m.bracket?.stageId ||
        m.swissRound?.stageId ||
        m.roundRobinRound?.stageId ||
        m.group?.stageId ||
        null;

      const leaderboardEntries = regs.map((reg) => {
        const regMatches = activeCompletedMatches.filter(
          (m) => m.playerOneRegistrationId === reg.id || m.playerTwoRegistrationId === reg.id
        );

        const stats = this.calculateParticipantStats(regMatches, [reg.id]);
        const perRegStandingsMap = standingsByReg.get(reg.id);
        const stageStandingsList = perRegStandingsMap
          ? Array.from(perRegStandingsMap.values()).sort((a, b) => a.stageOrder - b.stageOrder)
          : [];

        // Preserve stage-specific breakdown even when matches exist without standing rows
        const stageBreakdownMap = new Map<string, any>(
          stageStandingsList.map((s) => [s.stageId, { ...s }]),
        );

        const matchesByStage = new Map<string, any[]>();
        for (const m of regMatches) {
          const mStageId = resolveMatchStageId(m);
          if (!mStageId) continue;
          const arr = matchesByStage.get(mStageId) || [];
          arr.push(m);
          matchesByStage.set(mStageId, arr);
        }

        let extraStagePoints = 0;
        for (const [mStageId, stageMatches] of matchesByStage.entries()) {
          const stageStats = this.calculateParticipantStats(stageMatches, [reg.id]);
          const existingEntry = stageBreakdownMap.get(mStageId);
          if (existingEntry) {
            existingEntry.matchesPlayed = stageStats.matchesPlayed;
            existingEntry.scoreDifferential = stageStats.scoreDifferential;
          } else {
            const sMeta = stageMetaMap.get(mStageId);
            const fallbackStagePoints =
              sMeta?.format === TournamentFormat.ROUND_ROBIN
                ? stageStats.wins * 3.0 + stageStats.draws * 1.0
                : stageStats.wins * 1.0 + stageStats.draws * 0.5;
            extraStagePoints += fallbackStagePoints;
            stageBreakdownMap.set(mStageId, {
              stageId: mStageId,
              stageName: sMeta?.name ?? sMeta?.format ?? 'Stage',
              stageOrder: sMeta?.order ?? 1,
              format: sMeta?.format ?? tournament.format,
              points: fallbackStagePoints,
              rank: 1,
              wins: stageStats.wins,
              losses: stageStats.losses,
              draws: stageStats.draws,
              matchesPlayed: stageStats.matchesPlayed,
              scoreDifferential: stageStats.scoreDifferential,
            });
          }
        }

        const stageStandings = Array.from(stageBreakdownMap.values()).sort(
          (a, b) => a.stageOrder - b.stageOrder,
        );

        // Aggregate across stages without clobbering earlier stage points, while keeping single-stage behavior identical
        let points = stats.wins * 1.0 + stats.draws * 0.5;
        if (tournament.format === TournamentFormat.ROUND_ROBIN) {
          points = stats.wins * 3.0 + stats.draws * 1.0;
        }
        if (stageStandingsList.length === 1 && extraStagePoints === 0) {
          points = stageStandingsList[0].points;
        } else if (stageStandingsList.length > 0) {
          points =
            stageStandingsList.reduce((sum, s) => sum + s.points, 0) + extraStagePoints;
        }

        return {
          registrationId: reg.id,
          ...(stageId ? { stageId } : {}),
          name: mapper.getName(reg),
          logo: mapper.getLogo(reg),
          type: reg.participantType,
          ...stats,
          points,
          rank: stageStandingsList.length === 1 ? stageStandingsList[0].rank : 1, // Will re-sort below
          ...(stageStandings.length > 0 ? { stageStandings } : {}),
        };
      });

      // Unified leaderboard sorting
      leaderboardEntries.sort((a, b) => {
        // 1. Is Champion? (only applies at tournament-wide level or final stage)
        if (!stageId) {
          const isAChamp = tournament.championRegistrationId === a.registrationId;
          const isBChamp = tournament.championRegistrationId === b.registrationId;
          if (isAChamp && !isBChamp) return -1;
          if (!isAChamp && isBChamp) return 1;
        }

        // 2. Points desc
        if (b.points !== a.points) {
          return b.points - a.points;
        }

        // 3. Wins desc
        if (b.wins !== a.wins) {
          return b.wins - a.wins;
        }

        // 4. Score differential desc
        if (b.scoreDifferential !== a.scoreDifferential) {
          return b.scoreDifferential - a.scoreDifferential;
        }

        // 5. Name asc
        return a.name.localeCompare(b.name);
      });

      // Reassign ranks based on ordered list
      return leaderboardEntries.map((entry, idx) => ({
        ...entry,
        rank: idx + 1,
      }));
    };

    if (isPublic) {
      const key = CacheKeys.getLeaderboardKey(
        stageId ? `${tournamentId}:stage:${stageId}` : tournamentId,
      );
      const ttl = this.configService.get<number>('app.cache.ttl.leaderboard', 600);
      return this.cacheService.wrap(key, ttl, getFreshLeaderboard);
    }

    return getFreshLeaderboard();
  }

  /**
   * Tournament top performers categories.
   */
  async getTournamentTopPerformers(tournamentId: string, user?: User) {
    const leaderboard = await this.getTournamentLeaderboard(tournamentId, user);

    if (leaderboard.length === 0) {
      return {
        mostWins: [],
        highestWinRate: [],
        bestStreak: [],
        highestPointsScored: [],
      };
    }

    const mostWins = [...leaderboard]
      .sort((a, b) => b.wins - a.wins || b.matchesPlayed - a.matchesPlayed)
      .slice(0, 5);

    const highestWinRate = [...leaderboard]
      .filter((l) => l.matchesPlayed > 0)
      .sort((a, b) => b.winRate - a.winRate || b.matchesPlayed - a.matchesPlayed)
      .slice(0, 5);

    const bestStreak = [...leaderboard]
      .sort((a, b) => b.longestWinStreak - a.longestWinStreak || b.currentStreak.count - a.currentStreak.count)
      .slice(0, 5);

    const highestPointsScored = [...leaderboard]
      .sort((a, b) => b.averagePointsScored - a.averagePointsScored)
      .slice(0, 5);

    return {
      mostWins: mostWins.map((l) => ({ name: l.name, value: l.wins })),
      highestWinRate: highestWinRate.map((l) => ({ name: l.name, value: `${l.winRate}%` })),
      bestStreak: bestStreak.map((l) => ({ name: l.name, value: l.longestWinStreak })),
      highestPointsScored: highestPointsScored.map((l) => ({ name: l.name, value: l.averagePointsScored })),
    };
  }

  /**
   * Player statistics.
   */
  async getPlayerStats(playerProfileId: string, tournamentId?: string, user?: User) {
    const profile = await this.prisma.playerProfile.findUnique({
      where: { id: playerProfileId },
    });

    if (!profile) {
      throw new NotFoundException(`Player profile with ID ${playerProfileId} not found.`);
    }

    let registrations = await this.prisma.registration.findMany({
      where: {
        playerProfileId,
        status: 'APPROVED',
        ...(tournamentId ? { tournamentId } : {}),
      },
    });

    const regIds = registrations.map((r) => r.id);

    if (regIds.length === 0) {
      return {
        playerProfileId,
        displayName: profile.displayName,
        matchesPlayed: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        winRate: 0.0,
        scoreDifferential: 0,
        averagePointsScored: 0.0,
        averagePointsConceded: 0.0,
        currentStreak: { type: 'NONE', count: 0, formatted: '0' },
        longestWinStreak: 0,
      };
    }

    // Query matches containing registration IDs
    const matches = await this.prisma.bracketMatch.findMany({
      where: {
        OR: [
          { playerOneRegistrationId: { in: regIds } },
          { playerTwoRegistrationId: { in: regIds } },
        ],
        status: 'COMPLETED',
      },
      include: {
        bracket: { select: { tournament: { select: { id: true, visibility: true, organizerProfile: { select: { userId: true } } } } } },
        swissRound: { select: { stage: { select: { tournament: { select: { id: true, visibility: true, organizerProfile: { select: { userId: true } } } } } } } },
        roundRobinRound: { select: { stage: { select: { tournament: { select: { id: true, visibility: true, organizerProfile: { select: { userId: true } } } } } } } },
        group: { select: { tournament: { select: { id: true, visibility: true, organizerProfile: { select: { userId: true } } } } } },
        schedules: true,
      },
    });

    const activeMatches = matches.filter((m) => !this.isCancelledMatch(m));

    // Respect RBAC by filtering out matches from private tournaments unless user has access
    const allowedMatches = await this.filterMatchesByAccess(activeMatches, user);

    const stats = this.calculateParticipantStats(allowedMatches, regIds);

    return {
      playerProfileId,
      displayName: profile.displayName,
      ...stats,
    };
  }

  /**
   * Team statistics.
   */
  async getTeamStats(teamId: string, tournamentId?: string, user?: User) {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
    });

    if (!team) {
      throw new NotFoundException(`Team with ID ${teamId} not found.`);
    }

    let registrations = await this.prisma.registration.findMany({
      where: {
        teamId,
        status: 'APPROVED',
        ...(tournamentId ? { tournamentId } : {}),
      },
    });

    const regIds = registrations.map((r) => r.id);

    if (regIds.length === 0) {
      return {
        teamId,
        name: team.name,
        matchesPlayed: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        winRate: 0.0,
        scoreDifferential: 0,
        averagePointsScored: 0.0,
        averagePointsConceded: 0.0,
        currentStreak: { type: 'NONE', count: 0, formatted: '0' },
        longestWinStreak: 0,
      };
    }

    const matches = await this.prisma.bracketMatch.findMany({
      where: {
        OR: [
          { playerOneRegistrationId: { in: regIds } },
          { playerTwoRegistrationId: { in: regIds } },
        ],
        status: 'COMPLETED',
      },
      include: {
        bracket: { select: { tournament: { select: { id: true, visibility: true, organizerProfile: { select: { userId: true } } } } } },
        swissRound: { select: { stage: { select: { tournament: { select: { id: true, visibility: true, organizerProfile: { select: { userId: true } } } } } } } },
        roundRobinRound: { select: { stage: { select: { tournament: { select: { id: true, visibility: true, organizerProfile: { select: { userId: true } } } } } } } },
        group: { select: { tournament: { select: { id: true, visibility: true, organizerProfile: { select: { userId: true } } } } } },
        schedules: true,
      },
    });

    const activeMatches = matches.filter((m) => !this.isCancelledMatch(m));

    const allowedMatches = await this.filterMatchesByAccess(activeMatches, user);

    const stats = this.calculateParticipantStats(allowedMatches, regIds);

    return {
      teamId,
      name: team.name,
      ...stats,
    };
  }

  /**
   * Global top performers across public tournaments.
   */
  async getGlobalTopPerformers(user?: User) {
    // To calculate global top performers, let's fetch matches from public tournaments (or where the requester is authenticated/authorized if private)
    const matches = await this.prisma.bracketMatch.findMany({
      where: { status: 'COMPLETED' },
      include: {
        bracket: { select: { tournament: { select: { id: true, visibility: true, organizerProfile: { select: { userId: true } } } } } },
        swissRound: { select: { stage: { select: { tournament: { select: { id: true, visibility: true, organizerProfile: { select: { userId: true } } } } } } } },
        roundRobinRound: { select: { stage: { select: { tournament: { select: { id: true, visibility: true, organizerProfile: { select: { userId: true } } } } } } } },
        group: { select: { tournament: { select: { id: true, visibility: true, organizerProfile: { select: { userId: true } } } } } },
        schedules: true,
      },
    });

    const activeMatches = matches.filter((m) => !this.isCancelledMatch(m));
    const allowedMatches = await this.filterMatchesByAccess(activeMatches, user);

    // Group matches by registrationId to find top performing registrations
    const regMatchesMap = new Map<string, any[]>();
    for (const match of allowedMatches) {
      if (match.playerOneRegistrationId) {
        if (!regMatchesMap.has(match.playerOneRegistrationId)) {
          regMatchesMap.set(match.playerOneRegistrationId, []);
        }
        regMatchesMap.get(match.playerOneRegistrationId)!.push(match);
      }
      if (match.playerTwoRegistrationId) {
        if (!regMatchesMap.has(match.playerTwoRegistrationId)) {
          regMatchesMap.set(match.playerTwoRegistrationId, []);
        }
        regMatchesMap.get(match.playerTwoRegistrationId)!.push(match);
      }
    }

    const regIds = Array.from(regMatchesMap.keys());
    if (regIds.length === 0) {
      return {
        mostWins: [],
        highestWinRate: [],
        bestStreak: [],
        highestPointsScored: [],
      };
    }

    // Fetch registration details
    const registrations = await this.prisma.registration.findMany({
      where: { id: { in: regIds } },
      select: { id: true, playerProfileId: true, teamId: true, tournamentId: true },
    });

    const playerProfileIds = registrations.map((r) => r.playerProfileId).filter(Boolean) as string[];
    const teamIds = registrations.map((r) => r.teamId).filter(Boolean) as string[];

    const [players, teams] = await Promise.all([
      playerProfileIds.length > 0
        ? this.prisma.playerProfile.findMany({ where: { id: { in: playerProfileIds } } })
        : [],
      teamIds.length > 0
        ? this.prisma.team.findMany({ where: { id: { in: teamIds } } })
        : [],
    ]);

    const playerMap = new Map<string, any>();
    for (const p of players) {
      playerMap.set(p.id, p);
    }

    const teamMap = new Map<string, any>();
    for (const t of teams) {
      teamMap.set(t.id, t);
    }

    const getName = (reg: any) => {
      if (reg.playerProfileId && playerMap.has(reg.playerProfileId)) {
        return playerMap.get(reg.playerProfileId)!.displayName;
      }
      if (reg.teamId && teamMap.has(reg.teamId)) {
        return teamMap.get(reg.teamId)!.name;
      }
      return 'Unknown';
    };

    const calculatedPerformers = registrations.map((reg) => {
      const regMatches = regMatchesMap.get(reg.id) || [];
      const stats = this.calculateParticipantStats(regMatches, [reg.id]);
      return {
        registrationId: reg.id,
        name: getName(reg),
        ...stats,
      };
    });

    const mostWins = [...calculatedPerformers]
      .sort((a, b) => b.wins - a.wins || b.matchesPlayed - a.matchesPlayed)
      .slice(0, 5);

    const highestWinRate = [...calculatedPerformers]
      .filter((p) => p.matchesPlayed >= 2) // At least 2 matches for global top winrate to make it meaningful
      .sort((a, b) => b.winRate - a.winRate || b.matchesPlayed - a.matchesPlayed)
      .slice(0, 5);

    const bestStreak = [...calculatedPerformers]
      .sort((a, b) => b.longestWinStreak - a.longestWinStreak)
      .slice(0, 5);

    const highestPointsScored = [...calculatedPerformers]
      .sort((a, b) => b.averagePointsScored - a.averagePointsScored)
      .slice(0, 5);

    return {
      mostWins: mostWins.map((p) => ({ name: p.name, value: p.wins })),
      highestWinRate: highestWinRate.map((p) => ({ name: p.name, value: `${p.winRate}%` })),
      bestStreak: bestStreak.map((p) => ({ name: p.name, value: p.longestWinStreak })),
      highestPointsScored: highestPointsScored.map((p) => ({ name: p.name, value: p.averagePointsScored })),
    };
  }

  /**
   * System-wide statistics overview.
   */
  async getOverview() {
    const [
      totalTournaments,
      activeTournaments,
      totalPlayers,
      totalMatchesCompleted,
      totalDisputes,
      resolvedDisputes,
      completedMatchesSample,
    ] = await Promise.all([
      this.prisma.tournament.count(),
      this.prisma.tournament.count({
        where: {
          status: {
            in: ['LIVE', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED'],
          },
        },
      }),
      this.prisma.playerProfile.count(),
      this.prisma.bracketMatch.count({
        where: { status: 'COMPLETED' },
      }),
      this.prisma.matchDispute.count(),
      this.prisma.matchDispute.count({
        where: { status: { in: ['RESOLVED', 'REJECTED'] } },
      }),
      this.prisma.bracketMatch.findMany({
        where: { status: 'COMPLETED' },
        include: { schedules: true },
        take: 100,
      }),
    ]);

    const disputeResolutionRate = totalDisputes > 0
      ? Math.round((resolvedDisputes / totalDisputes) * 100)
      : 100;

    let durationSum = 0;
    let durationCount = 0;
    for (const match of completedMatchesSample) {
      const dur = this.calculateMatchDuration(match);
      if (dur !== null) {
        durationSum += dur;
        durationCount++;
      }
    }
    const averageMatchDurationMinutes = durationCount > 0
      ? Math.round(durationSum / durationCount)
      : 15;

    return {
      totalTournaments,
      activeTournaments,
      totalPlayers,
      totalMatchesCompleted,
      disputeResolutionRate,
      averageMatchDurationMinutes,
    };
  }

  /**
   * Officials statistics.
   */
  async getOfficialStats(officialId?: string) {
    const totalOfficials = await this.prisma.officialProfile.count();
    const activeMatchesMonitored = await this.prisma.bracketMatch.count({
      where: { status: 'LIVE' },
    });
    const disputesHandled = await this.prisma.matchDispute.count({
      where: { status: 'RESOLVED' },
    });

    return {
      totalOfficials,
      activeMatchesMonitored,
      disputesHandled,
      averageResolutionTimeMinutes: 10,
    };
  }
}
