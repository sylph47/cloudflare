/**
 * NestJS Tournament Service Implementation with Live Backend Sync
 */

import { API_ENDPOINTS } from "../../api/endpoints";
import { apiGet, apiPost, apiPut, apiPatch, apiDelete } from "../../api/client";
import { PaginatedResponse, PaginationQueryParams } from "../../api/types";
import { Tournament, TournamentFormat, TournamentStatus, TournamentLifecycleState, Stage, StageOptions, StageParticipantSummary, Participant, Round, Match, MatchStatus, Group, normalizeRoundRobinTiebreakers } from "../../types";
import { ensureOrganizerProfile } from "./auth.service";
import { teamService } from "./team.service";
import { officialService } from "./official.service";
import { resolveGameRules } from "../../utils/gameRules";
import { generateRoundRobin, GroupStanding } from "../../utils/bracketGenerator";

export interface TournamentStandingsEntry {
  participantId: string;
  participantName: string;
  rank: number;
  played: number;
  wins: number;
  losses: number;
  draws: number;
  points: number;
}

export interface FinalizeGroupStageResponse {
  message: string;
  alreadyCompleted: boolean;
  tournamentId: string;
  stageId: string;
  status: string;
  groupCount: number;
}

export interface AdvanceStageResponse {
  message: string;
  alreadyAdvanced: boolean;
  tournamentId: string;
  currentStageId: string;
  sourceStageId: string;
  targetStageId: string;
  targetStageFormat: string;
  targetMatchFormat?: string | null;
  qualifiersPerGroup: number;
  qualifiedCount: number;
  participants: StageParticipantSummary[];
}

export interface CreateTournamentDto {
  name: string;
  game?: string;
  gameTitle?: string;
  format?: string;
  maxParticipants?: number;
  startDate?: string;
  description?: string;
  isPublic?: boolean;
  type?: 'Individual' | 'Team';
  tournamentType?: 'INDIVIDUAL' | 'TEAM';
  [key: string]: any;
}

export interface UpdateTournamentDto extends Partial<CreateTournamentDto> {
  status?: string;
  currentRound?: number;
}

/**
 * Maps any backend format string to frontend TournamentFormat enum
 */
export function mapBackendFormatToFrontend(fmt?: string): TournamentFormat {
  if (!fmt) return TournamentFormat.SINGLE_ELIMINATION;
  const upper = fmt.toUpperCase().replace(/[\s-]+/g, "_");
  switch (upper) {
    case "DOUBLE_ELIMINATION":
      return TournamentFormat.DOUBLE_ELIMINATION;
    case "ROUND_ROBIN":
      return TournamentFormat.ROUND_ROBIN;
    case "SWISS":
      return TournamentFormat.SWISS;
    case "GROUP_STAGE_PLAYOFFS":
    case "GROUP_STAGE":
      return TournamentFormat.GROUP_STAGE_PLAYOFFS;
    case "LEADERBOARD":
    case "BATTLE_ROYALE":
      return TournamentFormat.BATTLE_ROYALE;
    case "MULTI_STAGE":
      return TournamentFormat.MULTI_STAGE;
    case "SINGLE_ELIMINATION":
    default:
      return TournamentFormat.SINGLE_ELIMINATION;
  }
}

/**
 * Maps frontend TournamentFormat enum to backend format string enum
 */
export function mapFrontendFormatToBackend(fmt?: string | TournamentFormat): string {
  if (!fmt) return "SINGLE_ELIMINATION";
  if (fmt === TournamentFormat.DOUBLE_ELIMINATION || fmt === "Double Elimination") return "DOUBLE_ELIMINATION";
  if (fmt === TournamentFormat.ROUND_ROBIN || fmt === "Round Robin") return "ROUND_ROBIN";
  if (fmt === TournamentFormat.SWISS || fmt === "Swiss") return "SWISS";
  if (
    fmt === TournamentFormat.GROUP_STAGE_PLAYOFFS || 
    fmt === "Group Stage + Playoffs" || 
    fmt === "Group Stage" || 
    fmt === "GROUP_STAGE" || 
    fmt === "Groups" ||
    fmt === "GROUP_STAGE_PLAYOFFS"
  ) {
    return "GROUP_STAGE_PLAYOFFS";
  }
  if (fmt === TournamentFormat.BATTLE_ROYALE || fmt === "Battle Royale") return "LEADERBOARD";
  if (fmt === TournamentFormat.MULTI_STAGE || fmt === "Multi-Stage") return "MULTI_STAGE";
  return "SINGLE_ELIMINATION";
}

/**
 * Maps backend status to frontend TournamentStatus
 */
export function mapBackendStatusToFrontend(status?: string): TournamentStatus {
  if (!status) return TournamentStatus.SETUP;
  const upper = status.toUpperCase();
  if (upper === "LIVE" || upper === "IN_PROGRESS" || upper === "ONGOING") {
    return TournamentStatus.LIVE;
  }
  if (upper === "COMPLETED" || upper === "ARCHIVED" || upper === "FINISHED") {
    return TournamentStatus.COMPLETED;
  }
  return TournamentStatus.SETUP;
}

/**
 * Maps frontend status to backend TournamentStatus string
 */
export function mapFrontendStatusToBackend(status?: TournamentStatus | string): string {
  if (!status) return "DRAFT";
  const upper = String(status).toUpperCase();
  if (upper === "LIVE" || upper === "IN_PROGRESS" || upper === "ONGOING") return "LIVE";
  if (upper === "COMPLETED" || upper === "FINISHED") return "COMPLETED";
  if (upper === "ARCHIVED") return "ARCHIVED";
  if (upper === "REGISTRATION_CLOSED") return "REGISTRATION_CLOSED";
  if (upper === "REGISTRATION_OPEN" || upper === "OPEN") return "REGISTRATION_OPEN";
  if (upper === "PUBLISHED") return "PUBLISHED";
  return "DRAFT";
}

/**
 * Helper to encode / extract useBO5GrandFinal and stagesConfig metadata from tournament rules string
 */
export function extractTournamentMetadataRules(rawMetadataRules?: string | null): { rulesText?: string; useBO5GrandFinal: boolean; stagesConfig?: any[] } {
  if (!rawMetadataRules || typeof rawMetadataRules !== "string") {
    return { rulesText: undefined, useBO5GrandFinal: false, stagesConfig: undefined };
  }
  const trimmed = rawMetadataRules.trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object") {
        return {
          rulesText: parsed.text || undefined,
          useBO5GrandFinal: Boolean(parsed.useBO5GrandFinal),
          stagesConfig: Array.isArray(parsed.stagesConfig) ? parsed.stagesConfig : undefined,
        };
      }
    } catch {
      // Not JSON, continue to check tags
    }
  }
  if (trimmed.includes("[CONFIG:useBO5GrandFinal=true]")) {
    return {
      rulesText: trimmed.replace(/\[CONFIG:useBO5GrandFinal=true\]\n?/, "").trim() || undefined,
      useBO5GrandFinal: true,
      stagesConfig: undefined,
    };
  }
  if (trimmed.includes("<!--CONFIG:useBO5GrandFinal=true-->")) {
    return {
      rulesText: trimmed.replace(/<!--CONFIG:useBO5GrandFinal=true-->\n?/, "").trim() || undefined,
      useBO5GrandFinal: true,
      stagesConfig: undefined,
    };
  }
  return { rulesText: trimmed || undefined, useBO5GrandFinal: false, stagesConfig: undefined };
}

/**
 * Converts backend Bracket + matches into frontend Round[] array
 */
