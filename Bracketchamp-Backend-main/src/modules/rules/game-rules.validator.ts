import { BadRequestException } from '@nestjs/common';
import { MatchFormat } from '../brackets/brackets.service';
import {
  CANONICAL_CATALOG_GAMES,
  CANONICAL_GAME_ALIASES,
  resolveCanonicalGameRule,
  resolveBackendGameRule,
  type ResolvedCanonicalGameRule,
  type ResolvedBackendGameRule,
  type CanonicalGameDefinition,
} from './canonical-game-rules.generated';

export {
  CANONICAL_CATALOG_GAMES,
  CANONICAL_GAME_ALIASES,
  resolveCanonicalGameRule,
  resolveBackendGameRule,
};

export type {
  ResolvedCanonicalGameRule,
  ResolvedBackendGameRule,
  CanonicalGameDefinition,
};

export function isLeagueOrGroupFormat(format?: string | null): boolean {
  return (
    format === 'ROUND_ROBIN' ||
    format === 'SWISS' ||
    format === 'GROUP_STAGE_PLAYOFFS'
  );
}

export function isEliminationFormat(format?: string | null): boolean {
  return (
    format === 'SINGLE_ELIMINATION' ||
    format === 'DOUBLE_ELIMINATION' ||
    format === 'BATTLE_ROYALE'
  );
}

export interface ValidateMatchFormatOptions {
  stageFormat?: string | null;
  allowDraws?: boolean | null;
  supportsDraws?: boolean;
  supportsBestOf?: boolean;
  allowedMatchFormats?: string[];
  isCustom?: boolean;
  gameName?: string;
}

export interface ValidateStageRulesInput {
  gameTitle?: string | null;
  stageFormat?: string | null;
  matchFormat?: MatchFormat | string | null;
  allowDraws?: boolean | null;
  groupCount?: number | null;
  qualifiersPerGroup?: number | null;
  playoffFormat?: string | null;
  supportsDraws?: boolean;
  supportsBestOf?: boolean;
  allowedMatchFormats?: string[];
  isCustom?: boolean;
  gameName?: string;
}

/**
 * Validates whether a requested MatchFormat is valid for the given tournament game title.
 *
 * Preserves 2-argument compatibility while optionally accepting stageFormat / rule overrides.
 */
export function validateGameMatchFormat(
  gameTitle: string | undefined | null,
  matchFormat: MatchFormat | string | undefined | null,
  options?: ValidateMatchFormatOptions,
): void {
  if (!matchFormat) {
    return;
  }

  const normalizedFormat = matchFormat === 'Single Match' ? MatchFormat.BO1 : matchFormat;
  const rawTitle = (gameTitle || '').trim();
  const canonical = rawTitle ? resolveCanonicalGameRule(rawTitle) : null;

  const isCustom = options?.isCustom ?? canonical?.isCustom ?? !rawTitle;
  const gameName = options?.gameName ?? canonical?.name ?? (rawTitle || 'Custom Competition');
  const supportsBestOf = options?.supportsBestOf ?? canonical?.supportsBestOf ?? true;
  const supportsDraws = options?.supportsDraws ?? canonical?.supportsDraws ?? false;
  const allowedMatchFormats = options?.allowedMatchFormats ?? canonical?.allowedMatchFormats ?? [
    'Single Match',
    'BO1',
    'BO3',
    'BO5',
    'BO7',
  ];

  // BO2 handling: allowed ONLY in league/group stages when the game supports draws
  if (normalizedFormat === MatchFormat.BO2) {
    if (options?.stageFormat && isEliminationFormat(options.stageFormat)) {
      throw new BadRequestException(
        'BO2 is not supported for elimination or playoff stages.',
      );
    }
    if (options?.stageFormat && !isLeagueOrGroupFormat(options.stageFormat)) {
      throw new BadRequestException(
        'BO2 is only allowed in Round Robin, Swiss, or Group Stage competitions.',
      );
    }
    if (!supportsDraws) {
      throw new BadRequestException(
        `BO2 is not supported for ${gameName}. Only games with draw support can use BO2.`,
      );
    }
    return;
  }

  if (!rawTitle || isCustom) {
    return;
  }

  if (!supportsBestOf) {
    if (normalizedFormat !== MatchFormat.BO1) {
      throw new BadRequestException(
        `${matchFormat} is not supported for ${gameName}. This tournament uses Single Match.`,
      );
    }
    return;
  }

  const allowedBackendFormats: string[] = [];
  for (const fmt of allowedMatchFormats) {
    if (fmt === 'Single Match' || fmt === 'BO1') {
      if (!allowedBackendFormats.includes(MatchFormat.BO1)) {
        allowedBackendFormats.push(MatchFormat.BO1);
      }
    } else {
      allowedBackendFormats.push(fmt);
    }
  }

  if (!allowedBackendFormats.includes(normalizedFormat)) {
    throw new BadRequestException(
      `${matchFormat} is not supported for ${gameName}.`,
    );
  }
}

