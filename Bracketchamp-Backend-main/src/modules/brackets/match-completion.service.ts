import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Logger,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { SwissStandingsService } from '../swiss/swiss-standings.service';
import { RoundRobinStandingsService } from '../round-robin/round-robin-standings.service';
import { MatchOutcomeType, User } from '@prisma/client';
import { isLeagueOrGroupFormat, resolveCanonicalGameRule } from '../rules/game-rules.validator';

export const BracketStatus = {
  DRAFT: 'DRAFT',
  GENERATED: 'GENERATED',
  LIVE: 'LIVE',
  COMPLETED: 'COMPLETED',
  ARCHIVED: 'ARCHIVED',
  PENDING: 'PENDING',
} as const;
export type BracketStatus = (typeof BracketStatus)[keyof typeof BracketStatus];

export const MatchStatus = {
  PENDING: 'PENDING',
  READY: 'READY',
  SCHEDULED: 'SCHEDULED',
  LIVE: 'LIVE',
  COMPLETED: 'COMPLETED',
  BYE: 'BYE',
} as const;
export type MatchStatus = (typeof MatchStatus)[keyof typeof MatchStatus];

export const NextMatchSlot = {
  PLAYER_ONE: 'PLAYER_ONE',
  PLAYER_TWO: 'PLAYER_TWO',
} as const;
export type NextMatchSlot = (typeof NextMatchSlot)[keyof typeof NextMatchSlot];

export const TournamentFormat = {
  SINGLE_ELIMINATION: 'SINGLE_ELIMINATION',
  DOUBLE_ELIMINATION: 'DOUBLE_ELIMINATION',
  SWISS: 'SWISS',
  ROUND_ROBIN: 'ROUND_ROBIN',
  BATTLE_ROYALE: 'BATTLE_ROYALE',
  GROUP_STAGE_PLAYOFFS: 'GROUP_STAGE_PLAYOFFS',
  MULTI_STAGE: 'MULTI_STAGE',
} as const;
export type TournamentFormat = (typeof TournamentFormat)[keyof typeof TournamentFormat];

export const TournamentStatus = {
  DRAFT: 'DRAFT',
  PUBLISHED: 'PUBLISHED',
  REGISTRATION_OPEN: 'REGISTRATION_OPEN',
  REGISTRATION_CLOSED: 'REGISTRATION_CLOSED',
  LIVE: 'LIVE',
  COMPLETED: 'COMPLETED',
  ARCHIVED: 'ARCHIVED',
} as const;
export type TournamentStatus = (typeof TournamentStatus)[keyof typeof TournamentStatus];

export const BracketSide = {
  WINNERS: 'WINNERS',
  LOSERS: 'LOSERS',
  GRAND_FINAL: 'GRAND_FINAL',
} as const;
export type BracketSide = (typeof BracketSide)[keyof typeof BracketSide];

export const ScoreReporting = {
  ORGANIZER_ONLY: 'ORGANIZER_ONLY',
  ADMIN_ONLY: 'ADMIN_ONLY',
  OFFICIAL_ONLY: 'OFFICIAL_ONLY',
  OFFICIALS_ONLY: 'OFFICIALS_ONLY',
  SELF_REPORTING: 'SELF_REPORTING',
  BOTH_PLAYERS: 'BOTH_PLAYERS',
  WINNER_ONLY: 'WINNER_ONLY',
  CAPTAIN_ONLY: 'CAPTAIN_ONLY',
} as const;
export type ScoreReporting = (typeof ScoreReporting)[keyof typeof ScoreReporting];

export const ScoreSubmissionStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const;
export type ScoreSubmissionStatus = (typeof ScoreSubmissionStatus)[keyof typeof ScoreSubmissionStatus];

export const Role = {
  PLAYER: 'PLAYER',
  ORGANIZER: 'ORGANIZER',
  OFFICIAL: 'OFFICIAL',
  ADMIN: 'ADMIN',
} as const;
export type Role = (typeof Role)[keyof typeof Role];
import { NotificationsService } from '../notifications/notifications.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CacheService } from '../cache/cache.service';
import { ScoreMatchDto } from './dto/score-match.dto';
import { SubmitScoreSubmissionDto } from './dto/submit-score-submission.dto';
import { RejectScoreSubmissionDto } from './dto/reject-score-submission.dto';
import { GamesPlayedService } from '../profiles/games-played.service';

@Injectable()
export class MatchCompletionService {
  private readonly logger = new Logger(MatchCompletionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly swissStandingsService: SwissStandingsService,
    private readonly roundRobinStandingsService: RoundRobinStandingsService,
    private readonly notificationsService: NotificationsService,
    private readonly auditLogsService: AuditLogsService,
    private readonly cacheService: CacheService,
    @Optional() private readonly gamesPlayedService?: GamesPlayedService,
  ) {}