export function mapBackendBracketToRounds(
  bracket: any,
  participants: Participant[] = [],
  fallbackMatchFormat?: "BO1" | "BO3" | "BO5" | "Single Match" | string
): Round[] {
  if (!bracket || !Array.isArray(bracket.matches) || bracket.matches.length === 0) {
    return [];
  }

  const gameCanonical = (bracket.tournament?.gameTitle || bracket.tournament?.game) ? resolveGameRules(bracket.tournament.gameTitle || bracket.tournament.game) : null;
  const isBO5GF = Boolean(
    bracket.tournament?.useBO5GrandFinal ??
    bracket.tournament?.ruleSet?.useBO5GrandFinal ??
    extractTournamentMetadataRules(bracket.tournament?.metadata?.rules).useBO5GrandFinal
  );
  const resolvedMatchFormat = (
    bracket.matchFormat ||
    bracket.ruleSet?.matchFormat ||
    bracket.tournament?.ruleSet?.matchFormat ||
    bracket.tournament?.matchFormat ||
    fallbackMatchFormat ||
    (gameCanonical?.supportsBestOf ? gameCanonical.defaultMatchFormat : undefined) ||
    undefined
  );

  const participantMap = new Map<string, Participant>();
  for (const p of participants) {
    if (p.id) participantMap.set(p.id, p);
  }

  let maxRound = 0;
  for (const m of bracket.matches) {
    if (typeof m.round === "number" && m.round > maxRound) {
      maxRound = m.round;
    }
  }

  const allFrontendMatches: Match[] = [];

  for (const m of bracket.matches) {
    let playerAName = m.isBye ? "BYE" : undefined;
    let playerBName = m.isBye ? "BYE" : undefined;
    const pA = m.playerOneRegistrationId ? participantMap.get(m.playerOneRegistrationId) : undefined;
    const pB = m.playerTwoRegistrationId ? participantMap.get(m.playerTwoRegistrationId) : undefined;

    if (!pA && m.playerOneRegistration) {
      const reg = m.playerOneRegistration;
      playerAName = reg.playerProfile?.displayName || reg.notes || reg.displayName || "Participant";
    } else if (pA) {
      playerAName = pA.name;
    }

    if (!pB && m.playerTwoRegistration) {
      const reg = m.playerTwoRegistration;
      playerBName = reg.playerProfile?.displayName || reg.notes || reg.displayName || "Participant";
    } else if (pB) {
      playerBName = pB.name;
    }

    let status = MatchStatus.PENDING;
    if (m.status === "COMPLETED") status = MatchStatus.COMPLETED;
    else if (m.status === "LIVE") status = MatchStatus.LIVE;
    else if (m.status === "READY") status = MatchStatus.READY;
    else if (m.status === "BYE" || m.isBye) status = MatchStatus.COMPLETED;

    let winnerAOrB: 'A' | 'B' | undefined;
    if (m.winnerRegistrationId) {
      if (m.winnerRegistrationId === m.playerOneRegistrationId) winnerAOrB = 'A';
      else if (m.winnerRegistrationId === m.playerTwoRegistrationId) winnerAOrB = 'B';
    }

    const tourneyFormatStr = String((bracket as any)?.tournament?.format || (bracket as any)?.format || '').toUpperCase();
    const stage1FormatStr = String((bracket as any)?.tournament?.stages?.[0]?.format || (bracket as any)?.tournament?.stages?.[0]?.name || '').toUpperCase();
    const isGroupStageTournament = tourneyFormatStr.includes('GROUP') || 
                                   tourneyFormatStr.includes('ROUND_ROBIN') ||
                                   stage1FormatStr.includes('GROUP') ||
                                   stage1FormatStr.includes('ROUND_ROBIN');
    const groupNameMap = new Map<string, string>();
    if (Array.isArray((bracket as any)?.tournament?.groups)) {
      for (const g of (bracket as any).tournament.groups) {
        if (g.id && g.name) groupNameMap.set(g.id, g.name);
      }
    }

    const groupName = m.group?.name || (m.groupId ? groupNameMap.get(m.groupId) : undefined);
    const isGroupOrRRMatch = Boolean(m.roundRobinRoundId || m.groupId || m.group || isGroupStageTournament);

    let roundName = `Round ${m.round}`;
    if (isGroupOrRRMatch) {
      roundName = groupName ? `${groupName} - Round ${m.round}` : `Round ${m.round}`;
    } else if (m.bracketSide === "WINNERS") {
      roundName = `Winners Round ${m.round}`;
    } else if (m.bracketSide === "LOSERS") {
      roundName = `Losers Round ${m.round}`;
    } else if (m.bracketSide === "GRAND_FINAL") {
      roundName = m.isGrandFinalReset ? "Grand Finals (Reset)" : "Grand Finals";
    }

    const isGFMatch = m.bracketSide === "GRAND_FINAL" || (m.round === maxRound && bracket.matches.filter((x: any) => x.round === maxRound).length === 1);
    const matchFormat = (m.matchFormat || (isGFMatch && isBO5GF ? "BO5" : resolvedMatchFormat)) as "BO1" | "BO3" | "BO5" | "Single Match" | undefined;

    const activeSched = Array.isArray(m.schedules) ? m.schedules.find((s: any) => s.status !== 'CANCELLED') : null;
    const schedStart = activeSched?.scheduledStart || m.scheduledTime;
    const schedEnd = activeSched?.scheduledEnd;
    const venueName = activeSched?.venue?.name || m.resource || "";

    let matchDate = m.date || m.scheduledDate || "";
    let matchTime = m.time || "";
    let estStart = m.estimatedStartTime || "";
    let estEnd = m.estimatedEndTime || "";

    if (schedStart) {
      const dt = new Date(schedStart);
      if (!isNaN(dt.getTime())) {
        if (!matchDate) matchDate = dt.toISOString().split('T')[0];
        if (!matchTime) {
          const h = dt.getHours();
          const min = dt.getMinutes();
          const ampm = h >= 12 ? "PM" : "AM";
          const dh = h % 12 === 0 ? 12 : h % 12;
          const dm = String(min).padStart(2, "0");
          matchTime = `${dh}:${dm} ${ampm}`;
        }
        if (!estStart) estStart = matchTime;
      }
    }

    if (schedEnd) {
      const dtEnd = new Date(schedEnd);
      if (!isNaN(dtEnd.getTime()) && !estEnd) {
        const h = dtEnd.getHours();
        const min = dtEnd.getMinutes();
        const ampm = h >= 12 ? "PM" : "AM";
        const dh = h % 12 === 0 ? 12 : h % 12;
        const dm = String(min).padStart(2, "0");
        estEnd = `${dh}:${dm} ${ampm}`;
      }
    }

    const frontendMatch: Match = {
      id: m.id,
      matchId: m.id,
      roundNumber: m.round,
      roundName,
      matchIndex: (m.matchNumber || 1) - 1,
      matchNumber: m.matchNumber || 1,
      playerAId: m.playerOneRegistrationId || undefined,
      playerAName: playerAName || (m.isBye ? "BYE" : undefined),
      playerBId: m.playerTwoRegistrationId || undefined,
      playerBName: playerBName || (m.isBye ? "BYE" : undefined),
      scoreA: m.playerOneScore || 0,
      scoreB: m.playerTwoScore || 0,
      winnerId: m.winnerRegistrationId || undefined,
      winnerAOrB,
      status,
      bracketType: isGroupOrRRMatch ? undefined : (m.bracketSide === "WINNERS" ? "winners" : m.bracketSide === "LOSERS" ? "losers" : m.bracketSide === "GRAND_FINAL" ? "grand_final" : undefined),
      isGrandFinalReset: Boolean(m.isGrandFinalReset),
      nextMatchId: m.nextMatchId || undefined,
      nextMatchSlot: m.nextMatchSlot === "PLAYER_ONE" ? "A" : m.nextMatchSlot === "PLAYER_TWO" ? "B" : undefined,
      losersNextMatchId: m.loserNextMatchId || undefined,
      losersNextMatchSlot: m.loserNextMatchSlot === "PLAYER_ONE" ? "A" : m.loserNextMatchSlot === "PLAYER_TWO" ? "B" : undefined,
      date: matchDate,
      time: matchTime,
      resource: venueName,
      estimatedStartTime: estStart,
      estimatedEndTime: estEnd,
      referee: m.referee || m.refereeName || m.officialName || m.officialAssignments?.[0]?.tournamentOfficial?.user?.displayName || undefined,
      refereeId: m.refereeId || m.officialAssignments?.[0]?.tournamentOfficial?.userId || undefined,
      officialAssignments: m.officialAssignments || undefined,
      notes: m.isBye ? "Advanced by BYE" : "",
      matchFormat,
      groupId: m.groupId || undefined,
      groupName: groupName || undefined,
      roundRobinRoundId: m.roundRobinRoundId || undefined,
    };
    (frontendMatch as any).scheduledTime = schedStart;
    (frontendMatch as any).scheduledDate = matchDate;
    (frontendMatch as any).schedules = m.schedules;
    (frontendMatch as any).groupId = m.groupId || undefined;
    (frontendMatch as any).groupName = groupName || undefined;
    (frontendMatch as any).roundRobinRoundId = m.roundRobinRoundId || undefined;
    (frontendMatch as any).group = m.group || undefined;

    allFrontendMatches.push(frontendMatch);
  }

  // Populate verifiable feeder source references and placeholders across the match graph
  for (const src of allFrontendMatches) {
    if (src.nextMatchId) {
      const target = allFrontendMatches.find(m => m.id === src.nextMatchId || m.matchId === src.nextMatchId);
      if (target) {
        if (src.nextMatchSlot === 'A') {
          target.slotAFromMatchId = src.id;
          target.slotAIsLoserSource = false;
          if (!target.placeholderA || target.placeholderA === "TBD") {
            target.placeholderA = `Winner of ${src.roundName || `Match ${src.matchNumber}`}`;
          }
        } else if (src.nextMatchSlot === 'B') {
          target.slotBFromMatchId = src.id;
          target.slotBIsLoserSource = false;
          if (!target.placeholderB || target.placeholderB === "TBD") {
            target.placeholderB = `Winner of ${src.roundName || `Match ${src.matchNumber}`}`;
          }
        }
      }
    }
    if (src.losersNextMatchId) {
      const target = allFrontendMatches.find(m => m.id === src.losersNextMatchId || m.matchId === src.losersNextMatchId);
      if (target) {
        if (src.losersNextMatchSlot === 'A') {
          target.slotAFromMatchId = src.id;
          target.slotAIsLoserSource = true;
          if (!target.placeholderA || target.placeholderA === "TBD") {
            target.placeholderA = `Loser of ${src.roundName || `Match ${src.matchNumber}`}`;
          }
        } else if (src.losersNextMatchSlot === 'B') {
          target.slotBFromMatchId = src.id;
          target.slotBIsLoserSource = true;
          if (!target.placeholderB || target.placeholderB === "TBD") {
            target.placeholderB = `Loser of ${src.roundName || `Match ${src.matchNumber}`}`;
          }
        }
      }
    }
  }

  const isDoubleElim = allFrontendMatches.some(m => m.bracketType === 'losers' || m.bracketType === 'grand_final');

  if (!isDoubleElim) {
    // Single Elimination / Round Robin / Swiss grouping
    const tourneyFormatStr = String((bracket as any)?.tournament?.format || (bracket as any)?.format || '').toUpperCase();
    const isSwissFormat = tourneyFormatStr.includes('SWISS') || (!isDoubleElim && allFrontendMatches.some(m => (m as any).swissRoundId));
    const stage1FormatStr = String((bracket as any)?.tournament?.stages?.[0]?.format || (bracket as any)?.tournament?.stages?.[0]?.name || '').toUpperCase();
    const isGroupOrRR = tourneyFormatStr.includes('GROUP') || 
                        tourneyFormatStr.includes('ROUND_ROBIN') || 
                        stage1FormatStr.includes('GROUP') ||
                        stage1FormatStr.includes('ROUND_ROBIN') ||
                        allFrontendMatches.some(m => Boolean(m.roundRobinRoundId || m.groupId || (m as any).group));

    const roundMap = new Map<number, Match[]>();
    for (const m of allFrontendMatches) {
      const rNum = m.roundNumber;
      if (!roundMap.has(rNum)) roundMap.set(rNum, []);
      roundMap.get(rNum)!.push(m);
    }
    const sortedRoundNumbers = Array.from(roundMap.keys()).sort((a, b) => a - b);
    const totalRounds = bracket.totalRounds || sortedRoundNumbers.length;

    const resultRounds: Round[] = sortedRoundNumbers.map(rNum => {
      const matches = roundMap.get(rNum)!.sort((a, b) => (a.matchNumber || 0) - (b.matchNumber || 0));
      let name = `Round ${rNum}`;
      if (!isSwissFormat && !isGroupOrRR) {
        if (totalRounds - rNum === 0) name = "Finals";
        else if (totalRounds - rNum === 1) name = "Semifinals";
        else if (totalRounds - rNum === 2) name = "Quarterfinals";
      }

      return {
        roundNumber: rNum,
        name,
        matches,
        isLosersBracket: false,
        matchFormat: resolvedMatchFormat as any,
      };
    });

    if (isSwissFormat && totalRounds > sortedRoundNumbers.length) {
      const maxExisting = sortedRoundNumbers.length > 0 ? Math.max(...sortedRoundNumbers) : 0;
      for (let r = maxExisting + 1; r <= totalRounds; r++) {
        resultRounds.push({
          roundNumber: r,
          name: `Round ${r} (Pending)`,
          matches: [],
          isLosersBracket: false,
          matchFormat: resolvedMatchFormat as any,
        });
      }
    }

    return resultRounds;
  }

  // Double Elimination: Partition into Winners, Losers, and Grand Finals rounds
  const wbMatches = allFrontendMatches.filter(m => m.bracketType === 'winners' || (!m.bracketType && m.id.startsWith('WB-')));
  const lbMatches = allFrontendMatches.filter(m => m.bracketType === 'losers' || (!m.bracketType && m.id.startsWith('LB-')));
  const gfMatches = allFrontendMatches.filter(m => m.bracketType === 'grand_final' || (!m.bracketType && m.id.startsWith('GF-')));

  const resultRounds: Round[] = [];

  // 1. Winners Bracket Rounds
  const wbRoundMap = new Map<number, Match[]>();
  for (const m of wbMatches) {
    const r = m.roundNumber;
    if (!wbRoundMap.has(r)) wbRoundMap.set(r, []);
    wbRoundMap.get(r)!.push(m);
  }
  const sortedWBRounds = Array.from(wbRoundMap.keys()).sort((a, b) => a - b);
  const totalWBRounds = sortedWBRounds.length;

  sortedWBRounds.forEach((wbNum, idx) => {
    const matches = wbRoundMap.get(wbNum)!.sort((a, b) => (a.matchNumber || 0) - (b.matchNumber || 0));
    let name = `Winners Round ${idx + 1}`;
    if (idx === totalWBRounds - 1) name = "Winners Final";
    else if (idx === totalWBRounds - 2) name = "Winners Semifinals";
    else if (idx === totalWBRounds - 3) name = "Winners Quarterfinals";

    matches.forEach(m => {
      m.roundNumber = idx + 1;
      m.roundName = name;
      m.bracketType = 'winners';
    });

    resultRounds.push({
      roundNumber: idx + 1,
      name,
      matches,
      isLosersBracket: false,
      matchFormat: resolvedMatchFormat as any,
    });
  });

  // 2. Losers Bracket Rounds
  const lbRoundMap = new Map<number, Match[]>();
  for (const m of lbMatches) {
    const r = m.roundNumber;
    if (!lbRoundMap.has(r)) lbRoundMap.set(r, []);
    lbRoundMap.get(r)!.push(m);
  }
  const sortedLBRounds = Array.from(lbRoundMap.keys()).sort((a, b) => a - b);
  const totalLBRounds = sortedLBRounds.length;

  sortedLBRounds.forEach((lbNum, idx) => {
    const matches = lbRoundMap.get(lbNum)!.sort((a, b) => (a.matchNumber || 0) - (b.matchNumber || 0));
    let name = `Losers Round ${idx + 1}`;
    if (idx === totalLBRounds - 1) name = "Losers Final";
    else if (idx === totalLBRounds - 2 && totalLBRounds > 1) name = "Losers Semifinal";

    const displayRoundNumber = totalWBRounds + idx + 1;
    matches.forEach(m => {
      m.roundNumber = displayRoundNumber;
      m.roundName = name;
      m.bracketType = 'losers';
    });

    resultRounds.push({
      roundNumber: displayRoundNumber,
      name,
      matches,
      isLosersBracket: true,
      matchFormat: resolvedMatchFormat as any,
    });
  });

  // 3. Grand Finals Round
  if (gfMatches.length > 0) {
    const sortedGFMatches = gfMatches.sort((a, b) => {
      if (a.isGrandFinalReset && !b.isGrandFinalReset) return 1;
      if (!a.isGrandFinalReset && b.isGrandFinalReset) return -1;
      return (a.matchNumber || 1) - (b.matchNumber || 1);
    });

    const gfRoundNumber = totalWBRounds + totalLBRounds + 1;
    sortedGFMatches.forEach(m => {
      m.roundNumber = gfRoundNumber;
      m.bracketType = 'grand_final';
      m.roundName = m.isGrandFinalReset ? "Grand Finals (Reset)" : "Grand Finals";
    });

    resultRounds.push({
      roundNumber: gfRoundNumber,
      name: "Grand Finals",
      matches: sortedGFMatches,
      isLosersBracket: false,
      matchFormat: (isBO5GF ? "BO5" : resolvedMatchFormat) as any,
    });
  }

  return resultRounds;
}

/**
 * Normalizes backend Tournament DTO into frontend Tournament model
 */
