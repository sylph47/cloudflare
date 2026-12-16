/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { emitMatchEvent, BracketChampEvent, eventDispatcher } from "../notificationEvents";

/**
 * Emits an event when a match begins officiating/starts
 */
export const emitMatchStarted = (tournamentId: string, matchId: string, competitors: string, refereeName: string) => {
  emitMatchEvent(
    'MATCH_UPDATED',
    'all',
    'Player',
    `🎮 Match Started`,
    `Official ${refereeName} has started the match: ${competitors}. Watch live!`,
    tournamentId,
    matchId,
    'NORMAL',
    { status: 'LIVE', startedAt: new Date().toISOString() }
  );
};

/**
 * Emits an event when a match is paused by an official
 */
export const emitMatchPaused = (tournamentId: string, matchId: string, competitors: string, reason: string, refereeName: string) => {
  emitMatchEvent(
    'MATCH_UPDATED',
    'all',
    'Player',
    `⏸ Match Paused`,
    `Official ${refereeName} paused the match (${competitors}). Reason: ${reason}`,
    tournamentId,
    matchId,
    'NORMAL',
    { status: 'PAUSED', reason, pausedAt: new Date().toISOString() }
  );
};

/**
 * Emits an event when a match is resumed
 */
export const emitMatchResumed = (tournamentId: string, matchId: string, competitors: string, refereeName: string) => {
  emitMatchEvent(
    'MATCH_UPDATED',
    'all',
    'Player',
    `▶ Match Resumed`,
    `Official ${refereeName} resumed the match: ${competitors}.`,
    tournamentId,
    matchId,
    'NORMAL',
    { status: 'LIVE', resumedAt: new Date().toISOString() }
  );
};

/**
 * Emits an event when a match is delayed
 */
export const emitMatchDelayed = (tournamentId: string, matchId: string, competitors: string, reason: string, refereeName: string) => {
  emitMatchEvent(
    'MATCH_DELAYED',
    'all',
    'Player',
    `⚠ Match Delayed`,
    `Match (${competitors}) has been delayed. Reason: ${reason} (reported by ${refereeName})`,
    tournamentId,
    matchId,
    'HIGH',
    { status: 'DELAYED', reason, delayedAt: new Date().toISOString() }
  );
};

/**
 * Emits an event when a match is cancelled (notifies Organizer for approval)
 */
export const emitMatchCancelRequested = (tournamentId: string, matchId: string, competitors: string, reason: string, refereeName: string) => {
  emitMatchEvent(
    'SYSTEM_ALERT',
    'organizer',
    'Organizer',
    `🚫 Match Cancel Requested`,
    `Official ${refereeName} requested to cancel Match ${matchId} (${competitors}). Reason: ${reason}`,
    tournamentId,
    matchId,
    'HIGH',
    { request: 'CANCEL', reason, refereeName }
  );
};

/**
 * Emits an event when a match is completed
 */
export const emitMatchCompleted = (tournamentId: string, matchId: string, competitors: string, finalScore: string, winnerName: string, refereeName: string) => {
  emitMatchEvent(
    'RESULT_SUBMITTED',
    'all',
    'Player',
    `🏆 Match Completed`,
    `Official ${refereeName} marked match complete! Winner: ${winnerName} (${finalScore})`,
    tournamentId,
    matchId,
    'NORMAL',
    { status: 'COMPLETED', finalScore, winnerName }
  );
};

/**
 * Emits an incident report alert to organizers
 */
export const emitIncidentReported = (tournamentId: string, matchId: string, type: string, description: string, priority: string, refereeName: string) => {
  eventDispatcher.emit({
    type: 'DISPUTE_OPENED',
    timestamp: new Date().toISOString(),
    recipientId: 'organizer',
    recipientType: 'Organizer',
    title: `🚨 Incident Reported (Priority: ${priority})`,
    message: `Official ${refereeName} filed a ${type} incident for Match ${matchId}: "${description}"`,
    relatedTournamentId: tournamentId,
    relatedMatchId: matchId,
    priority: priority as any,
    metadata: { type, description, refereeName }
  });
};

/**
 * Emits an event for competitor status change when critical (e.g. Disqualified or Late)
 */
export const emitCompetitorStatusAlert = (tournamentId: string, matchId: string, playerName: string, status: string, refereeName: string) => {
  const isHighPriority = status === 'DISQUALIFIED' || status === 'ABSENT';
  emitMatchEvent(
    'SYSTEM_ALERT',
    'organizer',
    'Organizer',
    `👤 Player Status Alert: ${status}`,
    `Official ${refereeName} marked player "${playerName}" as ${status} in Match ${matchId}.`,
    tournamentId,
    matchId,
    isHighPriority ? 'HIGH' : 'NORMAL',
    { playerName, status, refereeName }
  );
};
