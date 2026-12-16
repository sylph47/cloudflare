/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { motion } from "motion/react";
import { 
  Calendar, 
  Clock, 
  Sparkles, 
  Sliders, 
  AlertTriangle, 
  CheckCircle, 
  Info,
  Trophy,
  Activity,
  Plus,
  Users,
  Gamepad2,
  Check,
  ChevronRight,
  Settings,
  Grid,
  MapPin,
  RefreshCw,
  Zap,
  CheckCircle2
} from "lucide-react";
import { Tournament, Stage, Round, Match, TournamentFormat, TournamentStatus, Participant, RoundRobinTiebreakerMethod, getStageTiebreakers, normalizeRoundRobinTiebreakers, withStageTiebreakers } from "../types";
import { RoundRobinTiebreakerSelector } from "./CreateTournamentWizard";
import { planningService, ScheduleSuggestion, getGameEstimatedMatchDuration, PlanningInputMatch } from "../services/planningService";
import { matchService } from "../services/api/match.service";
import { tournamentService } from "../services/api/tournament.service";
import { GAME_CATALOG } from "../data/gameCatalog";
import { GAME_RULES, resolveGameRules } from "../utils/gameRules";
import { isBackendTournament } from "../demo/showcaseManager";

interface TournamentPlanningSectionProps {
  tournament: Tournament;
  currentUser: any | null;
  onUpdateTournament: (updated: Tournament, apiPayload?: any) => void;
  onSystemLog?: (message: string) => void;
  teams?: any[];
}

