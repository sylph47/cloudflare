/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Match, MatchStatus, Tournament, TournamentStatus } from "../types";
import { getIncidentReports } from "./officialEvidence";

export const isTournamentClosed = (
  tournament?: {
    status?: TournamentStatus | string | null;
    isArchived?: boolean;
    lifecycleState?: string | null;
  } | null
): boolean => {
  if (!tournament) return false;
  if (tournament.isArchived) return true;
  const statusUpper = String(tournament.status || "").toUpperCase();
  const lifecycleUpper = String(tournament.lifecycleState || "").toUpperCase();
  return (
    tournament.status === TournamentStatus.COMPLETED ||
    statusUpper === "COMPLETED" ||
    statusUpper === "ARCHIVED" ||
    statusUpper === "FINISHED" ||
    statusUpper === "CANCELLED" ||
    lifecycleUpper === "COMPLETED" ||
    lifecycleUpper === "ARCHIVED"
  );
};

export interface OfficialFixtureItem {
  match: Match;
  tournament: Tournament;
}

export interface OfficialFixtureBuckets {
  activeFixtures: OfficialFixtureItem[];
  completedFixtures: OfficialFixtureItem[];
  liveCount: number;
  readyCount: number;
  completedCount: number;
}

/**
 * Partitions tournament matches for the Official Assigned Fixtures Queue:
 * - Active/pending work orders (LIVE, READY, SCHEDULED) are strictly excluded for completed/archived tournaments.
 * - Completed matches (MatchStatus.COMPLETED) are preserved as historical records across both ongoing and completed tournaments.
 */
export const getOfficialFixtureBuckets = (
  tournaments: Tournament[] = []
): OfficialFixtureBuckets => {
  const activeFixtures: OfficialFixtureItem[] = [];
  const completedFixtures: OfficialFixtureItem[] = [];

  (tournaments || []).forEach((t) => {
    const seenMatchIds = new Set<string>();
    const tourneyClosed = isTournamentClosed(t);

    const collectMatches = (matches?: Match[]) => {
      matches?.forEach((m) => {
        if (!m || !m.id || seenMatchIds.has(m.id)) return;
        seenMatchIds.add(m.id);

        if (!m.playerAName || !m.playerBName) return;

        if (m.status === MatchStatus.COMPLETED) {
          completedFixtures.push({ match: m, tournament: t });
          return;
        }

        if (
          !tourneyClosed &&
          (m.status === MatchStatus.LIVE ||
            m.status === MatchStatus.READY ||
            m.status === MatchStatus.SCHEDULED)
        ) {
          activeFixtures.push({ match: m, tournament: t });
        }
      });
    };

    t.rounds?.forEach((r) => collectMatches(r.matches));
    t.playoffRounds?.forEach((r) => collectMatches(r.matches));
    t.groups?.forEach((g) => g.rounds?.forEach((r) => collectMatches(r.matches)));
  });

  const liveCount = activeFixtures.filter(
    (item) => item.match.status === MatchStatus.LIVE
  ).length;
  const readyCount = activeFixtures.filter(
    (item) =>
      item.match.status === MatchStatus.READY ||
      item.match.status === MatchStatus.SCHEDULED
  ).length;

  return {
    activeFixtures,
    completedFixtures,
    liveCount,
    readyCount,
    completedCount: completedFixtures.length,
  };
};

export const filterOfficialInvitations = <
  T extends {
    tournamentId: string;
    tournamentStatus?: string | null;
    status: string;
    expiresAt: string;
  }
>(
  invitations: T[] = [],
  tournaments?: Tournament[]
): T[] => {
  return (invitations || []).filter((inv) => {
    const matchedTourney = tournaments?.find((t) => t.id === inv.tournamentId);
    const closedByStatus = isTournamentClosed({ status: inv.tournamentStatus });
    const closedByState = isTournamentClosed(matchedTourney);
    const closed = closedByStatus || closedByState;

    // Hide unaccepted/pending work-order invitations when the tournament has completed or been archived,
    // while preserving ACCEPTED historical appointment records.
    if (closed && inv.status !== "ACCEPTED") {
      return false;
    }
    return true;
  });
};

export interface MatchOfficial {
  id: string;
  userId?: string;
  username?: string;
  displayName?: string;
  email?: string;
  user?: any;
  name: string;
  avatarUrl?: string;
  status: 'Available' | 'Busy' | 'Break' | 'Offline' | 'Unavailable';
  role?: string;
  assignedTournamentId?: string;
  assignedTournamentName?: string;
  matchesToday: number;
  averageMatchDuration: number; // in minutes
  incidentsHandled: number;
  performanceRating: number; // 1-5 scale
  certificationLevel: 'Regional' | 'National' | 'International' | 'Pro';
  languages: string[];
  venueAssignment?: string;
  specializations: string[];
  skillLevel: number; // 1-10

