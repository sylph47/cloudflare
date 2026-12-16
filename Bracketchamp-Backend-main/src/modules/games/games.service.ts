import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Optional,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { CacheService } from '../cache/cache.service';
import { CacheKeys } from '../cache/cache.keys';
import { ConfigService } from '@nestjs/config';
import { MatchFormat } from '../brackets/brackets.service';
import {
  isEliminationFormat,
  isLeagueOrGroupFormat,
  resolveCanonicalGameRule,
  ValidateMatchFormatOptions,
} from '../rules/game-rules.validator';

export interface GameCompetitionModeDto {
  name: string;
  playersPerEntry: number;
  teamBased: boolean;
}

export interface GameCatalogItemDto {
  id: string;
  name: string;
  active: boolean;
  sortOrder: number;
  category: string;
  secondaryCategories: string[];
  playerType: 'INDIVIDUAL' | 'TEAM' | string;
  defaultTeamSize: number | null;
  minTeamSize: number | null;
  defaultSubstituteLimit: number;
  maxSubstitutes: number;
  supportsTeams: boolean;
  competitionModes: GameCompetitionModeDto[];
  supportedFormats: string[];
  minParticipants: number;
  maxParticipants: number;
  icon: string;
  supportsBestOf: boolean;
  supportsDraws: boolean;
  defaultMatchFormat: string;
  allowedMatchFormats: string[];
  scoreRule: string;
  subUnitType: string;
  resultEntryType: string;
  arenaType: string | null;
  platform: string | null;
  aliases: string[];
}

export interface GameCatalogResponseDto {
  games: GameCatalogItemDto[];
  aliases: Record<string, string>;
  total: number;
}

export interface ResolvedDatabaseGameRule {
  id?: string;
  name: string;
  category: string;
  supportsBestOf: boolean;
  supportsDraws: boolean;
  defaultMatchFormat: string;
  allowedMatchFormats: string[];
  scoreRule: string;
  subUnitType: string;
  defaultSubstituteLimit: number;
  minTeamSize: number | null;
  defaultTeamSize: number | null;
  competitionModes: GameCompetitionModeDto[];
  isCustom: boolean;
}

@Injectable()
export class GamesService {
  private readonly logger = new Logger(GamesService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly cacheService?: CacheService,
    @Optional() private readonly configService?: ConfigService,
  ) {}

  normalizeGameName(name: string): string {
    if (!name) return '';
    return name
      .toLowerCase()
      .trim()
      .replace(/[-_:]/g, ' ')
      .replace(/\s+/g, ' ');
  }

  private mapGameRow(row: any): GameCatalogItemDto {
    const allowedMatchFormats =
      Array.isArray(row.allowedMatchFormats) && row.allowedMatchFormats.length > 0
        ? row.allowedMatchFormats
        : row.supportsBestOf
          ? ['Single Match', 'BO1', 'BO3', 'BO5']
          : ['Single Match'];

    return {
      id: row.id,
      name: row.name,
      active: Boolean(row.active),
      sortOrder: row.sortOrder ?? 0,
      category: row.category,
      secondaryCategories: Array.isArray(row.secondaryCategories) ? row.secondaryCategories : [],
      playerType: row.playerType,
      defaultTeamSize: row.defaultTeamSize ?? null,
      minTeamSize: row.minTeamSize ?? null,
      defaultSubstituteLimit: row.defaultSubstituteLimit ?? 0,
      maxSubstitutes: row.defaultSubstituteLimit ?? 0,
      supportsTeams: Boolean(row.supportsTeams),
      competitionModes: Array.isArray(row.competitionModes)
        ? row.competitionModes.map((m: any) => ({
            name: m.name,
            playersPerEntry: m.playersPerEntry,
            teamBased: Boolean(m.teamBased),
          }))
        : [],
      supportedFormats: Array.isArray(row.supportedFormats) ? row.supportedFormats : [],
      minParticipants: row.minParticipants ?? 4,
      maxParticipants: row.maxParticipants ?? 64,
      icon: row.icon || 'Gamepad2',
      supportsBestOf: Boolean(row.supportsBestOf),
      supportsDraws:
        typeof row.supportsDraws === 'boolean'
          ? row.supportsDraws
          : resolveCanonicalGameRule(row.id || row.name).supportsDraws,
      defaultMatchFormat: row.supportsBestOf ? row.defaultMatchFormat || 'BO3' : 'Single Match',
      allowedMatchFormats,
      scoreRule: row.scoreRule || 'NUMERIC_SCORE',
      subUnitType: row.subUnitType || 'GAME',
      resultEntryType: row.resultEntryType || row.scoreRule || 'NUMERIC_SCORE',
      arenaType: row.arenaType ?? null,
      platform: row.platform ?? null,
      aliases: Array.isArray(row.aliases) ? row.aliases.map((a: any) => a.alias) : [],
    };
  }

