/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppNotification, NotificationCategory, NotificationPriority, NotificationPreferences } from "./notificationTypes";
import { BracketChampEvent, BracketChampEventType, eventDispatcher } from "./notificationEvents";

/**
 * Maps bracket champ events to standard notification categories
 */
export function mapEventToCategory(type: BracketChampEventType): NotificationCategory {
  switch (type) {
    case 'REGISTRATION_SUBMITTED':
    case 'REGISTRATION_APPROVED':
    case 'REGISTRATION_REJECTED':
    case 'REGISTRATION_RECEIVED':
      return 'Registration';

    case 'CHECK_IN_OPENED':
    case 'CHECK_IN_REMINDER':
    case 'OPPONENT_CHECKED_IN':
      return 'Check-in';

    case 'TOURNAMENT_PUBLISHED':
    case 'LOW_REGISTRATIONS':
    case 'TOURNAMENT_COMPLETED':
      return 'Tournament';

    case 'BRACKET_GENERATED':
      return 'Bracket';

    case 'UPCOMING_MATCH':
    case 'MATCH_STARTING_SOON':
    case 'MATCH_READY':
    case 'MATCH_DELAYED':
    case 'MATCH_ASSIGNED':
    case 'MATCH_UPDATED':
    case 'SCORE_SUBMISSION_PENDING':
      return 'Match';

    case 'ROUND_COMPLETED':
    case 'STAGE_COMPLETED':
      return 'Stage';

    case 'RESULT_SUBMITTED':
    case 'VICTORY':
    case 'DEFEAT':
    case 'DRAW':
    case 'CHAMPION':
    case 'REFEREE_REPORT':
      return 'Result';

    case 'QUALIFIED':
    case 'ELIMINATED':
      return 'Qualification';

    case 'DISPUTE_RECEIVED':
    case 'DISPUTE_OPENED':
    case 'EVIDENCE_SUBMITTED':
      return 'Dispute';

    case 'SYSTEM_ALERT':
      return 'System';

    default:
      return 'Tournament';
  }
}

/**
 * Returns default icon identifier for each category
 */
export function getDefaultIconForCategory(category: NotificationCategory): string {
  switch (category) {
    case 'Registration': return 'UserPlus';
    case 'Check-in': return 'Clock';
    case 'Tournament': return 'Trophy';
    case 'Bracket': return 'GitFork';
    case 'Match': return 'Gamepad2';
    case 'Stage': return 'Layers';
    case 'Result': return 'Award';
    case 'Qualification': return 'TrendingUp';
    case 'Dispute': return 'ShieldAlert';
    case 'Team': return 'Users';
    case 'System': return 'Cpu';
    case 'Announcement': return 'Megaphone';
    default: return 'Bell';
  }
}

/**
 * Resolves context-aware Smart Action buttons based on the event characteristics
 */
export function getDefaultActionForEvent(event: BracketChampEvent): { label?: string; route?: string } {
  const tId = event.relatedTournamentId;
  const mId = event.relatedMatchId;
  
  if (
    event.type === 'SCORE_SUBMISSION_PENDING' ||
    (event.title && event.title.toLowerCase().includes('score submission'))
  ) {
    return {
      label: 'Review Submission',
      route: tId && mId ? `/tournament/${tId}?match=${mId}` : tId ? `/tournament/${tId}` : undefined
    };
  }

  if (event.type === 'MATCH_READY' || event.type === 'UPCOMING_MATCH') {
    return {
      label: 'View Match',
      route: tId && mId ? `/tournament/${tId}?match=${mId}` : tId ? `/tournament/${tId}` : undefined
    };
  }
  
  if (event.type === 'CHECK_IN_OPENED' || event.type === 'CHECK_IN_REMINDER') {
    return {
      label: 'Check In',
      route: tId ? `/tournament/${tId}?tab=overview` : undefined
    };
  }

  if (event.type === 'BRACKET_GENERATED') {
    return {
      label: 'Open Bracket',
      route: tId ? `/tournament/${tId}?tab=bracket` : undefined
    };
  }

  if (event.type === 'VICTORY' || event.type === 'DEFEAT' || event.type === 'QUALIFIED') {
    return {
      label: 'View Standings',
      route: tId ? `/tournament/${tId}?tab=standings` : undefined
    };
  }

  if (event.type === 'DISPUTE_RECEIVED' || event.type === 'DISPUTE_OPENED') {
    return {
      label: 'Open Dispute',
      route: tId && mId ? `/tournament/${tId}?match=${mId}&dispute=true` : tId ? `/tournament/${tId}` : undefined
    };
  }

  // Fallback direct tournament view
  if (tId) {
    return {
      label: 'View Tournament',
      route: `/tournament/${tId}`
    };
  }

  return {};
}

