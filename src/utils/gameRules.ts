/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ScoreRule, ResultEntryType, SubUnitType } from "../types";
import { GAME_CATALOG, GameMetadata, KNOWN_GAME_ALIASES, getResultEntryTypeForGame, getSubUnitTypeForGame } from "../data/gameCatalog";

export interface GameRule {
  name: string;
  category: "Sports" | "Esports";
  supportsBestOf: boolean;
  defaultMatchFormat: "BO1" | "BO3" | "BO5" | "Single Match";
  description: string;
  scoreRule: ScoreRule;
}

export interface CanonicalGameRules {
  id?: string;
  name: string;
  category: "SPORTS" | "ESPORTS";
  rawCategory: "Esports" | "Board Games" | "Card Games" | "Sports";
  supportsBestOf: boolean;
  defaultMatchFormat: "BO1" | "BO3" | "BO5" | "Single Match";
  allowedMatchFormats: ("BO1" | "BO3" | "BO5" | "BO7" | "Single Match")[];
  scoreRule: ScoreRule;
  resultEntryType: ResultEntryType;
  subUnitType: SubUnitType;
  isCustom: boolean;
  description?: string;
}

/**
 * Normalizes game names to find matches in the canonical GAME_CATALOG.
 */
export function normalizeGameName(name: string): string {
  if (!name) return "";
  const clean = name.toLowerCase().trim().replace(/[-_:]/g, " ").replace(/\s+/g, " ");
  if (KNOWN_GAME_ALIASES[clean]) {
    return KNOWN_GAME_ALIASES[clean];
  }
  return clean;
}

/**
 * Authoritative Canonical Resolver for Game & Sport Rules.
 * Resolves configuration strictly from GAME_CATALOG as the single source of truth.
 */
export function resolveGameRules(
  gameNameOrId?: string,
  explicitCategory?: string,
  explicitSupportsBestOf?: boolean,
  explicitFormat?: "BO1" | "BO3" | "BO5" | "Single Match",
  explicitScoreRule?: ScoreRule
): CanonicalGameRules {
  const query = (gameNameOrId || "").trim();
  const normalized = normalizeGameName(query);

  // 1. Look up in GAME_CATALOG
  const found = GAME_CATALOG.find(g => {
    if (g.id.toLowerCase() === query.toLowerCase()) return true;
    if (g.name.toLowerCase() === query.toLowerCase()) return true;
    if (g.id.toLowerCase() === normalized) return true;
    const normCatalog = normalizeGameName(g.name);
    return normCatalog === normalized;
  });

  if (found) {
    const expCat = (explicitCategory || "").toLowerCase().trim();
    let effectiveRawCategory = found.category;

    if (expCat === "sports" || expCat === "sport" || expCat === "board games" || expCat === "card games") {
      if (found.category === "Esports") {
        const boardOrSportSecondary = found.secondaryCategories?.find((c) => c !== "Esports");
        if (boardOrSportSecondary) {
          effectiveRawCategory = boardOrSportSecondary;
        }
      }
    } else if (expCat === "esports" || expCat === "esport") {
      if (found.category !== "Esports" && found.secondaryCategories?.includes("Esports")) {
        effectiveRawCategory = "Esports";
      }
    }

    const isEsports = effectiveRawCategory === "Esports";
    const supportsSeries = found.supportsBestOf;
    const allowedFormats: ("BO1" | "BO3" | "BO5" | "BO7" | "Single Match")[] = found.allowedMatchFormats
      ? found.allowedMatchFormats
      : (supportsSeries
          ? ["Single Match", "BO1", "BO3", "BO5"]
          : ["Single Match"]);

    const subUnit = found.subUnitType || getSubUnitTypeForGame(found);
    const resEntryType = (supportsSeries && subUnit !== "NONE")
      ? ResultEntryType.SUB_UNIT_WINNER
      : (found.resultEntryType || getResultEntryTypeForGame(found.name));

    return {
      id: found.id,
      name: found.name,
      category: isEsports ? "ESPORTS" : "SPORTS",
      rawCategory: effectiveRawCategory,
      supportsBestOf: supportsSeries,
      defaultMatchFormat: supportsSeries ? (found.defaultMatchFormat || "BO3") : "Single Match",
      allowedMatchFormats: allowedFormats,
      scoreRule: found.scoreRule,
      resultEntryType: resEntryType,
      subUnitType: subUnit,
      isCustom: false,
      description: `${found.name} (${effectiveRawCategory})`
    };
  }

  // 2. Custom / Uncataloged Game or Custom Competition
  const isEsportHint = explicitCategory === "ESPORTS" || explicitCategory === "Esports";
  const customSupportsBestOf = explicitSupportsBestOf !== undefined ? explicitSupportsBestOf : false;
  const customScoreRule: ScoreRule = explicitScoreRule || (customSupportsBestOf ? "BEST_OF_SERIES" : "NUMERIC_SCORE");
  const customFormat: "BO1" | "BO3" | "BO5" | "Single Match" = customSupportsBestOf
    ? (explicitFormat || "BO3")
    : "Single Match";

  return {
    id: query.toLowerCase().replace(/\s+/g, "-"),
    name: query || "Custom Competition",
    category: isEsportHint ? "ESPORTS" : "SPORTS",
    rawCategory: isEsportHint ? "Esports" : "Sports",
    supportsBestOf: customSupportsBestOf,
    defaultMatchFormat: customFormat,
    allowedMatchFormats: customSupportsBestOf ? ["Single Match", "BO1", "BO3", "BO5", "BO7"] : ["Single Match"],
    scoreRule: customScoreRule,
    resultEntryType: customSupportsBestOf ? ResultEntryType.SUB_UNIT_WINNER : ResultEntryType.NUMERIC_SCORE,
    subUnitType: customSupportsBestOf ? "GAME" : "NONE",
    isCustom: true,
    description: "Custom competition rules"
  };
}