/**
 * Validates complete stage / rule-set configuration rules:
 * - Game matchFormat compatibility
 * - Strict BO2 & Draw rules:
 *   Draws are allowed ONLY when:
 *     (a) stage format is ROUND_ROBIN, SWISS, or GROUP_STAGE_PLAYOFFS
 *     (b) matchFormat === 'BO2'
 *     (c) game has supportsDraws === true
 * - Elimination / playoff stages disallow BO2 and allowDraws
 * - BO1, BO3, BO5, BO7 disallow allowDraws
 * - GROUP_STAGE_PLAYOFFS requires valid groupCount, qualifiersPerGroup, playoffFormat
 */
export function validateStageRules(input: ValidateStageRulesInput): void {
  const {
    gameTitle,
    stageFormat,
    matchFormat,
    allowDraws,
    groupCount,
    qualifiersPerGroup,
    playoffFormat,
  } = input;

  const rawTitle = (gameTitle || '').trim();
  const canonical = rawTitle ? resolveCanonicalGameRule(rawTitle) : null;
  const supportsDraws = input.supportsDraws ?? canonical?.supportsDraws ?? false;
  const supportsBestOf = input.supportsBestOf ?? canonical?.supportsBestOf ?? true;
  const allowedMatchFormats = input.allowedMatchFormats ?? canonical?.allowedMatchFormats;
  const isCustom = input.isCustom ?? canonical?.isCustom ?? !rawTitle;
  const gameName = input.gameName ?? canonical?.name ?? (rawTitle || 'Custom Competition');

  const effectiveMatchFormat =
    matchFormat === 'Single Match'
      ? MatchFormat.BO1
      : (matchFormat ?? MatchFormat.BO1);

  if (stageFormat && isEliminationFormat(stageFormat)) {
    if (effectiveMatchFormat === MatchFormat.BO2) {
      throw new BadRequestException(
        'BO2 is not supported for elimination or playoff stages.',
      );
    }
    if (allowDraws === true) {
      throw new BadRequestException(
        'Draws are not permitted in elimination or playoff stages.',
      );
    }
  }

  if (effectiveMatchFormat === MatchFormat.BO2) {
    if (stageFormat && !isLeagueOrGroupFormat(stageFormat)) {
      throw new BadRequestException(
        'BO2 is only allowed in Round Robin, Swiss, or Group Stage competitions.',
      );
    }
    if (!supportsDraws) {
      throw new BadRequestException(
        `BO2 is not supported for ${gameName}. Only games with draw support can use BO2.`,
      );
    }
  }

  if (allowDraws === true) {
    if (!isLeagueOrGroupFormat(stageFormat)) {
      throw new BadRequestException(
        'Draws are only permitted in Round Robin, Swiss, or Group Stage competitions.',
      );
    }
    if (effectiveMatchFormat !== MatchFormat.BO2) {
      throw new BadRequestException(
        `Draws are only permitted when matchFormat is BO2. ${effectiveMatchFormat} must produce a winner.`,
      );
    }
    if (!supportsDraws) {
      throw new BadRequestException(
        `${gameName} does not support draws.`,
      );
    }
  }

  if (matchFormat) {
    validateGameMatchFormat(gameTitle, matchFormat, {
      stageFormat,
      allowDraws,
      supportsDraws,
      supportsBestOf,
      allowedMatchFormats,
      isCustom,
      gameName,
    });
  }

  if (stageFormat === 'GROUP_STAGE_PLAYOFFS') {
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
        `Total qualifiers (${groupCount} groups × ${qualifiersPerGroup} qualifiers = ${totalQualifiers}) must be supported by playoff engines (4, 8, 16, 32, or 64).`,
      );
    }
  }
}
