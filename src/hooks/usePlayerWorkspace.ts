/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import {
  BracketChampState,
  Match,
  MatchStatus,
  Participant,
  Team,
  Tournament,
  TournamentStatus,
  UserProfile,
} from "../types";
import { getPlayerStatistics, PlayerStats } from "../utils/statisticsEngine";
import { isLocalOrDemoTournamentId, isShowcaseModeActive } from "../demo/showcaseManager";

export interface PlayerMatchItem {
  match: Match;
  tournament: Tournament;
  side: "A" | "B";
}

export interface PlayerWorkspaceStats {
  totalWins: number;
  totalLosses: number;
  totalMatches: number;
  winRate: number;
  winRateFormatted: string;
  totalTournaments: number;
  registeredTournamentsCount: number;
  activeTournaments: number;
  championships: number;
  detailedStats: PlayerStats | null;
}

export interface UsePlayerWorkspaceParams {
  currentUser: UserProfile | null | undefined;
  tournaments: Tournament[];
  teams: Team[];
  users?: UserProfile[];
}

export interface PlayerWorkspaceData {
  playerId: string;
  playerProfileId: string;
  playerName: string;
  myActiveTeams: Team[];
  myRegisteredTournaments: Tournament[];
  upcomingMatches: PlayerMatchItem[];
  recentResults: PlayerMatchItem[];
  allCompletedResults: PlayerMatchItem[];
  allMatches: PlayerMatchItem[];
  checkInRequiredTournaments: Tournament[];
  openPublicTournaments: Tournament[];
  playerStats: PlayerWorkspaceStats;
  collectTournamentMatches: (t: Tournament) => Match[];
  getPlayerSide: (m: Match, t?: Tournament) => "A" | "B" | null;
  getResultOutcome: (match: Match, side: "A" | "B") => "Won" | "Lost" | "Draw";
}

function userMatchesMember(
  member: UserProfile | null | undefined,
  playerId: string,
  playerProfileId: string
): boolean {
  if (!member) return false;
  if (playerId && (member.id === playerId || member.userId === playerId)) {
    return true;
  }
  if (
    playerProfileId &&
    (member.playerProfileId === playerProfileId || member.id === playerProfileId)
  ) {
    return true;
  }
  return false;
}

/**
 * Ownership check preserving backend/frontend canonical ownership rules:
 * inspects organizerProfile.userId, ownerId, organizerId, and organizerProfileId.
 */
export function isTournamentOwnedByUser(
  tournament: Tournament | null | undefined,
  currentUser: UserProfile | null | undefined
): boolean {
  if (!tournament || !currentUser) return false;
  const userId = currentUser.id;
  const organizerProfileId = currentUser.organizerProfileId;

  if (userId) {
    if (
      tournament.organizerProfile?.userId === userId ||
      tournament.ownerId === userId ||
      tournament.organizerId === userId ||
      (tournament as any).createdBy === userId ||
      (tournament as any).userId === userId
    ) {
      return true;
    }
  }

  if (
    organizerProfileId &&
    (tournament.organizerProfileId === organizerProfileId ||
      tournament.organizerProfile?.id === organizerProfileId)
  ) {
    return true;
  }

  return false;
}

/**
 * Collects all matches across rounds, group stage rounds, playoff rounds, and stages without duplicates.
 */
export function collectTournamentMatches(tournament: Tournament): Match[] {
  const seen = new Set<string>();
  const list: Match[] = [];

  const pushMatch = (m: Match | null | undefined) => {
    if (!m || !m.id || seen.has(m.id)) return;
    seen.add(m.id);
    list.push(m);
  };

  tournament.rounds?.forEach((r) => r.matches?.forEach(pushMatch));
  tournament.groups?.forEach((g) => g.rounds?.forEach((r) => r.matches?.forEach(pushMatch)));
  tournament.playoffRounds?.forEach((r) => r.matches?.forEach(pushMatch));
  tournament.stages?.forEach((stage) => {
    stage.rounds?.forEach((r) => r.matches?.forEach(pushMatch));
    stage.groups?.forEach((g) => g.rounds?.forEach((r) => r.matches?.forEach(pushMatch)));
    stage.playoffRounds?.forEach((r) => r.matches?.forEach(pushMatch));
  });

  return list;
}