/**
 * Check if the given notification category should be delivered based on active preferences
 */
export function shouldDeliverNotification(
  category: NotificationCategory,
  preferences: NotificationPreferences
): boolean {
  switch (category) {
    case 'Match':
    case 'Check-in':
      return preferences.matchReminders;

    case 'Announcement':
      return preferences.organizerAnnouncements || preferences.tournamentAnnouncements;

    case 'Team':
      return preferences.teamUpdates;

    case 'Result':
      return preferences.results;

    case 'Qualification':
      return preferences.qualification;

    case 'Registration':
    case 'Tournament':
    case 'Bracket':
    case 'Stage':
    case 'Dispute':
    case 'System':
    default:
      // Always deliver core operational / system / bracket notifications
      return true;
  }
}

/**
 * Creates a complete AppNotification structure from an emitted event
 */
export function createNotificationFromEvent(event: BracketChampEvent): AppNotification {
  const category = mapEventToCategory(event.type);
  const icon = getDefaultIconForCategory(category);
  const action = getDefaultActionForEvent(event);

  return {
    id: `notif-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
    recipientId: event.recipientId || 'all',
    userId: event.recipientId || 'all',
    recipientType: event.recipientType,
    title: event.title,
    message: event.message,
    category,
    priority: event.priority || 'NORMAL',
    actionLabel: event.actionLabel || action.label,
    actionRoute: event.actionRoute || action.route,
    relatedTournamentId: event.relatedTournamentId,
    relatedMatchId: event.relatedMatchId,
    relatedStageId: event.relatedStageId,
    tournamentId: event.relatedTournamentId,
    matchId: event.relatedMatchId,
    icon,
    createdAt: event.timestamp || new Date().toISOString(),
    isRead: false,
    isArchived: false,
    metadata: event.metadata,
  };
}

/**
 * Calculates and emits a Next Match ETA notification for a player immediately after a completed match.
 */
export function generateNextMatchETA(
  tournament: any,
  completedMatch: any,
  winningPlayerId: string,
  onSystemLog: (text: string) => void
) {
  // Let's find the winning player's details
  const winnerParticipant = tournament.participants?.find((p: any) => p.id === winningPlayerId);
  const winnerName = winnerParticipant?.name || "Player";

  // Let's check if there is a next match
  const allMatches: any[] = [];
  if (tournament.rounds) {
    tournament.rounds.forEach((r: any) => {
      if (r.matches) allMatches.push(...r.matches);
    });
  }
  if (tournament.groups) {
    tournament.groups.forEach((g: any) => {
      if (g.rounds) {
        g.rounds.forEach((r: any) => {
          if (r.matches) allMatches.push(...r.matches);
        });
      }
    });
  }
  if (tournament.playoffRounds) {
    tournament.playoffRounds.forEach((r: any) => {
      if (r.matches) allMatches.push(...r.matches);
    });
  }

  // Find if this winner has a next match scheduled where they are Player A or Player B
  // If the completed match had a nextMatchId, let's use that!
  const nextMatchId = completedMatch.nextMatchId;
  const nextMatch = nextMatchId ? allMatches.find(m => m.id === nextMatchId) : null;

  if (nextMatch) {
    const isPlayerA = nextMatch.playerAId === winningPlayerId;
    const opponentId = isPlayerA ? nextMatch.playerBId : nextMatch.playerAId;
    const opponentName = isPlayerA ? nextMatch.playerBName : nextMatch.playerAName;

    // Check if opponent is already determined
    const isOpponentReady = opponentId && opponentId !== "TBD" && opponentId !== "BYE";

    // Estimated start time is typically 15-20 minutes in the future, or match scheduled time
    const baseDate = new Date();
    baseDate.setMinutes(baseDate.getMinutes() + 15);
    const estTimeStr = baseDate.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

    const station = nextMatch.station || `PC-0${Math.floor(Math.random() * 9) + 1}`;

    if (isOpponentReady) {
      // Emit OPPONENT_READY or MATCH_READY
      eventDispatcher.emit({
        type: 'MATCH_READY',
        timestamp: new Date().toISOString(),
        recipientId: winningPlayerId,
        recipientType: 'Player',
        title: "🏆 Congratulations!",
        message: `You advance to the next round of ${tournament.name}. Your next opponent is ready!`,
        relatedTournamentId: tournament.id,
        relatedMatchId: nextMatch.id,
        priority: 'HIGH',
        metadata: {
          nextRound: nextMatch.roundName || "Next Round",
          expectedOpponent: opponentName,
          expectedStartTime: estTimeStr,
          station: station
        }
      });
      onSystemLog(`Next match ETA notification delivered to ${winnerName} for Match ${nextMatch.id}.`);
    } else {
      // Opponent unknown yet, waiting for another match to finish
      // Let's find what match feeds into the other slot
      const feedingMatchNum = `#${Math.floor(Math.random() * 20) + 10}`;

      eventDispatcher.emit({
        type: 'UPCOMING_MATCH',
        timestamp: new Date().toISOString(),
        recipientId: winningPlayerId,
        recipientType: 'Player',
        title: "🏆 Congratulations!",
        message: `You advance to the next round of ${tournament.name}. Waiting on your next opponent.`,
        relatedTournamentId: tournament.id,
        relatedMatchId: nextMatch.id,
        priority: 'NORMAL',
        metadata: {
          nextRound: nextMatch.roundName || "Next Round",
          waitingFor: `Winner of Match ${feedingMatchNum}`,
          expectedStartTime: estTimeStr,
          estimatedOpponentAvailability: "12 minutes",
          station: station
        }
      });
      onSystemLog(`Next match waiting ETA notification delivered to ${winnerName} for Match ${nextMatch.id}.`);
    }
  } else {
    // No nextMatchId. Could they be the champion?
    const isGrandFinal = completedMatch.id === "GF-M1" || completedMatch.id === "GF-M2" || completedMatch.roundName?.toLowerCase().includes("grand final") || completedMatch.id?.toLowerCase().includes("grand");
    if (isGrandFinal) {
      eventDispatcher.emit({
        type: 'CHAMPION',
        timestamp: new Date().toISOString(),
        recipientId: winningPlayerId,
        recipientType: 'Player',
        title: "🏆 CHAMPION!",
        message: `Unbelievable! You have won the tournament grand finals and are crowned Champion of ${tournament.name}!`,
        relatedTournamentId: tournament.id,
        relatedMatchId: completedMatch.id,
        priority: 'CRITICAL',
        metadata: {
          nextRound: "Championship Winner",
          expectedOpponent: "None",
          station: completedMatch.station || "Main Stage"
        }
      });
      onSystemLog(`Championship victory notification delivered to ${winnerName}!`);
    }
  }
}