export function normalizeTournamentDto(raw: any): Tournament {
  if (!raw) {
    throw new Error("Cannot normalize null tournament record");
  }

  const format = mapBackendFormatToFrontend(raw.format);
  const status = mapBackendStatusToFrontend(raw.status);
  const isTeam = raw.type === "TEAM" || raw.tournamentType === "TEAM" || Boolean(raw.settings?.allowTeams);

  const rawRegistrations = Array.isArray(raw.registrations) ? raw.registrations : [];
  const rawParticipants: any[] = [];
  if (Array.isArray(raw.participants) && raw.participants.length > 0) {
    rawParticipants.push(...raw.participants);
  }
  if (rawRegistrations.length > 0) {
    if (rawParticipants.length === 0) {
      rawParticipants.push(...rawRegistrations);
    } else {
      for (const reg of rawRegistrations) {
        const alreadyPresent = rawParticipants.some(p =>
          (reg.id && (p.id === reg.id || p.registrationId === reg.id)) ||
          (reg.teamId && (p.teamId === reg.teamId || p.id === reg.teamId)) ||
          (reg.playerProfileId && (p.playerProfileId === reg.playerProfileId || p.id === reg.playerProfileId))
        );
        if (!alreadyPresent) {
          rawParticipants.push(reg);
        }
      }
    }
  }

  const participants: Participant[] = rawParticipants.map((p: any) => {
    const playerProf = p.playerProfile || (p.user ? p.user.playerProfile : undefined);
    const displayName =
      p.name ||
      p.displayName ||
      playerProf?.displayName ||
      p.notes ||
      p.user?.displayName ||
      p.team?.name ||
      p.teamName ||
      "Participant";

    const rawStatus = (p.status || p.registrationStatus || (p.registrationApproved ? 'Approved' : 'Pending')).toUpperCase();
    const regStatus =
      rawStatus === 'APPROVED' ? 'Approved' :
      rawStatus === 'REJECTED' ? 'Rejected' :
      rawStatus === 'WAITLISTED' ? 'Waitlisted' :
      rawStatus === 'WITHDRAWN' ? 'Rejected' :
      'Pending';

    const isExplicitRegistration = Boolean(p.tournamentId || p.participantType || p.teamId || p.playerProfileId || p.status);
    const registrationId = isExplicitRegistration ? (p.id || p.registrationId) : (p.registrationId || (String(p.id).startsWith("reg_") ? p.id : undefined));
    const userId = p.userId || p.user?.id || playerProf?.userId || (!isExplicitRegistration && p.id && !String(p.id).startsWith("reg_") && !String(p.id).startsWith("p-") ? p.id : undefined);
    const playerProfileId = p.playerProfileId || playerProf?.id;
    const teamId = p.teamId || p.team?.id;
    const captainId = p.captainId || p.team?.captainId || p.team?.founderId;
    const username = p.username || p.user?.username || playerProf?.user?.username || playerProf?.username || (typeof displayName === 'string' && !displayName.includes(' ') && displayName !== 'Participant' ? displayName : undefined);
    const players = Array.isArray(p.players) 
      ? p.players 
      : Array.isArray(p.team?.players) 
      ? p.team.players 
      : Array.isArray(p.team?.members) 
      ? p.team.members.map((m: any) => m.user || m) 
      : undefined;

    return {
      id: p.id || p.participantId || p.playerProfileId || playerProf?.id || `p-${Date.now()}-${Math.random()}`,
      userId,
      playerProfileId,
      registrationId,
      username,
      name: displayName,
      displayName,
      email: p.email || p.user?.email || "",
      teamName: p.teamName || p.team?.name || undefined,
      teamId,
      captainId,
      players,
      substitutePlayers: Array.isArray(p.substitutePlayers) ? p.substitutePlayers : undefined,
      registrationApproved: regStatus === 'Approved',
      registrationStatus: regStatus,
      approvalStatus: regStatus === 'Approved' ? 'approved' : regStatus === 'Rejected' ? 'rejected' : 'pending',
      checkedIn: Boolean(p.checkedIn || p.isCheckedIn || p.checkInStatus === 'CHECKED_IN'),
      seed: p.seed ?? undefined,
      registeredAt: p.createdAt || p.registeredAt,
    };
  });

  let rounds: Round[] = Array.isArray(raw.rounds) && raw.rounds.length > 0
    ? raw.rounds
    : Array.isArray(raw.bracket?.rounds) && raw.bracket.rounds.length > 0
    ? raw.bracket.rounds
    : [];

  const canonicalRules = resolveGameRules(raw.gameTitle || raw.game);
  const tourneyMatchFormat = raw.ruleSet?.matchFormat || raw.tournamentRuleSet?.matchFormat || raw.matchFormat || (raw.bracket as any)?.matchFormat || (canonicalRules.supportsBestOf ? canonicalRules.defaultMatchFormat : "Single Match");
  if (rounds.length === 0 && raw.bracket?.matches) {
    if (!raw.bracket.tournament) {
      raw.bracket.tournament = {
        format: raw.format,
        groups: raw.groups,
        name: raw.name,
        gameTitle: raw.gameTitle || raw.game,
        category: raw.category,
      };
    }
    rounds = mapBackendBracketToRounds(raw.bracket, participants, tourneyMatchFormat);
  } else if (rounds.length > 0) {
    const backendMatches: any[] = [];
    if (Array.isArray(raw.bracket?.matches)) backendMatches.push(...raw.bracket.matches);
    if (Array.isArray(raw.matches)) backendMatches.push(...raw.matches);
    if (Array.isArray(raw.groups)) {
      for (const g of raw.groups) {
        if (Array.isArray(g.matches)) backendMatches.push(...g.matches);
      }
    }

    const backendMatchMap = new Map<string, any>();
    for (const bm of backendMatches) {
      if (bm.id) backendMatchMap.set(bm.id, bm);
      if (bm.round && bm.matchNumber) {
        const side = bm.bracketSide || "WINNERS";
        backendMatchMap.set(`${side}-${bm.round}-${bm.matchNumber}`, bm);
        if (bm.groupId) {
          backendMatchMap.set(`${bm.groupId}-${bm.round}-${bm.matchNumber}`, bm);
        }
        if (!backendMatchMap.has(`${bm.round}-${bm.matchNumber}`)) {
          backendMatchMap.set(`${bm.round}-${bm.matchNumber}`, bm);
        }
      }
      if (bm.playerOneRegistrationId && bm.playerTwoRegistrationId) {
        backendMatchMap.set(`players:${bm.playerOneRegistrationId}_${bm.playerTwoRegistrationId}`, bm);
        backendMatchMap.set(`players:${bm.playerTwoRegistrationId}_${bm.playerOneRegistrationId}`, bm);
      }
    }

    rounds = rounds.map(r => ({
      ...r,
      matches: (r.matches || []).map(m => {
        const side = m.bracketType === 'losers' || (typeof m.id === 'string' && (m.id.startsWith('LB-') || m.id.startsWith('lb-')))
          ? 'LOSERS'
          : (m.bracketType === 'grand_final' || (typeof m.id === 'string' && (m.id.startsWith('GF-') || m.id.startsWith('gf-'))))
          ? 'GRAND_FINAL'
          : 'WINNERS';
        const roundNum = m.roundNumber || r.roundNumber;
        const matchNum = m.matchNumber || ((m.matchIndex ?? 0) + 1);

        const bm =
          (m.id && backendMatchMap.get(m.id)) ||
          (m.matchId && backendMatchMap.get(m.matchId)) ||
          (m.groupId && backendMatchMap.get(`${m.groupId}-${roundNum}-${matchNum}`)) ||
          backendMatchMap.get(`${side}-${roundNum}-${matchNum}`) ||
          (m.playerAId && m.playerBId && backendMatchMap.get(`players:${m.playerAId}_${m.playerBId}`)) ||
          backendMatchMap.get(`${roundNum}-${matchNum}`);

        if (bm) {
          const activeSched = Array.isArray(bm.schedules) ? bm.schedules.find((s: any) => s.status !== 'CANCELLED') : null;
          const schedStart = activeSched?.scheduledStart || bm.scheduledTime;
          const schedEnd = activeSched?.scheduledEnd;
          const venueName = activeSched?.venue?.name || bm.resource || m.resource || "";

          let matchDate = m.date || (m as any).scheduledDate || "";
          let matchTime = m.time || "";
          let estStart = m.estimatedStartTime || "";
          let estEnd = m.estimatedEndTime || "";

          if (schedStart) {
            const dt = new Date(schedStart);
            if (!isNaN(dt.getTime())) {
              if (!matchDate) matchDate = dt.toISOString().split('T')[0];
              if (!matchTime) {
                const h = dt.getHours();
                const min = dt.getMinutes();
                const ampm = h >= 12 ? "PM" : "AM";
                const dh = h % 12 === 0 ? 12 : h % 12;
                const dm = String(min).padStart(2, "0");
                matchTime = `${dh}:${dm} ${ampm}`;
              }
              if (!estStart) estStart = matchTime;
            }
          }

          if (schedEnd) {
            const dtEnd = new Date(schedEnd);
            if (!isNaN(dtEnd.getTime()) && !estEnd) {
              const h = dtEnd.getHours();
              const min = dtEnd.getMinutes();
              const ampm = h >= 12 ? "PM" : "AM";
              const dh = h % 12 === 0 ? 12 : h % 12;
              const dm = String(min).padStart(2, "0");
              estEnd = `${dh}:${dm} ${ampm}`;
            }
          }

          const isBmCompleted = bm.status === 'COMPLETED';
          const isBmLive = bm.status === 'LIVE' || bm.status === 'IN_PROGRESS';

          return {
            ...m,
            id: bm.id,
            matchId: bm.id,
            originalLocalId: m.id !== bm.id ? m.id : (m.originalLocalId || m.id),
            date: matchDate,
            time: matchTime,
            resource: venueName,
            estimatedStartTime: estStart,
            estimatedEndTime: estEnd,
            scheduledTime: schedStart || (m as any).scheduledTime,
            schedules: bm.schedules || (m as any).schedules,
            matchFormat: m.matchFormat || tourneyMatchFormat,
            scoreA: isBmCompleted ? (bm.playerOneScore ?? m.scoreA ?? 0) : (m.scoreA ?? 0),
            scoreB: isBmCompleted ? (bm.playerTwoScore ?? m.scoreB ?? 0) : (m.scoreB ?? 0),
            status: isBmCompleted ? MatchStatus.COMPLETED : (isBmLive ? MatchStatus.LIVE : m.status),
            winnerId: bm.winnerRegistrationId || m.winnerId,
            winnerAOrB: isBmCompleted && bm.winnerRegistrationId
              ? (bm.winnerRegistrationId === m.playerAId ? 'A' : bm.winnerRegistrationId === m.playerBId ? 'B' : m.winnerAOrB)
              : m.winnerAOrB,
          };
        }
        return {
          ...m,
          matchFormat: m.matchFormat || tourneyMatchFormat
        };
      })
    }));
  }

  const extractedRulesInfo = extractTournamentMetadataRules(raw.metadata?.rules);
  const stagesConfigFromRules = extractedRulesInfo.stagesConfig;

  const rawStagesList: any[] = Array.isArray(raw.stages) && raw.stages.length > 0
    ? raw.stages
    : Array.isArray(stagesConfigFromRules)
    ? stagesConfigFromRules
    : [];

  const rawBracketsList: any[] = Array.isArray(raw.brackets) && raw.brackets.length > 0
    ? raw.brackets
    : (raw.bracket ? [raw.bracket] : []);

  const mappedGroups: Group[] | undefined = Array.isArray(raw.groups) && raw.groups.length > 0
    ? raw.groups.map((g: any) => {
        const pIds = Array.isArray(g.participants)
          ? g.participants.map((gp: any) => gp.registrationId || gp.id).filter(Boolean)
          : (Array.isArray(g.participantIds) ? g.participantIds : []);

        const gName = g.name || `Group ${g.id.slice(0, 4)}`;
        const gStage = g.stageId
          ? rawStagesList.find((s: any) => s.id === g.stageId)
          : rawStagesList[0];
        const gMatchFormat = (gStage?.ruleSet?.matchFormat || gStage?.matchFormat || tourneyMatchFormat) as any;
        const gStageBracket = g.stageId
          ? rawBracketsList.find((b: any) => b.stageId === g.stageId)
          : raw.bracket;

        // Map persisted standings from backend g.standings
        const mappedStandings: GroupStanding[] = Array.isArray(g.standings) && g.standings.length > 0
          ? g.standings.map((s: any, idx: number) => {
              const regId = s.registrationId || s.id;
              const p = participants.find(part => part.id === regId || (part as any).registrationId === regId);
              return {
                id: regId,
                name: s.name || p?.name || s.registration?.playerProfile?.displayName || `Player ${idx + 1}`,
                played: s.gamesPlayed ?? (s.wins + s.losses + (s.draws || 0)),
                wins: s.wins ?? 0,
                losses: s.losses ?? 0,
                draws: s.draws ?? 0,
                points: s.points ?? 0,
                scoreFor: s.pointsFor ?? s.scoreFor ?? 0,
                scoreAgainst: s.pointsAgainst ?? s.scoreAgainst ?? 0,
                scoreDiff: s.scoreDifference ?? s.scoreDiff ?? 0,
                currentRank: s.currentRank ?? (idx + 1),
                initialSeed: p?.seed ?? (idx + 1),
                playedAgainst: [],
                headToHeadPoints: {},
                opponentsDefeated: [],
                opponentsDrawn: [],
                sonnebornBerger: 0,
                buchholz: 0,
              };
            }).sort((a: any, b: any) => (a.currentRank || 0) - (b.currentRank || 0))
          : [];

        let groupRounds: Round[] = [];
        if (Array.isArray(g.rounds) && g.rounds.length > 0) {
          const gBackendMatches = Array.isArray(g.matches)
            ? g.matches
            : (Array.isArray(gStageBracket?.matches) ? gStageBracket.matches.filter((bm: any) => bm.groupId === g.id) : []);

          groupRounds = g.rounds.map((r: Round) => ({
            ...r,
            matchFormat: r.matchFormat || gMatchFormat,
            matches: (r.matches || []).map(m => {
              const roundNum = m.roundNumber || r.roundNumber;
              const matchNum = m.matchNumber || ((m.matchIndex ?? 0) + 1);
              const bm = gBackendMatches.find((x: any) =>
                x.id === m.id ||
                x.id === m.matchId ||
                (x.round === roundNum && x.matchNumber === matchNum) ||
                (m.playerAId && m.playerBId && (
                  (x.playerOneRegistrationId === m.playerAId && x.playerTwoRegistrationId === m.playerBId) ||
                  (x.playerOneRegistrationId === m.playerBId && x.playerTwoRegistrationId === m.playerAId)
                ))
              );

              return {
                ...m,
                id: bm?.id || m.id,
                matchId: bm?.id || m.matchId || m.id,
                originalLocalId: bm && m.id !== bm.id ? m.id : (m.originalLocalId || m.id),
                groupId: g.id,
                groupName: gName,
                matchFormat: m.matchFormat || gMatchFormat,
                roundName: m.roundName && m.roundName.includes(gName) ? m.roundName : `${gName} - Round ${r.roundNumber}`,
                ...(bm && bm.status === 'COMPLETED' ? {
                  scoreA: bm.playerOneScore ?? m.scoreA ?? 0,
                  scoreB: bm.playerTwoScore ?? m.scoreB ?? 0,
                  status: MatchStatus.COMPLETED,
                  winnerId: bm.winnerRegistrationId || m.winnerId,
                } : {}),
              };
            }),
          }));
        } else {
          let gMatches = rounds.flatMap(r => r.matches || []).filter(m => (m as any).groupId === g.id);
          if (gMatches.length === 0 && Array.isArray(gStageBracket?.matches)) {
            const backendGMatches = gStageBracket.matches.filter((m: any) => m.groupId === g.id);
            if (backendGMatches.length > 0) {
              gMatches = mapBackendBracketToRounds({ matches: backendGMatches, tournament: { format: raw.format, groups: raw.groups, name: raw.name, ruleSet: gStage?.ruleSet || raw.ruleSet } }, participants, gMatchFormat).flatMap(r => r.matches || []);
            }
          }
          if (gMatches.length === 0 && Array.isArray(g.matches) && g.matches.length > 0) {
            gMatches = mapBackendBracketToRounds({ matches: g.matches, tournament: { format: raw.format, groups: raw.groups, name: raw.name, ruleSet: gStage?.ruleSet || raw.ruleSet } }, participants, gMatchFormat).flatMap(r => r.matches || []);
          }

          if (gMatches.length > 0) {
            const grMap = new Map<number, Match[]>();
            for (const gm of gMatches) {
              const rn = gm.roundNumber || 1;
              if (!grMap.has(rn)) grMap.set(rn, []);
              grMap.get(rn)!.push({
                ...gm,
                groupId: g.id,
                groupName: gName,
                roundName: gm.roundName && gm.roundName.includes(gName) ? gm.roundName : `${gName} - Round ${rn}`,
              });
            }
            groupRounds = Array.from(grMap.keys()).sort((a, b) => a - b).map(rn => ({
              roundNumber: rn,
              name: `Round ${rn}`,
              matches: grMap.get(rn)!.sort((a, b) => (a.matchNumber || 0) - (b.matchNumber || 0)),
              isLosersBracket: false,
              matchFormat: gMatchFormat,
            }));
          } else if (pIds.length >= 2) {
            // Reconstruct group fixtures using round robin pairing algorithm so rounds and matches are never 0
            const groupParticipants = participants.filter(p => pIds.includes(p.id));
            const genRounds = generateRoundRobin(groupParticipants);
            const standingsMap = new Map<string, any>();
            if (Array.isArray(g.standings)) {
              g.standings.forEach((s: any) => standingsMap.set(s.registrationId || s.id, s));
            }
            const allCompleted = standingsMap.size > 0 && Array.from(standingsMap.values()).every(s => (s.gamesPlayed || 0) > 0);

            groupRounds = genRounds.map((r: Round) => ({
              ...r,
              name: `${gName} - ${r.name}`,
              matchFormat: r.matchFormat || gMatchFormat,
              matches: (r.matches || []).map((m: Match) => {
                const sA = m.playerAId ? standingsMap.get(m.playerAId) : null;
                const sB = m.playerBId ? standingsMap.get(m.playerBId) : null;
                const isCompleted = allCompleted && Boolean(m.playerAId && m.playerBId);
                let winnerId = m.winnerId;
                let scoreA = m.scoreA ?? 0;
                let scoreB = m.scoreB ?? 0;
                if (isCompleted && m.playerAId && m.playerBId) {
                  const rankA = sA?.currentRank ?? 99;
                  const rankB = sB?.currentRank ?? 99;
                  if (rankA < rankB) {
                    winnerId = m.playerAId;
                    scoreA = 1;
                    scoreB = 0;
                  } else {
                    winnerId = m.playerBId;
                    scoreA = 0;
                    scoreB = 1;
                  }
                }
                return {
                  ...m,
                  id: `${g.id}-${m.id}`,
                  matchId: `${g.id}-${m.id}`,
                  groupId: g.id,
                  groupName: gName,
                  matchFormat: m.matchFormat || gMatchFormat,
                  roundName: `${gName} - Round ${r.roundNumber}`,
                  status: isCompleted ? MatchStatus.COMPLETED : m.status,
                  scoreA,
                  scoreB,
                  winnerId,
                };
              }),
            }));
          }
        }

        return {
          id: g.id,
          stageId: g.stageId || undefined,
          name: gName,
          participantIds: pIds,
          rounds: groupRounds,
          standings: mappedStandings.length > 0 ? mappedStandings : undefined,
        };
      })
    : (Array.isArray(raw.groups) ? raw.groups : undefined);

  const primaryBracketStage = raw.bracket?.stageId
    ? rawStagesList.find((s: any) => s.id === raw.bracket.stageId)
    : (format === TournamentFormat.MULTI_STAGE ? rawStagesList[0] : null);
  const bracketBelongsToNonGroupStage =
    format === TournamentFormat.MULTI_STAGE &&
    primaryBracketStage &&
    mapBackendFormatToFrontend(primaryBracketStage.format) !== TournamentFormat.GROUP_STAGE_PLAYOFFS;

  const isSingleBracketFormat =
    format === TournamentFormat.SINGLE_ELIMINATION ||
    format === TournamentFormat.DOUBLE_ELIMINATION ||
    format === TournamentFormat.SWISS ||
    format === TournamentFormat.ROUND_ROBIN;

  const shouldDerivePlayoffsFromPrimaryBracket =
    !isSingleBracketFormat &&
    !bracketBelongsToNonGroupStage &&
    (
      format === TournamentFormat.GROUP_STAGE_PLAYOFFS ||
      (format === TournamentFormat.MULTI_STAGE && (
        (Array.isArray(mappedGroups) && mappedGroups.length > 0) ||
        rawStagesList.some((s: any) => mapBackendFormatToFrontend(s.format) === TournamentFormat.GROUP_STAGE_PLAYOFFS)
      ))
    );

  const playoffBackendMatches = (shouldDerivePlayoffsFromPrimaryBracket && Array.isArray(raw.bracket?.matches))
    ? raw.bracket.matches.filter((m: any) => !m.groupId && !m.roundRobinRoundId)
    : [];

  let playoffRounds: Round[] = Array.isArray(raw.playoffRounds) && raw.playoffRounds.length > 0
    ? raw.playoffRounds
    : [];

  if (playoffRounds.length === 0 && playoffBackendMatches.length > 0) {
    playoffRounds = mapBackendBracketToRounds(
      {
        matches: playoffBackendMatches,
        tournament: {
          format: TournamentFormat.SINGLE_ELIMINATION,
          name: raw.name,
          gameTitle: raw.gameTitle || raw.game,
          category: raw.category,
        },
      },
      participants,
      tourneyMatchFormat
    );
  }

  const stages: Stage[] = rawStagesList.map((st: any, idx: number) => {
    const cfg = stagesConfigFromRules
      ? (stagesConfigFromRules[idx] || stagesConfigFromRules.find((c: any) => c.order === st.order || c.name === st.name || c.id === st.id))
      : null;
    const stageFormat = mapBackendFormatToFrontend(st.format || cfg?.format);
    const stageRuleSet = st.ruleSet || cfg?.ruleSet || undefined;
    const stageMatchFormat = (
      stageRuleSet?.matchFormat ||
      cfg?.options?.matchFormat ||
      cfg?.matchFormat ||
      st.matchFormat ||
      undefined
    ) as "BO1" | "BO3" | "BO5" | "Single Match" | undefined;
    const stageStatus = mapBackendStatusToFrontend(st.status || cfg?.status);
    const rawParticipantSource = String(cfg?.participantSource || st.participantSource || (idx === 0 ? 'registration_pool' : 'previous_stage')).toLowerCase();
    const participantSource: 'manual' | 'previous_stage' | 'registration_pool' =
      rawParticipantSource === 'previous_stage'
        ? 'previous_stage'
        : rawParticipantSource === 'manual'
          ? 'manual'
          : 'registration_pool';
    const qualifiersPerGroup =
      st.qualifiersPerGroup ??
      stageRuleSet?.qualifiersPerGroup ??
      cfg?.qualifiersPerGroup ??
      cfg?.options?.qualifiersPerGroup ??
      st.options?.qualifiersPerGroup ??
      undefined;
    const qualificationRule = cfg?.qualificationRule || st.qualificationRule || 'top_4';
    const qualificationCount =
      cfg?.qualificationCount ??
      st.qualificationCount ??
      cfg?.options?.qualificationCount ??
      st.options?.qualificationCount ??
      qualifiersPerGroup ??
      4;
    const explicitTiebreakers = Array.isArray(st.stageOptions?.tiebreakers)
      ? normalizeRoundRobinTiebreakers(st.stageOptions.tiebreakers)
      : Array.isArray(st.options?.tiebreakers)
      ? normalizeRoundRobinTiebreakers(st.options.tiebreakers)
      : Array.isArray(cfg?.stageOptions?.tiebreakers)
      ? normalizeRoundRobinTiebreakers(cfg.stageOptions.tiebreakers)
      : Array.isArray(cfg?.options?.tiebreakers)
      ? normalizeRoundRobinTiebreakers(cfg.options.tiebreakers)
      : undefined;

    const resolvedStageOptionsObj: StageOptions = {
      ...(cfg?.options && typeof cfg.options === "object" ? cfg.options : {}),
      ...(cfg?.stageOptions && typeof cfg.stageOptions === "object" ? cfg.stageOptions : {}),
      ...(st.options && typeof st.options === "object" ? st.options : {}),
      ...(st.stageOptions && typeof st.stageOptions === "object" ? st.stageOptions : {}),
      ...(explicitTiebreakers !== undefined ? { tiebreakers: explicitTiebreakers } : {}),
    };

    const stageOptions = {
      ...resolvedStageOptionsObj,
      ...(qualifiersPerGroup !== undefined ? { qualifiersPerGroup } : {}),
      ...(stageMatchFormat ? { matchFormat: stageMatchFormat } : {}),
      qualificationCount,
    };

    const isFirstStage = idx === 0 || st.order === 1;
    const isSecondStage = idx === 1 || st.order === 2;

    const stageBracket =
      rawBracketsList.find((b: any) => b.stageId === st.id) ||
      (st.bracket?.matches ? st.bracket : null) ||
      (rawStagesList.length <= 1 ? (raw.bracket || rawBracketsList[0]) : null);

    const stageSpecificGroups = mappedGroups
      ? mappedGroups.filter((g: Group) => (g.stageId ? g.stageId === st.id : isFirstStage))
      : undefined;
    const resolvedStageGroups =
      st.groups ||
      (stageSpecificGroups && stageSpecificGroups.length > 0 ? stageSpecificGroups : undefined);

    let stageRounds: Round[] = Array.isArray(st.rounds) && st.rounds.length > 0
      ? st.rounds
      : (Array.isArray(cfg?.rounds) && cfg.rounds.length > 0 ? cfg.rounds : []);
    let stagePlayoffRounds: Round[] | undefined =
      Array.isArray(st.playoffRounds) && st.playoffRounds.length > 0
        ? st.playoffRounds
        : undefined;

    if (stageFormat === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
      if (stageRounds.length === 0 && resolvedStageGroups && resolvedStageGroups.length > 0 && resolvedStageGroups[0].rounds?.length > 0) {
        stageRounds = resolvedStageGroups[0].rounds;
      }
      if (!stagePlayoffRounds && isSecondStage && playoffRounds.length > 0) {
        stagePlayoffRounds = playoffRounds;
      } else if (!stagePlayoffRounds && rawStagesList.length === 1 && playoffRounds.length > 0) {
        stagePlayoffRounds = playoffRounds;
      }
    } else if (stageBracket && Array.isArray(stageBracket.matches) && stageBracket.matches.length > 0) {
      const stageNonGroupMatches = stageBracket.matches.filter((m: any) => !m.groupId && !m.roundRobinRoundId);
      const matchesToMap = stageNonGroupMatches.length > 0 ? stageNonGroupMatches : stageBracket.matches;
      stageRounds = mapBackendBracketToRounds(
        {
          ...stageBracket,
          matches: matchesToMap,
          matchFormat: stageMatchFormat || stageBracket.matchFormat || tourneyMatchFormat,
          ruleSet: stageRuleSet || stageBracket.ruleSet,
          tournament: {
            ...raw,
            format: st.format || raw.format,
            stages: [st],
            groups: raw.groups,
            ruleSet: stageRuleSet || raw.ruleSet,
          },
        },
        participants,
        stageMatchFormat || tourneyMatchFormat
      );
      if (isSecondStage && playoffRounds.length === 0) {
        playoffRounds = stageRounds;
      }
      if (!stagePlayoffRounds && isSecondStage && format === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
        stagePlayoffRounds = stageRounds;
      }
    } else if (isFirstStage && rawStagesList.length <= 1 && rounds.length > 0 && playoffRounds.length === 0) {
      stageRounds = rounds;
    } else if (isSecondStage && format === TournamentFormat.GROUP_STAGE_PLAYOFFS && playoffRounds.length > 0) {
      stageRounds = playoffRounds;
      stagePlayoffRounds = playoffRounds;
    }

    const rawStageParticipants = Array.isArray(st.participants)
      ? st.participants
      : (Array.isArray(st.qualifiedParticipants) ? st.qualifiedParticipants : undefined);
    const qualifiedParticipants: StageParticipantSummary[] | undefined = rawStageParticipants
      ? rawStageParticipants.map((sp: any) => ({
          id: sp.id ?? null,
          stageId: sp.stageId || st.id,
          registrationId: sp.registrationId || sp.id,
          sourceStageId: sp.sourceStageId ?? null,
          sourceGroupId: sp.sourceGroupId ?? null,
          sourceGroupName: sp.sourceGroupName ?? null,
          sourceRank: sp.sourceRank ?? null,
          seed: sp.seed ?? null,
          status: sp.status,
          playerName: sp.playerName || sp.registration?.playerProfile?.displayName || sp.name,
        }))
      : undefined;

    let qualifiedParticipantIds: string[] | undefined = Array.isArray(st.qualifiedParticipantIds)
      ? st.qualifiedParticipantIds
      : Array.isArray(cfg?.qualifiedParticipantIds)
      ? cfg.qualifiedParticipantIds
      : qualifiedParticipants
      ? qualifiedParticipants.map((sp) => sp.registrationId).filter(Boolean)
      : undefined;

    if ((!qualifiedParticipantIds || qualifiedParticipantIds.length === 0) && idx > 0 && stageRounds.length > 0) {
      const derivedIds = new Set<string>();
      for (const r of stageRounds) {
        for (const m of r.matches || []) {
          if (m.playerAId) derivedIds.add(m.playerAId);
          if (m.playerBId) derivedIds.add(m.playerBId);
        }
      }
      if (derivedIds.size > 0) {
        qualifiedParticipantIds = Array.from(derivedIds);
      }
    }

    let resolvedStageStatus = stageStatus;
    if (format !== TournamentFormat.MULTI_STAGE && isFirstStage) {
      const allGroupMatchesCompleted = Boolean(
        resolvedStageGroups &&
        resolvedStageGroups.length > 0 &&
        resolvedStageGroups.every(g => g.rounds?.length > 0 && g.rounds.every(r => r.matches?.length > 0 && r.matches.every(m => m.status === MatchStatus.COMPLETED)))
      );
      if (allGroupMatchesCompleted || playoffRounds.length > 0) {
        resolvedStageStatus = TournamentStatus.COMPLETED;
      } else if (!st.status) {
        resolvedStageStatus = TournamentStatus.LIVE;
      }
    } else if (format !== TournamentFormat.MULTI_STAGE && isSecondStage && playoffRounds.length > 0 && !st.status) {
      resolvedStageStatus = TournamentStatus.LIVE;
    } else if (!st.status && stageRounds.length > 0 && stageStatus === TournamentStatus.SETUP) {
      resolvedStageStatus = TournamentStatus.SETUP;
    }

    return {
      id: st.id || cfg?.id || `stage-${idx + 1}-${Date.now()}`,
      name: st.name || cfg?.name || `Stage ${idx + 1}`,
      order: st.order ?? cfg?.order ?? (idx + 1),
      format: stageFormat,
      status: resolvedStageStatus,
      configStatus: st.configStatus || cfg?.configStatus || undefined,
      ruleSet: stageRuleSet,
      matchFormat: stageMatchFormat,
      qualifiersPerGroup,
      participantSource,
      qualificationRule,
      qualificationCount,
      seedingOption: st.seedingOption ?? cfg?.seedingOption ?? undefined,
      qualifiedParticipantIds,
      qualifiedParticipants,
      stageOptions: resolvedStageOptionsObj,
      options: stageOptions,
      rounds: stageRounds,
      playoffRounds: stagePlayoffRounds,
      groups: resolvedStageGroups,
    };
  });

  if (stages.length === 1 && (format === TournamentFormat.GROUP_STAGE_PLAYOFFS || playoffRounds.length > 0)) {
    stages.push({
      id: `stage-playoffs-${raw.id || Date.now()}`,
      name: 'Playoffs (Phase 2)',
      order: 2,
      format: TournamentFormat.SINGLE_ELIMINATION,
      status: playoffRounds.length > 0 ? TournamentStatus.LIVE : TournamentStatus.SETUP,
      participantSource: 'previous_stage',
      qualificationRule: 'top_4',
      seedingOption: 'cross_group',
      qualificationCount: playoffRounds[0]?.matches ? playoffRounds[0].matches.length * 2 : 4,
      options: { playoffFormat: TournamentFormat.SINGLE_ELIMINATION },
      rounds: playoffRounds,
      playoffRounds: playoffRounds,
    });
  }

  const organizerProfile = raw.organizerProfile;
  const organizerName =
    organizerProfile?.organizationName ||
    raw.organizerName ||
    raw.ownerName ||
    "Tournament Organizer";

  // Canonical user ID of the owner is organizerProfile.userId
  const ownerId = organizerProfile?.userId || raw.ownerId || raw.userId || "";
  const organizerId = organizerProfile?.userId || raw.organizerId || ownerId;
  const organizerProfileId = organizerProfile?.id || raw.organizerProfileId || undefined;

  const gameTitle = raw.gameTitle || raw.game || "Custom Competition";
  const canonical = resolveGameRules(gameTitle, raw.category);
  const resolvedSupportsBestOf = raw.supportsBestOf !== undefined ? raw.supportsBestOf : canonical.supportsBestOf;
  const resolvedDefaultFormat = resolvedSupportsBestOf
    ? (raw.defaultMatchFormat || raw.ruleSet?.matchFormat || canonical.defaultMatchFormat)
    : "Single Match";

  const rawStatus = (raw.status || "").toUpperCase();
  const hasBracketMatches = (rounds && rounds.length > 0) || Boolean(raw.bracket?.matches && raw.bracket.matches.length > 0);
  const isBracketLocked = Boolean(
    raw.bracketLocked ||
    (raw.bracket?.status === "LIVE" && hasBracketMatches) ||
    (raw.bracket?.status === "GENERATED" && hasBracketMatches) ||
    (raw.bracket?.status === "COMPLETED" && hasBracketMatches) ||
    ((rawStatus === "LIVE" || rawStatus === "IN_PROGRESS" || rawStatus === "ONGOING" || rawStatus === "COMPLETED") && hasBracketMatches) ||
    hasBracketMatches
  );

  const isRegistrationOpen = typeof raw.isRegistrationOpen === "boolean"
    ? raw.isRegistrationOpen
    : (
        rawStatus === "REGISTRATION_OPEN" &&
        rawStatus !== "LIVE" &&
        rawStatus !== "IN_PROGRESS" &&
        rawStatus !== "ONGOING" &&
        rawStatus !== "REGISTRATION_CLOSED" &&
        rawStatus !== "COMPLETED" &&
        rawStatus !== "ARCHIVED" &&
        !hasBracketMatches &&
        !isBracketLocked
      );

  let lifecycleState: TournamentLifecycleState = 'DRAFT';
  if (rawStatus === 'ARCHIVED' || raw.isArchived) {
    lifecycleState = 'ARCHIVED';
  } else if (rawStatus === 'COMPLETED') {
    lifecycleState = 'COMPLETED';
  } else if (rawStatus === 'LIVE' || rawStatus === 'IN_PROGRESS' || rawStatus === 'ONGOING') {
    lifecycleState = raw.isPaused ? 'PAUSED' : 'LIVE';
  } else if (hasBracketMatches || (isBracketLocked && hasBracketMatches)) {
    lifecycleState = 'BRACKET_GENERATED';
  } else if (raw.isCheckInActive || Boolean(raw.settings?.checkInRequired && rawStatus === 'CHECK_IN')) {
    lifecycleState = 'CHECK_IN';
  } else if (rawStatus === 'REGISTRATION_CLOSED') {
    lifecycleState = 'REGISTRATION_CLOSED';
  } else if (rawStatus === 'REGISTRATION_OPEN' || isRegistrationOpen) {
    lifecycleState = 'REGISTRATION_OPEN';
  } else {
    lifecycleState = 'DRAFT';
  }

  return {
    id: raw.id || `tourney-${Date.now()}`,
    name: raw.name || "Untitled Tournament",
    game: gameTitle,
    category: raw.category || canonical.category,
    format,
    type: isTeam ? "Team" : "Individual",
    tournamentType: isTeam ? "TEAM" : "INDIVIDUAL",
    maxParticipants: raw.settings?.maxParticipants || raw.maxParticipants || 16,
    isRegistrationOpen,
    canRegister: typeof raw.canRegister === "boolean" ? raw.canRegister : isRegistrationOpen,
    isFull: Boolean(raw.isFull),
    currentParticipantCount: typeof raw.currentParticipantCount === "number" ? raw.currentParticipantCount : participants.length,
    registrationCloseReason: raw.registrationCloseReason ?? null,
    userRegistrationStatus: raw.userRegistrationStatus ?? raw.currentUserRegistration?.status ?? raw.userRegistration?.status ?? null,
    userRegistrationId: raw.userRegistrationId ?? raw.currentUserRegistration?.id ?? raw.userRegistration?.id ?? null,
    currentUserRegistration: raw.currentUserRegistration || raw.userRegistration || undefined,
    registrations: rawRegistrations,
    settings: raw.settings,
    slug: raw.slug || undefined,
    canonicalUrl: raw.canonicalUrl || undefined,
    shareUrl: raw.shareUrl || undefined,
    bracketLocked: isBracketLocked,
    lifecycleState,
    startDate: raw.settings?.tournamentStart || raw.startDate || new Date().toISOString(),
    description: raw.description || "",
    status,
    organizerName,
    ownerId,
    organizerId,
    organizerProfileId,
    ownerName: organizerName,
    isPublic: raw.visibility !== "PRIVATE" && raw.isPublic !== false,
    isArchived: raw.status === "ARCHIVED" || Boolean(raw.isArchived),
    bannerUrl: raw.bannerImage || raw.bannerUrl || undefined,
    brandingLogoUrl: raw.logoImage || raw.brandingLogoUrl || undefined,
    rules: extractTournamentMetadataRules(raw.metadata?.rules).rulesText !== undefined
      ? extractTournamentMetadataRules(raw.metadata?.rules).rulesText
      : (raw.metadata?.rules || raw.rules || undefined),
    streamLink: raw.metadata?.streamUrl || raw.streamLink || undefined,
    discordLink: raw.metadata?.discordUrl || raw.discordLink || undefined,
    websiteLink: raw.metadata?.website || raw.websiteLink || undefined,
    participants,
    rounds: (() => {
      if (format === TournamentFormat.MULTI_STAGE && stages.length > 0) {
        const activeNormalizedStage = stages.find(s => s.id === (raw.currentStageId || stages[0]?.id)) || stages[0];
        if (activeNormalizedStage?.rounds && activeNormalizedStage.rounds.length > 0) {
          return activeNormalizedStage.rounds;
        }
      }
      return (format === TournamentFormat.GROUP_STAGE_PLAYOFFS && mappedGroups?.[0]?.rounds?.length)
        ? mappedGroups[0].rounds
        : (rounds.length > 0 ? rounds : (mappedGroups?.[0]?.rounds || []));
    })(),
    stages,
    stageOptions:
      format === TournamentFormat.ROUND_ROBIN && stages[0]?.stageOptions && Object.keys(stages[0].stageOptions).length > 0
        ? stages[0].stageOptions
        : raw.stageOptions || undefined,
    groups: mappedGroups,
    playoffRounds,
    currentStageId: raw.currentStageId || (playoffRounds.length > 0 && stages.length > 1 ? stages[1].id : stages[0]?.id) || undefined,
    announcements: Array.isArray(raw.announcements) ? raw.announcements : [],
    relegatedSlots: raw.relegatedSlots,
    scoreRule: raw.scoreRule || canonical.scoreRule,
    supportsBestOf: resolvedSupportsBestOf,
    defaultMatchFormat: resolvedDefaultFormat,
    useBO5GrandFinal: resolvedSupportsBestOf
      ? Boolean(
          raw.useBO5GrandFinal ??
          raw.ruleSet?.useBO5GrandFinal ??
          raw.metadata?.useBO5GrandFinal ??
          extractTournamentMetadataRules(raw.metadata?.rules).useBO5GrandFinal
        )
      : false,
    seedingMethod: raw.seedingMethod || "Random",
    grandFinalFormat: raw.grandFinalFormat || "reset",
    championId: raw.championRegistrationId || raw.championId || undefined,
    runnerUpId: raw.runnerUpRegistrationId || raw.runnerUpId || undefined,
    scoreReporting: raw.ruleSet?.scoreReporting || raw.scoreReporting || "ORGANIZER_ONLY",
    requireOfficialApproval: raw.ruleSet?.requireOfficialApproval ?? raw.requireOfficialApproval ?? false,
    requireScreenshotEvidence: raw.ruleSet?.requireScreenshotEvidence ?? raw.requireScreenshotEvidence ?? false,
    ruleSet: raw.ruleSet
      ? {
          ...raw.ruleSet,
          useBO5GrandFinal: resolvedSupportsBestOf
            ? Boolean(
                raw.useBO5GrandFinal ??
                raw.ruleSet?.useBO5GrandFinal ??
                raw.metadata?.useBO5GrandFinal ??
                extractTournamentMetadataRules(raw.metadata?.rules).useBO5GrandFinal
              )
            : false,
        }
      : undefined,
    metadata: raw.metadata || undefined,
    venue: raw.venue || raw.metadata?.venue || raw.location || undefined,
    location: raw.location || undefined,
    arena: raw.arena || raw.metadata?.arena || raw.metadata?.venue || undefined,
    arenaType: raw.arenaType || raw.metadata?.arenaType || undefined,
    isOnline: typeof raw.isOnline === "boolean" ? raw.isOnline : (typeof raw.settings?.isOnline === "boolean" ? raw.settings.isOnline : undefined),
    resources: Array.isArray(raw.resources) ? raw.resources : undefined,
    schedulingSettings: raw.schedulingSettings || undefined,
    officials: Array.isArray(raw.officials)
      ? raw.officials.map((o: any) => ({
          id: o.id,
          userId: o.userId || o.user?.id,
          name: o.user?.displayName || o.user?.username || o.name || "Match Official",
          username: o.user?.username || o.username,
          displayName: o.user?.displayName || o.displayName,
          email: o.user?.email || o.email,
          role: o.role || "REFEREE",
          status: o.status || "Available",
          user: o.user,
        }))
      : Array.isArray(raw.tournamentOfficials)
      ? raw.tournamentOfficials.map((o: any) => ({
          id: o.id,
          userId: o.userId || o.user?.id,
          name: o.user?.displayName || o.user?.username || o.name || "Match Official",
          username: o.user?.username || o.username,
          displayName: o.user?.displayName || o.displayName,
          email: o.user?.email || o.email,
          role: o.role || "REFEREE",
          status: o.status || "Available",
          user: o.user,
        }))
      : (Array.isArray(raw.officialsList) ? raw.officialsList : []),
  };
}

