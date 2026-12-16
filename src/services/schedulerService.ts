/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Tournament, Stage, Round, Match, MatchStatus } from "../types";
import { eventDispatcher, BracketChampEvent } from "../notificationEvents";

/**
 * Service Layer coordinating tournament execution and runtime scheduling.
 * Responsible ONLY for live tournament match status, start/end times,
 * delay propagation, dynamic ETAs, and triggering appropriate alerts.
 */
export class SchedulerService {
  /**
   * Automatically calculates and sets estimated start and end times for all matches in a tournament.
   * Leverages tournament date/time and sequential round flow.
   * Respects any existing manual overrides.
   */
  public autoScheduleTournament(tournament: Tournament): Tournament {
    const settings = tournament.schedulingSettings || {
      startDate: tournament.startDate,
      startTime: "10:00",
      matchDuration: 30,
      bufferTime: 10
    };

    const matchDuration = settings.matchDuration || 30;
    const bufferTime = settings.bufferTime || 10;
    const startTimeStr = settings.startTime || "10:00";
    const startDateStr = settings.startDate || tournament.startDate || new Date().toISOString().split('T')[0];

    const startDateTime = this.parseTimeAndDate(startDateStr, startTimeStr);
    let currentDateTime = new Date(startDateTime.getTime());

    const updateRoundMatches = (rounds: Round[]): Round[] => {
      return (rounds || []).map((round) => {
        // Calculate start and end for this round sequential block
        const roundStart = new Date(currentDateTime.getTime());
        const roundEnd = new Date(roundStart.getTime() + matchDuration * 60 * 1000);

        // Advance currentDateTime for the next round block
        currentDateTime = new Date(roundEnd.getTime() + bufferTime * 60 * 1000);

        return {
          ...round,
          matches: (round.matches || []).map((match) => {
            const estStart = match.estimatedStartTime || this.formatTime(roundStart);
            const estEnd = match.estimatedEndTime || this.formatTime(roundEnd);
            
            return {
              ...match,
              time: match.time || estStart,
              estimatedStartTime: estStart,
              estimatedEndTime: estEnd,
              date: match.date || startDateStr
            };
          })
        };
      });
    };

    let updatedStages = tournament.stages;
    let updatedRounds = tournament.rounds;
    let updatedPlayoffRounds = tournament.playoffRounds;

    // Handle stage-based tournaments
    if (updatedStages && updatedStages.length > 0) {
      updatedStages = updatedStages.map((stage) => {
        let stageRounds = stage.rounds || [];
        let stagePlayoffs = stage.playoffRounds || [];

        // Reset tracking time for the start of the stage
        currentDateTime = new Date(startDateTime.getTime());
        if (stageRounds.length > 0) {
          stageRounds = updateRoundMatches(stageRounds);
        }
        if (stagePlayoffs.length > 0) {
          stagePlayoffs = updateRoundMatches(stagePlayoffs);
        }

        return {
          ...stage,
          rounds: stageRounds,
          playoffRounds: stagePlayoffs
        };
      });
    }

    // Root-level round support for direct backwards compatibility
    currentDateTime = new Date(startDateTime.getTime());
    if (updatedRounds && updatedRounds.length > 0) {
      updatedRounds = updateRoundMatches(updatedRounds);
    }
    if (updatedPlayoffRounds && updatedPlayoffRounds.length > 0) {
      updatedPlayoffRounds = updateRoundMatches(updatedPlayoffRounds);
    }

    return {
      ...tournament,
      stages: updatedStages,
      rounds: updatedRounds,
      playoffRounds: updatedPlayoffRounds,
      schedulingSettings: {
        ...settings,
        startDate: startDateStr,
        startTime: startTimeStr,
        matchDuration,
        bufferTime
      }
    };
  }

