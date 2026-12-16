import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
  Logger,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { randomUUID } from 'crypto';
import { CacheService } from '../cache/cache.service';
import { CacheKeys } from '../cache/cache.keys';
import { ConfigService } from '@nestjs/config';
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

export const SwissRoundStatus = {
  PENDING: 'PENDING',
  LIVE: 'LIVE',
  COMPLETED: 'COMPLETED',
} as const;
export type SwissRoundStatus = (typeof SwissRoundStatus)[keyof typeof SwissRoundStatus];

export const RegistrationStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  WAITLISTED: 'WAITLISTED',
  WITHDRAWN: 'WITHDRAWN',
} as const;
export type RegistrationStatus = (typeof RegistrationStatus)[keyof typeof RegistrationStatus];

export const SeedingMethod = {
  RANDOM: 'RANDOM',
  MANUAL: 'MANUAL',
  RANKING: 'RANKING',
  RECORD: 'RECORD',
  REGISTRATION_ORDER: 'REGISTRATION_ORDER',
} as const;
export type SeedingMethod = (typeof SeedingMethod)[keyof typeof SeedingMethod];

export const ByePlacement = {
  TOP_SEED: 'TOP_SEED',
  BOTTOM_SEED: 'BOTTOM_SEED',
  RANDOM: 'RANDOM',
} as const;
export type ByePlacement = (typeof ByePlacement)[keyof typeof ByePlacement];

export const BracketSide = {
  WINNERS: 'WINNERS',
  LOSERS: 'LOSERS',
  GRAND_FINAL: 'GRAND_FINAL',
} as const;
export type BracketSide = (typeof BracketSide)[keyof typeof BracketSide];

export const MatchFormat = {
  BO1: 'BO1',
  BO2: 'BO2',
  BO3: 'BO3',
  BO5: 'BO5',
  BO7: 'BO7',
} as const;
export type MatchFormat = (typeof MatchFormat)[keyof typeof MatchFormat];

export const StageParticipantSource = {
  REGISTRATION_POOL: 'REGISTRATION_POOL',
  PREVIOUS_STAGE: 'PREVIOUS_STAGE',
} as const;
export type StageParticipantSource = (typeof StageParticipantSource)[keyof typeof StageParticipantSource];

export const StageParticipantStatus = {
  ACTIVE: 'ACTIVE',
  QUALIFIED: 'QUALIFIED',
  ELIMINATED: 'ELIMINATED',
  WITHDRAWN: 'WITHDRAWN',
} as const;
export type StageParticipantStatus = (typeof StageParticipantStatus)[keyof typeof StageParticipantStatus];

import { resolveCanonicalGameRule } from '../rules/canonical-game-rules.generated';
import { GamesService } from '../games/games.service';
import { GamesPlayedService } from '../profiles/games-played.service';

@Injectable()
export class BracketsService {
  private readonly logger = new Logger(BracketsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cacheService: CacheService,
    private readonly configService: ConfigService,
    @Optional() private readonly gamesService?: GamesService,
    @Optional() private readonly gamesPlayedService?: GamesPlayedService,
  ) {}