/**
 * Dynamically generated proxy / map over GAME_CATALOG to maintain backwards compatibility
 * with legacy GAME_RULES references without maintaining divergent static data.
 */
export const GAME_RULES: Record<string, GameRule> = new Proxy({}, {
  get(_target, prop: string) {
    if (typeof prop !== "string") return undefined;
    const resolved = resolveGameRules(prop);
    if (!resolved) return undefined;
    return {
      name: resolved.name,
      category: resolved.category === "ESPORTS" ? "Esports" : "Sports",
      supportsBestOf: resolved.supportsBestOf,
      defaultMatchFormat: resolved.defaultMatchFormat,
      description: resolved.description || `${resolved.name} standard rules.`,
      scoreRule: resolved.scoreRule
    };
  },
  has(_target, prop: string) {
    if (typeof prop !== "string") return false;
    const query = prop.toLowerCase().trim();
    return GAME_CATALOG.some(g => g.name.toLowerCase() === query || g.id.toLowerCase() === query);
  }
});

export function gameSupportsDraws(game: string): boolean {
  const clean = game?.toLowerCase().trim();
  return ["football", "soccer", "chess", "hockey", "cricket"].includes(clean);
}

/**
 * Validates a reported match score based on the match format and game rules.
 * Returns null if valid, or a string error message if invalid.
 */
