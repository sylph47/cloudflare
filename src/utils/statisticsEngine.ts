/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BracketChampState, Tournament, Match, MatchStatus, TournamentFormat, TournamentStatus, UserProfile, Team } from "../types";
import { TournamentEngineFactory, getFinalPlacements } from "./tournamentEngine";

export interface MatchHistoryRecord {
  id: string;
  tournamentId: string;
  tournamentName: string;
  opponentName: string;
  roundName: string;
  result: "Win" | "Loss";
  score: string;
  date: string;
}

export interface SeasonStats {
  seasonName: string;
  wins: number;
  losses: number;
  totalMatches: number;
  championships: number;
  runnerUpFinishes: number;
}

export interface CareerTimelineRecord {
  tournamentId: string;
  tournamentName: string;
  date: string;
  placement: string;
  record: string;
  championName: string;
  runnerUpName: string;
  category: string;
  game: string;
  format: string;
  result: string;
}

export interface PlayerStats {
  id: string;
  name: string;
  email: string;
  avatarUrl: string;
  totalTournaments: number;
  totalMatches: number;
  wins: number;
  losses: number;
  winRate: string;
  championships: number;
  runnerUpFinishes: number;
  thirdPlaceFinishes: number;
  activeTournaments: number;
  favoriteGame: string;
  matchHistory: MatchHistoryRecord[];
  achievements: {
    id: string;
    title: string;
    description: string;
    unlocked: boolean;
    unlockedAt?: string;
  }[];
  // Chart-friendly data
  gameStats: Record<string, { wins: number; losses: number }>;
  opponentStats: Record<string, { wins: number; losses: number; matches: number }>;
  averageScore: number;
  isMock?: boolean;
  seasonStats?: Record<string, SeasonStats>;
  currentSeasonStats?: SeasonStats;
  timeline?: CareerTimelineRecord[];
  currentStreak: number;
  bestStreak: number;
  recentForm: ("W" | "L")[];
}

export interface TeamStats {
  id: string;
  name: string;
  captainId: string;
  captainName: string;
  activePlayers: UserProfile[];
  substitutePlayers: UserProfile[];
  totalMatches: number;
  wins: number;
  losses: number;
  winRate: string;
  championships: number;
  runnerUpFinishes: number;
  thirdPlaceFinishes: number;
  matchHistory: MatchHistoryRecord[];
  achievements: {
    id: string;
    title: string;
    description: string;
    unlocked: boolean;
    unlockedAt?: string;
  }[];
  gameStats: Record<string, { wins: number; losses: number }>;
  opponentStats: Record<string, { wins: number; losses: number; matches: number }>;
  averageScore: number;
  isMock?: boolean;
  seasonStats?: Record<string, SeasonStats>;
  currentSeasonStats?: SeasonStats;
  timeline?: CareerTimelineRecord[];
  currentStreak: number;
  bestStreak: number;
  recentForm: ("W" | "L")[];
}

export function isPlayerMock(state: BracketChampState, userId: string, userName?: string): boolean {
  if (userId.startsWith("p-quick-") || userId.startsWith("u-placeholder-")) {
    return true;
  }
  // Check if this matches a registered user in state.users
  const user = state.users.find(u => u.id === userId || (userName && u.name.toLowerCase() === userName.toLowerCase()));
  if (user) {
    return false;
  }
  
  // Check if we can find a participant with this ID or name in any tournament and see if they are marked isMock
  for (const t of state.tournaments) {
    const p = t.participants.find(part => part.id === userId || (userName && part.name.toLowerCase() === userName.toLowerCase()));
    if (p) {
      if (p.isMock === true || p.id.startsWith("p-quick-") || p.id.startsWith("u-placeholder-")) {
        return true;
      }
      return false;
    }
  }
  
  if (userName && (userName.startsWith("Player ") || userName.startsWith("Captain "))) {
    return true;
  }
  
  return false;
}

