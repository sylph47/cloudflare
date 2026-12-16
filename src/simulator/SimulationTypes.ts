/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { TournamentFormat, Tournament, Participant, Match, Team } from "../types";

/**
 * Status of an active or completed simulation run.
 */
export enum SimulationStatus {
  IDLE = "IDLE",
  RUNNING = "RUNNING",
  COMPLETED = "COMPLETED",
  FAILED = "FAILED"
}

/**
 * Log severity levels within the simulator.
 */
export enum SimulationLogLevel {
  INFO = "INFO",
  WARN = "WARN",
  ERROR = "ERROR",
  DEBUG = "DEBUG"
}

/**
 * A single in-memory log entry.
 */
export interface SimulationLog {
  id: string;
  timestamp: string;
  level: SimulationLogLevel;
  message: string;
  matchId?: string;
  roundNumber?: number;
  stageId?: string;
}

/**
 * Configuration options for starting a tournament simulation.
 */
export interface SimulationConfig {
  tournamentId?: string;
  name: string;
  game?: string;
  format: TournamentFormat;
  participantCount: number;
  isTeamBased: boolean;
  grandFinalFormat?: "single" | "reset";
  groupsCount?: number;
  randomizeScores?: boolean;
  allowCompletedEdit?: boolean;
  seedMethod?: "Random" | "Linear" | "Snake";
  stagesConfig?: any[]; // For Multi-Stage
  teamSize?: number;
  substituteLimit?: number;
  arena?: string;
  arenaType?: string;
  competitionMode?: string;
  playersPerEntry?: number;
  rosterConfiguration?: any;
}

/**
 * Detailed statistic outputs from simulated tournaments.
 */
export interface SimulationStatistics {
  totalSimulations: number;
  successfulRuns: number;
  failedRuns: number;
  averageMatchesPlayed: number;
  participantsPerformance: Record<string, {
    wins: number;
    losses: number;
    points?: number;
    championships: number;
    runnerUps: number;
  }>;
}

/**
 * Error details in case of simulation failure.
 */
export interface SimulationFailure {
  error: string;
  step: string;
  stack?: string;
  partialTournament?: Tournament;
}

/**
 * Short-form metrics summarizing the result of a single simulation.
 */
export interface SimulationSummary {
  simulationId: string;
  durationMs: number;
  matchesPlayedCount: number;
  totalParticipants: number;
  championId?: string;
  championName?: string;
  runnerUpId?: string;
  runnerUpName?: string;
  validationPassed: boolean;
}

/**
 * Full output structure for a tournament simulation.
 */
export interface SimulationResult {
  simulationId: string;
  config: SimulationConfig;
  status: SimulationStatus;
  summary?: SimulationSummary;
  statistics?: SimulationStatistics;
  finalTournamentState?: Tournament;
  logs: SimulationLog[];
  failure?: SimulationFailure;
  initialTournamentState?: Tournament;
  playedMatchesList?: Array<{
    matchId: string;
    scoreA: number;
    scoreB: number;
    playerAName: string;
    playerBName: string;
  }>;
}

/**
 * Representation of a deterministic or re-runnable simulation replay setup.
 */
export interface SimulationReplay {
  simulationId: string;
  randomSeed: string;
  format: TournamentFormat;
  participantCount: number;
  timestamp: string;
  configuration: SimulationConfig;
}