  async findAll(query?: { category?: string; activeOnly?: boolean }): Promise<GameCatalogResponseDto> {
    const activeOnly = query?.activeOnly !== false;
    const categoryFilter = query?.category?.trim() || '';

    const loadFromDb = async (): Promise<GameCatalogResponseDto> => {
      const rows = await this.prisma.game.findMany({
        where: activeOnly ? { active: true } : undefined,
        include: {
          competitionModes: {
            orderBy: { sortOrder: 'asc' },
          },
          aliases: {
            orderBy: { alias: 'asc' },
          },
        },
        orderBy: { sortOrder: 'asc' },
      });

      const mapped = rows.map((r) => this.mapGameRow(r));
      const filtered = categoryFilter
        ? mapped.filter((g) => {
            const target = categoryFilter.toLowerCase();
            return (
              g.category.toLowerCase() === target ||
              g.secondaryCategories.some((c) => c.toLowerCase() === target)
            );
          })
        : mapped;

      const aliases: Record<string, string> = {};
      for (const game of filtered) {
        for (const alias of game.aliases) {
          aliases[alias] = game.id;
        }
      }

      return {
        games: filtered,
        aliases,
        total: filtered.length,
      };
    };

    if (this.cacheService && this.configService) {
      const cacheKey = CacheKeys.getPublicApiKey(
        'games',
        JSON.stringify({ category: categoryFilter.toLowerCase(), activeOnly }),
      );
      const ttl = this.configService.get<number>('app.cache.ttl.publicApi', 60);
      return this.cacheService.wrap(cacheKey, ttl, loadFromDb);
    }

    return loadFromDb();
  }

  async findByIdOrAlias(idOrAlias: string): Promise<GameCatalogItemDto | null> {
    const raw = (idOrAlias || '').trim();
    if (!raw) return null;

    const normalized = this.normalizeGameName(raw);

    // 1. Check alias table first for normalized alias
    const aliasRow = await this.prisma.gameAlias.findUnique({
      where: { alias: normalized },
      include: {
        game: {
          include: {
            competitionModes: { orderBy: { sortOrder: 'asc' } },
            aliases: { orderBy: { alias: 'asc' } },
          },
        },
      },
    });

    if (aliasRow?.game && aliasRow.game.active) {
      return this.mapGameRow(aliasRow.game);
    }

    // 2. Direct ID or Name match (case-insensitive)
    const direct = await this.prisma.game.findFirst({
      where: {
        active: true,
        OR: [
          { id: { equals: raw, mode: 'insensitive' } },
          { id: { equals: normalized, mode: 'insensitive' } },
          { name: { equals: raw, mode: 'insensitive' } },
        ],
      },
      include: {
        competitionModes: { orderBy: { sortOrder: 'asc' } },
        aliases: { orderBy: { alias: 'asc' } },
      },
    });

    if (direct) {
      return this.mapGameRow(direct);
    }

    // 3. Normalized name comparison across active games (handles hyphens/underscores/colons)
    const catalog = await this.findAll({ activeOnly: true });
    const matched = catalog.games.find(
      (g) => this.normalizeGameName(g.name) === normalized || g.id.toLowerCase() === normalized,
    );

    return matched ?? null;
  }

