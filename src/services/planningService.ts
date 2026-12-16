/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface ScheduleEvent {
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // Formatted display time, e.g. "10:00 AM"
  startTime?: string;
  endTime?: string;
  duration: number; // in minutes
  description: string;
  courtOrVenue?: string;
  matchId?: string;
}

export interface ScheduledMatchItem {
  matchId: string;
  roundNumber: number;
  matchIndex: number;
  matchNumber?: number;
  date: string; // YYYY-MM-DD
  startTime: string; // "10:00 AM"
  endTime: string; // "11:35 AM"
  scheduledStart: string; // ISO string
  scheduledEnd: string; // ISO string
  courtOrVenue?: string;
  durationMinutes: number;
}

export interface ScheduleSuggestion {
  summary: string;
  startDate: string;
  startTime: string;
  totalDurationMinutes: number;
  timeline: ScheduleEvent[];
  recommendations: string[];
  scheduledMatches: ScheduledMatchItem[];
}

export interface PlanningInputMatch {
  id: string;
  roundNumber: number;
  matchIndex?: number;
  matchNumber?: number;
  roundName?: string;
  bracketType?: string;
  matchFormat?: string;
  playerAName?: string;
  playerBName?: string;
  slotAFromMatchId?: string;
  slotBFromMatchId?: string;
}

export interface PlanningInput {
  tournamentFormat: string;
  numParticipants: number;
  numStages?: number;
  bestOf: string;
  matchDuration?: number;
  breakDuration: number;
  checkInDuration?: number;
  startDate: string; // Required YYYY-MM-DD
  startTime: string; // Required HH:mm
  game?: string;
  category?: string;
  availableCourts?: number;
  venueNames?: string[];
  matches?: PlanningInputMatch[];
}

export interface PlanningProvider {
  generateSchedule(input: PlanningInput): Promise<ScheduleSuggestion>;
}

/**
 * Returns realistic game-specific match duration estimates accounting for BO1, BO3, and BO5 series.
 * Prevents generic, unrealistic 30-minute durations for BO3 esports and sporting events.
 */
export function getGameEstimatedMatchDuration(
  gameNameOrId?: string,
  bestOf?: string | number
): number {
  const norm = (gameNameOrId || "").toLowerCase().trim();
  const boStr = String(bestOf || "BO3").toUpperCase();
  const isBO1 = boStr.includes("BO1") || boStr === "1" || boStr === "SINGLE MATCH";
  const isBO5 = boStr.includes("BO5") || boStr === "5";
  const isBO3 = !isBO1 && !isBO5;

  // Tactical Shooters (Valorant, CS2, CS:GO, Rainbow Six, Overwatch)
  if (
    norm.includes("valorant") ||
    norm.includes("counter-strike") ||
    norm.includes("cs2") ||
    norm.includes("cs:go") ||
    norm.includes("csgo") ||
    norm.includes("rainbow") ||
    norm.includes("overwatch")
  ) {
    if (isBO1) return 40;
    if (isBO5) return 160;
    return 95; // BO3 realistic duration (~35m per map + map vetos/breaks)
  }

  // MOBAs (League of Legends, Dota 2, Wild Rift, Mobile Legends, Smite)
  if (
    norm.includes("league") ||
    norm.includes("lol") ||
    norm.includes("dota") ||
    norm.includes("wild rift") ||
    norm.includes("mobile legends") ||
    norm.includes("smite")
  ) {
    if (isBO1) return 35;
    if (isBO5) return 150;
    return 90; // BO3 realistic duration (~32m per game + drafting)
  }

  // Fighting Games (Street Fighter 6, Tekken 8, Mortal Kombat)
  if (
    norm.includes("fighter") ||
    norm.includes("tekken") ||
    norm.includes("mortal") ||
    norm.includes("brawl")
  ) {
    if (isBO1) return 10;
    if (isBO5) return 40;
    return 25; // BO3 fighting game duration
  }

  // Fast Arcade / Arena Sports (Rocket League)
  if (
    norm.includes("rocket")
  ) {
    if (isBO1) return 12;
    if (isBO5) return 45;
    return 25;
  }

  // Sports & Football Simulators (FIFA / EA FC, eFootball, Football)
  if (
    norm.includes("fifa") ||
    norm.includes("fc") ||
    norm.includes("efootball") ||
    norm.includes("football") ||
    norm.includes("soccer")
  ) {
    if (isBO1) return 25;
    if (isBO5) return 80;
    return 50;
  }

  // Real-world Physical Sports
  if (norm.includes("tennis")) {
    if (isBO1) return 45;
    if (isBO5) return 180;
    return 100;
  }
  if (norm.includes("basketball")) {
    return 60;
  }
  if (
    norm.includes("badminton") ||
    norm.includes("table tennis") ||
    norm.includes("ping pong") ||
    norm.includes("pickleball")
  ) {
    if (isBO1) return 25;
    if (isBO5) return 60;
    return 40;
  }

  // Battle Royale / Strategy / Card games (Apex Legends, Fortnite, Chess, Hearthstone, TFT)
  if (
    norm.includes("apex") ||
    norm.includes("fortnite") ||
    norm.includes("pubg") ||
    norm.includes("warzone") ||
    norm.includes("chess") ||
    norm.includes("hearthstone") ||
    norm.includes("tft")
  ) {
    if (isBO1) return 25;
    if (isBO5) return 90;
    return 60;
  }

  // Canonical Default Fallback
  if (isBO1) return 35;
  if (isBO5) return 130;
  return 75; // Realistic default BO3 duration
}

