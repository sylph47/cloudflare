/**
 * Game Catalog API Service
 * Fetches the authoritative game catalog from the NestJS + PostgreSQL backend.
 */

import { apiGet } from "../../api/client";
import { API_ENDPOINTS } from "../../api/endpoints";
import {
  GameCategory,
  GameMetadata,
  replaceCatalogFromBackend,
  isGameCatalogHydratedFromApi,
} from "../../data/gameCatalog";
import { ResultEntryType, ScoreRule, SubUnitType, TournamentFormat } from "../../types";

export interface BackendCompetitionMode {
  name: string;
  playersPerEntry: number;
  teamBased: boolean;
}

export interface BackendGameCatalogItem {
  id: string;
  name: string;
  active?: boolean;
  sortOrder?: number;
  category: string;
  secondaryCategories?: string[];
  playerType: "INDIVIDUAL" | "TEAM" | string;
  defaultTeamSize?: number | null;
  minTeamSize?: number | null;
  defaultSubstituteLimit?: number;
  maxSubstitutes?: number;
  supportsTeams?: boolean;
  competitionModes?: BackendCompetitionMode[];
  supportedFormats?: string[];
  minParticipants?: number;
  maxParticipants?: number;
  icon?: string;
  supportsBestOf?: boolean;
  defaultMatchFormat?: string;
  allowedMatchFormats?: string[];
  scoreRule?: string;
  subUnitType?: string;
  resultEntryType?: string;
  arenaType?: string | null;
  platform?: string | null;
  aliases?: string[];
}

export interface BackendGameCatalogResponse {
  games: BackendGameCatalogItem[];
  aliases?: Record<string, string>;
  total?: number;
}

function mapCategory(raw?: string): GameCategory {
  if (raw === "Esports" || raw === "Board Games" || raw === "Card Games" || raw === "Sports") {
    return raw;
  }
  return "Sports";
}

function mapBackendGameToMetadata(item: BackendGameCatalogItem): GameMetadata {
  const playerType = item.playerType === "TEAM" ? "TEAM" : "INDIVIDUAL";
  const supportsBestOf = Boolean(item.supportsBestOf);
  const rawDefaultFmt = item.defaultMatchFormat;
  const defaultMatchFormat: "BO1" | "BO3" | "BO5" | "Single Match" =
    rawDefaultFmt === "BO1" || rawDefaultFmt === "BO3" || rawDefaultFmt === "BO5" || rawDefaultFmt === "Single Match"
      ? rawDefaultFmt
      : supportsBestOf
        ? "BO3"
        : "Single Match";

  return {
    id: item.id,
    name: item.name,
    active: item.active !== false,
    sortOrder: item.sortOrder,
    category: mapCategory(item.category),
    secondaryCategories: Array.isArray(item.secondaryCategories)
      ? item.secondaryCategories.map(mapCategory)
      : undefined,
    playerType,
    defaultTeamSize: item.defaultTeamSize ?? (playerType === "TEAM" ? 5 : 1),
    minTeamSize: item.minTeamSize ?? null,
    defaultSubstituteLimit: item.defaultSubstituteLimit ?? item.maxSubstitutes ?? 0,
    supportsTeams: item.supportsTeams ?? playerType === "TEAM",
    competitionModes: Array.isArray(item.competitionModes) ? item.competitionModes : undefined,
    supportedFormats: (Array.isArray(item.supportedFormats)
      ? item.supportedFormats
      : [TournamentFormat.SINGLE_ELIMINATION]) as TournamentFormat[],
    minParticipants: item.minParticipants ?? 4,
    maxParticipants: item.maxParticipants ?? 64,
    icon: item.icon || "Gamepad2",
    supportsBestOf,
    defaultMatchFormat,
    allowedMatchFormats: Array.isArray(item.allowedMatchFormats) && item.allowedMatchFormats.length > 0
      ? (item.allowedMatchFormats as ("BO1" | "BO3" | "BO5" | "BO7" | "Single Match")[])
      : supportsBestOf
        ? ["Single Match", "BO1", "BO3", "BO5"]
        : ["Single Match"],
    scoreRule: (item.scoreRule || "NUMERIC_SCORE") as ScoreRule,
    subUnitType: (item.subUnitType || "GAME") as SubUnitType,
    resultEntryType: (item.resultEntryType || item.scoreRule || "NUMERIC_SCORE") as ResultEntryType,
    arenaType: item.arenaType || undefined,
    platform: (item.platform || undefined) as GameMetadata["platform"],
  };
}

let inFlightHydration: Promise<GameMetadata[] | null> | null = null;

export const gameService = {
  async listGames(category?: string): Promise<{ games: GameMetadata[]; aliases?: Record<string, string> }> {
    const response = await apiGet<BackendGameCatalogResponse | BackendGameCatalogItem[]>(
      API_ENDPOINTS.GAMES.BASE,
      category ? { params: { category } } : undefined
    );

    const rawGames = Array.isArray(response)
      ? response
      : Array.isArray(response?.games)
        ? response.games
        : [];
    const aliases = !Array.isArray(response) ? response?.aliases : undefined;

    return {
      games: rawGames.map(mapBackendGameToMetadata),
      aliases,
    };
  },

  async getGame(idOrAlias: string): Promise<GameMetadata> {
    const item = await apiGet<BackendGameCatalogItem>(API_ENDPOINTS.GAMES.BY_ID(idOrAlias));
    return mapBackendGameToMetadata(item);
  },
};

export async function hydrateGameCatalogFromBackend(force = false): Promise<GameMetadata[] | null> {
  if (!force && isGameCatalogHydratedFromApi()) {
    return null;
  }
  if (!force && inFlightHydration) {
    return inFlightHydration;
  }

  inFlightHydration = (async () => {
    try {
      const { games, aliases } = await gameService.listGames();
      if (games.length > 0) {
        replaceCatalogFromBackend(games, aliases);
        return games;
      }
      return null;
    } catch (error: any) {
      console.warn("[GameCatalog] Failed to fetch catalog from backend API, retaining fallback definitions:", error?.message || error);
      return null;
    } finally {
      inFlightHydration = null;
    }
  })();

  return inFlightHydration;
}
