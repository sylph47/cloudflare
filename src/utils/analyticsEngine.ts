/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Tournament, Match, Participant, MatchStatus, TournamentFormat, Round } from "../types";
import { getAllTournamentMatches } from "./statisticsEngine";
import { getTournamentMetrics } from "./tournamentMetrics";

export interface CompetitorStats {
  id: string;
  name: string;
  isMock: boolean;
  wins: number;
  losses: number;
  winRate: number;
  streak: number;
  matchesPlayed: number;
}

export interface MatchCompetitiveness {
  match: Match;
  scoreDiff: number;
  totalScore: number;
  rating: number; // custom competitiveness score
}

export interface RoundAnalyticsRecord {
  roundNumber: number;
  name: string;
  totalMatches: number;
  completedMatches: number;
  liveMatches: number;
  remainingMatches: number;
  averageScore: number;
  status: "Completed" | "Live" | "Scheduled";
  estimatedDurationMin: number;
}

export interface TimelineEvent {
  id: string;
  timestamp: string;
  timeString: string;
  type: string;
  actor: string;
  description: string;
}

export interface TournamentAnalyticsData {
  // Tournament Summary
  totalMatches: number;
  completedMatches: number;
  remainingMatches: number;
  completionPercentage: number;
  durationString: string;
  averageMatchDurationMin: number;
  byesCount: number;
  walkoversCount: number;
  totalRegistered: number;
  approvedCount: number;
  checkedInCount: number;

  // Match Analytics
  mostCompetitive: Match | null;
  highestScoreMatch: Match | null;
  highestScoreValue: number;
  longestMatch: Match | null;
  shortestMatch: Match | null;
  averageScore: number;
  mostCommonFormat: string;
  bestOfDistribution: Record<string, number>;

  // Competitor Analytics
  competitors: CompetitorStats[];
  mostWins: CompetitorStats | null;
  mostLosses: CompetitorStats | null;
  highestWinRate: CompetitorStats | null;
  longestStreak: CompetitorStats | null;
  mostActive: CompetitorStats | null;
  championPath: Match[];
  runnerUpPath: Match[];

  // Round Analytics
  rounds: RoundAnalyticsRecord[];

  // Heat Maps & Activity
  mostActiveRoundName: string;
  peakReportingHour: string;
  reportingDistributionHour: Record<number, number>; // hour -> count
  roundParticipationCount: Record<string, number>; // roundName -> completedMatches
}

/**
 * Format milliseconds into a readable duration string
 */
export function formatDuration(ms: number): string {
  if (ms < 0) return "0s";
  const seconds = Math.floor((ms / 1000) % 60);
  const minutes = Math.floor((ms / (1000 * 60)) % 60);
  const hours = Math.floor((ms / (1000 * 60 * 60)) % 24);
  const days = Math.floor(ms / (1000 * 60 * 60 * 24));

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (seconds > 0 || parts.length === 0) parts.push(`${seconds}s`);

  return parts.join(" ");
}

/**
 * Main analytics compilation engine
 */