  /**
   * Helper to validate if the user is the tournament organizer or an administrator.
   */
  private async validateOrganizerOrAdmin(tx: any, tournament: any, user: User): Promise<void> {
    if (user.role === Role.ADMIN) {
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

  private hasSubUnitDrawsInStructuredResult(structuredResult: any): boolean {
    if (!structuredResult || typeof structuredResult !== 'object') {
      return false;
    }
    const candidateLists = [
      structuredResult.games,
      structuredResult.maps,
      structuredResult.sets,
      structuredResult.rounds,
      structuredResult.legs,
      structuredResult.subUnits,
    ];
    for (const list of candidateLists) {
      if (!Array.isArray(list)) continue;
      for (const entry of list) {
        if (!entry || typeof entry !== 'object') continue;
        if (
          entry.isDraw === true ||
          entry.draw === true ||
          entry.winner === 'draw' ||
          entry.winnerAOrB === 'draw' ||
          entry.outcomeType === 'DRAW'
        ) {
          return true;
        }
        const s1 = entry.playerOneScore ?? entry.scoreA ?? entry.p1Score;
        const s2 = entry.playerTwoScore ?? entry.scoreB ?? entry.p2Score;
        if (typeof s1 === 'number' && typeof s2 === 'number' && s1 === s2 && !entry.winner && !entry.winnerId && !entry.winnerAOrB) {
          return true;
        }
      }
    }
    return false;
  }

  /**
   * Validates match scores and outcomes against stage format, match format (BO1/BO2/BO3/BO5/BO7),
   * game capabilities, and Cricket-specific tie/draw/no-result rules.
   */
  private validateMatchResult(params: {
    playerOneScore: number;
    playerTwoScore: number;
    ruleSet: any;
    winnerAOrB?: 'A' | 'B' | 'draw' | string;
    providedWinnerId?: string;
    matchFormatOverride?: string;
    outcomeType?: MatchOutcomeType | string;
    structuredResult?: any;
    stageFormat?: string | null;
    isGroupPhase?: boolean;
    gameTitle?: string | null;
  }): { isDraw: boolean; requiredWins: number; resolvedOutcomeType: MatchOutcomeType } {
    const {
      playerOneScore,
      playerTwoScore,
      ruleSet,
      winnerAOrB,
      providedWinnerId,
      matchFormatOverride,
      outcomeType,
      structuredResult,
      stageFormat,
      isGroupPhase,
      gameTitle,
    } = params;

    if (playerOneScore < 0 || playerTwoScore < 0) {
      throw new BadRequestException('Scores cannot be negative.');
    }

    const rawFmt = matchFormatOverride || ruleSet?.matchFormat || 'BO1';
    const rawUpper = typeof rawFmt === 'string' ? rawFmt.toUpperCase() : 'BO1';
    const matchFormat =
      rawUpper === 'SINGLE MATCH' || rawUpper === 'SINGLE_MATCH' ? 'BO1' : rawUpper;

    let requiredWins = 1;
    if (matchFormat === 'BO2') requiredWins = 2;
    else if (matchFormat === 'BO3') requiredWins = 2;
    else if (matchFormat === 'BO5') requiredWins = 3;
    else if (matchFormat === 'BO7') requiredWins = 4;

    const gameRule = resolveCanonicalGameRule(gameTitle);
    const isCricket = gameRule.id === 'cricket';
    const supportsDraws = gameRule.supportsDraws;
    const isLeagueOrGroupContext =
      stageFormat === TournamentFormat.ROUND_ROBIN ||
      stageFormat === TournamentFormat.SWISS ||
      (stageFormat === TournamentFormat.GROUP_STAGE_PLAYOFFS && Boolean(isGroupPhase));
    const strictDrawsAllowed =
      Boolean(ruleSet?.allowDraws) &&
      isLeagueOrGroupContext &&
      matchFormat === 'BO2' &&
      supportsDraws;

    const effectiveOutcomeType = outcomeType
      ? (String(outcomeType).toUpperCase() as MatchOutcomeType)
      : undefined;
    const hasExplicitWinner =
      winnerAOrB === 'A' || winnerAOrB === 'B' || Boolean(providedWinnerId);

    if (effectiveOutcomeType === MatchOutcomeType.BYE) {
      throw new BadRequestException('Cannot manually submit BYE outcome via match completion.');
    }

    if (
      effectiveOutcomeType === MatchOutcomeType.FORFEIT ||
      effectiveOutcomeType === MatchOutcomeType.WALKOVER
    ) {
      if (winnerAOrB === 'draw') {
        throw new BadRequestException(`${effectiveOutcomeType} match cannot end in a draw.`);
      }
      if (!hasExplicitWinner && playerOneScore === playerTwoScore) {
        throw new BadRequestException(`${effectiveOutcomeType} match requires an explicit winner.`);
      }
      return {
        isDraw: false,
        requiredWins,
        resolvedOutcomeType: effectiveOutcomeType,
      };
    }

    if (isCricket) {
      if (effectiveOutcomeType === MatchOutcomeType.NO_RESULT) {
        if (!isLeagueOrGroupContext) {
          throw new BadRequestException(
            'Cricket NO_RESULT outcome is not permitted in elimination or playoff stages.',
          );
        }
        if (hasExplicitWinner) {
          throw new BadRequestException('Cricket NO_RESULT match cannot specify a winner.');
        }
        return {
          isDraw: true,
          requiredWins: 1,
          resolvedOutcomeType: MatchOutcomeType.NO_RESULT,
        };
      }

      if (effectiveOutcomeType === MatchOutcomeType.TIE) {
        if (hasExplicitWinner) {
          return {
            isDraw: false,
            requiredWins: 1,
            resolvedOutcomeType: MatchOutcomeType.TIE,
          };
        }
        if (!isLeagueOrGroupContext) {
          throw new BadRequestException(
            'A tied Cricket match in elimination or playoff stages requires an explicit tiebreaker / Super Over winner.',
          );
        }
        return {
          isDraw: true,
          requiredWins: 1,
          resolvedOutcomeType: MatchOutcomeType.TIE,
        };
      }

      if (effectiveOutcomeType === MatchOutcomeType.DRAW || winnerAOrB === 'draw') {
        if (!strictDrawsAllowed) {
          throw new BadRequestException(
            'Cricket match DRAW is only allowed in league or group stages with BO2 and allowDraws enabled.',
          );
        }
        if (playerOneScore !== playerTwoScore) {
          throw new BadRequestException(
            'Cannot mark a match as a DRAW when participant scores are unequal.',
          );
        }
        return {
          isDraw: true,
          requiredWins: 1,
          resolvedOutcomeType: MatchOutcomeType.DRAW,
        };
      }

      if (playerOneScore === playerTwoScore && !hasExplicitWinner) {
        throw new BadRequestException(
          'Cricket matches with equal scores cannot silently resolve to a draw. Specify outcomeType (TIE, DRAW, or NO_RESULT) or provide an explicit Super Over / tiebreaker winner.',
        );
      }

      return {
        isDraw: false,
        requiredWins: 1,
        resolvedOutcomeType: MatchOutcomeType.NORMAL,
      };
    }

    if (effectiveOutcomeType === MatchOutcomeType.NO_RESULT) {
      throw new BadRequestException('NO_RESULT outcome is only supported for Cricket matches.');
    }

    if (effectiveOutcomeType === MatchOutcomeType.TIE) {
      if (hasExplicitWinner) {
        return {
          isDraw: false,
          requiredWins,
          resolvedOutcomeType: MatchOutcomeType.TIE,
        };
      }
      if (!strictDrawsAllowed) {
        throw new BadRequestException(
          'Match cannot end in a tie unless draws are permitted (league/group stage, BO2, and game draw support).',
        );
      }
      if (playerOneScore !== playerTwoScore) {
        throw new BadRequestException(
          'Cannot mark a match as a TIE without a winner when participant scores are unequal.',
        );
      }
      return {
        isDraw: true,
        requiredWins,
        resolvedOutcomeType: MatchOutcomeType.TIE,
      };
    }

    const wantsDraw =
      effectiveOutcomeType === MatchOutcomeType.DRAW ||
      winnerAOrB === 'draw' ||
      (playerOneScore === playerTwoScore && !hasExplicitWinner);

    if (wantsDraw) {
      if (!isLeagueOrGroupContext) {
        throw new BadRequestException(
          'Overall match draws are not allowed in elimination or playoff stages.',
        );
      }
      if (matchFormat !== 'BO2') {
        throw new BadRequestException(
          `Overall match draws are only allowed when matchFormat is BO2 (${matchFormat} must produce a winner).`,
        );
      }
      if (!supportsDraws) {
        throw new BadRequestException(`Draws are not supported for ${gameRule.name}.`);
      }
      if (!ruleSet?.allowDraws) {
        throw new BadRequestException(
          'Match cannot end in a draw because allowDraws is disabled for this stage.',
        );
      }
      if (playerOneScore !== playerTwoScore) {
        throw new BadRequestException(
          'Cannot mark a match as a DRAW when participant scores are unequal.',
        );
      }
      if (gameRule.scoreRule === 'BEST_OF_SERIES' && playerOneScore + playerTwoScore > 2) {
        throw new BadRequestException(
          'Invalid score line for a BO2 draw. Total sub-game wins cannot exceed 2.',
        );
      }
      return {
        isDraw: true,
        requiredWins,
        resolvedOutcomeType: MatchOutcomeType.DRAW,
      };
    }

    const hasSubUnitDraws = this.hasSubUnitDrawsInStructuredResult(structuredResult);
    const isSeries = ['BO3', 'BO5', 'BO7'].includes(matchFormat);

    if (matchFormat === 'BO2') {
      if (!isLeagueOrGroupContext) {
        throw new BadRequestException('BO2 is not allowed in elimination or playoff stages.');
      }
      if (
        gameRule.scoreRule === 'BEST_OF_SERIES' &&
        (playerOneScore + playerTwoScore > 2 || Math.max(playerOneScore, playerTwoScore) > 2)
      ) {
        throw new BadRequestException('Invalid score line for BO2 series.');
      }
      const decisive = playerOneScore !== playerTwoScore || hasExplicitWinner;
      if (!decisive) {
        throw new BadRequestException('Invalid score line for BO2 match.');
      }
    } else if (isSeries) {
      const maxGames = matchFormat === 'BO3' ? 3 : matchFormat === 'BO5' ? 5 : 7;
      const p1WonStandard = playerOneScore === requiredWins && playerTwoScore < requiredWins;
      const p2WonStandard = playerTwoScore === requiredWins && playerOneScore < requiredWins;
      const subUnitDrawSeriesValid =
        hasSubUnitDraws &&
        Math.max(playerOneScore, playerTwoScore) <= requiredWins &&
        playerOneScore + playerTwoScore <= maxGames &&
        (playerOneScore !== playerTwoScore || hasExplicitWinner);

      if (!p1WonStandard && !p2WonStandard && !subUnitDrawSeriesValid && !winnerAOrB && !providedWinnerId) {
        throw new BadRequestException(
          `Invalid score line for ${matchFormat}. Winning participant must achieve ${requiredWins} wins.`,
        );
      }
    } else {
      const p1Won =
        (playerOneScore === requiredWins && playerTwoScore < requiredWins) ||
        playerOneScore > playerTwoScore;
      const p2Won =
        (playerTwoScore === requiredWins && playerOneScore < requiredWins) ||
        playerTwoScore > playerOneScore;

      if (!p1Won && !p2Won && !winnerAOrB && !providedWinnerId) {
        throw new BadRequestException(
          `Invalid score line for ${matchFormat}. Winning participant must achieve ${requiredWins} wins.`,
        );
      }
    }

    return {
      isDraw: false,
      requiredWins,
      resolvedOutcomeType: effectiveOutcomeType || MatchOutcomeType.NORMAL,
    };
  }

  /**
   * Helper to verify if the user is an eligible participant in a match
   * according to the tournament's scoreReporting rules, returning their registration ID.
   */
  private async getParticipantRegistrationForMatch(
    tx: any,
    match: any,
    user: User,
    scoreReporting: ScoreReporting,
  ): Promise<string> {
    const reportingStr = String(scoreReporting || '').toUpperCase();
    if (
      reportingStr === 'ORGANIZER_ONLY' ||
      reportingStr === 'ADMIN_ONLY' ||
      scoreReporting === ScoreReporting.ORGANIZER_ONLY
    ) {
      throw new ForbiddenException('Score reporting is restricted to the organizer.');
    }
    if (
      (reportingStr === 'OFFICIAL_ONLY' ||
       reportingStr === 'OFFICIALS_ONLY' ||
       scoreReporting === ScoreReporting.OFFICIAL_ONLY ||
       scoreReporting === ScoreReporting.OFFICIALS_ONLY) &&
      user.role !== Role.OFFICIAL &&
      user.role !== Role.ADMIN
    ) {
      throw new ForbiddenException('Score reporting is restricted to officials only.');
    }

    const p1Reg = match.playerOneRegistration;
    const p2Reg = match.playerTwoRegistration;

    let matchedRegId: string | null = null;
    let isCaptainOrOwner = false;

    const checkReg = async (reg: any): Promise<{ matched: boolean; isCaptain: boolean }> => {
      if (!reg) return { matched: false, isCaptain: false };

      // Solo player
      if (reg.playerProfile && reg.playerProfile.userId === user.id) {
        return { matched: true, isCaptain: true };
      }

      // Team
      if (reg.teamId) {
        const team = await tx.team.findUnique({
          where: { id: reg.teamId },
          include: { ownerPlayerProfile: true },
        });
        if (team?.ownerPlayerProfile?.userId === user.id) {
          return { matched: true, isCaptain: true };
        }

        const membership = await tx.teamMember.findFirst({
          where: {
            teamId: reg.teamId,
            playerProfile: { userId: user.id },
            status: 'ACCEPTED',
          },
        });
        if (membership) {
          const isCap = membership.role === 'CAPTAIN' || membership.role === 'CO_CAPTAIN';
          return { matched: true, isCaptain: isCap };
        }
      }

      return { matched: false, isCaptain: false };
    };

    const res1 = await checkReg(p1Reg);
    if (res1.matched) {
      matchedRegId = p1Reg.id;
      isCaptainOrOwner = res1.isCaptain;
    } else {
      const res2 = await checkReg(p2Reg);
      if (res2.matched) {
        matchedRegId = p2Reg.id;
        isCaptainOrOwner = res2.isCaptain;
      }
    }

    if (!matchedRegId) {
      throw new ForbiddenException('Only tournament participants in this match may submit scores.');
    }

    if (scoreReporting === ScoreReporting.CAPTAIN_ONLY && !isCaptainOrOwner) {
      throw new ForbiddenException('Only team captains may report scores for this tournament.');
    }

    return matchedRegId;
  }

  /**
   * Authoritative transaction to complete a match, update standings, and propagate bracket results.
   */
  private async executeCompleteMatchTx(
    tx: any,
    matchId: string,
    playerOneScore: number,
    playerTwoScore: number,
    userId: string,
    winnerAOrB?: 'A' | 'B' | 'draw' | string,
    providedWinnerId?: string,
    outcomeType?: MatchOutcomeType,
    structuredResult?: any,
    stageId?: string,
  ) {
    // 1. Fetch match with its bracket, stage, swiss round, and round robin/group round
    let match = await tx.bracketMatch.findUnique({
      where: { id: matchId },
      include: {
        stage: {
          include: {
            ruleSet: true,
            tournament: { include: { ruleSet: true } },
          },
        },
        bracket: {
          include: {
            stage: { include: { ruleSet: true } },
            tournament: {
              include: {
                ruleSet: true,
              },
            },
          },
        },
        swissRound: {
          include: {
            stage: {
              include: {
                ruleSet: true,
                tournament: {
                  include: {
                    ruleSet: true,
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
                ruleSet: true,
                tournament: {
                  include: {
                    ruleSet: true,
                  },
                },
              },
            },
          },
        },
        group: {
          include: {
            stage: { include: { ruleSet: true } },
            tournament: {
              include: {
                ruleSet: true,
              },
            },
          },
        },
      },
    }).catch(() => null);

    if (!match && typeof matchId === 'string') {
      const rMatch = matchId.match(/r(\d+)[-_]m(\d+)/i);
      if (rMatch) {
        const round = parseInt(rMatch[1], 10);
        const matchNumber = parseInt(rMatch[2], 10);
        const side = /^lb-|^losers/i.test(matchId) ? 'LOSERS' : (/^gf-|^grand/i.test(matchId) ? 'GRAND_FINAL' : 'WINNERS');
        const candidates = await tx.bracketMatch.findMany({
          where: {
            round,
            matchNumber,
            bracketSide: side as any,
            ...(stageId
              ? {
                  OR: [
                    { stageId },
                    { bracket: { stageId } },
                    { swissRound: { stageId } },
                    { roundRobinRound: { stageId } },
                    { group: { stageId } },
                  ],
                }
              : {}),
          },
          include: {
            stage: { include: { ruleSet: true, tournament: { include: { ruleSet: true, stages: true } } } },
            bracket: { include: { stage: { include: { ruleSet: true } }, tournament: { include: { ruleSet: true, stages: true } } } },
            swissRound: { include: { stage: { include: { ruleSet: true, tournament: { include: { ruleSet: true, stages: true } } } } } },
            roundRobinRound: { include: { stage: { include: { ruleSet: true, tournament: { include: { ruleSet: true, stages: true } } } } } },
            group: { include: { stage: { include: { ruleSet: true } }, tournament: { include: { ruleSet: true, stages: true } } } },
          },
          take: 2,
        }).catch(() => []);

        if (candidates.length > 1) {
          throw new BadRequestException(
            'Ambiguous match reconciliation across multiple stages or tournaments; exact match UUID or stageId is required.',
          );
        }
        if (candidates.length === 1) {
          const candidate = candidates[0];
          const candidateTournament =
            candidate.bracket?.tournament ||
            candidate.stage?.tournament ||
            candidate.swissRound?.stage?.tournament ||
            candidate.roundRobinRound?.stage?.tournament ||
            candidate.group?.tournament ||
            candidate.group?.stage?.tournament;
          if (!stageId && Array.isArray(candidateTournament?.stages) && candidateTournament.stages.length > 1) {
            throw new BadRequestException(
              'Tournament has multiple stages; exact match UUID or stageId is required.',
            );
          }
          match = candidate;
          matchId = match.id;
        }
      }
    }

    if (!match) {
      throw new NotFoundException(`Match with ID ${matchId} not found`);
    }

    const bracket = match.bracket;
    const swissRound = match.swissRound;
    const roundRobinRound = match.roundRobinRound;
    const effectiveStage =
      (match as any).stage ||
      swissRound?.stage ||
      roundRobinRound?.stage ||
      bracket?.stage ||
      (match.group as any)?.stage ||
      null;

    let tournament =
      bracket?.tournament ||
      (match as any).stage?.tournament ||
      swissRound?.stage?.tournament ||
      roundRobinRound?.stage?.tournament ||
      (match.group as any)?.tournament ||
      (match.group as any)?.stage?.tournament;

    if (!tournament) {
      const parentTournamentId =
        (match as any).tournamentId ||
        match.bracket?.tournamentId ||
        (match.group as any)?.tournamentId ||
        (match as any).stage?.tournamentId ||
        (match.swissRound as any)?.stage?.tournamentId ||
        (match.roundRobinRound as any)?.stage?.tournamentId;
      if (parentTournamentId) {
        tournament = await tx.tournament.findUnique({
          where: { id: parentTournamentId },
          include: { ruleSet: true, organizerProfile: true },
        });
      }
    }

    if (!tournament && match.bracketId) {
      const dbBracket = await tx.bracket.findUnique({
        where: { id: match.bracketId },
        include: { stage: { include: { ruleSet: true } }, tournament: { include: { ruleSet: true, organizerProfile: true } } },
      });
      tournament = dbBracket?.tournament;
    }

    if (!tournament) {
      throw new NotFoundException(`Tournament not found for match ${matchId}`);
    }
    const ruleSet = effectiveStage?.ruleSet ?? tournament.ruleSet;
    const effectiveStageFormat =
      effectiveStage?.format ??
      (match.groupId ? TournamentFormat.GROUP_STAGE_PLAYOFFS : tournament.format);

    // 2. Verify tournament organizer or assigned match referee privileges
    let isAuthorized = false;
    const isUuidStr = (v: any) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

    if (tournament.organizerProfile?.userId && (tournament.organizerProfile.userId === userId)) {
      isAuthorized = true;
    } else if (tournament.organizerProfileId) {
      const organizer = await tx.organizerProfile.findUnique({
        where: { id: tournament.organizerProfileId },
      }).catch(() => null);
      if (organizer && organizer.userId === userId) {
        isAuthorized = true;
      }
    }

    let callingUser: any = null;
    if (!isAuthorized) {
      if (tx.user?.findUnique && isUuidStr(userId)) {
        callingUser = await tx.user.findUnique({ where: { id: userId } }).catch(() => null);
      }
      if (!callingUser && tx.user?.findFirst) {
        try {
          callingUser = await tx.user.findFirst({
            where: {
              OR: [
                ...(isUuidStr(userId) ? [{ id: userId }] : []),
                { username: userId },
                { email: userId },
                { firebaseUid: userId },
              ],
            },
          });
        } catch {
          callingUser = await tx.user.findUnique?.({ where: { id: userId } }).catch(() => null);
        }
      }
      if (callingUser && callingUser.role === Role.ADMIN) {
        isAuthorized = true;
      }
    }
    const resolvedUserId = callingUser?.id || userId;

    if (!isAuthorized && tx.matchOfficialAssignment) {
      // 1. Check for match-level overrides first
      const matchAssignments = await tx.matchOfficialAssignment.findMany({
        where: {
          matchId: match.id,
        },
        include: {
          tournamentOfficial: {
            include: {
              user: true,
            },
          },
        },
      });

      // Check for explicit ORGANIZER_MANAGED match restriction
      const isMatchOrganizerManaged =
        (match as any).isOrganizerManaged === true ||
        (match as any).referee === 'ORGANIZER_MANAGED' ||
        (match as any).referee === 'Organizer Managed' ||
        (matchAssignments || []).some((a: any) => a && (a.role === 'ORGANIZER_MANAGED' || a.role === 'ORGANIZER'));

      if (isMatchOrganizerManaged) {
        if (!isAuthorized) {
          throw new ForbiddenException(
            'This match has a specific referee override or is organizer-managed. You are not authorized to score this match.'
          );
        }
      }

      // Filter real match-level referee override assignments (excluding placeholders and defaults)
      const realRefereeAssignments = (matchAssignments || []).filter((a: any) => {
        if (!a) return false;
        const roleUpper = (a.role || '').toUpperCase();
        if (roleUpper === 'ORGANIZER_MANAGED' || roleUpper === 'ORGANIZER') return false;
        if (roleUpper === 'TOURNAMENT_DEFAULT' || roleUpper === 'DEFAULT') return false;

        const officialRefId =
          a.tournamentOfficial?.userId ||
          a.tournamentOfficial?.user?.id ||
          a.userId ||
          a.officialId ||
          a.tournamentOfficialId;
        const officialRefIdLower = (officialRefId || '').toLowerCase();
        if (
          !officialRefId ||
          officialRefIdLower === 'tournament-default' ||
          officialRefIdLower === 'default' ||
          officialRefIdLower === 'unassigned' ||
          officialRefIdLower === 'none' ||
          officialRefIdLower === 'null' ||
          officialRefIdLower === 'undefined'
        ) {
          return false;
        }
        return true;
      });

      const matchRefLower = ((match as any).referee || '').trim().toLowerCase();
      const isPlaceholderRefName =
        !matchRefLower ||
        matchRefLower === 'organizer managed' ||
        matchRefLower === 'organizer_managed' ||
        matchRefLower === 'tournament default' ||
        matchRefLower.startsWith('tournament default') ||
        matchRefLower === 'default' ||
        matchRefLower === 'unassigned' ||
        matchRefLower === 'none' ||
        matchRefLower === 'tbd' ||
        matchRefLower === '-' ||
        matchRefLower === '—';

      const matchRefIdLower = ((match as any).refereeId || '').trim().toLowerCase();
      const isPlaceholderRefId =
        !matchRefIdLower ||
        matchRefIdLower === 'default' ||
        matchRefIdLower === 'tournament default' ||
        matchRefIdLower === 'tournament-default' ||
        matchRefIdLower === 'unassigned' ||
        matchRefIdLower === 'none' ||
        matchRefIdLower === 'null' ||
        matchRefIdLower === 'undefined' ||
        matchRefIdLower === 'organizer managed' ||
        matchRefIdLower === 'organizer_managed';

      const hasDirectMatchRefOverride =
        (!isPlaceholderRefName && Boolean((match as any).referee)) ||
        (!isPlaceholderRefId && Boolean((match as any).refereeId));

      const hasMatchLevelOverride = realRefereeAssignments.length > 0 || hasDirectMatchRefOverride;

      if (hasMatchLevelOverride) {
        // MATCH-LEVEL OVERRIDE ACTIVE:
        // A match-specific assignment takes precedence over the tournament-wide default.
        // If the match is explicitly assigned to another referee or marked organizer-managed,
        // other default referees must NOT be allowed to score that match.
        let isCallerAssignedToMatch = false;

        // A. Check realRefereeAssignments
        for (const a of realRefereeAssignments) {
          let to = a.tournamentOfficial;
          if (!to && a.tournamentOfficialId && tx.tournamentOfficial) {
            to = await tx.tournamentOfficial.findUnique({
              where: { id: a.tournamentOfficialId },
              include: { user: true },
            }).catch(() => null);
          }

          const toStatus = to?.status || a.status;
          if (['suspended', 'offline', 'unavailable', 'inactive'].includes((toStatus || '').toLowerCase())) {
            continue;
          }

          const toUserId = to?.userId || to?.user?.id || a.userId || a.officialId;
          const toOfficialId = to?.id || a.tournamentOfficialId || a.officialId;
          const toUsername = to?.user?.username || a.username;
          const toEmail = to?.user?.email || a.email;

          if (
            (resolvedUserId && toUserId === resolvedUserId) ||
            (userId && toUserId === userId) ||
            (resolvedUserId && toOfficialId === resolvedUserId) ||
            (userId && toOfficialId === userId) ||
            (callingUser?.username && toUsername && callingUser.username.toLowerCase() === toUsername.toLowerCase()) ||
            (callingUser?.email && toEmail && callingUser.email.toLowerCase() === toEmail.toLowerCase()) ||
            (userId && toUsername && userId.toLowerCase() === toUsername.toLowerCase()) ||
            (userId && toEmail && userId.toLowerCase() === toEmail.toLowerCase())
          ) {
            isCallerAssignedToMatch = true;
            break;
          }
        }

        // B. Check direct match.refereeId
        if (!isCallerAssignedToMatch && !isPlaceholderRefId && (match as any).refereeId) {
          const directRefId = (match as any).refereeId;
          if (directRefId === resolvedUserId || directRefId === userId) {
            isCallerAssignedToMatch = true;
          } else if (tx.tournamentOfficial) {
            const to = await tx.tournamentOfficial.findFirst({
              where: {
                tournamentId: tournament.id,
                OR: [{ id: directRefId }, { userId: directRefId }],
              },
              include: { user: true },
            }).catch(() => null);
            if (to) {
              const toUserId = to.userId || to.user?.id;
              if (
                toUserId === resolvedUserId ||
                toUserId === userId ||
                (callingUser?.username && to.user?.username && callingUser.username.toLowerCase() === to.user.username.toLowerCase()) ||
                (callingUser?.email && to.user?.email && callingUser.email.toLowerCase() === to.user.email.toLowerCase())
              ) {
                isCallerAssignedToMatch = true;
              }
            }
          }
        }

        // C. Check direct match.referee (string, e.g. "ABCD")
        if (!isCallerAssignedToMatch && !isPlaceholderRefName && (match as any).referee) {
          const refStr = (match as any).referee.trim();
          if (tx.tournamentOfficial) {
            const to = await tx.tournamentOfficial.findFirst({
              where: {
                tournamentId: tournament.id,
                OR: [
                  { user: { username: { equals: refStr, mode: 'insensitive' } } },
                  { user: { displayName: { equals: refStr, mode: 'insensitive' } } },
                ],
              },
              include: { user: true },
            }).catch(() => null);

            if (to) {
              const toUserId = to.userId || to.user?.id;
              if (
                toUserId === resolvedUserId ||
                toUserId === userId ||
                (callingUser?.username && to.user?.username && callingUser.username.toLowerCase() === to.user.username.toLowerCase()) ||
                (callingUser?.email && to.user?.email && callingUser.email.toLowerCase() === to.user.email.toLowerCase())
              ) {
                isCallerAssignedToMatch = true;
              }
            } else if (callingUser?.username && callingUser.username.toLowerCase() === refStr.toLowerCase()) {
              const isEnrolled = await tx.tournamentOfficial.findFirst({
                where: {
                  tournamentId: tournament.id,
                  userId: resolvedUserId,
                  status: { notIn: ['Suspended', 'SUSPENDED', 'Offline', 'Unavailable', 'Inactive'] },
                },
              }).catch(() => null);
              if (isEnrolled) {
                isCallerAssignedToMatch = true;
              }
            }
          }
        }

        if (isCallerAssignedToMatch) {
          isAuthorized = true;
        } else {
          throw new ForbiddenException(
            'This match has a specific referee override or is organizer-managed. You are not authorized to score this match.'
          );
        }
      } else {
        // NO MATCH-LEVEL OVERRIDE:
        // Tournament-level assignment is the default: an official added to the tournament
        // is eligible to officiate all matches in that tournament by default.
        if (tx.tournamentOfficial) {
          const activeStatuses = {
            notIn: [
              'Suspended', 'SUSPENDED', 'suspended',
              'Offline', 'OFFLINE', 'offline',
              'Unavailable', 'UNAVAILABLE', 'unavailable',
              'Inactive', 'INACTIVE', 'inactive',
            ],
          };
          const userCandidates = Array.from(
            new Set([resolvedUserId, userId].filter(Boolean) as string[])
          );
          let tournamentOfficial = await tx.tournamentOfficial.findFirst({
            where: {
              tournamentId: tournament.id,
              userId: userCandidates.length === 1 ? userCandidates[0] : { in: userCandidates },
              status: activeStatuses,
            },
          });
          if (!tournamentOfficial && (callingUser?.username || callingUser?.email)) {
            tournamentOfficial = await tx.tournamentOfficial.findFirst({
              where: {
                tournamentId: tournament.id,
                status: activeStatuses,
                user: {
                  OR: [
                    ...(callingUser?.username ? [{ username: callingUser.username }] : []),
                    ...(callingUser?.email ? [{ email: callingUser.email }] : []),
                  ],
                },
              },
            }).catch(() => null);
          }
          if (tournamentOfficial) {
            isAuthorized = true;
          }
        }
      }
    }
    if (!isAuthorized) {
      throw new ForbiddenException('Only the tournament organizer, tournament referee, or assigned match referee can perform this action.');
    }

    // Check if there is an active dispute (OPEN or UNDER_REVIEW)
    const activeDispute = tx.matchDispute
      ? await tx.matchDispute.findFirst({
          where: {
            matchId,
            status: { in: ['OPEN', 'UNDER_REVIEW'] },
          },
        })
      : null;
    if (activeDispute) {
      throw new BadRequestException('Cannot modify scores for a match with an active dispute (OPEN or UNDER_REVIEW). Please resolve the dispute first.');
    }

    // 3. Validate bracket state
    if (bracket) {
      if (
        bracket.status === BracketStatus.DRAFT ||
        bracket.status === BracketStatus.ARCHIVED ||
        bracket.status === BracketStatus.COMPLETED
      ) {
        throw new BadRequestException(`Cannot complete match when bracket is in ${bracket.status} state.`);
      }
    }

    // 4. Validate tournament state
    if (
      tournament.status === TournamentStatus.DRAFT ||
      tournament.status === TournamentStatus.ARCHIVED ||
      tournament.status === TournamentStatus.COMPLETED
    ) {
      throw new BadRequestException(`Cannot complete match when tournament is in ${tournament.status} state.`);
    }

    // 4.5. Validate Stage state
    if (effectiveStage && effectiveStage.status === TournamentStatus.COMPLETED) {
      throw new BadRequestException('Cannot complete match because the tournament stage is already completed.');
    }

    // Grand Final Reset Validations
    if (match.isGrandFinalReset) {
      if (!bracket) {
        throw new BadRequestException('Grand Final Reset is only supported for bracketed tournaments.');
      }

      if (tournament.format === TournamentFormat.SINGLE_ELIMINATION) {
        throw new BadRequestException('Grand Final Reset is not supported for Single Elimination tournaments.');
      }

      if (!ruleSet?.grandFinalResetEnabled) {
        throw new BadRequestException('Grand Final Reset is disabled.');
      }

      const originalGF = await tx.bracketMatch.findFirst({
        where: {
          bracketId: bracket.id,
          bracketSide: BracketSide.GRAND_FINAL,
          isGrandFinalReset: false,
        },
      });

      if (!originalGF || originalGF.status !== MatchStatus.COMPLETED) {
        throw new BadRequestException('Cannot complete Grand Final Reset before the original Grand Final is completed.');
      }
    }

    // 5. Reject already completed or BYE matches
    if (match.status === MatchStatus.COMPLETED) {
      throw new BadRequestException('Match is already completed.');
    }

    if (match.status === MatchStatus.BYE || match.isBye) {
      throw new BadRequestException('Cannot complete a BYE match.');
    }

    // 6. Reject matches without both participants
    if (!match.playerOneRegistrationId || !match.playerTwoRegistrationId) {
      throw new BadRequestException('Cannot complete match without both participants present.');
    }

    const p1Reg = await tx.registration.findUnique({
      where: { id: match.playerOneRegistrationId },
    });
    const p2Reg = await tx.registration.findUnique({
      where: { id: match.playerTwoRegistrationId },
    });

    if (!p1Reg || p1Reg.tournamentId !== tournament.id || p1Reg.status !== 'APPROVED') {
      throw new BadRequestException(
        'Player one registration is invalid, does not belong to the tournament, or is not approved.',
      );
    }
    if (!p2Reg || p2Reg.tournamentId !== tournament.id || p2Reg.status !== 'APPROVED') {
      throw new BadRequestException(
        'Player two registration is invalid, does not belong to the tournament, or is not approved.',
      );
    }

    // 7. Validate scores & outcome classification
    let matchFormatOverride: string | undefined = (match as any).matchFormat;
    if (!matchFormatOverride && (match as any).notes) {
      const matchMeta = (match as any).notes.match(/<!--(?:BRACKETCHAMP|BRACTRAC)_RESULT:\s*({.*?})\s*-->/s);
      if (matchMeta) {
        try {
          const parsed = JSON.parse(matchMeta[1]);
          if (parsed.matchFormat) matchFormatOverride = parsed.matchFormat;
        } catch {}
      }
    }
    if (!matchFormatOverride && match.bracketSide === BracketSide.GRAND_FINAL && (ruleSet as any)?.useBO5GrandFinal) {
      matchFormatOverride = 'BO5';
    }
    const { isDraw, resolvedOutcomeType } = this.validateMatchResult({
      playerOneScore,
      playerTwoScore,
      ruleSet,
      winnerAOrB,
      providedWinnerId,
      matchFormatOverride,
      outcomeType,
      structuredResult,
      stageFormat: effectiveStageFormat,
      isGroupPhase: Boolean(match.groupId),
      gameTitle: tournament.gameTitle,
    });

    let winnerRegistrationId: string | null = null;
    if (!isDraw) {
      if (winnerAOrB === 'A') {
        winnerRegistrationId = match.playerOneRegistrationId;
      } else if (winnerAOrB === 'B') {
        winnerRegistrationId = match.playerTwoRegistrationId;
      } else if (providedWinnerId) {
        if (providedWinnerId === match.playerOneRegistrationId || providedWinnerId === match.playerTwoRegistrationId) {
          winnerRegistrationId = providedWinnerId;
        }
      }

      if (!winnerRegistrationId) {
        winnerRegistrationId = playerOneScore > playerTwoScore
          ? match.playerOneRegistrationId
          : match.playerTwoRegistrationId;
      }
    }

    if (!isDraw && !winnerRegistrationId) {
      throw new BadRequestException('Could not determine winner registration ID.');
    }

    const now = new Date();

    // 8. Update current match to completed with scores and outcomeType
    await tx.bracketMatch.update({
      where: { id: matchId },
      data: {
        playerOneScore,
        playerTwoScore,
        winnerRegistrationId,
        outcomeType: resolvedOutcomeType,
        status: MatchStatus.COMPLETED,
        completedAt: now,
      },
    });

    // Transition Bracket and Tournament to LIVE if they were GENERATED / REGISTRATION_CLOSED
    if (bracket && bracket.status === BracketStatus.GENERATED) {
      await tx.bracket.update({
        where: { id: bracket.id },
        data: { status: BracketStatus.LIVE },
      });
    }

    if (
      tournament.status === TournamentStatus.REGISTRATION_CLOSED ||
      tournament.status === TournamentStatus.PUBLISHED
    ) {
      await tx.tournament.update({
        where: { id: tournament.id },
        data: { status: TournamentStatus.LIVE },
      });
    }

    // If this is a Swiss stage/tournament match, update Swiss standings in the SAME transaction!
    if (match.swissRoundId || effectiveStageFormat === TournamentFormat.SWISS) {
      await this.swissStandingsService.updateStandings(tx, matchId);
    }

    // If this is a Round Robin or Group Stage match, update Round Robin standings in the SAME transaction!
    if (
      match.roundRobinRoundId ||
      effectiveStageFormat === TournamentFormat.ROUND_ROBIN ||
      (effectiveStageFormat === TournamentFormat.GROUP_STAGE_PLAYOFFS && match.groupId)
    ) {
      await this.roundRobinStandingsService.updateStandings(tx, matchId);
    }

    const loserRegistrationId = isDraw
      ? null
      : (winnerRegistrationId === match.playerOneRegistrationId
        ? match.playerTwoRegistrationId
        : match.playerOneRegistrationId);

    // 9. Propagate winner and loser to next matches or complete tournament
    await this.propagateMatchResult(
      tx,
      matchId,
      winnerRegistrationId,
      loserRegistrationId,
      bracket ? bracket.id : null,
      tournament.id,
    );

    const updatedMatch = await tx.bracketMatch.findUnique({
      where: { id: matchId },
      include: {
        playerOneRegistration: {
          include: { playerProfile: true },
        },
        playerTwoRegistration: {
          include: { playerProfile: true },
        },
        winnerRegistration: {
          include: { playerProfile: true },
        },
      },
    });

    return {
      match: updatedMatch,
      tournamentId: tournament.id,
      matchId,
      stageId: effectiveStage?.id ?? match.stageId ?? null,
    };
  }

  /**
   * Post-completion notifications, audit logging, and cache invalidation.
   */
  private async postMatchCompletionEffects(
    matchId: string,
    resolvedTournamentId: string | null,
    userId: string,
    playerOneScore: number,
    playerTwoScore: number,
    resolvedStageId?: string | null,
  ) {
    let effectiveStageId: string | null = resolvedStageId ?? null;
    try {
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
          stage: true,
          bracket: true,
          swissRound: { include: { stage: true } },
          roundRobinRound: { include: { stage: true } },
          group: { include: { stage: true } },
        },
      })) as any;

      if (matchDetails) {
        effectiveStageId =
          effectiveStageId ||
          matchDetails.stageId ||
          matchDetails.bracket?.stageId ||
          matchDetails.swissRound?.stageId ||
          matchDetails.roundRobinRound?.stageId ||
          matchDetails.group?.stageId ||
          null;

        let p1Name = matchDetails.playerOneRegistration?.playerProfile?.displayName || 'Participant 1';
        let u1 = matchDetails.playerOneRegistration?.playerProfile?.userId || null;
        if (!u1 && matchDetails.playerOneRegistration?.teamId) {
          const team = await this.prisma.team.findUnique({
            where: { id: matchDetails.playerOneRegistration.teamId },
            include: { ownerPlayerProfile: true },
          });
          if (team) {
            p1Name = team.name;
            u1 = team.ownerPlayerProfile?.userId || null;
          }
        }

        let p2Name = matchDetails.playerTwoRegistration?.playerProfile?.displayName || 'Participant 2';
        let u2 = matchDetails.playerTwoRegistration?.playerProfile?.userId || null;
        if (!u2 && matchDetails.playerTwoRegistration?.teamId) {
          const team = await this.prisma.team.findUnique({
            where: { id: matchDetails.playerTwoRegistration.teamId },
            include: { ownerPlayerProfile: true },
          });
          if (team) {
            p2Name = team.name;
            u2 = team.ownerPlayerProfile?.userId || null;
          }
        }

        const recipientIds = [u1, u2].filter((id): id is string => !!id);

        const tournamentId =
          matchDetails.bracket?.tournamentId ||
          matchDetails.stage?.tournamentId ||
          matchDetails.swissRound?.stage?.tournamentId ||
          matchDetails.roundRobinRound?.stage?.tournamentId ||
          matchDetails.group?.tournamentId ||
          matchDetails.group?.stage?.tournamentId;

        // Use freshly persisted matchDetails.playerOneScore and matchDetails.playerTwoScore as canonical scores.
        // Do NOT use primitive playerOneScore/playerTwoScore arguments for the notification text.
        const canonicalP1Score = typeof matchDetails.playerOneScore === 'number' ? matchDetails.playerOneScore : 0;
        const canonicalP2Score = typeof matchDetails.playerTwoScore === 'number' ? matchDetails.playerTwoScore : 0;

        for (const recipientId of recipientIds) {
          const opponentName = recipientId === u1 ? p2Name : p1Name;
          // Personalize the displayed score for each recipient:
          // - recipient is playerOne (u1) → myScore = canonicalP1Score, oppScore = canonicalP2Score
          // - recipient is playerTwo (u2) → myScore = canonicalP2Score, oppScore = canonicalP1Score
          const myScore = recipientId === u1 ? canonicalP1Score : canonicalP2Score;
          const oppScore = recipientId === u1 ? canonicalP2Score : canonicalP1Score;

          await this.notificationsService.notify(
            recipientId,
            'MATCH_COMPLETED',
            'Match Completed',
            `Your match against ${opponentName} has been completed. Score: ${myScore} - ${oppScore}.`,
            { tournamentId, matchId }
          );
        }

        // Record match completion log using canonical persisted scores
        await this.auditLogsService.recordLog(
          userId,
          'MATCH_COMPLETED',
          'BracketMatch',
          matchId,
          { playerOneScore: canonicalP1Score, playerTwoScore: canonicalP2Score, winnerRegistrationId: matchDetails.winnerRegistrationId },
          tournamentId || undefined,
          matchId,
        );

        if (tournamentId) {
          const tournament = await this.prisma.tournament.findUnique({
            where: { id: tournamentId },
          });

          if (tournament && tournament.status === 'COMPLETED') {
            await this.auditLogsService.recordLog(
              userId,
              'TOURNAMENT_COMPLETED',
              'Tournament',
              tournamentId,
              { championRegistrationId: tournament.championRegistrationId },
              tournamentId,
            );

            const registrations = await this.prisma.registration.findMany({
              where: {
                tournamentId,
                status: 'APPROVED',
              },
              include: {
                playerProfile: true,
              },
            });

            for (const reg of registrations) {
              let rId = reg.playerProfile?.userId || null;
              if (!rId && reg.teamId) {
                const team = await this.prisma.team.findUnique({
                  where: { id: reg.teamId },
                  include: { ownerPlayerProfile: true },
                });
                rId = team?.ownerPlayerProfile?.userId || null;
              }
              if (rId) {
                await this.notificationsService.notify(
                  rId,
                  'TOURNAMENT_COMPLETED',
                  'Tournament Completed',
                  `The tournament "${tournament.name}" has been completed! Thank you for participating.`,
                  { tournamentId }
                );
              }
            }
          }
        }
      }
    } catch (err: any) {
      this.logger.error(`Error sending match completion/tournament completion notifications: ${err.message}`);
    }

    if (resolvedTournamentId && this.cacheService) {
      if (effectiveStageId && (this.cacheService as any).invalidateStage) {
        await (this.cacheService as any).invalidateStage(resolvedTournamentId, effectiveStageId).catch(() => {});
        await (this.cacheService as any).invalidateBracket?.(resolvedTournamentId, effectiveStageId)?.catch?.(() => {});
        await (this.cacheService as any).invalidateTournamentSummary?.(resolvedTournamentId)?.catch?.(() => {});
      } else {
        await this.cacheService.invalidateTournament(resolvedTournamentId).catch(() => {});
      }
    }

    if (resolvedTournamentId && this.gamesPlayedService) {
      void Promise.resolve()
        .then(() => this.gamesPlayedService?.syncTournamentParticipants(resolvedTournamentId))
        .catch(() => {});
    }
  }