export function isTeamMock(state: BracketChampState, teamId: string, teamName?: string): boolean {
  if (teamId.startsWith("p-quick-") || teamId.startsWith("team-quick-")) {
    return true;
  }
  const team = state.teams.find(t => t.id === teamId || (teamName && t.teamName.toLowerCase() === teamName.toLowerCase()));
  if (team) {
    return team.isMock === true;
  }
  
  for (const t of state.tournaments) {
    const p = t.participants.find(part => part.id === teamId || (teamName && part.name.toLowerCase() === teamName.toLowerCase()));
    if (p) {
      if (p.isMock === true || p.id.startsWith("p-quick-") || p.name.startsWith("Team ")) {
        return true;
      }
      return false;
    }
  }

  if (teamName && teamName.startsWith("Team ")) {
    return true;
  }
  
  return false;
}

/**
 * Calculates placements for all participants in a tournament
 */
export function calculateTournamentPlacements(t: Tournament): Record<string, string> {
  const placements: Record<string, string> = {};
  if (!t.participants) return placements;

  // Initialize all with "Participation"
  t.participants.forEach(p => {
    placements[p.id] = "Participation";
  });

  try {
    const standings = getFinalPlacements(t);
    standings.forEach(st => {
      if (st.placementLabel && st.placementLabel !== "TBD") {
        placements[st.participantId] = st.placementLabel;
      } else if (st.rank !== undefined) {
        if (st.rank === 1) placements[st.participantId] = "Champion";
        else if (st.rank === 2) placements[st.participantId] = "Runner-up";
        else placements[st.participantId] = `${st.rank}th Place`;
      }
    });
  } catch (err) {
    console.error("Failed to calculate placements using engine:", err);
  }
  return placements;
}

/**
 * Extract all matches from a tournament
 */
export function getAllTournamentMatches(tournament: Tournament): Match[] {
  const matches: Match[] = [];
  if (tournament.rounds) {
    tournament.rounds.forEach(r => matches.push(...(r.matches || [])));
  }
  if (tournament.groups) {
    tournament.groups.forEach(g => {
      if (g.rounds) {
        g.rounds.forEach(r => matches.push(...(r.matches || [])));
      }
    });
  }
  if (tournament.playoffRounds) {
    tournament.playoffRounds.forEach(r => matches.push(...(r.matches || [])));
  }
  return matches;
}

/**
 * Checks if a user is in a team
 */
export function isUserInTeam(user: { id: string; name: string }, team: Team): boolean {
  return (
    team.captainId === user.id ||
    (team.players || []).some(p => p.id === user.id || p.name.toLowerCase() === user.name.toLowerCase()) ||
    (team.substitutePlayers || []).some(p => p.id === user.id || p.name.toLowerCase() === user.name.toLowerCase())
  );
}

/**
 * Find all team IDs a user belongs to
 */
export function getUserTeamIds(user: { id: string; name: string }, teams: Team[]): string[] {
  return teams.filter(t => isUserInTeam(user, t)).map(t => t.id);
}

/**
 * Dynamically computes Player Statistics from tournaments state
 */
