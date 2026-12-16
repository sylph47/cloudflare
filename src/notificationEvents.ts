/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type BracTracEventType =
  // Player Events
  | 'REGISTRATION_SUBMITTED'
  | 'REGISTRATION_APPROVED'
  | 'REGISTRATION_REJECTED'
  | 'CHECK_IN_OPENED'
  | 'CHECK_IN_REMINDER'
  | 'BRACKET_GENERATED'
  | 'UPCOMING_MATCH'
  | 'MATCH_STARTING_SOON'
  | 'MATCH_READY'
  | 'OPPONENT_CHECKED_IN'
  | 'MATCH_DELAYED'
  | 'RESULT_SUBMITTED'
  | 'VICTORY'
  | 'DEFEAT'
  | 'DRAW'
  | 'QUALIFIED'
  | 'ELIMINATED'
  | 'CHAMPION'
  | 'TOURNAMENT_COMPLETED'
  // Organizer Events
  | 'REGISTRATION_RECEIVED'
  | 'LOW_REGISTRATIONS'
  | 'TOURNAMENT_PUBLISHED'
  | 'ROUND_COMPLETED'
  | 'STAGE_COMPLETED'
  | 'DISPUTE_RECEIVED'
  | 'REFEREE_REPORT'
  | 'SCORE_SUBMISSION_PENDING'
  // Referee Events
  | 'MATCH_ASSIGNED'
  | 'MATCH_UPDATED'
  | 'EVIDENCE_SUBMITTED'
  | 'DISPUTE_OPENED'
  // General System
  | 'SYSTEM_ALERT';

export type BracketChampEventType = BracTracEventType;

export interface BracTracEvent {
  type: BracTracEventType;
  timestamp: string;
  recipientId?: string; // Target user or "all" / "organizer"
  recipientType: 'Player' | 'Organizer' | 'Referee';
  title: string;
  message: string;
  relatedTournamentId?: string;
  relatedMatchId?: string;
  relatedStageId?: string;
  priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';
  actionLabel?: string;
  actionRoute?: string;
  metadata?: Record<string, any>;
}

export type BracketChampEvent = BracTracEvent;

type EventCallback = (event: BracTracEvent) => void;

class BracTracEventDispatcher {
  private listeners: Map<string, Set<EventCallback>> = new Map();

  /**
   * Subscribe to a specific event type, or '*' for all events
   */
  public on(eventType: string, callback: EventCallback): () => void {
    if (!this.listeners.has(eventType)) {
      this.listeners.set(eventType, new Set());
    }
    this.listeners.get(eventType)!.add(callback);

    // Return an unsubscribe function for React cleanup
    return () => this.off(eventType, callback);
  }

  /**
   * Unsubscribe from an event type
   */
  public off(eventType: string, callback: EventCallback): void {
    const set = this.listeners.get(eventType);
    if (set) {
      set.delete(callback);
      if (set.size === 0) {
        this.listeners.delete(eventType);
      }
    }
  }

  /**
   * Emit an event to all subscribers
   */
  public emit(event: BracTracEvent): void {
    const formattedEvent: BracTracEvent = {
      ...event,
      timestamp: event.timestamp || new Date().toISOString(),
      priority: event.priority || 'NORMAL',
    };

    // Notify specific type listeners
    const typeListeners = this.listeners.get(event.type);
    if (typeListeners) {
      typeListeners.forEach(cb => {
        try { cb(formattedEvent); } catch (e) { console.error("Event callback error:", e); }
      });
    }

    // Notify wildcard '*' listeners
    const wildcardListeners = this.listeners.get('*');
    if (wildcardListeners) {
      wildcardListeners.forEach(cb => {
        try { cb(formattedEvent); } catch (e) { console.error("Event wildcard callback error:", e); }
      });
    }
  }
}

export const eventDispatcher = new BracTracEventDispatcher();

// Decoupled Helper Functions to easily emit events throughout the app:

export function emitTournamentEvent(
  type: BracketChampEventType,
  recipientId: string,
  recipientType: 'Player' | 'Organizer' | 'Referee',
  title: string,
  message: string,
  tournamentId: string,
  priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL',
  metadata?: Record<string, any>
) {
  eventDispatcher.emit({
    type,
    timestamp: new Date().toISOString(),
    recipientId,
    recipientType,
    title,
    message,
    relatedTournamentId: tournamentId,
    priority,
    metadata,
  });
}

export function emitMatchEvent(
  type: BracketChampEventType,
  recipientId: string,
  recipientType: 'Player' | 'Organizer' | 'Referee',
  title: string,
  message: string,
  tournamentId: string,
  matchId: string,
  priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL',
  metadata?: Record<string, any>
) {
  eventDispatcher.emit({
    type,
    timestamp: new Date().toISOString(),
    recipientId,
    recipientType,
    title,
    message,
    relatedTournamentId: tournamentId,
    relatedMatchId: matchId,
    priority,
    metadata,
  });
}

export function emitRegistrationEvent(
  type: BracketChampEventType,
  recipientId: string,
  recipientType: 'Player' | 'Organizer' | 'Referee',
  title: string,
  message: string,
  tournamentId: string,
  priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL',
  metadata?: Record<string, any>
) {
  eventDispatcher.emit({
    type,
    timestamp: new Date().toISOString(),
    recipientId,
    recipientType,
    title,
    message,
    relatedTournamentId: tournamentId,
    priority,
    metadata,
  });
}

export function emitStageEvent(
  type: BracketChampEventType,
  recipientId: string,
  recipientType: 'Player' | 'Organizer' | 'Referee',
  title: string,
  message: string,
  tournamentId: string,
  stageId: string,
  priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL',
  metadata?: Record<string, any>
) {
  eventDispatcher.emit({
    type,
    timestamp: new Date().toISOString(),
    recipientId,
    recipientType,
    title,
    message,
    relatedTournamentId: tournamentId,
    relatedStageId: stageId,
    priority,
    metadata,
  });
}