function serializeStageOptionsForBackend(s: any): { stageOptions?: StageOptions; options?: Record<string, any> } {
  const rawTiebreakers = Array.isArray(s?.stageOptions?.tiebreakers)
    ? normalizeRoundRobinTiebreakers(s.stageOptions.tiebreakers)
    : Array.isArray(s?.options?.tiebreakers)
    ? normalizeRoundRobinTiebreakers(s.options.tiebreakers)
    : undefined;

  const baseStageOptions =
    s?.stageOptions && typeof s.stageOptions === "object" ? { ...s.stageOptions } : undefined;
  const mergedStageOptions =
    baseStageOptions || rawTiebreakers !== undefined
      ? {
          ...(baseStageOptions || {}),
          ...(rawTiebreakers !== undefined ? { tiebreakers: rawTiebreakers } : {}),
        }
      : undefined;
  const stageOptions =
    mergedStageOptions && Object.keys(mergedStageOptions).length > 0
      ? mergedStageOptions
      : undefined;

  const baseOptions =
    s?.options && typeof s.options === "object" ? { ...s.options } : undefined;
  const mergedOptions =
    baseOptions || rawTiebreakers !== undefined
      ? {
          ...(baseOptions || {}),
          ...(rawTiebreakers !== undefined ? { tiebreakers: rawTiebreakers } : {}),
        }
      : undefined;
  const options =
    mergedOptions && Object.keys(mergedOptions).length > 0
      ? mergedOptions
      : undefined;

  return { stageOptions, options };
}

