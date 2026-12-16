import {
  Tournament,
  TournamentFormat,
  TournamentStatus,
  Stage,
  StageParticipantSummary,
} from "../types";
import {
  tournamentService,
  AdvanceStageResponse,
} from "../services/api/tournament.service";
import { getGroupStandings } from "./bracketGenerator";

export interface AuthoritativeStageQualifierDisplay {
  id: string;
  name: string;
  seed?: number | null;
  sourceGroupName?: string | null;
  sourceRank?: number | null;
}

/**
 * Merges the authoritative backend advancement response (persisted TournamentStageParticipant rows
 * and updated currentStageId) into the refreshed tournament DTO without inventing matches locally.
 */
export function applyAdvancementResultToTournament(
  baseTournament: Tournament,
  advanceResult: AdvanceStageResponse
): Tournament {
  const qualifiedIds = (advanceResult.participants || [])
    .map((p) => p.registrationId)
    .filter(Boolean);

  const updatedStages = (baseTournament.stages || []).map((st) => {
    if (st.id === advanceResult.sourceStageId) {
      return {
        ...st,
        status: TournamentStatus.COMPLETED,
        qualifiedParticipantIds:
          st.qualifiedParticipantIds && st.qualifiedParticipantIds.length > 0
            ? st.qualifiedParticipantIds
            : qualifiedIds,
        qualifiedParticipants:
          st.qualifiedParticipants && st.qualifiedParticipants.length > 0
            ? st.qualifiedParticipants
            : advanceResult.participants,
      };
    }

    if (st.id === advanceResult.targetStageId) {
      const targetMatchFormat = (st.matchFormat ||
        st.ruleSet?.matchFormat ||
        advanceResult.targetMatchFormat ||
        undefined) as Stage["matchFormat"];
      return {
        ...st,
        matchFormat: targetMatchFormat,
        qualifiedParticipantIds: qualifiedIds,
        qualifiedParticipants: advanceResult.participants,
      };
    }

    return st;
  });

  return {
    ...baseTournament,
    currentStageId: advanceResult.currentStageId || advanceResult.targetStageId || baseTournament.currentStageId,
    stages: updatedStages.length > 0 ? updatedStages : baseTournament.stages,
  };
}

/**
 * Merges a freshly fetched backend tournament onto existing state without dropping
 * persisted stage qualifiers returned by POST /advance when GET /tournaments/:id
 * has not yet populated Stage 2+ bracket matches. Clears qualifiers cleanly if stages reset to SETUP.
 */
export function mergeTournamentPreservingStageQualifiers(
  existing: Tournament | undefined,
  fetched: Tournament
): Tournament {
  if (!existing) return fetched;

  if (!Array.isArray(fetched.stages) || fetched.stages.length === 0) {
    return { ...existing, ...fetched };
  }

  const sortedFetched = [...fetched.stages].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const mergedStages = fetched.stages.map((st) => {
    const prevMatch = existing.stages?.find((es) => es.id === st.id);
    if (!prevMatch) return st;

    const stOrderIdx = sortedFetched.findIndex((s) => s.id === st.id);
    const prevStageInFetched = stOrderIdx > 0 ? sortedFetched[stOrderIdx - 1] : undefined;
    const isStillProgressed =
      st.status === TournamentStatus.COMPLETED ||
      st.status === TournamentStatus.LIVE ||
      fetched.currentStageId === st.id ||
      prevStageInFetched?.status === TournamentStatus.COMPLETED;

    const hasFetchedIds = Array.isArray(st.qualifiedParticipantIds) && st.qualifiedParticipantIds.length > 0;
    const hasFetchedSummaries = Array.isArray(st.qualifiedParticipants) && st.qualifiedParticipants.length > 0;

    return {
      ...st,
      matchFormat: st.matchFormat || st.ruleSet?.matchFormat || prevMatch.matchFormat,
      ruleSet: st.ruleSet || prevMatch.ruleSet,
      qualifiedParticipantIds: hasFetchedIds
        ? st.qualifiedParticipantIds
        : (isStillProgressed ? prevMatch.qualifiedParticipantIds : st.qualifiedParticipantIds),
      qualifiedParticipants: hasFetchedSummaries
        ? st.qualifiedParticipants
        : (isStillProgressed ? prevMatch.qualifiedParticipants : st.qualifiedParticipants),
    };
  });

  return {
    ...existing,
    ...fetched,
    stages: mergedStages,
  };
}

/**
 * Executes authoritative backend group-stage finalization + stage advancement, then refreshes
 * the tournament from the backend. Never falls back to local seed sorting or client bracket generation.
 */