  /**
   * Completes a match, determines the winner from scores, and propagates the winner to the next round.
   * Direct authoritative organizer flow.
   */
  async completeMatch(
    matchId: string,
    playerOneScore: number,
    playerTwoScore: number,
    userId: string,
    winnerAOrB?: 'A' | 'B' | 'draw' | string,
    providedWinnerId?: string,
    outcomeType?: MatchOutcomeType,
    structuredResult?: any,
    stageId?: string,
  ) {
    let resolvedTournamentId: string | null = null;
    let resolvedMatchId: string = matchId;
    let resolvedStageId: string | null = stageId ?? null;

    const result = await this.prisma.$transaction(async (tx) => {
      const outcome = await this.executeCompleteMatchTx(
        tx,
        matchId,
        playerOneScore,
        playerTwoScore,
        userId,
        winnerAOrB,
        providedWinnerId,
        outcomeType,
        structuredResult,
        stageId,
      );
      resolvedTournamentId = outcome.tournamentId;
      resolvedMatchId = outcome.matchId || matchId;
      resolvedStageId = outcome.stageId ?? resolvedStageId;
      return outcome.match;
    });

    await this.postMatchCompletionEffects(
      resolvedMatchId,
      resolvedTournamentId,
      userId,
      playerOneScore,
      playerTwoScore,
      resolvedStageId,
    );

    return result;
  }