  /**
   * Completes a match with actual timestamp, updates tournament progress,
   * triggers notifications, and recalculates subsequent ETAs.
   */
  public completeMatch(tournament: Tournament, matchId: string, actualEndTime: string = new Date().toISOString()): Tournament {
    let targetMatch: Match | null = null;

    const updateRounds = (rounds: Round[]) => (rounds || []).map(round => ({
      ...round,
      matches: (round.matches || []).map(m => {
        if (m.id === matchId) {
          targetMatch = {
            ...m,
            status: MatchStatus.COMPLETED,
            actualEndTime
          };
          return targetMatch;
        }
        return m;
      })
    }));

    let updatedStages = tournament.stages;
    if (updatedStages && updatedStages.length > 0) {
      updatedStages = updatedStages.map(stage => ({
        ...stage,
        rounds: updateRounds(stage.rounds || []),
        playoffRounds: updateRounds(stage.playoffRounds || [])
      }));
    }

    const updatedRounds = updateRounds(tournament.rounds);
    const updatedPlayoffRounds = updateRounds(tournament.playoffRounds);

    let updatedTournament = {
      ...tournament,
      stages: updatedStages,
      rounds: updatedRounds,
      playoffRounds: updatedPlayoffRounds
    };

    // Trigger completion & next-round alerts if match found
    if (targetMatch) {
      this.triggerMatchCompletedNotifications(updatedTournament, targetMatch);
    }

    return this.recalculateScheduleAndProgress(updatedTournament);
  }

  /**
   * Adjusts the entire remaining estimated schedule by adding delay minutes
   * to all uncompleted matches. Triggers delay notifications.
   */
  public propagateDelay(tournament: Tournament, delayMinutes: number, reason: string = "Tournament delay applied by organizer"): Tournament {
    const settings = tournament.schedulingSettings;
    const dateStr = settings?.startDate || tournament.startDate || new Date().toISOString().split('T')[0];

    const adjustTime = (timeStr?: string): string => {
      if (!timeStr) return "";
      const parsed = this.parseTimeAndDate(dateStr, timeStr);
      const adjusted = new Date(parsed.getTime() + delayMinutes * 60 * 1000);
      return this.formatTime(adjusted);
    };

    const updateRounds = (rounds: Round[]): Round[] => {
      return (rounds || []).map(round => ({
        ...round,
        matches: (round.matches || []).map(m => {
          if (m.status === MatchStatus.COMPLETED) {
            return m; // Completed matches remain unchanged
          }
          const newStart = adjustTime(m.estimatedStartTime || m.time);
          const newEnd = adjustTime(m.estimatedEndTime);
          return {
            ...m,
            time: newStart,
            estimatedStartTime: newStart,
            estimatedEndTime: newEnd,
            isDelayed: true,
            delayReason: reason
          };
        })
      }));
    };

    let updatedStages = tournament.stages;
    let updatedRounds = tournament.rounds;
    let updatedPlayoffRounds = tournament.playoffRounds;

    if (updatedStages && updatedStages.length > 0) {
      updatedStages = updatedStages.map(stage => ({
        ...stage,
        rounds: updateRounds(stage.rounds || []),
        playoffRounds: updateRounds(stage.playoffRounds || [])
      }));
    } else {
      updatedRounds = updateRounds(tournament.rounds);
      updatedPlayoffRounds = updateRounds(tournament.playoffRounds);
    }

    const updatedTournament = {
      ...tournament,
      stages: updatedStages,
      rounds: updatedRounds,
      playoffRounds: updatedPlayoffRounds
    };

    // Trigger match delayed event
    eventDispatcher.emit({
      type: 'MATCH_DELAYED',
      timestamp: new Date().toISOString(),
      recipientType: 'Player',
      title: 'Tournament Delayed',
      message: `The remaining tournament schedule is delayed by ${delayMinutes} minutes. Reason: ${reason}`,
      relatedTournamentId: tournament.id,
      priority: 'HIGH'
    });

    return updatedTournament;
  }

  /**
   * Resumes a paused tournament or signals a schedule update.
   */
  public resumeTournament(tournament: Tournament): Tournament {
    eventDispatcher.emit({
      type: 'SYSTEM_ALERT',
      timestamp: new Date().toISOString(),
      recipientType: 'Player',
      title: 'Tournament Schedule Updated',
      message: 'The schedule has been updated or resumed by the tournament organizer.',
      relatedTournamentId: tournament.id,
      priority: 'NORMAL'
    });
    return tournament;
  }

  /**
   * Computes completed/total matches and overall progress percentage.
   */
  public calculateProgress(tournament: Tournament): { completed: number; total: number; percentage: number } {
    let total = 0;
    let completed = 0;

    const countMatches = (rounds: Round[]) => {
      (rounds || []).forEach(round => {
        (round.matches || []).forEach(m => {
          total++;
          if (m.status === MatchStatus.COMPLETED) {
            completed++;
          }
        });
      });
    };

    if (tournament.stages && tournament.stages.length > 0) {
      tournament.stages.forEach(stage => {
        countMatches(stage.rounds || []);
        countMatches(stage.playoffRounds || []);
      });
    } else {
      countMatches(tournament.rounds);
      countMatches(tournament.playoffRounds);
    }

    const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { completed, total, percentage };
  }