/**
 * Derives all teams the current user captains or participates in.
 */
export function derivePlayerActiveTeams(
  teams: Team[],
  currentUser: UserProfile | null | undefined
): Team[] {
  if (!currentUser || !Array.isArray(teams)) return [];
  const playerId = currentUser.id || "";
  const playerProfileId = currentUser.playerProfileId || "";

  return teams.filter(
    (team) =>
      (playerId && team.captainId === playerId) ||
      (playerProfileId && team.captainPlayerProfileId === playerProfileId) ||
      team.players?.some((u) => userMatchesMember(u, playerId, playerProfileId)) ||
      team.substitutePlayers?.some((u) => userMatchesMember(u, playerId, playerProfileId))
  );
}

/**
 * Checks whether a tournament participant entry represents the current user or one of their active teams.
 */
export function doesParticipantMatchPlayer(
  participant: Participant | null | undefined,
  currentUser: UserProfile | null | undefined,
  myActiveTeams: Team[]
): boolean {
  if (!participant || !currentUser) return false;
  const playerId = currentUser.id || "";
  const playerProfileId = currentUser.playerProfileId || "";
  const playerName = currentUser.name || "";

  if (
    (playerId && participant.id === playerId) ||
    (playerId && participant.userId === playerId) ||
    (playerProfileId &&
      (participant.playerProfileId === playerProfileId || participant.id === playerProfileId)) ||
    (playerName && participant.name === playerName) ||
    (playerId && participant.captainId === playerId)
  ) {
    return true;
  }

  if (
    participant.players?.some((u) => userMatchesMember(u, playerId, playerProfileId)) ||
    participant.substitutePlayers?.some((u) => userMatchesMember(u, playerId, playerProfileId))
  ) {
    return true;
  }

  return myActiveTeams.some(
    (ut) =>
      ut.id === participant.id ||
      (participant.teamId && ut.id === participant.teamId) ||
      (ut.name && ut.name === participant.name) ||
      (ut.teamName && ut.teamName === participant.name) ||
      (participant.teamName &&
        (ut.name === participant.teamName || ut.teamName === participant.teamName))
  );
}

/**
 * Derives tournaments the player is registered in (individually or via one of their teams).
 */
export function deriveRegisteredTournaments(
  tournaments: Tournament[],
  currentUser: UserProfile | null | undefined,
  myActiveTeams: Team[]
): Tournament[] {
  if (!currentUser || !Array.isArray(tournaments)) return [];

  return tournaments.filter((t) => {
    const regStatusUpper =
      typeof t.userRegistrationStatus === "string"
        ? t.userRegistrationStatus.toUpperCase()
        : null;

    if (regStatusUpper === "APPROVED" || regStatusUpper === "PENDING") {
      return true;
    }
    if (regStatusUpper === "REJECTED" || regStatusUpper === "WITHDRAWN") {
      return false;
    }

    return Boolean(
      t.participants?.some(
        (p) =>
          p.registrationStatus !== "Rejected" &&
          p.approvalStatus !== "rejected" &&
          doesParticipantMatchPlayer(p, currentUser, myActiveTeams)
      )
    );
  });
}

/**
 * Identifies whether the player (or any of their teams/tournament participant entries) is Side A or Side B.
 */