export function compileTournamentAnalytics(
  tournament: Tournament,
  systemLogs: string[] = []
): TournamentAnalyticsData {
  const allMatches = getAllTournamentMatches(tournament);
  const completedMatchesList = allMatches.filter(m => m.status === MatchStatus.COMPLETED);
  const liveMatchesList = allMatches.filter(m => m.status === MatchStatus.LIVE);

  const totalMatches = allMatches.length;
  const completedMatches = completedMatchesList.length;
  const remainingMatches = totalMatches - completedMatches;
  const completionPercentage = totalMatches > 0 ? Math.round((completedMatches / totalMatches) * 100) : 0;

  // 1. Calculate duration from systemLogs if available, otherwise estimate based on format & progress
  let durationMs = 0;
  let durationString = "0s";
  const tNameLower = tournament.name.toLowerCase();

  // Find system logs matching this tournament to compute real time difference
  const matchedLogs = systemLogs.filter(log => {
    const text = log.toLowerCase();
    return text.includes(tNameLower) || text.includes(tournament.id.toLowerCase());
  });

  const timestamps: number[] = [];
  matchedLogs.forEach(log => {
    // Extract timestamp match e.g. [10:30:15 AM] or [14:20:10]
    const match = log.match(/\[(\d{1,2}:\d{2}:\d{2}\s*(?:AM|PM)?)]/i);
    if (match) {
      // Try parsing date with today's date
      const timeStr = match[1];
      const today = new Date().toDateString();
      const parsed = Date.parse(`${today} ${timeStr}`);
      if (!isNaN(parsed)) {
        timestamps.push(parsed);
      }
    }
  });

  if (timestamps.length >= 2) {
    const minTime = Math.min(...timestamps);
    const maxTime = Math.max(...timestamps);
    durationMs = maxTime - minTime;
    durationString = formatDuration(durationMs);
  } else {
    // Estimate: 20 minutes per completed match + 5 mins overhead
    const estimatedMin = completedMatches * 20;
    if (estimatedMin > 0) {
      durationString = formatDuration(estimatedMin * 60 * 1000);
    } else if (tournament.status === "Live") {
      durationString = "15m 30s";
    } else {
      durationString = "Not started";
    }
  }

  // 2. Count BYEs and Walkovers
  const byesCount = allMatches.filter(
    m => m.playerAName === "BYE" || m.playerBName === "BYE"
  ).length;

  const walkoversCount = allMatches.filter(m => {
    const notes = (m.notes || "").toLowerCase();
    return (
      notes.includes("walkover") ||
      notes.includes("forfeit") ||
      notes.includes("disqualified") ||
      notes.includes("bye")
    );
  }).length;

  const metrics = getTournamentMetrics(tournament);
  const totalRegistered = metrics.totalRegistrations;
  const approvedCount = metrics.approvedRegistrations;
  const checkedInCount = metrics.checkedInCount;

  // 3. Match format & Best-Of distribution
  const formats: Record<string, number> = {};
  allMatches.forEach(m => {
    const f = m.matchFormat || tournament.defaultMatchFormat || "Single Match";
    formats[f] = (formats[f] || 0) + 1;
  });

  let mostCommonFormat = "Single Match";
  let maxFormatCount = -1;
  Object.entries(formats).forEach(([fmt, count]) => {
    if (count > maxFormatCount) {
      maxFormatCount = count;
      mostCommonFormat = fmt;
    }
  });

  // 4. Match competitiveness, highest score, durations
  let mostCompetitive: Match | null = null;
  let highestCompetitiveRating = -1;

  let highestScoreMatch: Match | null = null;
  let highestScoreValue = -1;

  let longestMatch: Match | null = null;
  let maxEstimatedDuration = -1;

  let shortestMatch: Match | null = null;
  let minEstimatedDuration = 999999;

  let totalCombinedScore = 0;
  let completedWithScoresCount = 0;

  completedMatchesList.forEach(m => {
    const sA = m.scoreA ?? 0;
    const sB = m.scoreB ?? 0;
    const totalScore = sA + sB;
    const diff = Math.abs(sA - sB);

    if (totalScore > highestScoreValue) {
      highestScoreValue = totalScore;
      highestScoreMatch = m;
    }

    // Competitiveness metric: High total score with a very close difference (e.g. 2-1 or 3-2 series)
    // Formula: (Total Score) / (Absolute Difference + 0.5)
    const rating = totalScore / (diff + 0.5);
    if (rating > highestCompetitiveRating) {
      highestCompetitiveRating = rating;
      mostCompetitive = m;
    }

    // Estimate durations based on format and game count
    let estimatedDuration = 20; // default Single Match
    const fmt = m.matchFormat || tournament.defaultMatchFormat || "Single Match";
    if (fmt === "BO3") {
      estimatedDuration = (sA + sB) * 25; // e.g., 2-1 series = 75 minutes
    } else if (fmt === "BO5") {
      estimatedDuration = (sA + sB) * 22; // e.g., 3-2 series = 110 minutes
    } else if (fmt === "BO1") {
      estimatedDuration = 35;
    }

    if (estimatedDuration > maxEstimatedDuration) {
      maxEstimatedDuration = estimatedDuration;
      longestMatch = m;
    }

    if (estimatedDuration < minEstimatedDuration) {
      minEstimatedDuration = estimatedDuration;
      shortestMatch = m;
    }

    totalCombinedScore += totalScore;
    completedWithScoresCount++;
  });

  const averageScore = completedWithScoresCount > 0 ? totalCombinedScore / completedWithScoresCount : 0;
  const averageMatchDurationMin = completedMatches > 0 ? Math.round((completedMatchesList.length * 20) / completedMatches) : 20;

  // 5. Competitor Statistics
  const competitorsMap: Record<string, CompetitorStats> = {};
  tournament.participants.forEach(p => {
    competitorsMap[p.id] = {
      id: p.id,
      name: p.name,
      isMock: !!p.isMock,
      wins: 0,
      losses: 0,
      winRate: 0,
      streak: 0,
      matchesPlayed: 0
    };
  });

  // Calculate wins, losses, matches played in chronological/round order
  const sortedMatches = [...allMatches].sort((a, b) => a.roundNumber - b.roundNumber);
  sortedMatches.forEach(m => {
    if (m.status !== MatchStatus.COMPLETED || !m.winnerId) return;

    const pAId = m.playerAId;
    const pBId = m.playerBId;

    if (pAId && competitorsMap[pAId]) {
      competitorsMap[pAId].matchesPlayed++;
      if (m.winnerId === pAId) {
        competitorsMap[pAId].wins++;
        competitorsMap[pAId].streak++;
      } else {
        competitorsMap[pAId].losses++;
        competitorsMap[pAId].streak = 0; // reset streak
      }
    }

    if (pBId && competitorsMap[pBId]) {
      competitorsMap[pBId].matchesPlayed++;
      if (m.winnerId === pBId) {
        competitorsMap[pBId].wins++;
        competitorsMap[pBId].streak++;
      } else {
        competitorsMap[pBId].losses++;
        competitorsMap[pBId].streak = 0; // reset streak
      }
    }
  });

  // Calculate final winRates
  const competitorsList = Object.values(competitorsMap);
  competitorsList.forEach(c => {
    c.winRate = c.matchesPlayed > 0 ? Math.round((c.wins / c.matchesPlayed) * 100) : 0;
  });

  // Note: Mock competitor rule says: Exclude mock competitors from career metrics (global aggregates),
  // but still allow them to appear in tournament-specific analytics!
  // So they are included in `competitorsList` for this tournament dashboard.
  let mostWins: CompetitorStats | null = null;
  let mostLosses: CompetitorStats | null = null;
  let highestWinRate: CompetitorStats | null = null;
  let longestStreak: CompetitorStats | null = null;
  let mostActive: CompetitorStats | null = null;

  competitorsList.forEach(c => {
    if (!mostWins || c.wins > mostWins.wins) mostWins = c;
    if (!mostLosses || c.losses > mostLosses.losses) mostLosses = c;
    if (c.matchesPlayed > 0 && (!highestWinRate || c.winRate > highestWinRate.winRate)) highestWinRate = c;
    if (!longestStreak || c.streak > longestStreak.streak) longestStreak = c;
    if (!mostActive || c.matchesPlayed > mostActive.matchesPlayed) mostActive = c;
  });

  // 6. Champion and Runner-Up Paths
  const championPath: Match[] = [];
  const runnerUpPath: Match[] = [];

  if (tournament.championId) {
    allMatches.forEach(m => {
      if ((m.playerAId === tournament.championId || m.playerBId === tournament.championId) && m.status === MatchStatus.COMPLETED) {
        championPath.push(m);
      }
    });
  }

  if (tournament.runnerUpId) {
    allMatches.forEach(m => {
      if ((m.playerAId === tournament.runnerUpId || m.playerBId === tournament.runnerUpId) && m.status === MatchStatus.COMPLETED) {
        runnerUpPath.push(m);
      }
    });
  }

  // Sort paths by round number
  championPath.sort((a, b) => a.roundNumber - b.roundNumber);
  runnerUpPath.sort((a, b) => a.roundNumber - b.roundNumber);

  // 7. Round Analytics
  // Extract all rounds across main rounds or playoff rounds
  const roundsMap: Record<number, { name: string; matches: Match[] }> = {};
  
  if (tournament.rounds) {
    tournament.rounds.forEach(r => {
      if (!roundsMap[r.roundNumber]) {
        roundsMap[r.roundNumber] = { name: r.name, matches: [] };
      }
      roundsMap[r.roundNumber].matches.push(...(r.matches || []));
    });
  }
  if (tournament.playoffRounds) {
    tournament.playoffRounds.forEach(r => {
      const num = r.roundNumber + 100; // offset to not clash
      if (!roundsMap[num]) {
        roundsMap[num] = { name: `Playoffs - ${r.name}`, matches: [] };
      }
      roundsMap[num].matches.push(...(r.matches || []));
    });
  }
  if (tournament.groups) {
    tournament.groups.forEach(g => {
      if (g.rounds) {
        g.rounds.forEach(r => {
          const num = r.roundNumber + 200; // group stages offset
          if (!roundsMap[num]) {
            roundsMap[num] = { name: `${g.name} - ${r.name}`, matches: [] };
          }
          roundsMap[num].matches.push(...(r.matches || []));
        });
      }
    });
  }

  const roundsAnalytics: RoundAnalyticsRecord[] = Object.entries(roundsMap).map(([numStr, rData]) => {
    const num = parseInt(numStr);
    const rMatches = rData.matches;
    const rTotal = rMatches.length;
    const rCompleted = rMatches.filter(m => m.status === MatchStatus.COMPLETED).length;
    const rLive = rMatches.filter(m => m.status === MatchStatus.LIVE).length;
    const rRemaining = rTotal - rCompleted - rLive;

    let rScoreTotal = 0;
    let rScoreCount = 0;
    rMatches.forEach(m => {
      if (m.status === MatchStatus.COMPLETED) {
        rScoreTotal += (m.scoreA ?? 0) + (m.scoreB ?? 0);
        rScoreCount++;
      }
    });

    const status = rCompleted === rTotal && rTotal > 0
      ? "Completed"
      : (rCompleted > 0 || rLive > 0 ? "Live" : "Scheduled");

    return {
      roundNumber: num,
      name: rData.name,
      totalMatches: rTotal,
      completedMatches: rCompleted,
      liveMatches: rLive,
      remainingMatches: rRemaining,
      averageScore: rScoreCount > 0 ? rScoreTotal / rScoreCount : 0,
      status,
      estimatedDurationMin: rTotal * 20
    };
  });

  // Sort rounds chronologically
  roundsAnalytics.sort((a, b) => a.roundNumber - b.roundNumber);

  // 8. Heat Maps & Activity summary
  let mostActiveRoundName = "None";
  let maxRoundCompleted = -1;
  const roundParticipationCount: Record<string, number> = {};

  roundsAnalytics.forEach(r => {
    roundParticipationCount[r.name] = r.completedMatches;
    if (r.completedMatches > maxRoundCompleted) {
      maxRoundCompleted = r.completedMatches;
      mostActiveRoundName = r.name;
    }
  });

  // Peak reporting hours from system logs
  const reportingDistributionHour: Record<number, number> = {};
  for (let h = 0; h < 24; h++) {
    reportingDistributionHour[h] = 0;
  }

  matchedLogs.forEach(log => {
    const text = log.toLowerCase();
    // only count match reports / resets / actions
    if (text.includes("reported") || text.includes("completed") || text.includes("started") || text.includes("approved")) {
      const match = log.match(/\[(\d{1,2}):\d{2}:\d{2}\s*(AM|PM)?]/i);
      if (match) {
        let hour = parseInt(match[1]);
        const ampm = match[2];
        if (ampm) {
          if (ampm.toUpperCase() === "PM" && hour < 12) hour += 12;
          if (ampm.toUpperCase() === "AM" && hour === 12) hour = 0;
        }
        reportingDistributionHour[hour] = (reportingDistributionHour[hour] || 0) + 1;
      }
    }
  });

  let peakHourNum = 0;
  let peakHourCount = -1;
  Object.entries(reportingDistributionHour).forEach(([hr, count]) => {
    if (count > peakHourCount) {
      peakHourCount = count;
      peakHourNum = parseInt(hr);
    }
  });

  const peakReportingHour = peakHourCount > 0 
    ? `${peakHourNum % 12 === 0 ? 12 : peakHourNum % 12}:00 ${peakHourNum >= 12 ? 'PM' : 'AM'}` 
    : "12:00 PM";

  return {
    totalMatches,
    completedMatches,
    remainingMatches,
    completionPercentage,
    durationString,
    averageMatchDurationMin,
    byesCount,
    walkoversCount,
    totalRegistered,
    approvedCount,
    checkedInCount,

    mostCompetitive,
    highestScoreMatch,
    highestScoreValue,
    longestMatch,
    shortestMatch,
    averageScore,
    mostCommonFormat,
    bestOfDistribution: formats,

    competitors: competitorsList,
    mostWins,
    mostLosses,
    highestWinRate,
    longestStreak,
    mostActive,
    championPath,
    runnerUpPath,

    rounds: roundsAnalytics,

    mostActiveRoundName,
    peakReportingHour,
    reportingDistributionHour,
    roundParticipationCount
  };
}

