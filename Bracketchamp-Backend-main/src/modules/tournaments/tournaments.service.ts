import { Injectable, NotFoundException, ForbiddenException, ConflictException, Logger, BadRequestException, Optional } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  Tournament,
  TournamentStatus,
  TournamentVisibility,
  TournamentFormat,
  TournamentType,
  RegistrationStatus,
  SeedingMethod,
  MatchStatus,
  BracketStatus,
  MatchFormat,
  StageConfigStatus,
  StageParticipantSource,
  StageParticipantStatus,
  StageQualificationRule,
  StageSeedingOption,
} from '@prisma/client';
import { CreateTournamentDto, CreateTournamentStageDto } from './dto/create-tournament.dto';
import { UpdateTournamentDto, UpdateTournamentStageDto, ConfigureStageDto } from './dto/update-tournament.dto';
import { RoundRobinFixtureService } from '../round-robin/round-robin-fixture.service';
import { RoundRobinStandingsService } from '../round-robin/round-robin-standings.service';
import { RoundRobinTieBreakerService } from '../round-robin/round-robin-tiebreaker.service';
import { BracketsService } from '../brackets/brackets.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { WebhookEvent } from '../webhooks/dto/create-webhook.dto';
import { CacheService } from '../cache/cache.service';
import { CacheKeys } from '../cache/cache.keys';
import { ConfigService } from '@nestjs/config';
import { resolveCanonicalGameRule, validateStageRules } from '../rules/game-rules.validator';
import { GamesService } from '../games/games.service';
import { GamesPlayedService } from '../profiles/games-played.service';

@Injectable()
export class TournamentsService {
  private readonly logger = new Logger(TournamentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly roundRobinFixtureService: RoundRobinFixtureService,
    private readonly roundRobinStandingsService: RoundRobinStandingsService,
    private readonly bracketsService: BracketsService,
    private readonly auditLogsService: AuditLogsService,
    private readonly webhooksService: WebhooksService,
    private readonly cacheService: CacheService,
    private readonly configService: ConfigService,
    @Optional() private readonly gamesService?: GamesService,
    @Optional() private readonly roundRobinTieBreakerService?: RoundRobinTieBreakerService,
    @Optional() private readonly gamesPlayedService?: GamesPlayedService,
  ) {}

  private slugify(text: string): string {
    return text
      .toString()
      .toLowerCase()
      .trim()
      .replace(/\s+/g, '-')           // Replace spaces with -
      .replace(/[^\w\-]+/g, '')       // Remove all non-word chars
      .replace(/\-\-+/g, '-')         // Replace multiple - with single -
      .replace(/^-+/, '')             // Trim - from start of text
      .replace(/-+$/, '');            // Trim - from end of text
  }

  private validateGroupStagePlayoffs(
    format?: TournamentFormat,
    groupCount?: number,
    qualifiersPerGroup?: number,
    playoffFormat?: TournamentFormat,
  ) {
    if (format === 'GROUP_STAGE_PLAYOFFS') {
      if (groupCount === undefined || groupCount === null) {
        throw new BadRequestException('groupCount is required for GROUP_STAGE_PLAYOFFS format');
      }
      if (groupCount < 2) {
        throw new BadRequestException('groupCount must be at least 2');
      }
      if (qualifiersPerGroup === undefined || qualifiersPerGroup === null) {
        throw new BadRequestException('qualifiersPerGroup is required for GROUP_STAGE_PLAYOFFS format');
      }
      if (qualifiersPerGroup < 1) {
        throw new BadRequestException('qualifiersPerGroup must be at least 1');
      }
      if (!playoffFormat) {
        throw new BadRequestException('playoffFormat is required for GROUP_STAGE_PLAYOFFS format');
      }
      if (playoffFormat !== 'SINGLE_ELIMINATION' && playoffFormat !== 'DOUBLE_ELIMINATION') {
        throw new BadRequestException('playoffFormat must be either SINGLE_ELIMINATION or DOUBLE_ELIMINATION');
      }

      const totalQualifiers = groupCount * qualifiersPerGroup;
      const allowedQualifiers = [4, 8, 16, 32, 64];
      if (!allowedQualifiers.includes(totalQualifiers)) {
        throw new BadRequestException(
          `Total qualifiers (${groupCount} groups × ${qualifiersPerGroup} qualifiers = ${totalQualifiers}) must be supported by playoff engines (4, 8, 16, 32, or 64).`
        );
      }
    }
  }

  private async resolveGameRuleMeta(gameTitle?: string | null) {
    return this.gamesService
      ? await this.gamesService.resolveGameRule(gameTitle)
      : resolveCanonicalGameRule(gameTitle);
  }

  private resolveDefaultMatchFormatFromGame(canonical: {
    supportsBestOf?: boolean;
    defaultMatchFormat?: string;
  }): MatchFormat {
    if (canonical?.supportsBestOf && canonical.defaultMatchFormat) {
      const fmt = canonical.defaultMatchFormat as string;
      if (fmt === 'BO3') return MatchFormat.BO3;
      if (fmt === 'BO5') return MatchFormat.BO5;
      if (fmt === 'BO7') return MatchFormat.BO7;
    }
    return MatchFormat.BO1;
  }

  private normalizeParticipantSource(
    value: unknown,
    order: number,
  ): StageParticipantSource {
    if (typeof value === 'string') {
      const upper = value.trim().toUpperCase();
      if (upper === 'REGISTRATION_POOL') return StageParticipantSource.REGISTRATION_POOL;
      if (upper === 'PREVIOUS_STAGE') return StageParticipantSource.PREVIOUS_STAGE;
      if (upper === 'MANUAL') return StageParticipantSource.MANUAL;
    }
    return order <= 1
      ? StageParticipantSource.REGISTRATION_POOL
      : StageParticipantSource.PREVIOUS_STAGE;
  }

  private normalizeQualificationRule(value: unknown): {
    rule: StageQualificationRule | null;
    inferredCount?: number;
  } {
    if (value === null || value === undefined || value === '' || value === 'none') {
      return { rule: null };
    }
    if (typeof value === 'string') {
      const upper = value.trim().toUpperCase();
      if (upper === 'TOP_OVERALL' || upper === 'TOP_N') {
        return { rule: StageQualificationRule.TOP_OVERALL };
      }
      if (upper === 'TOP_PER_GROUP') {
        return { rule: StageQualificationRule.TOP_PER_GROUP };
      }
      if (upper === 'TOP_PERCENTAGE') {
        return { rule: StageQualificationRule.TOP_PERCENTAGE };
      }
      if (upper === 'CUSTOM') {
        return { rule: StageQualificationRule.CUSTOM };
      }
      const topMatch = /^TOP_(\d+)$/.exec(upper);
      if (topMatch) {
        return {
          rule: StageQualificationRule.TOP_OVERALL,
          inferredCount: parseInt(topMatch[1], 10),
        };
      }
    }
    return { rule: StageQualificationRule.CUSTOM };
  }

  private normalizeSeedingOption(value: unknown): StageSeedingOption {
    if (typeof value === 'string') {
      const upper = value.trim().toUpperCase();
      if (upper === 'PRESERVE') return StageSeedingOption.PRESERVE;
      if (upper === 'RESEED') return StageSeedingOption.RESEED;
      if (upper === 'RANDOM') return StageSeedingOption.RANDOM;
      if (upper === 'CROSS_GROUP') return StageSeedingOption.CROSS_GROUP;
    }
    return StageSeedingOption.PRESERVE;
  }

  private buildRuleSetPayload(
    ruleSet: any,
    effectiveMatchFormat: MatchFormat,
    settingsCheckInRequired?: boolean,
    fallbackGroupFields?: {
      groupCount?: number;
      qualifiersPerGroup?: number;
      playoffFormat?: TournamentFormat;
    },
  ) {
    const scoreReporting = ruleSet?.scoreReporting || 'ORGANIZER_ONLY';
    return {
      matchFormat: effectiveMatchFormat,
      seedingMethod: ruleSet?.seedingMethod || 'RANDOM',
      scoreReporting,
      byePlacement: ruleSet?.byePlacement || 'TOP_SEED',
      tiebreakMethod: ruleSet?.tiebreakMethod || 'NONE',
      allowDraws: ruleSet?.allowDraws ?? false,
      allowRematches: ruleSet?.allowRematches ?? false,
      allowThirdPlaceMatch: ruleSet?.allowThirdPlaceMatch ?? false,
      checkInRequired: ruleSet?.checkInRequired ?? (settingsCheckInRequired ?? false),
      autoAdvanceOnForfeit: ruleSet?.autoAdvanceOnForfeit ?? true,
      disputeWindowMinutes: ruleSet?.disputeWindowMinutes ?? 15,
      maxTimeoutMinutes: ruleSet?.maxTimeoutMinutes ?? 10,
      requireScreenshotEvidence: ruleSet?.requireScreenshotEvidence ?? false,
      requireOfficialApproval:
        ruleSet?.requireOfficialApproval ??
        (scoreReporting === 'BOTH_PLAYERS' ||
        scoreReporting === 'PLAYER_ONLY' ||
        scoreReporting === 'CAPTAIN_ONLY'),
      grandFinalResetEnabled: ruleSet?.grandFinalResetEnabled ?? true,
      swissRounds: ruleSet?.swissRounds ?? 5,
      swissByePoints: ruleSet?.swissByePoints ?? 1.0,
      swissWinPoints: ruleSet?.swissWinPoints ?? 1.0,
      swissDrawPoints: ruleSet?.swissDrawPoints ?? 0.5,
      swissLossPoints: ruleSet?.swissLossPoints ?? 0.0,
      swissPairingMethod: ruleSet?.swissPairingMethod ?? 'DUTCH',
      roundRobinType: ruleSet?.roundRobinType ?? 'SINGLE',
      rrWinPoints: ruleSet?.rrWinPoints ?? 3.0,
      rrDrawPoints: ruleSet?.rrDrawPoints ?? 1.0,
      rrLossPoints: ruleSet?.rrLossPoints ?? 0.0,
      rrHomeAway: ruleSet?.rrHomeAway ?? false,
      groupCount: ruleSet?.groupCount ?? fallbackGroupFields?.groupCount ?? null,
      qualifiersPerGroup:
        ruleSet?.qualifiersPerGroup ?? fallbackGroupFields?.qualifiersPerGroup ?? null,
      playoffFormat: ruleSet?.playoffFormat ?? fallbackGroupFields?.playoffFormat ?? null,
    };
  }

  private isStageLocked(stage: any): boolean {
    if (!stage) return false;
    if (stage.status && stage.status !== 'DRAFT') return true;
    if (stage.bracket) return true;
    const c = stage._count || {};
    return (
      (c.groups ?? 0) > 0 ||
      (c.matches ?? 0) > 0 ||
      (c.roundRobinRounds ?? 0) > 0 ||
      (c.swissRounds ?? 0) > 0 ||
      (c.pairingHistories ?? 0) > 0
    );
  }