  /**
   * Helper to retrieve tournament and verify that the user is the organizer.
   */
  private async getTournamentAndVerifyOrganizer(tournamentId: string, userId: string) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        organizerProfile: true,
        ruleSet: true,
        brackets: {
          orderBy: { createdAt: 'asc' },
          include: { matches: true },
        },
        metadata: true,
        stages: {
          orderBy: { order: 'asc' },
          include: {
            ruleSet: true,
            bracket: true,
          },
        },
        groups: {
          include: {
            participants: true,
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

    return tournament;
  }

  private isGrandFinalMatch(match: any, totalRounds?: number, isElimination = true): boolean {
    if (match.bracketSide === BracketSide.GRAND_FINAL) {
      return true;
    }
    if (isElimination && totalRounds !== undefined && match.round === totalRounds) {
      return true;
    }
    return false;
  }

  private extractUseBO5GrandFinal(tournament: any): boolean {
    if (!tournament) return false;
    if (tournament.useBO5GrandFinal === true) return true;
    if (tournament.ruleSet?.useBO5GrandFinal === true) return true;
    const metadata = tournament.metadata;
    if (!metadata) return false;
    if (metadata.useBO5GrandFinal === true) return true;
    if (typeof metadata.rules === 'string') {
      try {
        const parsed = JSON.parse(metadata.rules);
        if (parsed && parsed.useBO5GrandFinal === true) return true;
      } catch {
        if (metadata.rules.includes('[CONFIG:useBO5GrandFinal=true]')) return true;
        if (metadata.rules.includes('<!--CONFIG:useBO5GrandFinal=true-->')) return true;
      }
    }
    return false;
  }

  private assertStageConfiguredForGeneration(stage: any, tournament: any) {
    if (!stage) return;
    if (stage.configStatus === 'PENDING_CONFIG') {
      throw new BadRequestException(
        `Cannot generate matches for unconfigured stage "${stage.name}" (PENDING_CONFIG). Configure stage rules first.`,
      );
    }
    if (
      tournament?.format === TournamentFormat.MULTI_STAGE &&
      !stage.ruleSet
    ) {
      throw new BadRequestException(
        `Cannot generate matches for stage "${stage.name}" because it has no configured ruleSet.`,
      );
    }
  }

  /**
   * Generates a bracket for a tournament based on its format (Single or Double Elimination).
   */
  async generate(
    tournamentId: string,
    userId: string,
    _options?: any,
    targetStageId?: string,
  ) {
    // 1. Verify tournament exists and caller is organizer
    const tournament = await this.getTournamentAndVerifyOrganizer(tournamentId, userId);

    // 2. Reject if bracket already exists (per-stage when targetStageId is provided)
    const existingBrackets = Array.isArray((tournament as any).brackets)
      ? (tournament as any).brackets
      : (tournament as any).bracket
        ? [(tournament as any).bracket]
        : [];
    if (targetStageId) {
      if (existingBrackets.some((b: any) => b.stageId === targetStageId)) {
        throw new ConflictException(`A bracket already exists for stage ${targetStageId}.`);
      }
    } else if ((tournament.stages?.length || 0) > 1) {
      throw new BadRequestException('Tournament has multiple stages; stageId is required.');
    } else if (existingBrackets.length > 0) {
      throw new ConflictException('A bracket already exists for this tournament.');
    }

    // 3. Reject if Tournament format is NOT Single, Double Elimination, Multi-Stage, or Group Stage + Playoffs
    if (
      tournament.format !== TournamentFormat.SINGLE_ELIMINATION &&
      tournament.format !== TournamentFormat.DOUBLE_ELIMINATION &&
      tournament.format !== TournamentFormat.MULTI_STAGE &&
      tournament.format !== TournamentFormat.GROUP_STAGE_PLAYOFFS
    ) {
      throw new BadRequestException('Unsupported tournament format.');
    }

    // 3b. Resolve target stage (explicit stageId or Stage 1 default for single-stage) and guard against PENDING_CONFIG
    let targetStage: any = null;
    if (targetStageId) {
      targetStage = tournament.stages?.find((s: any) => s.id === targetStageId) || null;
      if (!targetStage) {
        throw new NotFoundException(`Stage with ID ${targetStageId} not found for tournament ${tournamentId}`);
      }
    } else {
      targetStage = tournament.stages?.find((s: any) => s.order === 1) || tournament.stages?.[0] || null;
    }

    if (targetStage) {
      this.assertStageConfiguredForGeneration(targetStage, tournament);
    }

    // 4. Ensure Rule Set exists (single-stage legacy auto-creation)
    if (!tournament.ruleSet) {
      let defaultFormat: MatchFormat = MatchFormat.BO1;
      const canonical = this.gamesService
        ? await this.gamesService.resolveGameRule(tournament.gameTitle)
        : resolveCanonicalGameRule(tournament.gameTitle);
      if (canonical.supportsBestOf && canonical.defaultMatchFormat) {
        const fmt = canonical.defaultMatchFormat as string;
        if (fmt === 'BO3') defaultFormat = MatchFormat.BO3;
        else if (fmt === 'BO5') defaultFormat = MatchFormat.BO5;
        else if (fmt === 'BO7') defaultFormat = MatchFormat.BO7;
      }
      tournament.ruleSet = await this.prisma.tournamentRuleSet.create({
        data: {
          tournamentId,
          matchFormat: defaultFormat,
          seedingMethod: SeedingMethod.RANDOM,
          scoreReporting: 'ORGANIZER_ONLY',
          byePlacement: ByePlacement.TOP_SEED,
          tiebreakMethod: 'NONE',
        },
      });
    }

    // 5. Automatically transition status to REGISTRATION_CLOSED if registration is still open/draft
    if (
      tournament.status === TournamentStatus.DRAFT ||
      tournament.status === TournamentStatus.PUBLISHED ||
      tournament.status === TournamentStatus.REGISTRATION_OPEN
    ) {
      await this.prisma.tournament.update({
        where: { id: tournamentId },
        data: { status: TournamentStatus.REGISTRATION_CLOSED },
      });
      tournament.status = TournamentStatus.REGISTRATION_CLOSED;
    }

    // 6. Every participant must be approved (i.e. no pending registrations)
    const pendingCount = await this.prisma.registration.count({
      where: {
        tournamentId,
        status: RegistrationStatus.PENDING,
      },
    });

    if (pendingCount > 0) {
      throw new BadRequestException('Cannot generate bracket while there are pending registrations.');
    }

    // 7. Fetch participants: prefer persisted stage qualifiers when targetStage has them
    let approvedRegistrations: any[] = [];
    let usedStageParticipants = false;
    let hasAuthoritativeStageSeeds = false;

    if (targetStage?.id && this.prisma.tournamentStageParticipant?.findMany) {
      const stageParticipantRows = await this.prisma.tournamentStageParticipant.findMany({
        where: {
          stageId: targetStage.id,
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
        const sortedRows = [...stageParticipantRows].sort((a: any, b: any) => {
          const seedA = a.seed ?? Number.MAX_SAFE_INTEGER;
          const seedB = b.seed ?? Number.MAX_SAFE_INTEGER;
          if (seedA !== seedB) return seedA - seedB;
          const rankA = a.sourceRank ?? Number.MAX_SAFE_INTEGER;
          const rankB = b.sourceRank ?? Number.MAX_SAFE_INTEGER;
          return rankA - rankB;
        });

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
              sourceRank: sp.sourceRank ?? null,
            };
          })
          .filter(Boolean);

        usedStageParticipants = true;
        hasAuthoritativeStageSeeds = sortedRows.some((sp: any) => sp.seed !== null && sp.seed !== undefined);
      } else if (targetStage.participantSource === StageParticipantSource.PREVIOUS_STAGE) {
        const precedingStages = (tournament.stages || [])
          .filter((s: any) => s.order < targetStage.order)
          .sort((a: any, b: any) => a.order - b.order);
        const immediatePrevStage = precedingStages[precedingStages.length - 1];
        if (
          immediatePrevStage?.format === TournamentFormat.GROUP_STAGE_PLAYOFFS ||
          immediatePrevStage?.format === TournamentFormat.SWISS ||
          immediatePrevStage?.format === TournamentFormat.ROUND_ROBIN
        ) {
          throw new BadRequestException(
            `Stage "${targetStage.name}" requires qualified participants from the previous stage. Advance the previous stage first.`,
          );
        }
      }
    } else if (targetStage?.participantSource === StageParticipantSource.PREVIOUS_STAGE) {
      const precedingStages = (tournament.stages || [])
        .filter((s: any) => s.order < targetStage.order)
        .sort((a: any, b: any) => a.order - b.order);
      const immediatePrevStage = precedingStages[precedingStages.length - 1];
      if (
        immediatePrevStage?.format === TournamentFormat.GROUP_STAGE_PLAYOFFS ||
        immediatePrevStage?.format === TournamentFormat.SWISS ||
        immediatePrevStage?.format === TournamentFormat.ROUND_ROBIN
      ) {
        throw new BadRequestException(
          `Stage "${targetStage.name}" requires qualified participants from the previous stage. Advance the previous stage first.`,
        );
      }
    }

    if (!usedStageParticipants) {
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

    const P = approvedRegistrations.length;

    // 8. Reject if less than two approved participants
    if (P < 2) {
      throw new BadRequestException('At least two approved participants are required to generate a bracket.');
    }

    if (P > 128) {
      throw new BadRequestException('Brackets with more than 128 participants are not supported.');
    }

    // 9. Apply Seeding Method to order approved registrations
    const effectiveRuleSet = targetStage?.ruleSet ?? tournament.ruleSet;
    const seedingMethod = effectiveRuleSet?.seedingMethod ?? tournament.ruleSet.seedingMethod;
    const participants = [...approvedRegistrations];

    if (usedStageParticipants && hasAuthoritativeStageSeeds) {
      // Preserve authoritative cross-group / reseeded order persisted by advanceStage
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
      // Fallback ranking logic (Verified first, then registration order)
      participants.sort((a, b) => {
        const aVerified = a.playerProfile?.isVerified ? 1 : 0;
        const bVerified = b.playerProfile?.isVerified ? 1 : 0;
        if (aVerified !== bVerified) return bVerified - aVerified;
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      });
    }

    // Dispatch to the appropriate generation logic
    let generatedBracket: any;
    if (tournament.format === TournamentFormat.SINGLE_ELIMINATION) {
      generatedBracket = await this.generateSingleElimination(tournament, participants, targetStage?.id, effectiveRuleSet);
    } else if (tournament.format === TournamentFormat.DOUBLE_ELIMINATION) {
      generatedBracket = await this.generateDoubleElimination(tournament, participants, targetStage?.id, effectiveRuleSet);
    } else if (tournament.format === TournamentFormat.MULTI_STAGE) {
      generatedBracket = await this.generateMultiStageInitialBracket(tournament, participants, targetStage);
    } else if (tournament.format === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
      if (targetStage?.format === TournamentFormat.SINGLE_ELIMINATION) {
        generatedBracket = await this.generateSingleElimination(tournament, participants, targetStage?.id, effectiveRuleSet);
      } else if (targetStage?.format === TournamentFormat.DOUBLE_ELIMINATION) {
        generatedBracket = await this.generateDoubleElimination(tournament, participants, targetStage?.id, effectiveRuleSet);
      } else {
        generatedBracket = await this.generateGroupStagePlayoffsInitial(tournament, participants, undefined, targetStage);
      }
    }

    const matchFormat = effectiveRuleSet?.matchFormat || tournament.ruleSet?.matchFormat || 'BO1';
    const useBO5GF = this.extractUseBO5GrandFinal(tournament);
    const totalRounds = generatedBracket?.totalRounds;
    const isElimination =
      targetStage?.format === TournamentFormat.SINGLE_ELIMINATION ||
      targetStage?.format === TournamentFormat.DOUBLE_ELIMINATION ||
      tournament.format === TournamentFormat.SINGLE_ELIMINATION ||
      tournament.format === TournamentFormat.DOUBLE_ELIMINATION;

    if (generatedBracket && Array.isArray(generatedBracket.matches)) {
      generatedBracket.matches.forEach((m: any) => {
        const isGF = this.isGrandFinalMatch(m, totalRounds, isElimination);
        if (isGF && useBO5GF) {
          m.matchFormat = MatchFormat.BO5;
        } else {
          m.matchFormat = m.matchFormat || matchFormat;
        }
      });
    }

    // Invalidate tournament and stage-scoped bracket caches without wiping sibling stages
    if (this.cacheService) {
      if (targetStage?.id && (this.cacheService as any).invalidateStage) {
        await (this.cacheService as any).invalidateStage(tournamentId, targetStage.id).catch(() => {});
        await (this.cacheService as any).invalidateBracket?.(tournamentId, targetStage.id)?.catch?.(() => {});
        await (this.cacheService as any).invalidateTournamentSummary?.(tournamentId, tournament.slug)?.catch?.(() => {});
      } else {
        await (this.cacheService as any).invalidateTournament?.(tournamentId, tournament.slug)?.catch?.(() => {});
        if (tournament.slug) {
          await (this.cacheService as any).del?.(CacheKeys.getTournamentKey(tournament.slug))?.catch?.(() => {});
        }
      }
    }

    if (this.gamesPlayedService) {
      void Promise.resolve()
        .then(() => this.gamesPlayedService?.syncTournamentParticipants(tournamentId))
        .catch(() => {});
    }

    return {
      ...generatedBracket,
      matchFormat,
      ruleSet: effectiveRuleSet,
    };
  }

  /**
   * Generates bracket for a Multi-Stage tournament using the target stage (or Stage 1 fallback).
   */
  private async generateMultiStageInitialBracket(tournament: any, participants: any[], explicitStage?: any) {
    // 1. Extract stage config from metadata.rules.stagesConfig or explicit/first tournament.stages entry
    let stageConfig: any = null;
    const stageDbRecord =
      explicitStage ||
      tournament.stages?.find((s: any) => s.order === 1) ||
      tournament.stages?.[0];

    if (tournament.metadata?.rules) {
      try {
        const parsed =
          typeof tournament.metadata.rules === 'string'
            ? JSON.parse(tournament.metadata.rules)
            : tournament.metadata.rules;
        if (parsed && Array.isArray(parsed.stagesConfig) && parsed.stagesConfig.length > 0) {
          stageConfig =
            (stageDbRecord &&
              parsed.stagesConfig.find(
                (cfg: any) =>
                  cfg.id === stageDbRecord.id ||
                  (cfg.order !== undefined && cfg.order === stageDbRecord.order) ||
                  (cfg.name && cfg.name === stageDbRecord.name),
              )) ||
            (!explicitStage ? parsed.stagesConfig[0] : null);
        }
      } catch {
        // Not JSON
      }
    }
    if (!stageConfig) {
      stageConfig = stageDbRecord || tournament.stages?.[0];
    }

    if (stageDbRecord) {
      this.assertStageConfiguredForGeneration(stageDbRecord, tournament);
    }

    const stageRuleSet = stageDbRecord?.ruleSet ?? tournament.ruleSet;

    const rawStageFormat = stageDbRecord?.format || stageConfig?.format || tournament.stages?.[0]?.format || '';
    const rawStageName = stageDbRecord?.name || stageConfig?.name || tournament.stages?.[0]?.name || '';
    const stageFormatStr = String(rawStageFormat).toUpperCase().replace(/[-\s]+/g, '_');
    const stageNameStr = String(rawStageName).toUpperCase();

    const isGroup = stageFormatStr.includes('GROUP') ||
                    stageFormatStr.includes('POOL') ||
                    (!rawStageFormat && (stageNameStr.includes('GROUP') || stageNameStr.includes('POOL')));

    if (isGroup) {
      return this.generateGroupStagePlayoffsInitial(tournament, participants, stageConfig, stageDbRecord);
    } else if (stageFormatStr.includes('SWISS') || (!rawStageFormat && stageNameStr.includes('SWISS'))) {
      return this.generateSwissStage(tournament, participants, stageConfig, stageDbRecord);
    } else if (stageFormatStr.includes('DOUBLE')) {
      return this.generateDoubleElimination(tournament, participants, stageDbRecord?.id, stageRuleSet);
    } else if (stageFormatStr.includes('SINGLE')) {
      return this.generateSingleElimination(tournament, participants, stageDbRecord?.id, stageRuleSet);
    } else if (stageFormatStr.includes('ROUND') || stageFormatStr.includes('ROBIN')) {
      return this.generateRoundRobinStage(tournament, participants, stageConfig, stageDbRecord);
    } else {
      // Default to Swiss for multi-stage if unspecified
      return this.generateSwissStage(tournament, participants, stageConfig, stageDbRecord);
    }
  }

  /**
   * Generates initial Group Stage for a GROUP_STAGE_PLAYOFFS or MULTI_STAGE tournament.
   * Creates TournamentGroup records, distributes participants via snake seeding,
   * generates Round Robin fixtures for each group, and persists them into the Bracket.
   */
  private async generateGroupStagePlayoffsInitial(tournament: any, participants: any[], stageConfig?: any, stageDbRecord?: any) {
    const tournamentId = tournament.id;
    const effectiveRuleSet = stageDbRecord?.ruleSet ?? tournament.ruleSet;
    const effectiveMatchFormat = effectiveRuleSet?.matchFormat ?? tournament.ruleSet?.matchFormat ?? null;
    const P = participants.length;

    // 1. Determine groupCount G from stageConfig or tournament settings
    const effectiveStageForOptions = stageDbRecord ?? tournament.stages?.[0];
    let G: number = 
      stageConfig?.options?.groupCount ||
      stageConfig?.options?.groupsCount ||
      stageConfig?.options?.numGroups ||
      stageConfig?.groupCount ||
      effectiveRuleSet?.groupCount ||
      effectiveStageForOptions?.stageOptions?.groupCount ||
      effectiveStageForOptions?.options?.groupCount ||
      effectiveStageForOptions?.options?.groupsCount ||
      tournament.ruleSet?.groupCount ||
      tournament.groupCount ||
      tournament.numGroups ||
      0;

    if (!G && tournament.metadata?.rules) {
      try {
        const parsed = typeof tournament.metadata.rules === 'string'
          ? JSON.parse(tournament.metadata.rules)
          : tournament.metadata.rules;
        G = parsed.stagesConfig?.[0]?.options?.groupCount ||
            parsed.stagesConfig?.[0]?.options?.groupsCount ||
            parsed.stagesConfig?.[0]?.options?.numGroups ||
            parsed.stagesConfig?.[0]?.groupCount ||
            parsed.groupCount ||
            parsed.numGroups ||
            0;
      } catch {}
    }

    if (!G) {
      if (P >= 32) G = 8;
      else if (P >= 16) G = 4;
      else G = 2;
    }
    if (G < 2) G = 2;
    if (P < G) {
      G = Math.max(2, Math.floor(P / 2));
    }

    // 2. Snake seeding distribution into G groups
    const groupsData: any[][] = Array.from({ length: G }, () => []);
    for (let i = 0; i < participants.length; i++) {
      const round = Math.floor(i / G);
      const rem = i % G;
      const groupIndex = (round % 2 === 0) ? rem : (G - 1 - rem);
      groupsData[groupIndex].push(participants[i]);
    }

    const isDouble = effectiveRuleSet?.roundRobinType === 'DOUBLE';

    // 3. Calculate max rounds across groups
    let maxTotalRounds = 1;
    for (let g = 0; g < G; g++) {
      const count = groupsData[g].length;
      const n = count % 2 === 0 ? count : count + 1;
      const baseRounds = n - 1;
      const totalRounds = isDouble ? baseRounds * 2 : baseRounds;
      if (totalRounds > maxTotalRounds) maxTotalRounds = totalRounds;
    }

    const getGroupName = (index: number) => {
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      if (index < 26) {
        return `Group ${alphabet[index]}`;
      }
      return `Group ${index + 1}`;
    };

    return this.prisma.$transaction(async (tx) => {
      // Find or create TournamentStage for Group Stage
      let stage = stageDbRecord || tournament.stages?.find((s: any) => s.order === 1 || s.format === TournamentFormat.GROUP_STAGE_PLAYOFFS);
      let stageId: string;
      if (stage?.id) {
        stageId = stage.id;
        await tx.tournamentStage.update({
          where: { id: stageId },
          data: { status: TournamentStatus.LIVE },
        });
      } else {
        const createdStage = await tx.tournamentStage.create({
          data: {
            tournamentId,
            name: stageConfig?.name || 'Group Stage (Phase 1)',
            order: 1,
            format: TournamentFormat.GROUP_STAGE_PLAYOFFS as any,
            status: TournamentStatus.LIVE,
            configStatus: 'CONFIGURED' as any,
          },
        });
        stageId = createdStage.id;
      }

      // Clean up previous standings, rounds, and groups for this stage/tournament
      await tx.roundRobinStanding.deleteMany({ where: { stageId } });
      await tx.roundRobinRound.deleteMany({ where: { stageId } });
      await tx.tournamentGroup.deleteMany({ where: { tournamentId, stageId } });

      // Create Bracket record
      const createdBracket = await tx.bracket.create({
        data: {
          tournamentId,
          stageId,
          status: BracketStatus.GENERATED,
          totalRounds: maxTotalRounds,
        },
      });

      // Create RoundRobinRound records
      const createdRounds: any[] = [];
      for (let r = 1; r <= maxTotalRounds; r++) {
        const round = await tx.roundRobinRound.create({
          data: {
            stageId,
            roundNumber: r,
            status: (r === 1 ? 'LIVE' : 'PENDING') as any,
          },
        });
        createdRounds.push(round);
      }

      const allMatchesToCreate: any[] = [];

      for (let g = 0; g < G; g++) {
        const groupParticipants = groupsData[g];
        const groupName = getGroupName(g);

        const createdGroup = await tx.tournamentGroup.create({
          data: {
            tournamentId,
            stageId,
            name: groupName,
          },
        });

        // GroupParticipant links
        for (const p of groupParticipants) {
          await tx.groupParticipant.create({
            data: {
              groupId: createdGroup.id,
              registrationId: p.id,
            },
          });
        }

        // Berger round robin algorithm for group g
        const playerList = [...groupParticipants];
        if (playerList.length % 2 !== 0) {
          playerList.push(null);
        }
        const n = playerList.length;
        const baseRounds = n - 1;
        const totalRounds = isDouble ? baseRounds * 2 : baseRounds;
        const matchesPerRound = n / 2;
        const currentList = [...playerList];

        for (let r = 1; r <= totalRounds; r++) {
          const rrRound = createdRounds[r - 1];

          for (let m = 0; m < matchesPerRound; m++) {
            let p1 = currentList[m];
            let p2 = currentList[n - 1 - m];

            // For second leg of double round robin, alternate sides
            if (r > baseRounds) {
              const tmp = p1;
              p1 = p2;
              p2 = tmp;
            }

            if (!p1 && !p2) continue;

            if (!p1 && p2) {
              allMatchesToCreate.push({
                id: randomUUID(),
                bracketId: createdBracket.id,
                stageId,
                matchFormat: effectiveMatchFormat,
                roundRobinRoundId: rrRound.id,
                groupId: createdGroup.id,
                round: r,
                matchNumber: m + 1,
                bracketSide: BracketSide.WINNERS,
                playerOneRegistrationId: p2.id,
                playerTwoRegistrationId: null,
                seedOne: p2.seed ?? null,
                seedTwo: null,
                winnerRegistrationId: p2.id,
                status: MatchStatus.COMPLETED,
                isBye: true,
                playerOneScore: 1,
                playerTwoScore: 0,
              });
            } else if (p1 && !p2) {
              allMatchesToCreate.push({
                id: randomUUID(),
                bracketId: createdBracket.id,
                stageId,
                matchFormat: effectiveMatchFormat,
                roundRobinRoundId: rrRound.id,
                groupId: createdGroup.id,
                round: r,
                matchNumber: m + 1,
                bracketSide: BracketSide.WINNERS,
                playerOneRegistrationId: p1.id,
                playerTwoRegistrationId: null,
                seedOne: p1.seed ?? null,
                seedTwo: null,
                winnerRegistrationId: p1.id,
                status: MatchStatus.COMPLETED,
                isBye: true,
                playerOneScore: 1,
                playerTwoScore: 0,
              });
            } else if (p1 && p2) {
              allMatchesToCreate.push({
                id: randomUUID(),
                bracketId: createdBracket.id,
                stageId,
                matchFormat: effectiveMatchFormat,
                roundRobinRoundId: rrRound.id,
                groupId: createdGroup.id,
                round: r,
                matchNumber: m + 1,
                bracketSide: BracketSide.WINNERS,
                playerOneRegistrationId: p1.id,
                playerTwoRegistrationId: p2.id,
                seedOne: p1.seed ?? null,
                seedTwo: p2.seed ?? null,
                status: r === 1 ? MatchStatus.READY : MatchStatus.PENDING,
                isBye: false,
                playerOneScore: 0,
                playerTwoScore: 0,
              });
            }
          }

          // Rotate players (Berger rotation)
          if (r % baseRounds !== 0 || !isDouble) {
            const fixed = currentList[0];
            const rest = currentList.slice(1);
            const last = rest.pop();
            if (last !== undefined) rest.unshift(last);
            currentList.splice(0, currentList.length, fixed, ...rest);
          } else {
            currentList.splice(0, currentList.length, ...playerList);
          }
        }

        // Initialize RoundRobinStanding for group g participants
        for (const p of groupParticipants) {
          await tx.roundRobinStanding.create({
            data: {
              stageId,
              groupId: createdGroup.id,
              registrationId: p.id,
              gamesPlayed: 0,
              wins: 0,
              losses: 0,
              draws: 0,
              points: 0.0,
              currentRank: 1,
            },
          });
        }
      }

      await tx.bracketMatch.createMany({
        data: allMatchesToCreate,
      });

      const finalBracket = await tx.bracket.findUnique({
        where: { id: createdBracket.id },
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
                include: { playerProfile: true },
              },
              playerTwoRegistration: {
                include: { playerProfile: true },
              },
              winnerRegistration: {
                include: { playerProfile: true },
              },
              officialAssignments: {
                include: {
                  tournamentOfficial: {
                    include: { user: true },
                  },
                },
              },
              schedules: {
                include: { venue: true },
              },
            },
          },
        },
      });