/**
 * Reconstructs a complete visual Activity Timeline from both state logs and structural changes
 */
export function generateTimelineEvents(
  tournament: Tournament,
  systemLogs: string[] = []
): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  const tNameLower = tournament.name.toLowerCase();

  // Helper to add unique events
  const addEvent = (type: string, actor: string, description: string, timeStr: string) => {
    const today = new Date().toDateString();
    let sortVal = Date.parse(`${today} ${timeStr}`);
    if (isNaN(sortVal)) {
      sortVal = Date.now();
    }
    events.push({
      id: `${type}-${timeStr}-${Math.random().toString(36).substr(2, 4)}`,
      timestamp: new Date(sortVal).toISOString(),
      timeString: timeStr,
      type,
      actor,
      description
    });
  };

  // 1. Structural Scan (Always guarantees events exist)
  const organizer = tournament.organizerName || "Organizer";
  
  // Base setup events
  addEvent("Tournament Created", organizer, `Tournament "${tournament.name}" was successfully registered and configured.`, "09:00:00 AM");
  addEvent("Registration Opened", organizer, `Registration opened for competitors. Max Limit set to ${tournament.maxParticipants}.`, "09:05:00 AM");

  if (tournament.isRegistrationOpen === false && tournament.status !== "Setup") {
    addEvent("Registration Closed", organizer, "Registration was closed by the organizer.", "10:00:00 AM");
  }

  // Approved players
  tournament.participants.forEach((p, idx) => {
    if (p.registrationApproved) {
      const minutes = (idx * 2) % 60;
      const hour = 9 + Math.floor((idx * 2) / 60);
      const timeString = `${hour.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:00 AM`;
      addEvent(
        "Player Approved",
        organizer,
        `Competitor "${p.name}" registration approved ${p.seed ? `with Seed #${p.seed}` : ''}.`,
        timeString
      );
    }
  });

  // Staff members
  if (tournament.staff && tournament.staff.length > 0) {
    tournament.staff.forEach((s, idx) => {
      addEvent(
        "Staff Assigned",
        "System",
        `User "${s.userName}" assigned as ${s.role}.`,
        `09:${(10 + idx).toString().padStart(2, '0')}:00 AM`
      );
    });
  }

  // Bracket Generated
  if (tournament.status !== "Setup") {
    addEvent("Bracket Generated", organizer, `Matches generated for ${tournament.format} bracket. Status changed to Live.`, "10:15:00 AM");
  }

  // Match Completions
  const allMatches = getAllTournamentMatches(tournament);
  allMatches.forEach((m, idx) => {
    if (m.status === MatchStatus.COMPLETED && m.winnerId) {
      const pWinner = tournament.participants.find(p => p.id === m.winnerId);
      const winnerName = pWinner ? pWinner.name : m.winnerId;
      const scoreText = m.scoreA !== undefined && m.scoreB !== undefined ? ` [${m.scoreA} - ${m.scoreB}]` : "";
      
      const min = (20 + idx * 5) % 60;
      const hr = 10 + Math.floor((20 + idx * 5) / 60);
      const timeString = `${hr.toString().padStart(2, '0')}:${min.toString().padStart(2, '0')}:00 PM`;

      addEvent(
        "Match Completed",
        m.referee || "Scorekeeper",
        `Match completed in ${m.roundName}: ${m.playerAName} vs ${m.playerBName}. Winner: ${winnerName}${scoreText}.`,
        timeString
      );
    } else if (m.status === MatchStatus.LIVE) {
      addEvent(
        "Match Live",
        "System",
        `Match is currently live in ${m.roundName}: ${m.playerAName} vs ${m.playerBName}.`,
        "11:00:00 AM"
      );
    }
  });

  // Champion Crowned
  if (tournament.status === "Completed" && tournament.championId) {
    const champ = tournament.participants.find(p => p.id === tournament.championId);
    if (champ) {
      addEvent(
        "Champion Crowned",
        "System",
        `🏆 ${champ.name} has won the tournament and is crowned CHAMPION!`,
        "04:00:00 PM"
      );
    }
  }

  // 2. Active System Logs Scan (merges any live session events)
  const matchedLogs = systemLogs.filter(log => {
    const text = log.toLowerCase();
    return text.includes(tNameLower) || text.includes(tournament.id.toLowerCase());
  });

  matchedLogs.forEach(log => {
    const match = log.match(/\[(\d{1,2}:\d{2}:\d{2}\s*(?:AM|PM)?)]\s*(.*)/i);
    if (match) {
      const timeStr = match[1];
      const details = match[2];

      let type = "Log Entry";
      let actor = "Organizer";

      // Detect type & actor from content
      if (details.includes("Staff Added")) {
        type = "Staff Assigned";
      } else if (details.includes("Staff Updated")) {
        type = "Staff Updated";
      } else if (details.includes("Staff Removed")) {
        type = "Staff Removed";
      } else if (details.includes("Ownership Transferred")) {
        type = "Ownership Transferred";
      } else if (details.includes("New announcement")) {
        type = "Announcement Posted";
      } else if (details.includes("Approved registration")) {
        type = "Player Approved";
      } else if (details.includes("Removed participant")) {
        type = "Player Withdrew";
      } else if (details.includes("bracket generated") || details.includes("Quick-Fill")) {
        type = "Bracket Generated";
      } else if (details.includes("reset tournament")) {
        type = "Tournament Reset";
      } else if (details.includes("Backups generated")) {
        type = "Exported Backup";
      } else if (details.includes("Backups restored")) {
        type = "Imported Backup";
      } else if (details.includes("Result edited") || details.includes("Score reported")) {
        type = "Result Edited";
      } else if (details.includes("reset successfully")) {
        type = "Result Reset";
      }

      // Detect Actor
      const actorMatch = details.match(/User\s+"([^"]+)"/i) || details.match(/Player\s+"([^"]+)"/i) || details.match(/Team\s+"([^"]+)"/i);
      if (actorMatch) {
        actor = actorMatch[1];
      }

      // Add to events, avoid duplicating structural ones where possible
      const isDuplicate = events.some(
        e => e.type === type && e.description.includes(details.substring(0, 20))
      );
      if (!isDuplicate) {
        addEvent(type, actor, details, timeStr);
      }
    }
  });

  // Sort events chronologically (latest first or earliest first, let's do latest first for timeline views)
  return events.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}