export function validateMatchScore(
  scoreA: number,
  scoreB: number,
  format: "BO1" | "BO3" | "BO5" | "Single Match" | string,
  scoreRule?: ScoreRule | ResultEntryType,
  allowDraws?: boolean,
  structuredResult?: any
): string | null {
  // If the score rule is BRACKET_WINNER_ONLY, scoring is not used or validated.
  if (scoreRule === "BRACKET_WINNER_ONLY") {
    return null;
  }

  const ruleStr = scoreRule as string;

  // Handle ROUND_SCORE or SET_SCORE validation of individual unit scores
  const isSeriesOrUnit = 
    ruleStr === "ROUND_SCORE" || 
    ruleStr === "SET_SCORE" || 
    ruleStr === (ResultEntryType.ROUND_SCORE as string) ||
    ruleStr === (ResultEntryType.SET_SCORE as string) ||
    (structuredResult && (structuredResult.type === "ROUND_SCORE" || structuredResult.type === "SET_SCORE"));

  if (isSeriesOrUnit) {
    const sets = structuredResult?.sets || [];
    if (sets.length > 0) {
      for (let i = 0; i < sets.length; i++) {
        const s = sets[i];
        if (s.scoreA < 0 || s.scoreB < 0 || !Number.isInteger(s.scoreA) || !Number.isInteger(s.scoreB)) {
          const typeLabel = ruleStr === "ROUND_SCORE" || ruleStr === (ResultEntryType.ROUND_SCORE as string) || (structuredResult && structuredResult.type === "ROUND_SCORE") ? "Map" : "Set/Board";
          return `Scores for ${typeLabel} ${i + 1} must be non-negative integers.`;
        }
      }
    }
  }

  if (scoreA < 0 || scoreB < 0) {
    return "Scores cannot be negative values.";
  }

  if (ruleStr === "NUMERIC_SCORE" || ruleStr === (ResultEntryType.NUMERIC_SCORE as string)) {
    if (scoreA === scoreB && !allowDraws) {
      return "Tie scores are not permitted in tournament brackets. Please resolve with a tie-breaker.";
    }
    return null;
  }

  // Otherwise, default to BEST_OF_SERIES checks or standard best of validation
  const normFormat = (format || "").toUpperCase().trim();
  if (normFormat === "BO1") {
    // Best of 1: First to 1 win. Score must be exactly 1-0 or 0-1
    if (!((scoreA === 1 && scoreB === 0) || (scoreA === 0 && scoreB === 1))) {
      return "For a Best of 1 (BO1) series, the final score must be exactly 1-0 or 0-1 (first to 1 win).";
    }
  } else if (normFormat === "BO3") {
    // Best of 3: First to 2 wins. Score must be exactly 2-0, 2-1, 0-2, or 1-2
    const isValidBO3 = 
      (scoreA === 2 && (scoreB === 0 || scoreB === 1)) ||
      (scoreB === 2 && (scoreA === 0 || scoreA === 1));
    if (!isValidBO3) {
      return "For a Best of 3 (BO3) series, the final score must be 2-0 or 2-1 (first to 2 wins).";
    }
  } else if (normFormat === "BO5") {
    // Best of 5: First to 3 wins. Score must be exactly 3-0, 3-1, 3-2, etc.
    const isValidBO5 = 
      (scoreA === 3 && (scoreB === 0 || scoreB === 1 || scoreB === 2)) ||
      (scoreB === 3 && (scoreA === 0 || scoreA === 1 || scoreA === 2));
    if (!isValidBO5) {
      return "For a Best of 5 (BO5) series, the final score must be 3-0, 3-1, or 3-2 (first to 3 wins).";
    }
  } else if (normFormat === "BO7") {
    // Best of 7: First to 4 wins. Score must be exactly 4-0, 4-1, 4-2, or 4-3
    const isValidBO7 = 
      (scoreA === 4 && (scoreB >= 0 && scoreB <= 3)) ||
      (scoreB === 4 && (scoreA >= 0 && scoreA <= 3));
    if (!isValidBO7) {
      return "For a Best of 7 (BO7) series, the final score must be 4-0, 4-1, 4-2, or 4-3 (first to 4 wins).";
    }
  } else {
    // Fallback/Single Match
    if (scoreA === scoreB && !allowDraws) {
      return "Tie scores are not permitted in tournament brackets. Please resolve with a tie-breaker.";
    }
  }

  return null;
}

/**
 * Checks whether a given format string is a Best-Of series format (BO1, BO3, BO5, BO7).
 */
export function isBestOfFormat(format?: string): boolean {
  if (!format) return false;
  const f = format.toUpperCase().trim();
  return f === "BO1" || f === "BO3" || f === "BO5" || f === "BO7";
}

/**
 * Universal resolver for match format across all tournament formats and stages.
 * Tournament-level rules are the default source of truth, unless a match-specific
 * or stage-specific override is explicitly configured.
 */