  // Historical data for Performance Dashboard
  matchesOfficiated: number;
  lateStarts: number;
  evidenceUploaded: number;
}

/**
 * Normalizes legacy or custom workforce/official roles for display and behavior.
 * Maps all referee role variants (MAIN_REFEREE, HEAD_REFEREE, ASSISTANT_REFEREE,
 * LINE_JUDGE, TABLE_OFFICIAL, "Main Referee", "Head Referee", "Assistant Referee",
 * "Line Judge", "Table Official", "REFEREE", "referee") to the standard single "Referee" role.
 * Preserves Organizer and Admin roles.
 */
export function formatOfficialRole(role?: string | null): string {
  if (!role) return 'Referee';
  const clean = role.trim();
  const upper = clean.toUpperCase().replace(/[\s-]+/g, '_');

  if (upper === 'ORGANIZER' || upper === 'TOURNAMENT_ORGANIZER') {
    return 'Tournament Organizer';
  }
  if (upper === 'ORGANIZER_MANAGED') {
    return 'Organizer-Managed';
  }
  if (upper === 'ADMIN' || upper === 'SUPER_ADMIN') {
    return 'Admin';
  }
  return 'Referee';
}

export const normalizeOfficialRole = formatOfficialRole;

/**
 * Safely calculates the average rating for a list of officials.
 * Handles empty arrays, missing values (null, undefined), NaN, and invalid numbers.
 * Returns fallback ("—" by default) when there are zero officials or no valid positive ratings.
 * Never fabricates a rating.
 */
export function calculateAverageRating(
  officials?: Array<{ performanceRating?: number | string | null } | null | undefined> | null,
  fallback: string = "—"
): string {
  if (!officials || !Array.isArray(officials) || officials.length === 0) {
    return fallback;
  }

  const validRatings: number[] = [];
  for (const official of officials) {
    if (!official) continue;
    const raw = official.performanceRating;
    if (raw === null || raw === undefined) continue;

    const num = typeof raw === "number" ? raw : typeof raw === "string" ? parseFloat(raw) : NaN;
    if (Number.isFinite(num) && !Number.isNaN(num) && num > 0) {
      validRatings.push(num);
    }
  }

  if (validRatings.length === 0) {
    return fallback;
  }

  const sum = validRatings.reduce((acc, curr) => acc + curr, 0);
  const avg = sum / validRatings.length;
  if (!Number.isFinite(avg) || Number.isNaN(avg)) {
    return fallback;
  }

  return avg.toFixed(2);
}

const STORAGE_KEY_OFFICIALS = "bc_match_officials_list";

const DEFAULT_OFFICIALS: MatchOfficial[] = [
  {
    id: "off-1",
    name: "Marcus Aurelius",
    avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
    status: "Available",
    assignedTournamentId: "T-1",
    assignedTournamentName: "Elite Championship",
    matchesToday: 2,
    averageMatchDuration: 28,
    incidentsHandled: 1,
    performanceRating: 4.9,
    certificationLevel: "Pro",
    languages: ["English", "Latin"],
    venueAssignment: "Main Stage",
    specializations: ["FPS", "MOBA"],
    skillLevel: 9,
    matchesOfficiated: 14,
    lateStarts: 0,
    evidenceUploaded: 8,
  },
  {
    id: "off-2",
    name: "Julius Caesar",
    avatarUrl: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80",
    status: "Busy",
    assignedTournamentId: "T-1",
    assignedTournamentName: "Elite Championship",
    matchesToday: 5,
    averageMatchDuration: 35,
    incidentsHandled: 3,
    performanceRating: 4.7,
    certificationLevel: "International",
    languages: ["English", "Italian", "Spanish"],
    venueAssignment: "Arena Alpha",
    specializations: ["Fighters", "Sports"],
    skillLevel: 8,
    matchesOfficiated: 22,
    lateStarts: 1,
    evidenceUploaded: 12,
  },
  {
    id: "off-3",
    name: "Diana Prince",
    avatarUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80",
    status: "Break",
    assignedTournamentId: "T-1",
    assignedTournamentName: "Elite Championship",
    matchesToday: 3,
    averageMatchDuration: 22,
    incidentsHandled: 0,
    performanceRating: 5.0,
    certificationLevel: "Pro",
    languages: ["English", "Greek", "French"],
    venueAssignment: "Court 3",
    specializations: ["Fighters", "Strategy"],
    skillLevel: 10,
    matchesOfficiated: 19,
    lateStarts: 0,
    evidenceUploaded: 14,
  },
  {
    id: "off-4",
    name: "Bruce Wayne",
    avatarUrl: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80",
    status: "Offline",
    matchesToday: 0,
    averageMatchDuration: 30,
    incidentsHandled: 0,
    performanceRating: 4.6,
    certificationLevel: "National",
    languages: ["English", "Japanese"],
    venueAssignment: "Vip Lounge",
    specializations: ["MOBA", "Strategy"],
    skillLevel: 7,
    matchesOfficiated: 8,
    lateStarts: 2,
    evidenceUploaded: 3,
  },
  {
    id: "off-5",
    name: "Sherlock Holmes",
    avatarUrl: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150&auto=format&fit=crop&q=80",
    status: "Available",
    assignedTournamentId: "T-1",
    assignedTournamentName: "Elite Championship",
    matchesToday: 4,
    averageMatchDuration: 42,
    incidentsHandled: 5,
    performanceRating: 4.8,
    certificationLevel: "Pro",
    languages: ["English", "French", "German"],
    venueAssignment: "Station 4",
    specializations: ["Strategy", "Card Games"],
    skillLevel: 9,
    matchesOfficiated: 25,
    lateStarts: 0,
    evidenceUploaded: 21,
  },
  {
    id: "off-6",
    name: "Ada Lovelace",
    avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
    status: "Unavailable",
    matchesToday: 0,
    averageMatchDuration: 25,
    incidentsHandled: 1,
    performanceRating: 4.95,
    certificationLevel: "International",
    languages: ["English", "German"],
    venueAssignment: "Main Stage",
    specializations: ["MOBA", "FPS"],
    skillLevel: 9,
    matchesOfficiated: 12,
    lateStarts: 0,
    evidenceUploaded: 10,
  }
];