/**
 * Format a Date object into a readable 12-hour string (e.g., "10:30 AM")
 */
export function formatDisplayTime(date: Date): string {
  const h = date.getHours();
  const min = date.getMinutes();
  const ampm = h >= 12 ? "PM" : "AM";
  const displayHour = h % 12 === 0 ? 12 : h % 12;
  const displayMin = min.toString().padStart(2, "0");
  return `${displayHour}:${displayMin} ${ampm}`;
}

/**
 * Format Date into YYYY-MM-DD
 */
export function formatDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Deterministic rule-based scheduling provider.
 * Guarantees dated schedules, round dependency preservation, and resource allocation.
 */
export class DeterministicPlanningProvider implements PlanningProvider {
  public async generateSchedule(input: PlanningInput): Promise<ScheduleSuggestion> {
    const {
      tournamentFormat,
      numParticipants,
      startTime,
      startDate,
      bestOf,
      breakDuration = 10,
      checkInDuration = 15,
      game,
      availableCourts = 1,
      venueNames = [],
      matches = []
    } = input;

    if (!startDate || !startDate.trim()) {
      throw new Error("Tournament start date is required. Please select a calendar date.");
    }
    if (!startTime || !startTime.trim()) {
      throw new Error("Tournament start time is required. Please specify a start time.");
    }

    // Parse start date and time
    const [startHour, startMin] = startTime.split(":").map(s => parseInt(s, 10) || 0);
    const [year, month, day] = startDate.split("-").map(s => parseInt(s, 10));
    
    if (isNaN(year) || isNaN(month) || isNaN(day)) {
      throw new Error(`Invalid tournament start date format: ${startDate}. Expected YYYY-MM-DD.`);
    }

    // Construct base start timestamp (local timezone)
    const baseDate = new Date(year, month - 1, day, startHour, startMin, 0, 0);
    if (isNaN(baseDate.getTime())) {
      throw new Error("Invalid start date and time specified.");
    }

    // Calculate game match duration
    const defaultDuration = input.matchDuration && input.matchDuration > 0
      ? input.matchDuration
      : getGameEstimatedMatchDuration(game, bestOf);

    // Prepare court/venue identifiers
    const numCourts = Math.max(1, availableCourts);
    const resolvedVenues: string[] = [];
    for (let c = 0; c < numCourts; c++) {
      if (venueNames[c] && venueNames[c].trim()) {
        resolvedVenues.push(venueNames[c].trim());
      } else {
        resolvedVenues.push(numCourts > 1 ? `Court ${c + 1}` : "Main Arena");
      }
    }

    const timeline: ScheduleEvent[] = [];
    const scheduledMatches: ScheduledMatchItem[] = [];

    // 1. Opening & Check-In Event
    let currentMs = baseDate.getTime();
    const checkInStart = new Date(currentMs);
    const checkInEnd = new Date(currentMs + checkInDuration * 60 * 1000);
    
    timeline.push({
      title: "Opening & Team Check-In",
      date: formatDateString(checkInStart),
      time: formatDisplayTime(checkInStart),
      startTime: formatDisplayTime(checkInStart),
      endTime: formatDisplayTime(checkInEnd),
      duration: checkInDuration,
      description: "Registration check, player identity verification, and lobby configuration."
    });

    currentMs = checkInEnd.getTime();

    // 2. Schedule Matches
    // If real matches were passed, schedule them respecting round dependencies
    if (matches && matches.length > 0) {
      // Group matches by round number
      const roundsMap = new Map<number, PlanningInputMatch[]>();
      matches.forEach(m => {
        const rNum = m.roundNumber || 1;
        if (!roundsMap.has(rNum)) roundsMap.set(rNum, []);
        roundsMap.get(rNum)!.push(m);
      });

      const sortedRounds = Array.from(roundsMap.keys()).sort((a, b) => a - b);

      // Track availability per court in ms
      const courtFreeTimes: number[] = new Array(numCourts).fill(currentMs);

      for (let rIdx = 0; rIdx < sortedRounds.length; rIdx++) {
        const roundNum = sortedRounds[rIdx];
        const roundMatches = roundsMap.get(roundNum)!;

        // Earliest this round can start is after all previous round matches ended + intermission
        const roundEarliestStart = Math.max(currentMs, ...courtFreeTimes);
        
        // Reset all courts to at least this round's earliest start
        for (let c = 0; c < numCourts; c++) {
          if (courtFreeTimes[c] < roundEarliestStart) {
            courtFreeTimes[c] = roundEarliestStart;
          }
        }

        const roundStartTime = new Date(roundEarliestStart);
        let roundLatestEnd = roundEarliestStart;

        for (const m of roundMatches) {
          // Find court that frees up earliest
          let selectedCourtIdx = 0;
          let minCourtTime = courtFreeTimes[0];
          for (let c = 1; c < numCourts; c++) {
            if (courtFreeTimes[c] < minCourtTime) {
              minCourtTime = courtFreeTimes[c];
              selectedCourtIdx = c;
            }
          }

          // Specific match duration (accounting for BO5 in finals if applicable)
          const isFinalRound = rIdx === sortedRounds.length - 1;
          const matchFmt = m.matchFormat || (isFinalRound ? (bestOf === "BO5" ? "BO5" : bestOf) : bestOf);
          const matchDuration = getGameEstimatedMatchDuration(game, matchFmt);

          const matchStartMs = courtFreeTimes[selectedCourtIdx];
          const matchEndMs = matchStartMs + matchDuration * 60 * 1000;
          
          courtFreeTimes[selectedCourtIdx] = matchEndMs;
          if (matchEndMs > roundLatestEnd) {
            roundLatestEnd = matchEndMs;
          }

          const matchStartDate = new Date(matchStartMs);
          const matchEndDate = new Date(matchEndMs);

          scheduledMatches.push({
            matchId: m.id,
            roundNumber: roundNum,
            matchIndex: m.matchIndex ?? 0,
            matchNumber: m.matchNumber,
            date: formatDateString(matchStartDate),
            startTime: formatDisplayTime(matchStartDate),
            endTime: formatDisplayTime(matchEndDate),
            scheduledStart: matchStartDate.toISOString(),
            scheduledEnd: matchEndDate.toISOString(),
            courtOrVenue: resolvedVenues[selectedCourtIdx],
            durationMinutes: matchDuration
          });
        }

        const roundEndDate = new Date(roundLatestEnd);
        const roundName = roundMatches[0]?.roundName || `Round ${roundNum}`;

        timeline.push({
          title: `${roundName} Matches`,
          date: formatDateString(roundStartTime),
          time: formatDisplayTime(roundStartTime),
          startTime: formatDisplayTime(roundStartTime),
          endTime: formatDisplayTime(roundEndDate),
          duration: Math.round((roundLatestEnd - roundEarliestStart) / 60000),
          description: `${roundMatches.length} concurrent matches across ${Math.min(numCourts, roundMatches.length)} venue/court lanes (${bestOf} series).`
        });

        // Add Intermission / Break before next round if more rounds follow
        if (rIdx < sortedRounds.length - 1 && breakDuration > 0) {
          const breakStartMs = roundLatestEnd;
          const breakEndMs = breakStartMs + breakDuration * 60 * 1000;
          const breakStartDate = new Date(breakStartMs);
          const breakEndDate = new Date(breakEndMs);

          timeline.push({
            title: `Intermission & Strategy Break (Round ${roundNum})`,
            date: formatDateString(breakStartDate),
            time: formatDisplayTime(breakStartDate),
            startTime: formatDisplayTime(breakStartDate),
            endTime: formatDisplayTime(breakEndDate),
            duration: breakDuration,
            description: "Warm-ups, tactical reviews, and referee roster transitions."
          });

          currentMs = breakEndMs;
          for (let c = 0; c < numCourts; c++) {
            courtFreeTimes[c] = currentMs;
          }
        } else {
          currentMs = roundLatestEnd;
        }
      }
    } else {
      // Synthetic fallback simulation if matches haven't been seeded yet
      const roundsCount = tournamentFormat.includes("Round Robin")
        ? Math.max(3, numParticipants - 1)
        : Math.ceil(Math.log2(numParticipants || 4)) || 3;

      for (let r = 1; r <= roundsCount; r++) {
        const roundStart = new Date(currentMs);
        const roundEnd = new Date(currentMs + defaultDuration * 60 * 1000);

        timeline.push({
          title: `Round ${r} Matches`,
          date: formatDateString(roundStart),
          time: formatDisplayTime(roundStart),
          startTime: formatDisplayTime(roundStart),
          endTime: formatDisplayTime(roundEnd),
          duration: defaultDuration,
          description: `Concurrent matches for Round ${r} (${bestOf} series).`
        });

        currentMs = roundEnd.getTime();

        if (r < roundsCount && breakDuration > 0) {
          const breakStart = new Date(currentMs);
          const breakEnd = new Date(currentMs + breakDuration * 60 * 1000);
          timeline.push({
            title: `Intermission / Break`,
            date: formatDateString(breakStart),
            time: formatDisplayTime(breakStart),
            startTime: formatDisplayTime(breakStart),
            endTime: formatDisplayTime(breakEnd),
            duration: breakDuration,
            description: "Strategy adjustments, lobby synchronization, and general rest."
          });
          currentMs = breakEnd.getTime();
        }
      }
    }

    // 3. Grand Finals & Awards Ceremony Event
    const awardsDuration = 30;
    const awardsStart = new Date(currentMs);
    const awardsEnd = new Date(currentMs + awardsDuration * 60 * 1000);
    timeline.push({
      title: "Championship Awards Ceremony",
      date: formatDateString(awardsStart),
      time: formatDisplayTime(awardsStart),
      startTime: formatDisplayTime(awardsStart),
      endTime: formatDisplayTime(awardsEnd),
      duration: awardsDuration,
      description: "Trophy presentations, MVP recognition, and official closing."
    });

    const totalDurationMinutes = Math.round((awardsEnd.getTime() - baseDate.getTime()) / 60000);
    const totalHours = Math.floor(totalDurationMinutes / 60);
    const totalMins = totalDurationMinutes % 60;

    return {
      summary: `Tournament scheduled on ${formatDateString(baseDate)} starting at ${formatDisplayTime(baseDate)}. Estimated runtime: ${totalHours}h ${totalMins}m across ${numCourts} court${numCourts > 1 ? "s" : ""}. Game-specific match duration: ${defaultDuration} mins (${bestOf}) with ${breakDuration}m breaks.`,
      startDate: formatDateString(baseDate),
      startTime: formatDisplayTime(baseDate),
      totalDurationMinutes,
      timeline,
      recommendations: [
        `Strict round dependency enforced: each subsequent round begins only after all predecessor matches conclude and players rest.`,
        `Estimated match durations calibrated for ${game || "competitive tournament"} ${bestOf} series (${defaultDuration}m per series).`,
        `Assigned ${numCourts} concurrent play lane${numCourts > 1 ? "s" : ""} to minimize idle waiting and bottlenecks.`
      ],
      scheduledMatches
    };
  }
}

/**
 * Service Layer coordinating scheduling operations.
 */
export class PlanningService {
  private activeProvider: PlanningProvider;

  constructor() {
    this.activeProvider = new DeterministicPlanningProvider();
  }

  public setProvider(provider: PlanningProvider) {
    this.activeProvider = provider;
  }

  public generateSchedule(input: PlanningInput): Promise<ScheduleSuggestion> {
    return this.activeProvider.generateSchedule(input);
  }
}

export const planningService = new PlanningService();