  /**
   * Handles score submission endpoint (/matches/:id/score).
   * If caller is the organizer or admin, performs direct authoritative completion.
   * If caller is a participant, routes to the player pending submission flow.
   */
  async handleScoreEndpoint(
    matchId: string,
    dto: ScoreMatchDto,
    user: User,
  ) {
    const isUuid = (str: any) => typeof str === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(str);

    const matchInclude = {
      stage: { include: { ruleSet: true, tournament: { include: { ruleSet: true, organizerProfile: true } } } },
      bracket: { include: { stage: { include: { ruleSet: true } }, tournament: { include: { ruleSet: true, organizerProfile: true } } } },
      swissRound: { include: { stage: { include: { ruleSet: true, tournament: { include: { ruleSet: true, organizerProfile: true } } } } } },
      roundRobinRound: { include: { stage: { include: { ruleSet: true, tournament: { include: { ruleSet: true, organizerProfile: true } } } } } },
      group: { include: { stage: { include: { ruleSet: true } }, tournament: { include: { ruleSet: true, organizerProfile: true } } } },
      officialAssignments: {
        include: {
          tournamentOfficial: {
            include: {
              user: true,
            },
          },
        },
      },
      playerOneRegistration: {
        include: { playerProfile: true },
      },
      playerTwoRegistration: {
        include: { playerProfile: true },
      },
    };

    let match: any = isUuid(matchId)
      ? await this.prisma.bracketMatch.findUnique({
          where: { id: matchId },
          include: matchInclude,
        }).catch(() => null)
      : null;

    if (!match && dto?.matchId && isUuid(dto.matchId)) {
      match = await this.prisma.bracketMatch.findUnique({
        where: { id: dto.matchId },
        include: matchInclude,
      }).catch(() => null);
      if (match) matchId = match.id;
    }

    // Stage-scoped reconciliation fallback for legacy / client-generated IDs or matches missing DB records
    if (!match) {
      let targetTournamentId = dto?.tournamentId;
      const rawId = dto?.originalMatchId || matchId || '';
      let parsedRound = dto?.round;
      let parsedMatchNumber = dto?.matchNumber;
      let parsedSide = dto?.bracketSide ? dto.bracketSide.toUpperCase() : undefined;
      let parsedGroupId = dto?.groupId;
      let parsedStageId = dto?.stageId;

      if (!parsedSide) {
        if (/^lb-|^losers/i.test(rawId)) parsedSide = 'LOSERS';
        else if (/^gf-|^grand/i.test(rawId)) parsedSide = 'GRAND_FINAL';
        else if (/^wb-|^winners/i.test(rawId)) parsedSide = 'WINNERS';
      }

      if (parsedRound === undefined || parsedMatchNumber === undefined) {
        const rMatch = rawId.match(/r(\d+)[-_]m(\d+)/i);
        if (rMatch) {
          if (parsedRound === undefined) parsedRound = parseInt(rMatch[1], 10);
          if (parsedMatchNumber === undefined) parsedMatchNumber = parseInt(rMatch[2], 10);
        } else {
          const gfMatch = rawId.match(/gf[-_]m(\d+)/i);
          if (gfMatch) {
            if (parsedRound === undefined) parsedRound = 1;
            if (parsedMatchNumber === undefined) parsedMatchNumber = parseInt(gfMatch[1], 10);
            parsedSide = 'GRAND_FINAL';
          }
        }
      }

      if (!parsedGroupId) {
        const gMatch = rawId.match(/g[-_]([0-9a-f-]+)[-_]r/i);
        if (gMatch) parsedGroupId = gMatch[1];
      }

      if (!parsedStageId) {
        const sMatch = rawId.match(/s(?:tage)?[-_]([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})/i);
        if (sMatch) parsedStageId = sMatch[1];
      }

      if (!targetTournamentId && (dto?.playerOneRegistrationId || dto?.playerTwoRegistrationId)) {
        const regId = dto.playerOneRegistrationId || dto.playerTwoRegistrationId;
        if (isUuid(regId)) {
          const reg = await this.prisma.registration.findUnique({
            where: { id: regId },
            select: { tournamentId: true },
          }).catch(() => null);
          if (reg?.tournamentId) {
            targetTournamentId = reg.tournamentId;
          }
        }
      }

      if (targetTournamentId) {
        const getMatchStageId = (em: any): string | null =>
          em.stageId ||
          em.bracket?.stageId ||
          em.swissRound?.stageId ||
          em.roundRobinRound?.stageId ||
          em.group?.stageId ||
          null;

        if (parsedStageId && (this.prisma as any).tournamentStage?.findFirst) {
          const validStage = await (this.prisma as any).tournamentStage
            .findFirst({
              where: { id: parsedStageId, tournamentId: targetTournamentId },
              select: { id: true },
            })
            .catch(() => null);
          if (!validStage) {
            throw new NotFoundException(
              `Stage with ID ${parsedStageId} not found for tournament ${targetTournamentId}.`,
            );
          }
        }

        const tournamentStages = (this.prisma as any).tournamentStage?.findMany
          ? await (this.prisma as any).tournamentStage
              .findMany({
                where: { tournamentId: targetTournamentId },
                select: { id: true },
              })
              .catch(() => [])
          : [];

        const tournamentBrackets = await this.prisma.bracket
          .findMany({
            where: { tournamentId: targetTournamentId },
            orderBy: { createdAt: 'asc' },
          })
          .catch(() => []);

        const existingMatches = await this.prisma.bracketMatch.findMany({
          where: {
            OR: [
              { stage: { tournamentId: targetTournamentId } },
              { bracket: { tournamentId: targetTournamentId } },
              { group: { tournamentId: targetTournamentId } },
              { swissRound: { stage: { tournamentId: targetTournamentId } } },
              { roundRobinRound: { stage: { tournamentId: targetTournamentId } } },
            ],
          },
          include: matchInclude,
        });

        const distinctStageIds = new Set(
          existingMatches.map((em) => getMatchStageId(em)).filter((id): id is string => Boolean(id)),
        );
        const isMultiStageOrMultiBracket =
          tournamentStages.length > 1 ||
          tournamentBrackets.length > 1 ||
          distinctStageIds.size > 1;

        if (!parsedStageId && !parsedGroupId && isMultiStageOrMultiBracket) {
          throw new BadRequestException(
            'Tournament has multiple stages or brackets; match UUID or stageId is required for match reconciliation.',
          );
        }

        const scopedMatches = parsedStageId
          ? existingMatches.filter((em) => getMatchStageId(em) === parsedStageId)
          : existingMatches;

        if (scopedMatches.length > 0) {
          if (parsedRound !== undefined && parsedMatchNumber !== undefined) {
            const sideAndRoundMatches = scopedMatches.filter((em) => {
              const sideMatch = !parsedSide || em.bracketSide === parsedSide;
              const groupMatch = !parsedGroupId || em.groupId === parsedGroupId;
              const roundMatch = em.round === parsedRound;
              const numMatch = em.matchNumber === parsedMatchNumber;
              return sideMatch && groupMatch && roundMatch && numMatch;
            });

            if (sideAndRoundMatches.length > 1) {
              throw new BadRequestException(
                'Ambiguous match reconciliation: multiple matches match the provided round and match number; provide exact match UUID or stageId.',
              );
            }
            if (sideAndRoundMatches.length === 1) {
              match = sideAndRoundMatches[0];
            }
          }

          if (!match && dto?.playerOneRegistrationId && dto?.playerTwoRegistrationId) {
            const participantMatches = scopedMatches.filter((em) =>
              (em.playerOneRegistrationId === dto.playerOneRegistrationId && em.playerTwoRegistrationId === dto.playerTwoRegistrationId) ||
              (em.playerOneRegistrationId === dto.playerTwoRegistrationId && em.playerTwoRegistrationId === dto.playerOneRegistrationId)
            );
            if (participantMatches.length > 1) {
              throw new BadRequestException(
                'Ambiguous match reconciliation: multiple matches exist for these participants; provide exact match UUID or stageId.',
              );
            }
            if (participantMatches.length === 1) {
              match = participantMatches[0];
            }
          }

          if (!match && parsedRound !== undefined && parsedMatchNumber !== undefined) {
            const roundNumMatches = scopedMatches.filter(
              (em) =>
                em.round === parsedRound &&
                em.matchNumber === parsedMatchNumber &&
                (!parsedGroupId || em.groupId === parsedGroupId),
            );
            if (roundNumMatches.length > 1) {
              throw new BadRequestException(
                'Ambiguous match reconciliation: multiple matches match the provided round and match number; provide exact match UUID or stageId.',
              );
            }
            if (roundNumMatches.length === 1) {
              match = roundNumMatches[0];
            }
          }
        }

        // If tournament exists but genuine legacy match lacks a backend record, safely reconcile/create it within explicit stage scope
        if (!match) {
          const matchingBrackets = parsedStageId
            ? tournamentBrackets.filter((b: any) => b.stageId === parsedStageId)
            : tournamentBrackets;

          if (!parsedStageId && (tournamentStages.length > 1 || tournamentBrackets.length > 1)) {
            throw new BadRequestException(
              'Tournament has multiple stages or brackets; match UUID or stageId is required to reconcile match.',
            );
          }

          if (matchingBrackets.length > 1) {
            throw new BadRequestException(
              'Ambiguous brackets found during match reconciliation; exact match UUID or stageId is required.',
            );
          }

          let bracket = matchingBrackets[0] || null;
          if (!bracket) {
            bracket = await this.prisma.bracket.create({
              data: {
                tournamentId: targetTournamentId,
                ...(parsedStageId ? { stageId: parsedStageId } : {}),
                totalRounds: Math.max(parsedRound || 1, 1),
                status: 'GENERATED',
              },
            });
          }

          match = await this.prisma.bracketMatch.create({
            data: {
              bracketId: bracket.id,
              stageId: parsedStageId ?? bracket.stageId ?? null,
              round: parsedRound || 1,
              matchNumber: parsedMatchNumber || 1,
              bracketSide: (parsedSide || 'WINNERS') as any,
              groupId: parsedGroupId && isUuid(parsedGroupId) ? parsedGroupId : null,
              playerOneRegistrationId: dto?.playerOneRegistrationId && isUuid(dto.playerOneRegistrationId) ? dto.playerOneRegistrationId : null,
              playerTwoRegistrationId: dto?.playerTwoRegistrationId && isUuid(dto.playerTwoRegistrationId) ? dto.playerTwoRegistrationId : null,
              status: 'PENDING',
            },
            include: matchInclude,
          });
        }
      }
    }

    if (!match) {
      throw new NotFoundException(`Match with ID ${matchId} not found`);
    }

    matchId = match.id;

    let tournament =
      match.bracket?.tournament ||
      match.stage?.tournament ||
      match.swissRound?.stage?.tournament ||
      match.roundRobinRound?.stage?.tournament ||
      (match.group as any)?.tournament ||
      (match.group as any)?.stage?.tournament;

    const parentTournamentId =
      tournament?.id ||
      (match as any).tournamentId ||
      match.bracket?.tournamentId ||
      (match.group as any)?.tournamentId ||
      (match.swissRound as any)?.stage?.tournamentId ||
      (match.roundRobinRound as any)?.stage?.tournamentId;

    if (!tournament && parentTournamentId) {
      tournament = await this.prisma.tournament.findUnique({
        where: { id: parentTournamentId },
        include: { ruleSet: true, organizerProfile: true },
      });
    }

    if (!tournament && match.bracketId) {
      const bracket = await this.prisma.bracket.findUnique({
        where: { id: match.bracketId },
        include: { tournament: { include: { ruleSet: true, organizerProfile: true } } },
      });
      tournament = bracket?.tournament;
    }

    if (!tournament) {
      throw new NotFoundException(`Tournament not found for match ${matchId}`);
    }

    const effectiveTournamentId = tournament.id;

    // 1. Resolve canonical database identity for authenticated caller
    const userIdentifier = user?.id || (user as any)?.sub || (user as any)?.userId || (user as any)?.uid;
    const userEmail = user?.email?.trim();
    const userUsername = user?.username?.trim();
    const userFirebaseUid = (user as any)?.firebaseUid || (user as any)?.uid;
    const isUuidStr = (v: any) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

    let dbUser: any = null;
    if (this.prisma.user) {
      if (userIdentifier && isUuidStr(userIdentifier)) {
        dbUser = await this.prisma.user.findUnique({
          where: { id: userIdentifier },
        }).catch(() => null);
      }
      if (!dbUser && userFirebaseUid) {
        dbUser = await this.prisma.user.findFirst({
          where: { firebaseUid: userFirebaseUid },
        }).catch(() => null);
      }
      if (!dbUser && userEmail) {
        try {
          dbUser = await this.prisma.user.findFirst({
            where: { email: { equals: userEmail, mode: 'insensitive' as any } },
          });
        } catch {
          dbUser = await this.prisma.user.findFirst({
            where: { email: userEmail },
          }).catch(() => null);
        }
      }
      if (!dbUser && userUsername) {
        try {
          dbUser = await this.prisma.user.findFirst({
            where: { username: { equals: userUsername, mode: 'insensitive' as any } },
          });
        } catch {
          dbUser = await this.prisma.user.findFirst({
            where: { username: userUsername },
          }).catch(() => null);
        }
      }
      if (!dbUser && userIdentifier && !isUuidStr(userIdentifier)) {
        try {
          dbUser = await this.prisma.user.findFirst({
            where: {
              OR: [
                { username: userIdentifier },
                { email: userIdentifier },
                { firebaseUid: userIdentifier },
              ],
            },
          });
        } catch {
          dbUser = await this.prisma.user.findUnique?.({
            where: { id: userIdentifier },
          }).catch(() => null);
        }
      }
    }

    const canonicalUserId = dbUser?.id || (isUuidStr(userIdentifier) ? userIdentifier : (userIdentifier || user?.id));
    const resolvedUsername = dbUser?.username || userUsername;
    const resolvedEmail = dbUser?.email || userEmail;
    const possibleUserIds = Array.from(new Set([
      canonicalUserId,
      dbUser?.id,
      userIdentifier,
      user?.id,
    ].filter(Boolean)));

    // 2. Check if caller is Admin or Organizer
    let isAuthorizedScorer = (user.role === Role.ADMIN || dbUser?.role === Role.ADMIN);

    if (!isAuthorizedScorer && tournament) {
      const organizerUserId = tournament.organizerProfile?.userId;
      if (
        organizerUserId && (
          organizerUserId === canonicalUserId ||
          organizerUserId === user.id ||
          possibleUserIds.includes(organizerUserId) ||
          (resolvedUsername && organizerUserId.toLowerCase() === resolvedUsername.toLowerCase()) ||
          (resolvedEmail && organizerUserId.toLowerCase() === resolvedEmail.toLowerCase())
        )
      ) {
        isAuthorizedScorer = true;
      } else if (tournament.organizerProfileId) {
        const organizer = await this.prisma.organizerProfile.findUnique({
          where: { id: tournament.organizerProfileId },
        });
        if (
          organizer && (
            organizer.userId === canonicalUserId ||
            organizer.userId === user.id ||
            possibleUserIds.includes(organizer.userId) ||
            (resolvedUsername && organizer.userId.toLowerCase() === resolvedUsername.toLowerCase()) ||
            (resolvedEmail && organizer.userId.toLowerCase() === resolvedEmail.toLowerCase())
          )
        ) {
          isAuthorizedScorer = true;
        }
      }
    }

    // 3. Check Match Official Assignments & Match Overrides
    let matchAssignments = (match as any).officialAssignments;
    if (!matchAssignments && this.prisma.matchOfficialAssignment) {
      matchAssignments = await this.prisma.matchOfficialAssignment.findMany({
        where: { matchId: match.id },
        include: {
          tournamentOfficial: {
            include: { user: true },
          },
        },
      });
    }
    matchAssignments = matchAssignments || [];

    // Check for explicit ORGANIZER_MANAGED match restriction
    const isMatchOrganizerManaged =
      (match as any).isOrganizerManaged === true ||
      (match as any).referee === 'ORGANIZER_MANAGED' ||
      (match as any).referee === 'Organizer Managed' ||
      matchAssignments.some((a: any) =>
        a && (a.role === 'ORGANIZER_MANAGED' || a.role === 'ORGANIZER')
      );

    if (isMatchOrganizerManaged) {
      if (!isAuthorizedScorer) {
        throw new ForbiddenException(
          'This match has a specific referee override or is organizer-managed. You are not authorized to score this match.'
        );
      }
    }

    // Filter real match-level referee override assignments (excluding placeholders and defaults)
    const realRefereeAssignments = matchAssignments.filter((a: any) => {
      if (!a) return false;
      const roleUpper = (a.role || '').toUpperCase();
      if (roleUpper === 'ORGANIZER_MANAGED' || roleUpper === 'ORGANIZER') return false;
      if (roleUpper === 'TOURNAMENT_DEFAULT' || roleUpper === 'DEFAULT') return false;

      const officialRefId =
        a.tournamentOfficial?.userId ||
        a.tournamentOfficial?.user?.id ||
        a.userId ||
        a.officialId ||
        a.tournamentOfficialId;
      const officialRefIdLower = (officialRefId || '').toLowerCase();
      if (
        !officialRefId ||
        officialRefIdLower === 'tournament-default' ||
        officialRefIdLower === 'default' ||
        officialRefIdLower === 'unassigned' ||
        officialRefIdLower === 'none' ||
        officialRefIdLower === 'null' ||
        officialRefIdLower === 'undefined'
      ) {
        return false;
      }
      return true;
    });

    const matchRefLower = ((match as any).referee || '').trim().toLowerCase();
    const isPlaceholderRefName =
      !matchRefLower ||
      matchRefLower === 'organizer managed' ||
      matchRefLower === 'organizer_managed' ||
      matchRefLower === 'tournament default' ||
      matchRefLower.startsWith('tournament default') ||
      matchRefLower === 'default' ||
      matchRefLower === 'unassigned' ||
      matchRefLower === 'none' ||
      matchRefLower === 'tbd' ||
      matchRefLower === '-' ||
      matchRefLower === '—';

    const matchRefIdLower = ((match as any).refereeId || '').trim().toLowerCase();
    const isPlaceholderRefId =
      !matchRefIdLower ||
      matchRefIdLower === 'default' ||
      matchRefIdLower === 'tournament default' ||
      matchRefIdLower === 'tournament-default' ||
      matchRefIdLower === 'unassigned' ||
      matchRefIdLower === 'none' ||
      matchRefIdLower === 'null' ||
      matchRefIdLower === 'undefined' ||
      matchRefIdLower === 'organizer managed' ||
      matchRefIdLower === 'organizer_managed';

    const hasDirectMatchRefOverride =
      (!isPlaceholderRefName && Boolean((match as any).referee)) ||
      (!isPlaceholderRefId && Boolean((match as any).refereeId));

    const hasMatchLevelOverride = realRefereeAssignments.length > 0 || hasDirectMatchRefOverride;

    if (hasMatchLevelOverride && !isAuthorizedScorer) {
      let isCallerAssignedToMatch = false;

      // A. Check realRefereeAssignments
      for (const a of realRefereeAssignments) {
        let to = a.tournamentOfficial;
        if (!to && a.tournamentOfficialId && this.prisma.tournamentOfficial) {
          to = await this.prisma.tournamentOfficial.findUnique({
            where: { id: a.tournamentOfficialId },
            include: { user: true },
          }).catch(() => null);
        }

        const toStatus = to?.status || a.status;
        if (['suspended', 'offline', 'unavailable', 'inactive'].includes((toStatus || '').toLowerCase())) {
          continue;
        }

        const toUserId = to?.userId || to?.user?.id || a.userId || a.officialId;
        const toOfficialId = to?.id || a.tournamentOfficialId || a.officialId;
        const toUsername = to?.user?.username || a.username;
        const toEmail = to?.user?.email || a.email;

        if (
          (canonicalUserId && toUserId === canonicalUserId) ||
          (user.id && toUserId === user.id) ||
          possibleUserIds.includes(toUserId) ||
          (canonicalUserId && toOfficialId === canonicalUserId) ||
          (user.id && toOfficialId === user.id) ||
          possibleUserIds.includes(toOfficialId) ||
          (resolvedUsername && toUsername && resolvedUsername.toLowerCase() === toUsername.toLowerCase()) ||
          (resolvedEmail && toEmail && resolvedEmail.toLowerCase() === toEmail.toLowerCase())
        ) {
          isCallerAssignedToMatch = true;
          break;
        }
      }

      // B. Check direct match.refereeId
      if (!isCallerAssignedToMatch && !isPlaceholderRefId && (match as any).refereeId) {
        const directRefId = (match as any).refereeId;
        if (
          directRefId === canonicalUserId ||
          directRefId === user.id ||
          possibleUserIds.includes(directRefId)
        ) {
          isCallerAssignedToMatch = true;
        } else if (this.prisma.tournamentOfficial) {
          const to = await this.prisma.tournamentOfficial.findFirst({
            where: {
              tournamentId: effectiveTournamentId,
              OR: [{ id: directRefId }, { userId: directRefId }],
            },
            include: { user: true },
          }).catch(() => null);

          if (to) {
            const toUserId = to.userId || to.user?.id;
            if (
              (canonicalUserId && toUserId === canonicalUserId) ||
              (user.id && toUserId === user.id) ||
              possibleUserIds.includes(toUserId) ||
              (resolvedUsername && to.user?.username && resolvedUsername.toLowerCase() === to.user.username.toLowerCase()) ||
              (resolvedEmail && to.user?.email && resolvedEmail.toLowerCase() === to.user.email.toLowerCase())
            ) {
              isCallerAssignedToMatch = true;
            }
          }
        }
      }

      // C. Check direct match.referee (string, e.g. "ABCD")
      if (!isCallerAssignedToMatch && !isPlaceholderRefName && (match as any).referee) {
        const refStr = (match as any).referee.trim();
        if (this.prisma.tournamentOfficial) {
          const to = await this.prisma.tournamentOfficial.findFirst({
            where: {
              tournamentId: effectiveTournamentId,
              OR: [
                { user: { username: { equals: refStr, mode: 'insensitive' } } },
                { user: { displayName: { equals: refStr, mode: 'insensitive' } } },
              ],
            },
            include: { user: true },
          }).catch(() => null);

          if (to) {
            const toUserId = to.userId || to.user?.id;
            if (
              (canonicalUserId && toUserId === canonicalUserId) ||
              (user.id && toUserId === user.id) ||
              possibleUserIds.includes(toUserId) ||
              (resolvedUsername && to.user?.username && resolvedUsername.toLowerCase() === to.user.username.toLowerCase()) ||
              (resolvedEmail && to.user?.email && resolvedEmail.toLowerCase() === to.user.email.toLowerCase())
            ) {
              isCallerAssignedToMatch = true;
            }
          } else if (resolvedUsername && resolvedUsername.toLowerCase() === refStr.toLowerCase()) {
            const isEnrolled = await this.prisma.tournamentOfficial.findFirst({
              where: {
                tournamentId: effectiveTournamentId,
                userId: canonicalUserId,
                status: { notIn: ['Suspended', 'SUSPENDED', 'Offline', 'Unavailable', 'Inactive'] },
              },
            }).catch(() => null);
            if (isEnrolled) {
              isCallerAssignedToMatch = true;
            }
          }
        }
      }

      if (isCallerAssignedToMatch) {
        isAuthorizedScorer = true;
      } else {
        throw new ForbiddenException(
          'This match has a specific referee override or is organizer-managed. You are not authorized to score this match.'
        );
      }
    }

    // 4. TOURNAMENT-WIDE DEFAULT REFEREE ACCESS:
    // If no match-level override exists, any referee enrolled in this tournament's workforce can score
    if (!isAuthorizedScorer && !hasMatchLevelOverride && this.prisma.tournamentOfficial) {
      const activeStatuses = {
        notIn: [
          'Suspended', 'SUSPENDED', 'suspended',
          'Offline', 'OFFLINE', 'offline',
          'Unavailable', 'UNAVAILABLE', 'unavailable',
          'Inactive', 'INACTIVE', 'inactive',
        ],
      };

      const validCandidateUuids = Array.from(
        new Set([canonicalUserId, dbUser?.id, user?.id, userIdentifier].filter(Boolean) as string[])
      );

      let tournamentOfficial: any = null;

      // 1. Check by resolved canonical database user ID(s)
      for (const uid of validCandidateUuids) {
        tournamentOfficial = await this.prisma.tournamentOfficial.findFirst({
          where: {
            tournamentId: effectiveTournamentId,
            userId: uid,
            status: activeStatuses,
          },
        }).catch(() => null);
        if (tournamentOfficial) break;
      }

      // 2. Check via user relation (never comparing username or email directly against UUID field)
      if (!tournamentOfficial && (resolvedUsername || resolvedEmail)) {
        try {
          tournamentOfficial = await this.prisma.tournamentOfficial.findFirst({
            where: {
              tournamentId: effectiveTournamentId,
              status: activeStatuses,
              user: {
                OR: [
                  ...(resolvedUsername ? [{ username: { equals: resolvedUsername, mode: 'insensitive' as any } }] : []),
                  ...(resolvedEmail ? [{ email: { equals: resolvedEmail, mode: 'insensitive' as any } }] : []),
                ],
              },
            },
          });
        } catch {
          tournamentOfficial = await this.prisma.tournamentOfficial.findFirst({
            where: {
              tournamentId: effectiveTournamentId,
              status: activeStatuses,
              user: {
                OR: [
                  ...(resolvedUsername ? [{ username: resolvedUsername }] : []),
                  ...(resolvedEmail ? [{ email: resolvedEmail }] : []),
                ],
              },
            },
          }).catch(() => null);
        }
      }

      if (tournamentOfficial) {
        isAuthorizedScorer = true;
      }
    }

    // 5. Authoritative completion vs player score submission
    const effectiveMatchId = match.id;
    if (isAuthorizedScorer) {
      return this.completeMatch(
        effectiveMatchId,
        dto.playerOneScore ?? dto.scoreA ?? 0,
        dto.playerTwoScore ?? dto.scoreB ?? 0,
        canonicalUserId || user.id,
        dto.winnerAOrB,
        dto.winnerId,
        dto.outcomeType,
        dto.structuredResult,
      );
    }

    const submissionDto: SubmitScoreSubmissionDto = {
      playerOneScore: dto.playerOneScore ?? dto.scoreA ?? 0,
      playerTwoScore: dto.playerTwoScore ?? dto.scoreB ?? 0,
      winnerAOrB: dto.winnerAOrB,
      winnerId: dto.winnerId,
      outcomeType: dto.outcomeType,
      structuredResult: dto.structuredResult,
      screenshotUrl: dto.screenshot || (dto as any).screenshotUrl,
      notes: dto.notes,
    };
    return this.submitPlayerScore(effectiveMatchId, submissionDto, user);
  }