      const finalGroups = await tx.tournamentGroup.findMany({
        where: { tournamentId, stageId },
        include: {
          participants: true,
          standings: true,
          matches: {
            include: {
              playerOneRegistration: { include: { playerProfile: true } },
              playerTwoRegistration: { include: { playerProfile: true } },
            },
          },
        },
      });

      return {
        ...finalBracket,
        groups: finalGroups,
      };
    });
  }

  /**
   * Generates a Swiss stage bracket (Round 1 pairings, SwissRound records, SwissStanding records, and BracketMatch records).
   */
  private async generateSwissStage(
    tournament: any,
    participants: any[],
    stage1Config: any,
    stage1DbRecord: any
  ) {
    const tournamentId = tournament.id;
    const P = participants.length;

    const effectiveRuleSet = stage1DbRecord?.ruleSet ?? tournament.ruleSet;

    // Determine Swiss rounds count
    const swissRounds = Number(
      stage1Config?.options?.swissRounds ||
      stage1Config?.swissRounds ||
      effectiveRuleSet?.swissRounds ||
      Math.max(3, Math.ceil(Math.log2(P)))
    );

    // Seeding & BYE handling
    let byeParticipant: any = null;
    const pairingPool = [...participants];

    if (pairingPool.length % 2 !== 0) {
      let byeIndex = -1;
      const byePlacement = effectiveRuleSet?.byePlacement || ByePlacement.BOTTOM_SEED;

      if (byePlacement === ByePlacement.TOP_SEED) {
        byeIndex = 0;
      } else if (byePlacement === ByePlacement.RANDOM) {
        byeIndex = Math.floor(Math.random() * pairingPool.length);
      } else {
        // BOTTOM_SEED
        byeIndex = pairingPool.length - 1;
      }

      byeParticipant = pairingPool[byeIndex];
      pairingPool.splice(byeIndex, 1);
    }

    const halfSize = pairingPool.length / 2;
    const topHalf = pairingPool.slice(0, halfSize);
    const bottomHalf = pairingPool.slice(halfSize);

    return this.prisma.$transaction(async (tx) => {
      // Ensure Stage 1 DB record exists and is marked LIVE
      let stageId: string;
      if (stage1DbRecord?.id) {
        stageId = stage1DbRecord.id;
        await tx.tournamentStage.update({
          where: { id: stageId },
          data: { status: TournamentStatus.LIVE },
        });
      } else {
        const createdStage = await tx.tournamentStage.create({
          data: {
            tournamentId,
            name: stage1Config?.name || 'Swiss Stage',
            order: 1,
            format: TournamentFormat.SWISS as any,
            status: TournamentStatus.LIVE,
            configStatus: 'CONFIGURED' as any,
          },
        });
        stageId = createdStage.id;
      }

      // Ensure Bracket does not already exist for this stage
      const hasMultipleStages = Array.isArray(tournament?.stages) && tournament.stages.length > 1;
      const existingBracket = await tx.bracket.findFirst({
        where:
          stage1DbRecord || hasMultipleStages
            ? { stageId }
            : { OR: [{ stageId }, { tournamentId, stageId: null }] },
      });
      if (existingBracket) {
        throw new ConflictException('A bracket already exists for this stage or tournament.');
      }

      // Clean up any stale records for this stage if re-generating
      await tx.pairingHistory.deleteMany({ where: { stageId } });
      await tx.swissStanding.deleteMany({ where: { stageId } });
      await tx.swissRound.deleteMany({ where: { stageId } });

      // Create SwissRound 1 (LIVE)
      const swissRound1 = await tx.swissRound.create({
        data: {
          stageId,
          roundNumber: 1,
          status: SwissRoundStatus.LIVE as any,
        },
      });

      // Create pending SwissRound records for rounds 2..swissRounds
      for (let r = 2; r <= swissRounds; r++) {
        await tx.swissRound.create({
          data: {
            stageId,
            roundNumber: r,
            status: SwissRoundStatus.PENDING as any,
          },
        });
      }

      // Create Bracket record
      const createdBracket = await tx.bracket.create({
        data: {
          tournamentId,
          stageId,
          status: BracketStatus.GENERATED,
          totalRounds: swissRounds,
        },
      });

      // Prepare Round 1 matches
      const effectiveMatchFormat = effectiveRuleSet?.matchFormat ?? tournament.ruleSet?.matchFormat ?? null;
      const matchesToCreate: any[] = [];
      const pairingsToCreate: any[] = [];

      for (let i = 0; i < halfSize; i++) {
        const p1 = topHalf[i];
        const p2 = bottomHalf[i];
        const matchId = randomUUID();

        matchesToCreate.push({
          id: matchId,
          bracketId: createdBracket.id,
          stageId,
          matchFormat: effectiveMatchFormat,
          swissRoundId: swissRound1.id,
          round: 1,
          matchNumber: i + 1,
          bracketSide: BracketSide.WINNERS,
          playerOneRegistrationId: p1.id,
          playerTwoRegistrationId: p2.id,
          seedOne: p1.seed ?? (i + 1),
          seedTwo: p2.seed ?? (halfSize + i + 1),
          status: MatchStatus.READY,
          isBye: false,
          playerOneScore: 0,
          playerTwoScore: 0,
        });

        pairingsToCreate.push({
          stageId,
          playerOneId: p1.id,
          playerTwoId: p2.id,
          roundNumber: 1,
          winnerId: null,
          isBye: false,
        });
      }

      // If odd participant count, add BYE match
      if (byeParticipant) {
        const byeMatchId = randomUUID();
        matchesToCreate.push({
          id: byeMatchId,
          bracketId: createdBracket.id,
          stageId,
          matchFormat: effectiveMatchFormat,
          swissRoundId: swissRound1.id,
          round: 1,
          matchNumber: halfSize + 1,
          bracketSide: BracketSide.WINNERS,
          playerOneRegistrationId: byeParticipant.id,
          playerTwoRegistrationId: null,
          seedOne: byeParticipant.seed ?? null,
          seedTwo: null,
          winnerRegistrationId: byeParticipant.id,
          status: MatchStatus.COMPLETED,
          isBye: true,
          playerOneScore: 1,
          playerTwoScore: 0,
        });

        pairingsToCreate.push({
          stageId,
          playerOneId: byeParticipant.id,
          playerTwoId: null,
          roundNumber: 1,
          winnerId: byeParticipant.id,
          isBye: true,
          standingsProcessedAt: new Date(),
        });
      }

      // Insert all matches
      await tx.bracketMatch.createMany({
        data: matchesToCreate,
      });

      // Insert pairings
      for (const pairing of pairingsToCreate) {
        await tx.pairingHistory.create({
          data: pairing,
        });
      }

      // Initialize SwissStandings for all participants
      const byePoints = effectiveRuleSet?.swissByePoints ?? 1.0;
      for (const p of participants) {
        const isBye = byeParticipant && p.id === byeParticipant.id;
        await tx.swissStanding.create({
          data: {
            stageId,
            registrationId: p.id,
            wins: isBye ? 1 : 0,
            losses: 0,
            draws: 0,
            points: isBye ? byePoints : 0.0,
            currentRank: 1,
            scoreGroup: isBye ? byePoints : 0.0,
          },
        });
      }

      // Return created bracket with matches
      return tx.bracket.findUnique({
        where: { id: createdBracket.id },
        include: {
          matches: {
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
            },
          },
        },
      });
    });
  }

  /**
   * Generates a Round Robin stage bracket.
   */
  private async generateRoundRobinStage(
    tournament: any,
    participants: any[],
    stage1Config: any,
    stage1DbRecord: any
  ) {
    const tournamentId = tournament.id;
    const playerList = [...participants];
    if (playerList.length % 2 !== 0) {
      playerList.push(null);
    }
    const n = playerList.length;
    const effectiveRuleSet = stage1DbRecord?.ruleSet ?? tournament.ruleSet;
    const isDouble = effectiveRuleSet?.roundRobinType === 'DOUBLE';
    const baseRounds = n - 1;
    const numRounds = isDouble ? baseRounds * 2 : baseRounds;
    const matchesPerRound = n / 2;

    return this.prisma.$transaction(async (tx) => {
      const effectiveMatchFormat = effectiveRuleSet?.matchFormat ?? tournament.ruleSet?.matchFormat ?? null;
      let stageId: string;
      if (stage1DbRecord?.id) {
        stageId = stage1DbRecord.id;
        await tx.tournamentStage.update({
          where: { id: stageId },
          data: { status: TournamentStatus.LIVE },
        });
      } else {
        const createdStage = await tx.tournamentStage.create({
          data: {
            tournamentId,
            name: stage1Config?.name || 'Round Robin Stage',
            order: 1,
            format: TournamentFormat.ROUND_ROBIN as any,
            status: TournamentStatus.LIVE,
            configStatus: 'CONFIGURED' as any,
          },
        });
        stageId = createdStage.id;
      }

      await tx.roundRobinStanding.deleteMany({ where: { stageId } });
      await tx.roundRobinRound.deleteMany({ where: { stageId } });

      const createdBracket = await tx.bracket.create({
        data: {
          tournamentId,
          stageId,
          status: BracketStatus.GENERATED,
          totalRounds: numRounds,
        },
      });

      const matchesToCreate: any[] = [];
      const firstHalfMatches: any[] = [];
      const createdRounds: any[] = [];
      const currentList = [...playerList];

      for (let r = 1; r <= numRounds; r++) {
        const rrRound = await tx.roundRobinRound.create({
          data: {
            stageId,
            roundNumber: r,
            status: (r === 1 ? 'LIVE' : 'PENDING') as any,
          },
        });
        createdRounds.push(rrRound);
      }

      for (let r = 1; r <= baseRounds; r++) {
        const rrRound = createdRounds[r - 1];

        for (let i = 0; i < matchesPerRound; i++) {
          const p1 = currentList[i];
          const p2 = currentList[n - 1 - i];

          if (!p1 && !p2) continue;

          if (!p1 && p2) {
            const m = {
              id: randomUUID(),
              bracketId: createdBracket.id,
              stageId,
              matchFormat: effectiveMatchFormat,
              roundRobinRoundId: rrRound.id,
              round: r,
              matchNumber: i + 1,
              bracketSide: BracketSide.WINNERS,
              playerOneRegistrationId: p2.id,
              playerTwoRegistrationId: null,
              seedOne: p2.stageParticipantSeed ?? p2.seed ?? null,
              seedTwo: null,
              winnerRegistrationId: p2.id,
              status: MatchStatus.COMPLETED,
              isBye: true,
              playerOneScore: 1,
              playerTwoScore: 0,
            };
            matchesToCreate.push(m);
            firstHalfMatches.push(m);
          } else if (p1 && !p2) {
            const m = {
              id: randomUUID(),
              bracketId: createdBracket.id,
              stageId,
              matchFormat: effectiveMatchFormat,
              roundRobinRoundId: rrRound.id,
              round: r,
              matchNumber: i + 1,
              bracketSide: BracketSide.WINNERS,
              playerOneRegistrationId: p1.id,
              playerTwoRegistrationId: null,
              seedOne: p1.stageParticipantSeed ?? p1.seed ?? null,
              seedTwo: null,
              winnerRegistrationId: p1.id,
              status: MatchStatus.COMPLETED,
              isBye: true,
              playerOneScore: 1,
              playerTwoScore: 0,
            };
            matchesToCreate.push(m);
            firstHalfMatches.push(m);
          } else if (p1 && p2) {
            const m = {
              id: randomUUID(),
              bracketId: createdBracket.id,
              stageId,
              matchFormat: effectiveMatchFormat,
              roundRobinRoundId: rrRound.id,
              round: r,
              matchNumber: i + 1,
              bracketSide: BracketSide.WINNERS,
              playerOneRegistrationId: p1.id,
              playerTwoRegistrationId: p2.id,
              seedOne: p1.stageParticipantSeed ?? p1.seed ?? null,
              seedTwo: p2.stageParticipantSeed ?? p2.seed ?? null,
              status: r === 1 ? MatchStatus.READY : MatchStatus.PENDING,
              isBye: false,
              playerOneScore: 0,
              playerTwoScore: 0,
            };
            matchesToCreate.push(m);
            firstHalfMatches.push(m);
          }
        }

        // Berger rotation
        const fixed = currentList[0];
        const rest = currentList.slice(1);
        const last = rest.pop();
        if (last !== undefined) rest.unshift(last);
        currentList.splice(0, currentList.length, fixed, ...rest);
      }

      if (isDouble) {
        for (let r = 1; r <= baseRounds; r++) {
          const doubleRoundNum = baseRounds + r;
          const rrRound = createdRounds[doubleRoundNum - 1];
          const sourceRoundMatches = firstHalfMatches.filter((m) => m.round === r);

          for (const fhm of sourceRoundMatches) {
            if (fhm.isBye) {
              matchesToCreate.push({
                id: randomUUID(),
                bracketId: createdBracket.id,
                stageId,
                matchFormat: effectiveMatchFormat,
                roundRobinRoundId: rrRound.id,
                round: doubleRoundNum,
                matchNumber: fhm.matchNumber,
                bracketSide: BracketSide.WINNERS,
                playerOneRegistrationId: fhm.playerOneRegistrationId,
                playerTwoRegistrationId: null,
                seedOne: fhm.seedOne ?? null,
                seedTwo: null,
                winnerRegistrationId: fhm.playerOneRegistrationId,
                status: MatchStatus.COMPLETED,
                isBye: true,
                playerOneScore: 1,
                playerTwoScore: 0,
              });
            } else {
              matchesToCreate.push({
                id: randomUUID(),
                bracketId: createdBracket.id,
                stageId,
                matchFormat: effectiveMatchFormat,
                roundRobinRoundId: rrRound.id,
                round: doubleRoundNum,
                matchNumber: fhm.matchNumber,
                bracketSide: BracketSide.WINNERS,
                playerOneRegistrationId: fhm.playerTwoRegistrationId,
                playerTwoRegistrationId: fhm.playerOneRegistrationId,
                seedOne: fhm.seedTwo ?? null,
                seedTwo: fhm.seedOne ?? null,
                status: MatchStatus.PENDING,
                isBye: false,
                playerOneScore: 0,
                playerTwoScore: 0,
              });
            }
          }
        }
      }

      await tx.bracketMatch.createMany({
        data: matchesToCreate,
      });

      for (const p of participants) {
        await tx.roundRobinStanding.create({
          data: {
            stageId,
            registrationId: p.id,
            gamesPlayed: 0,
            wins: 0,
            losses: 0,
            draws: 0,
            points: 0,
            currentRank: 1,
          },
        });
      }

      return tx.bracket.findUnique({
        where: { id: createdBracket.id },
        include: {
          matches: {
            orderBy: [
              { round: 'asc' },
              { matchNumber: 'asc' },
            ],
            include: {
              playerOneRegistration: { include: { playerProfile: true } },
              playerTwoRegistration: { include: { playerProfile: true } },
              winnerRegistration: { include: { playerProfile: true } },
            },
          },
        },
      });
    });
  }

  /**
   * Generates a Single Elimination bracket.
   */
  private async generateSingleElimination(
    tournament: any,
    participants: any[],
    targetStageId?: string | null,
    effectiveRuleSet?: any,
  ) {
    const P = participants.length;
    const tournamentId = tournament.id;
    const activeRuleSet = effectiveRuleSet ?? tournament.ruleSet;

    // 10. Calculate next power of 2: M
    let M = 2;
    let R = 1; // total rounds
    while (M < P) {
      M *= 2;
      R += 1;
    }

    // 11. Determine which of the M seed positions are active and map participants to them
    const byePlacement = activeRuleSet?.byePlacement || ByePlacement.BOTTOM_SEED;
    let activeSeeds: number[] = [];
    const numByes = M - P;

    if (byePlacement === ByePlacement.BOTTOM_SEED) {
      // BYEs go to bottom seeds (highest seed numbers are active, lowest seed numbers get BYE)
      // active seeds are from (numByes + 1) to M
      for (let s = numByes + 1; s <= M; s++) {
        activeSeeds.push(s);
      }
    } else if (byePlacement === ByePlacement.RANDOM) {
      // Randomly choose P seeds out of M
      const allSeeds = Array.from({ length: M }, (_, i) => i + 1);
      for (let i = allSeeds.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [allSeeds[i], allSeeds[j]] = [allSeeds[j], allSeeds[i]];
      }
      activeSeeds = allSeeds.slice(0, P).sort((a, b) => a - b);
    } else {
      // Default / TOP_SEED: BYEs go to top seeds (meaning opponents of top seeds are BYEs, i.e., lowest seeds are BYE)
      // Active seeds are 1 to P
      for (let s = 1; s <= P; s++) {
        activeSeeds.push(s);
      }
    }

    const seedToParticipantMap = new Map<number, string>();
    for (let i = 0; i < P; i++) {
      seedToParticipantMap.set(activeSeeds[i], participants[i].id);
    }

    // 12. Helper to get the standard seeding order for size M
    const slotSeeds = this.getStandardSeedOrder(M);

    // 13. Pre-build match structures for all rounds to establish links
    // rounds are 1-indexed: 1 to R
    const matchesMap = new Map<string, any>(); // key: `${round}-${matchNumber}`

    for (let r = 1; r <= R; r++) {
      const numMatchesInRound = Math.pow(2, R - r);
      for (let m = 1; m <= numMatchesInRound; m++) {
        const matchId = randomUUID();
        const pendingMatch = {
          id: matchId,
          round: r,
          matchNumber: m,
          playerOneRegistrationId: null as string | null,
          playerTwoRegistrationId: null as string | null,
          seedOne: null as number | null,
          seedTwo: null as number | null,
          isBye: false,
          status: MatchStatus.PENDING,
          nextMatchId: null as string | null,
          nextMatchSlot: null as NextMatchSlot | null,
        };
        matchesMap.set(`${r}-${m}`, pendingMatch);
      }
    }

    // 14. Set up nextMatch links between rounds (r to r+1)
    for (let r = 1; r < R; r++) {
      const numMatchesInRound = Math.pow(2, R - r);
      for (let m = 1; m <= numMatchesInRound; m++) {
        const currentMatch = matchesMap.get(`${r}-${m}`);
        const nextMatchNumber = Math.ceil(m / 2);
        const nextMatchSlot = (m % 2 === 1) ? NextMatchSlot.PLAYER_ONE : NextMatchSlot.PLAYER_TWO;
        const nextMatch = matchesMap.get(`${r + 1}-${nextMatchNumber}`);

        if (currentMatch && nextMatch) {
          currentMatch.nextMatchId = nextMatch.id;
          currentMatch.nextMatchSlot = nextMatchSlot;
        }
      }
    }

    // 15. Populate Round 1 matches with seeded participants and BYEs
    const numRound1Matches = M / 2;
    for (let m = 1; m <= numRound1Matches; m++) {
      const currentMatch = matchesMap.get(`1-${m}`);
      if (currentMatch) {
        const p1Seed = slotSeeds[2 * (m - 1)];
        const p2Seed = slotSeeds[2 * (m - 1) + 1];

        const p1Id = seedToParticipantMap.get(p1Seed) || null;
        const p2Id = seedToParticipantMap.get(p2Seed) || null;

        currentMatch.playerOneRegistrationId = p1Id;
        currentMatch.playerTwoRegistrationId = p2Id;
        currentMatch.seedOne = p1Seed;
        currentMatch.seedTwo = p2Seed;

        if (p1Id && p2Id) {
          currentMatch.isBye = false;
          currentMatch.status = MatchStatus.READY;
        } else {
          // One of the players is null, so this is a BYE match
          currentMatch.isBye = true;
          currentMatch.status = MatchStatus.BYE;
        }
      }
    }

    // 15.5 Automatically complete BYE matches and propagate the non-BYE participant
    // Run this iteratively through rounds 1 to R to handle automatic progression of BYE matches
    for (let r = 1; r <= R; r++) {
      const numMatchesInRound = Math.pow(2, R - r);
      for (let m = 1; m <= numMatchesInRound; m++) {
        const currentMatch = matchesMap.get(`${r}-${m}`);
        if (!currentMatch) continue;

        if (currentMatch.isBye) {
          // Determine non-BYE participant
          const winnerId = currentMatch.playerOneRegistrationId || currentMatch.playerTwoRegistrationId;
          currentMatch.winnerRegistrationId = winnerId;
          currentMatch.completedAt = new Date();

          // Propagate to next match
          if (currentMatch.nextMatchId) {
            const nextMatchNumber = Math.ceil(m / 2);
            const nextMatch = matchesMap.get(`${r + 1}-${nextMatchNumber}`);
            if (nextMatch) {
              if (currentMatch.nextMatchSlot === NextMatchSlot.PLAYER_ONE) {
                nextMatch.playerOneRegistrationId = winnerId;
              } else if (currentMatch.nextMatchSlot === NextMatchSlot.PLAYER_TWO) {
                nextMatch.playerTwoRegistrationId = winnerId;
              }
            }
          }
        } else {
          // Non-BYE match: check if both players are populated
          if (currentMatch.playerOneRegistrationId && currentMatch.playerTwoRegistrationId) {
            currentMatch.status = MatchStatus.READY;
          } else {
            currentMatch.status = MatchStatus.PENDING;
          }
        }
      }
    }

    // 16. Run Prisma Transaction to write Bracket and BracketMatches to database
    const stageMatchFormat = activeRuleSet?.matchFormat ?? tournament.ruleSet?.matchFormat ?? null;
    const hasMultipleStages = Array.isArray(tournament?.stages) && tournament.stages.length > 1;
    return this.prisma.$transaction(async (tx) => {
      // Double check again inside transaction that bracket wasn't created in parallel
      const checkBracket = targetStageId
        ? await tx.bracket.findFirst({
            where: hasMultipleStages
              ? { stageId: targetStageId }
              : { OR: [{ stageId: targetStageId }, { tournamentId, stageId: null }] },
          })
        : await tx.bracket.findFirst({
            where: { tournamentId },
            orderBy: { createdAt: 'asc' },
          });
      let createdBracket: any = checkBracket;
      if (checkBracket) {
        const existingElimMatches = await tx.bracketMatch.findMany({
          where: { bracketId: checkBracket.id, groupId: null },
        });
        if (existingElimMatches.length > 0) {
          throw new ConflictException('A bracket already exists for this tournament.');
        }
        await tx.bracket.update({
          where: { id: checkBracket.id },
          data: {
            stageId: targetStageId ?? checkBracket.stageId ?? null,
            status: BracketStatus.GENERATED,
            totalRounds: Math.max(checkBracket.totalRounds || 0, R),
          },
        });
      } else {
        // Create the bracket
        createdBracket = await tx.bracket.create({
          data: {
            tournamentId,
            stageId: targetStageId ?? null,
            status: BracketStatus.GENERATED,
            totalRounds: R,
          },
        });
      }

      // Insert all matches
      const allMatchesData = Array.from(matchesMap.values()).map((match) => ({
        id: match.id,
        bracketId: createdBracket.id,
        stageId: targetStageId ?? null,
        matchFormat: stageMatchFormat,
        round: match.round,
        matchNumber: match.matchNumber,
        playerOneRegistrationId: match.playerOneRegistrationId,
        playerTwoRegistrationId: match.playerTwoRegistrationId,
        seedOne: match.seedOne,
        seedTwo: match.seedTwo,
        winnerRegistrationId: match.winnerRegistrationId || null,
        completedAt: match.completedAt || null,
        nextMatchId: match.nextMatchId,
        nextMatchSlot: match.nextMatchSlot,
        status: match.status,
        isBye: match.isBye,
      }));

      await tx.bracketMatch.createMany({
        data: allMatchesData,
      });

      return tx.bracket.findUnique({
        where: { id: createdBracket.id },
        include: {
          matches: {
            orderBy: [
              { round: 'asc' },
              { matchNumber: 'asc' },
            ],
          },
        },
      });
    });
  }

  /**
   * Generates a Double Elimination bracket with Winners, Losers, and Grand Final structures.
   */
  private async generateDoubleElimination(
    tournament: any,
    participants: any[],
    targetStageId?: string | null,
    effectiveRuleSet?: any,
  ) {
    const P = participants.length;
    const tournamentId = tournament.id;
    const activeRuleSet = effectiveRuleSet ?? tournament.ruleSet;

    // 1. Calculate next power of 2: M
    let M = 2;
    let W = 1; // total rounds of winners bracket
    while (M < P) {
      M *= 2;
      W += 1;
    }

    // Double Elimination requires at least M=4
    if (M < 4) {
      M = 4;
      W = 2;
    }

    // 2. Determine which of the M seed positions are active and map participants to them
    const byePlacement = activeRuleSet?.byePlacement || tournament.ruleSet?.byePlacement || ByePlacement.BOTTOM_SEED;
    let activeSeeds: number[] = [];
    const numByes = M - P;

    if (byePlacement === ByePlacement.BOTTOM_SEED) {
      for (let s = numByes + 1; s <= M; s++) {
        activeSeeds.push(s);
      }
    } else if (byePlacement === ByePlacement.RANDOM) {
      const allSeeds = Array.from({ length: M }, (_, i) => i + 1);
      for (let i = allSeeds.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [allSeeds[i], allSeeds[j]] = [allSeeds[j], allSeeds[i]];
      }
      activeSeeds = allSeeds.slice(0, P).sort((a, b) => a - b);
    } else {
      for (let s = 1; s <= P; s++) {
        activeSeeds.push(s);
      }
    }

    const seedToParticipantMap = new Map<number, string>();
    for (let i = 0; i < P; i++) {
      seedToParticipantMap.set(activeSeeds[i], participants[i].id);
    }

    const slotSeeds = this.getStandardSeedOrder(M);

    // 3. Pre-build all match structures
    const allMatches = new Map<string, any>(); // key: `${bracketSide}-${round}-${matchNumber}`

    // A. Winners Bracket Matches
    for (let r = 1; r <= W; r++) {
      const numMatchesInRound = Math.pow(2, W - r);
      for (let m = 1; m <= numMatchesInRound; m++) {
        const matchId = randomUUID();
        const pendingMatch = {
          id: matchId,
          round: r,
          matchNumber: m,
          bracketSide: BracketSide.WINNERS,
          playerOneRegistrationId: null as string | null,
          playerTwoRegistrationId: null as string | null,
          seedOne: null as number | null,
          seedTwo: null as number | null,
          isBye: false,
          status: MatchStatus.PENDING,
          nextMatchId: null as string | null,
          nextMatchSlot: null as NextMatchSlot | null,
          loserNextMatchId: null as string | null,
          loserNextMatchSlot: null as NextMatchSlot | null,
          winnerRegistrationId: null as string | null,
          completedAt: null as Date | null,
        };
        allMatches.set(`${BracketSide.WINNERS}-${r}-${m}`, pendingMatch);
      }
    }

    // B. Losers Bracket Matches
    const totalLosersRounds = 2 * W - 2;
    for (let r = 1; r <= totalLosersRounds; r++) {
      const k = Math.floor((r + 1) / 2);
      const numMatchesInRound = M / Math.pow(2, k + 1);
      for (let m = 1; m <= numMatchesInRound; m++) {
        const matchId = randomUUID();
        const pendingMatch = {
          id: matchId,
          round: r,
          matchNumber: m,
          bracketSide: BracketSide.LOSERS,
          playerOneRegistrationId: null as string | null,
          playerTwoRegistrationId: null as string | null,
          seedOne: null as number | null,
          seedTwo: null as number | null,
          isBye: false,
          status: MatchStatus.PENDING,
          nextMatchId: null as string | null,
          nextMatchSlot: null as NextMatchSlot | null,
          loserNextMatchId: null as string | null,
          loserNextMatchSlot: null as NextMatchSlot | null,
          winnerRegistrationId: null as string | null,
          completedAt: null as Date | null,
        };
        allMatches.set(`${BracketSide.LOSERS}-${r}-${m}`, pendingMatch);
      }
    }

    // C. Grand Final Match
    const gfMatchId = randomUUID();
    const grandFinalMatch = {
      id: gfMatchId,
      round: W + 1,
      matchNumber: 1,
      bracketSide: BracketSide.GRAND_FINAL,
      playerOneRegistrationId: null as string | null,
      playerTwoRegistrationId: null as string | null,
      seedOne: null as number | null,
      seedTwo: null as number | null,
      isBye: false,
      status: MatchStatus.PENDING,
      nextMatchId: null as string | null,
      nextMatchSlot: null as NextMatchSlot | null,
      loserNextMatchId: null as string | null,
      loserNextMatchSlot: null as NextMatchSlot | null,
      winnerRegistrationId: null as string | null,
      completedAt: null as Date | null,
    };
    allMatches.set(`${BracketSide.GRAND_FINAL}-${W + 1}-1`, grandFinalMatch);

    // 4. Establish Links

    // A. Winners Bracket Links
    for (let r = 1; r <= W; r++) {
      const numMatchesInRound = Math.pow(2, W - r);
      for (let m = 1; m <= numMatchesInRound; m++) {
        const currentMatch = allMatches.get(`${BracketSide.WINNERS}-${r}-${m}`);
        if (!currentMatch) continue;

        // Winner Link
        if (r < W) {
          const nextMatchNumber = Math.ceil(m / 2);
          const nextMatchSlot = (m % 2 === 1) ? NextMatchSlot.PLAYER_ONE : NextMatchSlot.PLAYER_TWO;
          const nextMatch = allMatches.get(`${BracketSide.WINNERS}-${r + 1}-${nextMatchNumber}`);
          if (nextMatch) {
            currentMatch.nextMatchId = nextMatch.id;
            currentMatch.nextMatchSlot = nextMatchSlot;
          }
        } else {
          // Final Winners match winner goes to Grand Final as PLAYER_ONE
          currentMatch.nextMatchId = grandFinalMatch.id;
          currentMatch.nextMatchSlot = NextMatchSlot.PLAYER_ONE;
        }

        // Loser Link
        if (r === 1) {
          // Round 1 losers go to Losers Round 1
          const targetMatchNumber = Math.ceil(m / 2);
          const targetMatchSlot = (m % 2 === 1) ? NextMatchSlot.PLAYER_ONE : NextMatchSlot.PLAYER_TWO;
          const targetMatch = allMatches.get(`${BracketSide.LOSERS}-1-${targetMatchNumber}`);
          if (targetMatch) {
            currentMatch.loserNextMatchId = targetMatch.id;
            currentMatch.loserNextMatchSlot = targetMatchSlot;
          }
        } else {
          // Round r > 1 losers go to Losers Round 2r - 2 Match m
          const targetRound = 2 * r - 2;
          const targetMatch = allMatches.get(`${BracketSide.LOSERS}-${targetRound}-${m}`);
          if (targetMatch) {
            currentMatch.loserNextMatchId = targetMatch.id;
            currentMatch.loserNextMatchSlot = NextMatchSlot.PLAYER_TWO;
          }
        }
      }
    }

    // B. Losers Bracket Links
    for (let r = 1; r <= totalLosersRounds; r++) {
      const k = Math.floor((r + 1) / 2);
      const numMatchesInRound = M / Math.pow(2, k + 1);
      for (let m = 1; m <= numMatchesInRound; m++) {
        const currentMatch = allMatches.get(`${BracketSide.LOSERS}-${r}-${m}`);
        if (!currentMatch) continue;

        if (r < totalLosersRounds) {
          if (r % 2 === 1) {
            // Odd round winner goes to next round same matchNumber, PLAYER_ONE
            const nextMatch = allMatches.get(`${BracketSide.LOSERS}-${r + 1}-${m}`);
            if (nextMatch) {
              currentMatch.nextMatchId = nextMatch.id;
              currentMatch.nextMatchSlot = NextMatchSlot.PLAYER_ONE;
            }
          } else {
            // Even round winner goes to next round, Match ceil(m/2), slot based on m
            const nextMatchNumber = Math.ceil(m / 2);
            const nextMatchSlot = (m % 2 === 1) ? NextMatchSlot.PLAYER_ONE : NextMatchSlot.PLAYER_TWO;
            const nextMatch = allMatches.get(`${BracketSide.LOSERS}-${r + 1}-${nextMatchNumber}`);
            if (nextMatch) {
              currentMatch.nextMatchId = nextMatch.id;
              currentMatch.nextMatchSlot = nextMatchSlot;
            }
          }
        } else {
          // Final Losers round winner goes to Grand Final as PLAYER_TWO
          currentMatch.nextMatchId = grandFinalMatch.id;
          currentMatch.nextMatchSlot = NextMatchSlot.PLAYER_TWO;
        }
      }
    }

    // 5. Populate Winners Round 1 matches with seeded participants and BYEs
    const numRound1Matches = M / 2;
    for (let m = 1; m <= numRound1Matches; m++) {
      const currentMatch = allMatches.get(`${BracketSide.WINNERS}-1-${m}`);
      if (currentMatch) {
        const p1Seed = slotSeeds[2 * (m - 1)];
        const p2Seed = slotSeeds[2 * (m - 1) + 1];

        const p1Id = seedToParticipantMap.get(p1Seed) || null;
        const p2Id = seedToParticipantMap.get(p2Seed) || null;

        currentMatch.playerOneRegistrationId = p1Id;
        currentMatch.playerTwoRegistrationId = p2Id;
        currentMatch.seedOne = p1Seed;
        currentMatch.seedTwo = p2Seed;

        if (p1Id && p2Id) {
          currentMatch.isBye = false;
          currentMatch.status = MatchStatus.READY;
        } else {
          currentMatch.isBye = true;
          currentMatch.status = MatchStatus.BYE;
        }
      }
    }

    // 6. Set up Incoming Sources Map for Iterative Resolution
    const incomingSources = new Map<string, Array<{ matchId: string, type: 'winner' | 'loser', slot: NextMatchSlot }>>();
    for (const m of allMatches.values()) {
      if (m.nextMatchId) {
        if (!incomingSources.has(m.nextMatchId)) {
          incomingSources.set(m.nextMatchId, []);
        }
        incomingSources.get(m.nextMatchId)!.push({
          matchId: m.id,
          type: 'winner',
          slot: m.nextMatchSlot || NextMatchSlot.PLAYER_ONE,
        });
      }
      if (m.loserNextMatchId) {
        if (!incomingSources.has(m.loserNextMatchId)) {
          incomingSources.set(m.loserNextMatchId, []);
        }
        incomingSources.get(m.loserNextMatchId)!.push({
          matchId: m.id,
          type: 'loser',
          slot: m.loserNextMatchSlot || NextMatchSlot.PLAYER_ONE,
        });
      }
    }

    // 7. Iterative BYE Resolution Engine
    const resolved = new Set<string>();
    let progress = true;

    while (progress) {
      progress = false;

      for (const m of allMatches.values()) {
        if (resolved.has(m.id)) continue;

        const sources = incomingSources.get(m.id) || [];
        // A match is ready for evaluation if it is a Winners Round 1 match, OR all its incoming sources are resolved
        const isRound1Winners = m.bracketSide === BracketSide.WINNERS && m.round === 1;
        const allSourcesResolved = isRound1Winners || (sources.length > 0 && sources.every(src => {
          const srcMatch = allMatches.get(src.matchId);
          return srcMatch && (srcMatch.status === MatchStatus.COMPLETED || srcMatch.status === MatchStatus.BYE);
        }));

        if (allSourcesResolved) {
          // Update player slots from resolved sources
          if (!isRound1Winners) {
            for (const src of sources) {
              const srcMatch = allMatches.get(src.matchId)!;
              let propagatedPlayer: string | null = null;
              if (src.type === 'winner') {
                propagatedPlayer = srcMatch.winnerRegistrationId;
              } else {
                // loser of a BYE/completed match
                propagatedPlayer = null;
              }

              if (src.slot === NextMatchSlot.PLAYER_ONE) {
                m.playerOneRegistrationId = propagatedPlayer;
              } else {
                m.playerTwoRegistrationId = propagatedPlayer;
              }
            }
          }

          const p1 = m.playerOneRegistrationId;
          const p2 = m.playerTwoRegistrationId;

          if (p1 && p2) {
            m.status = MatchStatus.READY;
            resolved.add(m.id);
            progress = true;
          } else {
            m.isBye = true;
            m.status = MatchStatus.BYE;
            m.winnerRegistrationId = p1 || p2 || null;
            m.completedAt = new Date();
            resolved.add(m.id);
            progress = true;
          }
        }
      }
    }

    // 8. Run Prisma Transaction to write Bracket and BracketMatches to database
    const stageMatchFormat = activeRuleSet?.matchFormat ?? tournament.ruleSet?.matchFormat ?? null;
    const hasMultipleStages = Array.isArray(tournament?.stages) && tournament.stages.length > 1;
    return this.prisma.$transaction(async (tx) => {
      // Double check inside transaction
      const checkBracket = targetStageId
        ? await tx.bracket.findFirst({
            where: hasMultipleStages
              ? { stageId: targetStageId }
              : { OR: [{ stageId: targetStageId }, { tournamentId, stageId: null }] },
          })
        : await tx.bracket.findFirst({
            where: { tournamentId },
            orderBy: { createdAt: 'asc' },
          });
      let createdBracket: any = checkBracket;
      if (checkBracket) {
        const existingElimMatches = await tx.bracketMatch.findMany({
          where: { bracketId: checkBracket.id, groupId: null },
        });
        if (existingElimMatches.length > 0) {
          throw new ConflictException('A bracket already exists for this tournament.');
        }
        await tx.bracket.update({
          where: { id: checkBracket.id },
          data: {
            stageId: targetStageId ?? checkBracket.stageId ?? null,
            status: BracketStatus.GENERATED,
            totalRounds: Math.max(checkBracket.totalRounds || 0, 2 * W - 1),
          },
        });
      } else {
        // Create the bracket
        createdBracket = await tx.bracket.create({
          data: {
            tournamentId,
            stageId: targetStageId ?? null,
            status: BracketStatus.GENERATED,
            totalRounds: 2 * W - 1, // Longest play path including Grand Final
          },
        });
      }

      // Insert all matches
      const allMatchesData = Array.from(allMatches.values()).map((match) => ({
        id: match.id,
        bracketId: createdBracket.id,
        stageId: targetStageId ?? null,
        matchFormat: stageMatchFormat,
        round: match.round,
        matchNumber: match.matchNumber,
        bracketSide: match.bracketSide,
        playerOneRegistrationId: match.playerOneRegistrationId,
        playerTwoRegistrationId: match.playerTwoRegistrationId,
        seedOne: match.seedOne,
        seedTwo: match.seedTwo,
        winnerRegistrationId: match.winnerRegistrationId || null,
        completedAt: match.completedAt || null,
        nextMatchId: match.nextMatchId,
        nextMatchSlot: match.nextMatchSlot,
        loserNextMatchId: match.loserNextMatchId,
        loserNextMatchSlot: match.loserNextMatchSlot,
        status: match.status,
        isBye: match.isBye,
      }));

      await tx.bracketMatch.createMany({
        data: allMatchesData,
      });

      return tx.bracket.findUnique({
        where: { id: createdBracket.id },
        include: {
          matches: {
            orderBy: [
              { round: 'asc' },
              { matchNumber: 'asc' },
            ],
          },
        },
      });
    });
  }

  /**
   * Helper to retrieve standard seed order
   */
  private getStandardSeedOrder(size: number): number[] {
    let order = [1];
    while (order.length < size) {
      const nextOrder: number[] = [];
      const currentSize = order.length * 2;
      for (const seed of order) {
        nextOrder.push(seed);
        nextOrder.push(currentSize + 1 - seed);
      }
      order = nextOrder;
    }
    return order;
  }

  private getBracketIncludeConfig() {
    return {
      stage: {
        include: { ruleSet: true },
      },
      matches: {
        orderBy: [
          { round: 'asc' as const },
          { matchNumber: 'asc' as const },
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
    };
  }

  private async enrichBracketPayload(bracket: any, tournament: any, explicitStage?: any) {
    const enriched = await this.enrichBracketWithTeams(bracket);
    const stage =
      explicitStage ||
      bracket?.stage ||
      (bracket?.stageId && Array.isArray(tournament?.stages)
        ? tournament.stages.find((s: any) => s.id === bracket.stageId)
        : null) ||
      null;
    const effectiveRuleSet = stage?.ruleSet ?? (tournament as any)?.ruleSet ?? null;
    const matchFormat = effectiveRuleSet?.matchFormat || (tournament as any)?.ruleSet?.matchFormat || 'BO1';
    const useBO5GF = this.extractUseBO5GrandFinal(tournament);
    const totalRounds = bracket?.totalRounds;
    const effectiveFormat = stage?.format ?? (tournament as any)?.format;
    const isElimination =
      effectiveFormat === TournamentFormat.SINGLE_ELIMINATION ||
      effectiveFormat === TournamentFormat.DOUBLE_ELIMINATION;

    if (enriched && Array.isArray(enriched.matches)) {
      enriched.matches.forEach((m: any) => {
        const isGF = this.isGrandFinalMatch(m, totalRounds, isElimination);
        if (isGF && useBO5GF) {
          m.matchFormat = MatchFormat.BO5;
        } else {
          m.matchFormat = m.matchFormat || matchFormat;
        }
      });
    }

    return {
      ...enriched,
      matchFormat,
      ruleSet: effectiveRuleSet,
    };
  }

  /**
   * Find Bracket by Tournament ID (optionally scoped to a specific stageId).
   * Rejects invalid/unrelated stageIds and refuses to silently pick the oldest
   * bracket when multiple stage brackets exist without stageId.
   */
  async findByTournamentId(tournamentId: string, stageId?: string) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        ruleSet: true,
        metadata: true,
        stages: {
          orderBy: { order: 'asc' },
          include: { ruleSet: true },
        },
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    const stages: any[] = Array.isArray((tournament as any).stages)
      ? (tournament as any).stages
      : this.prisma.tournamentStage?.findMany
        ? (await this.prisma.tournamentStage
            .findMany({
              where: { tournamentId },
              orderBy: { order: 'asc' },
              include: { ruleSet: true },
            })
            .catch(() => [])) || []
        : [];

    if (stageId) {
      let targetStage = stages.find((s: any) => s.id === stageId) || null;
      if (!targetStage && this.prisma.tournamentStage?.findFirst) {
        targetStage = await this.prisma.tournamentStage
          .findFirst({
            where: { id: stageId, tournamentId },
            include: { ruleSet: true },
          })
          .catch(() => null);
      }
      if (!targetStage) {
        throw new NotFoundException(
          `Stage with ID ${stageId} not found for tournament ${tournamentId}.`,
        );
      }

      const key = CacheKeys.getBracketKey(tournamentId, stageId);
      const ttl = this.configService?.get?.<number>('app.cache.ttl.bracket', 300) ?? 300;
      const fetchStageBracket = async () => {
        let bracket = await this.prisma.bracket.findFirst({
          where: { tournamentId, stageId },
          include: this.getBracketIncludeConfig(),
        });

        if (!bracket && stages.length <= 1 && targetStage.order === 1) {
          bracket = await this.prisma.bracket.findFirst({
            where: { tournamentId, stageId: null },
            include: this.getBracketIncludeConfig(),
          });
        }

        if (!bracket) {
          throw new NotFoundException(
            `Bracket for tournament ID ${tournamentId} and stage ID ${stageId} not found`,
          );
        }

        return this.enrichBracketPayload(bracket, tournament, targetStage);
      };

      return this.cacheService?.wrap ? this.cacheService.wrap(key, ttl, fetchStageBracket) : fetchStageBracket();
    }

    const allBrackets = this.prisma.bracket?.findMany
      ? await this.prisma.bracket.findMany({
          where: { tournamentId },
          orderBy: { createdAt: 'asc' },
          include: this.getBracketIncludeConfig(),
        })
      : [];

    if (allBrackets.length > 1) {
      throw new BadRequestException(
        'Tournament has multiple stage brackets; specify stageId or use the all-brackets endpoint.',
      );
    }

    const key = CacheKeys.getBracketKey(tournamentId);
    const ttl = this.configService?.get?.<number>('app.cache.ttl.bracket', 300) ?? 300;
    const fetchSingleBracket = async () => {
      const bracket =
        allBrackets[0] ||
        (!this.prisma.bracket?.findMany
          ? await this.prisma.bracket.findFirst({
              where: { tournamentId },
              orderBy: { createdAt: 'asc' },
              include: this.getBracketIncludeConfig(),
            })
          : null);

      if (!bracket) {
        throw new NotFoundException(`Bracket for tournament ID ${tournamentId} not found`);
      }

      return this.enrichBracketPayload(bracket, tournament);
    };

    return this.cacheService?.wrap ? this.cacheService.wrap(key, ttl, fetchSingleBracket) : fetchSingleBracket();
  }

  /**
   * Retrieve all stage brackets for a tournament ordered by stage order then creation time.
   */
  async findAllByTournamentId(tournamentId: string) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        ruleSet: true,
        metadata: true,
        stages: {
          orderBy: { order: 'asc' },
          include: { ruleSet: true },
        },
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    const key = CacheKeys.getBracketsListKey(tournamentId);
    const ttl = this.configService?.get?.<number>('app.cache.ttl.bracket', 300) ?? 300;
    const fetchAll = async () => {
      const brackets = await this.prisma.bracket.findMany({
        where: { tournamentId },
        orderBy: { createdAt: 'asc' },
        include: this.getBracketIncludeConfig(),
      });

      const stageOrderMap = new Map<string, number>();
      for (const s of (tournament as any).stages || []) {
        stageOrderMap.set(s.id, s.order ?? 0);
      }

      const sorted = [...brackets].sort((a: any, b: any) => {
        const orderA = a.stageId && stageOrderMap.has(a.stageId) ? stageOrderMap.get(a.stageId)! : Number.MAX_SAFE_INTEGER;
        const orderB = b.stageId && stageOrderMap.has(b.stageId) ? stageOrderMap.get(b.stageId)! : Number.MAX_SAFE_INTEGER;
        if (orderA !== orderB) return orderA - orderB;
        return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
      });

      return Promise.all(sorted.map((b: any) => this.enrichBracketPayload(b, tournament)));
    };

    return this.cacheService?.wrap ? this.cacheService.wrap(key, ttl, fetchAll) : fetchAll();
  }

  /**
   * Enriches bracket registrations with team data in a single batched query.
   */
  private async enrichBracketWithTeams(bracket: any) {
    if (!bracket || !bracket.matches || bracket.matches.length === 0) {
      return bracket;
    }

    const teamIdSet = new Set<string>();

    for (const match of bracket.matches) {
      if (match.playerOneRegistration?.teamId) {
        teamIdSet.add(match.playerOneRegistration.teamId);
      }
      if (match.playerTwoRegistration?.teamId) {
        teamIdSet.add(match.playerTwoRegistration.teamId);
      }
      if (match.winnerRegistration?.teamId) {
        teamIdSet.add(match.winnerRegistration.teamId);
      }
    }

    const teamIds = Array.from(teamIdSet);

    if (teamIds.length === 0) {
      return bracket;
    }

    const teams = await this.prisma.team.findMany({
      where: {
        id: { in: teamIds },
      },
      select: {
        id: true,
        name: true,
        tag: true,
        logo: true,
      },
    });

    const teamMap = new Map<string, { id: string; name: string; tag: string; logo: string | null }>();
    for (const team of teams) {
      teamMap.set(team.id, team);
    }

    const enrichRegistration = (registration: any) => {
      if (!registration) {
        return registration;
      }

      if (registration.teamId && teamMap.has(registration.teamId)) {
        const team = teamMap.get(registration.teamId)!;
        return {
          ...registration,
          team: {
            id: team.id,
            name: team.name,
            tag: team.tag,
            logo: team.logo,
          },
        };
      }

      return registration;
    };

    const enrichedMatches = bracket.matches.map((match: any) => ({
      ...match,
      playerOneRegistration: enrichRegistration(match.playerOneRegistration),
      playerTwoRegistration: enrichRegistration(match.playerTwoRegistration),
      winnerRegistration: enrichRegistration(match.winnerRegistration),
    }));

    return {
      ...bracket,
      matches: enrichedMatches,
    };
  }

  /**
   * Find Bracket by Direct ID.
   */
  async findOne(bracketId: string) {
    const bracket = await this.prisma.bracket.findUnique({
      where: { id: bracketId },
      include: {
        matches: {
          orderBy: [
            { round: 'asc' },
            { matchNumber: 'asc' },
          ],
        },
      },
    });

    if (!bracket) {
      throw new NotFoundException(`Bracket with ID ${bracketId} not found`);
    }

    return bracket;
  }

  /**
   * Delete Bracket for a Tournament or for a specific Stage.
   * When stageId is specified, deletes only that stage's bracket, matches, groups,
   * rounds, standings, and pairing histories atomically while leaving all other stages intact.
   */
  async delete(tournamentId: string, userId: string, stageId?: string) {
    // Verify tournament and organizer privileges
    const tournament = await this.getTournamentAndVerifyOrganizer(tournamentId, userId);

    const runTx = async <T>(fn: (tx: any) => Promise<T>): Promise<T> => {
      if (typeof this.prisma.$transaction === 'function') {
        return this.prisma.$transaction(fn);
      }
      return fn(this.prisma);
    };

    if (stageId) {
      let targetStage = tournament.stages?.find((s: any) => s.id === stageId) || null;
      if (!targetStage && this.prisma.tournamentStage?.findFirst) {
        targetStage = await this.prisma.tournamentStage
          .findFirst({
            where: { id: stageId, tournamentId },
            include: { bracket: true, ruleSet: true },
          })
          .catch(() => null);
      }
      if (!targetStage) {
        throw new NotFoundException(
          `Stage with ID ${stageId} not found for tournament ${tournamentId}.`,
        );
      }

      await runTx(async (tx) => {
        let stageBracket = await tx.bracket.findFirst({
          where: { tournamentId, stageId },
        });
        if (!stageBracket && (!tournament.stages || tournament.stages.length <= 1) && targetStage.order === 1) {
          stageBracket = await tx.bracket.findFirst({
            where: { tournamentId, stageId: null },
          });
        }

        const stageGroups = tx.tournamentGroup?.findMany
          ? await tx.tournamentGroup.findMany({
              where: { tournamentId, stageId },
              select: { id: true },
            })
          : [];
        const stageGroupIds = stageGroups.map((g: any) => g.id);

        const swissRounds = tx.swissRound?.findMany
          ? await tx.swissRound.findMany({
              where: { stageId },
              select: { id: true },
            })
          : [];
        const swissRoundIds = swissRounds.map((r: any) => r.id);

        const rrRounds = tx.roundRobinRound?.findMany
          ? await tx.roundRobinRound.findMany({
              where: { stageId },
              select: { id: true },
            })
          : [];
        const rrRoundIds = rrRounds.map((r: any) => r.id);

        const matchWhereOr: any[] = [{ stageId }];
        if (stageBracket?.id) matchWhereOr.push({ bracketId: stageBracket.id });
        if (swissRoundIds.length > 0) matchWhereOr.push({ swissRoundId: { in: swissRoundIds } });
        if (rrRoundIds.length > 0) matchWhereOr.push({ roundRobinRoundId: { in: rrRoundIds } });
        if (stageGroupIds.length > 0) matchWhereOr.push({ groupId: { in: stageGroupIds } });

        const stageMatches = tx.bracketMatch?.findMany
          ? await tx.bracketMatch.findMany({
              where: { OR: matchWhereOr },
              select: { id: true },
            })
          : [];
        const matchIds = stageMatches.map((m: any) => m.id);

        if (
          !stageBracket &&
          stageGroupIds.length === 0 &&
          swissRoundIds.length === 0 &&
          rrRoundIds.length === 0 &&
          matchIds.length === 0
        ) {
          throw new NotFoundException(
            `No bracket found for tournament ID ${tournamentId} and stage ID ${stageId}`,
          );
        }

        if (matchIds.length > 0) {
          await tx.matchOfficialAssignment?.deleteMany?.({ where: { matchId: { in: matchIds } } });
          await tx.matchSchedule?.deleteMany?.({ where: { matchId: { in: matchIds } } });
          await tx.matchDispute?.deleteMany?.({ where: { matchId: { in: matchIds } } });
          await tx.matchScoreSubmission?.deleteMany?.({ where: { matchId: { in: matchIds } } });
          await tx.notification?.deleteMany?.({ where: { matchId: { in: matchIds } } });
          await tx.auditLog?.updateMany?.({
            where: { matchId: { in: matchIds } },
            data: { matchId: null },
          });
          await tx.bracketMatch?.deleteMany?.({ where: { id: { in: matchIds } } });
        }

        await tx.pairingHistory?.deleteMany?.({ where: { stageId } });
        await tx.swissStanding?.deleteMany?.({ where: { stageId } });
        await tx.swissRound?.deleteMany?.({ where: { stageId } });
        await tx.roundRobinStanding?.deleteMany?.({ where: { stageId } });
        await tx.roundRobinRound?.deleteMany?.({ where: { stageId } });

        if (stageGroupIds.length > 0) {
          await tx.groupParticipant?.deleteMany?.({ where: { groupId: { in: stageGroupIds } } });
          await tx.tournamentGroup?.deleteMany?.({ where: { tournamentId, stageId } });
        }

        if (stageBracket?.id) {
          await tx.bracket?.deleteMany?.({ where: { id: stageBracket.id } });
        }

        await tx.tournamentStage?.updateMany?.({
          where: { id: stageId, tournamentId },
          data: { status: TournamentStatus.DRAFT },
        });
      });

      if (this.cacheService) {
        if ((this.cacheService as any).invalidateStage) {
          await (this.cacheService as any).invalidateStage(tournamentId, stageId).catch(() => {});
          await (this.cacheService as any).invalidateBracket?.(tournamentId, stageId)?.catch?.(() => {});
          await (this.cacheService as any).invalidateTournamentSummary?.(tournamentId, tournament.slug)?.catch?.(() => {});
        } else {
          await this.cacheService.invalidateTournament?.(tournamentId)?.catch?.(() => {});
        }
      }

      return { message: 'Stage bracket deleted successfully', stageId };
    }

    const brackets = await this.prisma.bracket.findMany({
      where: { tournamentId },
    });

    const stages = Array.isArray(tournament.stages) ? tournament.stages : [];
    if (stages.length > 1 || brackets.length > 1) {
      throw new BadRequestException(
        'Tournament has multiple stages or brackets; stageId is required to delete a stage bracket.',
      );
    }

    if (!brackets || brackets.length === 0) {
      throw new NotFoundException(`No bracket found for tournament ID ${tournamentId}`);
    }

    await runTx(async (tx) => {
      const stageIds = tournament.stages?.map((s: any) => s.id) || [];
      const bracketIds = brackets.map((b: any) => b.id);
      const groups = tx.tournamentGroup?.findMany
        ? await tx.tournamentGroup.findMany({ where: { tournamentId }, select: { id: true } })
        : [];
      const groupIds = groups.map((g: any) => g.id);

      const matchWhereOr: any[] = [{ bracketId: { in: bracketIds } }];
      if (stageIds.length > 0) matchWhereOr.push({ stageId: { in: stageIds } });
      if (groupIds.length > 0) matchWhereOr.push({ groupId: { in: groupIds } });

      const matches = tx.bracketMatch?.findMany
        ? await tx.bracketMatch.findMany({
            where: { OR: matchWhereOr },
            select: { id: true },
          })
        : [];
      const matchIds = matches.map((m: any) => m.id);

      if (matchIds.length > 0) {
        await tx.matchOfficialAssignment?.deleteMany?.({ where: { matchId: { in: matchIds } } });
        await tx.matchSchedule?.deleteMany?.({ where: { matchId: { in: matchIds } } });
        await tx.matchDispute?.deleteMany?.({ where: { matchId: { in: matchIds } } });
        await tx.matchScoreSubmission?.deleteMany?.({ where: { matchId: { in: matchIds } } });
        await tx.notification?.deleteMany?.({ where: { matchId: { in: matchIds } } });
        await tx.auditLog?.updateMany?.({
          where: { matchId: { in: matchIds } },
          data: { matchId: null },
        });
        await tx.bracketMatch?.deleteMany?.({ where: { id: { in: matchIds } } });
      }

      if (stageIds.length > 0) {
        await tx.pairingHistory?.deleteMany?.({ where: { stageId: { in: stageIds } } });
        await tx.swissStanding?.deleteMany?.({ where: { stageId: { in: stageIds } } });
        await tx.swissRound?.deleteMany?.({ where: { stageId: { in: stageIds } } });
        await tx.roundRobinStanding?.deleteMany?.({ where: { stageId: { in: stageIds } } });
        await tx.roundRobinRound?.deleteMany?.({ where: { stageId: { in: stageIds } } });
        await tx.tournamentStage?.updateMany?.({
          where: { id: { in: stageIds } },
          data: { status: TournamentStatus.DRAFT },
        });
      }

      await tx.tournamentGroup?.deleteMany?.({ where: { tournamentId } });

      await tx.bracket.deleteMany({
        where: { tournamentId },
      });
    });

    if (this.cacheService) {
      await (this.cacheService as any).invalidateTournament?.(tournamentId, tournament.slug)?.catch?.(() => {});
      if (tournament.slug) {
        await (this.cacheService as any).del?.(CacheKeys.getTournamentKey(tournament.slug))?.catch?.(() => {});
      }
    }

    return { message: 'Bracket deleted successfully' };
  }

  /**
   * Generates playoff bracket from sorted/seeded qualified participants list.
   */
  async generatePlayoffBracket(
    tournament: any,
    participants: any[],
    playoffFormat: TournamentFormat,
    targetStageId?: string,
  ) {
    let playoffStage: any = null;
    const stages: any[] = tournament?.stages || [];

    if (targetStageId) {
      playoffStage = stages.find((s: any) => s.id === targetStageId) || null;
      if (!playoffStage) {
        throw new NotFoundException(
          `Stage with ID ${targetStageId} not found for tournament ${tournament?.id}.`,
        );
      }
      if (
        playoffStage.format !== playoffFormat &&
        playoffStage.format !== TournamentFormat.SINGLE_ELIMINATION &&
        playoffStage.format !== TournamentFormat.DOUBLE_ELIMINATION
      ) {
        throw new BadRequestException(
          `Stage "${playoffStage.name}" has format ${playoffStage.format}, incompatible with playoff format ${playoffFormat}.`,
        );
      }
    } else {
      const candidatePlayoffStages = stages.filter(
        (s: any) =>
          s.order > 1 &&
          (s.format === playoffFormat ||
            s.format === TournamentFormat.SINGLE_ELIMINATION ||
            s.format === TournamentFormat.DOUBLE_ELIMINATION),
      );
      if (candidatePlayoffStages.length > 1) {
        throw new BadRequestException(
          'Tournament has multiple elimination playoff stages; stageId is required.',
        );
      }
      playoffStage = candidatePlayoffStages[0] || null;
    }

    if (playoffStage) {
      this.assertStageConfiguredForGeneration(playoffStage, tournament);
    }
    const rawRuleSet = playoffStage?.ruleSet ?? tournament.ruleSet;
    const effectiveRuleSet =
      !playoffStage && rawRuleSet?.matchFormat === MatchFormat.BO2
        ? { ...rawRuleSet, matchFormat: MatchFormat.BO1, allowDraws: false }
        : rawRuleSet;

    if (playoffFormat === TournamentFormat.SINGLE_ELIMINATION) {
      return this.generateSingleElimination(tournament, participants, playoffStage?.id, effectiveRuleSet);
    } else if (playoffFormat === TournamentFormat.DOUBLE_ELIMINATION) {
      return this.generateDoubleElimination(tournament, participants, playoffStage?.id, effectiveRuleSet);
    } else {
      throw new BadRequestException('Unsupported playoff format.');
    }
  }

  /**
   * Returns authoritative bracket recommendation based on ACTUAL registered/approved participant count.
   * Never uses maxParticipants.
   */
  async getBracketRecommendation(tournamentId: string) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        settings: true,
        registrations: {
          where: {
            status: { in: [RegistrationStatus.PENDING, RegistrationStatus.APPROVED] },
          },
        },
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    const approvedCount = tournament.registrations.filter((r) => r.status === RegistrationStatus.APPROVED).length;
    const pendingCount = tournament.registrations.filter((r) => r.status === RegistrationStatus.PENDING).length;
    const activeCount = tournament.registrations.length;

    const canGenerate = approvedCount >= 2 && pendingCount === 0;
    const generationBlockedReason = pendingCount > 0
      ? 'Cannot generate bracket while there are pending registrations.'
      : approvedCount < 2
        ? 'At least two approved participants are required to generate a bracket.'
        : null;

    let recommendedSlots = 0;
    let byes = 0;
    let rounds = 0;

    if (approvedCount >= 2) {
      let slots = 2;
      let r = 1;
      while (slots < approvedCount) {
        slots *= 2;
        r += 1;
      }
      recommendedSlots = slots;
      byes = slots - approvedCount;
      rounds = r;
    }

    const maxParticipants = typeof tournament.settings?.maxParticipants === 'number' ? tournament.settings.maxParticipants : null;

    return {
      tournamentId,
      actualParticipantCount: approvedCount,
      approvedCount,
      approvedParticipantCount: approvedCount,
      pendingCount,
      activeParticipantCount: activeCount,
      maxParticipants,
      format: tournament.format,
      recommendedSlots,
      recommendedBracketSize: recommendedSlots,
      byes,
      rounds,
      canGenerate,
      generationBlockedReason,
      isUnderfilled: maxParticipants !== null ? approvedCount < maxParticipants : false,
    };
  }

  /**
   * Helper to parse date string + time string into a valid Date object.
   */
  private parseScheduledDateTime(dateStr?: string, timeStr?: string): Date | null {
    if (!dateStr) return null;
    const cleanDate = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr.trim();
    if (!cleanDate) return null;

    let h = 10;
    let m = 0;
    if (timeStr) {
      const trimmed = timeStr.trim();
      const parts = trimmed.split(' ');
      const timePart = parts[0];
      const ampm = parts[1]?.toUpperCase();
      if (timePart.includes(':')) {
        const [hourPart, minPart] = timePart.split(':');
        h = parseInt(hourPart, 10) || 0;
        m = parseInt(minPart, 10) || 0;
        if (ampm === 'PM' && h < 12) h += 12;
        if (ampm === 'AM' && h === 12) h = 0;
      }
    }

    const isoStr = `${cleanDate}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
    const dt = new Date(isoStr);
    return isNaN(dt.getTime()) ? null : dt;
  }

  /**
   * Updates an individual match's scheduling, notes, or status.
   */
  async updateMatch(matchId: string, userId: string, dto: any) {
    const match = (await this.prisma.bracketMatch.findUnique({
      where: { id: matchId },
      include: {
        stage: {
          include: {
            tournament: {
              include: { organizerProfile: true },
            },
          },
        },
        bracket: {
          include: {
            stage: true,
            tournament: {
              include: { organizerProfile: true },
            },
          },
        },
        swissRound: {
          include: {
            stage: {
              include: {
                tournament: {
                  include: { organizerProfile: true },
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
                  include: { organizerProfile: true },
                },
              },
            },
          },
        },
        group: {
          include: {
            stage: {
              include: {
                tournament: {
                  include: { organizerProfile: true },
                },
              },
            },
            tournament: {
              include: { organizerProfile: true },
            },
          },
        },
        schedules: {
          include: { venue: true },
        },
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
      match.group?.stage?.tournament ||
      null;

    if (!tournament) {
      throw new NotFoundException(`Tournament not found for match ${matchId}`);
    }

    if (tournament.organizerProfile?.userId !== userId) {
      const user = await this.prisma.user.findUnique({ where: { id: userId } });
      if (user?.role !== 'ADMIN') {
        throw new ForbiddenException('Only the tournament organizer or an administrator can update match schedule.');
      }
    }

    const updateData: any = {};

    let scheduledStart: Date | null = null;
    if (dto.scheduledTime) {
      const dt = new Date(dto.scheduledTime);
      if (!isNaN(dt.getTime())) scheduledStart = dt;
    } else if (dto.date) {
      scheduledStart = this.parseScheduledDateTime(dto.date, dto.time || dto.estimatedStartTime);
    }

    if (scheduledStart) {
      updateData.scheduledTime = scheduledStart;
    }

    if (dto.status && Object.values(MatchStatus).includes(dto.status)) {
      updateData.status = dto.status;
    }

    if (dto.notes !== undefined) {
      updateData.notes = dto.notes;
    }

    await this.prisma.bracketMatch.update({
      where: { id: matchId },
      data: updateData,
    });

    // Handle venue & MatchSchedule persistence
    if (scheduledStart && tournament) {
      let venueId = dto.venueId;
      if (!venueId && dto.resource) {
        let venue = await this.prisma.venue.findFirst({
          where: { tournamentId: tournament.id, name: dto.resource },
        });
        if (!venue) {
          venue = await this.prisma.venue.create({
            data: {
              tournamentId: tournament.id,
              name: dto.resource,
              location: dto.resource,
            },
          });
        }
        venueId = venue.id;
      }

      if (venueId) {
        let scheduledEnd: Date | null = null;
        if (dto.scheduledEnd) {
          const dt = new Date(dto.scheduledEnd);
          if (!isNaN(dt.getTime())) scheduledEnd = dt;
        } else if (dto.estimatedEndTime && dto.date) {
          scheduledEnd = this.parseScheduledDateTime(dto.date, dto.estimatedEndTime);
        }
        if (!scheduledEnd || scheduledEnd <= scheduledStart) {
          scheduledEnd = new Date(scheduledStart.getTime() + (dto.duration || 45) * 60000);
        }

        const activeSchedule = match.schedules?.find(s => (s as any).status !== 'CANCELLED');
        if (activeSchedule) {
          await this.prisma.matchSchedule.update({
            where: { id: activeSchedule.id },
            data: {
              venueId,
              scheduledStart,
              scheduledEnd,
              status: 'SCHEDULED' as any,
            },
          });
        } else {
          await this.prisma.matchSchedule.create({
            data: {
              matchId,
              venueId,
              scheduledStart,
              scheduledEnd,
              status: 'SCHEDULED' as any,
            },
          });
        }
      }
    }

    const effectiveStageId =
      match.stageId ||
      match.bracket?.stageId ||
      match.swissRound?.stageId ||
      match.roundRobinRound?.stageId ||
      match.group?.stageId ||
      null;

    if (this.cacheService) {
      if (effectiveStageId && (this.cacheService as any).invalidateStage) {
        await (this.cacheService as any).invalidateStage(tournament.id, effectiveStageId).catch(() => {});
        await (this.cacheService as any).invalidateBracket?.(tournament.id, effectiveStageId)?.catch?.(() => {});
        await (this.cacheService as any).invalidateTournamentSummary?.(tournament.id, tournament.slug)?.catch?.(() => {});
      } else {
        await this.cacheService.invalidateTournament(tournament.id).catch(() => {});
        await this.cacheService.invalidateBracket(tournament.id, effectiveStageId || undefined).catch(() => {});
      }
    }

    return this.prisma.bracketMatch.findUnique({
      where: { id: matchId },
      include: {
        playerOneRegistration: { include: { playerProfile: true } },
        playerTwoRegistration: { include: { playerProfile: true } },
        winnerRegistration: { include: { playerProfile: true } },
        schedules: { include: { venue: true } },
      },
    });
  }

  /**
   * Batch updates schedules across multiple matches in a tournament (optionally stage-scoped).
   */
  async scheduleBatch(tournamentId: string, userId: string, schedules: Array<any>, stageId?: string) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tournamentId);
    const tournament = await this.prisma.tournament.findFirst({
      where: isUuid ? { OR: [{ id: tournamentId }, { slug: tournamentId }] } : { slug: tournamentId },
      include: {
        organizerProfile: true,
        ruleSet: true,
        stages: {
          orderBy: { order: 'asc' },
        },
        brackets: {
          orderBy: { createdAt: 'asc' },
          include: {
            matches: true,
          },
        },
        metadata: true,
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found`);
    }

    if (tournament.organizerProfile?.userId !== userId) {
      const user = await this.prisma.user.findUnique({ where: { id: userId } });
      if (user?.role !== 'ADMIN') {
        throw new ForbiddenException('Only the tournament organizer or an administrator can update match schedule.');
      }
    }

    if (stageId && Array.isArray((tournament as any).stages)) {
      const stageExists = (tournament as any).stages.some((s: any) => s.id === stageId);
      if (!stageExists) {
        throw new NotFoundException(`Stage with ID ${stageId} not found for tournament ${tournament.id}.`);
      }
    }

    const actualTournamentId = tournament.id;

    if (!Array.isArray(schedules) || schedules.length === 0) {
      return { success: true, count: 0, total: 0 };
    }

    let updatedCount = 0;
    const failedMatchIds: string[] = [];
    const affectedStageIds = new Set<string>();
    if (stageId) {
      affectedStageIds.add(stageId);
    }
    const isMultiStageTournament =
      Array.isArray((tournament as any).stages) && (tournament as any).stages.length > 1;

    for (const item of schedules) {
      const matchId = item.matchId || item.id;
      const itemStageId = item.stageId || stageId;
      if (itemStageId) {
        affectedStageIds.add(itemStageId);
      }
      let match: any = null;

      if (matchId) {
        try {
          match = await this.prisma.bracketMatch.findFirst({
            where: {
              id: matchId,
              ...(itemStageId ? { stageId: itemStageId } : {}),
              bracket: { tournamentId: actualTournamentId },
            },
          });
          if (!match) {
            match = await this.prisma.bracketMatch.findUnique({
              where: { id: matchId },
              include: {
                bracket: true,
                swissRound: true,
                roundRobinRound: true,
                group: true,
              },
            });
            if (match && itemStageId) {
              const resolvedMatchStageId =
                match.stageId ||
                match.bracket?.stageId ||
                match.swissRound?.stageId ||
                match.roundRobinRound?.stageId ||
                match.group?.stageId;
              if (resolvedMatchStageId && resolvedMatchStageId !== itemStageId) {
                match = null;
              }
            }
          }
        } catch {
          // Ignore invalid UUID syntax errors from PostgreSQL or mock
        }
      }

      // If not resolved by direct ID, resolve by round and match number (only when stage-scoped or single-stage)
      let roundNum = item.roundNumber;
      let matchNum = item.matchNumber ?? (item.matchIndex !== undefined ? item.matchIndex + 1 : undefined);

      if ((!roundNum || !matchNum) && typeof matchId === 'string') {
        const rmMatch = matchId.match(/[rR](\d+)[-_mM](\d+)/) || matchId.match(/m[-_](\d+)[-_](\d+)/);
        if (rmMatch) {
          roundNum = roundNum || parseInt(rmMatch[1], 10);
          matchNum = matchNum || parseInt(rmMatch[2], 10);
        }
      }

      if (!match && roundNum && matchNum && (!isMultiStageTournament || itemStageId)) {
        const candidates = await this.prisma.bracketMatch.findMany({
          where: {
            ...(itemStageId ? { stageId: itemStageId } : {}),
            bracket: {
              tournamentId: actualTournamentId,
              ...(itemStageId ? { stageId: itemStageId } : {}),
            },
            round: roundNum,
            matchNumber: matchNum,
          },
          take: 2,
        }).catch(() => []);
        if (candidates.length === 1) {
          match = candidates[0];
        }
      }

      // Fallback: check matches loaded in tournament.brackets / tournament.bracket
      const loadedBracketMatches = Array.isArray((tournament as any).brackets)
        ? (tournament as any).brackets.flatMap((b: any) => b.matches || [])
        : (tournament as any).bracket?.matches || [];
      if (!match && loadedBracketMatches.length > 0) {
        const fallbackCandidates = loadedBracketMatches.filter((m: any) =>
          (m.id === matchId && (!itemStageId || !m.stageId || m.stageId === itemStageId)) ||
          ((!isMultiStageTournament || itemStageId) &&
            roundNum &&
            matchNum &&
            m.round === roundNum &&
            m.matchNumber === matchNum &&
            (!itemStageId || m.stageId === itemStageId)),
        );
        if (fallbackCandidates.length === 1) {
          match = fallbackCandidates[0];
        }
      }

      if (!match) {
        failedMatchIds.push(matchId || `r${roundNum}-m${matchNum}`);
        continue;
      }

      const resolvedMatchStageId =
        match.stageId ||
        match.bracket?.stageId ||
        match.swissRound?.stageId ||
        match.roundRobinRound?.stageId ||
        match.group?.stageId;
      if (resolvedMatchStageId) {
        affectedStageIds.add(resolvedMatchStageId);
      }

      const targetMatchId = match.id;

      let scheduledStart: Date | null = null;
      if (item.scheduledTime) {
        const dt = new Date(item.scheduledTime);
        if (!isNaN(dt.getTime())) scheduledStart = dt;
      } else if (item.scheduledStart) {
        const dt = new Date(item.scheduledStart);
        if (!isNaN(dt.getTime())) scheduledStart = dt;
      } else if (item.date) {
        scheduledStart = this.parseScheduledDateTime(item.date, item.time || item.startTime || item.estimatedStartTime);
      }

      const updateData: any = {};
      if (scheduledStart) {
        updateData.scheduledTime = scheduledStart;
      }
      // Never overwrite status if match is already completed or live
      if (item.status && Object.values(MatchStatus).includes(item.status)) {
        if (match.status !== MatchStatus.COMPLETED && match.status !== MatchStatus.LIVE) {
          updateData.status = item.status;
        }
      }

      let matchUpdated = false;
      if (Object.keys(updateData).length > 0) {
        try {
          await this.prisma.bracketMatch.update({
            where: { id: targetMatchId },
            data: updateData,
          });
          matchUpdated = true;
        } catch (err: any) {
          this.logger.error(`Error updating bracket match ${targetMatchId}: ${err?.message}`);
          failedMatchIds.push(targetMatchId);
          continue;
        }
      }

      // Handle venue and MatchSchedule persistence
      if (scheduledStart) {
        const venueName = item.resource || item.venue || item.courtOrVenue || 'Court 1';
        let venueId = item.venueId;

        if (!venueId) {
          let venue = await this.prisma.venue.findFirst({
            where: { tournamentId: actualTournamentId, name: venueName },
          }).catch(() => null);

          if (!venue) {
            venue = await this.prisma.venue.create({
              data: {
                tournamentId: actualTournamentId,
                name: venueName,
                location: venueName,
              },
            }).catch(() => null);
          }
          venueId = venue?.id;
        }

        if (venueId) {
          let scheduledEnd: Date | null = null;
          if (item.scheduledEnd) {
            const dt = new Date(item.scheduledEnd);
            if (!isNaN(dt.getTime())) scheduledEnd = dt;
          } else if (item.estimatedEndTime && item.date) {
            scheduledEnd = this.parseScheduledDateTime(item.date, item.estimatedEndTime);
          }
          if (!scheduledEnd || scheduledEnd <= scheduledStart) {
            const duration = item.duration || item.durationMinutes || 45;
            scheduledEnd = new Date(scheduledStart.getTime() + duration * 60000);
          }

          const existingSched = await this.prisma.matchSchedule.findFirst({
            where: { matchId: targetMatchId, status: { not: 'CANCELLED' as any } },
          }).catch(() => null);

          try {
            if (existingSched) {
              await this.prisma.matchSchedule.update({
                where: { id: existingSched.id },
                data: {
                  venueId,
                  scheduledStart,
                  scheduledEnd,
                  status: 'SCHEDULED' as any,
                },
              });
            } else {
              await this.prisma.matchSchedule.create({
                data: {
                  matchId: targetMatchId,
                  venueId,
                  scheduledStart,
                  scheduledEnd,
                  status: 'SCHEDULED' as any,
                },
              });
            }
            matchUpdated = true;
          } catch (err: any) {
            this.logger.error(`Error persisting MatchSchedule for match ${targetMatchId}: ${err?.message}`);
          }
        }
      }

      if (matchUpdated) {
        updatedCount++;
      }
    }

    // Invalidate stage-scoped caches when stage IDs are known; otherwise tournament-scoped caches
    if (this.cacheService) {
      if (affectedStageIds.size > 0 && (this.cacheService as any).invalidateStage) {
        for (const sid of affectedStageIds) {
          await (this.cacheService as any).invalidateStage(actualTournamentId, sid).catch(() => {});
          await (this.cacheService as any).invalidateBracket?.(actualTournamentId, sid)?.catch?.(() => {});
        }
        await (this.cacheService as any).invalidateTournamentSummary?.(actualTournamentId, tournament.slug)?.catch?.(() => {});
      } else {
        await (this.cacheService as any).invalidateTournament(actualTournamentId, tournament.slug).catch(() => {});
        if (tournament.slug) {
          await (this.cacheService as any).del(CacheKeys.getTournamentKey(tournament.slug)).catch(() => {});
        }
      }
    }

    if (failedMatchIds.length > 0 || updatedCount < schedules.length) {
      return {
        success: false,
        count: updatedCount,
        total: schedules.length,
        failedMatchIds,
        error: `Could only persist ${updatedCount} of ${schedules.length} match schedules.`,
      };
    }

    return { success: true, count: updatedCount, total: schedules.length };
  }
}