import { isShowcaseModeActive, clearAllDemoCaches } from "../demo/showcaseManager";

export const clearDemoOfficialsCache = (): void => {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY_OFFICIALS);
  } catch (e) {
    console.warn("Error clearing demo officials cache", e);
  }
};

export const getOfficials = (options?: { isShowcase?: boolean; currentUser?: any; tournament?: any }): MatchOfficial[] => {
  const isShowcase = options?.isShowcase ?? isShowcaseModeActive(options?.currentUser, options?.tournament);

  // In normal / authenticated organizer mode:
  // Strictly DO NOT return DEFAULT_OFFICIALS or demo localStorage!
  if (!isShowcase) {
    clearDemoOfficialsCache();
    return [];
  }

  // In explicit Showcase Mode only:
  if (typeof window === "undefined") return DEFAULT_OFFICIALS;
  try {
    const data = localStorage.getItem(STORAGE_KEY_OFFICIALS);
    if (!data) {
      localStorage.setItem(STORAGE_KEY_OFFICIALS, JSON.stringify(DEFAULT_OFFICIALS));
      return DEFAULT_OFFICIALS;
    }
    return JSON.parse(data);
  } catch (e) {
    console.error("Error reading match officials", e);
    return DEFAULT_OFFICIALS;
  }
};

export const saveOfficials = (officials: MatchOfficial[], options?: { isShowcase?: boolean; currentUser?: any; tournament?: any }): void => {
  if (typeof window === "undefined") return;
  const isShowcase = options?.isShowcase ?? isShowcaseModeActive(options?.currentUser, options?.tournament);
  try {
    if (isShowcase) {
      localStorage.setItem(STORAGE_KEY_OFFICIALS, JSON.stringify(officials));
    }
  } catch (e) {
    console.error("Error saving match officials", e);
  }
};

export const updateOfficialStatus = (officialId: string, status: MatchOfficial['status'], options?: { isShowcase?: boolean; currentUser?: any; tournament?: any }): void => {
  const officials = getOfficials(options);
  const updated = officials.map(off => {
    if (off.id === officialId) {
      return { ...off, status };
    }
    return off;
  });
  saveOfficials(updated, options);
};

// Helper to flat map all matches in a tournament
export const getAllMatchesFromTournament = (tournament: Tournament): Match[] => {
  const matches: Match[] = [];
  if (tournament.rounds) {
    tournament.rounds.forEach(r => {
      if (r.matches) {
        r.matches.forEach(m => {
          matches.push({ ...m, roundName: r.name });
        });
      }
    });
  }
  if (tournament.playoffRounds) {
    tournament.playoffRounds.forEach(r => {
      if (r.matches) {
        r.matches.forEach(m => {
          matches.push({ ...m, roundName: r.name });
        });
      }
    });
  }
  if (tournament.groups) {
    tournament.groups.forEach(g => {
      if (g.rounds) {
        g.rounds.forEach(r => {
          if (r.matches) {
            r.matches.forEach(m => {
              matches.push({ ...m, roundName: `${g.name} - ${r.name}` });
            });
          }
        });
      }
    });
  }
  return matches;
};