  async findOne(idOrAlias: string): Promise<GameCatalogItemDto> {
    const found = await this.findByIdOrAlias(idOrAlias);
    if (!found) {
      throw new NotFoundException(`Game "${idOrAlias}" not found in catalog.`);
    }
    return found;
  }

  async resolveGameRule(gameTitle?: string | null): Promise<ResolvedDatabaseGameRule> {
    const rawTitle = (gameTitle || '').trim();
    if (!rawTitle) {
      return {
        name: 'Custom Competition',
        category: 'Sports',
        supportsBestOf: true,
        supportsDraws: false,
        defaultMatchFormat: 'BO3',
        allowedMatchFormats: ['Single Match', 'BO1', 'BO3', 'BO5', 'BO7'],
        scoreRule: 'NUMERIC_SCORE',
        subUnitType: 'GAME',
        defaultSubstituteLimit: 0,
        minTeamSize: null,
        defaultTeamSize: null,
        competitionModes: [],
        isCustom: true,
      };
    }

    const found = await this.findByIdOrAlias(rawTitle);
    if (found) {
      return {
        id: found.id,
        name: found.name,
        category: found.category,
        supportsBestOf: found.supportsBestOf,
        supportsDraws: Boolean(found.supportsDraws),
        defaultMatchFormat: found.defaultMatchFormat,
        allowedMatchFormats: found.allowedMatchFormats,
        scoreRule: found.scoreRule,
        subUnitType: found.subUnitType || 'NONE',
        defaultSubstituteLimit: found.defaultSubstituteLimit ?? 0,
        minTeamSize: found.minTeamSize ?? null,
        defaultTeamSize: found.defaultTeamSize ?? null,
        competitionModes: found.competitionModes,
        isCustom: false,
      };
    }

    return {
      id: rawTitle.toLowerCase().replace(/\s+/g, '-'),
      name: rawTitle,
      category: 'Custom',
      supportsBestOf: true,
      supportsDraws: false,
      defaultMatchFormat: 'BO3',
      allowedMatchFormats: ['Single Match', 'BO1', 'BO3', 'BO5', 'BO7'],
      scoreRule: 'NUMERIC_SCORE',
      subUnitType: 'GAME',
      defaultSubstituteLimit: 0,
      minTeamSize: null,
      defaultTeamSize: null,
      competitionModes: [],
      isCustom: true,
    };
  }

  async validateGameMatchFormat(
    gameTitle: string | undefined | null,
    matchFormat: MatchFormat | string | undefined | null,
    options?: ValidateMatchFormatOptions,
  ): Promise<void> {
    if (!matchFormat) {
      return;
    }

    const normalizedFormat = matchFormat === 'Single Match' ? MatchFormat.BO1 : matchFormat;
    const rawTitle = (gameTitle || '').trim();
    const rule = rawTitle ? await this.resolveGameRule(rawTitle) : null;
    const supportsDraws = options?.supportsDraws ?? rule?.supportsDraws ?? false;
    const gameName = options?.gameName ?? rule?.name ?? (rawTitle || 'Custom Competition');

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

    if (!rawTitle || !rule || rule.isCustom) {
      return;
    }

    if (!rule.supportsBestOf) {
      if (normalizedFormat !== MatchFormat.BO1) {
        throw new BadRequestException(
          `${matchFormat} is not supported for ${rule.name}. This tournament uses Single Match.`,
        );
      }
      return;
    }

    const allowedBackendFormats: string[] = [];
    for (const fmt of rule.allowedMatchFormats) {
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
        `${matchFormat} is not supported for ${rule.name}.`,
      );
    }
  }
}
