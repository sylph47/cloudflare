/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { SmartNumberInput } from "./SmartNumberInput";
import { Tournament, Match, MatchStatus, Round, TournamentFormat, MatchScreenshot, TournamentStatus } from "../types";
import { TournamentEngineFactory } from "../utils/tournamentEngine";
import { Search, Filter, Play, Award, RotateCcw, ShieldAlert, User, FileText, CheckCircle, Save, X, Edit, Trophy, Calendar, Clock, Sparkles, Plus, Trash2, Check, RefreshCw, Settings } from "lucide-react";
import { matchService } from "../services/api/match.service";
import { tournamentService } from "../services/api/tournament.service";
import { isOnlineOrEsportsTournament, getAvailableTournamentResources } from "../utils/tournamentResourceRules";
import { isBackendTournament } from "../demo/showcaseManager";

interface MatchAdminSectionProps {
  tournament: Tournament;
  onUpdateTournament: (updated: Tournament) => void;
  onMatchClick: (match: Match) => void;
  onSystemLog: (text: string) => void;
  verifyPermission: (action?: 'edit' | 'generate' | 'report' | 'undo' | 'approve' | 'teams' | 'delete' | 'staff' | 'quick') => boolean;
}

export function emitOperationalMatchLog(
  tournamentStatus: TournamentStatus | string | undefined,
  onSystemLog: (text: string) => void,
  message: string
): boolean {
  if (tournamentStatus !== TournamentStatus.LIVE) {
    return false;
  }
  onSystemLog(message);
  return true;
}