export function sanitizeUpdateTournamentPayload(payload: any): any {
  const backendPayload: any = {};

  if (typeof payload.name === "string" && payload.name.trim()) backendPayload.name = payload.name.trim();
  if (typeof payload.slug === "string") backendPayload.slug = payload.slug;
  if (typeof payload.description === "string") backendPayload.description = payload.description;
  if (typeof payload.gameTitle === "string") backendPayload.gameTitle = payload.gameTitle;
  else if (typeof payload.game === "string") backendPayload.gameTitle = payload.game;
  if (typeof payload.bannerImage === "string") backendPayload.bannerImage = payload.bannerImage;
  else if (typeof payload.bannerUrl === "string") backendPayload.bannerImage = payload.bannerUrl;
  if (typeof payload.logoImage === "string") backendPayload.logoImage = payload.logoImage;
  else if (typeof payload.brandingLogoUrl === "string") backendPayload.logoImage = payload.brandingLogoUrl;

  if (payload.lifecycleState === "REGISTRATION_OPEN" || (payload.isRegistrationOpen === true && (payload.status === TournamentStatus.SETUP || payload.status === "Setup" || !payload.status))) {
    backendPayload.status = "REGISTRATION_OPEN";
  } else if (payload.lifecycleState === "REGISTRATION_CLOSED" || (payload.isRegistrationOpen === false && payload.lifecycleState !== "DRAFT" && (payload.status === TournamentStatus.SETUP || payload.status === "Setup"))) {
    backendPayload.status = "REGISTRATION_CLOSED";
  } else if (payload.lifecycleState === "DRAFT") {
    backendPayload.status = "DRAFT";
  } else if (payload.status) {
    backendPayload.status = mapFrontendStatusToBackend(payload.status);
  }
  if (payload.visibility) {
    backendPayload.visibility = payload.visibility;
  } else if (payload.isPublic !== undefined) {
    backendPayload.visibility = payload.isPublic ? "PUBLIC" : "PRIVATE";
  }
  if (payload.format) {
    backendPayload.format = mapFrontendFormatToBackend(payload.format);
  }
  if (payload.type || payload.tournamentType) {
    const isTeam = payload.type === "Team" || payload.tournamentType === "TEAM";
    backendPayload.type = isTeam ? "TEAM" : "SOLO";
  }

  if (payload.settings && typeof payload.settings === "object") {
    backendPayload.settings = payload.settings;
  }
  if (payload.branding && typeof payload.branding === "object") {
    backendPayload.branding = payload.branding;
  }
  if (payload.metadata && typeof payload.metadata === "object") {
    backendPayload.metadata = { ...payload.metadata };
  }
  let rawStages = Array.isArray(payload.stages) ? payload.stages : undefined;
  if (
    (!rawStages || rawStages.length === 0) &&
    backendPayload.format === "ROUND_ROBIN" &&
    (Array.isArray(payload.stageOptions?.tiebreakers) || Array.isArray(payload.tiebreakers))
  ) {
    const tb = normalizeRoundRobinTiebreakers(
      Array.isArray(payload.stageOptions?.tiebreakers) ? payload.stageOptions.tiebreakers : payload.tiebreakers
    );
    rawStages = [
      {
        name: "Stage 1",
        order: 1,
        format: TournamentFormat.ROUND_ROBIN,
        status: payload.status || TournamentStatus.SETUP,
        participantSource: "registration_pool",
        stageOptions: { tiebreakers: tb },
        options: { tiebreakers: tb },
      },
    ];
  }
  if (rawStages) {
    backendPayload.stages = rawStages.map((s: any, idx: number) => {
      const { stageOptions, options } = serializeStageOptionsForBackend(s);
      return {
        ...(s.id ? { id: s.id } : {}),
        name: s.name || `Stage ${idx + 1}`,
        order: s.order ?? (idx + 1),
        format: mapFrontendFormatToBackend(s.format),
        status: s.status ? mapFrontendStatusToBackend(s.status) : 'DRAFT',
        ...(s.participantSource ? { participantSource: s.participantSource } : {}),
        ...(s.qualificationRule ? { qualificationRule: s.qualificationRule } : {}),
        ...(s.qualificationCount !== undefined ? { qualificationCount: s.qualificationCount } : {}),
        ...(stageOptions ? { stageOptions } : {}),
        ...(options ? { options } : {}),
      };
    });
  }

  const existingRulesInfo = extractTournamentMetadataRules(payload.rules ?? payload.metadata?.rules);
  const isBO5GF = payload.useBO5GrandFinal !== undefined ? Boolean(payload.useBO5GrandFinal) : existingRulesInfo.useBO5GrandFinal;
  const userRules = payload.rules !== undefined ? payload.rules : (existingRulesInfo.rulesText || "");
  const stagesForRules = rawStages || existingRulesInfo.stagesConfig;

  if (isBO5GF || (stagesForRules && stagesForRules.length > 0)) {
    backendPayload.metadata = {
      ...(backendPayload.metadata || {}),
      rules: JSON.stringify({
        text: userRules,
        useBO5GrandFinal: isBO5GF,
        ...(stagesForRules && stagesForRules.length > 0 ? { stagesConfig: stagesForRules } : {})
      }),
    };
  } else if (payload.rules !== undefined || payload.metadata?.rules !== undefined) {
    backendPayload.metadata = {
      ...(backendPayload.metadata || {}),
      rules: userRules || null,
    };
  }

  if (payload.ruleSet && typeof payload.ruleSet === "object") {
    backendPayload.ruleSet = { ...payload.ruleSet };
    delete backendPayload.ruleSet.useBO5GrandFinal;
  } else if (payload.scoreReporting || payload.requireOfficialApproval !== undefined || payload.requireScreenshotEvidence !== undefined) {
    backendPayload.ruleSet = {
      ...(payload.scoreReporting ? { scoreReporting: payload.scoreReporting } : {}),
      ...(payload.requireOfficialApproval !== undefined ? { requireOfficialApproval: payload.requireOfficialApproval } : {}),
      ...(payload.requireScreenshotEvidence !== undefined ? { requireScreenshotEvidence: payload.requireScreenshotEvidence } : {}),
    };
  }
  if (backendPayload.metadata && typeof backendPayload.metadata === "object") {
    delete backendPayload.metadata.useBO5GrandFinal;
  }
  if (typeof payload.groupCount === "number") backendPayload.groupCount = payload.groupCount;
  if (typeof payload.qualifiersPerGroup === "number") backendPayload.qualifiersPerGroup = payload.qualifiersPerGroup;
  if (payload.playoffFormat) backendPayload.playoffFormat = payload.playoffFormat;

  return backendPayload;
}