export function getPlayerStatistics(
  state: BracketChampState,
  userId: string,
  userName: string,
  userEmail?: string
): PlayerStats {
  // Find standard user if exists
  const user = state.users.find(u => u.id === userId || u.name === userName);
  const finalName = user ? user.name : userName;
  const finalEmail = user ? user.email : (userEmail || "spectator@bracket.com");
  const avatarUrl = user?.avatarUrl || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(finalName)}`;

  const isMock = isPlayerMock(state, userId, finalName);
  if (isMock) {
    return {
      id: userId,
      name: finalName,
      email: finalEmail,
      avatarUrl,
      totalTournaments: 0,
      totalMatches: 0,
      wins: 0,
      losses: 0,
      winRate: "0.0%",
      championships: 0,
      runnerUpFinishes: 0,
      thirdPlaceFinishes: 0,
      activeTournaments: 0,
      favoriteGame: "None",
      matchHistory: [],
      achievements: [],
      gameStats: {},
      opponentStats: {},
      averageScore: 0,
      isMock: true,
      seasonStats: {},
      currentSeasonStats: {
        seasonName: "Season 2026",
        wins: 0,
        losses: 0,
        totalMatches: 0,
        championships: 0,
        runnerUpFinishes: 0
      },
      timeline: [],
      currentStreak: 0,
      bestStreak: 0,
      recentForm: []
    };
  }

  const myTeamIds = getUserTeamIds({ id: userId, name: finalName }, state.teams);

  let totalTournaments = 0;
  let activeTournaments = 0;
  let wins = 0;
  let losses = 0;
  let championships = 0;
  let runnerUpFinishes = 0;
  let thirdPlaceFinishes = 0;
  
  const matchHistory: MatchHistoryRecord[] = [];
  const gameCounts: Record<string, number> = {};
  const gameStats: Record<string, { wins: number; losses: number }> = {};
  const opponentStats: Record<string, { wins: number; losses: number; matches: number }> = {};
  
  let totalScoreSum = 0;
  let scoreCount = 0;

  // Track tournament-specific stats for achievements and timeline
  const tournamentRecords: {
    tournamentId: string;
    isChampion: boolean;
    isRunnerUp: boolean;
    format: TournamentFormat;
    playedMatches: Match[];
    wonMatches: Match[];
    lostMatches: Match[];
  }[] = [];

  const seasonStats: Record<string, SeasonStats> = {};
  const timeline: CareerTimelineRecord[] = [];

  state.tournaments.forEach(t => {
    const isIndividualParticipant = t.participants.some(p => p.id === userId || p.name.toLowerCase() === finalName.toLowerCase());
    const isTeamParticipant = t.participants.some(p => myTeamIds.includes(p.id));
    
    if (!isIndividualParticipant && !isTeamParticipant) return;

    totalTournaments++;
    if (t.status === TournamentStatus.LIVE) {
      activeTournaments++;
    }

    if (t.game) {
      gameCounts[t.game] = (gameCounts[t.game] || 0) + 1;
    }

    const isChamp = t.status === TournamentStatus.COMPLETED && (
      t.championId === userId || 
      myTeamIds.includes(t.championId || "") ||
      (t.placements?.first === userId || myTeamIds.includes(t.placements?.first || ""))
    );

    const isRunner = t.status === TournamentStatus.COMPLETED && (
      t.runnerUpId === userId || 
      myTeamIds.includes(t.runnerUpId || "") ||
      (t.placements?.second === userId || myTeamIds.includes(t.placements?.second || ""))
    );

    const isThird = t.status === TournamentStatus.COMPLETED && (
      t.placements?.third === userId || 
      myTeamIds.includes(t.placements?.third || "") ||
      (t.participantPlacements && (
        t.participantPlacements[userId] === "3rd Place" || 
        myTeamIds.some(teamId => t.participantPlacements![teamId] === "3rd Place")
      ))
    );

    if (isChamp) championships++;
    if (isRunner) runnerUpFinishes++;
    if (isThird) thirdPlaceFinishes++;

    // Collect tournament matches
    const allMatches = getAllTournamentMatches(t);
    const playedMatches: Match[] = [];
    const wonMatches: Match[] = [];
    const lostMatches: Match[] = [];

    allMatches.forEach(m => {
      if (m.status !== MatchStatus.COMPLETED) return;

      const isPlayerA = m.playerAId === userId || m.playerAName?.toLowerCase() === finalName.toLowerCase() || myTeamIds.includes(m.playerAId || "");
      const isPlayerB = m.playerBId === userId || m.playerBName?.toLowerCase() === finalName.toLowerCase() || myTeamIds.includes(m.playerBId || "");

      if (!isPlayerA && !isPlayerB) return;

      playedMatches.push(m);

      const scoreA = m.scoreA || 0;
      const scoreB = m.scoreB || 0;
      const myScore = isPlayerA ? scoreA : scoreB;
      const oppScore = isPlayerA ? scoreB : scoreA;

      totalScoreSum += myScore;
      scoreCount++;

      const oppName = isPlayerA ? (m.playerBName || "TBD") : (m.playerAName || "TBD");
      
      const didIWin = m.winnerId === userId || myTeamIds.includes(m.winnerId || "") || 
                       (isPlayerA && m.winnerAOrB === "A") || (isPlayerB && m.winnerAOrB === "B");

      if (didIWin) {
        wins++;
        wonMatches.push(m);
      } else {
        losses++;
        lostMatches.push(m);
      }

      matchHistory.push({
        id: m.id,
        tournamentId: t.id,
        tournamentName: t.name,
        opponentName: oppName,
        roundName: m.roundName,
        result: didIWin ? "Win" : "Loss",
        score: `${myScore} - ${oppScore}`,
        date: m.date || t.startDate || new Date().toISOString().split("T")[0]
      });

      if (t.game) {
        if (!gameStats[t.game]) gameStats[t.game] = { wins: 0, losses: 0 };
        if (didIWin) gameStats[t.game].wins++;
        else gameStats[t.game].losses++;
      }

      if (!opponentStats[oppName]) opponentStats[oppName] = { wins: 0, losses: 0, matches: 0 };
      opponentStats[oppName].matches++;
      if (didIWin) opponentStats[oppName].wins++;
      else opponentStats[oppName].losses++;
    });

    tournamentRecords.push({
      tournamentId: t.id,
      isChampion: isChamp,
      isRunnerUp: isRunner,
      format: t.format,
      playedMatches,
      wonMatches,
      lostMatches
    });

    // Populate Season Stats
    const tSeason = t.season || "Season 2026";
    if (!seasonStats[tSeason]) {
      seasonStats[tSeason] = {
        seasonName: tSeason,
        wins: 0,
        losses: 0,
        totalMatches: 0,
        championships: 0,
        runnerUpFinishes: 0
      };
    }
    
    if (isChamp) {
      seasonStats[tSeason].championships++;
    }
    if (isRunner) {
      seasonStats[tSeason].runnerUpFinishes++;
    }
    
    playedMatches.forEach(m => {
      seasonStats[tSeason].totalMatches++;
      const isPlayerA = m.playerAId === userId || m.playerAName?.toLowerCase() === finalName.toLowerCase() || myTeamIds.includes(m.playerAId || "");
      const didIWin = m.winnerId === userId || myTeamIds.includes(m.winnerId || "") || 
                       (isPlayerA && m.winnerAOrB === "A") || (!isPlayerA && m.winnerAOrB === "B");
      if (didIWin) {
        seasonStats[tSeason].wins++;
      } else {
        seasonStats[tSeason].losses++;
      }
    });

    // Determine Champion/Runner Up names
    const champName = t.championId 
      ? t.participants.find(p => p.id === t.championId)?.name || t.championId
      : "TBD";
    const runnerName = t.runnerUpId
      ? t.participants.find(p => p.id === t.runnerUpId)?.name || t.runnerUpId
      : "TBD";

    const tPlacements = calculateTournamentPlacements(t);
    // Find matching participant ID to lookup placement
    const pIdInTourney = t.participants.find(p => p.id === userId || p.name.toLowerCase() === finalName.toLowerCase() || myTeamIds.includes(p.id))?.id || userId;
    const placement = tPlacements[pIdInTourney] || "Participation";

    timeline.push({
      tournamentId: t.id,
      tournamentName: t.name,
      date: t.startDate || new Date().toISOString().split("T")[0],
      placement,
      record: `${wonMatches.length} - ${lostMatches.length}`,
      championName: champName,
      runnerUpName: runnerName,
      category: t.category || "Esports",
      game: t.game || "Unknown",
      format: t.format,
      result: placement === "Champion" ? "🥇 Champion" : placement === "Runner-up" ? "🥈 Runner-up" : placement === "3rd Place" ? "🥉 3rd Place" : placement
    });
  });

  const legacyWins = user?.wins || 0;
  const legacyLosses = user?.losses || 0;
  const legacyTourneys = user?.tournamentsPlayedCount || 0;

  const totalMatches = wins + losses;
  const finalWins = wins || legacyWins;
  const finalLosses = losses || legacyLosses;
  const finalTotalMatches = finalWins + finalLosses;
  const finalTotalTournaments = Math.max(totalTournaments, legacyTourneys);

  const winRateVal = finalTotalMatches > 0 ? (finalWins / finalTotalMatches) * 100 : 0;
  const winRate = `${winRateVal.toFixed(1)}%`;

  let favoriteGame = "None";
  let maxGameCount = 0;
  Object.entries(gameCounts).forEach(([game, count]) => {
    if (count > maxGameCount) {
      maxGameCount = count;
      favoriteGame = game;
    }
  });

  matchHistory.sort((a, b) => b.date.localeCompare(a.date));
  timeline.sort((a, b) => b.date.localeCompare(a.date));

  let maxWinStreak = 0;
  let currentStreak = 0;
  const chronologicalHistory = [...matchHistory].reverse();
  chronologicalHistory.forEach(record => {
    if (record.result === "Win") {
      currentStreak++;
      if (currentStreak > maxWinStreak) {
        maxWinStreak = currentStreak;
      }
    } else {
      currentStreak = 0;
    }
  });

  // Current season stats
  const currentSeasonStats = seasonStats["Season 2026"] || {
    seasonName: "Season 2026",
    wins: 0,
    losses: 0,
    totalMatches: 0,
    championships: 0,
    runnerUpFinishes: 0
  };

  // Achievements evaluation
  const achievementsList = [
    {
      id: "first-tournament",
      title: "First Tournament",
      description: "Successfully participated in your first tournament.",
      unlocked: finalTotalTournaments >= 1
    },
    {
      id: "first-victory",
      title: "First Victory",
      description: "Won your first completed tournament match.",
      unlocked: finalWins >= 1
    },
    {
      id: "10-wins",
      title: "10 Wins",
      description: "Achieved 10 match wins in your career.",
      unlocked: finalWins >= 10
    },
    {
      id: "25-wins",
      title: "25 Wins",
      description: "Achieved 25 match wins in your career.",
      unlocked: finalWins >= 25
    },
    {
      id: "50-wins",
      title: "50 Wins",
      description: "Achieved 50 match wins in your career.",
      unlocked: finalWins >= 50
    },
    {
      id: "100-wins",
      title: "100 Wins",
      description: "Achieved a legendary 100 match wins in your career.",
      unlocked: finalWins >= 100
    },
    {
      id: "first-championship",
      title: "First Championship",
      description: "Crowned champion of a tournament.",
      unlocked: championships >= 1
    },
    {
      id: "5-championships",
      title: "5 Championships",
      description: "Won five separate tournament championships.",
      unlocked: championships >= 5
    },
    {
      id: "10-championships",
      title: "10 Championships",
      description: "Won ten separate tournament championships.",
      unlocked: championships >= 10
    },
    {
      id: "winning-streak",
      title: "Winning Streak",
      description: "Achieved a 5+ match winning streak.",
      unlocked: maxWinStreak >= 5
    },
    {
      id: "season-champion",
      title: "Season Champion",
      description: "Won a championship in the current season.",
      unlocked: Object.values(seasonStats).some(s => s.seasonName === "Season 2026" && s.championships >= 1)
    },
    {
      id: "veteran",
      title: "Veteran",
      description: "Participated in 10 or more tournaments.",
      unlocked: finalTotalTournaments >= 10
    },
    {
      id: "marathon-competitor",
      title: "Marathon Competitor",
      description: "Played 25 or more matches in your career.",
      unlocked: finalTotalMatches >= 25
    }
  ];

  const averageScore = scoreCount > 0 ? totalScoreSum / scoreCount : 0;
  
  return {
    id: userId,
    name: finalName,
    email: finalEmail,
    avatarUrl,
    totalTournaments: finalTotalTournaments,
    totalMatches: finalTotalMatches,
    wins: finalWins,
    losses: finalLosses,
    winRate,
    championships,
    runnerUpFinishes,
    thirdPlaceFinishes,
    activeTournaments,
    favoriteGame,
    matchHistory,
    achievements: achievementsList,
    gameStats,
    opponentStats,
    averageScore,
    isMock: false,
    seasonStats,
    currentSeasonStats,
    timeline,
    currentStreak,
    bestStreak: maxWinStreak,
    recentForm: matchHistory.slice(0, 5).map(m => m.result === "Win" ? "W" : "L")
  };
}

/**
 * Dynamically computes Team Statistics from tournaments state
 */
export function getTeamStatistics(
  state: BracketChampState,
  teamId: string
): TeamStats | null {
  const team = state.teams.find(t => t.id === teamId);
  
  let isMock = teamId.startsWith("p-quick-") || teamId.startsWith("team-quick-") || teamId.startsWith("team-mock-");
  let finalTeamName = team ? team.teamName : "";
  let finalCaptainId = team ? team.captainId : "";
  let finalPlayers = team ? team.players : [];
  let finalSubstitutes = team ? team.substitutePlayers : [];

  if (!team) {
    // Try to find the participant in the tournaments
    for (const t of state.tournaments) {
      const p = t.participants.find(part => part.id === teamId);
      if (p) {
        finalTeamName = p.name;
        finalCaptainId = p.captainId || "";
        finalPlayers = p.players || [];
        finalSubstitutes = p.substitutePlayers || [];
        if (p.isMock) {
          isMock = true;
        }
        break;
      }
    }
  } else {
    if (team.isMock) {
      isMock = true;
    }
  }

  if (!finalTeamName) {
    if (teamId.startsWith("p-quick-") || teamId.startsWith("team-mock-")) {
      finalTeamName = "Practice Team";
      isMock = true;
    } else {
      return null;
    }
  }

  const captain = state.users.find(u => u.id === finalCaptainId);
  const captainName = captain ? captain.name : "Practice Captain";

  if (isMock) {
    return {
      id: teamId,
      name: finalTeamName,
      captainId: finalCaptainId,
      captainName,
      activePlayers: finalPlayers,
      substitutePlayers: finalSubstitutes || [],
      totalMatches: 0,
      wins: 0,
      losses: 0,
      winRate: "0.0%",
      championships: 0,
      runnerUpFinishes: 0,
      thirdPlaceFinishes: 0,
      matchHistory: [],
      achievements: [],
      gameStats: {},
      opponentStats: {},
      averageScore: 0,
      isMock: true,
      seasonStats: {},
      currentSeasonStats: {
        seasonName: "Season 2026",
        wins: 0,
        losses: 0,
        totalMatches: 0,
        championships: 0,
        runnerUpFinishes: 0
      },
      timeline: [],
      currentStreak: 0,
      bestStreak: 0,
      recentForm: []
    };
  }

  let wins = 0;
  let losses = 0;
  let championships = 0;
  let runnerUpFinishes = 0;
  let thirdPlaceFinishes = 0;

  const matchHistory: MatchHistoryRecord[] = [];
  const gameStats: Record<string, { wins: number; losses: number }> = {};
  const opponentStats: Record<string, { wins: number; losses: number; matches: number }> = {};

  let totalScoreSum = 0;
  let scoreCount = 0;

  const tournamentRecords: {
    tournamentId: string;
    isChampion: boolean;
    isRunnerUp: boolean;
    format: TournamentFormat;
    playedMatches: Match[];
    wonMatches: Match[];
    lostMatches: Match[];
  }[] = [];

  const seasonStats: Record<string, SeasonStats> = {};
  const timeline: CareerTimelineRecord[] = [];

  state.tournaments.forEach(t => {
    const isDemoOrMock = teamId === "team-1" || isMock;
    const isParticipant = t.participants.some(p => 
      p.id === teamId || 
      (isDemoOrMock && p.name.toLowerCase() === finalTeamName.toLowerCase())
    );
    if (!isParticipant) return;

    const isChamp = t.status === TournamentStatus.COMPLETED && (
      t.championId === teamId || 
      (t.placements?.first === teamId)
    );

    const isRunner = t.status === TournamentStatus.COMPLETED && (
      t.runnerUpId === teamId || 
      (t.placements?.second === teamId)
    );

    const isThird = t.status === TournamentStatus.COMPLETED && (
      t.placements?.third === teamId ||
      (t.participantPlacements && t.participantPlacements[teamId] === "3rd Place")
    );

    if (isChamp) championships++;
    if (isRunner) runnerUpFinishes++;
    if (isThird) thirdPlaceFinishes++;

    const allMatches = getAllTournamentMatches(t);
    const playedMatches: Match[] = [];
    const wonMatches: Match[] = [];
    const lostMatches: Match[] = [];

    allMatches.forEach(m => {
      if (m.status !== MatchStatus.COMPLETED) return;

      const isPlayerA = m.playerAId === teamId || (isDemoOrMock && m.playerAName?.toLowerCase() === finalTeamName.toLowerCase());
      const isPlayerB = m.playerBId === teamId || (isDemoOrMock && m.playerBName?.toLowerCase() === finalTeamName.toLowerCase());

      if (!isPlayerA && !isPlayerB) return;

      playedMatches.push(m);

      const scoreA = m.scoreA || 0;
      const scoreB = m.scoreB || 0;
      const myScore = isPlayerA ? scoreA : scoreB;
      const oppScore = isPlayerA ? scoreB : scoreA;

      totalScoreSum += myScore;
      scoreCount++;

      const oppName = isPlayerA ? (m.playerBName || "TBD") : (m.playerAName || "TBD");
      const didIWin = m.winnerId === teamId || (isPlayerA && m.winnerAOrB === "A") || (isPlayerB && m.winnerAOrB === "B");

      if (didIWin) {
        wins++;
        wonMatches.push(m);
      } else {
        losses++;
        lostMatches.push(m);
      }

      matchHistory.push({
        id: m.id,
        tournamentId: t.id,
        tournamentName: t.name,
        opponentName: oppName,
        roundName: m.roundName,
        result: didIWin ? "Win" : "Loss",
        score: `${myScore} - ${oppScore}`,
        date: m.date || t.startDate || new Date().toISOString().split("T")[0]
      });

      if (t.game) {
        if (!gameStats[t.game]) gameStats[t.game] = { wins: 0, losses: 0 };
        if (didIWin) gameStats[t.game].wins++;
        else gameStats[t.game].losses++;
      }

      if (!opponentStats[oppName]) opponentStats[oppName] = { wins: 0, losses: 0, matches: 0 };
      opponentStats[oppName].matches++;
      if (didIWin) opponentStats[oppName].wins++;
      else opponentStats[oppName].losses++;
    });

    tournamentRecords.push({
      tournamentId: t.id,
      isChampion: isChamp,
      isRunnerUp: isRunner,
      format: t.format,
      playedMatches,
      wonMatches,
      lostMatches
    });

    // Populate Season Stats
    const tSeason = t.season || "Season 2026";
    if (!seasonStats[tSeason]) {
      seasonStats[tSeason] = {
        seasonName: tSeason,
        wins: 0,
        losses: 0,
        totalMatches: 0,
        championships: 0,
        runnerUpFinishes: 0
      };
    }

    if (isChamp) {
      seasonStats[tSeason].championships++;
    }
    if (isRunner) {
      seasonStats[tSeason].runnerUpFinishes++;
    }

    playedMatches.forEach(m => {
      seasonStats[tSeason].totalMatches++;
      const isDemoOrMock = teamId === "team-1" || isMock;
      const isPlayerA = m.playerAId === teamId || (isDemoOrMock && m.playerAName?.toLowerCase() === finalTeamName.toLowerCase());
      const didIWin = m.winnerId === teamId || (isPlayerA && m.winnerAOrB === "A") || (!isPlayerA && m.winnerAOrB === "B");
      if (didIWin) {
        seasonStats[tSeason].wins++;
      } else {
        seasonStats[tSeason].losses++;
      }
    });

    // Determine Champion/Runner Up names
    const champName = t.championId 
      ? t.participants.find(p => p.id === t.championId)?.name || t.championId
      : "TBD";
    const runnerName = t.runnerUpId
      ? t.participants.find(p => p.id === t.runnerUpId)?.name || t.runnerUpId
      : "TBD";

    const tPlacements = calculateTournamentPlacements(t);
    const placement = tPlacements[teamId] || "Participation";

    timeline.push({
      tournamentId: t.id,
      tournamentName: t.name,
      date: t.startDate || new Date().toISOString().split("T")[0],
      placement,
      record: `${wonMatches.length} - ${lostMatches.length}`,
      championName: champName,
      runnerUpName: runnerName,
      category: t.category || "Esports",
      game: t.game || "Unknown",
      format: t.format,
      result: placement === "Champion" ? "🥇 Champion" : placement === "Runner-up" ? "🥈 Runner-up" : placement === "3rd Place" ? "🥉 3rd Place" : placement
    });
  });

  const totalMatches = wins + losses;
  const winRateVal = totalMatches > 0 ? (wins / totalMatches) * 100 : 0;
  const winRate = `${winRateVal.toFixed(1)}%`;

  matchHistory.sort((a, b) => b.date.localeCompare(a.date));
  timeline.sort((a, b) => b.date.localeCompare(a.date));

  let maxWinStreak = 0;
  let currentStreak = 0;
  const chronologicalHistory = [...matchHistory].reverse();
  chronologicalHistory.forEach(record => {
    if (record.result === "Win") {
      currentStreak++;
      if (currentStreak > maxWinStreak) {
        maxWinStreak = currentStreak;
      }
    } else {
      currentStreak = 0;
    }
  });

  const currentSeasonStats = seasonStats["Season 2026"] || {
    seasonName: "Season 2026",
    wins: 0,
    losses: 0,
    totalMatches: 0,
    championships: 0,
    runnerUpFinishes: 0
  };

  // Achievements evaluation for teams
  const achievementsList = [
    {
      id: "first-tournament",
      title: "First Tournament",
      description: "Registered team in a tournament.",
      unlocked: timeline.length >= 1
    },
    {
      id: "first-victory",
      title: "First Victory",
      description: "Won team's first completed match.",
      unlocked: wins >= 1
    },
    {
      id: "10-wins",
      title: "10 Wins",
      description: "Achieved 10 team match wins in your career.",
      unlocked: wins >= 10
    },
    {
      id: "25-wins",
      title: "25 Wins",
      description: "Achieved 25 team match wins in your career.",
      unlocked: wins >= 25
    },
    {
      id: "50-wins",
      title: "50 Wins",
      description: "Achieved 50 team match wins in your career.",
      unlocked: wins >= 50
    },
    {
      id: "100-wins",
      title: "100 Wins",
      description: "Achieved a legendary 100 team match wins in your career.",
      unlocked: wins >= 100
    },
    {
      id: "first-championship",
      title: "First Championship",
      description: "Won team's first tournament championship.",
      unlocked: championships >= 1
    },
    {
      id: "5-championships",
      title: "5 Championships",
      description: "Won five separate tournament championships.",
      unlocked: championships >= 5
    },
    {
      id: "10-championships",
      title: "10 Championships",
      description: "Won ten separate tournament championships.",
      unlocked: championships >= 10
    },
    {
      id: "winning-streak",
      title: "Winning Streak",
      description: "Achieved a 5+ match winning streak.",
      unlocked: maxWinStreak >= 5
    },
    {
      id: "season-champion",
      title: "Season Champion",
      description: "Won a team championship in the current season.",
      unlocked: Object.values(seasonStats).some(s => s.seasonName === "Season 2026" && s.championships >= 1)
    },
    {
      id: "veteran",
      title: "Veteran",
      description: "Participated in 10 or more tournaments as a team.",
      unlocked: timeline.length >= 10
    },
    {
      id: "marathon-competitor",
      title: "Marathon Competitor",
      description: "Played 25 or more matches as a team.",
      unlocked: totalMatches >= 25
    }
  ];

  const averageScore = scoreCount > 0 ? totalScoreSum / scoreCount : 0;

  return {
    id: teamId,
    name: finalTeamName,
    captainId: finalCaptainId,
    captainName,
    activePlayers: finalPlayers,
    substitutePlayers: finalSubstitutes || [],
    totalMatches,
    wins,
    losses,
    winRate,
    championships,
    runnerUpFinishes,
    thirdPlaceFinishes,
    matchHistory,
    achievements: achievementsList,
    gameStats,
    opponentStats,
    averageScore,
    isMock: false,
    seasonStats,
    currentSeasonStats,
    timeline,
    currentStreak,
    bestStreak: maxWinStreak,
    recentForm: matchHistory.slice(0, 5).map(m => m.result === "Win" ? "W" : "L")
  };
}