export const MatchAdminSection: React.FC<MatchAdminSectionProps> = ({
  tournament,
  onUpdateTournament,
  onMatchClick,
  onSystemLog,
  verifyPermission
}) => {
  const isOnline = isOnlineOrEsportsTournament(tournament);
  const availableResources = getAvailableTournamentResources(tournament);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [roundFilter, setRoundFilter] = React.useState<string>("all");
  const [sortBy, setSortBy] = React.useState<"index" | "round" | "status">("round");

  // Inline action editing state
  const [editingRefereeMatchId, setEditingRefereeMatchId] = React.useState<string | null>(null);
  const [refereeValue, setRefereeValue] = React.useState("");

  const [editingNotesMatchId, setEditingNotesMatchId] = React.useState<string | null>(null);
  const [notesValue, setNotesValue] = React.useState("");

  const [editingScoreMatchId, setEditingScoreMatchId] = React.useState<string | null>(null);
  const [scoreAValue, setScoreAValue] = React.useState<number>(0);
  const [scoreBValue, setScoreBValue] = React.useState<number>(0);

  // Scheduling and Resource states
  const [selectedMatchIds, setSelectedMatchIds] = React.useState<Set<string>>(new Set());
  const [activeAdminTab, setActiveAdminTab] = React.useState<"controls" | "smart" | "resources">("controls");

  React.useEffect(() => {
    if (isOnline && activeAdminTab === "resources") {
      setActiveAdminTab("controls");
    }
  }, [isOnline, activeAdminTab]);
  const [newResourceName, setNewResourceName] = React.useState("");
  const [startDate, setStartDate] = React.useState(tournament.schedulingSettings?.startDate || tournament.startDate || new Date().toISOString().split("T")[0]);
  const [startTime, setStartTime] = React.useState(tournament.schedulingSettings?.startTime || "09:00");
  const [endTime, setEndTime] = React.useState(tournament.schedulingSettings?.endTime || "17:00");
  const [matchDuration, setMatchDuration] = React.useState(tournament.schedulingSettings?.matchDuration || 45);
  const [bufferTime, setBufferTime] = React.useState(tournament.schedulingSettings?.bufferTime || 15);

  const [editingDelayMatchId, setEditingDelayMatchId] = React.useState<string | null>(null);
  const [delayReasonValue, setDelayReasonValue] = React.useState("");

  const [editingScheduleMatchId, setEditingScheduleMatchId] = React.useState<string | null>(null);
  const [manualDate, setManualDate] = React.useState("");
  const [manualTime, setManualTime] = React.useState("");
  const [manualResource, setManualResource] = React.useState("");
  const [groupFilter, setGroupFilter] = React.useState<string>("all");

  // Gather all matches
  const allMatches = React.useMemo(() => {
    const list: Match[] = [];
    const seenMatchIds = new Set<string>();

    const addMatch = (m: Match) => {
      if (!m) return;
      const key = m.id || m.matchId || `r${m.roundNumber}-m${m.matchNumber || m.matchIndex}`;
      if (!seenMatchIds.has(key)) {
        seenMatchIds.add(key);
        list.push(m);
      }
    };

    if (tournament.rounds) {
      tournament.rounds.forEach(r => (r.matches || []).forEach(addMatch));
    }
    if (tournament.stages) {
      tournament.stages.forEach(st => {
        if (st.rounds) {
          st.rounds.forEach(r => (r.matches || []).forEach(addMatch));
        }
        if (st.groups) {
          st.groups.forEach(g => {
            if (g.rounds) {
              g.rounds.forEach(r => (r.matches || []).forEach(m => {
                addMatch({
                  ...m,
                  groupId: m.groupId || g.id,
                  groupName: m.groupName || g.name,
                  roundName: m.roundName && m.roundName.includes(g.name) ? m.roundName : (g.name ? `${g.name} - Round ${r.roundNumber || m.roundNumber || 1}` : (m.roundName || `Round ${r.roundNumber || m.roundNumber || 1}`))
                });
              }));
            }
          });
        }
      });
    }
    if (tournament.playoffRounds) {
      tournament.playoffRounds.forEach(r => (r.matches || []).forEach(addMatch));
    }
    if (tournament.groups) {
      tournament.groups.forEach(g => {
        if (g.rounds) {
          g.rounds.forEach(r => (r.matches || []).forEach(m => {
            addMatch({
              ...m,
              groupId: m.groupId || g.id,
              groupName: m.groupName || g.name,
              roundName: m.roundName && m.roundName.includes(g.name) ? m.roundName : (g.name ? `${g.name} - Round ${r.roundNumber || m.roundNumber || 1}` : (m.roundName || `Round ${r.roundNumber || m.roundNumber || 1}`))
            });
          }));
        }
      });
    }
    return list;
  }, [tournament]);

  const availableGroups = React.useMemo(() => {
    const list: { id: string; name: string }[] = [];
    const seen = new Set<string>();
    const addGrp = (g: { id: string; name: string }) => {
      if (!g || !g.id || seen.has(g.id)) return;
      seen.add(g.id);
      list.push({ id: g.id, name: g.name });
    };

    if (tournament.groups) {
      tournament.groups.forEach(addGrp);
    }
    if (tournament.stages) {
      tournament.stages.forEach(st => {
        if (st.groups) st.groups.forEach(addGrp);
      });
    }
    return list;
  }, [tournament]);

  // Unique round names
  const roundNames = React.useMemo(() => {
    const roundsSet = new Set<string>();
    allMatches.forEach(m => {
      if (m.roundName) roundsSet.add(m.roundName);
    });
    return Array.from(roundsSet);
  }, [allMatches]);

  // Handle Score Reporting via standard engine rules
  const applyMatchSubmission = (
    matchId: string,
    scoreA: number,
    scoreB: number,
    winnerAOrB: 'A' | 'B',
    additionalFields: Partial<Match>,
    options?: { skipSystemLog?: boolean }
  ): boolean => {
    if (!verifyPermission('report')) return false;

    const actualTournamentStatus = tournament.status;
    let updatedTournament = { ...tournament };
    
    if (tournament.format === TournamentFormat.SWISS) {
      const swissEngine = TournamentEngineFactory.getEngine(TournamentFormat.SWISS);
      const result = swissEngine.reportMatch(tournament, matchId, scoreA, scoreB);
      let updatedStatus = tournament.status;
      if (updatedStatus === TournamentStatus.SETUP) updatedStatus = TournamentStatus.LIVE;
      if (swissEngine.isTournamentComplete({ ...tournament, rounds: result.rounds, championId: result.championId })) {
        updatedStatus = TournamentStatus.COMPLETED;
      }
      updatedTournament = {
        ...tournament,
        status: updatedStatus,
        rounds: result.rounds,
        championId: result.championId || tournament.championId,
        runnerUpId: result.runnerUpId || tournament.runnerUpId
      };
    } else if (tournament.format === TournamentFormat.MULTI_STAGE) {
      const multiStageEngine = TournamentEngineFactory.getEngine(TournamentFormat.MULTI_STAGE);
      const result = multiStageEngine.reportMatch(tournament, matchId, scoreA, scoreB);
      let updatedStatus = tournament.status;
      if (updatedStatus === TournamentStatus.SETUP) updatedStatus = TournamentStatus.LIVE;
      if (multiStageEngine.isTournamentComplete({ ...tournament, stages: result.stages })) {
        updatedStatus = TournamentStatus.COMPLETED;
      }
      updatedTournament = {
        ...tournament,
        status: updatedStatus,
        stages: result.stages || tournament.stages,
        currentStageId: result.currentStageId || tournament.currentStageId,
        rounds: result.rounds || [],
        groups: result.groups,
        playoffRounds: result.playoffRounds,
        championId: result.championId || tournament.championId,
        runnerUpId: result.runnerUpId || tournament.runnerUpId,
        placements: result.placements || tournament.placements,
        participantPlacements: result.participantPlacements || tournament.participantPlacements
      };
    } else {
      const engine = TournamentEngineFactory.getEngine(tournament.format);
      const result = engine.reportMatch(tournament, matchId, scoreA, scoreB);
      let updatedStatus = tournament.status;
      if (updatedStatus === TournamentStatus.SETUP) updatedStatus = TournamentStatus.LIVE;
      if (engine.isTournamentComplete({ ...tournament, rounds: result.rounds, groups: result.groups, playoffRounds: result.playoffRounds })) {
        updatedStatus = TournamentStatus.COMPLETED;
      }
      updatedTournament = {
        ...tournament,
        status: updatedStatus,
        rounds: result.rounds,
        groups: result.groups,
        playoffRounds: result.playoffRounds,
        championId: result.championId || tournament.championId,
        runnerUpId: result.runnerUpId || tournament.runnerUpId
      };
    }

    const mergeAdditionalFields = (matches: Match[]): Match[] => {
      return matches.map(m => {
        if (m.id === matchId) {
          return {
            ...m,
            scoreA,
            scoreB,
            winnerAOrB,
            status: MatchStatus.COMPLETED,
            winnerId: winnerAOrB === 'A' ? m.playerAId : m.playerBId,
            ...additionalFields
          };
        }
        return m;
      });
    };

    if (updatedTournament.rounds) {
      updatedTournament.rounds = updatedTournament.rounds.map(r => ({
        ...r,
        matches: mergeAdditionalFields(r.matches)
      }));
    }
    if (updatedTournament.groups) {
      updatedTournament.groups = updatedTournament.groups.map(g => ({
        ...g,
        rounds: g.rounds?.map(r => ({
          ...r,
          matches: mergeAdditionalFields(r.matches)
        }))
      }));
    }
    if (updatedTournament.playoffRounds) {
      updatedTournament.playoffRounds = updatedTournament.playoffRounds.map(r => ({
        ...r,
        matches: mergeAdditionalFields(r.matches)
      }));
    }

    onUpdateTournament(updatedTournament);
    if (!options?.skipSystemLog) {
      emitOperationalMatchLog(
        actualTournamentStatus,
        onSystemLog,
        `Match admin updated match "${matchId}": Score [${scoreA} - ${scoreB}]`
      );
    }
    return true;
  };

  // Handle Match Reset
  const handleResetMatch = (matchId: string) => {
    if (!verifyPermission('undo')) return;

    if (!window.confirm("Are you sure you want to reset this match and clear all downstream advancements? This action cannot be undone.")) {
      return;
    }

    const canLogOperationalReset =
      tournament.status === TournamentStatus.LIVE ||
      tournament.status === TournamentStatus.COMPLETED;

    const isBackendTourney = isBackendTournament(tournament);
    if (isBackendTourney) {
      matchService.resetMatch(matchId).then(async () => {
        const refreshed = await tournamentService.getTournament(tournament.id);
        if (refreshed) {
          onUpdateTournament(refreshed);
          if (canLogOperationalReset) {
            onSystemLog(`[MATCH SYNC] Match "${matchId}" has been reset on server.`);
          }
        }
      }).catch((err: any) => {
        console.error("[MatchAdminSection] Backend match reset failed:", err);
        alert(`Failed to reset match result on server: ${err?.message || "Please check backend status and permissions."}`);
        if (canLogOperationalReset) {
          onSystemLog(`[ERROR] Backend match reset failed for Match ${matchId}: ${err?.message}`);
        }
      });
      return;
    }

    // Locate and reset the selected match
    const updatedRounds = tournament.rounds ? tournament.rounds.map(r => {
      const updatedMatches = r.matches.map(m => {
        if (m.id === matchId) {
          return {
            ...m,
            scoreA: undefined,
            scoreB: undefined,
            notes: "",
            screenshot: undefined,
            winnerAOrB: undefined,
            status: MatchStatus.SCHEDULED,
            winnerId: undefined,
            isWalkover: undefined,
            isForfeit: undefined
          };
        }
        return m;
      });
      return { ...r, matches: updatedMatches };
    }) : [];

    const updatedGroups = tournament.groups ? tournament.groups.map(g => {
      const updatedRoundsInGroup = g.rounds ? g.rounds.map(r => {
        const updatedMatches = r.matches.map(m => {
          if (m.id === matchId) {
            return {
              ...m,
              scoreA: undefined,
              scoreB: undefined,
              notes: "",
              screenshot: undefined,
              winnerAOrB: undefined,
              status: MatchStatus.SCHEDULED,
              winnerId: undefined,
              isWalkover: undefined,
              isForfeit: undefined
            };
          }
          return m;
        });
        return { ...r, matches: updatedMatches };
      }) : [];
      return { ...g, rounds: updatedRoundsInGroup };
    }) : undefined;

    const updatedPlayoffRounds = tournament.playoffRounds ? tournament.playoffRounds.map(r => {
      const updatedMatches = r.matches.map(m => {
        if (m.id === matchId) {
          return {
            ...m,
            scoreA: undefined,
            scoreB: undefined,
            notes: "",
            screenshot: undefined,
            winnerAOrB: undefined,
            status: MatchStatus.SCHEDULED,
            winnerId: undefined,
            isWalkover: undefined,
            isForfeit: undefined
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

    // Reset all derived slots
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
        m.isWalkover = undefined;
        m.isForfeit = undefined;
      }
    });

    const updated: Tournament = {
      ...tournament,
      status: tournament.status === TournamentStatus.COMPLETED ? TournamentStatus.LIVE : tournament.status,
      championId: undefined,
      runnerUpId: undefined,
      rounds: updatedRounds,
      groups: updatedGroups,
      playoffRounds: updatedPlayoffRounds
    };

    onUpdateTournament(updated);
    if (canLogOperationalReset) {
      onSystemLog(`Match "${matchId}" has been reset to scheduled state.`);
    }
  };

  // Mark Walkover
  const handleMarkWalkover = (matchId: string, winner: 'A' | 'B') => {
    const match = allMatches.find(m => m.id === matchId);
    if (!match) return;

    if (!match.playerAId || !match.playerBId) {
      alert("Both players must be populated to report a walkover.");
      return;
    }

    const scoreA = winner === 'A' ? 1 : 0;
    const scoreB = winner === 'B' ? 1 : 0;
    const winnerName = winner === 'A' ? (match.playerAName || 'A') : (match.playerBName || 'B');

    const submitted = applyMatchSubmission(
      matchId,
      scoreA,
      scoreB,
      winner,
      {
        isWalkover: true,
        isForfeit: false,
        notes: `Walkover declared for ${winner === 'A' ? match.playerAName : match.playerBName}.`
      },
      { skipSystemLog: true }
    );
    if (submitted) {
      emitOperationalMatchLog(
        tournament.status,
        onSystemLog,
        `Marked walkover for match ${matchId}: Winner ${winnerName} (${winner})`
      );
    }
  };

  // Mark Forfeit
  const handleMarkForfeit = (matchId: string, forfeiter: 'A' | 'B') => {
    const match = allMatches.find(m => m.id === matchId);
    if (!match) return;

    if (!match.playerAId || !match.playerBId) {
      alert("Both players must be populated to report a forfeit.");
      return;
    }

    const winner = forfeiter === 'A' ? 'B' : 'A';
    const scoreA = forfeiter === 'A' ? 0 : 1;
    const scoreB = forfeiter === 'B' ? 0 : 1;
    const forfeiterName = forfeiter === 'A' ? (match.playerAName || 'A') : (match.playerBName || 'B');

    const submitted = applyMatchSubmission(
      matchId,
      scoreA,
      scoreB,
      winner,
      {
        isForfeit: true,
        isWalkover: false,
        notes: `${forfeiter === 'A' ? match.playerAName : match.playerBName} forfeited the match.`
      },
      { skipSystemLog: true }
    );
    if (submitted) {
      emitOperationalMatchLog(
        tournament.status,
        onSystemLog,
        `Marked forfeit for match ${matchId}: Forfeiter ${forfeiterName} (${forfeiter})`
      );
    }
  };

  // Update Referee assignment
  const handleSaveReferee = (matchId: string) => {
    if (!verifyPermission('edit')) return;

    const updatedRounds = tournament.rounds ? tournament.rounds.map(r => ({
      ...r,
      matches: r.matches.map(m => m.id === matchId ? { ...m, referee: refereeValue } : m)
    })) : [];

    const updatedGroups = tournament.groups ? tournament.groups.map(g => ({
      ...g,
      rounds: g.rounds?.map(r => ({
        ...r,
        matches: r.matches.map(m => m.id === matchId ? { ...m, referee: refereeValue } : m)
      }))
    })) : undefined;

    const updatedPlayoffRounds = tournament.playoffRounds ? tournament.playoffRounds.map(r => ({
      ...r,
      matches: r.matches.map(m => m.id === matchId ? { ...m, referee: refereeValue } : m)
    })) : undefined;

    const updated: Tournament = {
      ...tournament,
      rounds: updatedRounds,
      groups: updatedGroups,
      playoffRounds: updatedPlayoffRounds
    };

    onUpdateTournament(updated);
    setEditingRefereeMatchId(null);
    onSystemLog(`Assigned referee "${refereeValue}" to match "${matchId}".`);
  };

  // Update Internal Notes
  const handleSaveInternalNotes = (matchId: string) => {
    if (!verifyPermission('edit')) return;

    const updatedRounds = tournament.rounds ? tournament.rounds.map(r => ({
      ...r,
      matches: r.matches.map(m => m.id === matchId ? { ...m, internalNotes: notesValue } : m)
    })) : [];

    const updatedGroups = tournament.groups ? tournament.groups.map(g => ({
      ...g,
      rounds: g.rounds?.map(r => ({
        ...r,
        matches: r.matches.map(m => m.id === matchId ? { ...m, internalNotes: notesValue } : m)
      }))
    })) : undefined;

    const updatedPlayoffRounds = tournament.playoffRounds ? tournament.playoffRounds.map(r => ({
      ...r,
      matches: r.matches.map(m => m.id === matchId ? { ...m, internalNotes: notesValue } : m)
    })) : undefined;

    const updated: Tournament = {
      ...tournament,
      rounds: updatedRounds,
      groups: updatedGroups,
      playoffRounds: updatedPlayoffRounds
    };

    onUpdateTournament(updated);
    setEditingNotesMatchId(null);
    onSystemLog(`Updated internal notes for match "${matchId}": "${notesValue}".`);
  };

  // Quick Direct Score Editing
  const handleSaveDirectScore = (matchId: string) => {
    const match = allMatches.find(m => m.id === matchId);
    if (!match) return;

    const winner = scoreAValue > scoreBValue ? 'A' : 'B';
    applyMatchSubmission(matchId, scoreAValue, scoreBValue, winner, {});
    setEditingScoreMatchId(null);
  };

  // Helper function to update multiple matches in the tournament structure
  const updateMatchesInTournament = (t: Tournament, updatedMatches: Match[]): Tournament => {
    const matchMap = new Map(updatedMatches.map(m => [m.id, m]));
    const mapMatches = (matches: Match[]) => 
      matches.map(m => matchMap.has(m.id) ? matchMap.get(m.id)! : m);

    const updatedRounds = t.rounds ? t.rounds.map(r => ({
      ...r,
      matches: mapMatches(r.matches)
    })) : [];

    const updatedGroups = t.groups ? t.groups.map(g => ({
      ...g,
      rounds: g.rounds?.map(r => ({
        ...r,
        matches: mapMatches(r.matches)
      }))
    })) : undefined;

    const updatedPlayoffRounds = t.playoffRounds ? t.playoffRounds.map(r => ({
      ...r,
      matches: mapMatches(r.matches)
    })) : undefined;

    return {
      ...t,
      rounds: updatedRounds,
      groups: updatedGroups,
      playoffRounds: updatedPlayoffRounds
    };
  };

  // Organizer match controls
  const handleStartSingleMatch = (matchId: string) => {
    if (!verifyPermission('edit')) return;
    const match = allMatches.find(m => m.id === matchId);
    if (!match) return;

    const updatedMatches = allMatches.map(m => {
      if (m.id === matchId) {
        return { ...m, status: MatchStatus.LIVE };
      }
      return m;
    });

    const updated = updateMatchesInTournament(tournament, updatedMatches);
    onUpdateTournament(updated);
    emitOperationalMatchLog(
      tournament.status,
      onSystemLog,
      `Started single match "${matchId}". Status changed to LIVE.`
    );
  };

  const handleStartSelectedMatches = () => {
    if (!verifyPermission('edit')) return;
    if (selectedMatchIds.size === 0) {
      alert("Please select some matches first.");
      return;
    }

    const updatedMatches = allMatches.map(m => {
      if (selectedMatchIds.has(m.id)) {
        if (m.status === MatchStatus.READY || m.status === MatchStatus.SCHEDULED) {
          return { ...m, status: MatchStatus.LIVE };
        }
      }
      return m;
    });

    const updated = updateMatchesInTournament(tournament, updatedMatches);
    onUpdateTournament(updated);
    setSelectedMatchIds(new Set());
    emitOperationalMatchLog(
      tournament.status,
      onSystemLog,
      `Started selected matches. Status of selected ready/scheduled matches changed to LIVE.`
    );
  };

  const handleStartEntireRound = (roundName: string) => {
    if (!verifyPermission('edit')) return;
    if (!roundName || roundName === 'all') {
      alert("Please select a valid round filter first.");
      return;
    }

    const updatedMatches = allMatches.map(m => {
      if (m.roundName === roundName) {
        if (m.status === MatchStatus.READY || m.status === MatchStatus.SCHEDULED) {
          return { ...m, status: MatchStatus.LIVE };
        }
      }
      return m;
    });

    const updated = updateMatchesInTournament(tournament, updatedMatches);
    onUpdateTournament(updated);
    emitOperationalMatchLog(
      tournament.status,
      onSystemLog,
      `Started entire round "${roundName}". Status of ready/scheduled matches in this round changed to LIVE.`
    );
  };

  // Resource Management
  const handleAddResource = () => {
    if (!verifyPermission('edit')) return;
    if (isOnline) {
      onSystemLog("Physical resource management is disabled for online tournaments.");
      return;
    }
    if (!newResourceName.trim()) return;
    const currentList = tournament.resources || ["Table 1", "Table 2", "Table 3"];
    if (currentList.includes(newResourceName.trim())) {
      alert("Resource name already exists.");
      return;
    }
    const updatedResources = [...currentList, newResourceName.trim()];
    onUpdateTournament({
      ...tournament,
      resources: updatedResources
    });
    setNewResourceName("");
    onSystemLog(`Added court/table resource "${newResourceName.trim()}"`);
  };

  const handleRemoveResource = (name: string) => {
    if (!verifyPermission('edit')) return;
    if (isOnline) return;
    const currentList = tournament.resources || ["Table 1", "Table 2", "Table 3"];
    const updatedResources = currentList.filter(r => r !== name);
    onUpdateTournament({
      ...tournament,
      resources: updatedResources
    });
    onSystemLog(`Removed court/table resource "${name}"`);
  };

  // Delay/Manual Schedule handling
  const handleDelayMatchToggle = (matchId: string, isDelayed: boolean, reason: string) => {
    if (!verifyPermission('edit')) return;
    const updatedMatches = allMatches.map(m => {
      if (m.id === matchId) {
        return {
          ...m,
          isDelayed,
          delayReason: isDelayed ? reason : undefined
        };
      }
      return m;
    });
    const updated = updateMatchesInTournament(tournament, updatedMatches);
    onUpdateTournament(updated);
    setEditingDelayMatchId(null);
    setDelayReasonValue("");
    onSystemLog(`Updated delay status for match "${matchId}": Delayed=${isDelayed}, Reason="${reason}".`);
  };

  const handleManualScheduleSave = (matchId: string, d: string, t: string, r: string) => {
    if (!verifyPermission('edit')) return;
    const effectiveResource = isOnline ? undefined : (r || undefined);
    const updatedMatches = allMatches.map(m => {
      if (m.id === matchId) {
        const sched: Partial<Match> = {
          date: d || m.date,
          time: t || undefined,
          resource: effectiveResource
        };
        // Update status from READY -> SCHEDULED if we are scheduling it
        if (m.status === MatchStatus.READY && (t || effectiveResource)) {
          sched.status = MatchStatus.SCHEDULED;
        }
        return {
          ...m,
          ...sched
        };
      }
      return m;
    });
    const updated = updateMatchesInTournament(tournament, updatedMatches);
    onUpdateTournament(updated);
    setEditingScheduleMatchId(null);

    if (isBackendTournament(tournament)) {
      // Persist to backend database so schedule survives page refresh
      matchService.updateMatch(matchId, {
        date: d,
        time: t,
        resource: effectiveResource,
        scheduledTime: d && t ? `${d}T${t}:00` : undefined,
        scheduledDate: d,
        scheduledStart: d && t ? `${d}T${t}:00` : undefined
      } as any).catch(err => {
        console.warn("[MatchAdminSection] manual schedule backend save notice:", err?.message);
      });
      tournamentService.updateTournament(tournament.id, updated).catch(err => {
        console.warn("[MatchAdminSection] updateTournament notice:", err?.message);
      });
    }

    onSystemLog(
      isOnline
        ? `Manually scheduled match "${matchId}" on ${d} at ${t}.`
        : `Manually scheduled match "${matchId}" on ${d} at ${t} (${effectiveResource || "No resource"}).`
    );
  };

  // Smart Scheduling algorithm
  const handleGenerateSmartSchedule = (remainingOnly: boolean) => {
    if (!verifyPermission('edit')) return;

    // 1. Gather matches to schedule
    let matchesToSchedule = [...allMatches];
    if (remainingOnly) {
      // Only non-completed and non-live matches
      matchesToSchedule = matchesToSchedule.filter(m => m.status !== MatchStatus.COMPLETED && m.status !== MatchStatus.LIVE);
    } else {
      // Schedule all non-completed matches
      matchesToSchedule = matchesToSchedule.filter(m => m.status !== MatchStatus.COMPLETED);
    }

    if (matchesToSchedule.length === 0) {
      alert("No matches available to schedule.");
      return;
    }

    // 2. Sort matches: roundNumber ascending, then bracketType (winners first), then index
    matchesToSchedule.sort((a, b) => {
      if (a.roundNumber !== b.roundNumber) {
        return a.roundNumber - b.roundNumber;
      }
      if (a.bracketType !== b.bracketType) {
        if (a.bracketType === 'winners') return -1;
        if (b.bracketType === 'winners') return 1;
      }
      return (a.matchNumber || 0) - (b.matchNumber || 0);
    });

    // 3. Setup resources
    const resourceList = isOnline ? [] : (tournament.resources || ["Table 1", "Table 2", "Table 3"]);
    
    // Parse time helpers
    const parseTimeToMinutes = (timeStr: string): number => {
      if (!timeStr || typeof timeStr !== "string") return 0;
      const [h, m] = timeStr.split(":").map(Number);
      return (h || 0) * 60 + (m || 0);
    };

    const formatMinutesToTime = (totalMin: number): string => {
      const h = Math.floor(totalMin / 60) % 24;
      const m = Math.floor(totalMin % 60);
      return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    };

    const startMinutes = parseTimeToMinutes(startTime);
    const endMinutes = parseTimeToMinutes(endTime);
    const dailyWindow = endMinutes - startMinutes;

    if (dailyWindow <= 0) {
      alert("Daily end time must be greater than start time.");
      return;
    }

    // Track state of each resource
    interface ResourceState {
      name: string;
      currentDate: Date;
      nextAvailableMinutes: number; // minutes from startMinutes
    }

    const schedulingLanes = isOnline ? ["Virtual Stream 1"] : resourceList;

    const resourcesState: ResourceState[] = schedulingLanes.map(resName => {
      const baseDate = new Date(startDate + "T00:00:00");
      return {
        name: resName,
        currentDate: baseDate,
        nextAvailableMinutes: 0
      };
    });

    const formatDateString = (dateObj: Date): string => {
      return dateObj.toISOString().split("T")[0];
    };

    const updatedMatches = allMatches.map(m => {
      const targetToSched = matchesToSchedule.find(x => x.id === m.id);
      if (!targetToSched) return m;

      // Find resource that becomes free earliest
      let selectedResIndex = 0;
      let minAbsoluteMinutes = Infinity;

      resourcesState.forEach((res, index) => {
        const daysDiff = Math.floor((res.currentDate.getTime() - new Date(startDate + "T00:00:00").getTime()) / (1000 * 60 * 60 * 24));
        const absoluteMinutes = (daysDiff * 24 * 60) + startMinutes + res.nextAvailableMinutes;
        if (absoluteMinutes < minAbsoluteMinutes) {
          minAbsoluteMinutes = absoluteMinutes;
          selectedResIndex = index;
        }
      });

      const res = resourcesState[selectedResIndex];

      // Check if match fits in today's daily window
      if (startMinutes + res.nextAvailableMinutes + matchDuration > endMinutes) {
        // Move to start of next day
        res.currentDate.setDate(res.currentDate.getDate() + 1);
        res.nextAvailableMinutes = 0;
      }

      const matchStartTimeMin = startMinutes + res.nextAvailableMinutes;
      const matchTimeStr = formatMinutesToTime(matchStartTimeMin);
      const matchDateStr = formatDateString(res.currentDate);

      // Increment available time for resource
      res.nextAvailableMinutes += matchDuration + bufferTime;

      // Determine updated status
      let finalStatus = m.status;
      if (m.status === MatchStatus.READY) {
        finalStatus = MatchStatus.SCHEDULED;
      }

      return {
        ...m,
        date: matchDateStr,
        time: matchTimeStr,
        resource: isOnline ? undefined : res.name,
        status: finalStatus
      };
    });

    // Save configuration settings
    const updated = {
      ...updateMatchesInTournament(tournament, updatedMatches),
      schedulingSettings: {
        startDate,
        startTime,
        endTime,
        matchDuration,
        bufferTime
      }
    };

    onUpdateTournament(updated);

    if (isBackendTournament(tournament)) {
      // Persist matches to backend via scheduleBatch so they survive page refresh
      const batchPayload = updatedMatches
        .filter(m => m.date && m.time)
        .map(m => ({
          matchId: m.id,
          date: m.date,
          time: m.time,
          startTime: m.time,
          scheduledDate: m.date,
          scheduledTime: m.date && m.time ? `${m.date}T${m.time}:00` : undefined,
          scheduledStart: m.date && m.time ? `${m.date}T${m.time}:00` : undefined,
          resource: m.resource,
          venue: m.resource
        }));

      if (batchPayload.length > 0) {
        matchService.scheduleBatch(tournament.id, batchPayload).catch(err => {
          console.warn("[MatchAdminSection] smart schedule batch save notice:", err?.message);
        });
      }
      tournamentService.updateTournament(tournament.id, updated).catch(err => {
        console.warn("[MatchAdminSection] smart schedule tournament update notice:", err?.message);
      });
    }

    onSystemLog(
      isOnline
        ? `Generated smart schedule for ${matchesToSchedule.length} matches (Online).`
        : `Generated smart schedule for ${matchesToSchedule.length} matches across ${resourceList.length} resources.`
    );
  };

  // Filtering & Sorting calculations
  const filteredMatches = React.useMemo(() => {
    let list = [...allMatches];

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(m => 
        (m.playerAName && m.playerAName.toLowerCase().includes(q)) ||
        (m.playerBName && m.playerBName.toLowerCase().includes(q)) ||
        (m.referee && m.referee.toLowerCase().includes(q)) ||
        m.id.toLowerCase().includes(q)
      );
    }

    // Status filter
    if (statusFilter !== "all") {
      list = list.filter(m => m.status === statusFilter);
    }

    // Round filter
    if (roundFilter !== "all") {
      list = list.filter(m => m.roundName === roundFilter);
    }

    // Group filter
    if (groupFilter !== "all") {
      list = list.filter(m => m.groupId === groupFilter || m.groupName === groupFilter);
    }

    // Sorting
    if (sortBy === "round") {
      list.sort((a, b) => a.roundNumber - b.roundNumber || a.matchIndex - b.matchIndex);
    } else if (sortBy === "index") {
      list.sort((a, b) => a.matchIndex - b.matchIndex || a.roundNumber - b.roundNumber);
    } else if (sortBy === "status") {
      const order = { [MatchStatus.LIVE]: 0, [MatchStatus.SCHEDULED]: 1, [MatchStatus.COMPLETED]: 2, [MatchStatus.PENDING]: 3 };
      list.sort((a, b) => (order[a.status] ?? 4) - (order[b.status] ?? 4));
    }

    return list;
  }, [allMatches, searchQuery, statusFilter, roundFilter, groupFilter, sortBy]);


  return (
    <div className="space-y-6 animate-fadeIn" id="match-admin-center">
      {/* Organizer Scheduling & Resource Center */}
      <div className="border border-slate-800 bg-slate-950/20 p-5 rounded-2xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-800 pb-3 gap-3">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-blue-400" />
            <h3 className="text-sm font-bold text-slate-200">Organizer Scheduling & Resource Center</h3>
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {[
              { id: "controls", label: "Match Operations" },
              { id: "smart", label: "Smart Scheduling" },
              ...(!isOnline ? [{ id: "resources", label: "Resources" }] : [])
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveAdminTab(tab.id as any)}
                className={`px-3 py-1 text-xs font-mono font-medium rounded-lg transition ${
                  activeAdminTab === tab.id
                    ? "bg-blue-600/20 text-blue-400 border border-blue-500/30"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
                }`}
                type="button"
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {activeAdminTab === "controls" && (
          <div className="space-y-3 animate-fadeIn">
            <p className="text-xs text-slate-400">
              Manually start scheduled or ready matches. You can select matches using checkboxes in the table below and start them in bulk, or start an entire round.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleStartSelectedMatches}
                disabled={selectedMatchIds.size === 0}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 disabled:bg-slate-800 disabled:text-slate-400 text-xs font-bold rounded-lg transition flex items-center gap-1.5 text-white cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" />
                Start Selected Matches ({selectedMatchIds.size})
              </button>

              <div className="flex items-center gap-2 bg-slate-900 px-3 py-2 rounded-lg border border-slate-800">
                <span className="text-xs text-slate-400">Start Entire Round:</span>
                <select
                  onChange={(e) => {
                    if (e.target.value && e.target.value !== "all") {
                      if (window.confirm(`Are you sure you want to start all Ready/Scheduled matches in round "${e.target.value}"?`)) {
                        handleStartEntireRound(e.target.value);
                      }
                    }
                  }}
                  defaultValue="all"
                  className="bg-slate-950 text-slate-300 text-xs border border-slate-800 rounded px-2 py-1 focus:outline-none"
                >
                  <option value="all">Select round...</option>
                  {roundNames.map(name => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {activeAdminTab === "smart" && (
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 animate-fadeIn">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Daily Start Time</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Daily End Time</label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
              />
            </div>
             <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Est. Duration (min)</label>
              <SmartNumberInput
                min={1}
                value={matchDuration}
                onChange={(val) => setMatchDuration(val === "" ? 30 : val)}
                defaultValue={30}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Buffer Time (min)</label>
              <SmartNumberInput
                min={0}
                value={bufferTime}
                onChange={(val) => setBufferTime(val === "" ? 15 : val)}
                defaultValue={15}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="md:col-span-5 flex flex-wrap gap-2.5 pt-2 border-t border-slate-800/60">
              <button
                onClick={() => handleGenerateSmartSchedule(false)}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-xs font-bold rounded-lg transition flex items-center gap-1.5 text-white cursor-pointer"
                type="button"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Generate Smart Schedule (All Matches)
              </button>
              <button
                onClick={() => handleGenerateSmartSchedule(true)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 text-xs font-bold rounded-lg transition flex items-center gap-1.5 cursor-pointer"
                type="button"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Regenerate Schedule (Remaining Only)
              </button>
            </div>
          </div>
        )}

        {activeAdminTab === "resources" && !isOnline && (
          <div className="space-y-3 animate-fadeIn">
            <p className="text-xs text-slate-400">
              Define the physical locations or gaming slots (e.g. "Table 1", "Court A", "Station 1") where matches are played.
            </p>
            <div className="flex gap-2 max-w-md">
              <input
                type="text"
                placeholder="Add court, server or table name..."
                value={newResourceName}
                onChange={(e) => setNewResourceName(e.target.value)}
                className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-200 flex-1 focus:outline-none focus:border-blue-500"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddResource();
                }}
              />
              <button
                onClick={handleAddResource}
                className="px-3 bg-blue-700 hover:bg-blue-800 text-xs font-bold rounded-lg transition text-white cursor-pointer"
              >
                Add Resource
              </button>
            </div>

            <div className="flex flex-wrap gap-2 mt-2">
              {availableResources.map(res => (
                <div key={res} className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 text-slate-300 px-3 py-1.5 rounded-xl text-xs font-mono">
                  <span>{res}</span>
                  <button
                    onClick={() => handleRemoveResource(res)}
                    className="text-rose-400 hover:text-rose-300 transition ml-1 cursor-pointer"
                    title="Delete Resource"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="border border-slate-800 bg-slate-950/20 p-5 rounded-2xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-slate-200">Match Search & Filters</h3>
            <p className="text-[10px] text-slate-500 font-mono mt-0.5 uppercase tracking-wide">
              Filter matches by round, status, or search query
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-mono text-slate-500 font-bold uppercase">Sort By:</span>
            {["round", "status", "index"].map((mode) => (
              <button
                key={mode}
                onClick={() => setSortBy(mode as any)}
                className={`px-2.5 py-1 text-[10px] font-mono font-bold uppercase rounded border transition ${
                  sortBy === mode
                    ? "bg-blue-700 border-blue-600 text-white"
                    : "bg-slate-900 border-slate-850 text-slate-400 hover:text-white"
                }`}
                type="button"
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {/* Filters Panel */}
        <div className={`grid grid-cols-1 ${availableGroups.length > 0 ? "sm:grid-cols-4" : "sm:grid-cols-3"} gap-3`}>
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              placeholder="Search competitor, referee, ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500"
              id="match-admin-search-input"
            />
          </div>

          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="all">All Match Statuses</option>
              <option value={MatchStatus.LOCKED}>Locked</option>
              <option value={MatchStatus.READY}>Ready</option>
              <option value={MatchStatus.SCHEDULED}>Scheduled</option>
              <option value={MatchStatus.LIVE}>Live</option>
              <option value={MatchStatus.COMPLETED}>Completed</option>
            </select>
          </div>

          {availableGroups.length > 0 && (
            <div>
              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                <option value="all">All Groups / Pools</option>
                {availableGroups.map(g => (
                  <option key={g.id} value={g.name}>{g.name}</option>
                ))}
              </select>
            </div>
          )}

          <div>
            <select
              value={roundFilter}
              onChange={(e) => setRoundFilter(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="all">All Rounds</option>
              {roundNames.map(name => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Matches Table */}
      <div className="border border-slate-800 bg-slate-950/15 rounded-2xl overflow-hidden shadow-xl">
        {filteredMatches.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-xs">
            No matches matching the filter parameters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-sans whitespace-nowrap">
              <thead>
                <tr className="border-b border-slate-800 font-mono text-[10px] text-slate-500 uppercase">
                  <th className="py-3 px-4 w-10">
                    <input
                      type="checkbox"
                      checked={filteredMatches.length > 0 && filteredMatches.every(m => selectedMatchIds.has(m.id))}
                      onChange={(e) => {
                        const newSelected = new Set(selectedMatchIds);
                        if (e.target.checked) {
                          filteredMatches.forEach(m => {
                            if (m.status === MatchStatus.READY || m.status === MatchStatus.SCHEDULED) {
                              newSelected.add(m.id);
                            }
                          });
                        } else {
                          filteredMatches.forEach(m => newSelected.delete(m.id));
                        }
                        setSelectedMatchIds(newSelected);
                      }}
                      className="rounded border-slate-800 bg-slate-900 text-blue-600 focus:ring-0 focus:ring-offset-0 cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-4">Match ID & Round</th>
                  <th className="py-3 px-4">Schedule & Location</th>
                  <th className="py-3 px-4">Competitors</th>
                  <th className="py-3 px-4">Scores</th>
                  <th className="py-3 px-4">Referee</th>
                  <th className="py-3 px-4">Internal Notes</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-850">
                {filteredMatches.map((m) => {
                  const isA_TBD = !m.playerAId || m.playerAName === "TBD";
                  const isB_TBD = !m.playerBId || m.playerBName === "TBD";
                  const isCompleted = m.status === MatchStatus.COMPLETED;
                  const canBeSelected = m.status === MatchStatus.READY || m.status === MatchStatus.SCHEDULED;

                  return (
                    <tr key={m.id} className="hover:bg-slate-900/10 transition-colors">
                      {/* Checkbox */}
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          disabled={!canBeSelected}
                          checked={selectedMatchIds.has(m.id)}
                          onChange={(e) => {
                            const newSelected = new Set(selectedMatchIds);
                            if (e.target.checked) {
                              newSelected.add(m.id);
                            } else {
                              newSelected.delete(m.id);
                            }
                            setSelectedMatchIds(newSelected);
                          }}
                          className="rounded border-slate-800 bg-slate-900 text-blue-600 focus:ring-0 focus:ring-offset-0 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                        />
                      </td>

                      {/* ID & Round */}
                      <td className="py-3 px-4">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-slate-300 font-bold">{m.id}</span>
                            {m.groupName && (
                              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">
                                {m.groupName}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-blue-400 font-mono font-medium mt-0.5">{m.roundName}</span>
                        </div>
                      </td>

                      {/* Schedule & Location */}
                      <td className="py-3 px-4">
                        {editingScheduleMatchId === m.id ? (
                          <div className="flex flex-col gap-1.5 p-1 bg-slate-900/60 rounded-lg border border-slate-800">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[9px] font-mono text-slate-500 uppercase">Date:</span>
                              <input
                                type="date"
                                value={manualDate}
                                onChange={(e) => setManualDate(e.target.value)}
                                className="bg-slate-950 border border-slate-800 rounded text-slate-200 text-xs px-2 py-0.5 focus:outline-none"
                              />
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[9px] font-mono text-slate-500 uppercase">Time:</span>
                              <input
                                type="time"
                                value={manualTime}
                                onChange={(e) => setManualTime(e.target.value)}
                                className="bg-slate-950 border border-slate-800 rounded text-slate-200 text-xs px-2 py-0.5 focus:outline-none"
                              />
                            </div>
                            {isOnline ? (
                              <div className="flex items-center gap-1.5 text-[9px] font-mono text-slate-500">
                                <span className="uppercase">Res:</span>
                                <span className="italic text-slate-500">N/A (Online)</span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <span className="text-[9px] font-mono text-slate-500 uppercase">Res:</span>
                                <select
                                  value={manualResource}
                                  onChange={(e) => setManualResource(e.target.value)}
                                  className="bg-slate-950 border border-slate-800 rounded text-slate-200 text-xs px-2 py-0.5 focus:outline-none cursor-pointer"
                                >
                                  <option value="">No Resource</option>
                                  {availableResources.map(res => (
                                    <option key={res} value={res}>{res}</option>
                                  ))}
                                </select>
                              </div>
                            )}
                            <div className="flex items-center gap-1 mt-1 justify-end">
                              <button
                                onClick={() => handleManualScheduleSave(m.id, manualDate, manualTime, manualResource)}
                                className="px-2 py-0.5 bg-emerald-700 hover:bg-emerald-800 text-[10px] text-white rounded cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                onClick={() => setEditingScheduleMatchId(null)}
                                className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300 rounded cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : editingDelayMatchId === m.id ? (
                          <div className="flex flex-col gap-1.5 p-1 bg-slate-900/60 rounded-lg border border-slate-800">
                            <input
                              type="text"
                              placeholder="Delay reason (e.g. Weather)..."
                              value={delayReasonValue}
                              onChange={(e) => setDelayReasonValue(e.target.value)}
                              className="bg-slate-950 border border-slate-800 rounded text-slate-200 text-xs px-2 py-0.5 focus:outline-none"
                            />
                            <div className="flex items-center gap-1 justify-end">
                              <button
                                onClick={() => handleDelayMatchToggle(m.id, true, delayReasonValue)}
                                className="px-2 py-0.5 bg-rose-700 hover:bg-rose-800 text-[10px] text-white rounded cursor-pointer"
                              >
                                Delay
                              </button>
                              <button
                                onClick={() => setEditingDelayMatchId(null)}
                                className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300 rounded cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (() => {
                          let displayDate = m.date || (m as any).scheduledDate || "";
                          let displayTime = m.time || m.estimatedStartTime || "";
                          const rawSched = Array.isArray((m as any).schedules) ? (m as any).schedules.find((s: any) => s.status !== 'CANCELLED') : null;
                          const displayResource = m.resource || rawSched?.venue?.name || "";

                          const schedTimestamp = (m as any).scheduledTime || rawSched?.scheduledStart;
                          if (schedTimestamp) {
                            const dt = new Date(schedTimestamp);
                            if (!isNaN(dt.getTime())) {
                              if (!displayDate) displayDate = dt.toISOString().split('T')[0];
                              if (!displayTime) {
                                const h = dt.getHours();
                                const min = dt.getMinutes();
                                const ampm = h >= 12 ? "PM" : "AM";
                                const dh = h % 12 === 0 ? 12 : h % 12;
                                const dm = String(min).padStart(2, "0");
                                displayTime = `${dh}:${dm} ${ampm}`;
                              }
                            }
                          }

                          const hasSchedule = Boolean(displayDate || displayTime);

                          return (
                            <div className="flex flex-col gap-1">
                              {hasSchedule ? (
                                <div className="flex items-center gap-2 text-slate-300 font-mono text-[11px]">
                                  {displayDate && (
                                    <span className="flex items-center gap-1">
                                      <Calendar className="h-3 w-3 text-slate-500" />
                                      {displayDate}
                                    </span>
                                  )}
                                  {displayTime && (
                                    <span className="flex items-center gap-1">
                                      <Clock className="h-3 w-3 text-slate-500" />
                                      {displayTime}
                                    </span>
                                  )}
                                  {!isOnline && displayResource && (
                                    <span className="px-1.5 py-0.2 bg-slate-800/80 text-slate-300 rounded text-[9px] font-bold">
                                      {displayResource}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-500 font-mono italic">Not Scheduled</span>
                              )}

                              {m.isDelayed && (
                                <div className="inline-flex items-center gap-1 px-2 py-0.5 bg-rose-950/40 text-rose-400 border border-rose-900/30 rounded text-[10px] font-mono">
                                  <span>⚠️ Delayed</span>
                                  {m.delayReason && <span className="opacity-80">({m.delayReason})</span>}
                                </div>
                              )}

                              {verifyPermission('edit') && (
                                <div className="flex items-center gap-2 mt-1">
                                  <button
                                    onClick={() => {
                                      setEditingScheduleMatchId(m.id);
                                      setManualDate(displayDate || startDate);
                                      setManualTime(displayTime || "");
                                      setManualResource(isOnline ? "" : (displayResource || ""));
                                    }}
                                    className="text-[9px] text-blue-400 hover:text-blue-300 font-mono uppercase"
                                  >
                                    [Reschedule]
                                  </button>

                                  {m.isDelayed ? (
                                    <button
                                      onClick={() => handleDelayMatchToggle(m.id, false, "")}
                                      className="text-[9px] text-emerald-400 hover:text-emerald-300 font-mono uppercase"
                                    >
                                      [Resume]
                                    </button>
                                  ) : (
                                    <button
                                      onClick={() => {
                                        setEditingDelayMatchId(m.id);
                                        setDelayReasonValue("");
                                      }}
                                      className="text-[9px] text-rose-400 hover:text-rose-300 font-mono uppercase"
                                    >
                                      [Delay]
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </td>

                      {/* Competitors */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className={`font-semibold ${m.winnerId === m.playerAId && m.winnerId ? "text-emerald-400 font-bold" : "text-slate-200"}`}>
                            {m.playerAName || "TBD"}
                          </span>
                          <span className="text-slate-500 font-mono text-[10px]">vs</span>
                          <span className={`font-semibold ${m.winnerId === m.playerBId && m.winnerId ? "text-emerald-400 font-bold" : "text-slate-200"}`}>
                            {m.playerBName || "TBD"}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className={`inline-block w-1.5 h-1.5 rounded-full ${
                            m.status === MatchStatus.LIVE ? "bg-red-500 animate-pulse" :
                            m.status === MatchStatus.READY ? "bg-amber-400" :
                            m.status === MatchStatus.SCHEDULED ? "bg-sky-400" :
                            m.status === MatchStatus.COMPLETED ? "bg-emerald-500" : "bg-slate-600"
                          }`} />
                          <span className="text-[10px] text-slate-500 font-mono uppercase font-bold">{m.status}</span>
                          {m.isWalkover && (
                            <span className="px-1.5 py-0.2 text-[9px] font-mono bg-blue-950 text-blue-400 border border-blue-900 rounded uppercase font-bold">
                              Walkover
                            </span>
                          )}
                          {m.isForfeit && (
                            <span className="px-1.5 py-0.2 text-[9px] font-mono bg-rose-950 text-rose-400 border border-rose-900 rounded uppercase font-bold">
                              Forfeit
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Scores */}
                      <td className="py-3 px-4">
                        {editingScoreMatchId === m.id ? (
                          <div className="flex items-center gap-1">
                            <SmartNumberInput
                              min={0}
                              value={scoreAValue}
                              onChange={(val) => setScoreAValue(val === "" ? 0 : val)}
                              defaultValue={0}
                              className="w-10 bg-slate-900 border border-slate-800 text-center rounded text-xs py-0.5 text-slate-200 font-mono"
                            />
                            <span className="text-slate-500">-</span>
                            <SmartNumberInput
                              min={0}
                              value={scoreBValue}
                              onChange={(val) => setScoreBValue(val === "" ? 0 : val)}
                              defaultValue={0}
                              className="w-10 bg-slate-900 border border-slate-800 text-center rounded text-xs py-0.5 text-slate-200 font-mono"
                            />
                            <button
                              onClick={() => handleSaveDirectScore(m.id)}
                              className="p-1 bg-emerald-700 hover:bg-emerald-800 rounded text-white cursor-pointer"
                              title="Save Scores"
                            >
                              <Save className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setEditingScoreMatchId(null)}
                              className="p-1 bg-slate-800 hover:bg-slate-700 rounded text-slate-400 cursor-pointer"
                              title="Cancel"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="font-mono text-slate-200 font-bold text-sm">
                            {m.scoreA !== undefined ? m.scoreA : "—"} : {m.scoreB !== undefined ? m.scoreB : "—"}
                            {!isCompleted && !isA_TBD && !isB_TBD && (
                              <button
                                onClick={() => {
                                  setEditingScoreMatchId(m.id);
                                  setScoreAValue(m.scoreA ?? 0);
                                  setScoreBValue(m.scoreB ?? 0);
                                }}
                                className="ml-2 text-slate-500 hover:text-blue-400 transition"
                                title="Override Scores Inline"
                              >
                                <Edit className="h-3 w-3 inline" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Referee */}
                      <td className="py-3 px-4 text-slate-300">
                        {editingRefereeMatchId === m.id ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={refereeValue}
                              onChange={(e) => setRefereeValue(e.target.value)}
                              placeholder="Referee Name..."
                              className="bg-slate-900 border border-slate-800 rounded px-2 py-0.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none"
                            />
                            <button
                              onClick={() => handleSaveReferee(m.id)}
                              className="p-1 bg-blue-700 hover:bg-blue-800 rounded text-white"
                            >
                              <Save className="h-3 w-3" />
                            </button>
                            <button
                              onClick={() => setEditingRefereeMatchId(null)}
                              className="p-1 bg-slate-800 hover:bg-slate-700 rounded text-slate-400"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 text-slate-300">
                            <span>{m.referee || "Unassigned"}</span>
                            <button
                              onClick={() => {
                                  setEditingRefereeMatchId(m.id);
                                  setRefereeValue(m.referee || "");
                              }}
                              className="text-[10px] text-slate-500 hover:text-slate-300 font-mono font-bold uppercase ml-2"
                            >
                              [Assign]
                            </button>
                          </div>
                        )}
                      </td>

                      {/* Internal Notes */}
                      <td className="py-3 px-4 text-slate-400 font-mono text-[11px] max-w-xs truncate">
                        {editingNotesMatchId === m.id ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={notesValue}
                              onChange={(e) => setNotesValue(e.target.value)}
                              placeholder="Internal organizer notes..."
                              className="bg-slate-900 border border-slate-800 rounded px-2 py-0.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none"
                            />
                            <button
                              onClick={() => handleSaveInternalNotes(m.id)}
                              className="p-1 bg-blue-700 hover:bg-blue-800 rounded text-white"
                            >
                              <Save className="h-3 w-3" />
                            </button>
                            <button
                              onClick={() => setEditingNotesMatchId(null)}
                              className="p-1 bg-slate-800 hover:bg-slate-700 rounded text-slate-400"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1">
                            <span>{m.internalNotes || "—"}</span>
                            <button
                              onClick={() => {
                                  setEditingNotesMatchId(m.id);
                                  setNotesValue(m.internalNotes || "");
                              }}
                              className="text-[10px] text-slate-500 hover:text-slate-300 font-mono font-bold uppercase ml-2"
                            >
                              [Edit]
                            </button>
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right space-x-1">
                        {!isCompleted && (m.status === MatchStatus.READY || m.status === MatchStatus.SCHEDULED) && (
                          <button
                            onClick={() => handleStartSingleMatch(m.id)}
                            className="px-2 py-1 bg-emerald-600/20 hover:bg-emerald-600/30 text-[10px] font-mono font-bold uppercase text-emerald-400 border border-emerald-500/30 rounded transition cursor-pointer"
                          >
                            Start Match
                          </button>
                        )}

                        <button
                          onClick={() => onMatchClick(m)}
                          className="px-2 py-1 bg-slate-900 hover:bg-slate-800 text-[10px] font-mono font-bold uppercase text-slate-300 border border-slate-800 rounded transition cursor-pointer"
                        >
                          Open Match
                        </button>

                        {isCompleted && (
                          <button
                            onClick={() => handleResetMatch(m.id)}
                            className="px-2 py-1 bg-rose-950/30 hover:bg-rose-950/55 text-[10px] font-mono font-bold uppercase text-rose-400 border border-rose-900/45 rounded transition cursor-pointer"
                          >
                            Reset
                          </button>
                        )}

                        {!isCompleted && !isA_TBD && !isB_TBD && (
                          <>
                            <button
                              onClick={() => handleMarkWalkover(m.id, 'A')}
                              className="px-2 py-1 bg-emerald-950/30 hover:bg-emerald-950/50 text-[10px] font-mono font-bold uppercase text-emerald-400 border border-emerald-900/40 rounded transition"
                            >
                              Walkover A
                            </button>
                            <button
                              onClick={() => handleMarkWalkover(m.id, 'B')}
                              className="px-2 py-1 bg-emerald-950/30 hover:bg-emerald-950/50 text-[10px] font-mono font-bold uppercase text-emerald-400 border border-emerald-900/40 rounded transition"
                            >
                              Walkover B
                            </button>
                            <button
                              onClick={() => handleMarkForfeit(m.id, 'A')}
                              className="px-2 py-1 bg-rose-950/20 hover:bg-rose-950/40 text-[10px] font-mono font-bold uppercase text-rose-400 border border-rose-900/30 rounded transition"
                            >
                              Forfeit A
                            </button>
                            <button
                              onClick={() => handleMarkForfeit(m.id, 'B')}
                              className="px-2 py-1 bg-rose-950/20 hover:bg-rose-950/40 text-[10px] font-mono font-bold uppercase text-rose-400 border border-rose-900/30 rounded transition"
                            >
                              Forfeit B
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
