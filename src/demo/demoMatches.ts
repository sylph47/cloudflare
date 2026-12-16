/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Match, MatchStatus, BracketType } from "../types";

// Helper to create basic match object
export const createDemoMatch = (
  id: string,
  roundNumber: number,
  roundName: string,
  matchIndex: number,
  playerAId?: string,
  playerBId?: string,
  playerAName?: string,
  playerBName?: string,
  status: MatchStatus = MatchStatus.READY,
  scoreA?: number,
  scoreB?: number,
  winnerAOrB?: 'A' | 'B' | 'draw',
  winnerId?: string,
  bracketType: BracketType = 'winners'
): Match => {
  return {
    id,
    roundNumber,
    roundName,
    matchIndex,
    playerAId,
    playerBId,
    playerAName,
    playerBName,
    scoreA,
    scoreB,
    winnerAOrB,
    winnerId,
    status,
    bracketType,
    date: "2026-07-12",
    time: "18:00",
    referee: "Marcus Aurelius",
    screenshots: [],
    isWalkover: false,
    isForfeit: false
  };
};

export const demoMatches = {
  // We will define structured match collections here if needed.
};
