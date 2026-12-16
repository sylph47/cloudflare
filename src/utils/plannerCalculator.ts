/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type TournamentFormatType = "single" | "double" | "robin" | "swiss" | "battle_royale";

export interface PlannerInputs {
  format: TournamentFormatType;
  participants: number;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  matchDuration: number;
  breakTime: number;
  stations: number;
  mapsCount?: number;
}

export interface PlannerResult {
  totalMatches: number;
  eventDays: number;
  availableHours: number;
  requiredHours: number;
  feasibility: "Comfortable" | "Tight" | "Needs Adjustment";
  suggestions: string[];
  swissRounds?: number;
}

export function parseTimeToMinutes(timeStr: string): number {
  if (!timeStr || typeof timeStr !== "string") return 0;
  const [h, m] = timeStr.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function calculatePlanner(inputs: PlannerInputs): PlannerResult {
  const {
    format,
    participants,
    startDate,
    endDate,
    startTime,
    endTime,
    matchDuration,
    breakTime,
    stations,
    mapsCount,
  } = inputs;

  // 1. Calculate Event Days
  const dStart = new Date(startDate + "T00:00:00");
  const dEnd = new Date(endDate + "T00:00:00");
  const diffTime = dEnd.getTime() - dStart.getTime();
  const eventDays = Math.max(1, Math.floor(diffTime / (1000 * 60 * 60 * 24)) + 1);

  // 2. Calculate Available Hours
  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);
  const dailyMinutes = Math.max(0, endMin - startMin);
  const totalAvailableMinutes = eventDays * dailyMinutes;
  const availableHours = totalAvailableMinutes / 60;

  // 3. Calculate Matches & Swiss Rounds
  let totalMatches = 0;
  let swissRounds: number | undefined;

  if (format === "battle_royale") {
    totalMatches = mapsCount || 1;
  } else if (participants >= 2) {
    switch (format) {
      case "single":
        totalMatches = participants - 1;
        break;
      case "double":
        totalMatches = participants * 2 - 2;
        break;
      case "robin":
        totalMatches = (participants * (participants - 1)) / 2;
        break;
      case "swiss":
        swissRounds = Math.max(1, Math.ceil(Math.log2(participants)));
        totalMatches = swissRounds * Math.floor(participants / 2);
        break;
    }
  }

  // 4. Calculate Required Runtime
  const matchCycleMinutes = matchDuration + breakTime;
  const totalMinutesRequired = totalMatches * matchCycleMinutes;
  const activeStations = Math.max(1, stations);
  const requiredHours = totalMinutesRequired / activeStations / 60;

  // 5. Determine Feasibility
  let feasibility: "Comfortable" | "Tight" | "Needs Adjustment" = "Comfortable";
  const suggestions: string[] = [];

  if (participants < 2) {
    feasibility = "Comfortable";
  } else if (requiredHours > availableHours) {
    feasibility = "Needs Adjustment";
    suggestions.push("Increase available stations (courts/tables/setups) to run more parallel matches.");
    suggestions.push("Extend daily start/end times or add more calendar event days.");
    suggestions.push("Reduce the average match duration or break time to fit the timeline.");
  } else if (requiredHours >= availableHours * 0.8) {
    feasibility = "Tight";
    suggestions.push("Consider adding 1-2 extra stations/venues as a buffer for match delays.");
    suggestions.push("Be careful with match start buffers; any delays can cause schedules to overrun.");
  }

  return {
    totalMatches,
    eventDays,
    availableHours,
    requiredHours,
    feasibility,
    suggestions,
    swissRounds,
  };
}