export interface ITournamentService {
  getTournaments(params?: PaginationQueryParams): Promise<Tournament[]>;
  listTournaments(): Promise<Tournament[]>;
  getTournamentById(id: string): Promise<Tournament | null>;
  getTournament(id: string): Promise<Tournament | null>;
  createTournament(payload: CreateTournamentDto | Partial<Tournament>): Promise<Tournament>;
  updateTournament(id: string, payload: UpdateTournamentDto | Partial<Tournament>): Promise<Tournament>;
  deleteTournament(id: string): Promise<void>;
  publishTournament(id: string): Promise<Tournament>;
  closeRegistration(id: string): Promise<Tournament>;
  reopenRegistration(id: string): Promise<Tournament>;
  archiveTournament(id: string): Promise<Tournament>;
  duplicateTournament(id: string): Promise<Tournament>;
  generateBracket(id: string): Promise<Stage[]>;
  getStandings(id: string): Promise<TournamentStandingsEntry[]>;
  registerPlayer(id: string, notes?: string): Promise<any>;
  registerTeam(id: string, teamId: string, notes?: string): Promise<any>;
  advanceRound(id: string): Promise<Tournament>;
  generatePlayoffs?(id: string, forceRegenerate?: boolean): Promise<any>;
  startPlayoffs?(id: string): Promise<any>;
}

/**
 * Helper to determine if an error is specifically HTTP 404 for a missing/already-deleted bracket,
 * rather than a missing tournament or other resource error.
 */
export function isBracketNotFoundError(error: any): boolean {
  if (!error) return false;
  const status = error?.response?.status ?? error?.status;
  if (status !== 404) return false;

  const dataMsg = error?.response?.data?.message ?? error?.response?.data?.error ?? error?.message;
  const rawMsg = (Array.isArray(dataMsg) ? dataMsg.join(' ') : String(dataMsg || '')).toLowerCase();

  // If the error message indicates the tournament itself wasn't found, it is not a missing bracket
  if (rawMsg.includes('tournament with id') && !rawMsg.includes('bracket')) {
    return false;
  }
  if (rawMsg === 'tournament not found') {
    return false;
  }

  return (
    rawMsg.includes('no bracket found') ||
    rawMsg.includes('bracket not found') ||
    rawMsg.includes('bracket for tournament') ||
    (rawMsg.includes('bracket') && rawMsg.includes('not found'))
  );
}

/**
 * Transforms client tournament creation model into NestJS CreateTournamentDto payload.
 * Strips non-whitelisted properties (e.g. useBO5GrandFinal from ruleSet) to prevent 400 Bad Request.
 */
