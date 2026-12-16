/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Tournament, Match } from "../types";

/**
 * Searches across all stages, rounds, playoff rounds, and groups in a tournament
 * to find the matching Match object by id or matchId.
 */
export function findMatchInTournament(
  tournament: Tournament | null | undefined,
  matchId: string | null | undefined
): Match | null {
  if (!tournament || !matchId) return null;

  // 1. Direct matches array (if present on tournament model)
  if (Array.isArray((tournament as any).matches)) {
    const found = (tournament as any).matches.find(
      (m: any) => m && (m.id === matchId || m.matchId === matchId)
    );
    if (found) return found;
  }

  // 2. Bracket rounds
  if (Array.isArray(tournament.rounds)) {
    for (const round of tournament.rounds) {
      if (Array.isArray(round?.matches)) {
        const found = round.matches.find(
          (m: any) => m && (m.id === matchId || m.matchId === matchId)
        );
        if (found) return found;
      }
    }
  }

  // 3. Playoff rounds
  if (Array.isArray(tournament.playoffRounds)) {
    for (const round of tournament.playoffRounds) {
      if (Array.isArray(round?.matches)) {
        const found = round.matches.find(
          (m: any) => m && (m.id === matchId || m.matchId === matchId)
        );
        if (found) return found;
      }
    }
  }

  // 4. Groups
  if (Array.isArray(tournament.groups)) {
    for (const group of tournament.groups) {
      if (Array.isArray(group?.rounds)) {
        for (const round of group.rounds) {
          if (Array.isArray(round?.matches)) {
            const found = round.matches.find(
              (m: any) => m && (m.id === matchId || m.matchId === matchId)
            );
            if (found) return found;
          }
        }
      }
      if (Array.isArray((group as any)?.matches)) {
        const found = (group as any).matches.find(
          (m: any) => m && (m.id === matchId || m.matchId === matchId)
        );
        if (found) return found;
      }
    }
  }

  // 5. Multi-stage stages
  if (Array.isArray((tournament as any).stages)) {
    for (const stage of (tournament as any).stages) {
      if (Array.isArray(stage?.rounds)) {
        for (const round of stage.rounds) {
          if (Array.isArray(round?.matches)) {
            const found = round.matches.find(
              (m: any) => m && (m.id === matchId || m.matchId === matchId)
            );
            if (found) return found;
          }
        }
      }
      if (Array.isArray(stage?.groups)) {
        for (const group of stage.groups) {
          if (Array.isArray(group?.rounds)) {
            for (const round of group.rounds) {
              if (Array.isArray(round?.matches)) {
                const found = round.matches.find(
                  (m: any) => m && (m.id === matchId || m.matchId === matchId)
                );
                if (found) return found;
              }
            }
          }
          if (Array.isArray((group as any)?.matches)) {
            const found = (group as any).matches.find(
              (m: any) => m && (m.id === matchId || m.matchId === matchId)
            );
            if (found) return found;
          }
        }
      }
    }
  }

  return null;
}
