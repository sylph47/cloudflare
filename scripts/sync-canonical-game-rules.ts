/**
 * Build-time script that derives the canonical game rules manifest
 * directly from src/data/gameCatalog.ts (the authoritative source of truth)
 * and writes it to Bracketchamp-Backend-main/src/modules/rules/canonical-game-rules.generated.ts.
 *
 * This ensures the NestJS backend and React frontend are always in 100% synchronization
 * without maintaining redundant or divergent game-rule lists.
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { GAME_CATALOG, KNOWN_GAME_ALIASES } from '../src/data/gameCatalog';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const targetPath = path.resolve(
  __dirname,
  '../Bracketchamp-Backend-main/src/modules/rules/canonical-game-rules.generated.ts'
);

interface CanonicalGameExport {
  id: string;
  name: string;
  category: string;
  secondaryCategories?: string[];
  supportsBestOf: boolean;
  supportsDraws: boolean;
  defaultMatchFormat: string;
  allowedMatchFormats: string[];
  scoreRule: string;
  subUnitType: string;
}

const gamesRecord: Record<string, CanonicalGameExport> = {};

for (const game of GAME_CATALOG) {
  const allowedFormats = game.allowedMatchFormats
    ? game.allowedMatchFormats
    : (game.supportsBestOf
        ? ['Single Match', 'BO1', 'BO3', 'BO5']
        : ['Single Match']);

  gamesRecord[game.id] = {
    id: game.id,
    name: game.name,
    category: game.category,
    ...(game.secondaryCategories && game.secondaryCategories.length > 0
      ? { secondaryCategories: game.secondaryCategories }
      : {}),
    supportsBestOf: game.supportsBestOf,
    supportsDraws: Boolean(game.supportsDraws),
    defaultMatchFormat: game.supportsBestOf ? (game.defaultMatchFormat || 'BO3') : 'Single Match',
    allowedMatchFormats: allowedFormats,
    scoreRule: game.scoreRule,
    subUnitType: game.subUnitType || 'NONE',
  };
}

const gamesJson = JSON.stringify(gamesRecord, null, 2);
const aliasesJson = JSON.stringify(KNOWN_GAME_ALIASES, null, 2);

const outputContent = `/**
 * AUTO-GENERATED FILE - DO NOT EDIT MANUALLY.
 * 
 * Generated from src/data/gameCatalog.ts and src/utils/gameRules.ts
 * by scripts/sync-canonical-game-rules.ts.
 * Run \`npm run sync:rules\` to regenerate.
 */

export interface CanonicalGameDefinition {
  id: string;
  name: string;
  category: 'Esports' | 'Board Games' | 'Card Games' | 'Sports';
  secondaryCategories?: ('Esports' | 'Board Games' | 'Card Games' | 'Sports')[];
  supportsBestOf: boolean;
  supportsDraws: boolean;
  defaultMatchFormat: 'BO1' | 'BO3' | 'BO5' | 'Single Match';
  allowedMatchFormats: ('BO1' | 'BO3' | 'BO5' | 'BO7' | 'Single Match')[];
  scoreRule: string;
  subUnitType: string;
}

export interface ResolvedCanonicalGameRule {
  id?: string;
  name: string;
  category: string;
  supportsBestOf: boolean;
  supportsDraws: boolean;
  defaultMatchFormat: 'BO1' | 'BO3' | 'BO5' | 'Single Match';
  allowedMatchFormats: ('BO1' | 'BO3' | 'BO5' | 'BO7' | 'Single Match')[];
  scoreRule: string;
  subUnitType: string;
  isCustom: boolean;
}

// Alias for backwards compatibility
export type ResolvedBackendGameRule = ResolvedCanonicalGameRule;

/**
 * Authoritative canonical game definitions derived from GAME_CATALOG.
 */
export const CANONICAL_CATALOG_GAMES: Record<string, CanonicalGameDefinition> = ${gamesJson};

/**
 * Authoritative canonical game aliases derived from KNOWN_GAME_ALIASES.
 * Normalized query string -> Canonical game ID
 */
export const CANONICAL_GAME_ALIASES: Record<string, string> = ${aliasesJson};

/**
 * Normalizes game/sport name query to locate matches against canonical catalog and aliases.
 * Strictly mirrors frontend normalizeGameName in src/utils/gameRules.ts.
 */
export function normalizeCanonicalGameName(name: string): string {
  if (!name) return '';
  const clean = name.toLowerCase().trim().replace(/[-_:]/g, ' ').replace(/\\s+/g, ' ');
  if (CANONICAL_GAME_ALIASES[clean]) {
    return CANONICAL_GAME_ALIASES[clean];
  }
  return clean;
}

/**
 * Authoritative pure resolver that returns the canonical rule for a recognized game
 * and clearly identifies an unrecognized title as custom.
 */
export function resolveCanonicalGameRule(
  gameTitle: string | undefined | null
): ResolvedCanonicalGameRule {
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
      isCustom: true,
    };
  }

  const normalized = normalizeCanonicalGameName(rawTitle);

  // Exact lookup: ID match, Name match, or Normalized alias match
  const found = Object.values(CANONICAL_CATALOG_GAMES).find((g) => {
    if (g.id.toLowerCase() === rawTitle.toLowerCase()) return true;
    if (g.name.toLowerCase() === rawTitle.toLowerCase()) return true;
    if (g.id.toLowerCase() === normalized) return true;
    const normCatalog = normalizeCanonicalGameName(g.name);
    return normCatalog === normalized;
  });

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
      isCustom: false,
    };
  }

  // Custom / Uncataloged competition
  return {
    id: rawTitle.toLowerCase().replace(/\\s+/g, '-'),
    name: rawTitle,
    category: 'Custom',
    supportsBestOf: true,
    supportsDraws: false,
    defaultMatchFormat: 'BO3',
    allowedMatchFormats: ['Single Match', 'BO1', 'BO3', 'BO5', 'BO7'],
    scoreRule: 'NUMERIC_SCORE',
    subUnitType: 'GAME',
    isCustom: true,
  };
}

/**
 * Alias for resolveCanonicalGameRule for compatibility.
 */
export const resolveBackendGameRule = resolveCanonicalGameRule;
`;

fs.writeFileSync(targetPath, outputContent, 'utf-8');

const totalGames = Object.keys(gamesRecord).length;
const nonSeriesCount = Object.values(gamesRecord).filter((g) => !g.supportsBestOf).length;
const seriesCount = Object.values(gamesRecord).filter((g) => g.supportsBestOf).length;
const aliasCount = Object.keys(KNOWN_GAME_ALIASES).length;

console.log('✓ Successfully generated canonical game rules manifest:');
console.log(`  File: ${targetPath}`);
console.log(`  Total canonical games: ${totalGames}`);
console.log(`  - Non-series games (Single Match only): ${nonSeriesCount}`);
console.log(`  - Series games (Best-Of permitted): ${seriesCount}`);
console.log(`  Total aliases mapped: ${aliasCount}`);
