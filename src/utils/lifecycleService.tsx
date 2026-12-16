import React from "react";
import { Tournament, TournamentStatus, TournamentFormat, TournamentLifecycleState, Match, MatchStatus } from "../types";

export function isMatchPlayable(match: Match, tournament: Tournament): boolean {
  // 1. Find which stage this match belongs to (if any)
  const matchStage = tournament.stages?.find(s => {
    const allStageMatches: Match[] = [];
    if (s.rounds) s.rounds.forEach(r => allStageMatches.push(...r.matches));
    if (s.groups) s.groups.forEach(g => g.rounds?.forEach(r => allStageMatches.push(...r.matches)));
    if (s.playoffRounds) s.playoffRounds.forEach(r => allStageMatches.push(...r.matches));
    return allStageMatches.some(m => m.id === match.id);
  });

  // 2. Tournament status must be LIVE
  if (tournament.status !== TournamentStatus.LIVE) {
    return false;
  }

  // 3. Stage status must be LIVE if stages exist
  if (matchStage) {
    const isFirstStage = tournament.stages && tournament.stages[0]?.id === matchStage.id;
    if (!isFirstStage && matchStage.status !== TournamentStatus.LIVE) {
      return false;
    }
  }

  // Helper to determine if a match is inside a group (Group Stage)
  const isMatchInGroup = (() => {
    if (tournament.groups?.some(g => g.rounds?.some(r => r.matches.some(m => m.id === match.id)))) {
      return true;
    }
    if (tournament.stages?.some(s => s.groups?.some(g => g.rounds?.some(r => r.matches.some(m => m.id === match.id))))) {
      return true;
    }
    return false;
  })();

  // 4. Format exceptions:
  // Round Robin and Group Stage matches: Independent scheduled matches may continue, as long as both competitors are resolved
  if (tournament.format === TournamentFormat.ROUND_ROBIN || isMatchInGroup) {
    const hasPlayerA = !!match.playerAId && match.playerAName !== "TBD" && match.playerAName !== "BYE";
    const hasPlayerB = !!match.playerBId && match.playerBName !== "TBD" && match.playerBName !== "BYE";
    return hasPlayerA && hasPlayerB;
  }

  // Swiss: Next round cannot generate until current round completed. Real matches in generated round are playable
  if (tournament.format === TournamentFormat.SWISS) {
    const hasPlayerA = !!match.playerAId && match.playerAName !== "TBD" && match.playerAName !== "BYE";
    const hasPlayerB = !!match.playerBId && match.playerBName !== "TBD" && match.playerBName !== "BYE";
    return hasPlayerA && hasPlayerB;
  }

  // 5. For single/double elimination and other brackets:
  // "Both competitors are resolved" -> they must have real competitor IDs and names, and not TBD/BYE.
  const isRealCompetitor = (id: string | undefined, name: string | undefined): boolean => {
    if (!id || !name) return false;
    const cleanId = id.trim().toUpperCase();
    const cleanName = name.trim().toUpperCase();
    if (cleanId === "" || cleanId === "TBD" || cleanId === "BYE") return false;
    if (cleanName === "" || cleanName === "TBD" || cleanName === "BYE") return false;
    return true;
  };

  if (!isRealCompetitor(match.playerAId, match.playerAName) || !isRealCompetitor(match.playerBId, match.playerBName)) {
    return false;
  }

  // 6. "All feeder matches are COMPLETED"
  // Retrieve all matches from the tournament to find feeder matches by ID
  const allMatches: Match[] = [];
  if (tournament.rounds) {
    tournament.rounds.forEach(r => allMatches.push(...r.matches));
  }
  if (tournament.groups) {
    tournament.groups.forEach(g => {
      if (g.rounds) {
        g.rounds.forEach(r => allMatches.push(...r.matches));
      }
    });
  }
  if (tournament.playoffRounds) {
    tournament.playoffRounds.forEach(r => allMatches.push(...r.matches));
  }

  // Check slot A feeder
  if (match.slotAFromMatchId) {
    const feederA = allMatches.find(m => m.id === match.slotAFromMatchId || m.matchId === match.slotAFromMatchId);
    if (feederA && feederA.status !== MatchStatus.COMPLETED) {
      return false;
    }
  }

  // Check slot B feeder
  if (match.slotBFromMatchId) {
    const feederB = allMatches.find(m => m.id === match.slotBFromMatchId || m.matchId === match.slotBFromMatchId);
    if (feederB && feederB.status !== MatchStatus.COMPLETED) {
      return false;
    }
  }

  // Validate optional previousMatchIds property if present
  const prevIds = (match as any).previousMatchIds;
  if (Array.isArray(prevIds) && prevIds.length > 0) {
    for (const pId of prevIds) {
      const pMatch = allMatches.find(m => m.id === pId || m.matchId === pId);
      if (pMatch && pMatch.status !== MatchStatus.COMPLETED) {
        return false;
      }
    }
  }

  return true;
}