export async function runBackendStageAdvancement(
  tournamentId: string,
  options: {
    sourceStageId: string;
    targetStageId?: string;
    sourceStageStatus?: TournamentStatus;
    generateTargetBracket?: boolean;
  }
): Promise<{ advanceResult: AdvanceStageResponse; tournament: Tournament }> {
  const { sourceStageId, targetStageId, sourceStageStatus, generateTargetBracket } = options;

  if (sourceStageStatus !== TournamentStatus.COMPLETED) {
    await tournamentService.finalizeGroupStage(tournamentId, sourceStageId);
  }

  const advanceResult = await tournamentService.advanceStage(tournamentId, {
    sourceStageId,
    targetStageId,
  });

  if (generateTargetBracket) {
    const resolvedTargetId = advanceResult.targetStageId || targetStageId;
    await tournamentService.generateBracket(tournamentId, resolvedTargetId);
  }

  const refreshed = await tournamentService.getTournament(tournamentId);
  const merged = applyAdvancementResultToTournament(refreshed, advanceResult);

  return {
    advanceResult,
    tournament: merged,
  };
}

/**
 * Executes backend playoff propagation for GROUP_STAGE_PLAYOFFS or multi-stage Group -> Playoff transitions.
 * Never silently falls back to local calculation when the backend rejects or fails.
 */
export async function runBackendPlayoffPropagation(
  tournament: Tournament,
  options?: {
    sourceStageId?: string;
    targetStageId?: string;
  }
): Promise<{ tournament: Tournament; advanceResult?: AdvanceStageResponse }> {
  const isMultiStage =
    tournament.format === TournamentFormat.MULTI_STAGE &&
    Array.isArray(tournament.stages) &&
    tournament.stages.length > 1;

  if (isMultiStage && tournament.stages) {
    const sortedStages = [...tournament.stages].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const sourceStage =
      (options?.sourceStageId ? sortedStages.find((s) => s.id === options.sourceStageId) : undefined) ||
      sortedStages.find((s) => s.id === tournament.currentStageId && s.format === TournamentFormat.GROUP_STAGE_PLAYOFFS) ||
      sortedStages.find((s) => s.format === TournamentFormat.GROUP_STAGE_PLAYOFFS) ||
      sortedStages[0];

    const sourceIdx = sortedStages.findIndex((s) => s.id === sourceStage?.id);
    const targetStage =
      (options?.targetStageId ? sortedStages.find((s) => s.id === options.targetStageId) : undefined) ||
      (sourceIdx >= 0 ? sortedStages[sourceIdx + 1] : undefined);

    if (!sourceStage || !targetStage) {
      throw new Error("Could not resolve source and target stages for playoff advancement.");
    }

    if (sourceStage.status !== TournamentStatus.COMPLETED) {
      await tournamentService.finalizeGroupStage(tournament.id, sourceStage.id);
    }

    const advanceResult = await tournamentService.advanceStage(tournament.id, {
      sourceStageId: sourceStage.id,
      targetStageId: targetStage.id,
    });

    const targetHasBracket = Boolean(
      (targetStage.rounds && targetStage.rounds.length > 0) ||
      (targetStage.playoffRounds && targetStage.playoffRounds.length > 0)
    );

    if (!targetHasBracket) {
      await tournamentService.generateBracket(tournament.id, advanceResult.targetStageId || targetStage.id);
    }

    const refreshed = await tournamentService.getTournament(tournament.id);
    const merged = applyAdvancementResultToTournament(refreshed, advanceResult);
    return { tournament: merged, advanceResult };
  }

  await tournamentService.generatePlayoffs(tournament.id, true, options?.sourceStageId);
  const refreshed = await tournamentService.getTournament(tournament.id);
  const hasPlayoffs = Boolean(
    refreshed?.playoffRounds &&
    refreshed.playoffRounds.length > 0 &&
    refreshed.playoffRounds[0]?.matches?.some((m) => m.playerAId || m.playerBId)
  );
  if (!hasPlayoffs) {
    throw new Error("Server did not return populated playoff bracket data after generation.");
  }
  return { tournament: refreshed };
}

/**
 * Resolves qualifiers to display for a stage using backend-persisted qualifiers first,
 * then group standings top-N — never blind registration-order slicing.
 */