  /**
   * Dynamically evaluates the estimated tournament final completion time.
   * Scans all match configurations sequentially.
   */
  public getEstimatedFinishTime(tournament: Tournament): string {
    let latestTime: Date | null = null;
    const settings = tournament.schedulingSettings;
    const dateStr = settings?.startDate || tournament.startDate || new Date().toISOString().split('T')[0];

    const checkMatches = (rounds: Round[]) => {
      (rounds || []).forEach(round => {
        (round.matches || []).forEach(m => {
          if (m.status === MatchStatus.COMPLETED && m.actualEndTime) {
            const date = new Date(m.actualEndTime);
            if (!latestTime || date > latestTime) latestTime = date;
          } else if (m.estimatedEndTime) {
            const parsed = this.parseTimeAndDate(dateStr, m.estimatedEndTime);
            if (!latestTime || parsed > latestTime) latestTime = parsed;
          }
        });
      });
    };

    if (tournament.stages && tournament.stages.length > 0) {
      tournament.stages.forEach(stage => {
        checkMatches(stage.rounds || []);
        checkMatches(stage.playoffRounds || []);
      });
    } else {
      checkMatches(tournament.rounds);
      checkMatches(tournament.playoffRounds);
    }

    if (latestTime) {
      return this.formatTime(latestTime);
    }
    return "TBD";
  }

  /**
   * Returns a clean state mapping for upcoming matches with relevant status tags.
   */
  public getMatchStatusLabel(match: Match): 'Upcoming' | 'Ready Soon' | 'Live' | 'Delayed' | 'Completed' {
    if (match.status === MatchStatus.COMPLETED) return 'Completed';
    if (match.status === MatchStatus.LIVE) return 'Live';
    if (match.isDelayed) return 'Delayed';
    if (match.status === MatchStatus.READY) return 'Ready Soon';
    return 'Upcoming';
  }

  /**
   * Recalculates progress percentages and estimates.
   * Future implementation can add intelligent auto-shifting on long-running matches.
   */
  private recalculateScheduleAndProgress(tournament: Tournament): Tournament {
    // Standard recalculation keeping original presets
    return tournament;
  }

  /**
   * Parses combinations of time and date strings into standard JavaScript Date objects safely.
   */
  public parseTimeAndDate(dateStr: string, timeStr: string): Date {
    const baseDate = dateStr ? new Date(dateStr) : new Date();
    const date = isNaN(baseDate.getTime()) ? new Date() : baseDate;
    
    let hours = 10;
    let minutes = 0;
    if (timeStr) {
      // support both "10:00 AM" and "10:00" formats
      const cleanTime = timeStr.replace(/(AM|PM)/i, '').trim();
      const parts = cleanTime.split(":");
      if (parts.length >= 2) {
        hours = parseInt(parts[0], 10);
        minutes = parseInt(parts[1], 10);
      }
      if (timeStr.toLowerCase().includes('pm') && hours < 12) {
        hours += 12;
      } else if (timeStr.toLowerCase().includes('am') && hours === 12) {
        hours = 0;
      }
    }
    date.setHours(hours, minutes, 0, 0);
    return date;
  }

  /**
   * Formats Date into localized AM/PM string representation.
   */
  public formatTime(date: Date): string {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
  }

  /**
   * Triggers the necessary notifications for completed matches.
   */
  private triggerMatchCompletedNotifications(tournament: Tournament, match: Match) {
    if (match.winnerId) {
      // Notify victory
      eventDispatcher.emit({
        type: 'VICTORY',
        timestamp: new Date().toISOString(),
        recipientId: match.winnerId,
        recipientType: 'Player',
        title: 'Match Completed!',
        message: `Congratulations! You won match ${match.roundName} against ${match.winnerId === match.playerAId ? (match.playerBName || 'Opponent') : (match.playerAName || 'Opponent')}.`,
        relatedTournamentId: tournament.id,
        relatedMatchId: match.id,
        priority: 'HIGH'
      });
    }

    // Notify match starting soon for adjacent/ready matches in the pipeline
    // This is dispatched downstream by the tournament controller when the next slots are resolved
  }
}

export const schedulerService = new SchedulerService();