export function getMatchLockedReason(match: Match, tournament: Tournament): string {
  // Check overall tournament status first
  if (tournament.status !== TournamentStatus.LIVE) {
    if (tournament.status === TournamentStatus.SETUP) {
      return "Waiting for tournament start";
    }
    if (tournament.status === TournamentStatus.COMPLETED) {
      return "Tournament Completed";
    }
    return "Tournament Locked";
  }

  // Find which stage this match belongs to (if any)
  const matchStage = tournament.stages?.find(s => {
    const allStageMatches: Match[] = [];
    if (s.rounds) s.rounds.forEach(r => allStageMatches.push(...r.matches));
    if (s.groups) s.groups.forEach(g => g.rounds?.forEach(r => allStageMatches.push(...r.matches)));
    if (s.playoffRounds) s.playoffRounds.forEach(r => allStageMatches.push(...r.matches));
    return allStageMatches.some(m => m.id === match.id);
  });

  // If the match belongs to a stage, check stage status
  if (matchStage) {
    const isFirstStage = tournament.stages && tournament.stages[0]?.id === matchStage.id;
    if (!isFirstStage && matchStage.status !== TournamentStatus.LIVE) {
      if (matchStage.status === TournamentStatus.SETUP) {
        return "Waiting for stage start";
      }
      if (matchStage.status === TournamentStatus.COMPLETED) {
        return "Stage Completed";
      }
      return "Stage Locked";
    }
  }

  const isRealCompetitor = (id: string | undefined, name: string | undefined): boolean => {
    if (!id || !name) return false;
    const cleanId = id.trim().toUpperCase();
    const cleanName = name.trim().toUpperCase();
    if (cleanId === "" || cleanId === "TBD" || cleanId === "BYE") return false;
    if (cleanName === "" || cleanName === "TBD" || cleanName === "BYE") return false;
    return true;
  };

  const hasA = isRealCompetitor(match.playerAId, match.playerAName);
  const hasB = isRealCompetitor(match.playerBId, match.playerBName);

  // Helper to determine if a match is inside a group (Group Stage)
  const isMatchInGroup = (() => {
    if (tournament.groups?.some(g => g.rounds?.some(r => r.matches.some(m => m.id === match.id)))) {
      return true;
    }
    if (tournament.stages?.some(s => s.groups?.some(g => g.rounds?.some(r => r.matches.some(m => m.id === match.id))))) {
      return true;
    }
    return false;
  })();

  if (!hasA || !hasB) {
    if (isMatchInGroup) {
      return "Awaiting group stage participants";
    }

    // Find feeder match that is not completed
    const allMatchesWithRounds: { match: Match; roundName: string }[] = [];
    if (tournament.rounds) {
      tournament.rounds.forEach(r => {
        r.matches.forEach(m => allMatchesWithRounds.push({ match: m, roundName: r.name }));
      });
    }
    if (tournament.groups) {
      tournament.groups.forEach(g => {
        if (g.rounds) {
          g.rounds.forEach(r => {
            r.matches.forEach(m => allMatchesWithRounds.push({ match: m, roundName: `${g.name} - ${r.name}` }));
          });
        }
      });
    }
    if (tournament.playoffRounds) {
      tournament.playoffRounds.forEach(r => {
        r.matches.forEach(m => allMatchesWithRounds.push({ match: m, roundName: r.name }));
      });
    }

    if (match.slotAFromMatchId) {
      const feederA = allMatchesWithRounds.find(item => item.match.id === match.slotAFromMatchId || item.match.matchId === match.slotAFromMatchId);
      if (feederA && feederA.match.status !== MatchStatus.COMPLETED) {
        return `Waiting for ${feederA.roundName} completion`;
      }
    }
    if (match.slotBFromMatchId) {
      const feederB = allMatchesWithRounds.find(item => item.match.id === match.slotBFromMatchId || item.match.matchId === match.slotBFromMatchId);
      if (feederB && feederB.match.status !== MatchStatus.COMPLETED) {
        return `Waiting for ${feederB.roundName} completion`;
      }
    }
    return "Awaiting preceding matchups";
  }

  // If competitors are present but some feeder match is not finished
  const allMatchesWithRounds: { match: Match; roundName: string }[] = [];
  if (tournament.rounds) {
    tournament.rounds.forEach(r => {
      r.matches.forEach(m => allMatchesWithRounds.push({ match: m, roundName: r.name }));
    });
  }
  if (tournament.groups) {
    tournament.groups.forEach(g => {
      if (g.rounds) {
        g.rounds.forEach(r => {
          r.matches.forEach(m => allMatchesWithRounds.push({ match: m, roundName: `${g.name} - ${r.name}` }));
        });
      }
    });
  }
  if (tournament.playoffRounds) {
    tournament.playoffRounds.forEach(r => {
      r.matches.forEach(m => allMatchesWithRounds.push({ match: m, roundName: r.name }));
    });
  }

  if (match.slotAFromMatchId) {
    const feederA = allMatchesWithRounds.find(item => item.match.id === match.slotAFromMatchId || item.match.matchId === match.slotAFromMatchId);
    if (feederA && feederA.match.status !== MatchStatus.COMPLETED) {
      return `Waiting for ${feederA.roundName} completion`;
    }
  }
  if (match.slotBFromMatchId) {
    const feederB = allMatchesWithRounds.find(item => item.match.id === match.slotBFromMatchId || item.match.matchId === match.slotBFromMatchId);
    if (feederB && feederB.match.status !== MatchStatus.COMPLETED) {
      return `Waiting for ${feederB.roundName} completion`;
    }
  }

  const prevIds = (match as any).previousMatchIds;
  if (Array.isArray(prevIds) && prevIds.length > 0) {
    for (const pId of prevIds) {
      const pMatch = allMatchesWithRounds.find(item => item.match.id === pId || item.match.matchId === pId);
      if (pMatch && pMatch.match.status !== MatchStatus.COMPLETED) {
        return `Waiting for ${pMatch.roundName} completion`;
      }
    }
  }

  return "Waiting for preceding matches";
}