export function getPlayerSideForMatch(
  match: Match,
  currentUser: UserProfile | null | undefined,
  myActiveTeams: Team[],
  tournament?: Tournament
): "A" | "B" | null {
  if (!currentUser || !match) return null;
  const playerId = currentUser.id || "";
  const playerProfileId = currentUser.playerProfileId || "";
  const playerName = currentUser.name || "";

  const matchedParticipantIds = new Set<string>();
  const matchedParticipantNames = new Set<string>();

  if (tournament?.participants) {
    tournament.participants.forEach((p) => {
      if (!doesParticipantMatchPlayer(p, currentUser, myActiveTeams)) return;
      if (p.id) matchedParticipantIds.add(p.id);
      if (p.registrationId) matchedParticipantIds.add(p.registrationId);
      if (p.teamId) matchedParticipantIds.add(p.teamId);
      if (p.playerProfileId) matchedParticipantIds.add(p.playerProfileId);
      if (p.userId) matchedParticipantIds.add(p.userId);
      if (p.name) matchedParticipantNames.add(p.name);
      if (p.teamName) matchedParticipantNames.add(p.teamName);
    });
  }

  const matchesSide = (sideId?: string, sideName?: string) => {
    if (sideId) {
      if (playerId && sideId === playerId) return true;
      if (playerProfileId && sideId === playerProfileId) return true;
      if (matchedParticipantIds.has(sideId)) return true;
    }
    if (sideName) {
      if (playerName && sideName === playerName) return true;
      if (matchedParticipantNames.has(sideName)) return true;
    }
    return myActiveTeams.some(
      (team) =>
        (sideId && team.id === sideId) ||
        (sideName && (team.name === sideName || team.teamName === sideName))
    );
  };

  if (matchesSide(match.playerAId, match.playerAName)) return "A";
  if (matchesSide(match.playerBId, match.playerBName)) return "B";
  return null;
}

/**
 * Determines Won/Lost/Draw outcome for a match from the player's perspective on the given side.
 */
export function getMatchOutcomeForSide(
  match: Match,
  side: "A" | "B",
  currentUser: UserProfile | null | undefined,
  myActiveTeams: Team[]
): "Won" | "Lost" | "Draw" {
  const playerId = currentUser?.id || "";
  const playerProfileId = currentUser?.playerProfileId || "";

  if (match.winnerAOrB === "draw") return "Draw";
  if (match.winnerAOrB === side) return "Won";
  if (match.winnerAOrB && match.winnerAOrB !== side) return "Lost";

  const mySideId = side === "A" ? match.playerAId : match.playerBId;
  if (match.winnerId && mySideId && match.winnerId === mySideId) return "Won";
  if (match.winnerId && playerId && match.winnerId === playerId) return "Won";
  if (match.winnerId && playerProfileId && match.winnerId === playerProfileId) return "Won";
  if (match.winnerId && myActiveTeams.some((t) => t.id === match.winnerId)) return "Won";

  if (typeof match.scoreA === "number" && typeof match.scoreB === "number") {
    if (match.scoreA === match.scoreB) return "Draw";
    const aWon = match.scoreA > match.scoreB;
    return (side === "A" && aWon) || (side === "B" && !aWon) ? "Won" : "Lost";
  }

  return "Lost";
}

function upcomingStatusPriority(status: MatchStatus): number {
  if (status === MatchStatus.LIVE) return 0;
  if (status === MatchStatus.READY) return 1;
  if (status === MatchStatus.SCHEDULED) return 2;
  return 3;
}

/**
 * Derives upcoming matches (sorted Live -> Ready -> Scheduled -> roundNumber),
 * completed match results, and combined sorted match history across rounds, groups, and playoffs.
 */
export function derivePlayerMatches(
  tournaments: Tournament[],
  currentUser: UserProfile | null | undefined,
  myActiveTeams: Team[]
): {
  upcomingMatches: PlayerMatchItem[];
  allCompletedResults: PlayerMatchItem[];
  recentResults: PlayerMatchItem[];
  allMatches: PlayerMatchItem[];
} {
  if (!currentUser || !Array.isArray(tournaments)) {
    return {
      upcomingMatches: [],
      allCompletedResults: [],
      recentResults: [],
      allMatches: [],
    };
  }

  const upcoming: PlayerMatchItem[] = [];
  const completed: PlayerMatchItem[] = [];

  tournaments.forEach((t) => {
    collectTournamentMatches(t).forEach((m) => {
      const side = getPlayerSideForMatch(m, currentUser, myActiveTeams, t);
      if (!side) return;
      if (m.status === MatchStatus.COMPLETED) {
        completed.push({ match: m, tournament: t, side });
      } else {
        upcoming.push({ match: m, tournament: t, side });
      }
    });
  });

  upcoming.sort((a, b) => {
    const prioDiff = upcomingStatusPriority(a.match.status) - upcomingStatusPriority(b.match.status);
    if (prioDiff !== 0) return prioDiff;
    return (a.match.roundNumber || 0) - (b.match.roundNumber || 0);
  });

  return {
    upcomingMatches: upcoming,
    allCompletedResults: completed,
    recentResults: completed.slice(0, 5),
    allMatches: [...upcoming, ...completed],
  };
}