  /**
   * Submits a participant score for a match.
   * Creates a PENDING submission and NEVER directly completes the match or propagates the bracket.
   */
  async submitPlayerScore(
    matchId: string,
    dto: SubmitScoreSubmissionDto,
    user: User,
  ) {
    const p1Score = dto.playerOneScore ?? dto.scoreA ?? 0;
    const p2Score = dto.playerTwoScore ?? dto.scoreB ?? 0;

    const result = await this.prisma.$transaction(async (tx) => {
      // 1. Fetch match with participants and tournament details
      const match = await tx.bracketMatch.findUnique({
        where: { id: matchId },
        include: {
          playerOneRegistration: {
            include: { playerProfile: true },
          },
          playerTwoRegistration: {
            include: { playerProfile: true },
          },
          stage: {
            include: {
              ruleSet: true,
              tournament: {
                include: { ruleSet: true, organizerProfile: true },
              },
            },
          },
          bracket: {
            include: {
              stage: { include: { ruleSet: true } },
              tournament: {
                include: { ruleSet: true, organizerProfile: true },
              },
            },
          },
          swissRound: {
            include: {
              stage: {
                include: {
                  ruleSet: true,
                  tournament: {
                    include: { ruleSet: true, organizerProfile: true },
                  },
                },
              },
            },
          },
          roundRobinRound: {
            include: {
              stage: {
                include: {
                  ruleSet: true,
                  tournament: {
                    include: { ruleSet: true, organizerProfile: true },
                  },
                },
              },
            },
          },
          group: {
            include: {
              stage: { include: { ruleSet: true } },
              tournament: {
                include: { ruleSet: true, organizerProfile: true },
              },
            },
          },
          disputes: true,
        },
      });

      if (!match) {
        throw new NotFoundException(`Match with ID ${matchId} not found`);
      }

      const effectiveStage =
        (match as any).stage ||
        match.swissRound?.stage ||
        match.roundRobinRound?.stage ||
        match.bracket?.stage ||
        (match.group as any)?.stage ||
        null;

      const tournament =
        match.bracket?.tournament ||
        (match as any).stage?.tournament ||
        match.swissRound?.stage?.tournament ||
        match.roundRobinRound?.stage?.tournament ||
        (match.group as any)?.tournament ||
        (match.group as any)?.stage?.tournament;

      if (!tournament) {
        throw new NotFoundException(`Tournament not found for match ${matchId}`);
      }

      // 2. Reject if tournament is completed or archived
      if (
        tournament.status === TournamentStatus.COMPLETED ||
        tournament.status === TournamentStatus.ARCHIVED
      ) {
        throw new BadRequestException('Cannot submit scores for a completed or archived tournament.');
      }

      // 3. Reject if match is already completed or BYE
      if (match.status === MatchStatus.COMPLETED) {
        throw new BadRequestException('Match is already completed.');
      }
      if (match.status === MatchStatus.BYE || match.isBye) {
        throw new BadRequestException('Cannot submit score for a BYE match.');
      }
      if (!match.playerOneRegistrationId || !match.playerTwoRegistrationId) {
        throw new BadRequestException('Cannot submit score for a match without both participants present.');
      }

      // 4. Reject if there is an active dispute
      const activeDispute = match.disputes?.find(
        (d: any) => d.status === 'OPEN' || d.status === 'UNDER_REVIEW',
      );
      if (activeDispute) {
        throw new BadRequestException('Cannot submit score for a match with an active dispute.');
      }

      // 5. Check tournament scoreReporting permissions & participant eligibility
      const ruleSet = effectiveStage?.ruleSet ?? tournament.ruleSet;
      const effectiveStageFormat =
        effectiveStage?.format ??
        (match.groupId ? TournamentFormat.GROUP_STAGE_PLAYOFFS : tournament.format);
      const scoreReporting = ruleSet?.scoreReporting || ScoreReporting.BOTH_PLAYERS;
      const submitterRegistrationId = await this.getParticipantRegistrationForMatch(
        tx,
        match,
        user,
        scoreReporting,
      );

      // 6. Screenshot evidence enforcement
      const screenshot = dto.screenshotUrl || dto.screenshot;
      if (ruleSet?.requireScreenshotEvidence && (!screenshot || !screenshot.trim())) {
        throw new BadRequestException('Screenshot evidence is required for score submissions in this tournament.');
      }

      // Map submitter's submitted score ("my score - opponent score") into canonical bracket slots
      // based on whether submitter is playerOneRegistrationId or playerTwoRegistrationId
      const isPlayerTwo = submitterRegistrationId === match.playerTwoRegistrationId;
      const canonicalPlayerOneScore = isPlayerTwo ? p2Score : p1Score;
      const canonicalPlayerTwoScore = isPlayerTwo ? p1Score : p2Score;

      let canonicalWinnerAOrB = dto.winnerAOrB;
      if (isPlayerTwo && dto.winnerAOrB) {
        if (dto.winnerAOrB === 'A') {
          canonicalWinnerAOrB = 'B';
        } else if (dto.winnerAOrB === 'B') {
          canonicalWinnerAOrB = 'A';
        }
      }

      // 7. Validate score format (BO1, BO2, BO3, BO5, BO7) & draw rules against canonical bracket scores
      let matchFormatOverride: string | undefined = (match as any).matchFormat || (dto as any).matchFormat;
      if (!matchFormatOverride && dto.notes) {
        const matchMeta = dto.notes.match(/<!--(?:BRACKETCHAMP|BRACTRAC)_RESULT:\s*({.*?})\s*-->/s);
        if (matchMeta) {
          try {
            const parsed = JSON.parse(matchMeta[1]);
            if (parsed.matchFormat) matchFormatOverride = parsed.matchFormat;
          } catch {}
        }
      }
      if (!matchFormatOverride && match.bracketSide === BracketSide.GRAND_FINAL && (ruleSet as any)?.useBO5GrandFinal) {
        matchFormatOverride = 'BO5';
      }
      const { resolvedOutcomeType } = this.validateMatchResult({
        playerOneScore: canonicalPlayerOneScore,
        playerTwoScore: canonicalPlayerTwoScore,
        ruleSet,
        winnerAOrB: canonicalWinnerAOrB,
        providedWinnerId: dto.winnerId,
        matchFormatOverride,
        outcomeType: dto.outcomeType,
        structuredResult: dto.structuredResult,
        stageFormat: effectiveStageFormat,
        isGroupPhase: Boolean(match.groupId),
        gameTitle: tournament.gameTitle,
      });

      // 8. Prevent duplicate active pending submissions for the same participant on this match
      const existingPending = await tx.matchScoreSubmission.findFirst({
        where: {
          matchId,
          submitterRegistrationId,
          status: ScoreSubmissionStatus.PENDING,
        },
      });

      if (existingPending) {
        throw new ConflictException('You already have a pending score submission for this match. Please wait for organizer review.');
      }

      // 9. Create the PENDING submission with canonical bracket scores
      const submission = await tx.matchScoreSubmission.create({
        data: {
          matchId,
          submitterRegistrationId,
          playerOneScore: canonicalPlayerOneScore,
          playerTwoScore: canonicalPlayerTwoScore,
          winnerAOrB: canonicalWinnerAOrB || null,
          outcomeType: resolvedOutcomeType,
          structuredResult: dto.structuredResult ?? undefined,
          screenshotUrl: screenshot || null,
          notes: dto.notes || null,
          status: ScoreSubmissionStatus.PENDING,
        },
        include: {
          submitterRegistration: {
            include: { playerProfile: true },
          },
        },
      });

      return { submission, tournament, canonicalPlayerOneScore, canonicalPlayerTwoScore };
    });

    // Notify organizer about new submission pending review
    try {
      const organizerUserId = result.tournament.organizerProfile?.userId;
      if (organizerUserId) {
        await this.notificationsService.notify(
          organizerUserId,
          'SCORE_SUBMISSION_PENDING',
          'New Score Submission Pending Review',
          `A participant submitted scores (${result.canonicalPlayerOneScore} - ${result.canonicalPlayerTwoScore}) for a match in "${result.tournament.name}". Review required.`,
          { tournamentId: result.tournament.id, matchId }
        );
      }
    } catch (err: any) {
      this.logger.error(`Failed to send organizer notification for score submission: ${err.message}`);
    }

    return {
      status: 'PENDING',
      message: 'Score submitted successfully. Pending organizer approval.',
      submission: result.submission,
    };
  }