export function getTournamentLifecycleState(t: Tournament): TournamentLifecycleState {
  if (t.isArchived || t.lifecycleState === 'ARCHIVED' || (t.status as any) === 'ARCHIVED') {
    return 'ARCHIVED';
  }
  if (t.status === TournamentStatus.COMPLETED || (t.status as any) === 'COMPLETED' || t.lifecycleState === 'COMPLETED') {
    return 'COMPLETED';
  }
  if (t.status === TournamentStatus.LIVE || (t.status as any) === 'LIVE' || t.lifecycleState === 'LIVE' || t.lifecycleState === 'PAUSED') {
    return t.isPaused || t.lifecycleState === 'PAUSED' ? 'PAUSED' : 'LIVE';
  }
  
  // Setup mode
  const hasBrackets = (t.rounds && t.rounds.length > 0) || 
                      (t.groups && t.groups.length > 0) || 
                      (t.playoffRounds && t.playoffRounds.length > 0);
  if (hasBrackets) {
    return 'BRACKET_GENERATED';
  }

  // Check-In phase is active
  if (t.isCheckInActive || t.lifecycleState === 'CHECK_IN') {
    return 'CHECK_IN';
  }

  if (t.lifecycleState === 'REGISTRATION_CLOSED') {
    return 'REGISTRATION_CLOSED';
  }

  if (t.isRegistrationOpen || t.lifecycleState === 'REGISTRATION_OPEN') {
    return 'REGISTRATION_OPEN';
  }

  if (t.lifecycleState === 'DRAFT') {
    return 'DRAFT';
  }
  
  // Fallback if no explicit lifecycleState
  if (!t.isRegistrationOpen && t.participants && t.participants.length > 0) {
    return 'REGISTRATION_CLOSED';
  }
  return 'DRAFT';
}

