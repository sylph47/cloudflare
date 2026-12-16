/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Tournament, TournamentFormat, TournamentStatus, MatchStatus, Team, UserProfile, Match, Round, MatchScreenshot } from "../types";
import { Plus, Trophy, CheckCircle2, AlertCircle, Clock, Swords, ArrowRight, Search, Filter, Copy, Archive, RotateCcw, ChevronRight } from "lucide-react";
import { resolveGameRules, resolveEffectiveMatchFormat, gameSupportsDraws, validateMatchScore } from "../utils/gameRules";
import { ConfirmationModal } from "./ConfirmationModal";
import { checkAndCloseRegistration, isMatchPlayable, getMatchLockedReason } from "../utils/lifecycleService";
import { getTournamentMetrics } from "../utils/tournamentMetrics";
import { MatchDetailsModal } from "./MatchDetailsModal";
import { propagateAdvancements, propagateGroupStageToPlayoffs, propagateDoubleElimination } from "../utils/bracketGenerator";
import { TournamentEngineFactory } from "../utils/tournamentEngine";
import { canUndoScore, canReportScore } from "../utils/permissionService";
import { matchService } from "../services/api/match.service";
import { tournamentService } from "../services/api/tournament.service";
import { RefereeInvitationsSection } from "./RefereeInvitationsSection";
import { CreateTournamentWizard } from "./CreateTournamentWizard";
import { isBackendTournament, isShowcaseReadOnlyBlocked, hasTournamentOrganizerAccess } from "../demo/showcaseManager";

interface OrganizerDashboardProps {
  tournaments: Tournament[];
  currentUser?: UserProfile | null;
  teams: Team[];
  users: UserProfile[];
  onCreateTournament: (newTourney: Tournament) => void | Promise<void>;
  onSelectTournament: (tourney: Tournament) => void;
  onUpdateTournament: (updated: Tournament) => void;
  onDeleteTournament: (id: string) => void;
  onUpdateUsers: (updated: UserProfile[]) => void;
  onUpdateTeams: (updated: Team[]) => void;
  onSystemLog: (text: string) => void;
  isOrganizer?: boolean;
  initialShowCreateForm?: boolean;
}

export function collectUniqueTournamentMatchEntries(
  tournament: Tournament
): { match: Match; roundName: string }[] {
  const allRounds: Round[] = [
    ...(tournament.rounds || []),
    ...(tournament.groups?.flatMap(g => g.rounds || []) || []),
    ...(tournament.playoffRounds || []),
  ];
  const seenMatchIds = new Set<string>();
  const uniqueEntries: { match: Match; roundName: string }[] = [];

  for (const r of allRounds) {
    for (const m of r.matches || []) {
      const matchKeys = [m.matchId, m.id].filter((key): key is string => Boolean(key));
      if (matchKeys.length > 0) {
        if (matchKeys.some(key => seenMatchIds.has(key))) continue;
        matchKeys.forEach(key => seenMatchIds.add(key));
      }
      uniqueEntries.push({
        match: m,
        roundName: r.name || m.roundName || "Match",
      });
    }
  }

  return uniqueEntries;
}

export function deriveOrganizerLiveMatches(
  myTournaments: Tournament[]
): { match: Match; roundName: string; tournament: Tournament }[] {
  const matchesList: { match: Match; roundName: string; tournament: Tournament }[] = [];
  const isRealCompetitorName = (name?: string) => {
    if (!name) return false;
    const clean = name.trim().toUpperCase();
    return clean !== "" && clean !== "TBD" && clean !== "BYE";
  };

  myTournaments.forEach(t => {
    if (t.isArchived) return;
    if (t.status === TournamentStatus.LIVE) {
      collectUniqueTournamentMatchEntries(t).forEach(({ match: m, roundName }) => {
        if (
          m.status !== MatchStatus.COMPLETED &&
          isRealCompetitorName(m.playerAName) &&
          isRealCompetitorName(m.playerBName)
        ) {
          matchesList.push({ match: m, roundName, tournament: t });
        }
      });
    }
  });

  const statusOrder = (status: MatchStatus) => {
    if (status === MatchStatus.LIVE) return 0;
    if (status === MatchStatus.READY) return 1;
    if (status === MatchStatus.SCHEDULED) return 2;
    return 3;
  };

  return matchesList.sort((a, b) => statusOrder(a.match.status) - statusOrder(b.match.status));
}

