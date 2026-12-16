/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { resolveGameRules } from "./gameRules";
import { GAME_CATALOG } from "../data/gameCatalog";
import { Tournament, TournamentFormat } from "../types";

/**
 * Authoritative domain rule to determine whether a tournament is online / esports
 * versus offline / in-person.
 *
 * Product requirement: Online tournaments and esports must not expose or use
 * physical resources such as Table 1, Table 2, booths, courts, or similar venue assignments.
 */
export function isOnlineOrEsportsTournament(
  tournament?: Partial<Tournament> | {
    category?: string;
    game?: string;
    gameTitle?: string;
    arena?: string;
    arenaType?: string;
    venue?: string;
    location?: string;
    isOnline?: boolean;
    format?: any;
    scoringPreset?: string;
    competitionMode?: string;
    mode?: string;
    settings?: { isOnline?: boolean; venueType?: string; [key: string]: any } | null;
    metadata?: { venue?: string; [key: string]: any } | null;
    [key: string]: any;
  } | null
): boolean {
  if (!tournament) return false;

  // 1. Explicit boolean flag if configured
  if (tournament.isOnline === true) return true;
  if (tournament.isOnline === false) return false;
  if ((tournament as any).settings?.isOnline === true) return true;
  if ((tournament as any).settings?.isOnline === false) return false;
  if ((tournament as any).settings?.venueType === 'online') return true;
  if ((tournament as any).settings?.venueType === 'offline' || (tournament as any).settings?.venueType === 'in_person') return false;

  // 2. Tournament category check (ESPORTS is always online/esports)
  const cat = (tournament.category || "").toUpperCase();
  if (cat === "ESPORTS" || cat === "ESPORT") return true;

  // 3. Venue or location field explicitly indicates online
  const venueStr = (
    tournament.venue ||
    tournament.metadata?.venue ||
    (tournament as any).settings?.venue ||
    tournament.location ||
    ""
  ).toLowerCase();
  if (
    venueStr.includes("online") ||
    venueStr.includes("remote server") ||
    venueStr.includes("remote") ||
    venueStr.includes("virtual") ||
    venueStr.includes("discord") ||
    venueStr.includes("twitch") ||
    venueStr.includes("internet")
  ) {
    return true;
  }

  // 4. Arena or ArenaType checks (Battle Royale, Duel, Squad are digital esports arenas)
  const arena = (tournament.arena || tournament.arenaType || "").toUpperCase();
  if (arena === "BATTLE_ROYALE" || arena === "DUEL" || arena === "SQUAD") {
    return true;
  }

  // 5. Tournament format check (Battle Royale format is digital esports)
  const formatStr = String(tournament.format || "").toUpperCase();
  if (formatStr.includes("BATTLE ROYALE") || tournament.format === TournamentFormat.BATTLE_ROYALE) {
    return true;
  }

  // 6. Competition mode / scoringPreset check
  const compMode = String((tournament as any).competitionMode || (tournament as any).mode || "").toLowerCase();
  if (compMode.includes("online") || compMode.includes("esport")) {
    return true;
  }
  if ((tournament as any).scoringPreset === 'Esports') {
    return true;
  }

  // 7. Game resolution through canonical catalog
  const gameName = (tournament as any).game || (tournament as any).gameTitle;
  if (gameName) {
    const rules = resolveGameRules(gameName, tournament.category);
    if (rules.category === "ESPORTS" || rules.rawCategory === "Esports") {
      return true;
    }
    if (cat === "SPORTS" && rules.category === "SPORTS") {
      return false;
    }

    const catalogEntry = GAME_CATALOG.find(
      (g) =>
        g.name.toLowerCase() === gameName.toLowerCase() ||
        g.id.toLowerCase() === gameName.toLowerCase()
    );
    if (catalogEntry) {
      if (catalogEntry.category === "Esports") return true;
      if (catalogEntry.platform === "Online") return true;
      if (catalogEntry.category === "Sports" || catalogEntry.platform === "Sport") return false;
    }
  }

  // Explicit Sports category is offline / in-person unless overridden by venue
  if (cat === "SPORTS") return false;

  return false;
}

/**
 * Returns available physical resources for a tournament.
 * For online tournaments or esports, always returns an empty list
 * to prevent physical resources from being offered or applied.
 * For offline/in-person tournaments, returns the configured resources
 * or established default ["Table 1", "Table 2", "Table 3"].
 */
export function getAvailableTournamentResources(
  tournament?: Partial<Tournament> | null
): string[] {
  if (!tournament) return [];
  if (isOnlineOrEsportsTournament(tournament)) {
    return [];
  }
  return tournament.resources && tournament.resources.length > 0
    ? tournament.resources
    : ["Table 1", "Table 2", "Table 3"];
}