export function renderStatusBadge(state: TournamentLifecycleState, isCheckInActive?: boolean) {
  if ((isCheckInActive || state === 'CHECK_IN') && state !== 'LIVE' && state !== 'PAUSED' && state !== 'COMPLETED' && state !== 'ARCHIVED') {
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border border-purple-600 text-purple-400 bg-purple-950/20 animate-pulse">
        Check-In Open
      </span>
    );
  }
  switch (state as string) {
    case 'CHECK_IN':
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border border-purple-600 text-purple-400 bg-purple-950/20 animate-pulse">
          Check-In Open
        </span>
      );
    case 'DRAFT':
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border border-slate-700 text-slate-400 bg-slate-900/40">
          Draft
        </span>
      );
    case 'REGISTRATION_OPEN':
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border border-blue-800 text-blue-400 bg-blue-950/20">
          Registration Open
        </span>
      );
    case 'REGISTRATION_CLOSED':
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border border-orange-800 text-orange-400 bg-orange-950/20">
          Registration Closed
        </span>
      );
    case 'BRACKET_GENERATED':
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border border-purple-800 text-purple-400 bg-purple-950/20">
          Bracket Ready
        </span>
      );
    case 'LIVE':
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border border-emerald-800 text-emerald-400 bg-emerald-950/10 animate-pulse">
          ● Live
        </span>
      );
    case 'PAUSED':
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border border-yellow-700 text-yellow-400 bg-yellow-950/20">
          Paused
        </span>
      );
    case 'COMPLETED':
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border border-amber-500/50 text-amber-400 bg-amber-950/20">
          Completed
        </span>
      );
    case 'ARCHIVED':
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border border-slate-600 text-slate-400 bg-slate-800/30">
          Archived
        </span>
      );
    default:
      return null;
  }
}

export function isRegistrationDeadlinePassed(registrationEndDate: string | undefined): boolean {
  if (!registrationEndDate) return false;
  const currentDate = new Date();
  
  if (/^\d{4}-\d{2}-\d{2}$/.test(registrationEndDate)) {
    const parts = registrationEndDate.split('-');
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    const deadlineDate = new Date(year, month, day, 23, 59, 59, 999);
    return currentDate.getTime() >= deadlineDate.getTime();
  }
  
  const parsedDate = new Date(registrationEndDate);
  if (isNaN(parsedDate.getTime())) return false;
  return currentDate.getTime() >= parsedDate.getTime();
}

export function checkAndCloseRegistration(tournament: Tournament): { updated: boolean; tournament: Tournament } {
  const state = getTournamentLifecycleState(tournament);
  
  if (state === 'REGISTRATION_OPEN' && tournament.registrationEndDate) {
    if (isRegistrationDeadlinePassed(tournament.registrationEndDate)) {
      return {
        updated: true,
        tournament: {
          ...tournament,
          isRegistrationOpen: false,
          lifecycleState: 'REGISTRATION_CLOSED'
        }
      };
    }
  }
  return { updated: false, tournament };
}