/**
 * Derives registered tournaments awaiting player/team check-in.
 */
export function deriveCheckInRequiredTournaments(
  myRegisteredTournaments: Tournament[],
  currentUser: UserProfile | null | undefined,
  myActiveTeams: Team[]
): Tournament[] {
  if (!currentUser) return [];

  return myRegisteredTournaments.filter((t) => {
    if (!t.checkInEnabled || t.status !== TournamentStatus.SETUP) return false;
    const part = t.participants?.find((p) =>
      doesParticipantMatchPlayer(p, currentUser, myActiveTeams)
    );
    return Boolean(part && !part.checkedIn);
  });
}

/**
 * Derives discoverable open public tournaments the player is not enrolled in and does not own.
 */
export function deriveOpenPublicTournaments(
  tournaments: Tournament[],
  myRegisteredTournaments: Tournament[],
  currentUser?: UserProfile | null
): Tournament[] {
  if (!Array.isArray(tournaments)) return [];
  const inShowcase = isShowcaseModeActive(currentUser);

  return tournaments.filter((t) => {
    const isExplicitlyPrivate = (t as any).visibility === "PRIVATE" || t.isPublic === false;
    if (isExplicitlyPrivate || t.isArchived) return false;
    if (t.status === TournamentStatus.COMPLETED) return false;

    if (!inShowcase) {
      if (t.isMock === true || isLocalOrDemoTournamentId(t.id)) return false;
      const isPublic = t.isPublic === true || (t as any).visibility === "PUBLIC";
      if (!isPublic) return false;
    } else {
      const isPublic = t.isPublic === true || (t as any).visibility === "PUBLIC" || t.id === "t-1";
      if (!isPublic) return false;
      if (t.isMock && t.isPublic !== true) return false;
    }

    if (isTournamentOwnedByUser(t, currentUser)) return false;

    const isEnrolled = myRegisteredTournaments.some((reg) => reg.id === t.id);
    return !isEnrolled;
  });
}

/**
 * Reconciles statisticsEngine.ts outputs with currentUser legacy fields and derived match/registration counts.
 */
export function derivePlayerWorkspaceStats({
  currentUser,
  tournaments,
  teams,
  users,
  myActiveTeams,
  myRegisteredTournaments,
  allCompletedResults,
}: {
  currentUser: UserProfile | null | undefined;
  tournaments: Tournament[];
  teams: Team[];
  users?: UserProfile[];
  myActiveTeams: Team[];
  myRegisteredTournaments: Tournament[];
  allCompletedResults: PlayerMatchItem[];
}): PlayerWorkspaceStats {
  if (!currentUser) {
    return {
      totalWins: 0,
      totalLosses: 0,
      totalMatches: 0,
      winRate: 0,
      winRateFormatted: "0.0%",
      totalTournaments: 0,
      registeredTournamentsCount: 0,
      activeTournaments: 0,
      championships: 0,
      detailedStats: null,
    };
  }

  const resolvedUsers =
    users && users.length > 0
      ? users.some((u) => u.id === currentUser.id)
        ? users
        : [...users, currentUser]
      : [currentUser];

  const statsState: BracketChampState = {
    currentUser,
    users: resolvedUsers,
    teams,
    tournaments,
    systemLogs: [],
    auditLogs: [],
    notifications: [],
  };

  const detailedStats = getPlayerStatistics(
    statsState,
    currentUser.id,
    currentUser.name,
    currentUser.email
  );

  let derivedWins = 0;
  let derivedLosses = 0;
  allCompletedResults.forEach(({ match, side }) => {
    const outcome = getMatchOutcomeForSide(match, side, currentUser, myActiveTeams);
    if (outcome === "Won") derivedWins++;
    else if (outcome === "Lost") derivedLosses++;
  });

  const engineMatchWins = detailedStats.matchHistory.filter((m) => m.result === "Win").length;
  const engineMatchLosses = detailedStats.matchHistory.filter((m) => m.result === "Loss").length;
  const hasRecordedTournamentMatches =
    derivedWins > 0 || derivedLosses > 0 || detailedStats.matchHistory.length > 0;

  const totalWins = hasRecordedTournamentMatches
    ? Math.max(derivedWins, engineMatchWins)
    : detailedStats.wins;
  const totalLosses = hasRecordedTournamentMatches
    ? Math.max(derivedLosses, engineMatchLosses)
    : detailedStats.losses;
  const totalMatches = totalWins + totalLosses;
  const winRate = totalMatches > 0 ? Math.round((totalWins / totalMatches) * 100) : 0;
  const winRateVal = totalMatches > 0 ? (totalWins / totalMatches) * 100 : 0;
  const winRateFormatted = `${winRateVal.toFixed(1)}%`;

  const registeredTournamentsCount = myRegisteredTournaments.length;
  const totalTournaments = Math.max(
    registeredTournamentsCount,
    detailedStats.totalTournaments,
    currentUser.tournamentsPlayedCount || 0
  );
  const activeTournaments = myRegisteredTournaments.filter(
    (t) => t.status === TournamentStatus.LIVE
  ).length;

  return {
    totalWins,
    totalLosses,
    totalMatches,
    winRate,
    winRateFormatted,
    totalTournaments,
    registeredTournamentsCount,
    activeTournaments: Math.max(activeTournaments, detailedStats.activeTournaments),
    championships: detailedStats.championships,
    detailedStats,
  };
}