export const TournamentPlanningSection: React.FC<TournamentPlanningSectionProps> = ({
  tournament,
  currentUser,
  onUpdateTournament,
  onSystemLog,
  teams = []
}) => {
  // Ensure tournament is initialized with at least Stage 1 and stage 1 has rounds if tournament.rounds exists
  const [localTournament, setLocalTournament] = useState<Tournament>(() => {
    const baseStages = tournament.stages && tournament.stages.length > 0 ? tournament.stages : [];
    if (baseStages.length > 0) {
      const stagesWithRounds = baseStages.map((st, idx) => {
        if (idx === 0 && (!st.rounds || st.rounds.length === 0) && tournament.rounds && tournament.rounds.length > 0) {
          return { ...st, rounds: tournament.rounds };
        }
        return st;
      });
      return {
        ...tournament,
        stages: stagesWithRounds
      };
    }
    
    const stage1: Stage = {
      id: "stage-1",
      name: "Stage 1",
      format: tournament.format,
      status: tournament.status,
      rounds: tournament.rounds || [],
      groups: tournament.groups || [],
      playoffRounds: tournament.playoffRounds || [],
      championId: tournament.championId,
      runnerUpId: tournament.runnerUpId,
      participantSource: 'registration_pool'
    };
    return {
      ...tournament,
      stages: [stage1],
      currentStageId: "stage-1"
    };
  });

  // Sync state if prop changes
  useEffect(() => {
    const baseStages = tournament.stages && tournament.stages.length > 0 ? tournament.stages : [];
    if (baseStages.length > 0) {
      const stagesWithRounds = baseStages.map((st, idx) => {
        if (idx === 0 && (!st.rounds || st.rounds.length === 0) && tournament.rounds && tournament.rounds.length > 0) {
          return { ...st, rounds: tournament.rounds };
        }
        return st;
      });
      setLocalTournament({
        ...tournament,
        stages: stagesWithRounds
      });
    } else {
      // Initialize if missing on prop
      const stage1: Stage = {
        id: "stage-1",
        name: "Stage 1",
        format: tournament.format,
        status: tournament.status,
        rounds: tournament.rounds || [],
        groups: tournament.groups || [],
        playoffRounds: tournament.playoffRounds || [],
        championId: tournament.championId,
        runnerUpId: tournament.runnerUpId,
        participantSource: 'registration_pool'
      };
      setLocalTournament({
        ...tournament,
        stages: [stage1],
        currentStageId: "stage-1"
      });
    }
  }, [tournament]);

  // Active Stage selection
  const activeStageId = localTournament.currentStageId || "stage-1";
  const activeStage = localTournament.stages?.find(s => s.id === activeStageId) || localTournament.stages?.[0];

  // Determine if best of series is supported canonically for this tournament's game/sport
  const isBestOfSupported = (() => {
    const canonical = resolveGameRules(
      tournament.game,
      tournament.category,
      tournament.supportsBestOf,
      tournament.defaultMatchFormat
    );
    return canonical.supportsBestOf;
  })();

  // Form states for AI Schedule Assistant
  // Use tournament's existing date if available; otherwise require the organizer to select one (do not silently assume today's date)
  const initialStartDate = tournament.startDate || tournament.settings?.tournamentStart || tournament.schedulingSettings?.startDate || "";
  const [startDate, setStartDate] = useState<string>(initialStartDate);
  const [startTime, setStartTime] = useState<string>(tournament.schedulingSettings?.startTime || (tournament as any).startTime || "10:00");
  const [bestOfConfig, setBestOfConfig] = useState<string>(() =>
    isBestOfSupported ? (tournament.defaultMatchFormat || "BO3") : "Single Match"
  );
  const [avgMatchDuration, setAvgMatchDuration] = useState<number>(() =>
    getGameEstimatedMatchDuration(tournament.game, isBestOfSupported ? (tournament.defaultMatchFormat || "BO3") : "Single Match")
  );
  const [breakDuration, setBreakDuration] = useState<number>(tournament.schedulingSettings?.bufferTime || 10);
  const [checkInDuration, setCheckInDuration] = useState<number>(15);
  const [availableCourts, setAvailableCourts] = useState<number>(() =>
    tournament.resources && tournament.resources.length > 0 ? tournament.resources.length : 2
  );
  const [isAIPlanning, setIsAIPlanning] = useState<boolean>(false);
  const [isApplyingSchedule, setIsApplyingSchedule] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  
  // Suggested schedule state
  const [suggestedSchedule, setSuggestedSchedule] = useState<ScheduleSuggestion | null>(null);

  // Recalibrate realistic match duration when series format or game changes
  useEffect(() => {
    const realistic = getGameEstimatedMatchDuration(tournament.game, bestOfConfig);
    setAvgMatchDuration(realistic);
  }, [bestOfConfig, tournament.game]);

  // Stage list creation state
  const [showAddStageModal, setShowAddStageModal] = useState<boolean>(false);
  const [newStageName, setNewStageName] = useState<string>("");
  const [newStageFormat, setNewStageFormat] = useState<TournamentFormat>(TournamentFormat.SINGLE_ELIMINATION);
  const [newStageBestOf, setNewStageBestOf] = useState<string>(() =>
    isBestOfSupported ? (tournament.defaultMatchFormat || "BO3") : "Single Match"
  );
  const [newStageTiebreakers, setNewStageTiebreakers] = useState<RoundRobinTiebreakerMethod[]>([]);
  const [activeStageTiebreakers, setActiveStageTiebreakers] = useState<RoundRobinTiebreakerMethod[]>(() =>
    getStageTiebreakers(activeStage || localTournament)
  );
  const [activeStageTiebreakerFeedback, setActiveStageTiebreakerFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!activeStage) return;
    setActiveStageTiebreakers(getStageTiebreakers(activeStage));
    setActiveStageTiebreakerFeedback(null);
  }, [activeStage?.id, activeStage?.stageOptions, activeStage?.options]);

  useEffect(() => {
    if (!isBestOfSupported) {
      setBestOfConfig("Single Match");
      setNewStageBestOf("Single Match");
    }
  }, [isBestOfSupported]);

  // Playoff generator configuration state
  const [qualCount, setQualCount] = useState<number>(4);
  const [qualRule, setQualRule] = useState<string>("top_4");
  const [playoffFormat, setPlayoffFormat] = useState<TournamentFormat>(TournamentFormat.SINGLE_ELIMINATION);
  const [playoffSeeding, setPlayoffSeeding] = useState<string>("preserve");
  const [includeThirdPlace, setIncludeThirdPlace] = useState<boolean>(true);
  const [playoffStatus, setPlayoffStatus] = useState<string>("");

  // Handler to update the entire tournament
  const pushUpdate = (updated: Tournament, apiPayload?: any) => {
    setLocalTournament(updated);
    onUpdateTournament(updated, apiPayload);
  };

  // Helper to change active stage
  const handleSetActiveStage = (stageId: string) => {
    const updated = {
      ...localTournament,
      currentStageId: stageId
    };
    pushUpdate(updated);
    if (onSystemLog) onSystemLog(`Switched active planning stage to: ${stageId}`);
  };

  // Helper to add new stage
  const handleCreateStage = () => {
    if (!newStageName.trim()) {
      alert("Please provide a valid stage name.");
      return;
    }
    const currentStages = localTournament.stages || [];
    const baseStage: Stage = {
      id: `stage-${Date.now()}`,
      name: newStageName.trim(),
      format: newStageFormat,
      status: TournamentStatus.SETUP,
      order: currentStages.length + 1,
      rounds: [],
      participantSource: 'previous_stage'
    };
    const newStage =
      newStageFormat === TournamentFormat.ROUND_ROBIN
        ? withStageTiebreakers(baseStage, newStageTiebreakers)
        : baseStage;

    const updatedStages = [...currentStages, newStage];
    
    const updated = {
      ...localTournament,
      stages: updatedStages
    };
    
    pushUpdate(updated);
    setShowAddStageModal(false);
    setNewStageName("");
    setNewStageTiebreakers([]);
    if (onSystemLog) onSystemLog(`Added new stage: ${newStage.name}`);
  };

  // Save tiebreaker order strictly for the active Round Robin stage
  const handleSaveActiveStageTiebreakers = () => {
    if (!activeStage || activeStage.format !== TournamentFormat.ROUND_ROBIN) return;
    const normalized = normalizeRoundRobinTiebreakers(activeStageTiebreakers);
    const updatedStages = (localTournament.stages || []).map((st) =>
      st.id === activeStage.id ? withStageTiebreakers(st, normalized) : st
    );
    const isSingleRR =
      localTournament.format === TournamentFormat.ROUND_ROBIN && updatedStages.length <= 1;
    const updated: Tournament = {
      ...localTournament,
      stages: updatedStages,
      ...(isSingleRR
        ? {
            stageOptions: {
              ...(localTournament.stageOptions || {}),
              tiebreakers: normalized,
            },
          }
        : {}),
    };
    pushUpdate(updated);
    setActiveStageTiebreakerFeedback(
      normalized.length > 0
        ? `Saved ${normalized.length} tiebreaker${normalized.length === 1 ? "" : "s"} for ${activeStage.name}.`
        : `Saved points-only ranking for ${activeStage.name}.`
    );
    if (onSystemLog) {
      onSystemLog(
        `Updated Round Robin tiebreakers for ${activeStage.name}: ${
          normalized.length > 0 ? normalized.join(" -> ") : "Points only"
        }`
      );
    }
  };

  // Handler to apply schedule to tournament
  const handleApplySchedule = async () => {
    if (!suggestedSchedule) return;

    setIsApplyingSchedule(true);
    try {
      // Build lookup map of matchId -> ScheduledMatchItem
      const scheduleMap = new Map<string, any>();
      (suggestedSchedule.scheduledMatches || []).forEach(sm => {
        scheduleMap.set(sm.matchId, sm);
      });

      // Helper to match a bracket match with its suggested schedule
      const findScheduledMatch = (m: Match) => {
        if (!m) return undefined;
        if (m.id && scheduleMap.has(m.id)) return scheduleMap.get(m.id);
        if (m.matchId && scheduleMap.has(m.matchId)) return scheduleMap.get(m.matchId);
        return (suggestedSchedule.scheduledMatches || []).find(sm =>
          sm.matchId === m.id ||
          sm.matchId === m.matchId ||
          (
            sm.roundNumber === (m.roundNumber || (m as any).round) &&
            (sm.matchIndex === m.matchIndex || sm.matchNumber === m.matchNumber || sm.matchNumber === ((m.matchIndex ?? 0) + 1))
          )
        );
      };

      // Distribute calculated dated schedules across matches of active stage
      const updatedStages = (localTournament.stages || []).map(st => {
        if (st.id === activeStageId || (!st.id && activeStageId === "stage-1")) {
          const rounds = (st.rounds && st.rounds.length > 0)
            ? st.rounds
            : (localTournament.rounds && localTournament.rounds.length > 0)
            ? localTournament.rounds
            : (tournament.rounds || []);

          const updatedRounds = rounds.map((round, rIdx) => {
            const fallbackTimelineItem = suggestedSchedule.timeline[rIdx + 1] || suggestedSchedule.timeline[1];
            const fallbackDate = fallbackTimelineItem?.date || suggestedSchedule.startDate || startDate;
            const fallbackTime = fallbackTimelineItem?.time || "10:00 AM";

            return {
              ...round,
              matches: (round.matches || []).map(m => {
                const schedItem = findScheduledMatch(m);
                if (schedItem) {
                  return {
                    ...m,
                    date: schedItem.date,
                    time: schedItem.startTime,
                    resource: schedItem.courtOrVenue || m.resource,
                    estimatedStartTime: schedItem.startTime,
                    estimatedEndTime: schedItem.endTime,
                    scheduledTime: schedItem.scheduledStart,
                    status: m.status === 'Locked' || m.status === 'Ready' ? 'Scheduled' as any : m.status
                  };
                }
                return {
                  ...m,
                  date: fallbackDate,
                  time: fallbackTime,
                  estimatedStartTime: fallbackTime,
                  status: m.status === 'Locked' || m.status === 'Ready' ? 'Scheduled' as any : m.status
                };
              })
            };
          });

          return {
            ...st,
            rounds: updatedRounds
          };
        }
        return st;
      });

      // Synchronize root tournament rounds
      const baseRootRounds = (localTournament.rounds && localTournament.rounds.length > 0)
        ? localTournament.rounds
        : (tournament.rounds || []);

      const updatedRootRounds = baseRootRounds.map((round, rIdx) => {
        const fallbackTimelineItem = suggestedSchedule.timeline[rIdx + 1] || suggestedSchedule.timeline[1];
        const fallbackDate = fallbackTimelineItem?.date || suggestedSchedule.startDate || startDate;
        const fallbackTime = fallbackTimelineItem?.time || "10:00 AM";

        return {
          ...round,
          matches: (round.matches || []).map(m => {
            const schedItem = findScheduledMatch(m);
            if (schedItem) {
              return {
                ...m,
                date: schedItem.date,
                time: schedItem.startTime,
                resource: schedItem.courtOrVenue || m.resource,
                estimatedStartTime: schedItem.startTime,
                estimatedEndTime: schedItem.endTime,
                scheduledTime: schedItem.scheduledStart,
                status: m.status === 'Locked' || m.status === 'Ready' ? 'Scheduled' as any : m.status
              };
            }
            return {
              ...m,
              date: fallbackDate,
              time: fallbackTime,
              estimatedStartTime: fallbackTime,
              status: m.status === 'Locked' || m.status === 'Ready' ? 'Scheduled' as any : m.status
            };
          })
        };
      });

      const targetStageRounds = updatedStages.find(s => s.id === activeStageId)?.rounds || updatedStages[0]?.rounds;
      const finalRounds = (targetStageRounds && targetStageRounds.length > 0) ? targetStageRounds : updatedRootRounds;

      const finalTournament: Tournament = {
        ...localTournament,
        startDate: startDate,
        stages: updatedStages,
        rounds: finalRounds,
        schedulingSettings: {
          startDate: startDate,
          startTime: startTime,
          matchDuration: avgMatchDuration,
          bufferTime: breakDuration
        }
      };

      const isBackendTourney = isBackendTournament(localTournament, currentUser);
      let refreshedTournament: Tournament | null = null;

      if (isBackendTourney) {
        // 1. Persist scheduled matches to backend via scheduleBatch API
        if (suggestedSchedule.scheduledMatches && suggestedSchedule.scheduledMatches.length > 0) {
          const batchPayload = suggestedSchedule.scheduledMatches.map(sm => ({
            matchId: sm.matchId,
            roundNumber: sm.roundNumber,
            matchNumber: sm.matchNumber,
            matchIndex: sm.matchIndex,
            scheduledTime: sm.scheduledStart,
            scheduledStart: sm.scheduledStart,
            scheduledEnd: sm.scheduledEnd,
            scheduledDate: sm.date,
            date: sm.date,
            time: sm.startTime,
            startTime: sm.startTime,
            estimatedStartTime: sm.startTime,
            estimatedEndTime: sm.endTime,
            resource: sm.courtOrVenue,
            venue: sm.courtOrVenue
          }));
          const batchRes = await matchService.scheduleBatch(localTournament.id, batchPayload);
          if (!batchRes || batchRes.success === false || (typeof batchRes.count === 'number' && batchRes.count < batchPayload.length)) {
            throw new Error(batchRes?.error || `Failed to persist match schedules on server (saved ${batchRes?.count ?? 0} of ${batchPayload.length}).`);
          }
        }

        // 2. Persist tournament settings to backend
        try {
          await tournamentService.updateTournament(localTournament.id, finalTournament);
        } catch (err: any) {
          console.warn("[TournamentPlanning] updateTournament notice:", err?.message);
        }

        // 3. Retrieve refreshed tournament from backend with persisted schedules
        try {
          refreshedTournament = await tournamentService.getTournament(localTournament.id);
        } catch (err: any) {
          console.warn("[TournamentPlanning] getTournament notice:", err?.message);
        }
      }

      // 4. Verify schedule persistence against refreshed tournament or final rounds
      const targetRounds = (refreshedTournament?.rounds && refreshedTournament.rounds.length > 0)
        ? refreshedTournament.rounds
        : finalRounds;
      const allMatchesList = targetRounds.flatMap(r => r.matches || []);
      const unscheduledCount = allMatchesList.filter(m => !m.date && !m.time && !(m as any).scheduledTime).length;
      if (isBackendTourney && unscheduledCount > 0 && (suggestedSchedule.scheduledMatches?.length || 0) >= allMatchesList.length) {
        throw new Error(`Schedule persistence check failed: ${unscheduledCount} match(es) remained unscheduled after updating.`);
      }

      const mergedStagesWithSchedules = updatedStages.map((st, idx) => ({
        ...st,
        rounds: (st.id === activeStageId || idx === 0) ? targetRounds : st.rounds
      }));

      const mergedTournament: Tournament = {
        ...finalTournament,
        ...(refreshedTournament || {}),
        rounds: targetRounds,
        stages: mergedStagesWithSchedules,
      };

      // 5. Update frontend state
      pushUpdate(mergedTournament, { skipBackendPut: true });
      alert("Suggested schedule successfully applied! All match records and bracket views have been updated with dated schedules.");
      if (onSystemLog) onSystemLog("Applied AI recommended dated schedule to matches and synchronized with database");
    } catch (e: any) {
      console.error("Failed to apply schedule:", e);
      alert(`Error applying schedule: ${e?.message || e}`);
    } finally {
      setIsApplyingSchedule(false);
    }
  };

  // Handler to generate Suggested Schedule (AI Mode)
  const handleGenerateSchedule = async () => {
    // Require start date - do not silently assume today's date
    if (!startDate || !startDate.trim()) {
      setAiError("Please select a tournament start date before generating the schedule. A tournament date is required.");
      return;
    }
    if (!startTime || !startTime.trim()) {
      setAiError("Please specify a tournament start time before generating the schedule.");
      return;
    }

    setIsAIPlanning(true);
    setAiError(null);

    // Collect all matches from active stage, local tournament rounds, or tournament root
    const activeMatches: PlanningInputMatch[] = [];
    const sourceRounds = (activeStage?.rounds && activeStage.rounds.length > 0)
      ? activeStage.rounds
      : (localTournament.rounds && localTournament.rounds.length > 0)
      ? localTournament.rounds
      : (tournament.rounds || []);

    sourceRounds.forEach(r => {
      (r.matches || []).forEach(m => {
        activeMatches.push({
          id: m.id || m.matchId || `r${m.roundNumber || r.roundNumber}-m${m.matchNumber || (m.matchIndex !== undefined ? m.matchIndex + 1 : 1)}`,
          roundNumber: m.roundNumber || r.roundNumber || 1,
          matchIndex: m.matchIndex,
          matchNumber: m.matchNumber || (m.matchIndex !== undefined ? m.matchIndex + 1 : undefined),
          roundName: m.roundName || r.name,
          bracketType: m.bracketType,
          matchFormat: m.matchFormat,
          playerAName: m.playerAName,
          playerBName: m.playerBName,
          slotAFromMatchId: m.slotAFromMatchId,
          slotBFromMatchId: m.slotBFromMatchId
        });
      });
    });

    const venueList = localTournament.resources && localTournament.resources.length > 0
      ? localTournament.resources
      : Array.from({ length: Math.max(1, availableCourts) }, (_, i) => `Court ${i + 1}`);

    const params = {
      tournamentFormat: activeStage?.format || localTournament.format,
      numParticipants: localTournament.participants?.length || 8,
      numStages: localTournament.stages?.length || 1,
      bestOf: bestOfConfig,
      matchDuration: avgMatchDuration,
      breakDuration: breakDuration,
      checkInDuration: checkInDuration,
      startDate: startDate,
      startTime: startTime,
      game: localTournament.game,
      availableCourts: availableCourts,
      venueNames: venueList,
      matches: activeMatches
    };

    try {
      const data = await planningService.generateSchedule(params);
      setSuggestedSchedule(data);
      if (onSystemLog) onSystemLog("Generated dated scheduling recommendations with round dependencies via PlanningService");
    } catch (e: any) {
      console.error("Failed to generate schedule suggestions:", e);
      setAiError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsAIPlanning(false);
    }
  };

  // Playoff Generation Action
  const handleGeneratePlayoffs = () => {
    // Generate Playoff rounds from Stage 1 participants
    const prevParticipants = localTournament.participants || [];
    if (prevParticipants.length === 0) {
      alert("No participants found in Stage 1 to promote.");
      return;
    }

    setPlayoffStatus("Processing qualifiers...");

    // Sort or filter participants based on approval or simulated standing
    const approved = prevParticipants.filter(p => p.registrationApproved);
    const qualified = approved.slice(0, qualCount);

    if (qualified.length === 0) {
      alert("No approved participants found to generate playoffs.");
      setPlayoffStatus("");
      return;
    }

    // Seeding allocation
    const seeded = qualified.map((p, idx) => ({
      ...p,
      playoffSeed: idx + 1
    }));

    // Construct Single Elimination Bracket matches
    const roundsList: Round[] = [];
    const numRounds = Math.ceil(Math.log2(seeded.length));
    let matchIndex = 0;

    for (let r = 1; r <= numRounds; r++) {
      const matchesInRound = Math.pow(2, numRounds - r);
      const matches: Match[] = [];

      for (let m = 0; m < matchesInRound; m++) {
        matchIndex++;
        let playerAId = undefined;
        let playerBId = undefined;
        let playerAName = "TBD";
        let playerBName = "TBD";

        // Round 1 Seeding
        if (r === 1) {
          // Standard bracket seeding: High seed vs Low seed
          const pA = seeded[m];
          const pB = seeded[seeded.length - 1 - m];
          
          playerAId = pA?.id;
          playerAName = pA?.name || "TBD";
          
          if (pB) {
            playerBId = pB.id;
            playerBName = pB.name;
          }
        }

        matches.push({
          id: `stage-2-r${r}-m${m}`,
          roundNumber: r,
          roundName: r === numRounds ? "Grand Finals" : r === numRounds - 1 ? "Semifinals" : `Quarterfinals`,
          matchIndex: m,
          playerAId,
          playerBId,
          playerAName,
          playerBName,
          status: playerAId && playerBId ? 'Ready' as any : 'Locked' as any,
          matchFormat: isBestOfSupported ? (tournament.defaultMatchFormat || "BO3") : "Single Match",
          scoreA: 0,
          scoreB: 0
        });
      }

      roundsList.push({
        roundNumber: r,
        name: r === numRounds ? "Grand Finals" : r === numRounds - 1 ? "Semifinals" : `Round ${r}`,
        matches
      });
    }

    // Add Third Place Match if toggled
    if (includeThirdPlace && numRounds > 1) {
      const lastRound = roundsList[roundsList.length - 1];
      lastRound.matches.push({
        id: `stage-2-third-place`,
        roundNumber: numRounds,
        roundName: "Third Place Match",
        matchIndex: lastRound.matches.length,
        status: 'Locked' as any,
        matchFormat: isBestOfSupported ? (tournament.defaultMatchFormat || "BO1") : "Single Match",
        scoreA: 0,
        scoreB: 0,
        notes: "Consolation Match"
      });
    }

    // Add Stage 2 to Tournament Stages
    const stage2: Stage = {
      id: "stage-2-playoffs",
      name: "Stage 2 (Playoffs)",
      format: playoffFormat,
      status: TournamentStatus.SETUP,
      rounds: roundsList,
      qualifiedParticipantIds: seeded.map(s => s.id),
      participantSource: 'previous_stage'
    };

    const existingStages = localTournament.stages || [];
    // Ensure we replace any existing stage-2 playoffs to avoid duplicates
    const filteredStages = existingStages.filter(s => s.id !== "stage-2-playoffs");

    const finalTournament = {
      ...localTournament,
      stages: [...filteredStages, stage2],
      currentStageId: "stage-2-playoffs"
    };

    pushUpdate(finalTournament);
    setPlayoffStatus("Playoff bracket generated successfully!");
    alert("Stage 2 Playoffs generated! Switched active stage to Stage 2.");
    if (onSystemLog) onSystemLog("Generated Stage 2 playoffs from Stage 1 standings");
  };

  // Round Best-Of update handler
  const handleUpdateRoundBestOf = (roundIndex: number, format: "BO1" | "BO3" | "BO5" | "Single Match") => {
    if (!activeStage) return;

    const finalFormat = !isBestOfSupported ? "Single Match" : format;

    const updatedStages = (localTournament.stages || []).map(st => {
      if (st.id === activeStageId) {
        const rounds = st.rounds || [];
        const updatedRounds = rounds.map((round, rIdx) => {
          if (rIdx === roundIndex) {
            return {
              ...round,
              matchFormat: finalFormat,
              matches: (round.matches || []).map(m => ({
                ...m,
                matchFormat: finalFormat
              }))
            };
          }
          return round;
        });

        return {
          ...st,
          rounds: updatedRounds
        };
      }
      return st;
    });

    const finalTournament = {
      ...localTournament,
      stages: updatedStages
    };

    // Synchronize to rounds on tournament root for backward-compatibility if Stage 1
    if (activeStageId === "stage-1") {
      finalTournament.rounds = updatedStages[0].rounds || [];
    }

    pushUpdate(finalTournament);
    if (onSystemLog) onSystemLog(`Updated active stage Round ${roundIndex + 1} Best Of setting to ${format}`);
  };

  return (
    <div className="space-y-8 font-sans p-2">
      
      {/* 1. PLANNING OVERVIEW */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="md:col-span-3 rounded-2xl bg-slate-900 border border-slate-800 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-blue-900/40 border border-blue-800/60 text-blue-400">PLANNING ENGINE</span>
              <h2 className="text-lg font-bold text-slate-100">Multi-Stage Tournament Workspace</h2>
            </div>
            <p className="text-slate-400 text-xs leading-relaxed max-w-3xl">
              Model advanced structures with independent configurations per stage. Automatically promotes players, configures round-level match formats, and simulates timeline scheduling suggestions before applying them.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 border-t border-slate-800/80 pt-4">
            <div>
              <span className="text-[10px] text-slate-500 block uppercase font-mono tracking-wider">Stages Configured</span>
              <span className="text-lg font-bold text-slate-200 font-mono">{(localTournament.stages || []).length}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block uppercase font-mono tracking-wider">Total Rounds</span>
              <span className="text-lg font-bold text-slate-200 font-mono">
                {(activeStage?.rounds || []).length}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block uppercase font-mono tracking-wider">Stage Status</span>
              <span className="text-xs font-bold text-emerald-400 font-mono flex items-center gap-1 mt-1">
                <Check className="w-3.5 h-3.5" /> {activeStage?.status || "Ready"}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block uppercase font-mono tracking-wider">Schedule Coverage</span>
              <span className="text-lg font-bold text-slate-200 font-mono">
                {localTournament.schedulingSettings?.startTime ? "100%" : "0%"}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
          <h3 className="text-xs font-bold text-slate-300 font-mono uppercase tracking-wider">Active Workspace</h3>
          <div className="space-y-3">
            {(localTournament.stages || []).map((st, idx) => (
              <button
                key={st.id}
                onClick={() => handleSetActiveStage(st.id)}
                className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer flex justify-between items-center ${
                  st.id === activeStageId
                    ? "bg-blue-950/40 border-blue-600/80 text-slate-100 shadow-md shadow-blue-950/20"
                    : "bg-slate-950/20 border-slate-850 text-slate-400 hover:border-slate-800"
                }`}
                id={`btn-set-stage-${st.id}`}
              >
                <div>
                  <div className="text-xs font-bold font-sans">{st.name}</div>
                  <div className="text-[10px] text-slate-500 font-mono mt-0.5">{st.format}</div>
                </div>
                <ChevronRight className={`w-4 h-4 transition ${st.id === activeStageId ? "text-blue-400 transform translate-x-0.5" : "text-slate-500"}`} />
              </button>
            ))}

            <button
              onClick={() => setShowAddStageModal(true)}
              className="w-full py-2.5 rounded-xl border border-dashed border-slate-800 text-xs font-semibold text-slate-400 hover:text-white hover:border-slate-700 transition flex items-center justify-center gap-2 cursor-pointer"
              id="btn-trigger-add-stage"
            >
              <Plus className="w-3.5 h-3.5" /> Add New Stage
            </button>
          </div>
        </div>
      </div>

      {/* 2. STAGE LIST / SETTINGS & ROUND CONFIGURATIONS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* ROUND CONFIGURATION PANEL */}
        <div className="lg:col-span-1 rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-slate-200">Round-Level Best Of Settings</h3>
            </div>
            <span className="text-[10px] font-mono bg-slate-950 px-2.5 py-1 rounded-md text-slate-500 border border-slate-850">
              {activeStage?.name || "Stage 1"}
            </span>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed font-sans">
            Customize best-of series rules per round independently. Matches created in this round will inherit these configurations automatically.
          </p>

          <div className="space-y-4">
            {(!activeStage || !activeStage.rounds || activeStage.rounds.length === 0) ? (
              <div className="p-6 text-center border border-dashed border-slate-800 rounded-xl text-slate-500 text-xs font-mono">
                No rounds generated for this stage. Ensure bracket is generated.
              </div>
            ) : (
              activeStage.rounds.map((round, rIndex) => (
                <div key={rIndex} className="p-4 bg-slate-950/40 border border-slate-850 rounded-xl space-y-3 font-sans">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-slate-300 font-sans">{round.name}</span>
                    <span className="text-[10px] text-slate-500 font-mono">{round.matches?.length || 0} Match{round.matches?.length === 1 ? "" : "es"}</span>
                  </div>

                  <div className="flex gap-2">
                    {(isBestOfSupported ? (["Single Match", "BO1", "BO3", "BO5"] as const) : (["Single Match"] as const)).map((fmtOption) => {
                      const isActive = (round.matchFormat || activeStage.options?.defaultMatchFormat || tournament.defaultMatchFormat || "Single Match") === fmtOption;
                      return (
                        <button
                          key={fmtOption}
                          onClick={() => handleUpdateRoundBestOf(rIndex, fmtOption as any)}
                          className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold font-mono transition border cursor-pointer ${
                            isActive
                              ? "bg-emerald-900/30 border-emerald-500/80 text-emerald-400"
                              : "bg-slate-900/50 border-slate-850 text-slate-500 hover:text-slate-300 hover:border-slate-800"
                          }`}
                          id={`btn-round-${rIndex}-bestof-${fmtOption}`}
                        >
                          {fmtOption}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          {activeStage?.format === TournamentFormat.ROUND_ROBIN && (
            <div className="pt-4 border-t border-slate-800/80 space-y-3" id={`planning-rr-section-${activeStage.id}`}>
              <RoundRobinTiebreakerSelector
                compact
                value={activeStageTiebreakers}
                onChange={(next) => {
                  setActiveStageTiebreakers(next);
                  setActiveStageTiebreakerFeedback(null);
                }}
                stageLabel={activeStage.name}
                idPrefix={`planning-rr-${activeStage.id}`}
              />
              {activeStageTiebreakerFeedback && (
                <div className="text-[11px] font-medium text-emerald-400 bg-emerald-950/30 border border-emerald-800/60 rounded-lg px-3 py-2">
                  {activeStageTiebreakerFeedback}
                </div>
              )}
              <button
                type="button"
                onClick={handleSaveActiveStageTiebreakers}
                className="w-full py-2.5 rounded-xl bg-orange-700 hover:bg-orange-800 text-white text-xs font-bold transition cursor-pointer"
                id={`btn-save-planning-rr-${activeStage.id}`}
              >
                Save Stage Tiebreakers
              </button>
            </div>
          )}
        </div>

        {/* AI SCHEDULE ASSISTANT PANEL */}
        <div className="lg:col-span-2 rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-400" />
              <h3 className="text-sm font-bold text-slate-200">AI Scheduling Assistant</h3>
            </div>
            <span className="text-[10px] text-amber-400 font-mono bg-amber-950/30 px-2.5 py-1 rounded-md border border-amber-900/30 flex items-center gap-1">
              <Zap className="w-3 h-3 animate-pulse" /> Gemini Planning Assistant
            </span>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed font-sans">
            Input matches and lobby parameters below. The AI planning engine analyzes configurations, stage counts, and average durations to output optimized schedules.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400 block flex items-center gap-1.5">
                <Calendar className="w-3 h-3 text-blue-400" />
                Tournament Start Date <span className="text-rose-400">*</span>
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={`w-full rounded-xl border bg-slate-950 px-3.5 py-2.5 text-xs text-slate-200 outline-none transition font-mono ${
                  !startDate ? "border-amber-500/60 focus:border-amber-400" : "border-slate-800 focus:border-blue-600"
                }`}
                id="ai-start-date"
                required
              />
              {!startDate && (
                <span className="text-[10px] text-amber-400 font-mono block">Required for schedule generation</span>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400 block flex items-center gap-1.5">
                <Clock className="w-3 h-3 text-amber-400" />
                Start Time <span className="text-rose-400">*</span>
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-blue-600 transition font-mono"
                id="ai-start-time"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400 block">
                Match Format (Series)
              </label>
              <select
                value={bestOfConfig}
                onChange={(e) => setBestOfConfig(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-blue-600 transition font-mono"
                id="ai-best-of"
              >
                <option value="Single Match">Single Match</option>
                {isBestOfSupported && (
                  <>
                    <option value="BO1">Best Of 1 (BO1)</option>
                    <option value="BO3">Best Of 3 (BO3)</option>
                    <option value="BO5">Best Of 5 (BO5)</option>
                  </>
                )}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400 block">
                Realistic Match Duration (min)
              </label>
              <input
                type="number"
                min={5}
                max={300}
                value={avgMatchDuration}
                onChange={(e) => setAvgMatchDuration(parseInt(e.target.value, 10) || 30)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-blue-600 transition font-mono"
                id="ai-match-duration"
              />
              <span className="text-[9px] text-slate-500 font-mono block">
                Calibrated for {localTournament.game || "game"} ({bestOfConfig})
              </span>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400 block">
                Intermission Break (min)
              </label>
              <input
                type="number"
                min={0}
                max={120}
                value={breakDuration}
                onChange={(e) => setBreakDuration(parseInt(e.target.value, 10) || 0)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-blue-600 transition font-mono"
                id="ai-break-duration"
              />
              <span className="text-[9px] text-slate-500 font-mono block">Rest between consecutive rounds</span>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400 block">
                Team Check-In Duration (min)
              </label>
              <input
                type="number"
                min={5}
                max={90}
                value={checkInDuration}
                onChange={(e) => setCheckInDuration(parseInt(e.target.value, 10) || 15)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-blue-600 transition font-mono"
                id="ai-checkin-duration"
              />
              <span className="text-[9px] text-slate-500 font-mono block">Participant verification & setup</span>
            </div>

            <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
              <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400 block">
                Available Concurrent Venues / Courts / Lanes
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min={1}
                  max={32}
                  value={availableCourts}
                  onChange={(e) => setAvailableCourts(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="w-36 rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-blue-600 transition font-mono"
                  id="ai-courts"
                />
                <span className="text-[10px] text-slate-400 font-mono">
                  {availableCourts > 1 ? `${availableCourts} concurrent matches can run simultaneously` : "Matches will run sequentially"}
                </span>
              </div>
            </div>
          </div>

          {aiError && (
            <div className="p-3.5 bg-rose-950/40 border border-rose-800/60 rounded-xl flex items-center gap-2.5 text-rose-300 text-xs">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{aiError}</span>
            </div>
          )}

          <div className="flex gap-3">
            <button
              onClick={handleGenerateSchedule}
              disabled={isAIPlanning}
              className="flex-1 h-11 px-5 bg-gradient-to-r from-blue-700 to-indigo-600 hover:from-blue-800 hover:to-indigo-700 text-white font-bold text-xs rounded-xl shadow-lg transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              id="btn-ai-generate-schedule"
            >
              {isAIPlanning ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" /> Calculating Dated Schedule...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-amber-300" /> Generate Suggested Schedule
                </>
              )}
            </button>
          </div>

          {/* SCHEDULE SUGGESTION DISPLAY */}
          {suggestedSchedule && (
            <div className="space-y-4 border-t border-slate-850 pt-5 animate-fadeIn" id="schedule-assistant-preview">
              <div className="p-4 bg-blue-950/20 border border-blue-900/30 rounded-xl text-left">
                <div className="flex gap-2 items-start">
                  <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-blue-400 font-bold block mb-1">
                      Schedule Analysis & Date Distribution
                    </span>
                    <p className="text-xs text-blue-300 font-sans leading-relaxed">{suggestedSchedule.summary}</p>
                  </div>
                </div>
              </div>

              {/* DATED TIMELINE LIST */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-blue-400" />
                    Timeline & Match Schedule
                  </h4>
                  <span className="text-[10px] font-mono text-slate-500">
                    {suggestedSchedule.scheduledMatches?.length || 0} matches scheduled
                  </span>
                </div>

                <div className="relative border-l border-slate-800 pl-4 ml-2 space-y-4">
                  {suggestedSchedule.timeline.map((evt, idx) => (
                    <div key={idx} className="relative text-left">
                      <div className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-blue-500 border-2 border-slate-900" />
                      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-2">
                        <div>
                          <div className="text-xs font-bold text-slate-200 flex items-center gap-2">
                            {evt.title}
                            {evt.courtOrVenue && (
                              <span className="text-[9px] bg-slate-800 px-1.5 py-0.5 rounded text-slate-400 font-mono">
                                {evt.courtOrVenue}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5 font-sans leading-normal">{evt.description}</div>
                        </div>
                        <div className="text-left sm:text-right shrink-0">
                          <div className="flex items-center sm:justify-end gap-1.5 flex-wrap">
                            <span className="text-[10px] font-mono font-bold text-blue-400 bg-blue-950/40 px-2 py-0.5 rounded border border-blue-900/40 flex items-center gap-1">
                              <Calendar className="w-2.5 h-2.5" />
                              {evt.date}
                            </span>
                            <span className="text-[10px] font-mono font-bold text-amber-400 bg-amber-950/30 px-2 py-0.5 rounded border border-amber-900/40 flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5" />
                              {evt.time}{evt.endTime ? ` - ${evt.endTime}` : ""}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono block text-slate-500 mt-1">{evt.duration} mins</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* TIPS */}
              <div className="bg-slate-950/40 p-4 border border-slate-850 rounded-xl text-left space-y-2">
                <h4 className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">Strategic Planner Tips</h4>
                <ul className="space-y-1.5 list-disc pl-4 text-slate-400 text-[11px] leading-relaxed">
                  {suggestedSchedule.recommendations.map((rec, idx) => (
                    <li key={idx}>{rec}</li>
                  ))}
                </ul>
              </div>

              {/* ACTIONS */}
              <div className="flex gap-3">
                <button
                  onClick={handleApplySchedule}
                  disabled={isApplyingSchedule}
                  className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white transition flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-emerald-950/10 disabled:opacity-50 disabled:cursor-not-allowed"
                  id="btn-apply-suggested-schedule"
                >
                  {isApplyingSchedule ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" /> Saving Schedule to Matches...
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4" /> Apply Suggested Schedule
                    </>
                  )}
                </button>
                <button
                  onClick={handleGenerateSchedule}
                  disabled={isAIPlanning}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-750 text-slate-300 border border-slate-700 transition cursor-pointer"
                  id="btn-regenerate-suggested-schedule"
                >
                  Regenerate
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. PLAYOFF GENERATOR */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-6">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-blue-400" />
          <h3 className="text-sm font-bold text-slate-200">Playoff Generator & Bracket Creator</h3>
        </div>

        <p className="text-[11px] text-slate-400 leading-relaxed font-sans max-w-3xl">
          Instantly promote qualifying participants from Stage 1 into a newly generated Elimination stage. Configure qualification thresholds, format guidelines, and bracket structures below.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-500 block">
              Qualification Count
            </label>
            <input
              type="number"
              value={qualCount}
              onChange={(e) => setQualCount(parseInt(e.target.value, 10) || 4)}
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-blue-600 transition font-mono"
              id="playoff-qual-count"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-500 block">
              Qualification Rule
            </label>
            <select
              value={qualRule}
              onChange={(e) => setQualRule(e.target.value)}
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-blue-600 transition font-mono"
              id="playoff-qual-rule"
            >
              <option value="top_2">Top 2 Teams Per Group</option>
              <option value="top_4">Top 4 Overall Standings</option>
              <option value="top_8">Top 8 Overall Standings</option>
              <option value="top_50%">Top 50% Overall</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-500 block">
              Playoff Format
            </label>
            <select
              value={playoffFormat}
              onChange={(e) => setPlayoffFormat(e.target.value as any)}
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-blue-600 transition font-mono"
              id="playoff-format-select"
            >
              <option value={TournamentFormat.SINGLE_ELIMINATION}>Single Elimination</option>
              <option value={TournamentFormat.DOUBLE_ELIMINATION}>Double Elimination</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-500 block">
              Seeding Method
            </label>
            <select
              value={playoffSeeding}
              onChange={(e) => setPlayoffSeeding(e.target.value)}
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-blue-600 transition font-mono"
              id="playoff-seeding-select"
            >
              <option value="preserve">Preserve Standings Order</option>
              <option value="random">Randomize Seeding</option>
              <option value="cross_group">Cross-Group Seeding (1st vs 2nd)</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-4 bg-slate-950/40 p-4 border border-slate-850 rounded-xl text-left justify-between">
          <div className="flex gap-2.5 items-center">
            <input
              type="checkbox"
              checked={includeThirdPlace}
              onChange={(e) => setIncludeThirdPlace(e.target.checked)}
              className="rounded border-slate-800 bg-slate-900 text-blue-600 outline-none focus:ring-0 focus:ring-offset-0"
              id="include-third-place"
            />
            <div>
              <label htmlFor="include-third-place" className="text-xs font-bold text-slate-300 block cursor-pointer select-none">Generate Third Place / Consolation Match</label>
              <span className="text-[10px] text-slate-500 leading-normal block mt-0.5">Appends a final loser faceoff round alongside grand finals.</span>
            </div>
          </div>
        </div>

        <div className="flex gap-3 justify-end items-center">
          {playoffStatus && (
            <span className="text-xs font-semibold text-emerald-400 font-mono animate-fadeIn">
              ✓ {playoffStatus}
            </span>
          )}
          <button
            onClick={handleGeneratePlayoffs}
            className="px-5 h-11 bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs rounded-xl shadow-lg transition flex items-center gap-2 cursor-pointer"
            id="btn-generate-playoffs"
          >
            <Plus className="w-4 h-4" /> Generate Playoff Brackets
          </button>
        </div>
      </div>

      {/* 4. MODALS (Add Stage) */}
      {showAddStageModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn" id="add-stage-modal-overlay">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl space-y-6 text-left">
            <h3 className="text-sm font-bold text-slate-100 font-sans tracking-tight">Configure New Tournament Stage</h3>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400 block">
                  Stage Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Stage 2 (Playoffs)"
                  value={newStageName}
                  onChange={(e) => setNewStageName(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2 text-xs text-slate-200 outline-none focus:border-blue-600 transition"
                  id="new-stage-name-input"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400 block">
                  Format
                </label>
                <select
                  value={newStageFormat}
                  onChange={(e) => {
                    const nextFormat = e.target.value as TournamentFormat;
                    setNewStageFormat(nextFormat);
                    if (nextFormat !== TournamentFormat.ROUND_ROBIN) {
                      setNewStageTiebreakers([]);
                    }
                  }}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2 text-xs text-slate-200 outline-none focus:border-blue-600 transition font-mono"
                  id="new-stage-format-select"
                >
                  <option value={TournamentFormat.SINGLE_ELIMINATION}>Single Elimination</option>
                  <option value={TournamentFormat.DOUBLE_ELIMINATION}>Double Elimination</option>
                  <option value={TournamentFormat.ROUND_ROBIN}>Round Robin</option>
                  <option value={TournamentFormat.SWISS}>Swiss</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400 block">
                  Default Match Format (Best of Series)
                </label>
                <select
                  value={newStageBestOf}
                  onChange={(e) => setNewStageBestOf(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2 text-xs text-slate-200 outline-none focus:border-blue-600 transition font-mono"
                  id="new-stage-bestof-select"
                >
                  <option value="Single Match">Single Match</option>
                  {isBestOfSupported && (
                    <>
                      <option value="BO1">Best Of 1 (BO1)</option>
                      <option value="BO3">Best Of 3 (BO3)</option>
                      <option value="BO5">Best Of 5 (BO5)</option>
                    </>
                  )}
                </select>
              </div>

              {newStageFormat === TournamentFormat.ROUND_ROBIN && (
                <RoundRobinTiebreakerSelector
                  compact
                  value={newStageTiebreakers}
                  onChange={setNewStageTiebreakers}
                  stageLabel={newStageName.trim() || "New Stage"}
                  idPrefix="add-stage-rr-tiebreaker"
                />
              )}
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-2">
              <button
                onClick={() => {
                  setShowAddStageModal(false);
                  setNewStageTiebreakers([]);
                }}
                className="w-full sm:w-auto h-11 px-5 bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-850 text-xs font-semibold rounded-xl transition cursor-pointer"
                id="btn-cancel-add-stage"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateStage}
                className="w-full sm:w-auto h-11 px-5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer"
                id="btn-confirm-add-stage"
              >
                Create Stage
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