export function resolveEffectiveMatchFormat(
  match?: any,
  tournament?: any,
  canonicalRules?: CanonicalGameRules
): string {
  // 1. Explicit Grand Final BO5 override
  const isGFMatch = match?.bracketType === "grand_final" ||
    (match as any)?.bracketSide === "GRAND_FINAL" ||
    Boolean((match as any)?.isGrandFinalReset);
  const useBO5GF = Boolean(
    tournament?.useBO5GrandFinal ||
    tournament?.ruleSet?.useBO5GrandFinal ||
    tournament?.options?.useBO5GrandFinal
  );
  if (isGFMatch && useBO5GF) {
    return "BO5";
  }

  // 2. Explicit match-level format override (if configured on the match and not empty)
  const rawMatchFmt = (match?.matchFormat as string) || "";
  if (rawMatchFmt && isBestOfFormat(rawMatchFmt)) {
    return rawMatchFmt;
  }

  // 3. Stage-level format override (if explicitly configured on the stage)
  const matchStageId = (match as any)?.stageId ||
    (match as any)?.swissRound?.stageId ||
    (match as any)?.roundRobinRound?.stageId;
  if (matchStageId && Array.isArray(tournament?.stages)) {
    const stage = tournament.stages.find((s: any) => s.id === matchStageId);
    if (stage?.options?.matchFormat) return stage.options.matchFormat;
    if (stage?.matchFormat) return stage.matchFormat;
  }

  // 4. Tournament-level rules (Authoritative default source of truth)
  const tourneyRuleSetFmt = tournament?.ruleSet?.matchFormat;
  if (tourneyRuleSetFmt && tourneyRuleSetFmt !== "") {
    return tourneyRuleSetFmt;
  }
  const tourneyDefaultFmt = tournament?.defaultMatchFormat || tournament?.matchFormat;
  if (tourneyDefaultFmt && tourneyDefaultFmt !== "") {
    return tourneyDefaultFmt;
  }

  // 5. If match has an explicit non-empty format (e.g. "Single Match"), respect it
  if (rawMatchFmt && rawMatchFmt !== "") {
    return rawMatchFmt;
  }

  // 6. Game canonical catalog fallback
  const canonical = canonicalRules || (tournament?.game ? resolveGameRules(tournament.game) : null);
  if (canonical?.supportsBestOf && canonical?.defaultMatchFormat) {
    return canonical.defaultMatchFormat;
  }

  return canonical?.defaultMatchFormat || "Single Match";
}

/**
 * Resolves the sub-unit type (MAP, SET, ROUND, GAME) for Best-Of series scoring.
 * For any BO1/BO3/BO5/BO7 format, subUnitType defaults to GAME if not specified as MAP, SET, or ROUND.
 */
export function resolveSubUnitType(
  format?: string,
  gameTitle?: string,
  canonicalRules?: CanonicalGameRules
): SubUnitType {
  const canonical = canonicalRules || (gameTitle ? resolveGameRules(gameTitle) : null);
  if (canonical?.subUnitType && canonical.subUnitType !== "NONE") {
    return canonical.subUnitType;
  }
  if (isBestOfFormat(format)) {
    return "GAME";
  }
  return "NONE";
}

/**
 * Iterates through rounds and populates the matchFormat on each match
 * based on canonical game rules and grand final configurations.
 */
export function populateMatchFormats(
  rounds: any[],
  supportsBestOf: boolean | undefined,
  defaultFormat: string | undefined,
  useBO5GrandFinal: boolean | undefined,
  gameTitle?: string
): any[] {
  // If gameTitle is provided, resolve against canonical rules
  const canonical = gameTitle ? resolveGameRules(gameTitle) : null;
  // For predefined catalog games, the canonical catalog is authoritative and cannot be bypassed.
  // For custom games, use the explicitly configured supportsBestOf flag.
  const isBestOfSupported = (canonical && !canonical.isCustom)
    ? canonical.supportsBestOf
    : (supportsBestOf !== undefined ? supportsBestOf : (defaultFormat ? isBestOfFormat(defaultFormat) : false));

  const defFormat = isBestOfSupported
    ? (defaultFormat || canonical?.defaultMatchFormat || "BO3")
    : "Single Match";

  const useBO5 = isBestOfSupported && !!useBO5GrandFinal;
  const totalRounds = rounds.length;

  return rounds.map((round, rIndex) => {
    const isFinalRound = (rIndex + 1) === totalRounds;
    const formatForRound = (!isBestOfSupported)
      ? "Single Match"
      : (useBO5 && isFinalRound)
        ? "BO5"
        : defFormat;

    return {
      ...round,
      matches: (round.matches || []).map((m: any) => ({
        ...m,
        matchFormat: formatForRound
      }))
    };
  });
}