export const OrganizerDashboard: React.FC<OrganizerDashboardProps> = ({
  tournaments,
  currentUser,
  teams = [],
  users = [],
  onCreateTournament,
  onSelectTournament,
  onUpdateTournament,
  onDeleteTournament,
  onSystemLog,
  isOrganizer = true,
  initialShowCreateForm = false
}) => {
  const [showCreateForm, setShowCreateForm] = React.useState(initialShowCreateForm);

  React.useEffect(() => {
    tournaments.forEach(t => {
      const { updated, tournament: updatedT } = checkAndCloseRegistration(t);
      if (updated) {
        onUpdateTournament(updatedT);
      }
    });
  }, [tournaments, onUpdateTournament]);

  const hostedTournaments = React.useMemo(() => {
    if (!currentUser) return [];
    return tournaments.filter(t => {
      // Definition: Tournament belongs to current organizer if:
      // organizerId === currentUser.id OR createdBy === currentUser.id OR hostId === currentUser.id OR ownerId === currentUser.id
      const isOwner = t.ownerId === currentUser?.id ||
                      (t as any).organizerId === currentUser?.id ||
                      (t as any).createdBy === currentUser?.id ||
                      (t as any).hostId === currentUser?.id;

      if (!isOwner) return false;

      // Developer simulation/stress test tournaments safety check:
      // must NOT appear in normal organizer analytics, unless they were intentionally saved by that organizer.
      // Since isOwner is true, they own/created it, so it is considered intentionally saved.
      return true;
    });
  }, [tournaments, currentUser]);

  const ownedTournaments = hostedTournaments;
  const myTournaments = hostedTournaments;

  const activeTournament = React.useMemo(() => {
    // Look for the first Live tournament, or if none, the first Setup tournament with open registration
    return myTournaments.find(t => t.status === TournamentStatus.LIVE) || 
           myTournaments.find(t => t.status === TournamentStatus.SETUP && t.isRegistrationOpen && !t.isArchived);
  }, [myTournaments]);

  // Search, Filters, Sorting States
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedFilters, setSelectedFilters] = React.useState<string[]>([]);
  const [sortBy, setSortBy] = React.useState<string>(() => {
    return sessionStorage.getItem("organizer_tournament_sort") || "Newest";
  });

  React.useEffect(() => {
    sessionStorage.setItem("organizer_tournament_sort", sortBy);
  }, [sortBy]);

  const handleClearFilters = () => {
    setSearchQuery("");
    setSelectedFilters([]);
  };

  // Custom Confirmation Modal state
  const [confirmModal, setConfirmModal] = React.useState<{
    isOpen: boolean;
    title: string;
    description: string;
    onConfirm: () => void;
    isDestructive?: boolean;
    confirmText?: string;
  }>({
    isOpen: false,
    title: "",
    description: "",
    onConfirm: () => {},
    isDestructive: false,
    confirmText: "Confirm"
  });

  // States for Live Match Feed score reporting modal
  const [selectedMatch, setSelectedMatch] = React.useState<Match | null>(null);
  const [selectedTournamentId, setSelectedTournamentId] = React.useState<string | null>(null);

  const handleMatchSubmitInDashboard = (
    selectedMatch: Match,
    targetTournament: Tournament,
    scoreA: number,
    scoreB: number,
    notes: string,
    winnerAOrB: 'A' | 'B' | 'draw',
    screenshot?: string,
    screenshots?: MatchScreenshot[],
    structuredResult?: any
  ) => {
    if (isShowcaseReadOnlyBlocked(currentUser, targetTournament)) {
      alert(`Action Blocked: Showcase is in Read-Only mode. To perform "submit match score" (create/delete tournaments, generate brackets, or submit scores), please toggle "Playground Mode" to "ON" in the top banner!`);
      return;
    }
    if (targetTournament.status === TournamentStatus.COMPLETED || targetTournament.isArchived) {
      alert("Cannot modify matches: This tournament has already been completed or archived.");
      return;
    }

    const isRealCompetitor = (id: string | undefined, name: string | undefined): boolean => {
      if (!id || !name) return false;
      const cleanId = id.trim().toUpperCase();
      const cleanName = name.trim().toUpperCase();
      if (cleanId === "" || cleanId === "TBD" || cleanId === "BYE") return false;
      if (cleanName === "" || cleanName === "TBD" || cleanName === "BYE") return false;
      return true;
    };

    if (!isRealCompetitor(selectedMatch.playerAId, selectedMatch.playerAName) || 
        !isRealCompetitor(selectedMatch.playerBId, selectedMatch.playerBName)) {
      alert("Error: Both participants must be real, populated competitors. Cannot record result against a placeholder (TBD/BYE).");
      return;
    }

    const isCompleted = selectedMatch.status === MatchStatus.COMPLETED;
    const hasPerm = isCompleted
      ? canUndoScore(currentUser?.id, targetTournament)
      : canReportScore(currentUser?.id, targetTournament);

    if (!hasPerm) {
      const errMsg = isCompleted
        ? "You do not have permission to edit or undo match scores for this tournament. Only Owner and Admin can perform edits."
        : "You do not have permission to report match scores for this tournament.";
      alert(errMsg);
      onSystemLog(`Permission Denied: User "${currentUser?.name || "Viewer"}" attempted to submit score for match "${selectedMatch.id}".`);
      return;
    }

    // Edit validation for all formats (including Double Elimination)
    if (selectedMatch.status === MatchStatus.COMPLETED) {
      const allRoundsList: Round[] = [];
      if (targetTournament.rounds) allRoundsList.push(...targetTournament.rounds);
      if (targetTournament.groups) {
        targetTournament.groups.forEach(g => {
          if (g.rounds) allRoundsList.push(...g.rounds);
        });
      }
      if (targetTournament.playoffRounds) allRoundsList.push(...targetTournament.playoffRounds);
      
      const allTourneyMatches = allRoundsList.flatMap(r => r.matches);
      
      const getDownstream = (mId: string): Match[] => {
        const list: Match[] = [];
        const visited = new Set<string>();
        const queue = [mId];
        while (queue.length > 0) {
          const currId = queue.shift()!;
          if (visited.has(currId)) continue;
          visited.add(currId);
          const curr = allTourneyMatches.find(m => m.id === currId);
          if (curr) {
            if (curr.nextMatchId) {
              const nxt = allTourneyMatches.find(m => m.id === curr.nextMatchId);
              if (nxt) {
                list.push(nxt);
                queue.push(nxt.id);
              }
            }
            if (curr.losersNextMatchId) {
              const nxtL = allTourneyMatches.find(m => m.id === curr.losersNextMatchId);
              if (nxtL) {
                list.push(nxtL);
                queue.push(nxtL.id);
              }
            }
          }
        }
        return list;
      };
      
      const downstream = getDownstream(selectedMatch.id);
      if (downstream.some(m => m.status === MatchStatus.COMPLETED)) {
        alert("This result cannot be edited because later matches have already been completed.");
        return;
      }
    }


    // Find the match's format using the universal tournament rules resolver
    const canonical = resolveGameRules(targetTournament.game);
    const format = resolveEffectiveMatchFormat(selectedMatch, targetTournament, canonical);

    const scoreRule = targetTournament.scoreRule || canonical.scoreRule;

    const activeStage = targetTournament?.stages?.find(s => s.id === targetTournament?.currentStageId);
    const actualFormat = (targetTournament?.format === TournamentFormat.MULTI_STAGE && activeStage) ? activeStage.format : targetTournament?.format;
    const isSwiss = actualFormat === TournamentFormat.SWISS;
    const allowDraws = Boolean(targetTournament?.ruleSet?.allowDraws || (gameSupportsDraws(targetTournament.game) && (isSwiss || targetTournament.format === TournamentFormat.GROUP_STAGE_PLAYOFFS || (selectedMatch as any)?.groupId)));

    // Validate score
    const validationError = validateMatchScore(scoreA, scoreB, format, scoreRule, allowDraws, structuredResult);
    if (validationError) {
      alert(`Invalid Score: ${validationError}`);
      return;
    }

    // Verify declared winner matches score
    if (scoreRule !== "BRACKET_WINNER_ONLY") {
      if (winnerAOrB === 'draw') {
        if (scoreA !== scoreB) {
          alert("Conflict: For a declared Draw, scores must be equal.");
          return;
        }
      } else {
        const winnerScore = winnerAOrB === 'A' ? scoreA : scoreB;
        const loserScore = winnerAOrB === 'A' ? scoreB : scoreA;
        if (winnerScore < loserScore) {
          alert("Conflict: The declared winner cannot have a lower score than the opponent.");
          return;
        }
      }
    }

    const isBackendTourney = isBackendTournament(targetTournament, currentUser);
    if (isBackendTourney) {
      matchService.submitScore({
        matchId: selectedMatch.matchId || selectedMatch.id,
        tournamentId: targetTournament.id,
        match: selectedMatch,
        scoreA,
        scoreB,
        winnerAOrB,
        notes,
        screenshot,
        screenshots,
        structuredResult
      }).then(async (response) => {
        if (response && (response as any).status === 'PENDING') {
          alert((response as any).message || "Score submitted successfully. Pending organizer approval.");
          onSystemLog(`[MATCH SUBMISSION] Score submitted for Match "${selectedMatch.id}" [${scoreA} - ${scoreB}] - Pending organizer review.`);
          setSelectedMatch(null);
          setSelectedTournamentId(null);
          return;
        }

        const refreshed = await tournamentService.getTournament(targetTournament.id);
        if (refreshed) {
          onUpdateTournament(refreshed);
          onSystemLog(`[MATCH SYNC] Match score for "${selectedMatch.id}" [${scoreA} - ${scoreB}] successfully saved and propagated on server.`);
          setSelectedMatch(null);
          setSelectedTournamentId(null);
        }
      }).catch((err: any) => {
        console.error("[OrganizerDashboard] Backend score submission failed:", err);
        alert(`Failed to save match score on server: ${err?.message || "Please check backend status and permissions."}`);
        onSystemLog(`[ERROR] Backend match score submission failed for Match ${selectedMatch.id}: ${err?.message}`);
      });
      return;
    }

    let verificationLogs: string[] = [];

    let updatedTourney: Tournament;

    if (targetTournament.format === TournamentFormat.SWISS) {
      const swissEngine = TournamentEngineFactory.getEngine(TournamentFormat.SWISS);
      const result = swissEngine.reportMatch(targetTournament, selectedMatch.id, scoreA, scoreB, { notes, screenshot, screenshots, winnerAOrB, structuredResult });
      
      let updatedStatus: TournamentStatus = targetTournament.status;
      if (updatedStatus === TournamentStatus.SETUP) {
        updatedStatus = TournamentStatus.LIVE;
      }
      if (swissEngine.isTournamentComplete({ ...targetTournament, rounds: result.rounds, championId: result.championId })) {
        updatedStatus = TournamentStatus.COMPLETED;
      }

      verificationLogs.push(`Swiss Match updated: ${selectedMatch.id} [${scoreA} - ${scoreB}]`);
      verificationLogs.push(`State saved and Swiss bracket updated.`);

      updatedTourney = {
        ...targetTournament,
        status: updatedStatus,
        rounds: result.rounds,
        championId: result.championId || targetTournament.championId,
        runnerUpId: result.runnerUpId || targetTournament.runnerUpId
      };
    } else if (targetTournament.format === TournamentFormat.MULTI_STAGE) {
      const multiStageEngine = TournamentEngineFactory.getEngine(TournamentFormat.MULTI_STAGE);
      const result = multiStageEngine.reportMatch(targetTournament, selectedMatch.id, scoreA, scoreB, { notes, screenshot, screenshots, winnerAOrB, structuredResult });
      
      let updatedStatus: TournamentStatus = targetTournament.status;
      if (updatedStatus === TournamentStatus.SETUP) {
        updatedStatus = TournamentStatus.LIVE;
      }
      if (multiStageEngine.isTournamentComplete({ ...targetTournament, stages: result.stages || targetTournament.stages })) {
        updatedStatus = TournamentStatus.COMPLETED;
      }

      verificationLogs.push(`Multi-Stage Match updated: ${selectedMatch.id} [${scoreA} - ${scoreB}]`);
      verificationLogs.push(`State saved and Multi-Stage bracket updated.`);

      updatedTourney = {
        ...targetTournament,
        status: updatedStatus,
        stages: result.stages || targetTournament.stages,
        currentStageId: result.currentStageId || targetTournament.currentStageId,
        rounds: result.rounds || [],
        groups: result.groups,
        playoffRounds: result.playoffRounds,
        championId: result.championId || targetTournament.championId,
        runnerUpId: result.runnerUpId || targetTournament.runnerUpId,
        placements: result.placements || targetTournament.placements,
        participantPlacements: result.participantPlacements || targetTournament.participantPlacements
      };
    } else {
      // 1. Locate and update the match in t.rounds (Single/Double/Swiss/Round Robin)
      const updatedRounds = targetTournament.rounds ? targetTournament.rounds.map(r => {
        const updatedMatches = r.matches.map(m => {
          if (m.id === selectedMatch.id) {
            return {
              ...m,
              scoreA,
              scoreB,
              notes,
              structuredResult,
              screenshot,
              screenshots,
              winnerAOrB,
              status: MatchStatus.COMPLETED,
              winnerId: winnerAOrB === 'A' ? m.playerAId : m.playerBId
            };
          }
          return m;
        });
        return { ...r, matches: updatedMatches };
      }) : [];

      // 2. Locate and update the match in t.groups (Group stage of Group Stage + Playoffs)
      const updatedGroups = targetTournament.groups ? targetTournament.groups.map(g => {
        const updatedRoundsInGroup = g.rounds ? g.rounds.map(r => {
          const updatedMatches = r.matches.map(m => {
            if (m.id === selectedMatch.id) {
              return {
                ...m,
                scoreA,
                scoreB,
                notes,
                structuredResult,
                screenshot,
                screenshots,
                winnerAOrB,
                status: MatchStatus.COMPLETED,
                winnerId: winnerAOrB === 'A' ? m.playerAId : m.playerBId
              };
            }
            return m;
          });
          return { ...r, matches: updatedMatches };
        }) : [];
        return { ...g, rounds: updatedRoundsInGroup };
      }) : undefined;

      // 3. Locate and update the match in t.playoffRounds (Playoff phase of Group Stage + Playoffs)
      const updatedPlayoffRounds = targetTournament.playoffRounds ? targetTournament.playoffRounds.map(r => {
        const updatedMatches = r.matches.map(m => {
          if (m.id === selectedMatch.id) {
            return {
              ...m,
              scoreA,
              scoreB,
              notes,
              structuredResult,
              screenshot,
              screenshots,
              winnerAOrB,
              status: MatchStatus.COMPLETED,
              winnerId: winnerAOrB === 'A' ? m.playerAId : m.playerBId
            };
          }
          return m;
        });
        return { ...r, matches: updatedMatches };
      }) : undefined;

      // Collect all rounds from all active structures for propagation
      const allRounds: Round[] = [];
      if (updatedRounds) allRounds.push(...updatedRounds);
      if (updatedGroups) {
        updatedGroups.forEach(g => {
          if (g.rounds) allRounds.push(...g.rounds);
        });
      }
      if (updatedPlayoffRounds) allRounds.push(...updatedPlayoffRounds);

      // Reset all derived slots first so that any edit/re-propagation is absolutely fresh and accurate
      const derivedAs = new Set<string>();
      const derivedBs = new Set<string>();
      const allMatchesTemp = allRounds.flatMap(r => r.matches);
      allMatchesTemp.forEach(m => {
        if (m.nextMatchId) {
          if (m.nextMatchSlot === 'A') derivedAs.add(m.nextMatchId);
          if (m.nextMatchSlot === 'B') derivedBs.add(m.nextMatchId);
        }
        if (m.losersNextMatchId) {
          if (m.losersNextMatchSlot === 'A') derivedAs.add(m.losersNextMatchId);
          if (m.losersNextMatchSlot === 'B') derivedBs.add(m.losersNextMatchId);
        }
      });

      allMatchesTemp.forEach(m => {
        if (derivedAs.has(m.id)) {
          m.playerAId = undefined;
          m.playerAName = "TBD";
        }
        if (derivedBs.has(m.id)) {
          m.playerBId = undefined;
          m.playerBName = "TBD";
        }
        if (m.status !== MatchStatus.COMPLETED) {
          m.scoreA = undefined;
          m.scoreB = undefined;
          m.winnerId = undefined;
          m.winnerAOrB = undefined;
          m.status = MatchStatus.SCHEDULED;
        }
      });

      // Propagate winner advancements
      propagateAdvancements(allRounds);

      if (targetTournament.format === TournamentFormat.GROUP_STAGE_PLAYOFFS && updatedGroups && updatedPlayoffRounds) {
        propagateGroupStageToPlayoffs(updatedGroups, updatedPlayoffRounds, targetTournament.participants, targetTournament);
      }

      if (targetTournament.format === TournamentFormat.DOUBLE_ELIMINATION) {
        propagateDoubleElimination(allMatchesTemp, targetTournament.grandFinalFormat);
      }

      // Determine tournament status and set champion / runner-up
      let updatedStatus: TournamentStatus = targetTournament.status;
      if (updatedStatus === TournamentStatus.SETUP) {
        updatedStatus = TournamentStatus.LIVE;
      }
      let championId: string | undefined = undefined;
      let runnerUpId: string | undefined = undefined;

      const currentUpdatedMatch = allMatchesTemp.find(m => m.id === selectedMatch.id);
      if (currentUpdatedMatch && currentUpdatedMatch.status === MatchStatus.COMPLETED) {
        const winnerId = currentUpdatedMatch.winnerId;
        const winnerName = currentUpdatedMatch.winnerAOrB === 'A' ? currentUpdatedMatch.playerAName : currentUpdatedMatch.playerBName;

        verificationLogs.push(`Match updated: ${currentUpdatedMatch.id} [${scoreA} - ${scoreB}]`);
        verificationLogs.push(`Winner determined: ${winnerName} (ID: ${winnerId})`);
        verificationLogs.push(`Advancement applied to next match slots.`);
      }

      const hasPlayoffs = targetTournament.format === TournamentFormat.GROUP_STAGE_PLAYOFFS;
      const targetBracketRounds = hasPlayoffs ? updatedPlayoffRounds : updatedRounds;

      if (targetTournament.format === TournamentFormat.DOUBLE_ELIMINATION) {
        const gfRound = allRounds.find(r => r.name === "Grand Finals");
        const gfMatch1 = gfRound?.matches.find(m => m.id === "GF-M1");
        const gfMatch2 = gfRound?.matches.find(m => m.id === "GF-M2");

        if (gfMatch1 && gfMatch1.status === MatchStatus.COMPLETED) {
          if (gfMatch2 && gfMatch2.status === MatchStatus.COMPLETED) {
            championId = gfMatch2.winnerId || undefined;
            runnerUpId = gfMatch2.winnerAOrB === 'A' ? gfMatch2.playerBId : gfMatch2.playerAId;
            updatedStatus = TournamentStatus.COMPLETED;
            verificationLogs.push(`Grand Finals Match 2 completed. Champion: ${gfMatch2.winnerAOrB === 'A' ? gfMatch2.playerAName : gfMatch2.playerBName}`);
          } else {
            championId = gfMatch1.winnerId || undefined;
            runnerUpId = gfMatch1.winnerAOrB === 'A' ? gfMatch1.playerBId : gfMatch1.playerAId;
            updatedStatus = TournamentStatus.COMPLETED;
            verificationLogs.push(`Grand Finals completed. Champion: ${gfMatch1.winnerAOrB === 'A' ? gfMatch1.playerAName : gfMatch1.playerBName}`);
          }
        } else {
          updatedStatus = TournamentStatus.LIVE;
        }
      } else if (targetBracketRounds && targetBracketRounds.length > 0) {
        const finalRound = targetBracketRounds[targetBracketRounds.length - 1];
        const completedFinalMatch = finalRound.matches.find(m => m.status === MatchStatus.COMPLETED);
        if (completedFinalMatch) {
          championId = completedFinalMatch.winnerId || undefined;
          runnerUpId = completedFinalMatch.winnerAOrB === 'A' ? completedFinalMatch.playerBId : completedFinalMatch.playerAId;
          updatedStatus = TournamentStatus.COMPLETED;
          verificationLogs.push(`Finals completed. Champion set: ${completedFinalMatch.winnerAOrB === 'A' ? completedFinalMatch.playerAName : completedFinalMatch.playerBName}`);
        } else {
          updatedStatus = TournamentStatus.LIVE;
        }
      } else {
        // For Swiss or Round Robin, complete when all matches are done
        const allCompleted = allMatchesTemp.every(m => m.status === MatchStatus.COMPLETED);
        if (allCompleted && allMatchesTemp.length > 0) {
          const winCounts: Record<string, number> = {};
          allMatchesTemp.forEach(m => {
            if (m.winnerId) {
              winCounts[m.winnerId] = (winCounts[m.winnerId] || 0) + 1;
            }
          });

          let bestId: string | undefined;
          let maxWins = -1;
          Object.entries(winCounts).forEach(([pId, wins]) => {
            if (wins > maxWins) {
              maxWins = wins;
              bestId = pId;
            }
          });

          if (bestId) {
            championId = bestId;
            updatedStatus = TournamentStatus.COMPLETED;
            const champName = targetTournament.participants.find(p => p.id === bestId)?.name || "Championship Winner";
            verificationLogs.push(`All Swiss/RR matches completed. Champion determined by wins: ${champName}`);
          }
        } else {
          updatedStatus = TournamentStatus.LIVE;
        }
      }

      verificationLogs.push(`State saved and bracket re-render triggered.`);

      updatedTourney = {
        ...targetTournament,
        status: updatedStatus,
        championId,
        runnerUpId,
        rounds: updatedRounds,
        groups: updatedGroups,
        playoffRounds: updatedPlayoffRounds
      };
    }

    // Format log output and invoke onUpdateTournament
    verificationLogs.forEach(line => {
      onSystemLog(`[VERIFICATION] ${line}`);
    });

    onUpdateTournament(updatedTourney);
    setSelectedMatch(null);
    setSelectedTournamentId(null);
  };

  const handleMatchResetInDashboard = (selectedMatch: Match, targetTournament: Tournament) => {
    if (isShowcaseReadOnlyBlocked(currentUser, targetTournament)) {
      alert(`Action Blocked: Showcase is in Read-Only mode. To perform "reset match result" (create/delete tournaments, generate brackets, or submit scores), please toggle "Playground Mode" to "ON" in the top banner!`);
      return;
    }
    if (!canUndoScore(currentUser?.id, targetTournament)) {
      alert("You do not have permission to edit or undo match scores for this tournament. Only Owner and Admin can perform undos.");
      onSystemLog(`Permission Denied: User "${currentUser?.name || "Viewer"}" attempted to reset match "${selectedMatch.id}".`);
      return;
    }

    // Validate that no downstream matches are already completed before resetting
    const allRoundsList: Round[] = [];
    if (targetTournament.rounds) allRoundsList.push(...targetTournament.rounds);
    if (targetTournament.groups) {
      targetTournament.groups.forEach(g => {
        if (g.rounds) allRoundsList.push(...g.rounds);
      });
    }
    if (targetTournament.playoffRounds) allRoundsList.push(...targetTournament.playoffRounds);
    
    const allTourneyMatches = allRoundsList.flatMap(r => r.matches);
    
    const getDownstream = (mId: string): Match[] => {
      const list: Match[] = [];
      const visited = new Set<string>();
      const queue = [mId];
      while (queue.length > 0) {
        const currId = queue.shift()!;
        if (visited.has(currId)) continue;
        visited.add(currId);
        const curr = allTourneyMatches.find(m => m.id === currId);
        if (curr) {
          if (curr.nextMatchId) {
            const nxt = allTourneyMatches.find(m => m.id === curr.nextMatchId);
            if (nxt) {
              list.push(nxt);
              queue.push(nxt.id);
            }
          }
          if (curr.losersNextMatchId) {
            const nxtL = allTourneyMatches.find(m => m.id === curr.losersNextMatchId);
            if (nxtL) {
              list.push(nxtL);
              queue.push(nxtL.id);
            }
          }
        }
      }
      return list;
    };
    
    const downstream = getDownstream(selectedMatch.id);
    if (downstream.some(m => m.status === MatchStatus.COMPLETED)) {
      alert("This result cannot be reset because later matches have already been completed.");
      return;
    }
    
    const isBackendTourney = isBackendTournament(targetTournament, currentUser);
    if (isBackendTourney) {
      matchService.resetMatch(selectedMatch.id).then(async () => {
        const refreshed = await tournamentService.getTournament(targetTournament.id);
        if (refreshed) {
          onUpdateTournament(refreshed);
          onSystemLog(`[MATCH SYNC] Match result reset successfully for match: ${selectedMatch.id}`);
          setSelectedMatch(null);
          setSelectedTournamentId(null);
        }
      }).catch((err: any) => {
        console.error("[OrganizerDashboard] Backend match reset failed:", err);
        alert(`Failed to reset match result on server: ${err?.message || "Please check backend status and permissions."}`);
        onSystemLog(`[ERROR] Backend match reset failed for Match ${selectedMatch.id}: ${err?.message}`);
      });
      return;
    }

    // Locate and reset the selected match
    const updatedRounds = targetTournament.rounds ? targetTournament.rounds.map(r => {
      const updatedMatches = r.matches.map(m => {
        if (m.id === selectedMatch.id) {
          return {
            ...m,
            scoreA: undefined,
            scoreB: undefined,
            notes: "",
            screenshot: undefined,
            winnerAOrB: undefined,
            status: MatchStatus.SCHEDULED,
            winnerId: undefined
          };
        }
        return m;
      });
      return { ...r, matches: updatedMatches };
    }) : [];

    const updatedGroups = targetTournament.groups ? targetTournament.groups.map(g => {
      const updatedRoundsInGroup = g.rounds ? g.rounds.map(r => {
        const updatedMatches = r.matches.map(m => {
          if (m.id === selectedMatch.id) {
            return {
              ...m,
              scoreA: undefined,
              scoreB: undefined,
              notes: "",
              screenshot: undefined,
              winnerAOrB: undefined,
              status: MatchStatus.SCHEDULED,
              winnerId: undefined
            };
          }
          return m;
        });
        return { ...r, matches: updatedMatches };
      }) : [];
      return { ...g, rounds: updatedRoundsInGroup };
    }) : undefined;

    const updatedPlayoffRounds = targetTournament.playoffRounds ? targetTournament.playoffRounds.map(r => {
      const updatedMatches = r.matches.map(m => {
        if (m.id === selectedMatch.id) {
          return {
            ...m,
            scoreA: undefined,
            scoreB: undefined,
            notes: "",
            screenshot: undefined,
            winnerAOrB: undefined,
            status: MatchStatus.SCHEDULED,
            winnerId: undefined
          };
        }
        return m;
      });
      return { ...r, matches: updatedMatches };
    }) : undefined;

    const allRounds: Round[] = [];
    if (updatedRounds) allRounds.push(...updatedRounds);
    if (updatedGroups) {
      updatedGroups.forEach(g => {
        if (g.rounds) allRounds.push(...g.rounds);
      });
    }
    if (updatedPlayoffRounds) allRounds.push(...updatedPlayoffRounds);

    const derivedAs = new Set<string>();
    const derivedBs = new Set<string>();
    const allMatchesTemp = allRounds.flatMap(r => r.matches);
    allMatchesTemp.forEach(m => {
      if (m.nextMatchId) {
        if (m.nextMatchSlot === 'A') derivedAs.add(m.nextMatchId);
        if (m.nextMatchSlot === 'B') derivedBs.add(m.nextMatchId);
      }
      if (m.losersNextMatchId) {
        if (m.losersNextMatchSlot === 'A') derivedAs.add(m.losersNextMatchId);
        if (m.losersNextMatchSlot === 'B') derivedBs.add(m.losersNextMatchId);
      }
    });

    allMatchesTemp.forEach(m => {
      if (derivedAs.has(m.id)) {
        m.playerAId = undefined;
        m.playerAName = "TBD";
      }
      if (derivedBs.has(m.id)) {
        m.playerBId = undefined;
        m.playerBName = "TBD";
      }
      if (m.status !== MatchStatus.COMPLETED) {
        m.scoreA = undefined;
        m.scoreB = undefined;
        m.winnerId = undefined;
        m.winnerAOrB = undefined;
        m.status = MatchStatus.SCHEDULED;
      }
    });

    propagateAdvancements(allRounds);

    if (targetTournament.format === TournamentFormat.GROUP_STAGE_PLAYOFFS && updatedGroups && updatedPlayoffRounds) {
      propagateGroupStageToPlayoffs(updatedGroups, updatedPlayoffRounds, targetTournament.participants, targetTournament);
    }

    if (targetTournament.format === TournamentFormat.DOUBLE_ELIMINATION) {
      propagateDoubleElimination(allMatchesTemp, targetTournament.grandFinalFormat);
    }

    const updatedTourney = {
      ...targetTournament,
      status: targetTournament.status === TournamentStatus.COMPLETED ? TournamentStatus.LIVE : targetTournament.status,
      championId: undefined,
      runnerUpId: undefined,
      rounds: updatedRounds,
      groups: updatedGroups,
      playoffRounds: updatedPlayoffRounds
    };

    onSystemLog(`[VERIFICATION] Match reset applied.`);
    onUpdateTournament(updatedTourney);
    setSelectedMatch(null);
    setSelectedTournamentId(null);
  };

  // Action handlers
  const handleDuplicateTournament = (tourney: Tournament) => {
    setConfirmModal({
      isOpen: true,
      title: "Duplicate Tournament Settings?",
      description: `Are you sure you want to duplicate "${tourney.name}"? This will copy all game configurations, rules, and formats to a new Setup draft, but will NOT copy any participants, matches, or scores.`,
      confirmText: "Duplicate",
      isDestructive: false,
      onConfirm: () => {
        const duplicated: Tournament = {
          id: `tourney-${Date.now()}`,
          name: `${tourney.name} (Copy)`,
          game: tourney.game,
          category: tourney.category,
          format: tourney.format,
          type: tourney.type,
          tournamentType: tourney.tournamentType,
          maxParticipants: tourney.maxParticipants,
          isRegistrationOpen: true,
          startDate: new Date().toISOString().split('T')[0],
          description: tourney.description || "",
          status: TournamentStatus.SETUP,
          organizerName: tourney.organizerName,
          ownerId: tourney.ownerId,
          ownerName: tourney.ownerName,
          staff: tourney.staff,
          announcements: [],
          participants: [],
          rounds: [],
          groups: undefined,
          playoffRounds: undefined,
          championId: undefined,
          runnerUpId: undefined,
          grandFinalFormat: tourney.grandFinalFormat,
          supportsBestOf: tourney.supportsBestOf,
          scoreRule: tourney.scoreRule,
          defaultMatchFormat: tourney.defaultMatchFormat,
          useBO5GrandFinal: tourney.useBO5GrandFinal,
          seedingMethod: tourney.seedingMethod,
          season: tourney.season,
          ruleSet: tourney.ruleSet
            ? (() => {
                const rs = { ...tourney.ruleSet };
                delete (rs as any).useBO5GrandFinal;
                return rs;
              })()
            : (tourney.defaultMatchFormat ? { matchFormat: tourney.defaultMatchFormat } : undefined),
          updatedAt: new Date().toISOString()
        };
        onCreateTournament(duplicated);
        onSystemLog(`Organizer duplicated tournament "${tourney.name}" to a new setup draft "${duplicated.name}".`);
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const handleArchiveTournament = (tourney: Tournament) => {
    setConfirmModal({
      isOpen: true,
      title: "Archive Tournament?",
      description: `Are you sure you want to archive "${tourney.name}"? This tournament will no longer appear in your active lists, but can still be searched for and restored at any time.`,
      confirmText: "Archive",
      isDestructive: true,
      onConfirm: () => {
        const updated: Tournament = {
          ...tourney,
          isArchived: true,
          updatedAt: new Date().toISOString()
        };
        onUpdateTournament(updated);
        onSystemLog(`Organizer archived tournament "${tourney.name}".`);
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const handleRestoreTournament = (tourney: Tournament) => {
    setConfirmModal({
      isOpen: true,
      title: "Restore Tournament?",
      description: `Are you sure you want to restore "${tourney.name}"? This tournament will be restored back to your active list.`,
      confirmText: "Restore",
      isDestructive: false,
      onConfirm: () => {
        const updated: Tournament = {
          ...tourney,
          isArchived: false,
          updatedAt: new Date().toISOString()
        };
        onUpdateTournament(updated);
        onSystemLog(`Organizer restored tournament "${tourney.name}".`);
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
      }
    });
  };



  const stats = React.useMemo(() => {
    const total = myTournaments.length;
    const active = myTournaments.filter(t => !t.isArchived && t.status !== TournamentStatus.COMPLETED).length;
    const completed = myTournaments.filter(t => !t.isArchived && t.status === TournamentStatus.COMPLETED).length;
    const archived = myTournaments.filter(t => !!t.isArchived).length;
    const totalParticipants = myTournaments.reduce((sum, t) => sum + getTournamentMetrics(t).totalRegistrations, 0);
    
    let totalMatchesCount = 0;
    let completedMatchesCount = 0;
    let remainingMatchesCount = 0;

    myTournaments.forEach(t => {
      collectUniqueTournamentMatchEntries(t).forEach(({ match: m }) => {
        totalMatchesCount++;
        if (m.status === MatchStatus.COMPLETED) {
          completedMatchesCount++;
        } else {
          remainingMatchesCount++;
        }
      });
    });

    const averageSize = total > 0 ? totalParticipants / total : 0;

    let durationSumMs = 0;
    let durationCount = 0;
    myTournaments.forEach(t => {
      if (t.status === TournamentStatus.COMPLETED && t.startDate) {
        const start = new Date(t.startDate);
        const end = t.updatedAt ? new Date(t.updatedAt) : null;
        if (end && !isNaN(start.getTime()) && !isNaN(end.getTime())) {
          const diff = end.getTime() - start.getTime();
          if (diff >= 0) {
            durationSumMs += diff;
            durationCount++;
          }
        }
      }
    });

    const avgDurationDays = durationCount > 0 ? (durationSumMs / durationCount) / (1000 * 60 * 60 * 24) : 0;
    const avgDurationString = durationCount > 0 
      ? `${avgDurationDays.toFixed(1)} days` 
      : "N/A";

    return {
      total,
      active,
      completed,
      archived,
      totalParticipants,
      totalTeams: teams.length,
      totalMatches: totalMatchesCount,
      completedMatches: completedMatchesCount,
      remainingMatches: remainingMatchesCount,
      averageSize,
      averageDuration: avgDurationString
    };
  }, [myTournaments, teams]);

  const filteredAndSortedTournaments = React.useMemo(() => {
    let list = myTournaments.filter(t => {
      // Search query
      if (searchQuery.trim()) {
        const s = searchQuery.toLowerCase().trim();
        const matchName = t.name.toLowerCase().includes(s);
        const matchOrganizer = (t.ownerName || t.organizerName || "").toLowerCase().includes(s);
        const matchFormat = t.format.toLowerCase().includes(s);
        const matchStatus = t.status.toLowerCase().includes(s);
        if (!matchName && !matchOrganizer && !matchFormat && !matchStatus) {
          return false;
        }
      }

      // Filters
      if (selectedFilters.length > 0) {
        return selectedFilters.some(filter => {
          if (filter === 'Archived') {
            return !!t.isArchived;
          }
          if (t.isArchived) return false;

          if (filter === 'Draft') {
            return t.status === TournamentStatus.SETUP && !t.isRegistrationOpen;
          }
          if (filter === 'Registration Open') {
            return t.status === TournamentStatus.SETUP && t.isRegistrationOpen;
          }
          if (filter === 'In Progress') {
            return t.status === TournamentStatus.LIVE;
          }
          if (filter === 'Completed') {
            return t.status === TournamentStatus.COMPLETED || (t as any).lifecycleState === 'COMPLETED';
          }
          return false;
        });
      } else {
        // Default main dashboard list: display only active and upcoming tournaments.
        // Completed tournaments and archived tournaments must not appear in the default collection.
        const isCompleted = t.status === TournamentStatus.COMPLETED || (t as any).lifecycleState === 'COMPLETED';
        return !t.isArchived && !isCompleted;
      }
    });

    list.sort((a, b) => {
      switch (sortBy) {
        case "Newest":
          return b.id.localeCompare(a.id);
        case "Oldest":
          return a.id.localeCompare(b.id);
        case "Alphabetical":
          return a.name.localeCompare(b.name);
        case "Last Updated": {
          const dateA = a.updatedAt || a.id;
          const dateB = b.updatedAt || b.id;
          return dateB.localeCompare(dateA);
        }
        case "Number of Participants": {
          const countA = getTournamentMetrics(a).totalRegistrations;
          const countB = getTournamentMetrics(b).totalRegistrations;
          if (countA !== countB) {
            return countB - countA;
          }
          return b.id.localeCompare(a.id);
        }
        default:
          return 0;
      }
    });

    return list;
  }, [myTournaments, searchQuery, selectedFilters, sortBy]);

  // Derived operational data for Action Required & Live Matches
  const pendingApprovals = React.useMemo(() => {
    const list: { tournament: Tournament; participant: any }[] = [];
    myTournaments.forEach(t => {
      if (t.isArchived) return;
      if (t.status === TournamentStatus.SETUP) {
        t.participants?.forEach(p => {
          const isExplicitlyPending = p.registrationStatus === 'Pending' || p.approvalStatus === 'pending';
          const needsApproval = t.registrationType === 'approval' && !p.registrationApproved && p.registrationStatus !== 'Rejected';
          if (isExplicitlyPending || needsApproval) {
            list.push({ tournament: t, participant: p });
          }
        });
      }
    });
    return list;
  }, [myTournaments]);

  const unresolvedDisputes = React.useMemo(() => {
    const list: { tournament: Tournament; dispute: NonNullable<Tournament['disputes']>[number] }[] = [];
    myTournaments.forEach(t => {
      if (t.isArchived || t.status === TournamentStatus.COMPLETED || !t.disputes?.length) return;
      t.disputes.forEach(dispute => {
        list.push({ tournament: t, dispute });
      });
    });
    return list;
  }, [myTournaments]);

  const pendingScoreReviews = React.useMemo(() => {
    const list: { tournament: Tournament; match: Match; roundName: string; count: number }[] = [];
    myTournaments.forEach(t => {
      if (t.isArchived || t.status === TournamentStatus.COMPLETED) return;
      collectUniqueTournamentMatchEntries(t).forEach(({ match: m, roundName }) => {
        const pendingCount = (m.scoreSubmissions || []).filter(s => s.status === 'PENDING').length;
        if (pendingCount > 0) {
          list.push({ tournament: t, match: m, roundName, count: pendingCount });
        }
      });
    });
    return list;
  }, [myTournaments]);

  const checkInStatusList = React.useMemo(() => {
    return myTournaments.filter(t => t.checkInEnabled && t.status === TournamentStatus.SETUP && !t.isArchived);
  }, [myTournaments]);

  const liveMatches = React.useMemo(() => {
    return deriveOrganizerLiveMatches(myTournaments);
  }, [myTournaments]);

  const operationalAlerts = React.useMemo(() => {
    const alerts: { id: string; tournament: Tournament; type: 'warning' | 'info' | 'success'; message: string; actionText: string }[] = [];
    myTournaments.forEach(t => {
      if (t.isArchived) return;

      const { approvedRegistrations: approvedCount, capacity } = getTournamentMetrics(t);

      if (t.status === TournamentStatus.SETUP) {
        if (!t.isRegistrationOpen && approvedCount >= 2) {
          alerts.push({
            id: `start-${t.id}`,
            tournament: t,
            type: 'warning',
            message: `${t.name} registration is closed with ${approvedCount} approved entries and is ready to start.`,
            actionText: 'Generate Bracket'
          });
        } else if (t.isRegistrationOpen && approvedCount >= capacity) {
          alerts.push({
            id: `close-${t.id}`,
            tournament: t,
            type: 'info',
            message: `${t.name} has reached capacity (${approvedCount}/${capacity}). Close registration to start.`,
            actionText: 'Manage Entries'
          });
        }
      } else if (t.status === TournamentStatus.LIVE) {
        const uniqueMatches = collectUniqueTournamentMatchEntries(t);
        const totalMatches = uniqueMatches.length;
        const completedMatches = uniqueMatches.filter(({ match: m }) => m.status === MatchStatus.COMPLETED).length;

        if (totalMatches > 0 && completedMatches === totalMatches) {
          alerts.push({
            id: `complete-${t.id}`,
            tournament: t,
            type: 'warning',
            message: `All matches in ${t.name} are complete. Finalize standings and declare the winner.`,
            actionText: 'Declare Winner'
          });
        }
      }
    });
    return alerts;
  }, [myTournaments]);

  const totalActionItems =
    unresolvedDisputes.length +
    pendingScoreReviews.length +
    pendingApprovals.length +
    operationalAlerts.length +
    checkInStatusList.length;

  return (
    <div className="space-y-5 w-full text-left" id="organizer-dashboard-simplified">

      {/* Dashboard Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="text-left min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-100 tracking-tight">
            {showCreateForm ? "Create Tournament" : (isOrganizer ? "Organizer Overview" : "Tournaments Overview")}
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {showCreateForm
              ? "Set up tournament basics, format structure, and registration rules in three steps."
              : (isOrganizer
                ? "Manage pending tasks, active tournaments, and live matches."
                : "View public brackets and live match results.")}
          </p>
        </div>

        {isOrganizer && !showCreateForm && (
          <button
            type="button"
            onClick={() => setShowCreateForm(true)}
            className="min-h-[40px] flex items-center justify-center gap-1.5 bg-orange-700 hover:bg-orange-800 px-4 py-2 rounded-xl text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            id="btn-trigger-create-form"
          >
            <Plus className="h-4 w-4" />
            <span>Create Tournament</span>
          </button>
        )}
      </div>

      {/* Referee Appointments & Invitations Hub (renders null when empty) */}
      {!showCreateForm && (
        <RefereeInvitationsSection
          currentUser={currentUser}
          tournaments={tournaments}
          onSelectTournament={(tourneyId) => {
            const t = tournaments.find((x) => x.id === tourneyId);
            if (t) onSelectTournament(t);
          }}
          onInvitationAccepted={(res) => {
            onSystemLog(`Referee appointment accepted for ${res?.tournamentName || 'tournament'}!`);
          }}
        />
      )}

      {/* Main Workspace Area */}
      <div>
        {showCreateForm ? (
          <CreateTournamentWizard
            isOrganizer={isOrganizer}
            onCreateTournament={onCreateTournament}
            onSystemLog={onSystemLog}
            onCancel={() => setShowCreateForm(false)}
            onCreated={() => setShowCreateForm(false)}
          />
        ) : (
          <div className="space-y-6" id="organizer-command-center">
            {myTournaments.length > 0 ? (
              <>
                {/* 1. ACTION REQUIRED */}
                <section
                  className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden"
                  aria-labelledby="heading-org-action-required"
                >
                  <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
                    <div className="flex items-center gap-2">
                      {totalActionItems > 0 ? (
                        <AlertCircle className="h-4 w-4 text-amber-400 shrink-0" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                      )}
                      <h2 id="heading-org-action-required" className="text-sm font-bold text-slate-100">
                        Action Required
                      </h2>
                      <span className="text-xs text-slate-400 tabular-nums">
                        · {totalActionItems > 0 ? `${totalActionItems} pending` : "All caught up"}
                      </span>
                    </div>
                  </div>

                  {totalActionItems === 0 ? (
                    <div className="px-5 py-3.5 text-xs text-slate-400">
                      No pending registrations, score reviews, disputes, or tournament alerts right now.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-800/80">
                      {unresolvedDisputes.map(({ tournament, dispute }, idx) => (
                        <div
                          key={`dispute-${tournament.id}-${dispute.matchId}-${idx}`}
                          className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-xs text-slate-400 truncate">
                              <span className="text-rose-400 font-semibold">Match Dispute</span>
                              <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span>
                              <span className="text-slate-200 font-medium">{tournament.name}</span>
                              {dispute.userName && (
                                <>
                                  <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span>
                                  <span>Raised by {dispute.userName}</span>
                                </>
                              )}
                            </p>
                            <p className="text-xs text-slate-300 truncate">{dispute.reason}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onSelectTournament(tournament)}
                            className="min-h-[36px] px-3.5 py-1.5 bg-slate-850 hover:bg-slate-800 border border-slate-750 text-xs font-semibold text-slate-100 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Resolve
                          </button>
                        </div>
                      ))}

                      {pendingScoreReviews.map(({ tournament, match, roundName, count }) => (
                        <div
                          key={`score-review-${tournament.id}-${match.id}`}
                          className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-xs text-slate-400 truncate">
                              <span className="text-amber-400 font-semibold">Score Approval</span>
                              <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span>
                              <span className="text-slate-200 font-medium">{tournament.name}</span>
                              <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span>
                              <span>{roundName}</span>
                            </p>
                            <p className="text-xs text-slate-200 font-medium truncate">
                              {match.playerAName || "TBD"} vs {match.playerBName || "TBD"} ({count} pending)
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMatch(match);
                              setSelectedTournamentId(tournament.id);
                            }}
                            className="min-h-[36px] px-3.5 py-1.5 bg-slate-850 hover:bg-slate-800 border border-slate-750 text-xs font-semibold text-slate-100 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Review Score
                          </button>
                        </div>
                      ))}

                      {operationalAlerts.map((alert) => (
                        <div
                          key={alert.id}
                          className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-xs text-slate-400 truncate">
                              <span className={alert.type === 'warning' ? "text-amber-400 font-semibold" : "text-orange-400 font-semibold"}>
                                Ready for Action
                              </span>
                              <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span>
                              <span className="text-slate-200 font-medium">{alert.tournament.name}</span>
                              <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span>
                              <span>{alert.tournament.format}</span>
                            </p>
                            <p className="text-xs text-slate-300">{alert.message}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onSelectTournament(alert.tournament)}
                            className="min-h-[36px] px-3.5 py-1.5 bg-slate-850 hover:bg-slate-800 border border-slate-750 text-xs font-semibold text-slate-100 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {alert.actionText}
                          </button>
                        </div>
                      ))}

                      {pendingApprovals.slice(0, 5).map(({ tournament, participant }, idx) => (
                        <div
                          key={`approval-${tournament.id}-${participant.id || idx}`}
                          className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-xs text-slate-400 truncate">
                              <span className="text-orange-400 font-semibold">Pending Registration</span>
                              <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span>
                              <span className="text-slate-200 font-medium">{tournament.name}</span>
                            </p>
                            <p className="text-xs font-semibold text-slate-100 truncate">
                              {participant.name || participant.teamName}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onSelectTournament(tournament)}
                            className="min-h-[36px] px-3.5 py-1.5 bg-slate-850 hover:bg-slate-800 border border-slate-750 text-xs font-semibold text-slate-100 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Review Entry
                          </button>
                        </div>
                      ))}

                      {checkInStatusList.slice(0, 3).map((tourney) => {
                        const { checkedInCount, approvedRegistrations: approvedCount, checkInProgress: checkInRatio } = getTournamentMetrics(tourney);
                        return (
                          <div
                            key={`checkin-${tourney.id}`}
                            className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400 tabular-nums">
                                <span className="text-emerald-400 font-semibold">Check-In Open</span>
                                <span aria-hidden="true" className="text-slate-500">·</span>
                                <span className="text-slate-200 font-medium">{tourney.name}</span>
                                <span aria-hidden="true" className="text-slate-500">·</span>
                                <span>{checkedInCount}/{approvedCount} confirmed ({Math.round(checkInRatio)}%)</span>
                                {tourney.checkInDeadline && (
                                  <>
                                    <span aria-hidden="true" className="text-slate-500">·</span>
                                    <span>Cutoff {tourney.checkInDeadline}</span>
                                  </>
                                )}
                              </div>
                              <div className="h-1 max-w-sm bg-slate-800 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-emerald-500 rounded-full transition-all"
                                  style={{ width: `${Math.max(checkInRatio, 3)}%` }}
                                />
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onSelectTournament(tourney)}
                              className="min-h-[36px] px-3.5 py-1.5 bg-slate-850 hover:bg-slate-800 border border-slate-750 text-xs font-semibold text-slate-100 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Manage Check-In
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Main 2-Column Organizer Workspace */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* LEFT COLUMN: MY ACTIVE TOURNAMENTS */}
                  <section
                    className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden"
                    aria-labelledby="heading-org-active-tournaments"
                  >
                    <div className="px-5 py-4 border-b border-slate-800 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <Trophy className="h-4 w-4 text-orange-400 shrink-0" />
                          <h2 id="heading-org-active-tournaments" className="text-sm font-bold text-slate-100">
                            My Active Tournaments
                          </h2>
                        </div>
                        <span className="text-xs text-slate-400 tabular-nums">
                          {filteredAndSortedTournaments.length} shown
                        </span>
                      </div>

                      {/* Search & Sort Controls */}
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <div className="relative flex-1">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
                          <input
                            type="text"
                            placeholder="Search by tournament, game, or format..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 text-xs placeholder-slate-500 focus:outline-none focus:border-orange-500 transition-colors"
                            id="tournament-search-input"
                          />
                        </div>

                        <select
                          value={sortBy}
                          onChange={(e) => setSortBy(e.target.value)}
                          aria-label="Sort tournaments"
                          className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 font-medium cursor-pointer focus:outline-none focus:border-orange-500 transition-colors shrink-0"
                          id="tournament-sort-select"
                        >
                          <option value="Newest">Newest</option>
                          <option value="Oldest">Oldest</option>
                          <option value="Alphabetical">Alphabetical</option>
                          <option value="Last Updated">Last Updated</option>
                          <option value="Number of Participants">Most Entries</option>
                        </select>
                      </div>

                      {/* Filter Controls */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs text-slate-500 mr-1 flex items-center gap-1">
                            <Filter className="h-3 w-3" />
                            <span>Filter:</span>
                          </span>
                          {['Draft', 'Registration Open', 'In Progress', 'Completed', 'Archived'].map((f) => {
                            const isActive = selectedFilters.includes(f);
                            return (
                              <button
                                key={f}
                                onClick={() => {
                                  if (isActive) {
                                    setSelectedFilters(selectedFilters.filter(item => item !== f));
                                  } else {
                                    setSelectedFilters([...selectedFilters, f]);
                                  }
                                }}
                                className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                  isActive
                                    ? "bg-orange-500/15 border-orange-500 text-orange-300"
                                    : "bg-slate-950 border-slate-800 hover:bg-slate-850 text-slate-400 hover:text-slate-200"
                                }`}
                                id={`filter-pill-${f.toLowerCase().replace(" ", "-")}`}
                                type="button"
                              >
                                {f}
                              </button>
                            );
                          })}
                        </div>

                        {(selectedFilters.length > 0 || searchQuery) && (
                          <button
                            onClick={handleClearFilters}
                            className="text-xs font-semibold text-rose-400 hover:text-rose-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            id="btn-clear-filters-top"
                            type="button"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Tournaments List */}
                    {filteredAndSortedTournaments.length === 0 ? (
                      <div className="px-5 py-12 text-center space-y-3" id="search-empty-state">
                        <p className="text-sm font-semibold text-slate-200">No tournaments match your criteria</p>
                        <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
                          Adjust your search query or clear filters to view your active and upcoming tournaments.
                        </p>
                        <button
                          type="button"
                          onClick={handleClearFilters}
                          className="min-h-[40px] px-4 py-2 bg-slate-850 hover:bg-slate-800 border border-slate-750 text-xs font-semibold text-slate-200 rounded-xl transition-colors cursor-pointer"
                          id="btn-clear-filters-empty"
                        >
                          Reset Search Filters
                        </button>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-800/80">
                        {filteredAndSortedTournaments.map((tourney) => {
                          const { totalRegistrations, capacity } = getTournamentMetrics(tourney);
                          const uniqueTourneyMatches = collectUniqueTournamentMatchEntries(tourney);
                          const totalMatches = uniqueTourneyMatches.length;
                          const completedMatches = uniqueTourneyMatches.filter(({ match: m }) => m.status === MatchStatus.COMPLETED).length;
                          const progressPct = totalMatches > 0 ? Math.round((completedMatches / totalMatches) * 100) : 0;

                          const statusLabel = tourney.isArchived
                            ? "Archived"
                            : tourney.status === TournamentStatus.LIVE
                              ? "Live"
                              : tourney.status === TournamentStatus.COMPLETED
                                ? "Completed"
                                : tourney.isRegistrationOpen
                                  ? "Registration Open"
                                  : "Draft";

                          const statusColor = tourney.isArchived
                            ? "text-amber-400 font-semibold"
                            : tourney.status === TournamentStatus.LIVE
                              ? "text-emerald-400 font-semibold"
                              : tourney.status === TournamentStatus.COMPLETED
                                ? "text-slate-300 font-medium"
                                : tourney.isRegistrationOpen
                                  ? "text-orange-400 font-semibold"
                                  : "text-slate-400 font-medium";

                          return (
                            <div
                              key={tourney.id}
                              id={`tourney-card-${tourney.id}`}
                              className="px-5 py-4 hover:bg-slate-850/40 transition-colors space-y-3"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                                    <span>{tourney.game}{tourney.competitionMode ? ` (${tourney.competitionMode})` : ""}</span>
                                    <span aria-hidden="true" className="text-slate-500">·</span>
                                    <span>{tourney.format}</span>
                                    <span aria-hidden="true" className="text-slate-500">·</span>
                                    <span className={statusColor}>{statusLabel}</span>
                                  </div>

                                  <h3 className="text-sm font-bold text-slate-100 truncate">
                                    {tourney.name}
                                  </h3>

                                  <div className="flex flex-wrap items-center gap-x-2.5 text-xs text-slate-400 tabular-nums">
                                    <span>
                                      {totalRegistrations} / {capacity} {tourney.tournamentType === 'TEAM' ? 'Teams' : 'Players'}
                                    </span>
                                    {tourney.status !== TournamentStatus.SETUP && totalMatches > 0 && (
                                      <>
                                        <span aria-hidden="true" className="text-slate-500">·</span>
                                        <span>{completedMatches}/{totalMatches} matches ({progressPct}%)</span>
                                      </>
                                    )}
                                    {tourney.startDate && (
                                      <>
                                        <span aria-hidden="true" className="text-slate-500">·</span>
                                        <span>{tourney.startDate}</span>
                                      </>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {isOrganizer && (
                                    <>
                                      <button
                                        onClick={() => handleDuplicateTournament(tourney)}
                                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
                                        title="Duplicate settings & rules"
                                        aria-label={`Duplicate ${tourney.name}`}
                                        type="button"
                                        id={`btn-duplicate-tourney-${tourney.id}`}
                                      >
                                        <Copy className="h-3.5 w-3.5" />
                                      </button>

                                      {tourney.status === TournamentStatus.COMPLETED && !tourney.isArchived && (
                                        <button
                                          onClick={() => handleArchiveTournament(tourney)}
                                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-amber-400 hover:text-amber-300 transition-colors cursor-pointer"
                                          title="Archive tournament"
                                          aria-label={`Archive ${tourney.name}`}
                                          type="button"
                                          id={`btn-archive-tourney-${tourney.id}`}
                                        >
                                          <Archive className="h-3.5 w-3.5" />
                                        </button>
                                      )}

                                      {tourney.isArchived && (
                                        <button
                                          onClick={() => handleRestoreTournament(tourney)}
                                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-emerald-400 hover:text-emerald-300 transition-colors cursor-pointer"
                                          title="Restore archived tournament"
                                          aria-label={`Restore ${tourney.name}`}
                                          type="button"
                                          id={`btn-restore-tourney-${tourney.id}`}
                                        >
                                          <RotateCcw className="h-3.5 w-3.5" />
                                        </button>
                                      )}
                                    </>
                                  )}

                                  <a
                                    href={`/tournaments/${tourney.slug || tourney.id}`}
                                    onClick={(e) => {
                                      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                                        e.preventDefault();
                                        onSelectTournament(tourney);
                                      }
                                    }}
                                    className="min-h-[36px] px-3.5 py-1.5 bg-slate-850 hover:bg-slate-800 border border-slate-750 text-xs font-semibold text-white rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    <span>Manage</span>
                                    <ArrowRight className="h-3.5 w-3.5" />
                                  </a>
                                </div>
                              </div>

                              {tourney.status !== TournamentStatus.SETUP && totalMatches > 0 && (
                                <div className="h-1 w-full bg-slate-800 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-orange-500 rounded-full"
                                    style={{ width: `${Math.max(progressPct, 3)}%` }}
                                  />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* RIGHT COLUMN: LIVE MATCHES & QUICK STATISTICS */}
                  <div className="lg:col-span-5 space-y-6">
                    {/* LIVE MATCHES */}
                    <section
                      className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden"
                      aria-labelledby="heading-org-live-matches"
                    >
                      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
                        <div className="flex items-center gap-2">
                          <Swords className="h-4 w-4 text-orange-400 shrink-0" />
                          <h2 id="heading-org-live-matches" className="text-sm font-bold text-slate-100">
                            Live Matches
                          </h2>
                        </div>
                        <span className="text-xs text-slate-400 tabular-nums">
                          {liveMatches.length} active
                        </span>
                      </div>

                      {liveMatches.length === 0 ? (
                        <div className="px-5 py-8 text-center space-y-1.5">
                          <p className="text-xs font-semibold text-slate-300">No active matches right now</p>
                          <p className="text-xs text-slate-400 leading-relaxed">
                            Ongoing matches from live tournaments will appear here for quick scoring.
                          </p>
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-800/80">
                          {liveMatches.slice(0, 6).map(({ match, roundName, tournament }) => {
                            const isLive = match.status === MatchStatus.LIVE;
                            const matchStateLabel = isLive
                              ? "Live"
                              : match.status === MatchStatus.READY
                                ? "Ready"
                                : "Scheduled";

                            return (
                              <div
                                key={`${tournament.id}-${match.matchId || match.id}`}
                                className="px-5 py-3.5 hover:bg-slate-850/40 transition-colors space-y-2.5"
                              >
                                <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                                  <div className="min-w-0 truncate">
                                    <span className={isLive ? "text-emerald-400 font-semibold" : "text-orange-400 font-medium"}>
                                      {matchStateLabel}
                                    </span>
                                    <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span>
                                    <span>{tournament.name}</span>
                                    <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span>
                                    <span>{roundName}</span>
                                  </div>
                                </div>

                                <div className="flex items-center justify-between gap-3">
                                  <div className="min-w-0 flex-1">
                                    <p className="text-sm font-semibold text-slate-100 truncate">
                                      {match.playerAName} vs {match.playerBName}
                                    </p>
                                  </div>
                                  <span className="font-mono text-sm font-bold text-slate-100 tabular-nums shrink-0">
                                    {match.scoreA ?? 0} - {match.scoreB ?? 0}
                                  </span>
                                </div>

                                <div className="flex items-center justify-end gap-2 pt-0.5">
                                  <button
                                    type="button"
                                    onClick={() => onSelectTournament(tournament)}
                                    className="px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    <span>Open Tournament</span>
                                    <ChevronRight className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedMatch(match);
                                      setSelectedTournamentId(tournament.id);
                                    }}
                                    className="min-h-[34px] px-3 py-1 bg-slate-850 hover:bg-slate-800 border border-slate-750 text-xs font-semibold text-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    Manage Match
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>

                    {/* QUICK STATISTICS */}
                    <section
                      className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden"
                      aria-labelledby="heading-org-quick-stats"
                    >
                      <div className="px-5 py-4 border-b border-slate-800">
                        <h2 id="heading-org-quick-stats" className="text-sm font-bold text-slate-100">
                          Quick Statistics
                        </h2>
                      </div>

                      <div className="grid grid-cols-2 divide-x divide-y divide-slate-800/80">
                        <div className="p-4">
                          <span className="text-xs text-slate-400 block">Active Tournaments</span>
                          <span className="text-xl font-bold text-slate-100 tabular-nums mt-1 block">
                            {stats.active}
                          </span>
                        </div>
                        <div className="p-4">
                          <span className="text-xs text-slate-400 block">Live Matches</span>
                          <span className="text-xl font-bold text-orange-400 tabular-nums mt-1 block">
                            {liveMatches.length}
                          </span>
                        </div>
                        <div className="p-4">
                          <span className="text-xs text-slate-400 block">Total Entries</span>
                          <span className="text-xl font-bold text-slate-100 tabular-nums mt-1 block">
                            {stats.totalParticipants}
                          </span>
                        </div>
                        <div className="p-4">
                          <span className="text-xs text-slate-400 block">Completed</span>
                          <span className="text-xl font-bold text-emerald-400 tabular-nums mt-1 block">
                            {stats.completed}
                          </span>
                        </div>
                      </div>
                    </section>
                  </div>
                </div>
              </>
            ) : (
              /* EMPTY STATE: FIRST TOURNAMENT GUIDANCE */
              <section
                className="max-w-2xl mx-auto border border-slate-800 bg-slate-900 p-6 sm:p-8 rounded-2xl space-y-6 text-left"
                id="first-tournament-guidance-card"
              >
                <div className="flex items-start gap-4">
                  <div className="h-11 w-11 rounded-xl bg-slate-850 border border-slate-800 text-orange-400 flex items-center justify-center shrink-0">
                    <Trophy className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-100">Create Your First Tournament</h2>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      Set up brackets, manage registrations, and track live match scores in three straightforward steps.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-slate-800">
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-slate-200">1. Configure Event</p>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Pick a sport or game, choose a bracket format, and set your entry rules.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs font-bold text-slate-200">2. Manage Entries</p>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Accept registrations, approve teams or players, and seed the draw.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs font-bold text-slate-200">3. Run Matches</p>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Generate fixtures, record live results, and publish final standings.
                    </p>
                  </div>
                </div>

                {isOrganizer && (
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setShowCreateForm(true)}
                      className="min-h-[40px] px-5 py-2 bg-orange-700 hover:bg-orange-800 text-xs font-bold text-white rounded-xl transition-colors cursor-pointer"
                      id="btn-create-tourney-empty"
                    >
                      Start First Tournament
                    </button>
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </div>

      {/* Reusable Confirmation Modal */}
      <ConfirmationModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        description={confirmModal.description}
        confirmText={confirmModal.confirmText}
        cancelText="Cancel"
        onConfirm={confirmModal.onConfirm}
        onCancel={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
        isDestructive={confirmModal.isDestructive}
      />

      {/* Match Details & Score Entry Modal for Live Match Feeds */}
      {selectedMatch && selectedTournamentId && (() => {
        const tourney = tournaments.find(t => t.id === selectedTournamentId || (t.slug && t.slug === selectedTournamentId));
        if (!tourney) return null;

        const allRoundsList: Round[] = [];
        if (tourney.rounds) allRoundsList.push(...tourney.rounds);
        if (tourney.groups) {
          tourney.groups.forEach(g => {
            if (g.rounds) allRoundsList.push(...g.rounds);
          });
        }
        if (tourney.playoffRounds) allRoundsList.push(...tourney.playoffRounds);
        
        const freshMatch = allRoundsList.flatMap(r => r.matches).find(m => m.id === selectedMatch.id) || selectedMatch;
        const canonical = resolveGameRules(tourney.game);
        const scoreRule = tourney.scoreRule || canonical.scoreRule;
        const isPlayable = isMatchPlayable(freshMatch, tourney);
        const lockedReason = getMatchLockedReason(freshMatch, tourney);

        const activeStage = tourney?.stages?.find(s => s.id === tourney?.currentStageId);
        const actualFormat = (tourney?.format === TournamentFormat.MULTI_STAGE && activeStage) ? activeStage.format : tourney?.format;

        return (
          <MatchDetailsModal
            match={freshMatch}
            tournament={tourney}
            scoreRule={scoreRule}
            onClose={() => {
              setSelectedMatch(null);
              setSelectedTournamentId(null);
            }}
            onSubmit={(scoreA, scoreB, notes, winnerAOrB, screenshot, screenshots, structuredResult) => {
              handleMatchSubmitInDashboard(freshMatch, tourney, scoreA, scoreB, notes, winnerAOrB, screenshot, screenshots, structuredResult);
            }}
            onReset={() => {
              handleMatchResetInDashboard(freshMatch, tourney);
            }}
            isOrganizer={hasTournamentOrganizerAccess(currentUser, tourney)}
            canEdit={true}
            currentUser={currentUser}
            isPlayable={isPlayable}
            lockedReason={lockedReason}
            disputes={tourney.disputes || []}
            participants={tourney.participants || []}
            isTeam={tourney.tournamentType === "TEAM" || tourney.type === "Team"}
            tournamentFormat={actualFormat}
            game={tourney?.game}
            tournamentId={tourney?.id}
            onRefreshTournament={async () => {
              if (tourney?.id && isBackendTournament(tourney, currentUser)) {
                const refreshed = await tournamentService.getTournament(tourney.id);
                if (refreshed) {
                  onUpdateTournament(refreshed);
                }
              }
            }}
            onResolveDispute={(matchId) => {
              const updated = {
                ...tourney,
                disputes: (tourney.disputes || []).filter(d => d.matchId !== matchId)
              };
              onSystemLog(`Admin resolved match dispute for Match ID ${matchId}`);
              onUpdateTournament(updated);
            }}
          />
        );
      })()}
    </div>
  );
};