  private areStageValuesEqual(a: unknown, b: unknown): boolean {
    if (Object.is(a, b)) return true;
    if (a === null || b === null || a === undefined || b === undefined) {
      return a === b;
    }
    if (typeof a !== typeof b) return false;
    if (a instanceof Date && b instanceof Date) {
      return a.getTime() === b.getTime();
    }
    if (Array.isArray(a) || Array.isArray(b)) {
      if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
        return false;
      }
      return a.every((item, idx) => this.areStageValuesEqual(item, b[idx]));
    }
    if (typeof a === 'object' && typeof b === 'object') {
      const objA = a as Record<string, unknown>;
      const objB = b as Record<string, unknown>;
      const keysA = Object.keys(objA).filter((k) => objA[k] !== undefined);
      const keysB = Object.keys(objB).filter((k) => objB[k] !== undefined);
      if (keysA.length !== keysB.length) return false;
      return keysA.every(
        (k) => keysB.includes(k) && this.areStageValuesEqual(objA[k], objB[k]),
      );
    }
    return false;
  }

  private getLockedStageModifiedFields(
    stDto: UpdateTournamentStageDto,
    resolvedOrder: number,
    existing: any,
  ): string[] {
    const changedFields: string[] = [];

    if (stDto.format !== undefined && stDto.format !== existing.format) {
      changedFields.push('format');
    }
    if (stDto.order !== undefined && stDto.order !== existing.order) {
      changedFields.push('order');
    }
    if (stDto.name !== undefined && stDto.name !== existing.name) {
      changedFields.push('name');
    }
    if (stDto.configStatus !== undefined && stDto.configStatus !== existing.configStatus) {
      changedFields.push('configStatus');
    }

    const hasIncomingStageOptions =
      stDto.stageOptions !== undefined || stDto.options !== undefined;
    if (hasIncomingStageOptions) {
      const incomingStageOptions =
        stDto.stageOptions !== undefined ? stDto.stageOptions : stDto.options;
      if (
        !this.areStageValuesEqual(
          incomingStageOptions ?? null,
          existing.stageOptions ?? null,
        )
      ) {
        changedFields.push('stageOptions');
      }
    }

    if (stDto.qualificationRule !== undefined) {
      const incomingRule = this.normalizeQualificationRule(stDto.qualificationRule).rule;
      if (incomingRule !== (existing.qualificationRule ?? null)) {
        changedFields.push('qualificationRule');
      }
    }

    if (
      stDto.qualificationCount !== undefined &&
      (stDto.qualificationCount ?? null) !== (existing.qualificationCount ?? null)
    ) {
      changedFields.push('qualificationCount');
    }

    if (
      stDto.qualifiersPerGroup !== undefined &&
      (stDto.qualifiersPerGroup ?? null) !== (existing.qualifiersPerGroup ?? null)
    ) {
      changedFields.push('qualifiersPerGroup');
    }

    if (stDto.participantSource !== undefined) {
      const incomingSource = this.normalizeParticipantSource(
        stDto.participantSource,
        resolvedOrder,
      );
      if (incomingSource !== existing.participantSource) {
        changedFields.push('participantSource');
      }
    }

    if (stDto.seedingOption !== undefined) {
      const incomingSeeding = this.normalizeSeedingOption(stDto.seedingOption);
      if (incomingSeeding !== existing.seedingOption) {
        changedFields.push('seedingOption');
      }
    }

    if (stDto.ruleSet !== undefined) {
      if (stDto.ruleSet === null) {
        if (existing.ruleSet !== null && existing.ruleSet !== undefined) {
          changedFields.push('ruleSet');
        }
      } else {
        const incomingEntries = Object.entries(stDto.ruleSet).filter(
          ([, v]) => v !== undefined,
        );
        if (incomingEntries.length > 0) {
          const differs =
            !existing.ruleSet ||
            incomingEntries.some(
              ([k, v]) => !this.areStageValuesEqual(v, existing.ruleSet[k]),
            );
          if (differs) {
            changedFields.push('ruleSet');
          }
        }
      }
    }

    return changedFields;
  }

  private serializeStagesForMetadata(stages: any[]) {
    return stages.map((s: any) => ({
      id: s.id,
      name: s.name,
      order: s.order,
      format: s.format,
      status: s.status,
      configStatus: s.configStatus,
      participantSource: s.participantSource,
      qualificationRule: s.qualificationRule ?? null,
      qualificationCount: s.qualificationCount ?? null,
      qualifiersPerGroup: s.qualifiersPerGroup ?? null,
      seedingOption: s.seedingOption,
      ...(s.stageOptions !== undefined && s.stageOptions !== null
        ? { stageOptions: s.stageOptions, options: s.stageOptions }
        : {}),
      ...(s.ruleSet ? { ruleSet: s.ruleSet } : {}),
    }));
  }

  async create(userId: string, dto: CreateTournamentDto) {
    // 1. Verify user has an Organizer Profile
    const organizer = await this.prisma.organizerProfile.findUnique({
      where: { userId },
    });

    if (!organizer) {
      throw new ForbiddenException('Only users with an Organizer profile can create tournaments. Please create an Organizer profile first.');
    }

    // 2. Handle slug generation
    let baseSlug = dto.slug ? this.slugify(dto.slug) : this.slugify(dto.name);
    if (!baseSlug) {
      baseSlug = 'tournament';
    }

    let slug = baseSlug;
    let collision = true;
    let counter = 0;
    while (collision && counter < 10) {
      const existing = await this.prisma.tournament.findUnique({
        where: { slug },
      });
      if (!existing) {
        collision = false;
      } else {
        counter++;
        slug = `${baseSlug}-${Math.random().toString(36).substring(2, 6)}`;
      }
    }

    const { settings, branding, metadata, stages, groupCount, qualifiersPerGroup, playoffFormat, ruleSet, stageOptions: topLevelStageOptions, ...tournamentData } = dto;
    const gameRule = await this.resolveGameRuleMeta(tournamentData.gameTitle);
    const defaultGameMatchFormat = this.resolveDefaultMatchFormatFromGame(gameRule);

    // Validate top-level GROUP_STAGE_PLAYOFFS if applicable
    this.validateGroupStagePlayoffs(dto.format, groupCount, qualifiersPerGroup, playoffFormat);

    // Validate stages ordering and stage-level rule sets
    const sortedStages: CreateTournamentStageDto[] = Array.isArray(stages) && stages.length > 0
      ? [...stages]
          .map((s, idx) => ({ ...s, order: s.order ?? idx + 1 }))
          .sort((a, b) => a.order - b.order)
      : [];

    if (sortedStages.length > 0) {
      const seenOrders = new Set<number>();
      for (const s of sortedStages) {
        if (seenOrders.has(s.order)) {
          throw new BadRequestException(`Duplicate stage order detected: ${s.order}`);
        }
        seenOrders.add(s.order);
      }
    }

    // Resolve Stage 1 / top-level effective matchFormat and validate
    const stage1 = sortedStages[0];
    const stage1RuleInput = stage1?.ruleSet ?? ruleSet;
    const effectiveMatchFormat: MatchFormat =
      (stage1RuleInput?.matchFormat as MatchFormat) || defaultGameMatchFormat;

    if (sortedStages.length > 0) {
      // Validate Stage 1 strictly (always configured at creation)
      validateStageRules({
        gameTitle: tournamentData.gameTitle,
        stageFormat: stage1.format,
        matchFormat: effectiveMatchFormat,
        allowDraws: stage1RuleInput?.allowDraws ?? false,
        groupCount: stage1RuleInput?.groupCount ?? (stage1.format === 'GROUP_STAGE_PLAYOFFS' ? groupCount : undefined),
        qualifiersPerGroup:
          stage1RuleInput?.qualifiersPerGroup ??
          stage1.qualifiersPerGroup ??
          (stage1.format === 'GROUP_STAGE_PLAYOFFS' ? qualifiersPerGroup : undefined),
        playoffFormat: stage1RuleInput?.playoffFormat ?? (stage1.format === 'GROUP_STAGE_PLAYOFFS' ? playoffFormat : undefined),
        supportsDraws: gameRule.supportsDraws,
        supportsBestOf: gameRule.supportsBestOf,
        allowedMatchFormats: gameRule.allowedMatchFormats,
        isCustom: gameRule.isCustom,
        gameName: gameRule.name,
      });

      // Validate Stages 2..N ONLY if explicitly configured (with ruleSet); otherwise keep PENDING_CONFIG without copying Stage 1
      for (let i = 1; i < sortedStages.length; i++) {
        const laterStage = sortedStages[i];
        if (laterStage.ruleSet && Object.keys(laterStage.ruleSet).length > 0) {
          const laterMatchFormat =
            (laterStage.ruleSet.matchFormat as MatchFormat) || defaultGameMatchFormat;
          validateStageRules({
            gameTitle: tournamentData.gameTitle,
            stageFormat: laterStage.format,
            matchFormat: laterMatchFormat,
            allowDraws: laterStage.ruleSet.allowDraws ?? false,
            groupCount: laterStage.ruleSet.groupCount ?? null,
            qualifiersPerGroup:
              laterStage.ruleSet.qualifiersPerGroup ?? laterStage.qualifiersPerGroup ?? null,
            playoffFormat: laterStage.ruleSet.playoffFormat ?? null,
            supportsDraws: gameRule.supportsDraws,
            supportsBestOf: gameRule.supportsBestOf,
            allowedMatchFormats: gameRule.allowedMatchFormats,
            isCustom: gameRule.isCustom,
            gameName: gameRule.name,
          });
        }
      }
    } else {
      // Single-stage tournament validation
      validateStageRules({
        gameTitle: tournamentData.gameTitle,
        stageFormat: dto.format || TournamentFormat.SINGLE_ELIMINATION,
        matchFormat: effectiveMatchFormat,
        allowDraws: ruleSet?.allowDraws ?? false,
        groupCount: ruleSet?.groupCount ?? groupCount ?? null,
        qualifiersPerGroup: ruleSet?.qualifiersPerGroup ?? qualifiersPerGroup ?? null,
        playoffFormat: ruleSet?.playoffFormat ?? playoffFormat ?? null,
        supportsDraws: gameRule.supportsDraws,
        supportsBestOf: gameRule.supportsBestOf,
        allowedMatchFormats: gameRule.allowedMatchFormats,
        isCustom: gameRule.isCustom,
        gameName: gameRule.name,
      });
    }

    const targetCreateFormat = dto.format || TournamentFormat.SINGLE_ELIMINATION;
    const isSingleStageRoundRobinWithOptions =
      sortedStages.length === 0 &&
      (targetCreateFormat === TournamentFormat.ROUND_ROBIN ||
        (targetCreateFormat as any) === 'ROUND_ROBIN') &&
      topLevelStageOptions !== undefined;

    const stageCreateEntries =
      sortedStages.length > 0
        ? sortedStages.map((stage, idx) => {
            const qualNormalized = this.normalizeQualificationRule(stage.qualificationRule);
            const qualificationCount =
              stage.qualificationCount ??
              stage.options?.qualificationCount ??
              qualNormalized.inferredCount ??
              null;
            const stageOptions = stage.stageOptions ?? stage.options ?? undefined;
            const hasExplicitStageRuleSet =
              stage.ruleSet !== undefined &&
              stage.ruleSet !== null &&
              Object.keys(stage.ruleSet).length > 0;
            const isStage1 = idx === 0;
            const isConfigured = isStage1 || hasExplicitStageRuleSet;

            const stageRuleInput = isStage1 ? (stage.ruleSet ?? ruleSet) : stage.ruleSet;
            const stageMatchFormat: MatchFormat =
              (stageRuleInput?.matchFormat as MatchFormat) || defaultGameMatchFormat;

            return {
              name: stage.name,
              order: stage.order ?? idx + 1,
              format: stage.format as any,
              status: stage.status || 'DRAFT',
              configStatus: isConfigured
                ? StageConfigStatus.CONFIGURED
                : StageConfigStatus.PENDING_CONFIG,
              participantSource: this.normalizeParticipantSource(
                stage.participantSource,
                stage.order ?? idx + 1,
              ),
              qualificationRule: qualNormalized.rule,
              qualificationCount,
              qualifiersPerGroup:
                stage.qualifiersPerGroup ??
                stageRuleInput?.qualifiersPerGroup ??
                stage.options?.qualifiersPerGroup ??
                null,
              seedingOption: this.normalizeSeedingOption(stage.seedingOption),
              stageOptions,
              ruleSet: isConfigured
                ? {
                    create: this.buildRuleSetPayload(
                      stageRuleInput,
                      stageMatchFormat,
                      settings?.checkInRequired,
                      isStage1 && stage.format === 'GROUP_STAGE_PLAYOFFS'
                        ? { groupCount, qualifiersPerGroup, playoffFormat }
                        : undefined,
                    ),
                  }
                : undefined,
            };
          })
        : isSingleStageRoundRobinWithOptions
          ? [
              {
                name: 'Round Robin Stage',
                order: 1,
                format: TournamentFormat.ROUND_ROBIN as any,
                status: TournamentStatus.DRAFT,
                configStatus: StageConfigStatus.CONFIGURED,
                participantSource: StageParticipantSource.REGISTRATION_POOL,
                qualificationRule: null,
                qualificationCount: null,
                qualifiersPerGroup: null,
                seedingOption: StageSeedingOption.PRESERVE,
                stageOptions: topLevelStageOptions as any,
                ruleSet: {
                  create: this.buildRuleSetPayload(
                    ruleSet,
                    effectiveMatchFormat,
                    settings?.checkInRequired,
                  ),
                },
              },
            ]
          : [];

    const createdTournament = await this.prisma.tournament.create({
      data: {
        ...tournamentData,
        slug,
        organizerProfileId: organizer.id,
        ruleSet: {
          create: this.buildRuleSetPayload(
            sortedStages.length > 0 ? stage1RuleInput : ruleSet,
            effectiveMatchFormat,
            settings?.checkInRequired,
            { groupCount, qualifiersPerGroup, playoffFormat },
          ),
        },
        settings: {
          create: {
            maxParticipants: typeof settings?.maxParticipants === 'number' ? settings.maxParticipants : null,
            minParticipants: typeof settings?.minParticipants === 'number' ? settings.minParticipants : 2,
            allowTeams: settings?.allowTeams ?? false,
            allowSoloPlayers: settings?.allowSoloPlayers ?? true,
            checkInRequired: settings?.checkInRequired ?? false,
            allowLateRegistration: settings?.allowLateRegistration ?? false,
            registrationStart: settings?.registrationStart ? new Date(settings.registrationStart) : null,
            registrationEnd: settings?.registrationEnd ? new Date(settings.registrationEnd) : null,
            tournamentStart: settings?.tournamentStart ? new Date(settings.tournamentStart) : null,
            tournamentEnd: settings?.tournamentEnd ? new Date(settings.tournamentEnd) : null,
            timezone: settings?.timezone ?? 'UTC',
          },
        },
        branding: branding ? {
          create: {
            primaryColor: branding.primaryColor || null,
            secondaryColor: branding.secondaryColor || null,
            accentColor: branding.accentColor || null,
            theme: branding.theme || null,
          },
        } : undefined,
        metadata: (metadata || (sortedStages.length > 0)) ? {
          create: {
            rules: (() => {
              let r = metadata?.rules || null;
              if (sortedStages.length > 0) {
                try {
                  const parsed = r && typeof r === 'string' && r.trim().startsWith('{')
                    ? JSON.parse(r)
                    : { text: r || '' };
                  if (!parsed.stagesConfig) {
                    parsed.stagesConfig = sortedStages;
                    return JSON.stringify(parsed);
                  }
                } catch {
                  return JSON.stringify({ text: r || '', stagesConfig: sortedStages });
                }
              }
              return r;
            })(),
            prizePool: metadata?.prizePool || null,
            venue: metadata?.venue || null,
            streamUrl: metadata?.streamUrl || null,
            discordUrl: metadata?.discordUrl || null,
            website: metadata?.website || null,
          },
        } : undefined,
        stages: stageCreateEntries.length > 0 ? {
          create: stageCreateEntries,
        } : undefined,
      },
      include: {
        settings: true,
        branding: true,
        metadata: true,
        stages: {
          orderBy: { order: 'asc' },
          include: { ruleSet: true, bracket: true },
        },
        ruleSet: true,
        brackets: true,
        registrations: {
          include: {
            playerProfile: true,
          },
        },
        organizerProfile: {
          select: {
            id: true,
            userId: true,
            organizationName: true,
            organizationLogo: true,
          },
        },
      },
    });

    // Set initial currentStageId to Stage 1 if stages were created
    if (
      Array.isArray(createdTournament.stages) &&
      createdTournament.stages.length > 0 &&
      typeof this.prisma.tournament?.update === 'function'
    ) {
      const firstStage = [...createdTournament.stages].sort((a, b) => a.order - b.order)[0];
      if (firstStage?.id) {
        await this.prisma.tournament
          .update({
            where: { id: createdTournament.id },
            data: { currentStageId: firstStage.id },
          })
          .catch(() => {});
        (createdTournament as any).currentStageId = firstStage.id;
      }
    }

    const result = this.mapTournamentRuleSetFields(createdTournament);
    await this.auditLogsService.recordLog(
      userId,
      'TOURNAMENT_CREATED',
      'Tournament',
      createdTournament.id,
      { name: createdTournament.name, format: createdTournament.format },
      createdTournament.id,
    );
    this.webhooksService.trigger(WebhookEvent.TOURNAMENT_CREATED, createdTournament.id, result).catch(() => {});
    await this.cacheService.delPattern(CacheKeys.getTournamentListPattern()).catch(() => {});
    return result;
  }

  getTournamentStage(tournament: any): 'REGISTRATION' | 'GROUP_STAGE' | 'PLAYOFFS' | 'COMPLETED' {
    const statusCompleted = (TournamentStatus as any)?.COMPLETED ?? 'COMPLETED';
    const statusLive = (TournamentStatus as any)?.LIVE ?? 'LIVE';
    const formatGroupStage = (TournamentFormat as any)?.GROUP_STAGE_PLAYOFFS ?? 'GROUP_STAGE_PLAYOFFS';
    const formatMultiStage = (TournamentFormat as any)?.MULTI_STAGE ?? 'MULTI_STAGE';

    if (tournament.status === statusCompleted) {
      return 'COMPLETED';
    }

    if (tournament.status !== statusLive) {
      return 'REGISTRATION';
    }

    const brackets = Array.isArray(tournament.brackets)
      ? tournament.brackets
      : tournament.bracket
        ? [tournament.bracket]
        : [];

    if (tournament.format === formatGroupStage || tournament.format === formatMultiStage) {
      const hasPlayoffMatches = brackets.some((b: any) =>
        b?.matches?.some((m: any) => !m.groupId),
      );
      if (hasPlayoffMatches) {
        return 'PLAYOFFS';
      }

      const groupStage = tournament.stages?.find((s: any) => s.format === formatGroupStage || s.name?.toLowerCase().includes('group') || s.order === 1);
      if (groupStage?.status === statusCompleted) {
        return 'PLAYOFFS';
      }

      if (groupStage?.status === statusLive) {
        return 'GROUP_STAGE';
      }

      if (tournament.groups && tournament.groups.length > 0) {
        return 'GROUP_STAGE';
      }

      return 'REGISTRATION';
    } else {
      if (brackets.length > 0 || (tournament.stages && tournament.stages.length > 0)) {
        return 'PLAYOFFS';
      }
      return 'REGISTRATION';
    }
  }

  private calculateRegistrationStatus(
    tournament: any,
    userId?: string,
    options?: {
      userTeamIds?: string[];
      isOwner?: boolean;
      isAssignedOfficial?: boolean;
    },
  ) {
    if (!tournament) return {};
    const settings = tournament.settings;
    const now = new Date();
    const maxParticipants = typeof settings?.maxParticipants === 'number' ? settings.maxParticipants : null;

    const activeRegistrations = Array.isArray(tournament.registrations)
      ? tournament.registrations.filter((r: any) => r.status === 'PENDING' || r.status === 'APPROVED')
      : [];
    const currentParticipantCount = activeRegistrations.length;
    const isFull = maxParticipants !== null && currentParticipantCount >= maxParticipants;

    const isTimingOpen = !settings?.registrationStart || now >= new Date(settings.registrationStart);
    const isTimingEnded = Boolean(settings?.registrationEnd && now > new Date(settings.registrationEnd));
    const isLateAllowed = Boolean(settings?.allowLateRegistration);

    let isRegistrationOpen = false;
    let registrationCloseReason: string | null = null;

    const statusDraft = (TournamentStatus as any)?.DRAFT ?? 'DRAFT';
    const statusPublished = (TournamentStatus as any)?.PUBLISHED ?? 'PUBLISHED';
    const statusRegOpen = (TournamentStatus as any)?.REGISTRATION_OPEN ?? 'REGISTRATION_OPEN';
    const statusRegClosed = (TournamentStatus as any)?.REGISTRATION_CLOSED ?? 'REGISTRATION_CLOSED';
    const statusLive = (TournamentStatus as any)?.LIVE ?? 'LIVE';
    const statusCompleted = (TournamentStatus as any)?.COMPLETED ?? 'COMPLETED';
    const statusArchived = (TournamentStatus as any)?.ARCHIVED ?? 'ARCHIVED';

    const rawStatus = tournament.status;
    if (rawStatus === statusDraft) {
      isRegistrationOpen = false;
      registrationCloseReason = 'DRAFT';
    } else if (rawStatus === statusPublished) {
      isRegistrationOpen = false;
      registrationCloseReason = 'PUBLISHED';
    } else if (rawStatus === statusRegClosed) {
      isRegistrationOpen = false;
      registrationCloseReason = 'REGISTRATION_CLOSED';
    } else if (rawStatus === statusLive) {
      isRegistrationOpen = false;
      registrationCloseReason = 'LIVE';
    } else if (rawStatus === statusCompleted) {
      isRegistrationOpen = false;
      registrationCloseReason = 'COMPLETED';
    } else if (rawStatus === statusArchived) {
      isRegistrationOpen = false;
      registrationCloseReason = 'ARCHIVED';
    } else if (rawStatus === statusRegOpen) {
      if (!isTimingOpen) {
        isRegistrationOpen = false;
        registrationCloseReason = 'NOT_STARTED';
      } else if (isTimingEnded && !isLateAllowed) {
        isRegistrationOpen = false;
        registrationCloseReason = 'REGISTRATION_ENDED';
      } else if (isFull) {
        isRegistrationOpen = false;
        registrationCloseReason = 'TOURNAMENT_FULL';
      } else {
        isRegistrationOpen = true;
        registrationCloseReason = null;
      }
    }

    const isOwner = Boolean(options?.isOwner || (userId && tournament.organizerProfile?.userId === userId));
    const isAssignedOfficial = Boolean(
      options?.isAssignedOfficial ||
      (userId &&
        Array.isArray(tournament.officials) &&
        tournament.officials.some((o: any) => o?.userId === userId))
    );

    const userTeamIds = new Set<string>(options?.userTeamIds || []);

    let userRegistrationStatus: string | null = null;
    let userRegistrationId: string | null = null;

    if (userId && Array.isArray(tournament.registrations)) {
      const matchesUser = (r: any) => {
        if (r.playerProfile?.userId === userId || r.userId === userId) {
          return true;
        }
        if (r.participantType === 'TEAM' || r.teamId) {
          if (r.teamId && userTeamIds.has(r.teamId)) {
            return true;
          }
          if (r.team?.ownerPlayerProfile?.userId === userId) {
            return true;
          }
          if (
            Array.isArray(r.team?.members) &&
            r.team.members.some(
              (m: any) =>
                (m.status === undefined || m.status === 'ACCEPTED') &&
                m.playerProfile?.userId === userId,
            )
          ) {
            return true;
          }
        }
        return false;
      };

      const activeStatuses = new Set(['PENDING', 'APPROVED', 'WAITLISTED']);
      const userReg =
        tournament.registrations.find((r: any) => matchesUser(r) && activeStatuses.has(r.status)) ||
        tournament.registrations.find(matchesUser);

      if (userReg) {
        userRegistrationStatus = userReg.status;
        userRegistrationId = userReg.id;
      }
    }

    const isUserAlreadyRegistered =
      userRegistrationStatus === 'PENDING' ||
      userRegistrationStatus === 'APPROVED' ||
      userRegistrationStatus === 'WAITLISTED';

    const canRegister =
      isRegistrationOpen &&
      !isFull &&
      !isUserAlreadyRegistered &&
      !isOwner &&
      !isAssignedOfficial;

    const resolvedCloseReason = isOwner
      ? 'TOURNAMENT_OWNER'
      : isAssignedOfficial
        ? 'ASSIGNED_OFFICIAL'
        : isUserAlreadyRegistered
          ? 'ALREADY_REGISTERED'
          : registrationCloseReason;

    // Compute approved vs pending counts for accurate bracket recommendation
    const approvedRegistrations = Array.isArray(tournament.registrations)
      ? tournament.registrations.filter((r: any) => r.status === 'APPROVED')
      : [];
    const pendingRegistrations = Array.isArray(tournament.registrations)
      ? tournament.registrations.filter((r: any) => r.status === 'PENDING')
      : [];

    const approvedCount = approvedRegistrations.length;
    const pendingCount = pendingRegistrations.length;

    const canGenerate = approvedCount >= 2 && pendingCount === 0;
    const generationBlockedReason = pendingCount > 0
      ? 'Cannot generate bracket while there are pending registrations.'
      : approvedCount < 2
        ? 'At least two approved participants are required to generate a bracket.'
        : null;

    // Authoritative bracket recommendation based strictly on APPROVED participants (never on pending or maxParticipants)
    let recommendedSlots = 0;
    let recommendedByes = 0;
    let rounds = 0;
    if (approvedCount >= 2) {
      let slots = 2;
      let r = 1;
      while (slots < approvedCount) {
        slots *= 2;
        r += 1;
      }
      recommendedSlots = slots;
      recommendedByes = slots - approvedCount;
      rounds = r;
    }

    return {
      isRegistrationOpen,
      canRegister,
      isFull,
      currentParticipantCount,
      approvedCount,
      pendingCount,
      canGenerate,
      generationBlockedReason,
      maxParticipants,
      registrationCloseReason: resolvedCloseReason,
      userRegistrationStatus,
      userRegistrationId,
      bracketRecommendation: {
        participantCount: approvedCount,
        approvedCount,
        pendingCount,
        canGenerate,
        generationBlockedReason,
        recommendedSlots,
        recommendedBracketSize: recommendedSlots,
        byes: recommendedByes,
        rounds,
      },
      recommendedBracketSlots: recommendedSlots,
      recommendedByes: recommendedByes,
    };
  }

  private mapTournamentRuleSetFields(tournament: any, userId?: string) {
    if (!tournament) return null;
    const { ruleSet, ...rest } = tournament;
    const stage = this.getTournamentStage(tournament);
    const slug = tournament.slug || this.slugify(tournament.name) || tournament.id;
    const baseUrl = this.configService?.get<string>('APP_BASE_URL') || 'http://localhost:3000';
    const canonicalUrl = `${baseUrl.replace(/\/$/, '')}/tournaments/${slug}`;
    const regStatus = this.calculateRegistrationStatus(tournament, userId);

    const primaryBracket =
      rest.bracket ??
      (Array.isArray(rest.brackets) && rest.brackets.length > 0 ? rest.brackets[0] : null);

    let parsedStagesConfig: any[] | null = null;
    if (rest.metadata?.rules) {
      try {
        const parsedRules =
          typeof rest.metadata.rules === 'string' && rest.metadata.rules.trim().startsWith('{')
            ? JSON.parse(rest.metadata.rules)
            : null;
        if (parsedRules?.stagesConfig && Array.isArray(parsedRules.stagesConfig)) {
          parsedStagesConfig = parsedRules.stagesConfig;
        }
      } catch {}
    }

    const enrichedStages = Array.isArray(rest.stages)
      ? rest.stages.map((st: any, idx: number) => {
          const cfg = parsedStagesConfig
            ? parsedStagesConfig[idx] ||
              parsedStagesConfig.find(
                (c: any) => c.id === st.id || c.order === st.order || c.name === st.name,
              )
            : null;
          return {
            ...st,
            participantSource:
              st.participantSource ||
              cfg?.participantSource ||
              (idx === 0 ? 'REGISTRATION_POOL' : 'PREVIOUS_STAGE'),
            qualificationRule: st.qualificationRule ?? cfg?.qualificationRule ?? null,
            qualificationCount:
              st.qualificationCount ?? cfg?.qualificationCount ?? cfg?.options?.qualificationCount ?? null,
            qualifiersPerGroup:
              st.qualifiersPerGroup ?? st.ruleSet?.qualifiersPerGroup ?? cfg?.qualifiersPerGroup ?? null,
            seedingOption: st.seedingOption ?? cfg?.seedingOption ?? 'PRESERVE',
            options: st.stageOptions ?? cfg?.options ?? {},
          };
        })
      : rest.stages;

    const singleStageOptions =
      (tournament.format === TournamentFormat.ROUND_ROBIN ||
        (tournament.format as any) === 'ROUND_ROBIN') &&
      Array.isArray(enrichedStages) &&
      enrichedStages.length === 1 &&
      enrichedStages[0]?.stageOptions !== undefined &&
      enrichedStages[0]?.stageOptions !== null
        ? enrichedStages[0].stageOptions
        : undefined;

    return {
      ...rest,
      bracket: primaryBracket,
      stages: enrichedStages,
      ...(singleStageOptions !== undefined ? { stageOptions: singleStageOptions } : {}),
      slug,
      canonicalUrl,
      shareUrl: canonicalUrl,
      stage,
      ruleSet,
      groupCount: ruleSet?.groupCount ?? null,
      qualifiersPerGroup: ruleSet?.qualifiersPerGroup ?? null,
      playoffFormat: ruleSet?.playoffFormat ?? null,
      ...regStatus,
    };
  }

  private mapTournamentsRuleSetFields(tournaments: any[]) {
    return tournaments.map(t => this.mapTournamentRuleSetFields(t));
  }

  async findAll(query?: { organizerProfileId?: string; status?: TournamentStatus; visibility?: TournamentVisibility; gameTitle?: string }) {
    const key = CacheKeys.getTournamentListKey(JSON.stringify(query || {}));
    const ttl = this.configService.get<number>('app.cache.ttl.tournamentList', 60);

    return this.cacheService.wrap(key, ttl, async () => {
      const where: any = {};
      if (query?.organizerProfileId) {
        where.organizerProfileId = query.organizerProfileId;
      }
      if (query?.status) {
        where.status = query.status;
      }
      if (query?.visibility) {
        where.visibility = query.visibility;
      }
      if (query?.gameTitle) {
        where.gameTitle = {
          contains: query.gameTitle,
          mode: 'insensitive',
        };
      }

      const tournaments = await this.prisma.tournament.findMany({
        where,
        include: {
          settings: true,
          branding: true,
          metadata: true,
          ruleSet: true,
          brackets: {
            orderBy: { createdAt: 'asc' },
            include: {
              matches: {
                orderBy: [
                  { round: 'asc' },
                  { matchNumber: 'asc' },
                ],
                include: {
                  group: true,
                  roundRobinRound: true,
                  officialAssignments: {
                    include: {
                      tournamentOfficial: {
                        include: {
                          user: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          registrations: {
            include: {
              playerProfile: true,
            },
          },
          stages: {
            orderBy: {
              order: 'asc',
            },
            include: {
              ruleSet: true,
              bracket: true,
            },
          },
          organizerProfile: {
            select: {
              id: true,
              userId: true,
              organizationName: true,
              organizationLogo: true,
            },
          },
          officials: {
            include: {
              user: true,
            },
          },
          groups: {
            include: {
              participants: true,
              standings: true,
              matches: {
                include: {
                  officialAssignments: {
                    include: {
                      tournamentOfficial: {
                        include: {
                          user: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      return this.mapTournamentsRuleSetFields(tournaments);
    });
  }

  async findOne(idOrSlug: string, userId?: string) {
    const key = CacheKeys.getTournamentKey(idOrSlug);
    const ttl = this.configService.get<number>('app.cache.ttl.tournament', 300);

    const baseResult = await this.cacheService.wrap(key, ttl, async () => {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idOrSlug);
      const tournament = await this.prisma.tournament.findFirst({
        where: isUuid
          ? {
              OR: [
                { id: idOrSlug },
                { slug: idOrSlug },
              ],
            }
          : { slug: idOrSlug },
        include: {
          settings: true,
          branding: true,
          metadata: true,
          ruleSet: true,
          brackets: {
            orderBy: { createdAt: 'asc' },
            include: {
              matches: {
                orderBy: [
                  { round: 'asc' },
                  { matchNumber: 'asc' },
                ],
                include: {
                  group: true,
                  roundRobinRound: true,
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
                  winnerRegistration: {
                    include: {
                      playerProfile: true,
                    },
                  },
                  officialAssignments: {
                    include: {
                      tournamentOfficial: {
                        include: {
                          user: true,
                        },
                      },
                    },
                  },
                  schedules: {
                    include: {
                      venue: true,
                    },
                  },
                },
              },
            },
          },
          registrations: {
            include: {
              playerProfile: true,
            },
          },
          stages: {
            orderBy: {
              order: 'asc',
            },
            include: {
              ruleSet: true,
              bracket: true,
            },
          },
          organizerProfile: {
            select: {
              id: true,
              userId: true,
              organizationName: true,
              organizationLogo: true,
            },
          },
          officials: {
            include: {
              user: true,
            },
          },
          groups: {
            include: {
              participants: true,
              standings: true,
              matches: {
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
                  officialAssignments: {
                    include: {
                      tournamentOfficial: {
                        include: {
                          user: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (!tournament) {
        throw new NotFoundException(`Tournament with ID or Slug '${idOrSlug}' not found`);
      }

      return this.mapTournamentRuleSetFields(tournament);
    });

    if (!baseResult) return null;

    if (userId) {
      let userTeamIds: string[] = [];
      const teamRegs = Array.isArray(baseResult.registrations)
        ? baseResult.registrations.filter((r: any) => (r.participantType === 'TEAM' || r.teamId) && r.teamId)
        : [];
      if (teamRegs.length > 0 && this.prisma?.playerProfile?.findUnique) {
        const pp = await this.prisma.playerProfile.findUnique({ where: { userId } }).catch(() => null);
        if (pp) {
          const teamIds = teamRegs.map((r: any) => r.teamId as string);
          const idSet = new Set<string>();
          if (this.prisma.teamMember?.findMany) {
            const memberships = await this.prisma.teamMember
              .findMany({
                where: {
                  playerProfileId: pp.id,
                  status: 'ACCEPTED' as any,
                  teamId: { in: teamIds },
                },
                select: { teamId: true },
              })
              .catch(() => []);
            for (const m of memberships || []) {
              if (m?.teamId && teamIds.includes(m.teamId)) {
                idSet.add(m.teamId);
              }
            }
          }
          if (this.prisma.team?.findMany) {
            const ownedTeams = await this.prisma.team
              .findMany({
                where: {
                  ownerPlayerProfileId: pp.id,
                  id: { in: teamIds },
                },
                select: { id: true },
              })
              .catch(() => []);
            for (const t of ownedTeams || []) {
              if (t?.id && teamIds.includes(t.id)) {
                idSet.add(t.id);
              }
            }
          }
          userTeamIds = Array.from(idSet);
        }
      }

      let isOwner = Boolean(baseResult.organizerProfile?.userId === userId);
      if (!isOwner && !baseResult.organizerProfile?.userId && baseResult.organizerProfileId && this.prisma?.organizerProfile?.findUnique) {
        const callerOrg = await this.prisma.organizerProfile.findUnique({ where: { userId } }).catch(() => null);
        if (callerOrg && callerOrg.id === baseResult.organizerProfileId) {
          isOwner = true;
        }
      }

      let isAssignedOfficial = Boolean(
        Array.isArray(baseResult.officials) && baseResult.officials.some((o: any) => o?.userId === userId)
      );
      if (!isAssignedOfficial && !Array.isArray(baseResult.officials) && (this.prisma as any)?.tournamentOfficial?.findUnique) {
        const off = await (this.prisma as any).tournamentOfficial
          .findUnique({ where: { tournamentId_userId: { tournamentId: baseResult.id, userId } } })
          .catch(() => null);
        if (off) isAssignedOfficial = true;
      }

      const userStatus = this.calculateRegistrationStatus(baseResult, userId, {
        userTeamIds,
        isOwner,
        isAssignedOfficial,
      });
      return {
        ...baseResult,
        ...userStatus,
      };
    }

    return baseResult;
  }

  async update(id: string, userId: string, dto: UpdateTournamentDto) {
    // 1. Get existing tournament and verify ownership
    const tournament = await this.prisma.tournament.findUnique({
      where: { id },
      include: {
        organizerProfile: true,
        ruleSet: true,
        settings: true,
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${id} not found`);
    }

    if (tournament.organizerProfile.userId !== userId) {
      throw new ForbiddenException('You do not have permission to modify this tournament');
    }

    const targetFormat = dto.format !== undefined ? dto.format : tournament.format;
    const targetGroupCount = dto.groupCount !== undefined ? dto.groupCount : (tournament.ruleSet?.groupCount ?? undefined);
    const targetQualifiersPerGroup = dto.qualifiersPerGroup !== undefined ? dto.qualifiersPerGroup : (tournament.ruleSet?.qualifiersPerGroup ?? undefined);
    const targetPlayoffFormat = dto.playoffFormat !== undefined ? dto.playoffFormat : (tournament.ruleSet?.playoffFormat ?? undefined);

    this.validateGroupStagePlayoffs(targetFormat, targetGroupCount, targetQualifiersPerGroup, targetPlayoffFormat);

    // Before changing ANY database state, validate all prerequisites if attempting to transition to LIVE
    const isLiveAttempt = (dto.status as string) === 'LIVE' || (dto.status as any) === TournamentStatus.LIVE;
    if (isLiveAttempt) {
      // 1. Check pending registrations
      const pendingCount = await this.prisma.registration.count({
        where: {
          tournamentId: id,
          status: RegistrationStatus ? RegistrationStatus.PENDING : ('PENDING' as any),
        },
      });

      if (pendingCount > 0) {
        throw new BadRequestException(
          `Cannot start tournament: There are ${pendingCount} pending registration(s) that must be approved or rejected before going live.`
        );
      }

      // 2. Count approved registrations
      const approvedCount = await this.prisma.registration.count({
        where: {
          tournamentId: id,
          status: RegistrationStatus ? RegistrationStatus.APPROVED : ('APPROVED' as any),
        },
      });

      // 3. Determine required minimum participants for target format
      let minRequired = 2;
      const format = targetFormat as any;
      if (format === 'DOUBLE_ELIMINATION' || format === TournamentFormat.DOUBLE_ELIMINATION) {
        minRequired = 4;
      } else if (format === 'GROUP_STAGE_PLAYOFFS' || format === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
        const groupCount = targetGroupCount || 2;
        minRequired = Math.max(2, groupCount);
      }

      // Check configured tournamentSettings.minParticipants if present
      const settingsConfig = await this.prisma.tournamentSettings.findUnique({
        where: { tournamentId: id },
      });
      if (settingsConfig?.minParticipants && settingsConfig.minParticipants > minRequired) {
        minRequired = settingsConfig.minParticipants;
      }

      if (approvedCount < minRequired) {
        const formatLabel = (format === 'DOUBLE_ELIMINATION' || format === TournamentFormat.DOUBLE_ELIMINATION)
          ? 'Double Elimination requires at least 4'
          : (format === 'GROUP_STAGE_PLAYOFFS' || format === TournamentFormat.GROUP_STAGE_PLAYOFFS)
            ? `Group Stage with Playoffs requires at least ${minRequired} (configured group count: ${targetGroupCount || 2})`
            : 'At least 2 approved participants are required';

        throw new BadRequestException(
          `Cannot start tournament: Minimum participant count not reached. You have only ${approvedCount} approved participant(s) but need at least ${minRequired} (${formatLabel}).`
        );
      }
    }

    const { settings, branding, metadata, stages, groupCount, qualifiersPerGroup, playoffFormat, ruleSet, stageOptions: topLevelStageOptions, ...tournamentData } = dto;

    const updateData: any = {
      ...tournamentData,
    };

    const hasRuleSetUpdate = ruleSet !== undefined || groupCount !== undefined || qualifiersPerGroup !== undefined || playoffFormat !== undefined;
    if (hasRuleSetUpdate) {
      updateData.ruleSet = {
        upsert: {
          create: {
            groupCount,
            qualifiersPerGroup,
            playoffFormat,
            ...(ruleSet || {}),
          },
          update: {
            ...(groupCount !== undefined ? { groupCount } : {}),
            ...(qualifiersPerGroup !== undefined ? { qualifiersPerGroup } : {}),
            ...(playoffFormat !== undefined ? { playoffFormat } : {}),
            ...(ruleSet || {}),
          },
        },
      };
    }

    if (settings) {
      updateData.settings = {
        upsert: {
          create: {
            maxParticipants: typeof settings.maxParticipants === 'number' ? settings.maxParticipants : null,
            minParticipants: typeof settings.minParticipants === 'number' ? settings.minParticipants : 2,
            allowTeams: settings.allowTeams ?? false,
            allowSoloPlayers: settings.allowSoloPlayers ?? true,
            checkInRequired: settings.checkInRequired ?? false,
            allowLateRegistration: settings.allowLateRegistration ?? false,
            registrationStart: settings.registrationStart ? new Date(settings.registrationStart) : null,
            registrationEnd: settings.registrationEnd ? new Date(settings.registrationEnd) : null,
            tournamentStart: settings.tournamentStart ? new Date(settings.tournamentStart) : null,
            tournamentEnd: settings.tournamentEnd ? new Date(settings.tournamentEnd) : null,
            timezone: settings.timezone ?? 'UTC',
          },
          update: {
            maxParticipants: settings.maxParticipants !== undefined ? (typeof settings.maxParticipants === 'number' ? settings.maxParticipants : null) : undefined,
            minParticipants: settings.minParticipants !== undefined ? settings.minParticipants : undefined,
            allowTeams: settings.allowTeams !== undefined ? settings.allowTeams : undefined,
            allowSoloPlayers: settings.allowSoloPlayers !== undefined ? settings.allowSoloPlayers : undefined,
            checkInRequired: settings.checkInRequired !== undefined ? settings.checkInRequired : undefined,
            allowLateRegistration: settings.allowLateRegistration !== undefined ? settings.allowLateRegistration : undefined,
            registrationStart: settings.registrationStart !== undefined ? (settings.registrationStart ? new Date(settings.registrationStart) : null) : undefined,
            registrationEnd: settings.registrationEnd !== undefined ? (settings.registrationEnd ? new Date(settings.registrationEnd) : null) : undefined,
            tournamentStart: settings.tournamentStart !== undefined ? (settings.tournamentStart ? new Date(settings.tournamentStart) : null) : undefined,
            tournamentEnd: settings.tournamentEnd !== undefined ? (settings.tournamentEnd ? new Date(settings.tournamentEnd) : null) : undefined,
            timezone: settings.timezone !== undefined ? settings.timezone : undefined,
          },
        },
      };
    }

    // Canonical Reopen Registration semantics (Step 24I):
    // When the requested status is REGISTRATION_OPEN:
    // - Check existing registrationEnd:
    //   - If registrationEnd exists and is <= now (expired):
    //     - If the incoming DTO does NOT explicitly provide a new registrationEnd: clear registrationEnd to null.
    //   - If registrationEnd is in the future: preserve it unchanged.
    //   - If incoming DTO explicitly provides a registrationEnd: preserve organizer's explicit value.
    const isReopenAttempt =
      dto.status === 'REGISTRATION_OPEN' ||
      (typeof TournamentStatus !== 'undefined' && (dto.status as any) === TournamentStatus.REGISTRATION_OPEN);

    if (isReopenAttempt) {
      const currentSettings = tournament.settings || (await this.prisma.tournamentSettings.findUnique({ where: { tournamentId: id } }));
      const currentRegistrationEnd = currentSettings?.registrationEnd;
      const now = new Date();
      const hasExpiredRegistrationEnd = Boolean(
        currentRegistrationEnd && new Date(currentRegistrationEnd).getTime() <= now.getTime()
      );
      const hasExplicitIncomingRegistrationEnd =
        settings !== undefined && settings.registrationEnd !== undefined;

      if (hasExpiredRegistrationEnd && !hasExplicitIncomingRegistrationEnd) {
        if (!updateData.settings) {
          updateData.settings = {
            upsert: {
              create: {
                registrationEnd: null,
                minParticipants: 2,
                timezone: 'UTC',
              },
              update: {
                registrationEnd: null,
              },
            },
          };
        } else {
          updateData.settings.upsert.update.registrationEnd = null;
          if (updateData.settings.upsert.create) {
            updateData.settings.upsert.create.registrationEnd = null;
          }
        }
      }
    }

    if (branding) {
      updateData.branding = {
        upsert: {
          create: {
            primaryColor: branding.primaryColor || null,
            secondaryColor: branding.secondaryColor || null,
            accentColor: branding.accentColor || null,
            theme: branding.theme || null,
          },
          update: {
            primaryColor: branding.primaryColor !== undefined ? branding.primaryColor : undefined,
            secondaryColor: branding.secondaryColor !== undefined ? branding.secondaryColor : undefined,
            accentColor: branding.accentColor !== undefined ? branding.accentColor : undefined,
            theme: branding.theme !== undefined ? branding.theme : undefined,
          },
        },
      };
    }

    if (metadata) {
      updateData.metadata = {
        upsert: {
          create: {
            rules: metadata.rules || null,
            prizePool: metadata.prizePool || null,
            venue: metadata.venue || null,
            streamUrl: metadata.streamUrl || null,
            discordUrl: metadata.discordUrl || null,
            website: metadata.website || null,
          },
          update: {
            rules: metadata.rules !== undefined ? metadata.rules : undefined,
            prizePool: metadata.prizePool !== undefined ? metadata.prizePool : undefined,
            venue: metadata.venue !== undefined ? metadata.venue : undefined,
            streamUrl: metadata.streamUrl !== undefined ? metadata.streamUrl : undefined,
            discordUrl: metadata.discordUrl !== undefined ? metadata.discordUrl : undefined,
            website: metadata.website !== undefined ? metadata.website : undefined,
          },
        },
      };
    }

    const targetGameTitle = dto.gameTitle !== undefined ? dto.gameTitle : tournament.gameTitle;
    const gameRule = await this.resolveGameRuleMeta(targetGameTitle);
    const defaultGameMatchFormat = this.resolveDefaultMatchFormatFromGame(gameRule);

    const runTx = async <T>(fn: (tx: any) => Promise<T>): Promise<T> => {
      if (typeof this.prisma.$transaction === 'function') {
        return this.prisma.$transaction(fn);
      }
      return fn(this.prisma);
    };

    const updatedTournament = await runTx(async (tx) => {
      if (stages) {
        const existingStages =
          typeof tx.tournamentStage?.findMany === 'function'
            ? await tx.tournamentStage.findMany({
                where: { tournamentId: id },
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
                orderBy: { order: 'asc' },
              })
            : [];

        const existingById = new Map<string, any>(
          existingStages.map((s: any) => [s.id, s]),
        );

        const maxExistingOrder = existingStages.reduce(
          (max: number, s: any) =>
            typeof s.order === 'number' && s.order > max ? s.order : max,
          0,
        );
        const maxExplicitIncomingOrder = stages.reduce(
          (max: number, st: any) =>
            typeof st.order === 'number' && st.order > max ? st.order : max,
          0,
        );
        let nextAppendOrder = Math.max(maxExistingOrder, maxExplicitIncomingOrder) + 1;

        const incomingNormalized: Array<{ dto: UpdateTournamentStageDto; order: number; matchedExisting: any | null }> =
          stages.map((st) => {
            const matched = st.id ? existingById.get(st.id) ?? null : null;
            const resolvedOrder =
              st.order !== undefined
                ? st.order
                : matched?.order !== undefined
                  ? matched.order
                  : nextAppendOrder++;
            return {
              dto: st,
              order: resolvedOrder,
              matchedExisting: matched,
            };
          });

        const keptIds = new Set<string>(
          incomingNormalized
            .filter((item) => item.matchedExisting)
            .map((item) => item.matchedExisting.id),
        );

        // Validate no duplicate orders across the merged stage set (preserved omitted stages + incoming stages)
        const seenOrders = new Set<number>();
        for (const existing of existingStages) {
          if (!keptIds.has(existing.id) && typeof existing.order === 'number') {
            seenOrders.add(existing.order);
          }
        }
        for (const item of incomingNormalized) {
          if (seenOrders.has(item.order)) {
            throw new BadRequestException(`Duplicate stage order detected: ${item.order}`);
          }
          seenOrders.add(item.order);
        }

        // Reject any attempted modification to a locked stage BEFORE mutating any stage or metadata
        for (const item of incomingNormalized) {
          const existing = item.matchedExisting;
          if (!existing || !this.isStageLocked(existing)) continue;
          const modifiedFields = this.getLockedStageModifiedFields(
            item.dto,
            item.order,
            existing,
          );
          if (modifiedFields.length > 0) {
            throw new ConflictException(
              `Cannot modify ${modifiedFields.join(', ')} of stage "${existing.name}" because it has already started or has generated matches/brackets.`,
            );
          }
        }

        // Update unlocked existing stages in place (preserving UUIDs & omitted stages) and create newly added stages
        for (const item of incomingNormalized) {
          const stDto = item.dto;
          const existing = item.matchedExisting;

          if (existing) {
            if (this.isStageLocked(existing)) {
              continue;
            }

            const targetStageFormat = stDto.format ?? existing.format;
            const formatChanged = stDto.format !== undefined && stDto.format !== existing.format;
            const qualNormalized =
              stDto.qualificationRule !== undefined
                ? this.normalizeQualificationRule(stDto.qualificationRule)
                : { rule: existing.qualificationRule };

            let nextConfigStatus = existing.configStatus;
            if (stDto.ruleSet && Object.keys(stDto.ruleSet).length > 0) {
              const targetMatchFormat =
                (stDto.ruleSet.matchFormat as MatchFormat) ??
                existing.ruleSet?.matchFormat ??
                defaultGameMatchFormat;
              const targetAllowDraws =
                stDto.ruleSet.allowDraws ?? existing.ruleSet?.allowDraws ?? false;

              validateStageRules({
                gameTitle: targetGameTitle,
                stageFormat: targetStageFormat,
                matchFormat: targetMatchFormat,
                allowDraws: targetAllowDraws,
                groupCount: stDto.ruleSet.groupCount ?? existing.ruleSet?.groupCount ?? null,
                qualifiersPerGroup:
                  stDto.ruleSet.qualifiersPerGroup ??
                  stDto.qualifiersPerGroup ??
                  existing.ruleSet?.qualifiersPerGroup ??
                  null,
                playoffFormat: stDto.ruleSet.playoffFormat ?? existing.ruleSet?.playoffFormat ?? null,
                supportsDraws: gameRule.supportsDraws,
                supportsBestOf: gameRule.supportsBestOf,
                allowedMatchFormats: gameRule.allowedMatchFormats,
                isCustom: gameRule.isCustom,
                gameName: gameRule.name,
              });

              const payload = this.buildRuleSetPayload(
                { ...(existing.ruleSet || {}), ...stDto.ruleSet },
                targetMatchFormat,
                settings?.checkInRequired,
              );
              await tx.tournamentStageRuleSet.upsert({
                where: { stageId: existing.id },
                create: { stageId: existing.id, ...payload },
                update: payload,
              });
              nextConfigStatus = StageConfigStatus.CONFIGURED;
            } else if (formatChanged && existing.ruleSet) {
              // Format changed without supplying new ruleSet -> clear incompatible ruleSet and mark pending
              await tx.tournamentStageRuleSet.delete({ where: { stageId: existing.id } });
              nextConfigStatus = StageConfigStatus.PENDING_CONFIG;
            }

            await tx.tournamentStage.update({
              where: { id: existing.id },
              data: {
                name: stDto.name ?? existing.name,
                order: item.order,
                format: targetStageFormat as any,
                status: stDto.status ?? existing.status,
                configStatus: stDto.configStatus ?? nextConfigStatus,
                participantSource:
                  stDto.participantSource !== undefined
                    ? this.normalizeParticipantSource(stDto.participantSource, item.order)
                    : existing.participantSource,
                qualificationRule: qualNormalized.rule,
                qualificationCount:
                  stDto.qualificationCount !== undefined
                    ? stDto.qualificationCount
                    : existing.qualificationCount,
                qualifiersPerGroup:
                  stDto.qualifiersPerGroup !== undefined
                    ? stDto.qualifiersPerGroup
                    : existing.qualifiersPerGroup,
                seedingOption:
                  stDto.seedingOption !== undefined
                    ? this.normalizeSeedingOption(stDto.seedingOption)
                    : existing.seedingOption,
                stageOptions:
                  stDto.stageOptions !== undefined
                    ? stDto.stageOptions
                    : stDto.options !== undefined
                      ? stDto.options
                      : existing.stageOptions,
              },
            });
          } else {
            const targetStageFormat = (stDto.format || 'SINGLE_ELIMINATION') as TournamentFormat;
            const hasRuleSet =
              stDto.ruleSet !== undefined &&
              stDto.ruleSet !== null &&
              Object.keys(stDto.ruleSet).length > 0;
            const qualNormalized = this.normalizeQualificationRule(stDto.qualificationRule);

            if (hasRuleSet) {
              const stageMatchFormat =
                (stDto.ruleSet!.matchFormat as MatchFormat) || defaultGameMatchFormat;
              validateStageRules({
                gameTitle: targetGameTitle,
                stageFormat: targetStageFormat,
                matchFormat: stageMatchFormat,
                allowDraws: stDto.ruleSet!.allowDraws ?? false,
                groupCount: stDto.ruleSet!.groupCount ?? null,
                qualifiersPerGroup:
                  stDto.ruleSet!.qualifiersPerGroup ?? stDto.qualifiersPerGroup ?? null,
                playoffFormat: stDto.ruleSet!.playoffFormat ?? null,
                supportsDraws: gameRule.supportsDraws,
                supportsBestOf: gameRule.supportsBestOf,
                allowedMatchFormats: gameRule.allowedMatchFormats,
                isCustom: gameRule.isCustom,
                gameName: gameRule.name,
              });
            }

            await tx.tournamentStage.create({
              data: {
                tournamentId: id,
                name: stDto.name || `Stage ${item.order}`,
                order: item.order,
                format: targetStageFormat as any,
                status: stDto.status || 'DRAFT',
                configStatus: hasRuleSet
                  ? StageConfigStatus.CONFIGURED
                  : (stDto.configStatus ?? StageConfigStatus.PENDING_CONFIG),
                participantSource: this.normalizeParticipantSource(
                  stDto.participantSource,
                  item.order,
                ),
                qualificationRule: qualNormalized.rule,
                qualificationCount:
                  stDto.qualificationCount ??
                  stDto.options?.qualificationCount ??
                  qualNormalized.inferredCount ??
                  null,
                qualifiersPerGroup:
                  stDto.qualifiersPerGroup ?? stDto.ruleSet?.qualifiersPerGroup ?? null,
                seedingOption: this.normalizeSeedingOption(stDto.seedingOption),
                stageOptions: stDto.stageOptions ?? stDto.options ?? undefined,
                ruleSet: hasRuleSet
                  ? {
                      create: this.buildRuleSetPayload(
                        stDto.ruleSet,
                        (stDto.ruleSet!.matchFormat as MatchFormat) || defaultGameMatchFormat,
                        settings?.checkInRequired,
                      ),
                    }
                  : undefined,
              },
            });
          }
        }

        // Sync metadata.rules.stagesConfig from authoritative persisted TournamentStage records
        const authoritativeStages =
          typeof tx.tournamentStage?.findMany === 'function'
            ? await tx.tournamentStage.findMany({
                where: { tournamentId: id },
                include: { ruleSet: true },
                orderBy: { order: 'asc' },
              })
            : [];

        const currentMeta =
          typeof tx.tournamentMetadata?.findUnique === 'function'
            ? await tx.tournamentMetadata.findUnique({ where: { tournamentId: id } })
            : null;
        const currentRules =
          updateData.metadata?.upsert?.update?.rules ??
          updateData.metadata?.upsert?.create?.rules ??
          currentMeta?.rules;

        if (authoritativeStages.length > 0 || currentMeta || updateData.metadata) {
          try {
            const parsed =
              currentRules && typeof currentRules === 'string' && currentRules.trim().startsWith('{')
                ? JSON.parse(currentRules)
                : { text: currentRules || '' };
            if (authoritativeStages.length > 0) {
              parsed.stagesConfig = this.serializeStagesForMetadata(authoritativeStages);
            }
            const newRules = JSON.stringify(parsed);
            if (updateData.metadata?.upsert) {
              if (updateData.metadata.upsert.update) updateData.metadata.upsert.update.rules = newRules;
              if (updateData.metadata.upsert.create) updateData.metadata.upsert.create.rules = newRules;
            } else {
              updateData.metadata = {
                upsert: {
                  create: { rules: newRules },
                  update: { rules: newRules },
                },
              };
            }
          } catch {}
        }
      } else {
        const isSingleStageRoundRobinTarget =
          targetFormat === TournamentFormat.ROUND_ROBIN ||
          (targetFormat as any) === 'ROUND_ROBIN';

        let syncedSingleStage: any | null = null;
        if (
          isSingleStageRoundRobinTarget &&
          (topLevelStageOptions !== undefined || hasRuleSetUpdate) &&
          typeof tx.tournamentStage?.findMany === 'function'
        ) {
          const existingStages = await tx.tournamentStage.findMany({
            where: { tournamentId: id },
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
            orderBy: { order: 'asc' },
          });

          // Never overwrite stage-specific settings on multi-stage tournaments (>1 stage)
          if (existingStages.length === 1) {
            const singleStage = existingStages[0];
            const isSingleStageRR =
              singleStage.format === TournamentFormat.ROUND_ROBIN ||
              (singleStage.format as any) === 'ROUND_ROBIN';

            if (isSingleStageRR) {
              const singleStageLocked = this.isStageLocked(singleStage);
              if (
                topLevelStageOptions !== undefined &&
                singleStageLocked &&
                !this.areStageValuesEqual(
                  topLevelStageOptions ?? null,
                  singleStage.stageOptions ?? null,
                )
              ) {
                throw new ConflictException(
                  `Cannot modify stageOptions of stage "${singleStage.name}" because it has already started or has generated matches/brackets.`,
                );
              }

              if (!singleStageLocked) {
                if (
                  hasRuleSetUpdate &&
                  singleStage.ruleSet &&
                  typeof tx.tournamentStageRuleSet?.upsert === 'function'
                ) {
                  const mergedStageRuleSet = {
                    ...(singleStage.ruleSet || {}),
                    ...(ruleSet || {}),
                  };
                  const stageMatchFormat =
                    (mergedStageRuleSet.matchFormat as MatchFormat) || defaultGameMatchFormat;
                  const stageRulePayload = this.buildRuleSetPayload(
                    mergedStageRuleSet,
                    stageMatchFormat,
                    settings?.checkInRequired ?? tournament.settings?.checkInRequired,
                    {
                      groupCount: targetGroupCount,
                      qualifiersPerGroup: targetQualifiersPerGroup,
                      playoffFormat: targetPlayoffFormat,
                    },
                  );
                  await tx.tournamentStageRuleSet.upsert({
                    where: { stageId: singleStage.id },
                    create: { stageId: singleStage.id, ...stageRulePayload },
                    update: stageRulePayload,
                  });
                }

                if (
                  topLevelStageOptions !== undefined &&
                  typeof tx.tournamentStage?.update === 'function'
                ) {
                  syncedSingleStage = await tx.tournamentStage.update({
                    where: { id: singleStage.id },
                    data: {
                      stageOptions: topLevelStageOptions as any,
                      configStatus:
                        singleStage.configStatus === StageConfigStatus.PENDING_CONFIG
                          ? StageConfigStatus.CONFIGURED
                          : singleStage.configStatus,
                    },
                  });
                }
              }
            }
          } else if (
            existingStages.length === 0 &&
            topLevelStageOptions !== undefined &&
            typeof tx.tournamentStage?.create === 'function'
          ) {
            const mergedRuleSetInput = {
              ...(tournament.ruleSet || {}),
              ...(ruleSet || {}),
            };
            const stageMatchFormat =
              (mergedRuleSetInput.matchFormat as MatchFormat) || defaultGameMatchFormat;
            const createdSingleStage = await tx.tournamentStage.create({
              data: {
                tournamentId: id,
                name: 'Round Robin Stage',
                order: 1,
                format: TournamentFormat.ROUND_ROBIN as any,
                status: TournamentStatus.DRAFT,
                configStatus: StageConfigStatus.CONFIGURED,
                participantSource: StageParticipantSource.REGISTRATION_POOL,
                qualificationRule: null,
                qualificationCount: null,
                qualifiersPerGroup: null,
                seedingOption: StageSeedingOption.PRESERVE,
                stageOptions: topLevelStageOptions as any,
                ruleSet: {
                  create: this.buildRuleSetPayload(
                    mergedRuleSetInput,
                    stageMatchFormat,
                    settings?.checkInRequired ?? tournament.settings?.checkInRequired,
                    {
                      groupCount: targetGroupCount,
                      qualifiersPerGroup: targetQualifiersPerGroup,
                      playoffFormat: targetPlayoffFormat,
                    },
                  ),
                },
              },
            });
            if (!tournament.currentStageId && createdSingleStage?.id) {
              updateData.currentStageId = createdSingleStage.id;
            }
            syncedSingleStage = createdSingleStage;
          }
        }

        // Keep metadata.rules.stagesConfig aligned if metadata was updated OR single-stage RR stage changed and metadata already stores stagesConfig
        const currentMeta =
          syncedSingleStage &&
          !updateData.metadata?.upsert &&
          typeof tx.tournamentMetadata?.findUnique === 'function'
            ? await tx.tournamentMetadata.findUnique({ where: { tournamentId: id } }).catch(() => null)
            : null;
        const incomingRules =
          updateData.metadata?.upsert?.update?.rules ??
          updateData.metadata?.upsert?.create?.rules ??
          currentMeta?.rules;

        if (typeof incomingRules === 'string' && incomingRules.trim().startsWith('{')) {
          try {
            const parsed = JSON.parse(incomingRules);
            if (parsed && typeof parsed === 'object' && Array.isArray(parsed.stagesConfig)) {
              const authoritativeStages =
                typeof tx.tournamentStage?.findMany === 'function'
                  ? await tx.tournamentStage.findMany({
                      where: { tournamentId: id },
                      include: { ruleSet: true },
                      orderBy: { order: 'asc' },
                    })
                  : [];
              if (authoritativeStages.length > 0) {
                parsed.stagesConfig = this.serializeStagesForMetadata(authoritativeStages);
                const syncedRules = JSON.stringify(parsed);
                if (updateData.metadata?.upsert) {
                  if (updateData.metadata.upsert.update) {
                    updateData.metadata.upsert.update.rules = syncedRules;
                  }
                  if (updateData.metadata.upsert.create) {
                    updateData.metadata.upsert.create.rules = syncedRules;
                  }
                } else if (syncedSingleStage) {
                  updateData.metadata = {
                    upsert: {
                      create: { rules: syncedRules },
                      update: { rules: syncedRules },
                    },
                  };
                }
              }
            }
          } catch {}
        }
      }

      const updatedStatusStr = updateData.status as string | undefined;
      if (updatedStatusStr) {
        if (updatedStatusStr === 'LIVE' || (typeof TournamentStatus !== 'undefined' && (updateData.status as any) === TournamentStatus.LIVE)) {
          await tx.bracket.updateMany({
            where: { tournamentId: id, status: { in: [BracketStatus ? BracketStatus.DRAFT : 'DRAFT', BracketStatus ? BracketStatus.GENERATED : 'GENERATED'] } },
            data: { status: BracketStatus ? BracketStatus.LIVE : ('LIVE' as any) },
          }).catch(() => {});
        } else if (updatedStatusStr === 'SETUP') {
          await tx.bracket.updateMany({
            where: { tournamentId: id, status: BracketStatus ? BracketStatus.LIVE : ('LIVE' as any) },
            data: { status: BracketStatus ? BracketStatus.DRAFT : ('DRAFT' as any) },
          }).catch(() => {});
        } else if (updatedStatusStr === 'COMPLETED' || (typeof TournamentStatus !== 'undefined' && (updateData.status as any) === TournamentStatus.COMPLETED)) {
          await tx.bracket.updateMany({
            where: { tournamentId: id },
            data: { status: BracketStatus ? BracketStatus.COMPLETED : ('COMPLETED' as any) },
          }).catch(() => {});
        }
      }

      return tx.tournament.update({
        where: { id },
        data: updateData,
        include: {
          settings: true,
          branding: true,
          metadata: true,
          ruleSet: true,
          brackets: {
            orderBy: { createdAt: 'asc' },
            include: {
              matches: {
                orderBy: [
                  { round: 'asc' },
                  { matchNumber: 'asc' },
                ],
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
                  winnerRegistration: {
                    include: {
                      playerProfile: true,
                    },
                  },
                  officialAssignments: {
                    include: {
                      tournamentOfficial: {
                        include: {
                          user: true,
                        },
                      },
                    },
                  },
                  schedules: {
                    include: {
                      venue: true,
                    },
                  },
                },
              },
            },
          },
          registrations: {
            include: {
              playerProfile: true,
            },
          },
          stages: {
            orderBy: {
              order: 'asc',
            },
            include: {
              ruleSet: true,
              bracket: true,
            },
          },
          organizerProfile: {
            select: {
              id: true,
              userId: true,
              organizationName: true,
              organizationLogo: true,
            },
          },
        },
      });
    });

    const result = this.mapTournamentRuleSetFields(updatedTournament);
    await this.auditLogsService.recordLog(
      userId,
      'TOURNAMENT_UPDATED',
      'Tournament',
      updatedTournament.id,
      { name: updatedTournament.name, format: updatedTournament.format, status: updatedTournament.status },
      updatedTournament.id,
    );
    this.webhooksService?.trigger(WebhookEvent.TOURNAMENT_UPDATED, updatedTournament.id, result)?.catch?.(() => {});
    await this.cacheService?.invalidateTournament(id)?.catch?.(() => {});
    if (
      this.gamesPlayedService &&
      (updatedTournament.status === 'LIVE' ||
        updatedTournament.status === 'COMPLETED' ||
        updatedTournament.status === 'ARCHIVED')
    ) {
      void Promise.resolve()
        .then(() => this.gamesPlayedService?.syncTournamentParticipants(updatedTournament.id))
        .catch(() => {});
    }
    return result;
  }

  /**
   * Independently configure or update a stage (name, format, progression settings, and TournamentStageRuleSet)
   * before matches/brackets/groups/rounds are generated for that stage.
   */
  async configureStage(
    tournamentId: string,
    stageId: string,
    userId: string,
    dto: ConfigureStageDto,
  ) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        organizerProfile: true,
        settings: true,
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    if (!tournament.organizerProfile || tournament.organizerProfile.userId !== userId) {
      throw new ForbiddenException('You do not have permission to configure stages for this tournament.');
    }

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

    if (this.isStageLocked(stage)) {
      throw new ConflictException(
        `Cannot configure stage "${stage.name}" because matches, groups, or brackets have already been generated or the stage has started.`,
      );
    }

    const targetFormat = dto.format ?? stage.format;
    const gameRule = await this.resolveGameRuleMeta(tournament.gameTitle);
    const defaultGameMatchFormat = this.resolveDefaultMatchFormatFromGame(gameRule);

    const formatChanged = dto.format !== undefined && dto.format !== stage.format;
    const existingRuleSet = formatChanged ? null : stage.ruleSet;
    const incomingRuleSet = dto.ruleSet;

    const targetMatchFormat: MatchFormat =
      (incomingRuleSet?.matchFormat as MatchFormat) ??
      (existingRuleSet?.matchFormat as MatchFormat) ??
      defaultGameMatchFormat;
    const targetAllowDraws =
      incomingRuleSet?.allowDraws ?? existingRuleSet?.allowDraws ?? false;
    const targetGroupCount =
      incomingRuleSet?.groupCount ?? existingRuleSet?.groupCount ?? null;
    const targetQualifiersPerGroup =
      incomingRuleSet?.qualifiersPerGroup ??
      dto.qualifiersPerGroup ??
      existingRuleSet?.qualifiersPerGroup ??
      stage.qualifiersPerGroup ??
      null;
    const targetPlayoffFormat =
      incomingRuleSet?.playoffFormat ?? existingRuleSet?.playoffFormat ?? null;

    validateStageRules({
      gameTitle: tournament.gameTitle,
      stageFormat: targetFormat,
      matchFormat: targetMatchFormat,
      allowDraws: targetAllowDraws,
      groupCount: targetGroupCount,
      qualifiersPerGroup: targetQualifiersPerGroup,
      playoffFormat: targetPlayoffFormat,
      supportsDraws: gameRule.supportsDraws,
      supportsBestOf: gameRule.supportsBestOf,
      allowedMatchFormats: gameRule.allowedMatchFormats,
      isCustom: gameRule.isCustom,
      gameName: gameRule.name,
    });

    const qualNormalized =
      dto.qualificationRule !== undefined
        ? this.normalizeQualificationRule(dto.qualificationRule)
        : { rule: stage.qualificationRule };

    const ruleSetPayload = this.buildRuleSetPayload(
      { ...(existingRuleSet || {}), ...(incomingRuleSet || {}) },
      targetMatchFormat,
      tournament.settings?.checkInRequired,
      {
        groupCount: targetGroupCount ?? undefined,
        qualifiersPerGroup: targetQualifiersPerGroup ?? undefined,
        playoffFormat: targetPlayoffFormat ?? undefined,
      },
    );

    const runTx = async <T>(fn: (tx: any) => Promise<T>): Promise<T> => {
      if (typeof this.prisma.$transaction === 'function') {
        return this.prisma.$transaction(fn);
      }
      return fn(this.prisma);
    };

    const configuredStage = await runTx(async (tx) => {
      await tx.tournamentStageRuleSet.upsert({
        where: { stageId: stage.id },
        create: {
          stageId: stage.id,
          ...ruleSetPayload,
        },
        update: ruleSetPayload,
      });

      return tx.tournamentStage.update({
        where: { id: stage.id },
        data: {
          name: dto.name ?? stage.name,
          format: targetFormat as any,
          configStatus: StageConfigStatus.CONFIGURED,
          participantSource:
            dto.participantSource !== undefined
              ? this.normalizeParticipantSource(dto.participantSource, stage.order)
              : stage.participantSource,
          qualificationRule: qualNormalized.rule,
          qualificationCount:
            dto.qualificationCount !== undefined
              ? dto.qualificationCount
              : stage.qualificationCount,
          qualifiersPerGroup: targetQualifiersPerGroup,
          seedingOption:
            dto.seedingOption !== undefined
              ? this.normalizeSeedingOption(dto.seedingOption)
              : stage.seedingOption,
          stageOptions:
            dto.stageOptions !== undefined
              ? dto.stageOptions
              : dto.options !== undefined
                ? dto.options
                : stage.stageOptions,
        },
        include: {
          ruleSet: true,
          bracket: true,
        },
      });
    });

    await this.auditLogsService?.recordLog?.(
      userId,
      'STAGE_CONFIGURED',
      'TournamentStage',
      stage.id,
      { tournamentId, format: targetFormat, matchFormat: targetMatchFormat },
      tournamentId,
    )?.catch?.(() => {});

    await this.cacheService?.invalidateTournament(tournamentId)?.catch?.(() => {});
    return configuredStage;
  }

  async delete(id: string, userId: string) {
    // 1. Get existing tournament and verify ownership
    const tournament = await this.prisma.tournament.findUnique({
      where: { id },
      include: {
        organizerProfile: true,
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${id} not found`);
    }

    if (!tournament.organizerProfile || tournament.organizerProfile.userId !== userId) {
      throw new ForbiddenException('You do not have permission to delete this tournament');
    }

    // 2. Safely delete all dependent records and the parent tournament in atomic transaction
    await this.prisma.$transaction(async (tx) => {
      // Step A: Collect IDs of dependent stages, groups, venues, officials, and registrations
      const stages = await tx.tournamentStage.findMany({
        where: { tournamentId: id },
        select: { id: true },
      });
      const stageIds = stages.map((s) => s.id);

      const groups = await tx.tournamentGroup.findMany({
        where: { tournamentId: id },
        select: { id: true },
      });
      const groupIds = groups.map((g) => g.id);

      const brackets = await tx.bracket.findMany({
        where: { tournamentId: id },
        select: { id: true },
      });
      const bracketIds = brackets.map((b) => b.id);

      const venues = await tx.venue.findMany({
        where: { tournamentId: id },
        select: { id: true },
      });
      const venueIds = venues.map((v) => v.id);

      const officials = await tx.tournamentOfficial.findMany({
        where: { tournamentId: id },
        select: { id: true },
      });
      const officialIds = officials.map((o) => o.id);

      const registrations = await tx.registration.findMany({
        where: { tournamentId: id },
        select: { id: true },
      });
      const registrationIds = registrations.map((r) => r.id);

      const swissRounds = stageIds.length > 0
        ? await tx.swissRound.findMany({
            where: { stageId: { in: stageIds } },
            select: { id: true },
          })
        : [];
      const swissRoundIds = swissRounds.map((r) => r.id);

      const roundRobinRounds = stageIds.length > 0
        ? await tx.roundRobinRound.findMany({
            where: { stageId: { in: stageIds } },
            select: { id: true },
          })
        : [];
      const roundRobinRoundIds = roundRobinRounds.map((r) => r.id);

      // Collect all matches connected to this tournament
      const matchWhereOr: any[] = [];
      if (bracketIds.length > 0) matchWhereOr.push({ bracketId: { in: bracketIds } });
      if (stageIds.length > 0) matchWhereOr.push({ stageId: { in: stageIds } });
      if (swissRoundIds.length > 0) matchWhereOr.push({ swissRoundId: { in: swissRoundIds } });
      if (roundRobinRoundIds.length > 0) matchWhereOr.push({ roundRobinRoundId: { in: roundRobinRoundIds } });
      if (groupIds.length > 0) matchWhereOr.push({ groupId: { in: groupIds } });
      if (registrationIds.length > 0) {
        matchWhereOr.push({ playerOneRegistrationId: { in: registrationIds } });
        matchWhereOr.push({ playerTwoRegistrationId: { in: registrationIds } });
      }

      const matches = matchWhereOr.length > 0
        ? await tx.bracketMatch.findMany({
            where: { OR: matchWhereOr },
            select: { id: true },
          })
        : [];
      const matchIds = matches.map((m) => m.id);

      // Step B: Break circular self/foreign key on Tournament
      await tx.tournament.update({
        where: { id },
        data: { championRegistrationId: null },
      });

      // Step C: Delete match child assignments, schedules, disputes, and score submissions
      if (matchIds.length > 0 || officialIds.length > 0) {
        const assignmentOr: any[] = [];
        if (matchIds.length > 0) assignmentOr.push({ matchId: { in: matchIds } });
        if (officialIds.length > 0) assignmentOr.push({ tournamentOfficialId: { in: officialIds } });
        await tx.matchOfficialAssignment.deleteMany({
          where: { OR: assignmentOr },
        });
      }

      if (matchIds.length > 0 || venueIds.length > 0) {
        const schedOr: any[] = [];
        if (matchIds.length > 0) schedOr.push({ matchId: { in: matchIds } });
        if (venueIds.length > 0) schedOr.push({ venueId: { in: venueIds } });
        await tx.matchSchedule.deleteMany({
          where: { OR: schedOr },
        });
      }

      if (matchIds.length > 0 || registrationIds.length > 0) {
        const disputeOr: any[] = [];
        if (matchIds.length > 0) disputeOr.push({ matchId: { in: matchIds } });
        if (registrationIds.length > 0) disputeOr.push({ registrationId: { in: registrationIds } });
        await tx.matchDispute.deleteMany({
          where: { OR: disputeOr },
        });

        const scoreOr: any[] = [];
        if (matchIds.length > 0) scoreOr.push({ matchId: { in: matchIds } });
        if (registrationIds.length > 0) scoreOr.push({ submitterRegistrationId: { in: registrationIds } });
        await tx.matchScoreSubmission.deleteMany({
          where: { OR: scoreOr },
        });
      }

      // Step D: Delete tournament notifications and un-link audit logs
      const notifOr: any[] = [{ tournamentId: id }];
      if (matchIds.length > 0) notifOr.push({ matchId: { in: matchIds } });
      await tx.notification.deleteMany({
        where: { OR: notifOr },
      });

      const auditLogOr: any[] = [{ tournamentId: id }];
      if (matchIds.length > 0) auditLogOr.push({ matchId: { in: matchIds } });
      await tx.auditLog.updateMany({
        where: { OR: auditLogOr },
        data: { tournamentId: null, matchId: null },
      });

      // Step E: Delete stage & group standings / history referencing registrations
      if (stageIds.length > 0 || registrationIds.length > 0) {
        const pairingOr: any[] = [];
        if (stageIds.length > 0) pairingOr.push({ stageId: { in: stageIds } });
        if (registrationIds.length > 0) {
          pairingOr.push({ playerOneId: { in: registrationIds } });
          pairingOr.push({ playerTwoId: { in: registrationIds } });
        }
        await tx.pairingHistory.deleteMany({
          where: { OR: pairingOr },
        });

        const swissOr: any[] = [];
        if (stageIds.length > 0) swissOr.push({ stageId: { in: stageIds } });
        if (registrationIds.length > 0) swissOr.push({ registrationId: { in: registrationIds } });
        await tx.swissStanding.deleteMany({
          where: { OR: swissOr },
        });
      }

      if (stageIds.length > 0 || groupIds.length > 0 || registrationIds.length > 0) {
        const rrOr: any[] = [];
        if (stageIds.length > 0) rrOr.push({ stageId: { in: stageIds } });
        if (groupIds.length > 0) rrOr.push({ groupId: { in: groupIds } });
        if (registrationIds.length > 0) rrOr.push({ registrationId: { in: registrationIds } });
        await tx.roundRobinStanding.deleteMany({
          where: { OR: rrOr },
        });
      }

      if (groupIds.length > 0 || registrationIds.length > 0) {
        const groupPartOr: any[] = [];
        if (groupIds.length > 0) groupPartOr.push({ groupId: { in: groupIds } });
        if (registrationIds.length > 0) groupPartOr.push({ registrationId: { in: registrationIds } });
        await tx.groupParticipant.deleteMany({
          where: { OR: groupPartOr },
        });
      }

      // Step F: Delete Matches
      if (matchIds.length > 0) {
        await tx.bracketMatch.deleteMany({
          where: { id: { in: matchIds } },
        });
      }

      // Step G: Delete Rounds
      if (swissRoundIds.length > 0) {
        await tx.swissRound.deleteMany({
          where: { id: { in: swissRoundIds } },
        });
      }
      if (roundRobinRoundIds.length > 0) {
        await tx.roundRobinRound.deleteMany({
          where: { id: { in: roundRobinRoundIds } },
        });
      }

      // Step H: Delete Registrations
      await tx.registration.deleteMany({
        where: { tournamentId: id },
      });

      // Step I: Delete Bracket, Groups, Stages, Venues
      await tx.bracket.deleteMany({
        where: { tournamentId: id },
      });
      await tx.tournamentGroup.deleteMany({
        where: { tournamentId: id },
      });
      await tx.tournamentStage.deleteMany({
        where: { tournamentId: id },
      });
      await tx.venue.deleteMany({
        where: { tournamentId: id },
      });

      // Step J: Delete Officials and Invitations
      await tx.officialInvitation.deleteMany({
        where: { tournamentId: id },
      });
      await tx.tournamentOfficial.deleteMany({
        where: { tournamentId: id },
      });

      // Step K: Delete Settings, Branding, Metadata, RuleSet, ApiKeys, Webhooks
      await tx.tournamentSettings.deleteMany({
        where: { tournamentId: id },
      });
      await tx.tournamentBranding.deleteMany({
        where: { tournamentId: id },
      });
      await tx.tournamentMetadata.deleteMany({
        where: { tournamentId: id },
      });
      await tx.tournamentRuleSet.deleteMany({
        where: { tournamentId: id },
      });
      await tx.apiKey.deleteMany({
        where: { tournamentId: id },
      });
      await tx.webhook.deleteMany({
        where: { tournamentId: id },
      });

      // Step L: Delete the actual parent Tournament record
      await tx.tournament.delete({
        where: { id },
      });
    });

    // Record audit log entry for deletion
    await this.auditLogsService?.recordLog?.(
      userId,
      'TOURNAMENT_DELETED',
      'Tournament',
      tournament.id,
      { name: tournament.name, format: tournament.format },
      undefined,
    )?.catch?.(() => {});

    await this.cacheService.invalidateTournament(id).catch(() => {});
    return { message: 'Tournament deleted successfully' };
  }

  private async getTournamentStagesList(client: any, tournament: any): Promise<any[]> {
    if (Array.isArray(tournament?.stages) && tournament.stages.length > 0) {
      return tournament.stages;
    }
    const stageDelegate = client?.tournamentStage;
    if (stageDelegate?.findMany) {
      return stageDelegate.findMany({
        where: { tournamentId: tournament.id },
        orderBy: { order: 'asc' },
        include: { ruleSet: true },
      });
    }
    if (stageDelegate?.findFirst) {
      const first = await stageDelegate.findFirst({
        where: {
          tournamentId: tournament.id,
          format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
        },
        include: { ruleSet: true },
      });
      return first ? [first] : [];
    }
    return [];
  }

  private async resolveGroupStage(
    client: any,
    tournament: any,
    stageId?: string,
    options?: { allowCreateStage?: boolean },
  ): Promise<{ stage: any | null; stages: any[]; isMultiStage: boolean }> {
    const stages = await this.getTournamentStagesList(client, tournament);
    const isMultiStage = tournament.format === TournamentFormat.MULTI_STAGE || stages.length > 1;

    if (stageId) {
      let stage = stages.find((s: any) => s.id === stageId) || null;
      if (!stage && client?.tournamentStage) {
        if (client.tournamentStage.findUnique) {
          stage = await client.tournamentStage.findUnique({
            where: { id: stageId },
            include: { ruleSet: true },
          });
        } else if (client.tournamentStage.findFirst) {
          stage = await client.tournamentStage.findFirst({
            where: { id: stageId, tournamentId: tournament.id },
            include: { ruleSet: true },
          });
        }
      }

      const stageTournamentId = stage?.tournamentId ?? stage?.tournament?.id;
      if (!stage || (stageTournamentId && stageTournamentId !== tournament.id)) {
        throw new NotFoundException(`Stage with ID ${stageId} not found for tournament ${tournament.id}.`);
      }

      if (stage.format !== TournamentFormat.GROUP_STAGE_PLAYOFFS) {
        throw new BadRequestException(
          `Stage "${stage.name || stage.id}" has format ${stage.format}, which is incompatible with group stage operations.`,
        );
      }

      return { stage, stages, isMultiStage };
    }

    const groupStages = stages.filter((s: any) => s.format === TournamentFormat.GROUP_STAGE_PLAYOFFS);
    if (groupStages.length > 1) {
      throw new BadRequestException(
        'Tournament has multiple GROUP_STAGE_PLAYOFFS stages; stageId is required.',
      );
    }

    if (groupStages.length === 1) {
      return { stage: groupStages[0], stages, isMultiStage };
    }

    if (stages.length > 0 || tournament.format === TournamentFormat.MULTI_STAGE) {
      throw new BadRequestException('No GROUP_STAGE_PLAYOFFS stage found for this tournament.');
    }

    if (options?.allowCreateStage && client?.tournamentStage?.create) {
      const created = await client.tournamentStage.create({
        data: {
          tournamentId: tournament.id,
          name: 'Group Stage',
          order: 1,
          format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
          status: TournamentStatus.LIVE,
          configStatus: StageConfigStatus.CONFIGURED,
        },
        include: { ruleSet: true },
      });
      return { stage: created, stages: [created], isMultiStage: false };
    }

    return { stage: null, stages, isMultiStage };
  }

  private filterGroupsForStage(
    groups: any[],
    stageId: string | null,
    allowLegacyNullGroups: boolean,
  ): any[] {
    if (!Array.isArray(groups)) {
      return [];
    }
    if (!stageId) {
      return allowLegacyNullGroups ? groups : [];
    }
    return groups.filter(
      (g: any) => g.stageId === stageId || (allowLegacyNullGroups && (g.stageId === null || g.stageId === undefined)),
    );
  }

  async generateGroups(
    tournamentId: string,
    userId: string,
    forceRegenerate?: boolean,
    stageId?: string,
  ) {
    // 1. Fetch the tournament with ruleSet, stages, groups, and organizerProfile
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        organizerProfile: true,
        ruleSet: true,
        stages: {
          orderBy: { order: 'asc' },
          include: { ruleSet: true },
        },
        groups: {
          include: {
            participants: true,
          },
        },
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    if (!tournament.organizerProfile || tournament.organizerProfile.userId !== userId) {
      throw new ForbiddenException('Only the tournament organizer can perform this action.');
    }

    // Validation
    // - Tournament format must be GROUP_STAGE_PLAYOFFS or MULTI_STAGE
    if (
      tournament.format !== TournamentFormat.GROUP_STAGE_PLAYOFFS &&
      tournament.format !== TournamentFormat.MULTI_STAGE
    ) {
      throw new BadRequestException('Tournament format must be GROUP_STAGE_PLAYOFFS to generate groups.');
    }

    const { stage, isMultiStage } = await this.resolveGroupStage(this.prisma, tournament, stageId, {
      allowCreateStage: true,
    });

    if (stage?.configStatus === StageConfigStatus.PENDING_CONFIG) {
      throw new BadRequestException(
        `Stage "${stage.name}" must be configured before generating groups.`,
      );
    }

    const effectiveRuleSet = stage?.ruleSet ?? tournament.ruleSet;
    if (!effectiveRuleSet) {
      throw new BadRequestException('A rule set must be configured before generating groups.');
    }

    // - groupCount must be configured
    const G = effectiveRuleSet.groupCount;
    if (G === undefined || G === null || G <= 0) {
      throw new BadRequestException('groupCount must be configured before generating groups.');
    }

    const allowLegacyNullGroups = !stageId && !isMultiStage;
    const existingStageGroups = this.filterGroupsForStage(
      tournament.groups || [],
      stage?.id ?? null,
      allowLegacyNullGroups,
    );

    // - Reject generation if groups already exist for this stage (unless forced)
    if (existingStageGroups.length > 0 && forceRegenerate !== true) {
      throw new ConflictException('Groups have already been generated for this tournament.');
    }

    // Fetch participants: prefer persisted stage qualifiers when stage already has them
    let approvedRegistrations: any[] = [];
    let usedStageParticipants = false;
    let hasAuthoritativeStageSeeds = false;

    if (stage?.id && this.prisma.tournamentStageParticipant?.findMany) {
      const stageParticipantRows = await this.prisma.tournamentStageParticipant.findMany({
        where: {
          stageId: stage.id,
          status: { in: [StageParticipantStatus.ACTIVE, StageParticipantStatus.QUALIFIED] },
        },
        include: {
          registration: {
            include: {
              playerProfile: true,
            },
          },
        },
        orderBy: [
          { seed: 'asc' },
          { sourceRank: 'asc' },
          { createdAt: 'asc' },
        ],
      });

      if (Array.isArray(stageParticipantRows) && stageParticipantRows.length > 0) {
        const sortedRows = [...stageParticipantRows].sort(
          (a: any, b: any) => (a.seed ?? Number.MAX_SAFE_INTEGER) - (b.seed ?? Number.MAX_SAFE_INTEGER),
        );
        const missingRegs = sortedRows.some((sp: any) => !sp.registration);
        const regById = new Map<string, any>();
        if (missingRegs && this.prisma.registration?.findMany) {
          const regs = await this.prisma.registration.findMany({
            where: {
              tournamentId,
              id: { in: sortedRows.map((sp: any) => sp.registrationId) },
            },
            include: { playerProfile: true },
          });
          for (const r of regs || []) {
            regById.set(r.id, r);
          }
        }
        approvedRegistrations = sortedRows
          .map((sp: any) => {
            const reg = sp.registration || regById.get(sp.registrationId);
            if (!reg || reg.status !== RegistrationStatus.APPROVED) return null;
            return {
              ...reg,
              seed: sp.seed ?? reg.seed ?? null,
              stageParticipantSeed: sp.seed ?? null,
            };
          })
          .filter(Boolean);
        usedStageParticipants = true;
        hasAuthoritativeStageSeeds = sortedRows.some((sp: any) => sp.seed !== null && sp.seed !== undefined);
      } else if (stage.participantSource === StageParticipantSource.PREVIOUS_STAGE) {
        const precedingStages = (tournament.stages || [])
          .filter((s: any) => s.order < stage.order)
          .sort((a: any, b: any) => a.order - b.order);
        const immediatePrevStage = precedingStages[precedingStages.length - 1];
        if (immediatePrevStage?.format === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
          throw new BadRequestException(
            `Stage "${stage.name}" requires qualified participants from the previous stage. Advance the previous stage first.`,
          );
        }
      }
    } else if (stage?.participantSource === StageParticipantSource.PREVIOUS_STAGE) {
      const precedingStages = (tournament.stages || [])
        .filter((s: any) => s.order < stage.order)
        .sort((a: any, b: any) => a.order - b.order);
      const immediatePrevStage = precedingStages[precedingStages.length - 1];
      if (immediatePrevStage?.format === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
        throw new BadRequestException(
          `Stage "${stage.name}" requires qualified participants from the previous stage. Advance the previous stage first.`,
        );
      }
    }

    if (!usedStageParticipants) {
      // Fetch approved registrations
      approvedRegistrations = await this.prisma.registration.findMany({
        where: {
          tournamentId,
          status: RegistrationStatus.APPROVED,
        },
        include: {
          playerProfile: true,
        },
      });
    }

    // - Registered participants must be at least groupCount
    if (approvedRegistrations.length < G) {
      throw new BadRequestException(`Registered participants must be at least the configured groupCount of ${G}.`);
    }

    // Seeding: order approved registrations
    const seedingMethod = effectiveRuleSet.seedingMethod;
    const participants = [...approvedRegistrations];

    if (usedStageParticipants && hasAuthoritativeStageSeeds) {
      participants.sort((a, b) => {
        const sA = a.stageParticipantSeed ?? a.seed ?? Number.MAX_SAFE_INTEGER;
        const sB = b.stageParticipantSeed ?? b.seed ?? Number.MAX_SAFE_INTEGER;
        return sA - sB;
      });
    } else if (seedingMethod === SeedingMethod.RANDOM) {
      // Fisher-Yates shuffle
      for (let i = participants.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [participants[i], participants[j]] = [participants[j], participants[i]];
      }
    } else if (seedingMethod === SeedingMethod.REGISTRATION_ORDER) {
      participants.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    } else if (seedingMethod === SeedingMethod.MANUAL) {
      participants.sort((a, b) => {
        if (a.seed !== null && b.seed !== null) return a.seed - b.seed;
        if (a.seed !== null) return -1;
        if (b.seed !== null) return 1;
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      });
    } else if (seedingMethod === SeedingMethod.RANKING) {
      participants.sort((a, b) => {
        const aVerified = a.playerProfile?.isVerified ? 1 : 0;
        const bVerified = b.playerProfile?.isVerified ? 1 : 0;
        if (aVerified !== bVerified) return bVerified - aVerified;
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      });
    }

    // Snake seeding distribution
    const groupsData: any[][] = Array.from({ length: G }, () => []);
    for (let i = 0; i < participants.length; i++) {
      const round = Math.floor(i / G);
      const rem = i % G;
      const groupIndex = (round % 2 === 0) ? rem : (G - 1 - rem);
      groupsData[groupIndex].push(participants[i]);
    }

    // Generate names helper
    const getGroupName = (index: number) => {
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      if (index < 26) {
        return `Group ${alphabet[index]}`;
      }
      return `Group ${index + 1}`;
    };

    // Execute transaction to persist groups and participant assignments scoped to this stage
    await this.prisma.$transaction(async (tx) => {
      if (existingStageGroups.length > 0) {
        // Delete only existing groups belonging to this stage (cascade deletes group participants)
        const deleteWhere: any = stage?.id
          ? isMultiStage
            ? { tournamentId, stageId: stage.id }
            : { tournamentId, OR: [{ stageId: stage.id }, { stageId: null }] }
          : { tournamentId };
        await tx.tournamentGroup.deleteMany({
          where: deleteWhere,
        });
      }

      for (let g = 0; g < G; g++) {
        const name = getGroupName(g);
        const groupParticipants = groupsData[g];

        await tx.tournamentGroup.create({
          data: {
            tournamentId,
            ...(stage?.id ? { stageId: stage.id } : {}),
            name,
            participants: {
              create: groupParticipants.map((p) => ({
                registrationId: p.id,
              })),
            },
          },
        });
      }
    });

    if (stage?.id && (this.cacheService as any)?.invalidateStage) {
      await (this.cacheService as any).invalidateStage(tournamentId, stage.id).catch(() => {});
      await (this.cacheService as any).invalidateTournamentSummary?.(tournamentId)?.catch?.(() => {});
    } else {
      await this.cacheService?.invalidateTournament(tournamentId).catch(() => {});
    }

    // Return newly generated groups for this stage
    const groupWhere: any = stage?.id ? { tournamentId, stageId: stage.id } : { tournamentId };
    return this.prisma.tournamentGroup.findMany({
      where: groupWhere,
      include: {
        participants: {
          include: {
            registration: {
              include: {
                playerProfile: true,
              },
            },
          },
        },
      },
      orderBy: {
        name: 'asc',
      },
    });
  }

  async getGroups(tournamentId: string, stageId?: string) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        stages: {
          orderBy: { order: 'asc' },
          include: { ruleSet: true },
        },
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    let resolvedStageId: string | undefined = stageId;
    let isMultiStage = false;
    if (
      stageId ||
      tournament.format === TournamentFormat.GROUP_STAGE_PLAYOFFS ||
      tournament.format === TournamentFormat.MULTI_STAGE ||
      (Array.isArray((tournament as any).stages) && (tournament as any).stages.length > 0)
    ) {
      const stages = await this.getTournamentStagesList(this.prisma, tournament);
      isMultiStage = tournament.format === TournamentFormat.MULTI_STAGE || stages.length > 1;
      if (stageId || stages.some((s: any) => s.format === TournamentFormat.GROUP_STAGE_PLAYOFFS)) {
        const resolved = await this.resolveGroupStage(this.prisma, tournament, stageId, {
          allowCreateStage: false,
        });
        resolvedStageId = resolved.stage?.id;
      }
    }

    const key = CacheKeys.getPublicApiKey('groups', tournamentId, resolvedStageId);
    const ttl = this.configService?.get<number>('app.cache.ttl.publicApi', 60) ?? 60;

    const fetcher = async () => {
      const whereClause: any = resolvedStageId
        ? isMultiStage
          ? { tournamentId, stageId: resolvedStageId }
          : { tournamentId, OR: [{ stageId: resolvedStageId }, { stageId: null }] }
        : { tournamentId };

      return this.prisma.tournamentGroup.findMany({
        where: whereClause,
        include: {
          participants: {
            include: {
              registration: {
                include: {
                  playerProfile: true,
                },
              },
            },
          },
        },
        orderBy: {
          name: 'asc',
        },
      });
    };

    return this.cacheService ? this.cacheService.wrap(key, ttl, fetcher) : fetcher();
  }

  async generateGroupFixtures(
    tournamentId: string,
    userId: string,
    forceRegenerate?: boolean,
    stageId?: string,
  ) {
    // 1. Fetch the tournament with ruleSet, stages, groups, and organizerProfile
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        organizerProfile: true,
        ruleSet: true,
        stages: {
          orderBy: { order: 'asc' },
          include: { ruleSet: true },
        },
        groups: {
          include: {
            participants: {
              include: {
                registration: true,
              },
            },
          },
        },
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    if (!tournament.organizerProfile || tournament.organizerProfile.userId !== userId) {
      throw new ForbiddenException('Only the tournament organizer can perform this action.');
    }

    // Validation
    // - Tournament format must be GROUP_STAGE_PLAYOFFS or MULTI_STAGE
    if (
      tournament.format !== TournamentFormat.GROUP_STAGE_PLAYOFFS &&
      tournament.format !== TournamentFormat.MULTI_STAGE
    ) {
      throw new BadRequestException('Tournament format must be GROUP_STAGE_PLAYOFFS to generate group fixtures.');
    }

    const { stage, isMultiStage } = await this.resolveGroupStage(this.prisma, tournament, stageId, {
      allowCreateStage: true,
    });

    if (!stage) {
      throw new BadRequestException('No GROUP_STAGE_PLAYOFFS stage found for this tournament.');
    }

    if (stage.configStatus === StageConfigStatus.PENDING_CONFIG) {
      throw new BadRequestException(
        `Stage "${stage.name}" must be configured before generating group fixtures.`,
      );
    }

    const effectiveRuleSet = stage.ruleSet ?? tournament.ruleSet;
    if (!effectiveRuleSet) {
      throw new BadRequestException('A rule set must be configured before generating group fixtures.');
    }

    const allowLegacyNullGroups = !stageId && !isMultiStage;
    const stageGroups = this.filterGroupsForStage(
      tournament.groups || [],
      stage.id,
      allowLegacyNullGroups,
    );

    // - Groups must already exist for this stage
    if (stageGroups.length === 0) {
      throw new BadRequestException('Groups must be generated before generating fixtures.');
    }

    // - Each group must contain at least two participants
    for (const group of stageGroups) {
      if (group.participants.length < 2) {
        throw new BadRequestException(`Group ${group.name} must contain at least two participants to generate fixtures.`);
      }
    }

    const stageGroupIds = stageGroups.map((g: any) => g.id);

    // Check if fixtures already exist for this stage's groups
    const existingMatches = await this.prisma.bracketMatch.findMany({
      where: {
        groupId: { in: stageGroupIds },
      },
    });

    if (existingMatches.length > 0 && forceRegenerate !== true) {
      throw new ConflictException('Group fixtures have already been generated for this tournament.');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      // Adopt legacy null-stage groups onto stage.id if single-stage
      if (allowLegacyNullGroups && tx.tournamentGroup?.updateMany) {
        const legacyGroupIds = stageGroups.filter((g: any) => !g.stageId).map((g: any) => g.id);
        if (legacyGroupIds.length > 0) {
          await tx.tournamentGroup.updateMany({
            where: { id: { in: legacyGroupIds }, stageId: null },
            data: { stageId: stage.id },
          });
        }
      }

      if (existingMatches.length > 0) {
        // Delete existing bracket matches scoped to this stage's groups
        await tx.bracketMatch.deleteMany({
          where: {
            groupId: { in: stageGroupIds },
          },
        });

        // Delete any existing standings for these groups within this stage
        await tx.roundRobinStanding.deleteMany({
          where: {
            stageId: stage.id,
            groupId: { in: stageGroupIds },
          },
        });

        // Delete rounds for this stage to regenerate them cleanly
        await tx.roundRobinRound.deleteMany({
          where: { stageId: stage.id },
        });
      }

      // Calculate total rounds to be played based on maximum group size
      let maxGroupSize = 0;
      for (const group of stageGroups) {
        if (group.participants.length > maxGroupSize) {
          maxGroupSize = group.participants.length;
        }
      }

      const isDouble = effectiveRuleSet?.roundRobinType === 'DOUBLE';
      const isOdd = maxGroupSize % 2 !== 0;
      const baseRounds = isOdd ? maxGroupSize : maxGroupSize - 1;
      const totalRounds = isDouble ? baseRounds * 2 : baseRounds;

      // Create all rounds (RoundRobinRound records)
      const createdRounds: any[] = [];
      for (let roundNumber = 1; roundNumber <= totalRounds; roundNumber++) {
        const round = await tx.roundRobinRound.create({
          data: {
            stageId: stage.id,
            roundNumber,
            status: 'PENDING',
          },
        });
        createdRounds.push(round);
      }

      const tournamentWithStageRules = {
        ...tournament,
        ruleSet: effectiveRuleSet,
      };

      // Generate fixtures and initialize standings separately for each group
      for (const group of stageGroups) {
        const registrations = group.participants.map((gp: any) => gp.registration);

        await this.roundRobinFixtureService.generateFixtures(
          tx,
          stage.id,
          createdRounds,
          tournamentWithStageRules,
          registrations,
          group.id,
        );

        await this.roundRobinStandingsService.initializeStandings(
          stage.id,
          tx,
          group.id,
        );
      }

      return {
        message: `Successfully generated group fixtures across ${totalRounds} rounds and zeroed standings for each group.`,
        stageId: stage.id,
        totalRounds,
      };
    });

    if ((this.cacheService as any)?.invalidateStage) {
      await (this.cacheService as any).invalidateStage(tournamentId, stage.id).catch(() => {});
      await (this.cacheService as any).invalidateTournamentSummary?.(tournamentId)?.catch?.(() => {});
    } else {
      await this.cacheService?.invalidateTournament(tournamentId).catch(() => {});
    }
    return result;
  }

  async getGroupStandings(tournamentId: string, stageId?: string) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        stages: {
          orderBy: { order: 'asc' },
          include: { ruleSet: true },
        },
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    let resolvedStageId: string | undefined = stageId;
    let isMultiStage = false;
    if (
      stageId ||
      tournament.format === TournamentFormat.GROUP_STAGE_PLAYOFFS ||
      tournament.format === TournamentFormat.MULTI_STAGE ||
      (Array.isArray((tournament as any).stages) && (tournament as any).stages.length > 0)
    ) {
      const stages = await this.getTournamentStagesList(this.prisma, tournament);
      isMultiStage = tournament.format === TournamentFormat.MULTI_STAGE || stages.length > 1;
      if (stageId || stages.some((s: any) => s.format === TournamentFormat.GROUP_STAGE_PLAYOFFS)) {
        const resolved = await this.resolveGroupStage(this.prisma, tournament, stageId, {
          allowCreateStage: false,
        });
        resolvedStageId = resolved.stage?.id;
      }
    }

    const key = CacheKeys.getStandingsKey(
      tournamentId,
      resolvedStageId ? `groups:${resolvedStageId}` : 'groups',
    );
    const ttl = this.configService?.get<number>('app.cache.ttl.standings', 300) ?? 300;

    const fetcher = async () => {
      const whereClause: any = resolvedStageId
        ? isMultiStage
          ? { tournamentId, stageId: resolvedStageId }
          : { tournamentId, OR: [{ stageId: resolvedStageId }, { stageId: null }] }
        : { tournamentId };

      return this.prisma.tournamentGroup.findMany({
        where: whereClause,
        include: {
          standings: {
            ...(resolvedStageId ? { where: { stageId: resolvedStageId } } : {}),
            include: {
              registration: {
                include: {
                  playerProfile: true,
                },
              },
            },
            orderBy: {
              currentRank: 'asc',
            },
          },
        },
        orderBy: {
          name: 'asc',
        },
      });
    };

    return this.cacheService ? this.cacheService.wrap(key, ttl, fetcher) : fetcher();
  }

  async getGroupFixtures(tournamentId: string, stageId?: string) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        stages: {
          orderBy: { order: 'asc' },
          include: { ruleSet: true },
        },
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    let resolvedStageId: string | undefined = stageId;
    let isMultiStage = false;
    if (
      stageId ||
      tournament.format === TournamentFormat.GROUP_STAGE_PLAYOFFS ||
      tournament.format === TournamentFormat.MULTI_STAGE ||
      (Array.isArray((tournament as any).stages) && (tournament as any).stages.length > 0)
    ) {
      const stages = await this.getTournamentStagesList(this.prisma, tournament);
      isMultiStage = tournament.format === TournamentFormat.MULTI_STAGE || stages.length > 1;
      if (stageId || stages.some((s: any) => s.format === TournamentFormat.GROUP_STAGE_PLAYOFFS)) {
        const resolved = await this.resolveGroupStage(this.prisma, tournament, stageId, {
          allowCreateStage: false,
        });
        resolvedStageId = resolved.stage?.id;
      }
    }

    const key = CacheKeys.getPublicApiKey('group_fixtures', tournamentId, resolvedStageId);
    const ttl = this.configService?.get<number>('app.cache.ttl.publicApi', 60) ?? 60;

    const fetcher = async () => {
      const whereClause: any = resolvedStageId
        ? isMultiStage
          ? { tournamentId, stageId: resolvedStageId }
          : { tournamentId, OR: [{ stageId: resolvedStageId }, { stageId: null }] }
        : { tournamentId };

      return this.prisma.tournamentGroup.findMany({
        where: whereClause,
        include: {
          matches: {
            include: {
              playerOneRegistration: { include: { playerProfile: true } },
              playerTwoRegistration: { include: { playerProfile: true } },
              winnerRegistration: { include: { playerProfile: true } },
              roundRobinRound: true,
            },
            orderBy: [
              { round: 'asc' },
              { matchNumber: 'asc' },
            ],
          },
        },
        orderBy: {
          name: 'asc',
        },
      });
    };

    return this.cacheService ? this.cacheService.wrap(key, ttl, fetcher) : fetcher();
  }

  private resolveQualifiersPerGroup(stage: any, tournament: any): number | null {
    let fromMetadata: number | undefined;
    if (tournament?.metadata?.rules) {
      try {
        const parsed =
          typeof tournament.metadata.rules === 'string' && tournament.metadata.rules.trim().startsWith('{')
            ? JSON.parse(tournament.metadata.rules)
            : tournament.metadata.rules;
        if (parsed && Array.isArray(parsed.stagesConfig)) {
          const matchedCfg = stage
            ? parsed.stagesConfig.find(
                (c: any) =>
                  c.id === stage.id ||
                  (c.order !== undefined && c.order === stage.order) ||
                  (c.name && c.name === stage.name),
              )
            : parsed.stagesConfig[0];
          fromMetadata =
            matchedCfg?.qualifiersPerGroup ??
            matchedCfg?.options?.qualifiersPerGroup ??
            matchedCfg?.options?.qualificationCount;
        }
      } catch {}
    }

    const raw =
      stage?.ruleSet?.qualifiersPerGroup ??
      stage?.qualifiersPerGroup ??
      (stage?.stageOptions as any)?.qualifiersPerGroup ??
      (stage?.stageOptions as any)?.qualificationCount ??
      (stage as any)?.options?.qualifiersPerGroup ??
      (stage as any)?.options?.qualificationCount ??
      (stage as any)?.qualificationCount ??
      fromMetadata ??
      tournament?.ruleSet?.qualifiersPerGroup;

    if (raw === undefined || raw === null) {
      return null;
    }
    const parsed = Number(raw);
    if (!Number.isInteger(parsed) || parsed < 1) {
      return null;
    }
    return parsed;
  }

  private getTieBreakerService(): RoundRobinTieBreakerService {
    return this.roundRobinTieBreakerService ?? new RoundRobinTieBreakerService();
  }

  private resolveSwissQualificationCount(stage: any, tournament: any): number | null {
    let fromMetadataCount: number | undefined;
    let fromMetadataRule: string | undefined;

    if (tournament?.metadata?.rules) {
      try {
        const parsed =
          typeof tournament.metadata.rules === 'string' && tournament.metadata.rules.trim().startsWith('{')
            ? JSON.parse(tournament.metadata.rules)
            : tournament.metadata.rules;
        if (parsed && Array.isArray(parsed.stagesConfig)) {
          const matchedCfg = stage
            ? parsed.stagesConfig.find(
                (c: any) =>
                  c.id === stage.id ||
                  (c.order !== undefined && c.order === stage.order) ||
                  (c.name && c.name === stage.name),
              )
            : parsed.stagesConfig[0];
          fromMetadataCount =
            matchedCfg?.qualificationCount ??
            matchedCfg?.options?.qualificationCount;
          fromMetadataRule = matchedCfg?.qualificationRule;
        }
      } catch {}
    }

    const inferredFromRule =
      this.normalizeQualificationRule(stage?.qualificationRule).inferredCount ??
      this.normalizeQualificationRule(fromMetadataRule).inferredCount;

    const raw =
      stage?.qualificationCount ??
      (stage?.stageOptions as any)?.qualificationCount ??
      (stage as any)?.options?.qualificationCount ??
      fromMetadataCount ??
      inferredFromRule ??
      stage?.qualifiersPerGroup ??
      stage?.ruleSet?.qualifiersPerGroup;

    if (raw === undefined || raw === null) {
      return null;
    }
    const parsed = Number(raw);
    if (!Number.isInteger(parsed) || parsed < 1) {
      return null;
    }
    return parsed;
  }

  private buildAuthoritativeSwissQualifiers(
    sourceStage: any,
    swissStandings: any[],
    qualificationCount: number,
    stageSeedMap: Map<string, number>,
  ): Array<{
    registration: any;
    registrationId: string;
    sourceGroupId: string | null;
    sourceGroupName: string | null;
    sourceRank: number;
    seed: number;
    standing: any;
  }> {
    if (!Array.isArray(swissStandings) || swissStandings.length === 0) {
      throw new BadRequestException(
        `Source Swiss stage "${sourceStage.name}" has no standings available.`,
      );
    }

    if (swissStandings.length < qualificationCount) {
      throw new BadRequestException(
        `Source Swiss stage "${sourceStage.name}" has only ${swissStandings.length} standings entries, but ${qualificationCount} qualifiers are required.`,
      );
    }

    for (const s of swissStandings) {
      if (
        typeof s.points !== 'number' ||
        !Number.isFinite(s.points) ||
        typeof s.buchholz !== 'number' ||
        !Number.isFinite(s.buchholz) ||
        typeof s.medianBuchholz !== 'number' ||
        !Number.isFinite(s.medianBuchholz) ||
        typeof s.sonnebornBerger !== 'number' ||
        !Number.isFinite(s.sonnebornBerger) ||
        typeof s.wins !== 'number' ||
        !Number.isFinite(s.wins) ||
        typeof s.currentRank !== 'number' ||
        !Number.isFinite(s.currentRank) ||
        s.currentRank < 1
      ) {
        throw new BadRequestException(
          `Standings for Swiss stage "${sourceStage.name}" contain invalid score or ranking data.`,
        );
      }
    }

    const EPS = 1e-9;
    const compareSwissPerformance = (a: any, b: any): number => {
      if (Math.abs((b.points ?? 0) - (a.points ?? 0)) > EPS) {
        return (b.points ?? 0) - (a.points ?? 0);
      }
      if (Math.abs((b.buchholz ?? 0) - (a.buchholz ?? 0)) > EPS) {
        return (b.buchholz ?? 0) - (a.buchholz ?? 0);
      }
      if (Math.abs((b.medianBuchholz ?? 0) - (a.medianBuchholz ?? 0)) > EPS) {
        return (b.medianBuchholz ?? 0) - (a.medianBuchholz ?? 0);
      }
      if (Math.abs((b.sonnebornBerger ?? 0) - (a.sonnebornBerger ?? 0)) > EPS) {
        return (b.sonnebornBerger ?? 0) - (a.sonnebornBerger ?? 0);
      }
      if ((b.wins ?? 0) !== (a.wins ?? 0)) {
        return (b.wins ?? 0) - (a.wins ?? 0);
      }
      return 0;
    };

    const ordered = [...swissStandings].sort((a, b) => {
      const perfDiff = compareSwissPerformance(a, b);
      if (perfDiff !== 0) return perfDiff;

      const rawSeedA = stageSeedMap.get(a.registrationId) ?? a.registration?.seed;
      const rawSeedB = stageSeedMap.get(b.registrationId) ?? b.registration?.seed;
      const seedA = rawSeedA !== null && rawSeedA !== undefined ? rawSeedA : Infinity;
      const seedB = rawSeedB !== null && rawSeedB !== undefined ? rawSeedB : Infinity;
      if (seedA !== seedB) return seedA - seedB;

      return String(a.registrationId).localeCompare(String(b.registrationId));
    });

    if (ordered.length > qualificationCount) {
      const lastQualifier = ordered[qualificationCount - 1];
      const firstEliminated = ordered[qualificationCount];
      if (compareSwissPerformance(lastQualifier, firstEliminated) === 0) {
        const tied = ordered.filter((s) => compareSwissPerformance(s, lastQualifier) === 0);
        const names = tied.map(
          (s) => s.registration?.playerProfile?.displayName || s.registrationId,
        );
        throw new BadRequestException(
          `Cannot advance from "${sourceStage.name}": Unresolved qualification tie at cutoff (${qualificationCount}) on ${lastQualifier.points} pts (Buchholz ${lastQualifier.buchholz}, Median Buchholz ${lastQualifier.medianBuchholz}, Sonneborn-Berger ${lastQualifier.sonnebornBerger}, Wins ${lastQualifier.wins}) among: ${names.join(', ')}. Resolve the qualification tie before advancing.`,
        );
      }
    }

    return ordered.slice(0, qualificationCount).map((s, idx) => {
      if (!s.registration) {
        throw new BadRequestException(
          `Registration data missing for qualified Swiss participant ${s.registrationId} in "${sourceStage.name}".`,
        );
      }
      const rank = idx + 1;
      return {
        registration: s.registration,
        registrationId: s.registrationId,
        sourceGroupId: null,
        sourceGroupName: null,
        sourceRank: rank,
        seed: rank,
        standing: s,
      };
    });
  }

  private resolveRoundRobinQualificationCount(stage: any, tournament: any): number | null {
    let fromMetadataCount: number | undefined;
    let fromMetadataRule: string | undefined;

    if (tournament?.metadata?.rules) {
      try {
        const parsed =
          typeof tournament.metadata.rules === 'string' && tournament.metadata.rules.trim().startsWith('{')
            ? JSON.parse(tournament.metadata.rules)
            : tournament.metadata.rules;
        if (parsed && Array.isArray(parsed.stagesConfig)) {
          const matchedCfg = stage
            ? parsed.stagesConfig.find(
                (c: any) =>
                  c.id === stage.id ||
                  (c.order !== undefined && c.order === stage.order) ||
                  (c.name && c.name === stage.name),
              )
            : parsed.stagesConfig[0];
          fromMetadataCount =
            matchedCfg?.qualificationCount ??
            matchedCfg?.options?.qualificationCount ??
            matchedCfg?.qualifiersPerGroup ??
            matchedCfg?.options?.qualifiersPerGroup;
          fromMetadataRule = matchedCfg?.qualificationRule;
        }
      } catch {}
    }

    const inferredFromRule =
      this.normalizeQualificationRule(stage?.qualificationRule).inferredCount ??
      this.normalizeQualificationRule(fromMetadataRule).inferredCount;

    const raw =
      stage?.qualificationCount ??
      (stage?.stageOptions as any)?.qualificationCount ??
      (stage as any)?.options?.qualificationCount ??
      fromMetadataCount ??
      inferredFromRule ??
      stage?.qualifiersPerGroup ??
      (stage?.stageOptions as any)?.qualifiersPerGroup ??
      (stage as any)?.options?.qualifiersPerGroup ??
      stage?.ruleSet?.qualifiersPerGroup;

    if (raw === undefined || raw === null) {
      return null;
    }
    const parsed = Number(raw);
    if (!Number.isInteger(parsed) || parsed < 1) {
      return null;
    }
    return parsed;
  }

  private buildAuthoritativeRoundRobinQualifiers(
    sourceStage: any,
    rrStandings: any[],
    completedMatches: any[],
    qualificationCount: number,
    stageSeedMap: Map<string, number>,
    tournament?: any,
  ): Array<{
    registration: any;
    registrationId: string;
    sourceGroupId: string | null;
    sourceGroupName: string | null;
    sourceRank: number;
    seed: number;
    standing: any;
  }> {
    if (!Array.isArray(rrStandings) || rrStandings.length === 0) {
      throw new BadRequestException(
        `Source Round Robin stage "${sourceStage.name}" has no standings available.`,
      );
    }

    if (rrStandings.length < qualificationCount) {
      throw new BadRequestException(
        `Source Round Robin stage "${sourceStage.name}" has only ${rrStandings.length} standings entries, but ${qualificationCount} qualifiers are required.`,
      );
    }

    for (const s of rrStandings) {
      if (
        typeof s.points !== 'number' ||
        !Number.isFinite(s.points) ||
        typeof s.scoreDifference !== 'number' ||
        !Number.isFinite(s.scoreDifference) ||
        typeof s.pointsFor !== 'number' ||
        !Number.isFinite(s.pointsFor) ||
        typeof s.pointsAgainst !== 'number' ||
        !Number.isFinite(s.pointsAgainst) ||
        typeof s.wins !== 'number' ||
        !Number.isFinite(s.wins) ||
        typeof s.losses !== 'number' ||
        !Number.isFinite(s.losses) ||
        typeof s.draws !== 'number' ||
        !Number.isFinite(s.draws) ||
        typeof s.winPercentage !== 'number' ||
        !Number.isFinite(s.winPercentage) ||
        typeof s.currentRank !== 'number' ||
        !Number.isFinite(s.currentRank) ||
        s.currentRank < 1
      ) {
        throw new BadRequestException(
          `Standings for Round Robin stage "${sourceStage.name}" contain invalid score or ranking data.`,
        );
      }
      if (rrStandings.length >= 2 && (typeof s.gamesPlayed !== 'number' || s.gamesPlayed < 1)) {
        throw new BadRequestException(
          `Standings for Round Robin stage "${sourceStage.name}" have not recorded completed games for participant ${s.registrationId}.`,
        );
      }
    }

    const tieBreaker = this.getTieBreakerService();
    const tiebreakConfig = tieBreaker.extractStageConfig(sourceStage, tournament);
    const preparedStandings = rrStandings.map((s) => ({
      ...s,
      seed: stageSeedMap.get(s.registrationId) ?? s.registration?.seed ?? s.seed ?? null,
    }));

    const ordered = tieBreaker.resolveRankings(
      preparedStandings,
      completedMatches || [],
      tiebreakConfig,
    );

    if (ordered.length > qualificationCount) {
      const tieCheck = tieBreaker.detectQualificationBoundaryTie(
        ordered,
        qualificationCount,
        completedMatches || [],
        tiebreakConfig,
      );
      if (tieCheck.hasUnresolvedTie) {
        throw new BadRequestException(
          `Cannot advance from "${sourceStage.name}": ${tieCheck.reason}. Resolve the qualification tie before advancing.`,
        );
      }
    }

    return ordered.slice(0, qualificationCount).map((s, idx) => {
      if (!s.registration) {
        throw new BadRequestException(
          `Registration data missing for qualified Round Robin participant ${s.registrationId} in "${sourceStage.name}".`,
        );
      }
      const rank = idx + 1;
      return {
        registration: s.registration,
        registrationId: s.registrationId,
        sourceGroupId: null,
        sourceGroupName: null,
        sourceRank: rank,
        seed: rank,
        standing: s,
      };
    });
  }

  private buildAuthoritativeGroupQualifiers(
    stageGroups: any[],
    sourceStageId: string | null,
    qualifiersPerGroup: number,
    options?: {
      allowLegacyNullStandings?: boolean;
      requireAuthoritativeStandings?: boolean;
      targetSeedingOption?: string | null;
    },
  ): {
    qualifiedEntries: Array<{
      registration: any;
      registrationId: string;
      sourceGroupId: string;
      sourceGroupName: string;
      sourceRank: number;
      seed: number;
      standing: any;
    }>;
    groupQualifiers: Map<string, any[]>;
    sortedGroups: any[];
  } {
    const tieBreaker = this.getTieBreakerService();
    const sortedGroups = [...stageGroups].sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const groupQualifiers = new Map<string, any[]>();
    const perGroupEntries = new Map<
      string,
      Array<{
        registration: any;
        registrationId: string;
        sourceGroupId: string;
        sourceGroupName: string;
        sourceRank: number;
        standing: any;
      }>
    >();

    for (const group of sortedGroups) {
      const matches = Array.isArray(group.matches) ? group.matches : [];
      if (matches.length === 0) {
        throw new BadRequestException(
          `Cannot advance from ${group.name}: Group has no generated fixtures.`,
        );
      }

      for (const match of matches) {
        if (match.status !== MatchStatus.COMPLETED && match.status !== MatchStatus.BYE) {
          throw new BadRequestException(
            `Cannot advance from ${group.name}: Match ${match.id} is not completed (status is ${match.status}).`,
          );
        }
      }

      const stageFilteredStandings = (group.standings || []).filter((s: any) =>
        options?.allowLegacyNullStandings
          ? !s.stageId || !sourceStageId || s.stageId === sourceStageId
          : !sourceStageId || s.stageId === sourceStageId,
      );

      if (stageFilteredStandings.length < qualifiersPerGroup) {
        throw new BadRequestException(
          `Group ${group.name} has only ${stageFilteredStandings.length} standings entries, but ${qualifiersPerGroup} qualifiers are required.`,
        );
      }

      if (options?.requireAuthoritativeStandings) {
        const groupParticipants = Array.isArray(group.participants) ? group.participants : [];
        if (groupParticipants.length > 0) {
          if (groupParticipants.length < qualifiersPerGroup) {
            throw new BadRequestException(
              `Group ${group.name} has only ${groupParticipants.length} participants, which is fewer than qualifiersPerGroup (${qualifiersPerGroup}).`,
            );
          }
          const standingRegIds = new Set(stageFilteredStandings.map((s: any) => s.registrationId));
          for (const gp of groupParticipants) {
            if (!standingRegIds.has(gp.registrationId)) {
              throw new BadRequestException(
                `Standings for ${group.name} are incomplete: missing participant ${gp.registrationId}.`,
              );
            }
          }
        }

        for (const s of stageFilteredStandings) {
          if (
            typeof s.points !== 'number' ||
            !Number.isFinite(s.points) ||
            typeof s.currentRank !== 'number' ||
            !Number.isFinite(s.currentRank) ||
            s.currentRank < 1
          ) {
            throw new BadRequestException(
              `Standings for ${group.name} contain invalid points or ranking data.`,
            );
          }
          if (groupParticipants.length >= 2 && (typeof s.gamesPlayed !== 'number' || s.gamesPlayed < 1)) {
            throw new BadRequestException(
              `Standings for ${group.name} have not recorded completed games for participant ${s.registrationId}.`,
            );
          }
        }
      }

      const completedMatches = matches.filter(
        (m: any) => m.status === MatchStatus.COMPLETED || m.status === MatchStatus.BYE,
      );
      const hasStandingMetrics = stageFilteredStandings.every(
        (s: any) => typeof s.points === 'number' && Number.isFinite(s.points),
      );
      const orderedStandings = hasStandingMetrics
        ? tieBreaker.resolveRankings(stageFilteredStandings, completedMatches)
        : [...stageFilteredStandings].sort((a: any, b: any) => a.currentRank - b.currentRank);

      if (hasStandingMetrics && orderedStandings.length > qualifiersPerGroup) {
        const tieCheck = tieBreaker.detectQualificationBoundaryTie(
          orderedStandings,
          qualifiersPerGroup,
          completedMatches,
        );
        if (tieCheck.hasUnresolvedTie) {
          throw new BadRequestException(
            `Cannot advance from ${group.name}: ${tieCheck.reason}. Resolve the qualification tie before advancing.`,
          );
        }
      }

      const topStandings = orderedStandings.slice(0, qualifiersPerGroup);
      const entries = topStandings.map((s: any, idx: number) => {
        const reg =
          s.registration ||
          (group.participants || []).find((p: any) => p.registrationId === s.registrationId)?.registration;
        if (!reg) {
          throw new BadRequestException(
            `Registration data missing for qualified participant ${s.registrationId} in ${group.name}.`,
          );
        }
        return {
          registration: reg,
          registrationId: s.registrationId,
          sourceGroupId: group.id,
          sourceGroupName: group.name,
          sourceRank: idx + 1,
          standing: s,
        };
      });

      perGroupEntries.set(group.id, entries);
      groupQualifiers.set(
        group.id,
        entries.map((e) => e.registration),
      );
    }

    const k = sortedGroups.length;
    const q = qualifiersPerGroup;
    const totalQualifiers = k * q;
    const orderedEntries: Array<{
      registration: any;
      registrationId: string;
      sourceGroupId: string;
      sourceGroupName: string;
      sourceRank: number;
      seed: number;
      standing: any;
    }> = [];

    if (options?.targetSeedingOption === StageSeedingOption.RESEED) {
      const flat = Array.from(perGroupEntries.values()).flat();
      flat.sort((a, b) => {
        if (a.sourceRank !== b.sourceRank) return a.sourceRank - b.sourceRank;
        const ptsDiff = (b.standing?.points ?? 0) - (a.standing?.points ?? 0);
        if (ptsDiff !== 0) return ptsDiff;
        const sdDiff = (b.standing?.scoreDifference ?? 0) - (a.standing?.scoreDifference ?? 0);
        if (sdDiff !== 0) return sdDiff;
        const pfDiff = (b.standing?.pointsFor ?? 0) - (a.standing?.pointsFor ?? 0);
        if (pfDiff !== 0) return pfDiff;
        const wDiff = (b.standing?.wins ?? 0) - (a.standing?.wins ?? 0);
        if (wDiff !== 0) return wDiff;
        return a.sourceGroupName.localeCompare(b.sourceGroupName);
      });
      flat.forEach((entry, idx) => {
        orderedEntries.push({ ...entry, seed: idx + 1 });
      });
    } else if (k === 2 && q === 2) {
      const gA = perGroupEntries.get(sortedGroups[0].id)!;
      const gB = perGroupEntries.get(sortedGroups[1].id)!;
      [gA[0], gB[0], gA[1], gB[1]].forEach((entry, idx) => {
        orderedEntries.push({ ...entry, seed: idx + 1 });
      });
    } else if ((k === 2 || k === 4 || k === 8) && [4, 8, 16, 32, 64].includes(totalQualifiers)) {
      for (let idx = 0; idx < totalQualifiers; idx++) {
        const S = idx + 1;
        const isLeftHalf = S <= totalQualifiers / 2;
        let groupIdx: number;
        let rankIndex: number;

        if (isLeftHalf) {
          groupIdx = idx % k;
          rankIndex = Math.floor(idx / k);
        } else {
          const opponentSeed = totalQualifiers + 1 - S;
          const opponentIdx = opponentSeed - 1;
          const opponentGroupIndex = opponentIdx % k;
          groupIdx = k - 1 - opponentGroupIndex;
          rankIndex = q - 1 - Math.floor(opponentIdx / k);
        }

        const group = sortedGroups[groupIdx];
        const entries = perGroupEntries.get(group.id)!;
        orderedEntries.push({ ...entries[rankIndex], seed: idx + 1 });
      }
    } else {
      let seedCounter = 1;
      for (let rankIdx = 0; rankIdx < q; rankIdx++) {
        for (let gIdx = 0; gIdx < k; gIdx++) {
          const entries = perGroupEntries.get(sortedGroups[gIdx].id)!;
          orderedEntries.push({ ...entries[rankIdx], seed: seedCounter++ });
        }
      }
    }

    return {
      qualifiedEntries: orderedEntries,
      groupQualifiers,
      sortedGroups,
    };
  }

  async finalizeGroupStage(tournamentId: string, userId: string, stageId?: string) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        organizerProfile: true,
        ruleSet: true,
        stages: {
          orderBy: { order: 'asc' },
          include: { ruleSet: true },
        },
        groups: {
          include: {
            participants: true,
            standings: {
              orderBy: { currentRank: 'asc' },
            },
            matches: true,
          },
        },
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    if (!tournament.organizerProfile || tournament.organizerProfile.userId !== userId) {
      throw new ForbiddenException('Only the tournament organizer can perform this action.');
    }

    if (
      tournament.format !== TournamentFormat.GROUP_STAGE_PLAYOFFS &&
      tournament.format !== TournamentFormat.MULTI_STAGE
    ) {
      throw new BadRequestException(
        'Tournament format must be GROUP_STAGE_PLAYOFFS or MULTI_STAGE to finalize a group stage.',
      );
    }

    const { stage: sourceGroupStage, isMultiStage } = await this.resolveGroupStage(
      this.prisma,
      tournament,
      stageId,
      { allowCreateStage: false },
    );

    if (!sourceGroupStage) {
      throw new BadRequestException('No GROUP_STAGE_PLAYOFFS stage found for this tournament.');
    }

    const allowLegacyNullGroups = !stageId && !isMultiStage;
    const stageGroups = this.filterGroupsForStage(
      tournament.groups || [],
      sourceGroupStage.id,
      allowLegacyNullGroups,
    );

    if (stageGroups.length === 0) {
      throw new BadRequestException('Groups must be generated before finalizing the group stage.');
    }

    let totalMatches = 0;
    for (const group of stageGroups) {
      const matches = Array.isArray(group.matches) ? group.matches : [];
      totalMatches += matches.length;
      for (const match of matches) {
        if (match.status !== MatchStatus.COMPLETED && match.status !== MatchStatus.BYE) {
          throw new BadRequestException(
            `Cannot finalize group stage: Match ${match.id} in ${group.name} is not completed (status is ${match.status}).`,
          );
        }
      }
    }

    if (totalMatches === 0) {
      throw new BadRequestException('Cannot finalize group stage: Group fixtures have not been generated.');
    }

    const alreadyCompleted = sourceGroupStage.status === TournamentStatus.COMPLETED;

    await this.prisma.$transaction(async (tx) => {
      if (allowLegacyNullGroups && tx.tournamentGroup?.updateMany) {
        const legacyGroupIds = stageGroups.filter((g: any) => !g.stageId).map((g: any) => g.id);
        if (legacyGroupIds.length > 0) {
          await tx.tournamentGroup.updateMany({
            where: { id: { in: legacyGroupIds }, stageId: null },
            data: { stageId: sourceGroupStage.id },
          });
        }
      }

      for (const group of stageGroups) {
        await this.roundRobinStandingsService.recalculateStageStandings(
          sourceGroupStage.id,
          tx,
          group.id,
        );
      }

      if (tx.roundRobinRound?.updateMany) {
        await tx.roundRobinRound.updateMany({
          where: { stageId: sourceGroupStage.id },
          data: { status: 'COMPLETED' as any },
        });
      }

      await tx.tournamentStage.update({
        where: { id: sourceGroupStage.id },
        data: { status: TournamentStatus.COMPLETED },
      });
    });

    await this.auditLogsService?.recordLog?.(
      userId,
      'GROUP_STAGE_FINALIZED',
      'TournamentStage',
      sourceGroupStage.id,
      {
        tournamentId,
        stageId: sourceGroupStage.id,
        alreadyCompleted,
        groupCount: stageGroups.length,
      },
      tournamentId,
    );

    if ((this.cacheService as any)?.invalidateStage) {
      await (this.cacheService as any).invalidateStage(tournamentId, sourceGroupStage.id).catch(() => {});
      await (this.cacheService as any).invalidateTournamentSummary?.(tournamentId, tournament.slug)?.catch?.(() => {});
    } else {
      await this.cacheService?.invalidateTournament?.(tournamentId, tournament.slug)?.catch?.(() => {});
    }

    return {
      message: alreadyCompleted
        ? 'Group stage is already finalized.'
        : 'Group stage finalized and authoritative standings verified.',
      alreadyCompleted,
      tournamentId,
      stageId: sourceGroupStage.id,
      status: TournamentStatus.COMPLETED,
      groupCount: stageGroups.length,
    };
  }

  async advanceStage(
    tournamentId: string,
    userId: string,
    options?: { sourceStageId?: string; targetStageId?: string },
  ) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        organizerProfile: true,
        ruleSet: true,
        metadata: true,
        stages: {
          orderBy: { order: 'asc' },
          include: {
            ruleSet: true,
            bracket: {
              include: { matches: true },
            },
          },
        },
        brackets: {
          orderBy: { createdAt: 'asc' },
          include: { matches: true },
        },
        groups: {
          include: {
            participants: {
              include: {
                registration: {
                  include: { playerProfile: true },
                },
              },
            },
            standings: {
              include: {
                registration: {
                  include: { playerProfile: true },
                },
              },
              orderBy: { currentRank: 'asc' },
            },
            matches: true,
          },
        },
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    if (!tournament.organizerProfile || tournament.organizerProfile.userId !== userId) {
      throw new ForbiddenException('Only the tournament organizer can perform this action.');
    }

    const stages = [...(await this.getTournamentStagesList(this.prisma, tournament))].sort(
      (a: any, b: any) => a.order - b.order,
    );

    if (stages.length <= 1) {
      throw new BadRequestException(
        'Stage advancement requires a multi-stage tournament with a configured target stage.',
      );
    }

    const isAdvanceableSourceFormat = (fmt: unknown) =>
      fmt === TournamentFormat.GROUP_STAGE_PLAYOFFS ||
      fmt === TournamentFormat.SWISS ||
      fmt === TournamentFormat.ROUND_ROBIN;

    // 1. Resolve source stage (supports GROUP_STAGE_PLAYOFFS, SWISS, and ROUND_ROBIN)
    let sourceStage: any = null;
    if (options?.sourceStageId) {
      sourceStage = stages.find((s: any) => s.id === options.sourceStageId) || null;
      if (!sourceStage) {
        throw new NotFoundException(
          `Source stage with ID ${options.sourceStageId} not found for tournament ${tournamentId}.`,
        );
      }
      if (!isAdvanceableSourceFormat(sourceStage.format)) {
        throw new BadRequestException(
          `Stage "${sourceStage.name}" has format ${sourceStage.format}; authoritative stage advancement only supports GROUP_STAGE_PLAYOFFS, SWISS, or ROUND_ROBIN source stages.`,
        );
      }
    } else if (options?.targetStageId) {
      const candidateTarget = stages.find((s: any) => s.id === options.targetStageId);
      if (!candidateTarget) {
        throw new NotFoundException(
          `Target stage with ID ${options.targetStageId} not found for tournament ${tournamentId}.`,
        );
      }
      const precedingStages = stages.filter((s: any) => s.order < candidateTarget.order);
      const immediatePrev = precedingStages[precedingStages.length - 1] || null;
      if (!immediatePrev) {
        throw new BadRequestException(
          `Target stage "${candidateTarget.name}" has no preceding stage to advance from.`,
        );
      }
      if (!isAdvanceableSourceFormat(immediatePrev.format)) {
        throw new BadRequestException(
          `Preceding stage "${immediatePrev.name}" has format ${immediatePrev.format}, which does not support authoritative advancement.`,
        );
      }
      sourceStage = immediatePrev;
    } else {
      const maxOrder = stages[stages.length - 1]?.order;
      const advanceableStages = stages.filter(
        (s: any) => s.order < maxOrder && isAdvanceableSourceFormat(s.format),
      );
      if (advanceableStages.length > 1) {
        throw new BadRequestException(
          'Tournament has multiple advanceable stages; sourceStageId is required.',
        );
      }
      if (advanceableStages.length === 0) {
        throw new BadRequestException(
          'No GROUP_STAGE_PLAYOFFS, SWISS, or ROUND_ROBIN source stage found for this tournament.',
        );
      }
      sourceStage = advanceableStages[0];
    }

    // 2. Resolve and validate immediate next target stage
    const followingStages = stages.filter((s: any) => s.order > sourceStage.order);
    const immediateNextStage = followingStages[0] || null;
    if (!immediateNextStage) {
      throw new BadRequestException(
        `Stage "${sourceStage.name}" has no subsequent stage configured to advance into.`,
      );
    }

    let targetStage = immediateNextStage;
    if (options?.targetStageId) {
      const explicitTarget = stages.find((s: any) => s.id === options.targetStageId);
      if (!explicitTarget) {
        throw new NotFoundException(
          `Target stage with ID ${options.targetStageId} not found for tournament ${tournamentId}.`,
        );
      }
      if (explicitTarget.id === sourceStage.id || explicitTarget.order <= sourceStage.order) {
        throw new BadRequestException('Target stage must follow the source stage.');
      }
      if (explicitTarget.id !== immediateNextStage.id) {
        throw new BadRequestException(
          `Invalid stage transition: "${sourceStage.name}" must advance into immediate next stage "${immediateNextStage.name}" before "${explicitTarget.name}".`,
        );
      }
      targetStage = explicitTarget;
    }

    if (targetStage.configStatus === StageConfigStatus.PENDING_CONFIG) {
      throw new BadRequestException(
        `Target stage "${targetStage.name}" must be configured before advancing participants.`,
      );
    }

    if (tournament.format === TournamentFormat.MULTI_STAGE && !targetStage.ruleSet) {
      throw new BadRequestException(
        `Target stage "${targetStage.name}" must have a configured ruleSet before advancing participants.`,
      );
    }

    // 3. Authoritative source-stage completion check (do not rely on tournament.status)
    if (sourceStage.status !== TournamentStatus.COMPLETED) {
      throw new BadRequestException(
        sourceStage.format === TournamentFormat.SWISS
          ? `Source stage "${sourceStage.name}" is not COMPLETED (current status: ${sourceStage.status}). Finalize the Swiss stage before advancing.`
          : sourceStage.format === TournamentFormat.ROUND_ROBIN
            ? `Source stage "${sourceStage.name}" is not COMPLETED (current status: ${sourceStage.status}). Finalize the Round Robin stage before advancing.`
            : `Source stage "${sourceStage.name}" is not COMPLETED (current status: ${sourceStage.status}). Finalize the group stage before advancing.`,
      );
    }

    let qualifiersPerGroup: number | null = null;
    let qualifiedEntries: Array<{
      registration: any;
      registrationId: string;
      sourceGroupId: string | null;
      sourceGroupName: string | null;
      sourceRank: number;
      seed: number;
      standing: any;
    }> = [];

    if (sourceStage.format === TournamentFormat.SWISS) {
      const qualificationCount = this.resolveSwissQualificationCount(sourceStage, tournament);
      if (!qualificationCount) {
        throw new BadRequestException(
          `Source Swiss stage "${sourceStage.name}" does not have a valid qualificationCount configuration.`,
        );
      }

      const swissRuleSet = sourceStage.ruleSet ?? tournament.ruleSet;
      const configuredRounds = swissRuleSet?.swissRounds;

      const swissRounds = this.prisma.swissRound?.findMany
        ? await this.prisma.swissRound.findMany({
            where: { stageId: sourceStage.id },
            orderBy: { roundNumber: 'asc' },
          })
        : [];

      if (!Array.isArray(swissRounds) || swissRounds.length === 0) {
        throw new BadRequestException(
          `Source Swiss stage "${sourceStage.name}" has no generated Swiss rounds.`,
        );
      }

      if (configuredRounds && swissRounds.length < configuredRounds) {
        throw new BadRequestException(
          `Source Swiss stage "${sourceStage.name}" has only ${swissRounds.length} of ${configuredRounds} configured rounds.`,
        );
      }

      const requiredRounds = configuredRounds
        ? swissRounds.filter((r: any) => r.roundNumber >= 1 && r.roundNumber <= configuredRounds)
        : swissRounds;

      if (configuredRounds) {
        for (let r = 1; r <= configuredRounds; r++) {
          const found = requiredRounds.find((sr: any) => sr.roundNumber === r);
          if (!found) {
            throw new BadRequestException(
              `Source Swiss stage "${sourceStage.name}" is missing Round ${r}.`,
            );
          }
          if (r < configuredRounds && found.status === 'PENDING') {
            throw new BadRequestException(
              `Source Swiss stage "${sourceStage.name}" Round ${r} has not been completed.`,
            );
          }
        }
      }

      const requiredRoundIds = requiredRounds.map((r: any) => r.id);
      const swissMatches = this.prisma.bracketMatch?.findMany
        ? await this.prisma.bracketMatch.findMany({
            where: { swissRoundId: { in: requiredRoundIds } },
          })
        : [];

      if (!Array.isArray(swissMatches) || swissMatches.length === 0) {
        throw new BadRequestException(
          `Source Swiss stage "${sourceStage.name}" has no generated matches.`,
        );
      }

      const unfinishedSwissMatch = swissMatches.find(
        (m: any) => m.status !== MatchStatus.COMPLETED && m.status !== MatchStatus.BYE,
      );
      if (unfinishedSwissMatch) {
        throw new BadRequestException(
          `Cannot advance from "${sourceStage.name}": Match ${unfinishedSwissMatch.id} is not completed (status is ${unfinishedSwissMatch.status}).`,
        );
      }

      if (this.prisma.pairingHistory?.findMany) {
        const pairings =
          (await this.prisma.pairingHistory
            .findMany({
              where: { stageId: sourceStage.id },
            })
            .catch(() => [])) || [];
        const maxRoundNum = configuredRounds ?? Number.MAX_SAFE_INTEGER;
        const unprocessedPairing = pairings.find(
          (p: any) => !p.isBye && p.roundNumber <= maxRoundNum && p.standingsProcessedAt === null,
        );
        if (unprocessedPairing) {
          throw new BadRequestException(
            `Cannot advance from "${sourceStage.name}": Swiss standings have not been processed for all completed matches.`,
          );
        }
      }

      const swissStandings = this.prisma.swissStanding?.findMany
        ? await this.prisma.swissStanding.findMany({
            where: { stageId: sourceStage.id },
            include: {
              registration: {
                include: { playerProfile: true },
              },
            },
            orderBy: { currentRank: 'asc' },
          })
        : [];

      const sourceStageParticipants = this.prisma.tournamentStageParticipant?.findMany
        ? ((await this.prisma.tournamentStageParticipant
            .findMany({
              where: {
                stageId: sourceStage.id,
                status: { in: [StageParticipantStatus.ACTIVE, StageParticipantStatus.QUALIFIED] },
              },
            })
            .catch(() => [])) || [])
        : [];

      const stageSeedMap = new Map<string, number>();
      if (sourceStageParticipants.length > 0) {
        const assignedIds = new Set(sourceStageParticipants.map((sp: any) => sp.registrationId));
        for (const sp of sourceStageParticipants) {
          if (sp.seed !== null && sp.seed !== undefined) {
            stageSeedMap.set(sp.registrationId, sp.seed);
          }
        }
        const standingIds = new Set(swissStandings.map((s: any) => s.registrationId));
        if (swissStandings.length !== sourceStageParticipants.length) {
          throw new BadRequestException(
            `Standings count (${swissStandings.length}) for Swiss stage "${sourceStage.name}" does not match stage participants (${sourceStageParticipants.length}).`,
          );
        }
        for (const sp of sourceStageParticipants) {
          if (!standingIds.has(sp.registrationId)) {
            throw new BadRequestException(
              `Standings for Swiss stage "${sourceStage.name}" are missing participant ${sp.registrationId}.`,
            );
          }
        }
        for (const s of swissStandings) {
          if (!assignedIds.has(s.registrationId)) {
            throw new BadRequestException(
              `Standings for Swiss stage "${sourceStage.name}" include unassigned participant ${s.registrationId}.`,
            );
          }
        }
      } else if (sourceStage.participantSource === StageParticipantSource.PREVIOUS_STAGE) {
        throw new BadRequestException(
          `Source Swiss stage "${sourceStage.name}" has no assigned stage participants.`,
        );
      } else if (this.prisma.registration?.findMany) {
        const approvedRegs = await this.prisma.registration.findMany({
          where: {
            tournamentId,
            status: RegistrationStatus.APPROVED,
          },
          include: { playerProfile: true },
        });
        if (approvedRegs.length > 0) {
          const approvedById = new Map<string, any>(approvedRegs.map((r: any) => [r.id, r]));
          const standingIds = new Set(swissStandings.map((s: any) => s.registrationId));
          if (swissStandings.length !== approvedRegs.length) {
            throw new BadRequestException(
              `Standings count (${swissStandings.length}) for Swiss stage "${sourceStage.name}" does not match approved participant count (${approvedRegs.length}).`,
            );
          }
          for (const r of approvedRegs) {
            if (!standingIds.has(r.id)) {
              throw new BadRequestException(
                `Standings for Swiss stage "${sourceStage.name}" are missing participant ${r.id}.`,
              );
            }
          }
          for (const s of swissStandings) {
            if (!s.registration && approvedById.has(s.registrationId)) {
              s.registration = approvedById.get(s.registrationId);
            }
          }
        }
      }

      qualifiedEntries = this.buildAuthoritativeSwissQualifiers(
        sourceStage,
        swissStandings,
        qualificationCount,
        stageSeedMap,
      );
    } else if (sourceStage.format === TournamentFormat.ROUND_ROBIN) {
      const qualificationCount = this.resolveRoundRobinQualificationCount(sourceStage, tournament);
      if (!qualificationCount) {
        throw new BadRequestException(
          `Source Round Robin stage "${sourceStage.name}" does not have a valid qualificationCount configuration.`,
        );
      }

      const rrRounds = this.prisma.roundRobinRound?.findMany
        ? await this.prisma.roundRobinRound.findMany({
            where: { stageId: sourceStage.id },
            orderBy: { roundNumber: 'asc' },
          })
        : [];

      if (!Array.isArray(rrRounds) || rrRounds.length === 0) {
        throw new BadRequestException(
          `Source Round Robin stage "${sourceStage.name}" has no generated Round Robin rounds.`,
        );
      }

      const roundIds = rrRounds.map((r: any) => r.id);
      const rrMatches = this.prisma.bracketMatch?.findMany
        ? await this.prisma.bracketMatch.findMany({
            where: { roundRobinRoundId: { in: roundIds } },
          })
        : [];

      if (!Array.isArray(rrMatches) || rrMatches.length === 0) {
        throw new BadRequestException(
          `Source Round Robin stage "${sourceStage.name}" has no generated matches.`,
        );
      }

      for (const round of rrRounds) {
        const roundMatches = rrMatches.filter((m: any) => m.roundRobinRoundId === round.id);
        if (roundMatches.length === 0) {
          throw new BadRequestException(
            `Source Round Robin stage "${sourceStage.name}" Round ${round.roundNumber} has no generated fixtures.`,
          );
        }
      }

      const unfinishedRrMatch = rrMatches.find(
        (m: any) =>
          (m.status !== MatchStatus.COMPLETED && m.status !== MatchStatus.BYE) ||
          (m.isBye && !m.playerOneRegistrationId),
      );
      if (unfinishedRrMatch) {
        throw new BadRequestException(
          `Cannot advance from "${sourceStage.name}": Match ${unfinishedRrMatch.id} is not completed (status is ${unfinishedRrMatch.status}).`,
        );
      }

      const rrStandings = this.prisma.roundRobinStanding?.findMany
        ? await this.prisma.roundRobinStanding.findMany({
            where: { stageId: sourceStage.id },
            include: {
              registration: {
                include: { playerProfile: true },
              },
            },
            orderBy: { currentRank: 'asc' },
          })
        : [];

      const sourceStageParticipants = this.prisma.tournamentStageParticipant?.findMany
        ? ((await this.prisma.tournamentStageParticipant
            .findMany({
              where: {
                stageId: sourceStage.id,
                status: { in: [StageParticipantStatus.ACTIVE, StageParticipantStatus.QUALIFIED] },
              },
              include: {
                registration: {
                  include: { playerProfile: true },
                },
              },
            })
            .catch(() => [])) || [])
        : [];

      const stageSeedMap = new Map<string, number>();
      let expectedParticipantCount = 0;

      if (sourceStageParticipants.length > 0) {
        const assignedIds = new Set(sourceStageParticipants.map((sp: any) => sp.registrationId));
        for (const sp of sourceStageParticipants) {
          if (sp.seed !== null && sp.seed !== undefined) {
            stageSeedMap.set(sp.registrationId, sp.seed);
          }
        }
        const standingIds = new Set(rrStandings.map((s: any) => s.registrationId));
        if (rrStandings.length !== sourceStageParticipants.length) {
          throw new BadRequestException(
            `Standings count (${rrStandings.length}) for Round Robin stage "${sourceStage.name}" does not match stage participants (${sourceStageParticipants.length}).`,
          );
        }
        for (const sp of sourceStageParticipants) {
          if (!standingIds.has(sp.registrationId)) {
            throw new BadRequestException(
              `Standings for Round Robin stage "${sourceStage.name}" are missing participant ${sp.registrationId}.`,
            );
          }
        }
        for (const s of rrStandings) {
          if (!assignedIds.has(s.registrationId)) {
            throw new BadRequestException(
              `Standings for Round Robin stage "${sourceStage.name}" include unassigned participant ${s.registrationId}.`,
            );
          }
          if (!s.registration) {
            const matchedSp = sourceStageParticipants.find(
              (sp: any) => sp.registrationId === s.registrationId,
            );
            if (matchedSp?.registration) {
              s.registration = matchedSp.registration;
            }
          }
        }
        expectedParticipantCount = sourceStageParticipants.length;
      } else if (sourceStage.participantSource === StageParticipantSource.PREVIOUS_STAGE) {
        throw new BadRequestException(
          `Source Round Robin stage "${sourceStage.name}" has no assigned stage participants.`,
        );
      } else if (this.prisma.registration?.findMany) {
        const approvedRegs = await this.prisma.registration.findMany({
          where: {
            tournamentId,
            status: RegistrationStatus.APPROVED,
          },
          include: { playerProfile: true },
        });
        if (approvedRegs.length > 0) {
          const approvedById = new Map<string, any>(approvedRegs.map((r: any) => [r.id, r]));
          const standingIds = new Set(rrStandings.map((s: any) => s.registrationId));
          if (rrStandings.length !== approvedRegs.length) {
            throw new BadRequestException(
              `Standings count (${rrStandings.length}) for Round Robin stage "${sourceStage.name}" does not match approved participant count (${approvedRegs.length}).`,
            );
          }
          for (const r of approvedRegs) {
            if (!standingIds.has(r.id)) {
              throw new BadRequestException(
                `Standings for Round Robin stage "${sourceStage.name}" are missing participant ${r.id}.`,
              );
            }
          }
          for (const s of rrStandings) {
            if (!s.registration && approvedById.has(s.registrationId)) {
              s.registration = approvedById.get(s.registrationId);
            }
          }
          expectedParticipantCount = approvedRegs.length;
        }
      }

      if (expectedParticipantCount > 0) {
        const rrRuleSet = sourceStage.ruleSet ?? tournament.ruleSet;
        const isDouble = rrRuleSet?.roundRobinType === 'DOUBLE';
        const paddedN =
          expectedParticipantCount % 2 === 0
            ? expectedParticipantCount
            : expectedParticipantCount + 1;
        const expectedRoundsCount = (paddedN - 1) * (isDouble ? 2 : 1);

        if (rrRounds.length < expectedRoundsCount) {
          throw new BadRequestException(
            `Source Round Robin stage "${sourceStage.name}" has only ${rrRounds.length} of ${expectedRoundsCount} required rounds.`,
          );
        }
        for (let r = 1; r <= expectedRoundsCount; r++) {
          if (!rrRounds.some((round: any) => round.roundNumber === r)) {
            throw new BadRequestException(
              `Source Round Robin stage "${sourceStage.name}" is missing Round ${r}.`,
            );
          }
        }
      }

      qualifiedEntries = this.buildAuthoritativeRoundRobinQualifiers(
        sourceStage,
        rrStandings,
        rrMatches,
        qualificationCount,
        stageSeedMap,
        tournament,
      );
    } else {
      qualifiersPerGroup = this.resolveQualifiersPerGroup(sourceStage, tournament);
      if (!qualifiersPerGroup) {
        throw new BadRequestException(
          `Source stage "${sourceStage.name}" does not have a valid qualifiersPerGroup configuration.`,
        );
      }

      const stageGroups = this.filterGroupsForStage(tournament.groups || [], sourceStage.id, false);
      if (stageGroups.length === 0) {
        throw new BadRequestException(
          `Source stage "${sourceStage.name}" has no generated groups.`,
        );
      }

      // 4. Authoritative qualification calculation & unresolved boundary-tie rejection
      const built = this.buildAuthoritativeGroupQualifiers(
        stageGroups,
        sourceStage.id,
        qualifiersPerGroup,
        {
          allowLegacyNullStandings: false,
          requireAuthoritativeStandings: true,
          targetSeedingOption: targetStage.seedingOption,
        },
      );
      qualifiedEntries = built.qualifiedEntries;
    }

    if (
      (targetStage.format === TournamentFormat.SINGLE_ELIMINATION ||
        targetStage.format === TournamentFormat.DOUBLE_ELIMINATION ||
        targetStage.format === TournamentFormat.SWISS ||
        targetStage.format === TournamentFormat.ROUND_ROBIN) &&
      qualifiedEntries.length < 2
    ) {
      throw new BadRequestException(
        `At least 2 qualified participants are required for ${targetStage.format} stage "${targetStage.name}".`,
      );
    }

    if (targetStage.format === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
      const targetGroupCount = targetStage.ruleSet?.groupCount;
      if (targetGroupCount && qualifiedEntries.length < targetGroupCount) {
        throw new BadRequestException(
          `Target group stage "${targetStage.name}" requires at least ${targetGroupCount} participants, but only ${qualifiedEntries.length} qualified.`,
        );
      }
    }

    // 5. Transactional persistence of TournamentStageParticipant + target progress protection + idempotency
    const txResult = await this.prisma.$transaction(async (tx) => {
      const freshTargetStage = tx.tournamentStage?.findUnique
        ? await tx.tournamentStage.findUnique({
            where: { id: targetStage.id },
            include: { bracket: { include: { matches: true } } },
          })
        : targetStage;

      const effectiveTargetStatus = freshTargetStage?.status ?? targetStage.status;
      if (
        effectiveTargetStatus === TournamentStatus.LIVE ||
        effectiveTargetStatus === TournamentStatus.COMPLETED
      ) {
        throw new ConflictException(
          `Target stage "${targetStage.name}" already has status ${effectiveTargetStatus} and cannot receive new stage advancement.`,
        );
      }

      // Check existing matches/brackets/rounds/groups on targetStage so progress is never destroyed
      const targetBracket = freshTargetStage?.bracket
        ? freshTargetStage.bracket
        : tx.bracket?.findFirst
          ? await tx.bracket.findFirst({
              where: { stageId: targetStage.id },
              include: { matches: true },
            })
          : null;
      if (targetBracket && Array.isArray(targetBracket.matches) && targetBracket.matches.length > 0) {
        throw new ConflictException(
          `Target stage "${targetStage.name}" already has generated bracket matches.`,
        );
      }

      if (tx.bracketMatch?.count) {
        const matchCount = await tx.bracketMatch.count({ where: { stageId: targetStage.id } });
        if (matchCount > 0) {
          throw new ConflictException(
            `Target stage "${targetStage.name}" already has generated matches.`,
          );
        }
      } else if (tx.bracketMatch?.findMany) {
        const existingMatches = await tx.bracketMatch.findMany({ where: { stageId: targetStage.id } });
        if (Array.isArray(existingMatches) && existingMatches.length > 0) {
          throw new ConflictException(
            `Target stage "${targetStage.name}" already has generated matches.`,
          );
        }
      }

      if (tx.tournamentGroup?.findMany) {
        const targetGroups = await tx.tournamentGroup.findMany({
          where: { tournamentId, stageId: targetStage.id },
        });
        if (Array.isArray(targetGroups) && targetGroups.length > 0) {
          throw new ConflictException(
            `Target stage "${targetStage.name}" already has generated groups.`,
          );
        }
      }

      if (tx.roundRobinRound?.findMany) {
        const targetRrRounds = await tx.roundRobinRound.findMany({
          where: { stageId: targetStage.id },
        });
        if (Array.isArray(targetRrRounds) && targetRrRounds.length > 0) {
          throw new ConflictException(
            `Target stage "${targetStage.name}" already has generated Round Robin rounds.`,
          );
        }
      }

      if (tx.swissRound?.findMany) {
        const targetSwissRounds = await tx.swissRound.findMany({
          where: { stageId: targetStage.id },
        });
        if (Array.isArray(targetSwissRounds) && targetSwissRounds.length > 0) {
          throw new ConflictException(
            `Target stage "${targetStage.name}" already has generated Swiss rounds.`,
          );
        }
      }

      const existingStageParticipants = tx.tournamentStageParticipant?.findMany
        ? await tx.tournamentStageParticipant.findMany({
            where: { stageId: targetStage.id },
            orderBy: [{ seed: 'asc' }, { sourceRank: 'asc' }],
          })
        : [];

      if (existingStageParticipants.length > 0) {
        const existingByReg = new Map<string, any>(
          existingStageParticipants.map((row: any) => [row.registrationId, row]),
        );
        const isExactMatch =
          existingStageParticipants.length === qualifiedEntries.length &&
          qualifiedEntries.every((entry) => {
            const row = existingByReg.get(entry.registrationId);
            return (
              row &&
              row.sourceStageId === sourceStage.id &&
              row.sourceRank === entry.sourceRank &&
              row.seed === entry.seed
            );
          });

        if (!isExactMatch) {
          throw new ConflictException(
            `Target stage "${targetStage.name}" already contains conflicting participant records.`,
          );
        }

        if (tournament.currentStageId !== targetStage.id && tx.tournament?.update) {
          await tx.tournament.update({
            where: { id: tournamentId },
            data: { currentStageId: targetStage.id },
          });
        }

        return {
          alreadyAdvanced: true,
          persistedRows: existingStageParticipants,
        };
      }

      const persistedRows: any[] = [];
      for (const entry of qualifiedEntries) {
        const created = await tx.tournamentStageParticipant.create({
          data: {
            stageId: targetStage.id,
            registrationId: entry.registrationId,
            sourceStageId: sourceStage.id,
            sourceRank: entry.sourceRank,
            seed: entry.seed,
            status: StageParticipantStatus.QUALIFIED,
          },
        });
        persistedRows.push(created);
      }

      if (tx.tournament?.update) {
        await tx.tournament.update({
          where: { id: tournamentId },
          data: { currentStageId: targetStage.id },
        });
      }

      return {
        alreadyAdvanced: false,
        persistedRows,
      };
    });

    await this.auditLogsService?.recordLog?.(
      userId,
      'STAGE_ADVANCEMENT',
      'TournamentStage',
      targetStage.id,
      {
        tournamentId,
        sourceStageId: sourceStage.id,
        targetStageId: targetStage.id,
        qualifiedCount: qualifiedEntries.length,
        alreadyAdvanced: txResult.alreadyAdvanced,
      },
      tournamentId,
    );

    if ((this.cacheService as any)?.invalidateStage) {
      await (this.cacheService as any).invalidateStage(tournamentId, sourceStage.id).catch(() => {});
      await (this.cacheService as any).invalidateStage(tournamentId, targetStage.id).catch(() => {});
      await (this.cacheService as any).invalidateTournamentSummary?.(tournamentId, tournament.slug)?.catch?.(() => {});
    } else {
      await this.cacheService?.invalidateTournament?.(tournamentId, tournament.slug)?.catch?.(() => {});
    }

    const rowByRegId = new Map<string, any>(
      txResult.persistedRows.map((row: any) => [row.registrationId, row]),
    );

    return {
      message: txResult.alreadyAdvanced
        ? 'Target stage participants already advanced; no duplicate records created.'
        : 'Qualified participants successfully advanced to the next stage.',
      alreadyAdvanced: txResult.alreadyAdvanced,
      tournamentId,
      currentStageId: targetStage.id,
      sourceStageId: sourceStage.id,
      targetStageId: targetStage.id,
      targetStageFormat: targetStage.format,
      targetMatchFormat: targetStage.ruleSet?.matchFormat ?? tournament.ruleSet?.matchFormat ?? null,
      qualifiersPerGroup,
      qualificationCount: qualifiedEntries.length,
      qualifiedCount: qualifiedEntries.length,
      participants: qualifiedEntries.map((entry) => {
        const persisted = rowByRegId.get(entry.registrationId);
        return {
          id: persisted?.id ?? null,
          stageId: targetStage.id,
          registrationId: entry.registrationId,
          sourceStageId: sourceStage.id,
          sourceGroupId: entry.sourceGroupId,
          sourceGroupName: entry.sourceGroupName,
          sourceRank: entry.sourceRank,
          seed: entry.seed,
          status: persisted?.status ?? StageParticipantStatus.QUALIFIED,
          playerName: entry.registration?.playerProfile?.displayName || 'Unknown Player',
        };
      }),
    };
  }

  async generatePlayoffs(
    tournamentId: string,
    userId: string,
    forceRegenerate?: boolean,
    stageId?: string,
  ) {
    // 1. Fetch the tournament with ruleSet, stages, brackets, groups, and organizerProfile
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        organizerProfile: true,
        stages: {
          orderBy: {
            order: 'asc',
          },
          include: {
            ruleSet: true,
          },
        },
        ruleSet: true,
        brackets: {
          orderBy: { createdAt: 'asc' },
          include: {
            matches: true,
          },
        },
        groups: {
          include: {
            participants: {
              include: {
                registration: {
                  include: {
                    playerProfile: true,
                  },
                },
              },
            },
            standings: {
              include: {
                registration: {
                  include: {
                    playerProfile: true,
                  },
                },
              },
              orderBy: {
                currentRank: 'asc',
              },
            },
            matches: true,
          },
        },
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    if (!tournament.organizerProfile || tournament.organizerProfile.userId !== userId) {
      throw new ForbiddenException('Only the tournament organizer can perform this action.');
    }

    // Validation
    if (
      tournament.format !== TournamentFormat.GROUP_STAGE_PLAYOFFS &&
      tournament.format !== TournamentFormat.MULTI_STAGE
    ) {
      throw new BadRequestException('Tournament format must be GROUP_STAGE_PLAYOFFS or MULTI_STAGE to generate playoffs.');
    }

    const stages = await this.getTournamentStagesList(this.prisma, tournament);
    const isMultiStage = tournament.format === TournamentFormat.MULTI_STAGE || stages.length > 1;

    let sourceGroupStage: any = null;
    let targetPlayoffStage: any = null;

    if (stageId) {
      let requestedStage = stages.find((s: any) => s.id === stageId) || null;
      if (!requestedStage && this.prisma.tournamentStage) {
        if (this.prisma.tournamentStage.findUnique) {
          requestedStage = await this.prisma.tournamentStage.findUnique({
            where: { id: stageId },
            include: { ruleSet: true },
          });
        } else if (this.prisma.tournamentStage.findFirst) {
          requestedStage = await this.prisma.tournamentStage.findFirst({
            where: { id: stageId, tournamentId },
            include: { ruleSet: true },
          });
        }
      }
      const reqTournamentId = requestedStage?.tournamentId ?? requestedStage?.tournament?.id;
      if (!requestedStage || (reqTournamentId && reqTournamentId !== tournamentId)) {
        throw new NotFoundException(`Stage with ID ${stageId} not found for tournament ${tournamentId}.`);
      }

      if (requestedStage.format === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
        sourceGroupStage = requestedStage;
        const followingElimStages = stages.filter(
          (s: any) =>
            s.order > sourceGroupStage.order &&
            (s.format === TournamentFormat.SINGLE_ELIMINATION || s.format === TournamentFormat.DOUBLE_ELIMINATION),
        );
        if (followingElimStages.length > 1) {
          // Prefer the immediately subsequent stage if unambiguous, otherwise require playoff stageId
          const nextStage = stages.find((s: any) => s.order > sourceGroupStage.order);
          if (
            nextStage &&
            (nextStage.format === TournamentFormat.SINGLE_ELIMINATION ||
              nextStage.format === TournamentFormat.DOUBLE_ELIMINATION)
          ) {
            targetPlayoffStage = nextStage;
          } else {
            throw new BadRequestException(
              'Tournament has multiple elimination playoff stages; pass the target playoff stageId.',
            );
          }
        } else {
          targetPlayoffStage = followingElimStages[0] || null;
        }
      } else if (
        requestedStage.format === TournamentFormat.SINGLE_ELIMINATION ||
        requestedStage.format === TournamentFormat.DOUBLE_ELIMINATION
      ) {
        targetPlayoffStage = requestedStage;
        const precedingGroupStages = stages.filter(
          (s: any) =>
            s.order < targetPlayoffStage.order &&
            s.format === TournamentFormat.GROUP_STAGE_PLAYOFFS,
        );
        if (precedingGroupStages.length > 1) {
          throw new BadRequestException(
            'Tournament has multiple GROUP_STAGE_PLAYOFFS stages before this playoff stage; specify the source group stageId.',
          );
        }
        if (precedingGroupStages.length === 0) {
          throw new BadRequestException(
            `No preceding GROUP_STAGE_PLAYOFFS stage found before "${targetPlayoffStage.name}".`,
          );
        }
        sourceGroupStage = precedingGroupStages[0];
      } else {
        throw new BadRequestException(
          `Stage "${requestedStage.name}" has format ${requestedStage.format}, which is not valid for playoff generation.`,
        );
      }
    } else {
      const groupStages = stages.filter((s: any) => s.format === TournamentFormat.GROUP_STAGE_PLAYOFFS);
      if (groupStages.length > 1) {
        throw new BadRequestException(
          'Tournament has multiple GROUP_STAGE_PLAYOFFS stages; stageId is required.',
        );
      }
      sourceGroupStage = groupStages[0] || null;

      const elimStages = stages.filter(
        (s: any) =>
          (sourceGroupStage ? s.order > sourceGroupStage.order : s.order > 1) &&
          (s.format === TournamentFormat.SINGLE_ELIMINATION || s.format === TournamentFormat.DOUBLE_ELIMINATION),
      );
      if (elimStages.length > 1) {
        throw new BadRequestException(
          'Tournament has multiple elimination playoff stages; stageId is required.',
        );
      }
      targetPlayoffStage = elimStages[0] || null;
    }

    if (targetPlayoffStage?.configStatus === StageConfigStatus.PENDING_CONFIG) {
      throw new BadRequestException(
        `Playoff stage "${targetPlayoffStage.name}" must be configured before generating playoffs.`,
      );
    }

    if (!sourceGroupStage) {
      // Fallback for legacy single-stage GROUP_STAGE_PLAYOFFS where stage row was not created yet
      if (isMultiStage) {
        throw new BadRequestException('No GROUP_STAGE_PLAYOFFS stage found for this tournament.');
      }
      sourceGroupStage = await this.prisma.tournamentStage?.findFirst?.({
        where: {
          tournamentId,
          OR: [
            { format: TournamentFormat.GROUP_STAGE_PLAYOFFS },
            { order: 1 },
            { name: { contains: 'Group', mode: 'insensitive' } },
          ],
        },
        orderBy: { order: 'asc' },
        include: { ruleSet: true },
      });

      if (!sourceGroupStage && this.prisma.tournamentStage?.create) {
        sourceGroupStage = await this.prisma.tournamentStage.create({
          data: {
            tournamentId,
            name: 'Group Stage (Phase 1)',
            order: 1,
            format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
            status: TournamentStatus.LIVE,
            configStatus: StageConfigStatus.CONFIGURED,
          },
          include: { ruleSet: true },
        });
      }
    }

    const allowLegacyNullGroups = !stageId && !isMultiStage;
    const stageGroups = this.filterGroupsForStage(
      tournament.groups || [],
      sourceGroupStage?.id ?? null,
      allowLegacyNullGroups,
    );

    let qualifiersPerGroup =
      sourceGroupStage?.ruleSet?.qualifiersPerGroup ??
      sourceGroupStage?.qualifiersPerGroup ??
      (sourceGroupStage?.stageOptions as any)?.qualifiersPerGroup ??
      (sourceGroupStage?.stageOptions as any)?.qualificationCount ??
      (sourceGroupStage as any)?.options?.qualifiersPerGroup ??
      (sourceGroupStage as any)?.options?.qualificationCount ??
      (sourceGroupStage as any)?.qualificationCount ??
      tournament.ruleSet?.qualifiersPerGroup;

    if (!qualifiersPerGroup) {
      qualifiersPerGroup = 2;
    }

    let playoffFormat =
      targetPlayoffStage?.format ??
      sourceGroupStage?.ruleSet?.playoffFormat ??
      tournament.ruleSet?.playoffFormat ??
      TournamentFormat.SINGLE_ELIMINATION;

    if (stageGroups.length === 0) {
      throw new BadRequestException('Groups must be generated before generating playoffs.');
    }

    // Validation: Group fixtures for this stage must be completed.
    let totalGroupMatches = 0;
    for (const group of stageGroups) {
      totalGroupMatches += group.matches.length;
      for (const match of group.matches) {
        if (match.status !== MatchStatus.COMPLETED && match.status !== MatchStatus.BYE) {
          throw new BadRequestException(`Cannot generate playoffs: Group stage match ${match.id} is not completed (status is ${match.status}).`);
        }
      }
    }

    if (totalGroupMatches === 0) {
      throw new BadRequestException('Cannot generate playoffs: Group stage fixtures have not been generated.');
    }

    // Ensure all group standings for this stage are recalculated and finalize sourceGroupStage
    await this.prisma.$transaction(async (tx) => {
      if (allowLegacyNullGroups && tx.tournamentGroup?.updateMany) {
        const legacyGroupIds = stageGroups.filter((g: any) => !g.stageId).map((g: any) => g.id);
        if (legacyGroupIds.length > 0) {
          await tx.tournamentGroup.updateMany({
            where: { id: { in: legacyGroupIds }, stageId: null },
            data: { stageId: sourceGroupStage.id },
          });
        }
      }

      for (const group of stageGroups) {
        await this.roundRobinStandingsService.recalculateStageStandings(sourceGroupStage.id, tx, group.id);
      }

      // Set the group stage to COMPLETED to finalize the standings
      await tx.tournamentStage.update({
        where: { id: sourceGroupStage.id },
        data: { status: TournamentStatus.COMPLETED },
      });

      // Transition target playoff stage to LIVE if present
      if (targetPlayoffStage) {
        await tx.tournamentStage.update({
          where: { id: targetPlayoffStage.id },
          data: { status: TournamentStatus.LIVE },
        });
      }
    });

    // Refresh tournament/groups after transaction to get the newly computed standings & status
    const updatedTournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        organizerProfile: true,
        stages: {
          orderBy: {
            order: 'asc',
          },
          include: {
            ruleSet: true,
          },
        },
        ruleSet: true,
        brackets: {
          orderBy: { createdAt: 'asc' },
          include: {
            matches: true,
          },
        },
        groups: {
          include: {
            participants: {
              include: {
                registration: {
                  include: {
                    playerProfile: true,
                  },
                },
              },
            },
            standings: {
              include: {
                registration: {
                  include: {
                    playerProfile: true,
                  },
                },
              },
              orderBy: {
                currentRank: 'asc',
              },
            },
            matches: true,
          },
        },
      },
    });

    const groups = this.filterGroupsForStage(
      updatedTournament!.groups || [],
      sourceGroupStage?.id ?? null,
      allowLegacyNullGroups,
    );

    // Scope existing playoff bracket lookup strictly to targetPlayoffStage (or legacy single-stage bracket)
    const playoffBrackets = Array.isArray((updatedTournament as any)!.brackets)
      ? (updatedTournament as any)!.brackets
      : (updatedTournament as any)!.bracket
        ? [(updatedTournament as any)!.bracket]
        : [];
    const targetPlayoffBracket = targetPlayoffStage
      ? playoffBrackets.find((b: any) => b.stageId === targetPlayoffStage.id)
      : playoffBrackets.find((b: any) =>
          (b.stageId === sourceGroupStage?.id || (!isMultiStage && b.stageId == null)) &&
          b.matches?.some((m: any) => !m.groupId),
        ) || (isMultiStage ? null : playoffBrackets[0]);
    const existingPlayoffMatches = targetPlayoffBracket?.matches
      ? targetPlayoffBracket.matches.filter((m: any) => !m.groupId)
      : [];

    const hasProtectedPlayoffProgress = existingPlayoffMatches.some(
      (m: any) => m.status === MatchStatus.COMPLETED || m.status === MatchStatus.LIVE,
    );

    if (existingPlayoffMatches.length > 0) {
      if (forceRegenerate !== true) {
        throw new ConflictException('Playoff bracket has already been generated for this tournament.');
      }
      if (hasProtectedPlayoffProgress) {
        throw new ConflictException(
          'Cannot regenerate playoff bracket because live or completed playoff matches already exist.',
        );
      }
    }

    // Check groups count
    const k = groups.length;
    if (k !== 2 && k !== 4 && k !== 8) {
      throw new BadRequestException(`Playoff cross-group seeding only supports 2, 4, or 8 groups. Found ${k} groups.`);
    }

    const q = qualifiersPerGroup;
    if (!q || q < 1) {
      throw new BadRequestException('Invalid qualifiersPerGroup configuration.');
    }

    const totalQualifiers = k * q;
    const supportedPlayoffSizes = [4, 8, 16, 32, 64];
    if (!supportedPlayoffSizes.includes(totalQualifiers)) {
      throw new BadRequestException(`Total qualifiers (${totalQualifiers}) must match supported playoff bracket sizes (4, 8, 16, 32, or 64).`);
    }

    // Qualify top N participants from each group with authoritative tie-break and cutoff-tie checks
    const { qualifiedEntries } = this.buildAuthoritativeGroupQualifiers(
      groups,
      sourceGroupStage?.id ?? null,
      q,
      {
        allowLegacyNullStandings: allowLegacyNullGroups || !sourceGroupStage?.id,
        requireAuthoritativeStandings: false,
        targetSeedingOption: targetPlayoffStage?.seedingOption,
      },
    );
    const participants = qualifiedEntries.map((entry) => entry.registration);

    // Make sure we have the playoffFormat
    if (playoffFormat !== TournamentFormat.SINGLE_ELIMINATION && playoffFormat !== TournamentFormat.DOUBLE_ELIMINATION) {
      throw new BadRequestException('Playoff format must be SINGLE_ELIMINATION or DOUBLE_ELIMINATION.');
    }

    // Now safe to remove uncompleted existing playoff matches of this stage's bracket before regenerating
    if (existingPlayoffMatches.length > 0 && forceRegenerate === true) {
      await this.prisma.bracketMatch.deleteMany({
        where: {
          bracketId: targetPlayoffBracket.id,
          groupId: null,
          status: { not: MatchStatus.COMPLETED },
        },
      });
    }

    // Automatically create the playoff bracket by invoking the existing Single Elimination or Double Elimination generation engine
    const createdBracket = await this.bracketsService.generatePlayoffBracket(
      updatedTournament,
      participants,
      playoffFormat,
      targetPlayoffStage?.id,
    );

    if (!createdBracket) {
      throw new BadRequestException('Failed to generate playoff bracket.');
    }

    // Persist qualified TournamentStageParticipant entries and advance currentStageId when targetPlayoffStage exists
    if (targetPlayoffStage?.id) {
      if (this.prisma.tournamentStageParticipant?.upsert) {
        for (const entry of qualifiedEntries) {
          await this.prisma.tournamentStageParticipant.upsert({
            where: {
              stageId_registrationId: {
                stageId: targetPlayoffStage.id,
                registrationId: entry.registrationId,
              },
            },
            update: {
              sourceStageId: sourceGroupStage?.id ?? null,
              sourceRank: entry.sourceRank,
              seed: entry.seed,
              status: StageParticipantStatus.QUALIFIED,
            },
            create: {
              stageId: targetPlayoffStage.id,
              registrationId: entry.registrationId,
              sourceStageId: sourceGroupStage?.id ?? null,
              sourceRank: entry.sourceRank,
              seed: entry.seed,
              status: StageParticipantStatus.QUALIFIED,
            },
          });
        }
      }
      if (this.prisma.tournament?.update) {
        await this.prisma.tournament.update({
          where: { id: tournamentId },
          data: { currentStageId: targetPlayoffStage.id },
        });
      }
    }

    await this.auditLogsService?.recordLog(
      userId,
      'PLAYOFF_GENERATION',
      'Tournament',
      tournamentId,
      {
        playoffFormat,
        totalQualifiers,
        sourceStageId: sourceGroupStage?.id ?? null,
        targetStageId: targetPlayoffStage?.id ?? null,
      },
      tournamentId,
    );

    if ((sourceGroupStage?.id || targetPlayoffStage?.id) && (this.cacheService as any)?.invalidateStage) {
      if (sourceGroupStage?.id) {
        await (this.cacheService as any).invalidateStage(tournamentId, sourceGroupStage.id).catch(() => {});
      }
      if (targetPlayoffStage?.id) {
        await (this.cacheService as any).invalidateStage(tournamentId, targetPlayoffStage.id).catch(() => {});
      }
      await (this.cacheService as any).invalidateTournamentSummary?.(tournamentId)?.catch?.(() => {});
    } else {
      await this.cacheService?.invalidateTournament(tournamentId).catch(() => {});
    }

    return {
      message: 'Playoff bracket successfully generated.',
      bracketId: createdBracket.id,
      stageId: targetPlayoffStage?.id ?? createdBracket.stageId ?? null,
      sourceStageId: sourceGroupStage?.id ?? null,
      playoffFormat,
      totalQualifiers,
      qualifiers: participants.map((p, index) => ({
        seed: index + 1,
        registrationId: p.id,
        playerName: p.playerProfile?.displayName || 'Unknown Player',
      })),
      bracket: createdBracket,
    };
  }

  async startGroupStage(tournamentId: string, userId: string, stageId?: string) {
    // 1. Fetch tournament to check current stage and format
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        stages: {
          orderBy: {
            order: 'asc',
          },
          include: {
            ruleSet: true,
          },
        },
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    if (
      tournament.format !== TournamentFormat.GROUP_STAGE_PLAYOFFS &&
      tournament.format !== TournamentFormat.MULTI_STAGE
    ) {
      throw new BadRequestException('Tournament format must be GROUP_STAGE_PLAYOFFS or MULTI_STAGE to start the group stage.');
    }

    if (stageId) {
      const targetStage = (tournament.stages || []).find((s: any) => s.id === stageId);
      if (!targetStage) {
        throw new NotFoundException(`Stage with ID ${stageId} not found for tournament ${tournamentId}.`);
      }
      if (targetStage.format !== TournamentFormat.GROUP_STAGE_PLAYOFFS) {
        throw new BadRequestException(
          `Stage "${targetStage.name}" has format ${targetStage.format}, which is not GROUP_STAGE_PLAYOFFS.`,
        );
      }
      if (targetStage.status === TournamentStatus.COMPLETED) {
        throw new BadRequestException(`Stage "${targetStage.name}" is already COMPLETED.`);
      }
    } else {
      const groupStages = (tournament.stages || []).filter(
        (s: any) => s.format === TournamentFormat.GROUP_STAGE_PLAYOFFS,
      );
      if (groupStages.length > 1) {
        throw new BadRequestException(
          'Tournament has multiple GROUP_STAGE_PLAYOFFS stages; stageId is required.',
        );
      }
      const currentStage = this.getTournamentStage(tournament);
      if (currentStage !== 'REGISTRATION') {
        throw new BadRequestException(`Cannot start group stage from current stage: ${currentStage}`);
      }
    }

    // 2. Generate groups for target stage
    const groups = await this.generateGroups(tournamentId, userId, true, stageId);

    // 3. Generate group fixtures for target stage
    const fixtures = await this.generateGroupFixtures(tournamentId, userId, true, stageId);

    // 4. Update tournament status to LIVE
    await this.prisma.tournament.update({
      where: { id: tournamentId },
      data: { status: TournamentStatus.LIVE },
    });

    // Refresh and fetch updated tournament to return accurate state
    const refreshedTournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        stages: {
          orderBy: {
            order: 'asc',
          },
        },
      },
    });

    const resolvedStartedStageId = fixtures?.stageId ?? stageId;
    if (resolvedStartedStageId && (this.cacheService as any)?.invalidateStage) {
      await (this.cacheService as any).invalidateStage(tournamentId, resolvedStartedStageId).catch(() => {});
      await (this.cacheService as any).invalidateTournamentSummary?.(tournamentId)?.catch?.(() => {});
    } else {
      await this.cacheService?.invalidateTournament(tournamentId).catch(() => {});
    }

    if (this.gamesPlayedService) {
      void Promise.resolve()
        .then(() => this.gamesPlayedService?.syncTournamentParticipants(tournamentId))
        .catch(() => {});
    }

    return {
      message: 'Successfully started the group stage. Groups and fixtures generated.',
      stage: this.getTournamentStage(refreshedTournament),
      stageId: fixtures?.stageId ?? stageId ?? null,
      groups,
      fixtures,
    };
  }

  async startPlayoffs(tournamentId: string, userId: string, stageId?: string) {
    // 1. Fetch tournament to check current stage and format
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        stages: {
          orderBy: {
            order: 'asc',
          },
          include: {
            ruleSet: true,
          },
        },
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    if (
      tournament.format !== TournamentFormat.GROUP_STAGE_PLAYOFFS &&
      tournament.format !== TournamentFormat.MULTI_STAGE
    ) {
      throw new BadRequestException('Tournament format must be GROUP_STAGE_PLAYOFFS or MULTI_STAGE to start the playoffs.');
    }

    if (!stageId) {
      const currentStage = this.getTournamentStage(tournament);
      if (currentStage !== 'GROUP_STAGE') {
        if (currentStage === 'REGISTRATION') {
          throw new BadRequestException('Prerequisite not met: Must start group stage before starting playoffs.');
        }
        throw new BadRequestException(`Cannot start playoffs from current stage: ${currentStage}`);
      }
    }

    // 2. Generate playoffs (which validates completion, recalculates standings, and creates playoff bracket)
    const playoffResult = await this.generatePlayoffs(tournamentId, userId, true, stageId);

    // Refresh and fetch updated tournament to return accurate state
    const refreshedTournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        stages: {
          orderBy: {
            order: 'asc',
          },
        },
        brackets: {
          orderBy: { createdAt: 'asc' },
          include: {
            matches: true,
          },
        },
      },
    });

    const affectedPlayoffStageIds = Array.from(
      new Set(
        [playoffResult?.sourceStageId, playoffResult?.stageId, stageId].filter(
          (id): id is string => Boolean(id),
        ),
      ),
    );
    if (affectedPlayoffStageIds.length > 0 && (this.cacheService as any)?.invalidateStage) {
      for (const sid of affectedPlayoffStageIds) {
        await (this.cacheService as any).invalidateStage(tournamentId, sid).catch(() => {});
      }
      await (this.cacheService as any).invalidateTournamentSummary?.(tournamentId)?.catch?.(() => {});
    } else {
      await this.cacheService?.invalidateTournament(tournamentId).catch(() => {});
    }

    return {
      message: 'Successfully started the playoffs. Playoff bracket generated from group stage qualifiers.',
      stage: this.getTournamentStage(refreshedTournament),
      playoffResult,
    };
  }
}