/**
 * Shared React hook centralizing all Player Workspace data derivation.
 * Note: All hooks are invoked unconditionally so callers with nullable currentUser remain hook-safe.
 */
export function usePlayerWorkspace({
  currentUser,
  tournaments,
  teams,
  users,
}: UsePlayerWorkspaceParams): PlayerWorkspaceData {
  const playerId = currentUser?.id || "";
  const playerProfileId = currentUser?.playerProfileId || "";
  const playerName = currentUser?.name || "";

  const myActiveTeams = React.useMemo(
    () => derivePlayerActiveTeams(teams, currentUser),
    [teams, currentUser]
  );

  const myRegisteredTournaments = React.useMemo(
    () => deriveRegisteredTournaments(tournaments, currentUser, myActiveTeams),
    [tournaments, currentUser, myActiveTeams]
  );

  const getPlayerSide = React.useMemo(
    () => (m: Match, t?: Tournament) =>
      getPlayerSideForMatch(m, currentUser, myActiveTeams, t),
    [currentUser, myActiveTeams]
  );

  const getResultOutcome = React.useMemo(
    () => (match: Match, side: "A" | "B") =>
      getMatchOutcomeForSide(match, side, currentUser, myActiveTeams),
    [currentUser, myActiveTeams]
  );

  const { upcomingMatches, allCompletedResults, recentResults, allMatches } = React.useMemo(
    () => derivePlayerMatches(tournaments, currentUser, myActiveTeams),
    [tournaments, currentUser, myActiveTeams]
  );

  const checkInRequiredTournaments = React.useMemo(
    () => deriveCheckInRequiredTournaments(myRegisteredTournaments, currentUser, myActiveTeams),
    [myRegisteredTournaments, currentUser, myActiveTeams]
  );

  const openPublicTournaments = React.useMemo(
    () => deriveOpenPublicTournaments(tournaments, myRegisteredTournaments, currentUser),
    [tournaments, myRegisteredTournaments, currentUser]
  );

  const playerStats = React.useMemo(
    () =>
      derivePlayerWorkspaceStats({
        currentUser,
        tournaments,
        teams,
        users,
        myActiveTeams,
        myRegisteredTournaments,
        allCompletedResults,
      }),
    [currentUser, tournaments, teams, users, myActiveTeams, myRegisteredTournaments, allCompletedResults]
  );

  return {
    playerId,
    playerProfileId,
    playerName,
    myActiveTeams,
    myRegisteredTournaments,
    upcomingMatches,
    recentResults,
    allCompletedResults,
    allMatches,
    checkInRequiredTournaments,
    openPublicTournaments,
    playerStats,
    collectTournamentMatches,
    getPlayerSide,
    getResultOutcome,
  };
}