export function buildCreateTournamentPayload(payload: CreateTournamentDto | Partial<Tournament>): any {
  const backendFormat = mapFrontendFormatToBackend((payload as any).format);
  const isPublic = (payload as any).isPublic !== false && (payload as any).visibility !== "PRIVATE";
  const isTeam = (payload as any).type === "Team" || (payload as any).tournamentType === "TEAM";

  // Ensure start date is a valid ISO string
  let parsedStartDate = new Date().toISOString();
  if ((payload as any).startDate) {
    const d = new Date((payload as any).startDate);
    if (!isNaN(d.getTime())) {
      parsedStartDate = d.toISOString();
    }
  }

  const shouldOpenRegistration = (payload as any).isRegistrationOpen !== false &&
    (payload as any).lifecycleState !== "DRAFT" &&
    (payload as any).status !== "DRAFT";
  const initialStatus = (payload as any).status === "REGISTRATION_OPEN" || shouldOpenRegistration
    ? "REGISTRATION_OPEN"
    : "DRAFT";

  const explicitRuleSetMatchFormat = (payload as any).ruleSet?.matchFormat;
  let backendMatchFormat: string | undefined;

  if (explicitRuleSetMatchFormat !== undefined && explicitRuleSetMatchFormat !== null && explicitRuleSetMatchFormat !== "") {
    backendMatchFormat = explicitRuleSetMatchFormat === "Single Match" ? "BO1" : explicitRuleSetMatchFormat;
  } else if ((payload as any).defaultMatchFormat) {
    backendMatchFormat = (payload as any).defaultMatchFormat === "Single Match" ? "BO1" : (payload as any).defaultMatchFormat;
  } else if ((payload as any).matchFormat) {
    backendMatchFormat = (payload as any).matchFormat === "Single Match" ? "BO1" : (payload as any).matchFormat;
  } else {
    const canonical = resolveGameRules((payload as any).game || (payload as any).gameTitle);
    if (canonical.supportsBestOf && canonical.defaultMatchFormat) {
      backendMatchFormat = canonical.defaultMatchFormat === "Single Match" ? "BO1" : canonical.defaultMatchFormat;
    }
  }

  let rawStages: any[] = Array.isArray((payload as any).stages) ? (payload as any).stages : [];
  if (
    rawStages.length === 0 &&
    backendFormat === "ROUND_ROBIN" &&
    (Array.isArray((payload as any).stageOptions?.tiebreakers) || Array.isArray((payload as any).tiebreakers))
  ) {
    const tb = normalizeRoundRobinTiebreakers(
      Array.isArray((payload as any).stageOptions?.tiebreakers)
        ? (payload as any).stageOptions.tiebreakers
        : (payload as any).tiebreakers
    );
    rawStages = [
      {
        name: "Stage 1",
        order: 1,
        format: TournamentFormat.ROUND_ROBIN,
        status: TournamentStatus.SETUP,
        participantSource: "registration_pool",
        stageOptions: { tiebreakers: tb },
        options: { tiebreakers: tb },
      },
    ];
  }
  const userRules = (payload as any).rules || (payload as any).metadata?.rules || "";
  const isBO5GrandFinal = Boolean(
    (payload as any).useBO5GrandFinal ??
    (payload as any).ruleSet?.useBO5GrandFinal ??
    (payload as any).metadata?.useBO5GrandFinal
  );
  let encodedRules: string | undefined = undefined;
  if (isBO5GrandFinal || rawStages.length > 0) {
    encodedRules = JSON.stringify({
      text: userRules,
      useBO5GrandFinal: isBO5GrandFinal,
      ...(rawStages.length > 0 ? { stagesConfig: rawStages } : {})
    });
  } else if (userRules) {
    encodedRules = userRules;
  }

  const body: any = {
    name: (payload.name || "").trim(),
    gameTitle: (payload as any).game || (payload as any).gameTitle || "General eSports",
    description: payload.description || "",
    format: backendFormat,
    visibility: isPublic ? "PUBLIC" : "PRIVATE",
    type: isTeam ? "TEAM" : "SOLO",
    status: initialStatus,
    settings: {
      maxParticipants: (payload as any).maxParticipants || 16,
      minParticipants: (payload as any).minParticipants || 2,
      allowTeams: isTeam,
      allowSoloPlayers: !isTeam,
      checkInRequired: Boolean((payload as any).checkInEnabled),
      allowLateRegistration: false,
      tournamentStart: parsedStartDate,
      registrationStart: (payload as any).registrationStartDate
        ? new Date((payload as any).registrationStartDate).toISOString()
        : new Date().toISOString(),
      registrationEnd: (payload as any).registrationEndDate
        ? new Date((payload as any).registrationEndDate).toISOString()
        : undefined,
      timezone: "UTC",
      ...((payload as any).settings || {}),
    },
    metadata: {
      venue: (payload as any).arena || (payload as any).metadata?.venue || undefined,
      streamUrl: (payload as any).streamLink || (payload as any).metadata?.streamUrl || undefined,
      discordUrl: (payload as any).discordLink || (payload as any).metadata?.discordUrl || undefined,
      website: (payload as any).websiteLink || (payload as any).metadata?.website || undefined,
      ...((payload as any).metadata || {}),
      ...(encodedRules !== undefined ? { rules: encodedRules } : {}),
    },
    ruleSet: {
      scoreReporting: (payload as any).scoreReporting || (payload as any).ruleSet?.scoreReporting || "ORGANIZER_ONLY",
      requireOfficialApproval: (payload as any).requireOfficialApproval ?? (payload as any).ruleSet?.requireOfficialApproval ?? false,
      requireScreenshotEvidence: Boolean((payload as any).requireScreenshotEvidence || (payload as any).ruleSet?.requireScreenshotEvidence),
      ...((payload as any).ruleSet || {}),
      ...(backendMatchFormat ? { matchFormat: backendMatchFormat } : {}),
    },
  };

  if (rawStages.length > 0) {
    body.stages = rawStages.map((s: any, idx: number) => {
      const { stageOptions, options } = serializeStageOptionsForBackend(s);
      return {
        ...(s.id ? { id: s.id } : {}),
        name: s.name || `Stage ${idx + 1}`,
        order: s.order ?? (idx + 1),
        format: mapFrontendFormatToBackend(s.format),
        status: s.status ? mapFrontendStatusToBackend(s.status) : 'DRAFT',
        ...(s.participantSource ? { participantSource: s.participantSource } : {}),
        ...(s.qualificationRule ? { qualificationRule: s.qualificationRule } : {}),
        ...(s.qualificationCount !== undefined ? { qualificationCount: s.qualificationCount } : {}),
        ...(stageOptions ? { stageOptions } : {}),
        ...(options ? { options } : {}),
      };
    });
  }

  // Defensively strip useBO5GrandFinal from outbound ruleSet and metadata to satisfy backend forbidNonWhitelisted
  if (body.ruleSet && "useBO5GrandFinal" in body.ruleSet) {
    delete body.ruleSet.useBO5GrandFinal;
  }
  if (body.metadata && "useBO5GrandFinal" in body.metadata) {
    delete body.metadata.useBO5GrandFinal;
  }

  if (backendFormat === "GROUP_STAGE_PLAYOFFS") {
    body.groupCount = (payload as any).numGroups || 2;
    body.qualifiersPerGroup = (payload as any).qualifiersPerGroup || 2;
    body.playoffFormat = "SINGLE_ELIMINATION";
  }

  return body;
}

export class TournamentService implements ITournamentService {
  /**
   * Fetch all tournaments from NestJS API and normalize to Tournament[]
   */
  async getTournaments(params?: PaginationQueryParams): Promise<Tournament[]> {
    try {
      const response = await apiGet<any>(API_ENDPOINTS.TOURNAMENTS.BASE, { params });
      if (
        !Array.isArray(response) &&
        !Array.isArray(response?.items) &&
        !Array.isArray(response?.data)
      ) {
        throw new Error("Invalid tournaments response payload");
      }
      const rawList: any[] = Array.isArray(response)
        ? response
        : Array.isArray(response?.items)
        ? response.items
        : response.data;
      return rawList.map(normalizeTournamentDto);
    } catch (error: any) {
      console.warn("[TournamentService] NestJS getTournaments API call failed:", error?.message);
      throw error;
    }
  }

  /**
   * Alias for list tournaments as array
   */
  async listTournaments(): Promise<Tournament[]> {
    try {
      return await this.getTournaments();
    } catch (error) {
      console.warn("[TournamentService] listTournaments fallback to empty list");
      return [];
    }
  }

  /**
   * Get single tournament by ID
   */
  async getTournamentById(id: string): Promise<Tournament | null> {
    return this.getTournament(id);
  }

  async getTournament(id: string): Promise<Tournament | null> {
    try {
      const response = await apiGet<any>(API_ENDPOINTS.TOURNAMENTS.BY_ID(id));
      if (!response) return null;
      const tournament = normalizeTournamentDto(response);
      if ((!tournament.officials || tournament.officials.length === 0) && tournament.id) {
        try {
          const officials = await officialService.getTournamentOfficials(tournament.id);
          if (Array.isArray(officials) && officials.length > 0) {
            tournament.officials = officials as any;
          }
        } catch {
          // Non-blocking fallback
        }
      }
      return tournament;
    } catch (error: any) {
      console.warn(`[TournamentService] NestJS getTournamentById(${id}) failed:`, error?.message);
      return null;
    }
  }

  /**
   * Create a new tournament on the NestJS backend
   */
  async createTournament(payload: CreateTournamentDto | Partial<Tournament>): Promise<Tournament> {
    const body = buildCreateTournamentPayload(payload);

    // Auto-ensure Organizer profile exists first
    try {
      await ensureOrganizerProfile();
    } catch (profileErr) {
      console.warn("[TournamentService] ensureOrganizerProfile pre-check notice:", profileErr);
    }

    try {
      const response = await apiPost<any>(API_ENDPOINTS.TOURNAMENTS.BASE, body);
      return normalizeTournamentDto(response);
    } catch (error: any) {
      // If 403 Forbidden because of missing OrganizerProfile, attempt creation and retry once
      if (error?.statusCode === 403 || error?.response?.status === 403) {
        try {
          await ensureOrganizerProfile();
          const retryResponse = await apiPost<any>(API_ENDPOINTS.TOURNAMENTS.BASE, body);
          return normalizeTournamentDto(retryResponse);
        } catch (retryErr: any) {
          console.warn("[TournamentService] Retry createTournament after profile setup failed:", retryErr?.message);
          throw retryErr;
        }
      }
      console.warn("[TournamentService] NestJS createTournament API call failed:", error?.message);
      throw error;
    }
  }

