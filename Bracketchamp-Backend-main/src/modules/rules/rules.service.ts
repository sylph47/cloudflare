import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  Logger,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { CreateRuleSetDto } from './dto/create-rule-set.dto';
import { UpdateRuleSetDto } from './dto/update-rule-set.dto';
import { StageConfigStatus } from '@prisma/client';
import { resolveCanonicalGameRule, validateStageRules } from './game-rules.validator';
import { GamesService } from '../games/games.service';

@Injectable()
export class RulesService {
  private readonly logger = new Logger(RulesService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly gamesService?: GamesService,
  ) {}

  async resolveAndValidateStageRules(params: {
    gameTitle?: string | null;
    stageFormat?: string | null;
    matchFormat?: string | null;
    allowDraws?: boolean | null;
    groupCount?: number | null;
    qualifiersPerGroup?: number | null;
    playoffFormat?: string | null;
  }) {
    const resolvedGame = this.gamesService
      ? await this.gamesService.resolveGameRule(params.gameTitle)
      : resolveCanonicalGameRule(params.gameTitle);

    validateStageRules({
      gameTitle: params.gameTitle,
      stageFormat: params.stageFormat,
      matchFormat: params.matchFormat,
      allowDraws: params.allowDraws,
      groupCount: params.groupCount,
      qualifiersPerGroup: params.qualifiersPerGroup,
      playoffFormat: params.playoffFormat,
      supportsDraws: resolvedGame.supportsDraws,
      supportsBestOf: resolvedGame.supportsBestOf,
      allowedMatchFormats: resolvedGame.allowedMatchFormats,
      isCustom: resolvedGame.isCustom,
      gameName: resolvedGame.name,
    });
  }

  /**
   * Helper to retrieve tournament and verify that the user is the organizer.
   */
  private async getTournamentAndVerifyOrganizer(tournamentId: string, userId: string) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        organizerProfile: true,
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    if (!tournament.organizerProfile || tournament.organizerProfile.userId !== userId) {
      throw new ForbiddenException('Only the tournament organizer can perform this action.');
    }