export function resolveAuthoritativeStageQualifiers(
  tournament: Tournament,
  stage: Stage
): {
  qualifiers: AuthoritativeStageQualifierDisplay[];
  isFinalized: boolean;
  hasStandingsData: boolean;
} {
  const findParticipant = (regId: string) =>
    tournament.participants.find((p) => p.id === regId || p.registrationId === regId);

  // 1. Persisted detailed summaries returned from /advance or backend stage participants
  if (Array.isArray(stage.qualifiedParticipants) && stage.qualifiedParticipants.length > 0) {
    const sorted = [...stage.qualifiedParticipants].sort(
      (a, b) => (a.seed ?? Number.MAX_SAFE_INTEGER) - (b.seed ?? Number.MAX_SAFE_INTEGER)
    );
    return {
      isFinalized: true,
      hasStandingsData: true,
      qualifiers: sorted.map((sp: StageParticipantSummary) => {
        const matchPart = findParticipant(sp.registrationId);
        return {
          id: sp.registrationId,
          name: sp.playerName || matchPart?.name || matchPart?.displayName || "Qualified Competitor",
          seed: sp.seed ?? matchPart?.seed ?? null,
          sourceGroupName: sp.sourceGroupName ?? null,
          sourceRank: sp.sourceRank ?? null,
        };
      }),
    };
  }

  // 2. Persisted IDs stored on stage (either from source stage or target stage)
  const sortedStages = [...(tournament.stages || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const stageIdx = sortedStages.findIndex((s) => s.id === stage.id);
  const prevStage = stageIdx > 0 ? sortedStages[stageIdx - 1] : undefined;
  const nextStage = stageIdx >= 0 ? sortedStages[stageIdx + 1] : undefined;

  const idList =
    (Array.isArray(stage.qualifiedParticipantIds) && stage.qualifiedParticipantIds.length > 0
      ? stage.qualifiedParticipantIds
      : undefined) ||
    (stage.status === TournamentStatus.COMPLETED &&
    nextStage &&
    Array.isArray(nextStage.qualifiedParticipantIds) &&
    nextStage.qualifiedParticipantIds.length > 0
      ? nextStage.qualifiedParticipantIds
      : undefined) ||
    (stage.participantSource === "previous_stage" &&
    prevStage?.status === TournamentStatus.COMPLETED &&
    Array.isArray(prevStage.qualifiedParticipantIds) &&
    prevStage.qualifiedParticipantIds.length > 0
      ? prevStage.qualifiedParticipantIds
      : undefined);

  if (idList && idList.length > 0) {
    return {
      isFinalized: true,
      hasStandingsData: true,
      qualifiers: idList.map((id, idx) => {
        const matchPart = findParticipant(id);
        return {
          id,
          name: matchPart?.name || matchPart?.displayName || `Qualifier ${idx + 1}`,
          seed: idx + 1,
        };
      }),
    };
  }

  // 3. Authoritative group standings preview (or finalized previous stage standings after reload)
  const standingsSourceStage =
    (stage.groups && stage.groups.length > 0) || stageIdx <= 0
      ? stage
      : stage.participantSource === "previous_stage" && prevStage?.status === TournamentStatus.COMPLETED
        ? prevStage
        : stage;
  const sourceIdx = sortedStages.findIndex((s) => s.id === standingsSourceStage.id);
  const stageGroups =
    (standingsSourceStage.groups && standingsSourceStage.groups.length > 0 ? standingsSourceStage.groups : undefined) ||
    (tournament.groups || []).filter((g) => (g.stageId ? g.stageId === standingsSourceStage.id : sourceIdx <= 0));

  if (stageGroups.length > 0 && (standingsSourceStage.id === stage.id || stage.participantSource === "previous_stage")) {
    const qPerGroup =
      standingsSourceStage.qualifiersPerGroup ||
      standingsSourceStage.ruleSet?.qualifiersPerGroup ||
      standingsSourceStage.options?.qualifiersPerGroup ||
      tournament.qualifiersPerGroup ||
      2;

    const computedQualifiers: AuthoritativeStageQualifierDisplay[] = [];
    let anyPlayed = false;

    for (const group of stageGroups) {
      const backendStandings = Array.isArray((group as any).standings) ? (group as any).standings : null;
      const standings = backendStandings && backendStandings.length > 0
        ? [...backendStandings].sort((a: any, b: any) => (a.currentRank ?? 99) - (b.currentRank ?? 99))
        : getGroupStandings(group, tournament.participants, tournament);

      if (standings.some((s: any) => (s.played ?? s.gamesPlayed ?? 0) > 0)) {
        anyPlayed = true;
      }

      standings.slice(0, qPerGroup).forEach((st: any, rankIdx: number) => {
        const regId = st.id || st.registrationId;
        if (!regId) return;
        const matchPart = findParticipant(regId);
        computedQualifiers.push({
          id: regId,
          name: st.name || matchPart?.name || "Participant",
          seed: rankIdx + 1,
          sourceGroupName: group.name,
          sourceRank: st.currentRank ?? rankIdx + 1,
        });
      });
    }

    return {
      isFinalized: stage.status === TournamentStatus.COMPLETED,
      hasStandingsData: anyPlayed,
      qualifiers: anyPlayed ? computedQualifiers : [],
    };
  }

  return {
    isFinalized: stage.status === TournamentStatus.COMPLETED,
    hasStandingsData: false,
    qualifiers: [],
  };
}