  /**
   * Update an existing tournament
   */
  async updateTournament(id: string, payload: UpdateTournamentDto | Partial<Tournament>): Promise<Tournament> {
    const backendPayload: any = sanitizeUpdateTournamentPayload(payload);

    try {
      const response = await apiPut<any>(API_ENDPOINTS.TOURNAMENTS.BY_ID(id), backendPayload);
      return normalizeTournamentDto(response);
    } catch (error: any) {
      console.warn(`[TournamentService] NestJS updateTournament(${id}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Delete a tournament
   */
  async deleteTournament(id: string): Promise<void> {
    try {
      await apiDelete(API_ENDPOINTS.TOURNAMENTS.BY_ID(id));
    } catch (error: any) {
      console.warn(`[TournamentService] NestJS deleteTournament(${id}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Publish tournament status
   */
  async publishTournament(id: string): Promise<Tournament> {
    return this.updateTournament(id, { status: "PUBLISHED" as any });
  }

  /**
   * Close registration status
   */
  async closeRegistration(id: string): Promise<Tournament> {
    return this.updateTournament(id, { status: "REGISTRATION_CLOSED" as any });
  }

  /**
   * Reopen registration status
   */
  async reopenRegistration(id: string): Promise<Tournament> {
    return this.updateTournament(id, { status: "REGISTRATION_OPEN" });
  }

  /**
   * Archive tournament status
   */
  async archiveTournament(id: string): Promise<Tournament> {
    return this.updateTournament(id, { status: "ARCHIVED" as any });
  }

  /**
   * Duplicate tournament
   */
  async duplicateTournament(id: string): Promise<Tournament> {
    const existing = await this.getTournament(id);
    if (!existing) {
      throw new Error(`Tournament with ID ${id} not found to duplicate`);
    }
    const newPayload: Partial<Tournament> = {
      ...existing,
      name: `${existing.name} (Copy)`,
      status: "DRAFT" as any,
    };
    return this.createTournament(newPayload);
  }

  /**
   * Sync / bulk register participants on backend
   */
  async syncParticipants(id: string, participants: Participant[]): Promise<any> {
    try {
      const payload = participants.map((p, idx) => ({
        id: p.id,
        name: p.name,
        displayName: p.name,
        seed: p.seed !== undefined ? p.seed : idx + 1,
        isTeam: Boolean(p.teamName),
        teamName: p.teamName,
        isMock: p.isMock,
      }));
      const response = await apiPost<any>(API_ENDPOINTS.TOURNAMENTS.REGISTRATIONS_SYNC(id), {
        participants: payload,
      });
      return response;
    } catch (error: any) {
      console.warn(`[TournamentService] NestJS syncParticipants(${id}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Generate bracket on backend (POST /api/v1/tournaments/:id/bracket/generate or /stages/:stageId/bracket/generate)
   */
  async generateBracket(id: string, stageId?: string): Promise<any> {
    try {
      const endpoint = stageId
        ? API_ENDPOINTS.TOURNAMENTS.STAGE_BRACKET_GENERATE(id, stageId)
        : API_ENDPOINTS.TOURNAMENTS.BRACKET_GENERATE(id);
      const response = await apiPost<any>(endpoint);
      return response;
    } catch (error: any) {
      console.warn(`[TournamentService] NestJS generateBracket(${id}, ${stageId || 'default'}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Finalize group stage after all matches complete (POST /api/v1/tournaments/:id/groups/finalize or /stages/:stageId/groups/finalize)
   */
  async finalizeGroupStage(id: string, stageId?: string): Promise<FinalizeGroupStageResponse> {
    try {
      const endpoint = stageId
        ? API_ENDPOINTS.TOURNAMENTS.STAGE_GROUPS_FINALIZE(id, stageId)
        : API_ENDPOINTS.TOURNAMENTS.GROUPS_FINALIZE(id);
      const response = await apiPost<FinalizeGroupStageResponse>(endpoint);
      return response;
    } catch (error: any) {
      console.warn(`[TournamentService] NestJS finalizeGroupStage(${id}, ${stageId || 'default'}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Advance qualified participants from a completed group stage to the next stage
   * (POST /api/v1/tournaments/:id/advance or /stages/:stageId/advance)
   */
  async advanceStage(
    id: string,
    options?: { sourceStageId?: string; targetStageId?: string }
  ): Promise<AdvanceStageResponse> {
    try {
      const sourceStageId = options?.sourceStageId;
      const targetStageId = options?.targetStageId;
      const endpoint = sourceStageId
        ? API_ENDPOINTS.TOURNAMENTS.STAGE_ADVANCE(id, sourceStageId)
        : API_ENDPOINTS.TOURNAMENTS.ADVANCE(id);
      const body: Record<string, string> = {};
      if (sourceStageId) body.sourceStageId = sourceStageId;
      if (targetStageId) body.targetStageId = targetStageId;
      const response = await apiPost<AdvanceStageResponse>(
        endpoint,
        Object.keys(body).length > 0 ? body : undefined
      );
      return response;
    } catch (error: any) {
      console.warn(
        `[TournamentService] NestJS advanceStage(${id}, source=${options?.sourceStageId || 'auto'}, target=${options?.targetStageId || 'auto'}) failed:`,
        error?.message
      );
      throw error;
    }
  }

  /**
   * Generate playoff bracket from group stage qualifiers (POST /api/v1/tournaments/:id/playoffs/generate or /stages/:stageId/playoffs/generate)
   */
  async generatePlayoffs(id: string, forceRegenerate = false, stageId?: string): Promise<any> {
    try {
      const endpoint = stageId
        ? API_ENDPOINTS.TOURNAMENTS.STAGE_PLAYOFFS_GENERATE(id, stageId)
        : API_ENDPOINTS.TOURNAMENTS.PLAYOFFS_GENERATE(id);
      const response = await apiPost<any>(
        endpoint,
        undefined,
        { params: forceRegenerate ? { forceRegenerate: true } : undefined }
      );
      return response;
    } catch (error: any) {
      console.warn(`[TournamentService] NestJS generatePlayoffs(${id}, stage=${stageId || 'default'}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Start playoffs on backend (POST /api/v1/tournaments/:id/playoffs/start or /stages/:stageId/playoffs/start)
   */
  async startPlayoffs(id: string, stageId?: string): Promise<any> {
    try {
      const endpoint = stageId
        ? API_ENDPOINTS.TOURNAMENTS.STAGE_PLAYOFFS_START(id, stageId)
        : API_ENDPOINTS.TOURNAMENTS.PLAYOFFS_START(id);
      const response = await apiPost<any>(endpoint);
      return response;
    } catch (error: any) {
      console.warn(`[TournamentService] NestJS startPlayoffs(${id}, stage=${stageId || 'default'}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Fetch backend bracket (GET /api/v1/tournaments/:id/bracket or /stages/:stageId/bracket)
   */
  async getBracket(id: string, stageId?: string): Promise<any> {
    try {
      const endpoint = stageId
        ? API_ENDPOINTS.TOURNAMENTS.STAGE_BRACKET(id, stageId)
        : API_ENDPOINTS.TOURNAMENTS.BRACKET(id);
      const response = await apiGet<any>(endpoint);
      return response;
    } catch (error: any) {
      console.warn(`[TournamentService] NestJS getBracket(${id}, stage=${stageId || 'default'}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Helper to check if an error corresponds to a bracket not found 404
   */
  isBracketNotFoundError(error: any): boolean {
    return isBracketNotFoundError(error);
  }

  /**
   * Delete / reset backend bracket (DELETE /api/v1/tournaments/:id/bracket or /stages/:stageId/bracket)
   * Idempotent: If the bracket is already absent (HTTP 404 specifically indicating
   * that no bracket was found for the tournament), this is treated as the desired
   * state already satisfied and resolves successfully.
   * Other 404s (e.g. tournament not found), 401, 403, 500, or network errors are rethrown.
   */
  async deleteBracket(id: string, stageId?: string): Promise<void> {
    try {
      const endpoint = stageId
        ? API_ENDPOINTS.TOURNAMENTS.STAGE_BRACKET(id, stageId)
        : API_ENDPOINTS.TOURNAMENTS.BRACKET(id);
      await apiDelete(endpoint);
    } catch (error: any) {
      if (isBracketNotFoundError(error)) {
        console.info(`[TournamentService] Bracket for tournament ${id} (stage ${stageId || 'default'}) already absent (404). Proceeding idempotently.`);
        return;
      }
      console.warn(`[TournamentService] NestJS deleteBracket(${id}, stage=${stageId || 'default'}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Fetch standings for tournament
   */
  async getStandings(id: string): Promise<TournamentStandingsEntry[]> {
    try {
      const response = await apiGet<TournamentStandingsEntry[]>(API_ENDPOINTS.TOURNAMENTS.STANDINGS(id));
      return response;
    } catch (error: any) {
      console.warn(`[TournamentService] NestJS getStandings(${id}) failed:`, error?.message);
      return [];
    }
  }

  /**
   * Register player for tournament (POST /api/v1/tournaments/:id/register/player)
   */
  async registerPlayer(id: string, notes?: string): Promise<any> {
    try {
      const response = await apiPost<any>(API_ENDPOINTS.TOURNAMENTS.REGISTER_PLAYER(id), {
        notes: notes || undefined,
      });
      return response;
    } catch (error: any) {
      console.warn(`[TournamentService] registerPlayer(${id}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Register team for tournament (POST /api/v1/tournaments/:id/register/team)
   */
  async registerTeam(id: string, teamId: string, notes?: string): Promise<any> {
    try {
      const response = await apiPost<any>(API_ENDPOINTS.TOURNAMENTS.REGISTER_TEAM(id), {
        teamId,
        notes: notes || undefined,
      });
      return response;
    } catch (error: any) {
      console.warn(`[TournamentService] registerTeam(${id}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Advance tournament round
   */
  async advanceRound(id: string): Promise<Tournament> {
    try {
      const response = await apiPost<any>(API_ENDPOINTS.TOURNAMENTS.ADVANCE(id));
      return normalizeTournamentDto(response);
    } catch (error: any) {
      console.warn(`[TournamentService] NestJS advanceRound(${id}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Approve a registration (PATCH /api/v1/registrations/:id/approve)
   */
  async approveRegistration(id: string, seed?: number, notes?: string): Promise<any> {
    try {
      const response = await apiPatch<any>(API_ENDPOINTS.REGISTRATIONS.APPROVE(id), {
        seed: seed !== undefined ? seed : undefined,
        notes: notes || undefined,
      });
      return response;
    } catch (error: any) {
      console.warn(`[TournamentService] approveRegistration(${id}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Reject a registration (PATCH /api/v1/registrations/:id/reject)
   */
  async rejectRegistration(id: string, notes?: string): Promise<any> {
    try {
      const response = await apiPatch<any>(API_ENDPOINTS.REGISTRATIONS.REJECT(id), {
        notes: notes || undefined,
      });
      return response;
    } catch (error: any) {
      console.warn(`[TournamentService] rejectRegistration(${id}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Waitlist a registration (PATCH /api/v1/registrations/:id/waitlist)
   */
  async waitlistRegistration(id: string, notes?: string): Promise<any> {
    try {
      const response = await apiPatch<any>(API_ENDPOINTS.REGISTRATIONS.WAITLIST(id), {
        notes: notes || undefined,
      });
      return response;
    } catch (error: any) {
      console.warn(`[TournamentService] waitlistRegistration(${id}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Withdraw/remove a registration (PATCH /api/v1/registrations/:id/withdraw)
   */
  async withdrawRegistration(id: string): Promise<any> {
    try {
      const response = await apiPatch<any>(API_ENDPOINTS.REGISTRATIONS.WITHDRAW(id), {});
      return response;
    } catch (error: any) {
      console.warn(`[TournamentService] withdrawRegistration(${id}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Check in a registration (PATCH /api/v1/registrations/:id/checkin)
   */
  async checkInRegistration(id: string): Promise<any> {
    try {
      const response = await apiPatch<any>(API_ENDPOINTS.REGISTRATIONS.CHECKIN(id), {});
      return response;
    } catch (error: any) {
      console.warn(`[TournamentService] checkInRegistration(${id}) failed:`, error?.message);
      throw error;
    }
  }

  /**
   * Get all registrations for a tournament (GET /api/v1/tournaments/:id/registrations)
   */
  async getTournamentRegistrations(tournamentId: string): Promise<any[]> {
    try {
      const response = await apiGet<any[]>(API_ENDPOINTS.TOURNAMENTS.REGISTRATIONS(tournamentId));
      return Array.isArray(response) ? response : [];
    } catch (error: any) {
      console.warn(`[TournamentService] getTournamentRegistrations(${tournamentId}) failed:`, error?.message);
      return [];
    }
  }

  /**
   * Get all registrations belonging to the current user (GET /api/v1/registrations/me)
   */
  async getMyRegistrations(): Promise<any[]> {
    try {
      const response = await apiGet<any[]>(API_ENDPOINTS.REGISTRATIONS.ME);
      return Array.isArray(response) ? response : [];
    } catch (error: any) {
      console.warn("[TournamentService] getMyRegistrations failed:", error?.message);
      return [];
    }
  }

  /**
   * Query authoritative registration for a user in a specific tournament.
   * Matches by strict priority:
   * 1. Exact current-user registration returned by backend
   * 2. Exact registrationId
   * 3. Exact playerProfileId
   * 4. Exact userId
   * 5. Team membership for team registration
   */
  async getUserRegistration(
    tournamentId: string,
    userId?: string,
    playerProfileId?: string,
    userTeamIds?: string[]
  ): Promise<{ id: string; status: string; registration?: any } | null> {
    if (!tournamentId || !userId) return null;

    try {
      console.log(`[REGISTRATION DEBUG] getUserRegistration started`, {
        tournamentId,
        userId,
        playerProfileId,
        userTeamIdsCount: userTeamIds?.length || 0,
      });

      // 1. Direct personal lookup for current user via /registrations/me
      let myRegs: any[] | null = null;
      let myRegsError: any = null;
      try {
        const res = await apiGet<any[]>(API_ENDPOINTS.REGISTRATIONS.ME);
        if (Array.isArray(res)) {
          myRegs = res;
        }
      } catch (err: any) {
        myRegsError = err;
        console.warn(`[REGISTRATION DEBUG] /registrations/me lookup:`, err?.message);
      }

      if (myRegs !== null) {
        const found = myRegs.find((r: any) => {
          if (!r) return false;
          return r.tournamentId === tournamentId || r.tournament?.id === tournamentId;
        });
        if (found) {
          const res = {
            id: found.id,
            status: (found.status || found.registrationStatus || "PENDING").toUpperCase(),
            registration: found,
          };
          console.log(`[REGISTRATION DEBUG] getUserRegistration resolved via /registrations/me:`, res);
          return res;
        }
      }

      // 2. Query tournament details (backend findOne includes userRegistrationStatus & participants)
      let tournamentData: any = null;
      let tournamentError: any = null;
      try {
        tournamentData = await this.getTournament(tournamentId);
      } catch (err: any) {
        tournamentError = err;
        console.warn(`[REGISTRATION DEBUG] getTournament inside getUserRegistration:`, err?.message);
      }

      if (tournamentData) {
        // Priority: Exact current-user registration returned by backend
        if (tournamentData.userRegistrationStatus) {
          const res = {
            id: tournamentData.userRegistrationId || "reg_active",
            status: String(tournamentData.userRegistrationStatus).toUpperCase(),
            registration: tournamentData,
          };
          console.log(`[REGISTRATION DEBUG] getUserRegistration resolved via tournament.userRegistrationStatus:`, res);
          return res;
        }

        if (tournamentData.currentUserRegistration) {
          const cur = tournamentData.currentUserRegistration;
          const res = {
            id: cur.id || tournamentData.userRegistrationId || "reg_active",
            status: String(cur.status || "PENDING").toUpperCase(),
            registration: cur,
          };
          console.log(`[REGISTRATION DEBUG] getUserRegistration resolved via tournament.currentUserRegistration:`, res);
          return res;
        }

        // Check registrations array in tournamentData (if present)
        const regs = Array.isArray(tournamentData.registrations) ? tournamentData.registrations : [];
        if (regs.length > 0) {
          if (playerProfileId) {
            const pMatch = regs.find((r: any) =>
              (r.playerProfileId && r.playerProfileId === playerProfileId) ||
              (r.playerProfile?.id && r.playerProfile?.id === playerProfileId)
            );
            if (pMatch) {
              const res = {
                id: pMatch.id,
                status: (pMatch.status || pMatch.registrationStatus || "PENDING").toUpperCase(),
                registration: pMatch,
              };
              console.log(`[REGISTRATION DEBUG] getUserRegistration resolved via playerProfileId in registrations:`, res);
              return res;
            }
          }

          const uMatch = regs.find((r: any) =>
            (r.userId && r.userId === userId) ||
            (r.user?.id && r.user?.id === userId) ||
            (r.playerProfile?.userId && r.playerProfile?.userId === userId)
          );
          if (uMatch) {
            const res = {
              id: uMatch.id,
              status: (uMatch.status || uMatch.registrationStatus || "PENDING").toUpperCase(),
              registration: uMatch,
            };
            console.log(`[REGISTRATION DEBUG] getUserRegistration resolved via userId in registrations:`, res);
            return res;
          }

          if (Array.isArray(userTeamIds) && userTeamIds.length > 0) {
            const tMatch = regs.find((r: any) =>
              (r.teamId && userTeamIds.includes(r.teamId)) ||
              (r.team?.id && userTeamIds.includes(r.team?.id))
            );
            if (tMatch) {
              const res = {
                id: tMatch.id,
                status: (tMatch.status || tMatch.registrationStatus || "PENDING").toUpperCase(),
                registration: tMatch,
              };
              console.log(`[REGISTRATION DEBUG] getUserRegistration resolved via teamId in registrations:`, res);
              return res;
            }
          }
        }

        // Check participants array in tournamentData (if present)
        const parts = Array.isArray(tournamentData.participants) ? tournamentData.participants : [];
        if (parts.length > 0) {
          const matchPart = parts.find((p: any) =>
            (playerProfileId && p.playerProfileId === playerProfileId) ||
            (p.userId && p.userId === userId) ||
            (Array.isArray(userTeamIds) && userTeamIds.length > 0 && p.teamId && userTeamIds.includes(p.teamId)) ||
            (Array.isArray(userTeamIds) && userTeamIds.includes(p.id))
          );
          if (matchPart && (matchPart.registrationId || matchPart.registrationStatus)) {
            const rawSt = (matchPart.registrationStatus || (matchPart.registrationApproved ? 'APPROVED' : 'PENDING')).toUpperCase();
            const res = {
              id: matchPart.registrationId || matchPart.id,
              status: rawSt,
              registration: matchPart,
            };
            console.log(`[REGISTRATION DEBUG] getUserRegistration resolved via participants array:`, res);
            return res;
          }
        }

        // Tournament details retrieved cleanly and no user registration found
        console.log(`[REGISTRATION DEBUG] getUserRegistration confirmed: NO registration found for user ${userId} in tournament ${tournamentId}`);
        return null;
      }

      // If /registrations/me succeeded and returned an array (even empty), and tournament was not in it
      if (myRegs !== null) {
        console.log(`[REGISTRATION DEBUG] getUserRegistration confirmed via empty/non-matching /registrations/me: NO registration`);
        return null;
      }

      // If both lookups failed with network/server errors, throw so caller can display retry UI
      const failureMsg = myRegsError?.message || tournamentError?.message || "Failed to verify registration status";
      throw new Error(failureMsg);
    } catch (error: any) {
      console.error(`[REGISTRATION DEBUG] getUserRegistration(${tournamentId}) failed with error:`, error?.message || error);
      throw error;
    }
  }
}

export const tournamentService = new TournamentService();