  /**
   * Retrieves all score submissions for a match (Organizer or Admin).
   */
  async listMatchSubmissions(matchId: string, user: User) {
    const match = (await this.prisma.bracketMatch.findUnique({
      where: { id: matchId },
      include: {
        stage: { include: { tournament: true } },
        bracket: { include: { tournament: true } },
        swissRound: { include: { stage: { include: { tournament: true } } } },
        roundRobinRound: { include: { stage: { include: { tournament: true } } } },
        group: { include: { stage: { include: { tournament: true } }, tournament: true } },
      },
    })) as any;

    if (!match) {
      throw new NotFoundException(`Match with ID ${matchId} not found`);
    }

    const tournament =
      match.bracket?.tournament ||
      match.stage?.tournament ||
      match.swissRound?.stage?.tournament ||
      match.roundRobinRound?.stage?.tournament ||
      match.group?.tournament ||
      match.group?.stage?.tournament;

    if (!tournament) {
      throw new NotFoundException(`Tournament not found for match ${matchId}`);
    }

    await this.validateOrganizerOrAdmin(this.prisma, tournament, user);

    return this.prisma.matchScoreSubmission.findMany({
      where: { matchId },
      include: {
        submitterRegistration: {
          include: {
            playerProfile: true,
          },
        },
        reviewedByUser: {
          select: {
            id: true,
            displayName: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Approves a pending score submission, completes the match authoritatively, and advances the bracket.
   */
  async approveScoreSubmission(
    matchId: string,
    submissionId: string,
    user: User,
  ) {
    let resolvedTournamentId: string | null = null;
    let approvedSubmission: any = null;

    const result = await this.prisma.$transaction(async (tx) => {
      // 1. Fetch match and tournament
      const match = await tx.bracketMatch.findUnique({
        where: { id: matchId },
        include: {
          stage: { include: { tournament: true } },
          bracket: { include: { tournament: true } },
          swissRound: { include: { stage: { include: { tournament: true } } } },
          roundRobinRound: { include: { stage: { include: { tournament: true } } } },
          group: { include: { stage: { include: { tournament: true } }, tournament: true } },
        },
      });
      if (!match) {
        throw new NotFoundException(`Match with ID ${matchId} not found`);
      }
      const tournament =
        match.bracket?.tournament ||
        (match as any).stage?.tournament ||
        match.swissRound?.stage?.tournament ||
        match.roundRobinRound?.stage?.tournament ||
        (match.group as any)?.tournament ||
        (match.group as any)?.stage?.tournament;

      if (!tournament) {
        throw new NotFoundException(`Tournament not found for match ${matchId}`);
      }

      // 2. Validate organizer/admin
      await this.validateOrganizerOrAdmin(tx, tournament, user);

      // 3. Find submission and verify PENDING
      const submission = await tx.matchScoreSubmission.findUnique({
        where: { id: submissionId },
        include: {
          submitterRegistration: {
            include: { playerProfile: true },
          },
        },
      });
      if (!submission || submission.matchId !== matchId) {
        throw new NotFoundException(`Score submission with ID ${submissionId} not found for match ${matchId}`);
      }
      if (submission.status !== ScoreSubmissionStatus.PENDING) {
        throw new BadRequestException(`Score submission has already been processed (status: ${submission.status}).`);
      }
      if (match.status === MatchStatus.COMPLETED) {
        throw new BadRequestException('Match is already completed.');
      }

      // Check self-approval: The user who submitted the score cannot approve their own submission
      let submitterUserId = submission.submitterRegistration?.playerProfile?.userId || null;
      if (!submitterUserId && submission.submitterRegistration?.teamId) {
        const team = await tx.team.findUnique({
          where: { id: submission.submitterRegistration.teamId },
          include: { ownerPlayerProfile: true },
        });
        if (team?.ownerPlayerProfile?.userId === user.id) {
          submitterUserId = user.id;
        } else {
          const membership = await tx.teamMember.findFirst({
            where: {
              teamId: submission.submitterRegistration.teamId,
              playerProfile: { userId: user.id },
              status: 'ACCEPTED',
            },
          });
          if (membership) {
            submitterUserId = user.id;
          }
        }
      }

      if (submitterUserId === user.id) {
        throw new ForbiddenException('You cannot approve your own score submission.');
      }

      // 4. Mark submission APPROVED
      approvedSubmission = await tx.matchScoreSubmission.update({
        where: { id: submissionId },
        data: {
          status: ScoreSubmissionStatus.APPROVED,
          reviewedAt: new Date(),
          reviewedByUserId: user.id,
        },
      });

      // 5. Complete the match in the exact same transaction
      const outcome = await this.executeCompleteMatchTx(
        tx,
        matchId,
        submission.playerOneScore,
        submission.playerTwoScore,
        user.id,
        (submission.winnerAOrB as 'A' | 'B' | 'draw') || undefined,
        undefined,
        (submission as any).outcomeType,
        (submission as any).structuredResult,
      );
      resolvedTournamentId = outcome.tournamentId;
      return outcome.match;
    });

    await this.postMatchCompletionEffects(
      matchId,
      resolvedTournamentId,
      user.id,
      approvedSubmission.playerOneScore,
      approvedSubmission.playerTwoScore,
    );

    // Notify submitter that their submission was approved
    try {
      const reg = await this.prisma.registration.findUnique({
        where: { id: approvedSubmission.submitterRegistrationId },
        include: { playerProfile: true },
      });
      let submitterUserId = reg?.playerProfile?.userId || null;
      if (!submitterUserId && reg?.teamId) {
        const team = await this.prisma.team.findUnique({
          where: { id: reg.teamId },
          include: { ownerPlayerProfile: true },
        });
        submitterUserId = team?.ownerPlayerProfile?.userId || null;
      }
      if (submitterUserId) {
        const isSubmitterPlayerTwo = Boolean(result?.playerTwoRegistrationId && approvedSubmission.submitterRegistrationId === result.playerTwoRegistrationId);
        const submitterScore = isSubmitterPlayerTwo ? approvedSubmission.playerTwoScore : approvedSubmission.playerOneScore;
        const opponentScore = isSubmitterPlayerTwo ? approvedSubmission.playerOneScore : approvedSubmission.playerTwoScore;

        await this.notificationsService.notify(
          submitterUserId,
          'SCORE_SUBMISSION_APPROVED',
          'Score Submission Approved',
          `Your submitted score (${submitterScore} - ${opponentScore}) has been approved by the organizer.`,
          { tournamentId: resolvedTournamentId ?? undefined, matchId }
        );
      }
    } catch (err: any) {
      this.logger.error(`Failed to send approval notification: ${err.message}`);
    }

    return {
      message: 'Score submission approved and match completed successfully.',
      submission: approvedSubmission,
      match: result,
    };
  }

  /**
   * Rejects a pending score submission. The match remains uncompleted.
   */
  async rejectScoreSubmission(
    matchId: string,
    submissionId: string,
    dto: RejectScoreSubmissionDto,
    user: User,
  ) {
    const { rejectedSubmission, tournamentId } = await this.prisma.$transaction(async (tx) => {
      const match = (await tx.bracketMatch.findUnique({
        where: { id: matchId },
        include: {
          stage: { include: { tournament: true } },
          bracket: { include: { tournament: true } },
          swissRound: { include: { stage: { include: { tournament: true } } } },
          roundRobinRound: { include: { stage: { include: { tournament: true } } } },
          group: { include: { stage: { include: { tournament: true } }, tournament: true } },
        },
      })) as any;
      if (!match) {
        throw new NotFoundException(`Match with ID ${matchId} not found`);
      }
      const tournament =
        match.bracket?.tournament ||
        match.stage?.tournament ||
        match.swissRound?.stage?.tournament ||
        match.roundRobinRound?.stage?.tournament ||
        match.group?.tournament ||
        match.group?.stage?.tournament;

      if (!tournament) {
        throw new NotFoundException(`Tournament not found for match ${matchId}`);
      }

      await this.validateOrganizerOrAdmin(tx, tournament, user);

      const submission = await tx.matchScoreSubmission.findUnique({
        where: { id: submissionId },
      });
      if (!submission || submission.matchId !== matchId) {
        throw new NotFoundException(`Score submission with ID ${submissionId} not found for match ${matchId}`);
      }
      if (submission.status !== ScoreSubmissionStatus.PENDING) {
        throw new BadRequestException(`Score submission has already been processed (status: ${submission.status}).`);
      }

      const updated = await tx.matchScoreSubmission.update({
        where: { id: submissionId },
        data: {
          status: ScoreSubmissionStatus.REJECTED,
          rejectionReason: dto.reason,
          reviewedAt: new Date(),
          reviewedByUserId: user.id,
        },
      });

      return { rejectedSubmission: updated, tournamentId: tournament.id };
    });

    // Notify submitter that their score submission was rejected
    try {
      const reg = await this.prisma.registration.findUnique({
        where: { id: rejectedSubmission.submitterRegistrationId },
        include: { playerProfile: true },
      });
      let submitterUserId = reg?.playerProfile?.userId || null;
      if (!submitterUserId && reg?.teamId) {
        const team = await this.prisma.team.findUnique({
          where: { id: reg.teamId },
          include: { ownerPlayerProfile: true },
        });
        submitterUserId = team?.ownerPlayerProfile?.userId || null;
      }
      if (submitterUserId) {
        await this.notificationsService.notify(
          submitterUserId,
          'SCORE_SUBMISSION_REJECTED',
          'Score Submission Rejected',
          `Your submitted score has been rejected: ${dto.reason}`,
          { tournamentId, matchId }
        );
      }
    } catch (err: any) {
      this.logger.error(`Failed to send rejection notification: ${err.message}`);
    }

    // Record audit log
    await this.auditLogsService.recordLog(
      user.id,
      'SCORE_SUBMISSION_REJECTED',
      'MatchScoreSubmission',
      submissionId,
      { reason: dto.reason, matchId },
      tournamentId,
      matchId,
    );

    return {
      message: 'Score submission rejected.',
      submission: rejectedSubmission,
    };
  }

  /**
   * Shared propagation engine. Handles winner and loser propagation recursively.
   */
  private async propagateMatchResult(
    tx: any,
    currentMatchId: string,
    winnerId: string | null,
    loserId: string | null,
    bracketId: string | null,
    tournamentId: string,
  ): Promise<void> {
    const currentMatch = await tx.bracketMatch.findUnique({
      where: { id: currentMatchId },
    });

    if (!currentMatch) {
      throw new BadRequestException(`Match with ID ${currentMatchId} not found during propagation.`);
    }

    const tournament = await tx.tournament.findUnique({
      where: { id: tournamentId },
      include: { stages: true },
    });

    if (
      currentMatch.swissRoundId ||
      currentMatch.roundRobinRoundId ||
      currentMatch.groupId ||
      (tournament &&
        (tournament.format === TournamentFormat.SWISS ||
          tournament.format === TournamentFormat.ROUND_ROBIN))
    ) {
      // Swiss, Round Robin, and Group Stage matches do not propagate or auto-complete the tournament inside MatchCompletionService
      return;
    }

    // A. Winner Propagation
    if (currentMatch.nextMatchId) {
      const nextMatch = await tx.bracketMatch.findUnique({
        where: { id: currentMatch.nextMatchId },
      });

      if (!nextMatch) {
        throw new BadRequestException(`Next match with ID ${currentMatch.nextMatchId} not found during propagation.`);
      }

      if (nextMatch.status === MatchStatus.COMPLETED) {
        throw new BadRequestException(`Cannot propagate participant to an already completed match ${nextMatch.id}.`);
      }

      // Validation check: No duplicate participant insertion
      if (winnerId) {
        if (currentMatch.nextMatchSlot === NextMatchSlot.PLAYER_ONE) {
          if (nextMatch.playerTwoRegistrationId === winnerId) {
            throw new BadRequestException(
              `Duplicate participant insertion: Participant ${winnerId} is already in PLAYER_TWO slot of target match ${nextMatch.id}.`
            );
          }
          if (nextMatch.playerOneRegistrationId && nextMatch.playerOneRegistrationId !== winnerId) {
            throw new BadRequestException(
              `Propagation into occupied slot: Slot PLAYER_ONE of match ${nextMatch.id} is already occupied by a different participant.`
            );
          }
        } else if (currentMatch.nextMatchSlot === NextMatchSlot.PLAYER_TWO) {
          if (nextMatch.playerOneRegistrationId === winnerId) {
            throw new BadRequestException(
              `Duplicate participant insertion: Participant ${winnerId} is already in PLAYER_ONE slot of target match ${nextMatch.id}.`
            );
          }
          if (nextMatch.playerTwoRegistrationId && nextMatch.playerTwoRegistrationId !== winnerId) {
            throw new BadRequestException(
              `Propagation into occupied slot: Slot PLAYER_TWO of match ${nextMatch.id} is already occupied by a different participant.`
            );
          }
        }
      }

      const nextMatchUpdateData: any = {};
      if (currentMatch.nextMatchSlot === NextMatchSlot.PLAYER_ONE) {
        nextMatchUpdateData.playerOneRegistrationId = winnerId;
      } else if (currentMatch.nextMatchSlot === NextMatchSlot.PLAYER_TWO) {
        nextMatchUpdateData.playerTwoRegistrationId = winnerId;
      }

      // Determine next match status: READY if both players are present, otherwise PENDING
      const p1 = currentMatch.nextMatchSlot === NextMatchSlot.PLAYER_ONE ? winnerId : nextMatch.playerOneRegistrationId;
      const p2 = currentMatch.nextMatchSlot === NextMatchSlot.PLAYER_TWO ? winnerId : nextMatch.playerTwoRegistrationId;

      if (nextMatch.isBye) {
        const nextWinnerId = p1 || p2 || null;
        nextMatchUpdateData.winnerRegistrationId = nextWinnerId;
        nextMatchUpdateData.status = MatchStatus.BYE;
        nextMatchUpdateData.completedAt = new Date();

        await tx.bracketMatch.update({
          where: { id: nextMatch.id },
          data: nextMatchUpdateData,
        });

        // Cascading propagation for BYE
        await this.propagateMatchResult(tx, nextMatch.id, nextWinnerId, null, bracketId, tournamentId);
      } else {
        if (p1 && p2) {
          nextMatchUpdateData.status = MatchStatus.READY;
        } else {
          nextMatchUpdateData.status = MatchStatus.PENDING;
        }

        await tx.bracketMatch.update({
          where: { id: nextMatch.id },
          data: nextMatchUpdateData,
        });
      }
    } else {
      // No nextMatchId means it's the Grand Final (or championship match for Single Elimination / a stage bracket) or Grand Final Reset.
      const tournamentFull = await tx.tournament.findUnique({
        where: { id: tournamentId },
        include: { ruleSet: true, stages: { orderBy: { order: 'asc' } } },
      });

      if (!tournamentFull) {
        throw new BadRequestException(`Tournament with ID ${tournamentId} not found during propagation.`);
      }

      if (bracketId) {
        await tx.bracket.update({
          where: { id: bracketId },
          data: { status: BracketStatus.COMPLETED },
        });
      }

      const stagesList: any[] = tournamentFull.stages || [];
      const currentStage = currentMatch.stageId
        ? stagesList.find((s) => s.id === currentMatch.stageId)
        : null;
      const hasSubsequentStage =
        currentStage && stagesList.some((s) => s.order > currentStage.order);

      if (currentStage && hasSubsequentStage) {
        await tx.tournamentStage.update({
          where: { id: currentStage.id },
          data: { status: TournamentStatus.COMPLETED },
        });
      } else {
        if (currentStage) {
          await tx.tournamentStage.update({
            where: { id: currentStage.id },
            data: { status: TournamentStatus.COMPLETED },
          });
        }
        await tx.tournament.update({
          where: { id: tournamentId },
          data: {
            status: TournamentStatus.COMPLETED,
            championRegistrationId: winnerId,
          },
        });
      }
    }

    // B. Loser Propagation (only if BracketSide == WINNERS)
    if (currentMatch.bracketSide === BracketSide.WINNERS) {
      if (currentMatch.loserNextMatchId) {
        const loserNextMatch = await tx.bracketMatch.findUnique({
          where: { id: currentMatch.loserNextMatchId },
        });

        if (!loserNextMatch) {
          throw new BadRequestException(
            `Loser next match with ID ${currentMatch.loserNextMatchId} not found during propagation.`
          );
        }

        if (loserNextMatch.status === MatchStatus.COMPLETED) {
          throw new BadRequestException(`Cannot propagate participant to an already completed match ${loserNextMatch.id}.`);
        }

        // Validation check: No duplicate participant insertion
        if (loserId) {
          if (currentMatch.loserNextMatchSlot === NextMatchSlot.PLAYER_ONE) {
            if (loserNextMatch.playerTwoRegistrationId === loserId) {
              throw new BadRequestException(
                `Duplicate participant insertion: Participant ${loserId} is already in PLAYER_TWO slot of target match ${loserNextMatch.id}.`
              );
            }
            if (loserNextMatch.playerOneRegistrationId && loserNextMatch.playerOneRegistrationId !== loserId) {
              throw new BadRequestException(
                `Propagation into occupied slot: Slot PLAYER_ONE of match ${loserNextMatch.id} is already occupied by a different participant.`
              );
            }
          } else if (currentMatch.loserNextMatchSlot === NextMatchSlot.PLAYER_TWO) {
            if (loserNextMatch.playerOneRegistrationId === loserId) {
              throw new BadRequestException(
                `Duplicate participant insertion: Participant ${loserId} is already in PLAYER_ONE slot of target match ${loserNextMatch.id}.`
              );
            }
            if (loserNextMatch.playerTwoRegistrationId && loserNextMatch.playerTwoRegistrationId !== loserId) {
              throw new BadRequestException(
                `Propagation into occupied slot: Slot PLAYER_TWO of match ${loserNextMatch.id} is already occupied by a different participant.`
              );
            }
          }
        }

        const loserMatchUpdateData: any = {};
        if (currentMatch.loserNextMatchSlot === NextMatchSlot.PLAYER_ONE) {
          loserMatchUpdateData.playerOneRegistrationId = loserId;
        } else if (currentMatch.loserNextMatchSlot === NextMatchSlot.PLAYER_TWO) {
          loserMatchUpdateData.playerTwoRegistrationId = loserId;
        }

        const lp1 = currentMatch.loserNextMatchSlot === NextMatchSlot.PLAYER_ONE ? loserId : loserNextMatch.playerOneRegistrationId;
        const lp2 = currentMatch.loserNextMatchSlot === NextMatchSlot.PLAYER_TWO ? loserId : loserNextMatch.playerTwoRegistrationId;

        if (loserNextMatch.isBye) {
          const nextWinnerId = lp1 || lp2 || null;
          loserMatchUpdateData.winnerRegistrationId = nextWinnerId;
          loserMatchUpdateData.status = MatchStatus.BYE;
          loserMatchUpdateData.completedAt = new Date();

          await tx.bracketMatch.update({
            where: { id: loserNextMatch.id },
            data: loserMatchUpdateData,
          });

          // Cascading propagation for BYE
          await this.propagateMatchResult(tx, loserNextMatch.id, nextWinnerId, null, bracketId, tournamentId);
        } else {
          if (lp1 && lp2) {
            loserMatchUpdateData.status = MatchStatus.READY;
          } else {
            loserMatchUpdateData.status = MatchStatus.PENDING;
          }

          await tx.bracketMatch.update({
            where: { id: loserNextMatch.id },
            data: loserMatchUpdateData,
          });
        }
      } else {
        // A Winners Bracket match MUST have a loserNextMatchId, unless it's not Double Elimination or we're in Single Elimination.
        const t = await tx.tournament.findUnique({
          where: { id: tournamentId },
        });
        if (t && t.format === 'DOUBLE_ELIMINATION') {
          throw new BadRequestException(`Missing destination for loser propagation in Double Elimination match ${currentMatchId}.`);
        }
      }
    }
  }

  /**
   * Reverts/resets a completed bracket match.
   * Clears score and winner, safely clears downstream slots, and reverses tournament/bracket completion if needed.
   */
  async revertMatch(matchId: string, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      // 1. Fetch match and its tournament context
      const match = await tx.bracketMatch.findUnique({
        where: { id: matchId },
        include: {
          stage: { include: { tournament: { include: { ruleSet: true } } } },
          bracket: {
            include: {
              stage: true,
              tournament: {
                include: {
                  ruleSet: true,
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
                      ruleSet: true,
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
                      ruleSet: true,
                    },
                  },
                },
              },
            },
          },
          group: {
            include: {
              stage: true,
              tournament: { include: { ruleSet: true } },
            },
          },
        },
      });

      if (!match) {
        throw new NotFoundException(`Match with ID ${matchId} not found`);
      }

      const bracket = match.bracket;
      const swissRound = match.swissRound;
      const roundRobinRound = match.roundRobinRound;
      const effectiveStage =
        (match as any).stage ||
        swissRound?.stage ||
        roundRobinRound?.stage ||
        bracket?.stage ||
        (match.group as any)?.stage ||
        null;
      const tournament =
        bracket?.tournament ||
        (match as any).stage?.tournament ||
        swissRound?.stage?.tournament ||
        roundRobinRound?.stage?.tournament ||
        (match.group as any)?.tournament;

      if (!tournament) {
        throw new NotFoundException(`Tournament not found for match ${matchId}`);
      }

      // 2. Validate organizer permissions (organizer or administrator)
      let isAuthorized = false;
      if (tournament.organizerProfileId) {
        const organizer = await tx.organizerProfile.findUnique({
          where: { id: tournament.organizerProfileId },
        });
        if (organizer && organizer.userId === userId) {
          isAuthorized = true;
        }
      }
      if (!isAuthorized && tx.user) {
        const user = await tx.user.findUnique({ where: { id: userId } });
        if (user && user.role === Role.ADMIN) {
          isAuthorized = true;
        }
      }
      if (!isAuthorized) {
        throw new ForbiddenException('Only the tournament organizer or an administrator can perform this action.');
      }

      // 3. Ensure match is currently COMPLETED
      if (match.status !== MatchStatus.COMPLETED) {
        throw new BadRequestException('Match is not completed and cannot be reset/reverted.');
      }

      // 4. Ensure no active dispute
      const activeDispute = await tx.matchDispute.findFirst({
        where: {
          matchId,
          status: { in: ['OPEN', 'UNDER_REVIEW'] },
        },
      });
      if (activeDispute) {
        throw new BadRequestException('Cannot reset a match with an active dispute (OPEN or UNDER_REVIEW). Please resolve the dispute first.');
      }

      // 5. Check downstream matches: winner next match
      if (match.nextMatchId) {
        const nextMatch = await tx.bracketMatch.findUnique({
          where: { id: match.nextMatchId },
        });
        if (nextMatch && nextMatch.status === MatchStatus.COMPLETED) {
          throw new BadRequestException(
            `Cannot reset this match because downstream match ${nextMatch.id} has already been completed. Please reset downstream matches first.`
          );
        }
      }

      // 6. Check downstream matches: loser next match (Double Elimination)
      if (match.loserNextMatchId) {
        const loserNextMatch = await tx.bracketMatch.findUnique({
          where: { id: match.loserNextMatchId },
        });
        if (loserNextMatch && loserNextMatch.status === MatchStatus.COMPLETED) {
          throw new BadRequestException(
            `Cannot reset this match because downstream loser-bracket match ${loserNextMatch.id} has already been completed. Please reset downstream matches first.`
          );
        }
      }

      // 6.5 Check subsequent Swiss round matches
      if (match.swissRound) {
        const subsequentCompletedMatch = await tx.bracketMatch.findFirst({
          where: {
            swissRound: {
              stageId: match.swissRound.stageId,
              roundNumber: { gt: match.swissRound.roundNumber },
            },
            status: MatchStatus.COMPLETED,
          },
        });
        if (subsequentCompletedMatch) {
          throw new BadRequestException(
            `Cannot reset this match because matches in subsequent Swiss round ${subsequentCompletedMatch.round} have already been completed. Please reset subsequent round matches first.`
          );
        }
      }

      // 7. Check Grand Final Reset match
      if (bracket && !match.isGrandFinalReset && match.bracketSide === BracketSide.GRAND_FINAL) {
        const gfResetMatch = await tx.bracketMatch.findFirst({
          where: {
            bracketId: bracket.id,
            bracketSide: BracketSide.GRAND_FINAL,
            isGrandFinalReset: true,
          },
        });
        if (gfResetMatch) {
          if (gfResetMatch.status === MatchStatus.COMPLETED) {
            throw new BadRequestException(
              'Cannot reset Grand Final match because Grand Final Reset match has already been completed. Please reset Grand Final Reset match first.'
            );
          }
          // Remove the uncompleted Grand Final Reset match that was spawned by this match
          await tx.bracketMatch.delete({
            where: { id: gfResetMatch.id },
          });
        }
      }

      // 8. Revert Tournament, Stage, and Bracket completion if completed by this match
      if (tournament.status === TournamentStatus.COMPLETED) {
        await tx.tournament.update({
          where: { id: tournament.id },
          data: {
            status: TournamentStatus.LIVE,
            championRegistrationId: null,
          },
        });
      }

      const isEliminationStage =
        effectiveStage &&
        !match.groupId &&
        !match.roundRobinRoundId &&
        !match.swissRoundId &&
        effectiveStage.format !== TournamentFormat.ROUND_ROBIN &&
        effectiveStage.format !== TournamentFormat.SWISS &&
        effectiveStage.format !== TournamentFormat.GROUP_STAGE_PLAYOFFS;

      if (isEliminationStage && effectiveStage.status === TournamentStatus.COMPLETED) {
        await tx.tournamentStage.update({
          where: { id: effectiveStage.id },
          data: {
            status: TournamentStatus.LIVE,
          },
        });
      }

      if (bracket && bracket.status === BracketStatus.COMPLETED) {
        await tx.bracket.update({
          where: { id: bracket.id },
          data: {
            status: BracketStatus.LIVE,
          },
        });
      }

      // 9. Revert downstream winner match slot
      if (match.nextMatchId) {
        const nextMatch = await tx.bracketMatch.findUnique({
          where: { id: match.nextMatchId },
        });
        if (nextMatch) {
          const nextMatchUpdateData: any = {};
          if (match.nextMatchSlot === NextMatchSlot.PLAYER_ONE) {
            nextMatchUpdateData.playerOneRegistrationId = null;
          } else if (match.nextMatchSlot === NextMatchSlot.PLAYER_TWO) {
            nextMatchUpdateData.playerTwoRegistrationId = null;
          }
          const p1 = match.nextMatchSlot === NextMatchSlot.PLAYER_ONE ? null : nextMatch.playerOneRegistrationId;
          const p2 = match.nextMatchSlot === NextMatchSlot.PLAYER_TWO ? null : nextMatch.playerTwoRegistrationId;
          nextMatchUpdateData.status = (p1 && p2) ? MatchStatus.READY : MatchStatus.PENDING;
          nextMatchUpdateData.winnerRegistrationId = null;

          await tx.bracketMatch.update({
            where: { id: nextMatch.id },
            data: nextMatchUpdateData,
          });
        }
      }

      // 10. Revert downstream loser match slot
      if (match.loserNextMatchId) {
        const loserNextMatch = await tx.bracketMatch.findUnique({
          where: { id: match.loserNextMatchId },
        });
        if (loserNextMatch) {
          const loserMatchUpdateData: any = {};
          if (match.loserNextMatchSlot === NextMatchSlot.PLAYER_ONE) {
            loserMatchUpdateData.playerOneRegistrationId = null;
          } else if (match.loserNextMatchSlot === NextMatchSlot.PLAYER_TWO) {
            loserMatchUpdateData.playerTwoRegistrationId = null;
          }
          const lp1 = match.loserNextMatchSlot === NextMatchSlot.PLAYER_ONE ? null : loserNextMatch.playerOneRegistrationId;
          const lp2 = match.loserNextMatchSlot === NextMatchSlot.PLAYER_TWO ? null : loserNextMatch.playerTwoRegistrationId;
          loserMatchUpdateData.status = (lp1 && lp2) ? MatchStatus.READY : MatchStatus.PENDING;
          loserMatchUpdateData.winnerRegistrationId = null;

          await tx.bracketMatch.update({
            where: { id: loserNextMatch.id },
            data: loserMatchUpdateData,
          });
        }
      }

      // 11. Reset the current match itself
      const resetStatus = (match.playerOneRegistrationId && match.playerTwoRegistrationId)
        ? MatchStatus.READY
        : MatchStatus.PENDING;

      const updatedMatch = await tx.bracketMatch.update({
        where: { id: matchId },
        data: {
          playerOneScore: 0,
          playerTwoScore: 0,
          winnerRegistrationId: null,
          outcomeType: MatchOutcomeType.NORMAL,
          status: resetStatus,
          completedAt: null,
        },
        include: {
          playerOneRegistration: {
            include: { playerProfile: true },
          },
          playerTwoRegistration: {
            include: { playerProfile: true },
          },
          winnerRegistration: {
            include: { playerProfile: true },
          },
        },
      });

      // 12. Recalculate Swiss / Round Robin standings if applicable
      const effectiveStageFormat =
        effectiveStage?.format ??
        (match.groupId ? TournamentFormat.GROUP_STAGE_PLAYOFFS : tournament.format);
      if (match.swissRoundId || effectiveStageFormat === TournamentFormat.SWISS) {
        await this.swissStandingsService.revertStandings(tx, matchId);
      }
      if (
        match.roundRobinRoundId ||
        effectiveStageFormat === TournamentFormat.ROUND_ROBIN ||
        (effectiveStageFormat === TournamentFormat.GROUP_STAGE_PLAYOFFS && match.groupId)
      ) {
        await this.roundRobinStandingsService.updateStandings(tx, matchId);
      }

      // 13. Audit log & Invalidate cache
      await this.auditLogsService
        .recordLog(
          userId,
          'MATCH_RESET',
          'BracketMatch',
          matchId,
          { tournamentId: tournament.id, previousWinner: match.winnerRegistrationId },
          tournament.id,
          matchId,
        )
        .catch(() => {});

      const effectiveStageId =
        effectiveStage?.id ??
        match.stageId ??
        match.bracket?.stageId ??
        match.swissRound?.stageId ??
        match.roundRobinRound?.stageId ??
        (match.group as any)?.stageId ??
        null;

      if (effectiveStageId && (this.cacheService as any)?.invalidateStage) {
        await (this.cacheService as any).invalidateStage(tournament.id, effectiveStageId).catch(() => {});
        await (this.cacheService as any).invalidateBracket?.(tournament.id, effectiveStageId)?.catch?.(() => {});
        await (this.cacheService as any).invalidateTournamentSummary?.(tournament.id)?.catch?.(() => {});
      } else {
        await this.cacheService?.invalidateTournament?.(tournament.id)?.catch?.(() => {});
      }

      return updatedMatch;
    });
  }

  /**
   * Alias for revertMatch to support reset and revert terminology interchangeably.
   */
  async resetMatch(matchId: string, userId: string) {
    return this.revertMatch(matchId, userId);
  }

  /**
   * Retrieves a single match by its ID.
   */
  async findOne(matchId: string) {
    const isUuid = (str: any) => typeof str === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(str);
    const match = isUuid(matchId)
      ? await this.prisma.bracketMatch.findUnique({
          where: { id: matchId },
          include: {
            playerOneRegistration: {
              include: { playerProfile: true },
            },
            playerTwoRegistration: {
              include: { playerProfile: true },
            },
            winnerRegistration: {
              include: { playerProfile: true },
            },
            schedules: {
              include: { venue: true },
            },
          },
        }).catch(() => null)
      : null;

    if (!match) {
      throw new NotFoundException(`Match with ID ${matchId} not found`);
    }

    return match;
  }

  /**
   * Retrieves all matches for a given bracket ID.
   */
  async findByBracketId(bracketId: string) {
    const bracket = await this.prisma.bracket.findUnique({
      where: { id: bracketId },
    });

    if (!bracket) {
      throw new NotFoundException(`Bracket with ID ${bracketId} not found`);
    }

    return this.prisma.bracketMatch.findMany({
      where: { bracketId },
      orderBy: [
        { round: 'asc' },
        { matchNumber: 'asc' },
      ],
      include: {
        playerOneRegistration: {
          include: { playerProfile: true },
        },
        playerTwoRegistration: {
          include: { playerProfile: true },
        },
        winnerRegistration: {
          include: { playerProfile: true },
        },
        schedules: {
          include: { venue: true },
        },
      },
    });
  }
}