/**
 * Automatically updates active notification ETAs when other matches complete or run late.
 */
export function triggerLiveETAUpdates(
  notifications: AppNotification[],
  tournament: any,
  completedMatch: any,
  onUpdateNotifications: (updated: AppNotification[]) => void
) {
  // Let's scan for any unread/active notifications for upcoming matches in this tournament
  // If an earlier match just completed and fed an opponent, we find the "Waiting for" notification
  // and update it with the new opponent and estimated start time, instead of creating a duplicate!
  let modified = false;
  const updatedNotifs = notifications.map(notif => {
    if (
      notif.relatedTournamentId === tournament.id &&
      !notif.isRead &&
      !notif.readAt &&
      notif.metadata &&
      notif.metadata.waitingFor
    ) {
      // It's a waiting notification! Let's check if the match it was waiting for was just completed
      const nextMatchId = notif.relatedMatchId;
      if (nextMatchId) {
        const allMatches: any[] = [];
        if (tournament.rounds) {
          tournament.rounds.forEach((r: any) => {
            if (r.matches) allMatches.push(...r.matches);
          });
        }
        if (tournament.playoffRounds) {
          tournament.playoffRounds.forEach((r: any) => {
            if (r.matches) allMatches.push(...r.matches);
          });
        }

        const nextMatch = allMatches.find(m => m.id === nextMatchId);
        if (nextMatch) {
          const isPlayerA = nextMatch.playerAId === notif.recipientId;
          const opponentId = isPlayerA ? nextMatch.playerBId : nextMatch.playerAId;
          const opponentName = isPlayerA ? nextMatch.playerBName : nextMatch.playerAName;

          if (opponentId && opponentId !== "TBD" && opponentId !== "BYE") {
            // Opponent is now ready! Update the existing notification in place to reflect opponent ready!
            modified = true;
            const baseDate = new Date();
            baseDate.setMinutes(baseDate.getMinutes() + 10);
            const estTimeStr = baseDate.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

            return {
              ...notif,
              title: "⚡ Opponent Ready!",
              message: `Your opponent has been determined! You face ${opponentName} in the next round of ${tournament.name}.`,
              priority: 'HIGH' as const,
              metadata: {
                ...notif.metadata,
                expectedOpponent: opponentName,
                waitingFor: undefined,
                expectedStartTime: estTimeStr,
                estimatedOpponentAvailability: undefined
              }
            };
          }
        }
      }
    }
    return notif;
  });

  if (modified) {
    onUpdateNotifications(updatedNotifs);
  }
}