// Derive match official metrics dynamically from real tournament state
export interface OfficialWorkloadMetrics {
  completedMatchesCount: number;
  remainingMatchesCount: number;
  currentMatch: Match | null;
  nextMatch: Match | null;
  workloadLevel: 'Low' | 'Medium' | 'High' | 'Overloaded';
  incidentsSubmitted: number;
}

export const getOfficialWorkload = (officialName: string, tournament: Tournament): OfficialWorkloadMetrics => {
  const allMatches = getAllMatchesFromTournament(tournament);
  const tourneyClosed = isTournamentClosed(tournament);
  
  // Matches assigned to this official
  const assigned = allMatches.filter(m => m.referee === officialName);
  
  const completed = assigned.filter(m => m.status === MatchStatus.COMPLETED);
  const live = tourneyClosed ? undefined : assigned.find(m => m.status === MatchStatus.LIVE);
  const remaining = tourneyClosed
    ? []
    : assigned.filter(m => m.status === MatchStatus.READY || m.status === MatchStatus.SCHEDULED);
  const next = remaining[0] || null;

  // Derive workload rating
  const activeCount = remaining.length + (live ? 1 : 0);
  let workloadLevel: 'Low' | 'Medium' | 'High' | 'Overloaded' = 'Low';
  if (activeCount > 3) {
    workloadLevel = 'Overloaded';
  } else if (activeCount === 3) {
    workloadLevel = 'High';
  } else if (activeCount > 0) {
    workloadLevel = 'Medium';
  }

  // Count incidents submitted by this official for this tournament
  const allIncidents = getIncidentReports();
  const incidents = allIncidents.filter(inc => {
    const isThisTourney = inc.tournamentId === tournament.id;
    const isThisMatch = assigned.some(m => m.id === inc.matchId);
    return isThisTourney && isThisMatch;
  }).length;

  return {
    completedMatchesCount: completed.length,
    remainingMatchesCount: remaining.length,
    currentMatch: live || null,
    nextMatch: next,
    workloadLevel,
    incidentsSubmitted: incidents
  };
};

// Update official status automatically based on their active match lifecycle
export const syncOfficialStatusWithMatchLifecycle = (officialId: string, officialName: string, tournament: Tournament): MatchOfficial['status'] => {
  const workload = getOfficialWorkload(officialName, tournament);
  const currentStatus = getOfficials().find(o => o.id === officialId)?.status || 'Available';

  if (currentStatus === 'Offline' || currentStatus === 'Unavailable') {
    return currentStatus;
  }

  let nextStatus: MatchOfficial['status'] = 'Available';
  if (workload.currentMatch) {
    nextStatus = 'Busy';
  } else if (currentStatus === 'Break') {
    nextStatus = 'Break';
  }

  updateOfficialStatus(officialId, nextStatus);
  return nextStatus;
};

// Update matches inside tournament structure with a new referee assignment
export const assignOfficialToMatch = (
  tournament: Tournament,
  matchId: string,
  officialName: string | undefined
): Tournament => {
  const updateMatchesArray = (matches: Match[]): Match[] => {
    return matches.map(m => {
      if (m.id === matchId) {
        if (!officialName) {
          return {
            ...m,
            referee: undefined,
            refereeId: undefined,
            isOrganizerManaged: false,
            officialAssignments: [],
          };
        }
        const isOrg = officialName === 'Organizer Managed' || officialName === 'ORGANIZER_MANAGED';
        return {
          ...m,
          referee: officialName,
          isOrganizerManaged: isOrg,
          officialAssignments: isOrg
            ? [{ role: 'ORGANIZER_MANAGED', id: `moa-${matchId}-org` } as any]
            : [{ role: 'MAIN_REFEREE', name: officialName, id: `moa-${matchId}-${officialName}` } as any],
        };
      }
      return m;
    });
  };

  const updatedRounds = tournament.rounds?.map(r => ({
    ...r,
    matches: updateMatchesArray(r.matches || [])
  }));

  const updatedPlayoffRounds = tournament.playoffRounds?.map(r => ({
    ...r,
    matches: updateMatchesArray(r.matches || [])
  }));

  const updatedGroups = tournament.groups?.map(g => ({
    ...g,
    rounds: g.rounds?.map(r => ({
      ...r,
      matches: updateMatchesArray(r.matches || [])
    }))
  }));

  return {
    ...tournament,
    rounds: updatedRounds,
    playoffRounds: updatedPlayoffRounds,
    groups: updatedGroups
  };
};