    return tournament;
  }

  private buildRuleSetFields(dto: CreateRuleSetDto | UpdateRuleSetDto) {
    return {
      matchFormat: dto.matchFormat,
      seedingMethod: dto.seedingMethod,
      scoreReporting: dto.scoreReporting,
      byePlacement: dto.byePlacement,
      tiebreakMethod: dto.tiebreakMethod,
      allowDraws: dto.allowDraws,
      allowRematches: dto.allowRematches,
      allowThirdPlaceMatch: dto.allowThirdPlaceMatch,
      checkInRequired: dto.checkInRequired,
      autoAdvanceOnForfeit: dto.autoAdvanceOnForfeit,
      disputeWindowMinutes: dto.disputeWindowMinutes,
      maxTimeoutMinutes: dto.maxTimeoutMinutes,
      requireScreenshotEvidence: dto.requireScreenshotEvidence,
      requireOfficialApproval: dto.requireOfficialApproval,
      grandFinalResetEnabled: dto.grandFinalResetEnabled,
      swissRounds: dto.swissRounds,
      swissByePoints: dto.swissByePoints,
      swissWinPoints: dto.swissWinPoints,
      swissDrawPoints: dto.swissDrawPoints,
      swissLossPoints: dto.swissLossPoints,
      swissPairingMethod: dto.swissPairingMethod,
      roundRobinType: dto.roundRobinType,
      rrWinPoints: dto.rrWinPoints,
      rrDrawPoints: dto.rrDrawPoints,
      rrLossPoints: dto.rrLossPoints,
      rrHomeAway: dto.rrHomeAway,
      groupCount: dto.groupCount,
      qualifiersPerGroup: dto.qualifiersPerGroup,
      playoffFormat: dto.playoffFormat,
    };
  }

  /**
   * Create a Rule Set for a tournament.
   */
  async create(tournamentId: string, userId: string, dto: CreateRuleSetDto) {
    const tournament = await this.getTournamentAndVerifyOrganizer(tournamentId, userId);

    let effectiveFormat: string = tournament.format;
    if (tournament.format === 'MULTI_STAGE' && this.prisma.tournamentStage?.findFirst) {
      const stage1 = await this.prisma.tournamentStage.findFirst({
        where: { tournamentId },
        orderBy: { order: 'asc' },
      });
      if (stage1?.format) {
        effectiveFormat = stage1.format;
      }
    }

    await this.resolveAndValidateStageRules({
      gameTitle: tournament.gameTitle,
      stageFormat: effectiveFormat,
      matchFormat: dto.matchFormat ?? null,
      allowDraws: dto.allowDraws ?? false,
      groupCount: dto.groupCount ?? null,
      qualifiersPerGroup: dto.qualifiersPerGroup ?? null,
      playoffFormat: dto.playoffFormat ?? null,
    });

    const existingRuleSet = await this.prisma.tournamentRuleSet.findUnique({
      where: { tournamentId },
    });

    if (existingRuleSet) {
      throw new ConflictException(
        'A rule set already exists for this tournament. Please update the existing rule set instead.',
      );
    }

    return this.prisma.tournamentRuleSet.create({
      data: {
        tournamentId,
        ...this.buildRuleSetFields(dto),
      },
    });
  }

  /**
   * Get the Rule Set for a tournament (Public read access)
   */
  async findOne(tournamentId: string) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    const ruleSet = await this.prisma.tournamentRuleSet.findUnique({
      where: { tournamentId },
    });

    if (!ruleSet) {
      throw new NotFoundException(`Rule set for tournament ID ${tournamentId} not found`);
    }

    return ruleSet;
  }

  /**
   * Update the Rule Set for a tournament.
   */
  async update(tournamentId: string, userId: string, dto: UpdateRuleSetDto) {
    const tournament = await this.getTournamentAndVerifyOrganizer(tournamentId, userId);

    const ruleSet = await this.prisma.tournamentRuleSet.findUnique({
      where: { tournamentId },
    });

    if (!ruleSet) {
      throw new NotFoundException(`Rule set for tournament ID ${tournamentId} not found`);
    }

    let effectiveFormat: string = tournament.format;
    if (tournament.format === 'MULTI_STAGE' && this.prisma.tournamentStage?.findFirst) {
      const stage1 = await this.prisma.tournamentStage.findFirst({
        where: { tournamentId },
        orderBy: { order: 'asc' },
      });
      if (stage1?.format) {
        effectiveFormat = stage1.format;
      }
    }

    const targetMatchFormat =
      dto.matchFormat !== undefined ? dto.matchFormat : ruleSet.matchFormat;
    const targetAllowDraws =
      dto.allowDraws !== undefined ? dto.allowDraws : ruleSet.allowDraws;
    const targetGroupCount =
      dto.groupCount !== undefined ? dto.groupCount : (ruleSet.groupCount ?? null);
    const targetQualifiersPerGroup =
      dto.qualifiersPerGroup !== undefined
        ? dto.qualifiersPerGroup
        : (ruleSet.qualifiersPerGroup ?? null);
    const targetPlayoffFormat =
      dto.playoffFormat !== undefined ? dto.playoffFormat : (ruleSet.playoffFormat ?? null);

    await this.resolveAndValidateStageRules({
      gameTitle: tournament.gameTitle,
      stageFormat: effectiveFormat,
      matchFormat: targetMatchFormat,
      allowDraws: targetAllowDraws,
      groupCount: targetGroupCount,
      qualifiersPerGroup: targetQualifiersPerGroup,
      playoffFormat: targetPlayoffFormat,
    });

    return this.prisma.tournamentRuleSet.update({
      where: { tournamentId },
      data: this.buildRuleSetFields(dto),
    });
  }

  /**
   * Delete the Rule Set for a tournament.
   */
  async delete(tournamentId: string, userId: string) {
    await this.getTournamentAndVerifyOrganizer(tournamentId, userId);

    const ruleSet = await this.prisma.tournamentRuleSet.findUnique({
      where: { tournamentId },
    });

    if (!ruleSet) {
      throw new NotFoundException(`Rule set for tournament ID ${tournamentId} not found`);
    }

    await this.prisma.tournamentRuleSet.delete({
      where: { tournamentId },
    });

    return { message: 'Rule set deleted successfully' };
  }

  /**
   * Get the rule set for a specific tournament stage.
   */
  async getStageRules(tournamentId: string, stageId: string) {
    const stage = await this.prisma.tournamentStage.findFirst({
      where: { id: stageId, tournamentId },
      include: { ruleSet: true },
    });

    if (!stage) {
      throw new NotFoundException(`Stage with ID ${stageId} not found for tournament ${tournamentId}`);
    }

    return {
      stageId: stage.id,
      tournamentId: stage.tournamentId,
      name: stage.name,
      order: stage.order,
      format: stage.format,
      status: stage.status,
      configStatus: stage.configStatus,
      ruleSet: stage.ruleSet,
    };
  }

  /**
   * Create or update a rule set for a specific tournament stage before its matches are generated.
   */
  async upsertStageRules(
    tournamentId: string,
    stageId: string,
    userId: string,
    dto: CreateRuleSetDto | UpdateRuleSetDto,
  ) {
    const tournament = await this.getTournamentAndVerifyOrganizer(tournamentId, userId);

    const stage = await this.prisma.tournamentStage.findFirst({
      where: { id: stageId, tournamentId },
      include: {
        ruleSet: true,
        bracket: true,
        _count: {
          select: {
            groups: true,
            matches: true,
            roundRobinRounds: true,
            swissRounds: true,
            pairingHistories: true,
          },
        },
      },
    });

    if (!stage) {
      throw new NotFoundException(`Stage with ID ${stageId} not found for tournament ${tournamentId}`);
    }

    const hasGeneratedArtifacts =
      stage.status !== 'DRAFT' ||
      Boolean(stage.bracket) ||
      stage._count.groups > 0 ||
      stage._count.matches > 0 ||
      stage._count.roundRobinRounds > 0 ||
      stage._count.swissRounds > 0 ||
      stage._count.pairingHistories > 0;

    if (hasGeneratedArtifacts) {
      throw new ConflictException(
        `Cannot modify rules for stage "${stage.name}" because matches, groups, or brackets have already been generated or the stage has started.`,
      );
    }

    const existing = stage.ruleSet;
    const targetMatchFormat =
      dto.matchFormat !== undefined ? dto.matchFormat : (existing?.matchFormat ?? 'BO1');
    const targetAllowDraws =
      dto.allowDraws !== undefined ? dto.allowDraws : (existing?.allowDraws ?? false);
    const targetGroupCount =
      dto.groupCount !== undefined ? dto.groupCount : (existing?.groupCount ?? null);
    const targetQualifiersPerGroup =
      dto.qualifiersPerGroup !== undefined
        ? dto.qualifiersPerGroup
        : (existing?.qualifiersPerGroup ?? stage.qualifiersPerGroup ?? null);
    const targetPlayoffFormat =
      dto.playoffFormat !== undefined ? dto.playoffFormat : (existing?.playoffFormat ?? null);

    await this.resolveAndValidateStageRules({
      gameTitle: tournament.gameTitle,
      stageFormat: stage.format,
      matchFormat: targetMatchFormat,
      allowDraws: targetAllowDraws,
      groupCount: targetGroupCount,
      qualifiersPerGroup: targetQualifiersPerGroup,
      playoffFormat: targetPlayoffFormat,
    });

    const fields = this.buildRuleSetFields(dto);

    return this.prisma.$transaction(async (tx) => {
      const savedRuleSet = existing
        ? await tx.tournamentStageRuleSet.update({
            where: { stageId: stage.id },
            data: fields,
          })
        : await tx.tournamentStageRuleSet.create({
            data: {
              stageId: stage.id,
              ...fields,
              matchFormat: targetMatchFormat as any,
              allowDraws: targetAllowDraws,
            },
          });

      await tx.tournamentStage.update({
        where: { id: stage.id },
        data: {
          configStatus: StageConfigStatus.CONFIGURED,
          qualifiersPerGroup: targetQualifiersPerGroup ?? undefined,
        },
      });

      return savedRuleSet;
    });
  }
}
