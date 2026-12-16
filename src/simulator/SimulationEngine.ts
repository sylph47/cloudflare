/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { 
  Tournament, 
  Participant, 
  Team, 
  UserProfile, 
  UserRole, 
  TournamentStatus, 
  TournamentFormat,
  MatchStatus,
  Round
} from "../types";
import { 
  SimulationConfig, 
  SimulationResult, 
  SimulationStatus, 
  SimulationSummary,
  SimulationLogLevel,
  SimulationFailure,
  SimulationStatistics
} from "./SimulationTypes";
import { SimulationLogger } from "./SimulationLogger";
import { SimulationValidator, ValidationReport } from "./SimulationValidator";
import { TournamentEngineFactory } from "../utils/tournamentEngine";
import { Match } from "../types";

const FIRST_NAMES = [
  "Alex", "Sam", "Chris", "Jordan", "Taylor", "Morgan", "Casey", "Riley", "Jamie", "Robin", 
  "Jesse", "Kim", "Danny", "Pat", "Kelly", "Terry", "Avery", "Drew", "Skyler", "Logan"
];

const LAST_NAMES = [
  "Smith", "Jones", "Miller", "Davis", "Garcia", "Rodriguez", "Wilson", "Martinez", "Anderson", "Taylor", 
  "Thomas", "Hernandez", "Moore", "Martin", "Jackson", "Thompson", "White", "Lopez", "Lee", "Harris"
];

const COUNTRIES = [
  "USA", "Canada", "UK", "Germany", "France", "Japan", "South Korea", "Sweden", 
  "Brazil", "India", "Australia", "Singapore", "Denmark", "Spain", "Italy"
];

const GAMES = [
  "Valorant", "League of Legends", "Counter-Strike 2", "Rocket League", 
  "Street Fighter 6", "Overwatch 2", "Apex Legends", "Dota 2"
];

const TEAM_ADJECTIVES = [
  "Apex", "Nexus", "Quantum", "Shadow", "Celestial", "Vortex", "Frost", "Blaze", 
  "Omega", "Alpha", "Sovereign", "Eclipse", "Rogue", "Iron", "Storm", "Phoenix"
];

const TEAM_NOUNS = [
  "Gaming", "Esports", "Squad", "Titans", "Knights", "Warriors", "Dragons", "Ninjas", 
  "Reapers", "Legends", "Syndicate", "United", "Vipers", "Wolves", "Ghosts"
];

/**
 * Deterministic Pseudo-Random Number Generator.
 */
class SeededRandom {
  private seed: number;

  constructor(seedStr: string) {
    this.seed = this.hashString(seedStr);
  }

  private hashString(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash |= 0;
    }
    return Math.abs(hash) || 123456789;
  }

  public next(): number {
    let t = this.seed += 0x6D2B79F5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  public nextInt(min: number, max: number): number {
    return Math.floor(this.next() * (max - min)) + min;
  }

  public pick<T>(arr: T[]): T {
    const idx = this.nextInt(0, arr.length);
    return arr[idx];
  }
}

/**
 * Highly isolated recursive deep cloner for in-memory object arrays.
 */
function deepClone<T>(obj: T): T {
  if (obj === null || typeof obj !== "object") {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(item => deepClone(item)) as any;
  }
  const cloned: any = {};
  for (const key of Object.keys(obj)) {
    cloned[key] = deepClone((obj as any)[key]);
  }
  return cloned;
}

/**
 * Foundation controller for the Tournament Simulation Framework.
 * Operates strictly in-memory without Firebase/Firestore dependencies, ensuring
 * that simulated tournament workflows never affect production databases.
 */
export class TournamentSimulationEngine {
  public logger: SimulationLogger;
  public validator: SimulationValidator;
  public currentSeed: string = "default-sim-seed";
  public lastValidationReport?: ValidationReport;
  public validationFailures: Array<{
    reason: string;
    matchId?: string;
    round?: string | number;
    participantIds?: string[];
    simulationSeed: string;
  }> = [];

  constructor() {
    this.logger = new SimulationLogger();
    this.validator = new SimulationValidator();
  }

  /**
   * Generates a bracket using the production engines and validates its structure.
   */
  public generateBracket(config: SimulationConfig, seed?: string): Tournament {
    const activeSeed = seed || config.tournamentId || "bracket-seed-" + Date.now();
    this.currentSeed = activeSeed;
    const startTime = Date.now();

    // 1. Generate mock tournament
    const baseTournament = this.generateTournament(config, activeSeed);

    // 2. Clone tournament
    const clonedTournament = this.cloneTournament(baseTournament);

    // 3. Resolve engine using TournamentEngineFactory
    const format = clonedTournament.format;
    this.logger.addLog(SimulationLogLevel.INFO, `Resolving tournament engine for format: ${format}`, { stageId: clonedTournament.id });
    
    const engine = TournamentEngineFactory.getEngine(format);
    this.logger.addLog(SimulationLogLevel.INFO, `Engine selected: ${engine.constructor.name}`, { stageId: clonedTournament.id });

    // 4. Call engine.generateBracket()
    const options: any = {
      grandFinalFormat: config.grandFinalFormat || 'reset',
      groupsCount: config.groupsCount,
      ...config
    };

    const genResult = engine.generateBracket(clonedTournament.participants, options);
    this.logger.addLog(SimulationLogLevel.INFO, `Bracket generated by engine.`, { stageId: clonedTournament.id });

    // Apply generation results to clonedTournament
    clonedTournament.rounds = genResult.rounds || [];
    clonedTournament.groups = genResult.groups || [];
    clonedTournament.stages = genResult.stages || [];
    clonedTournament.currentStageId = genResult.currentStageId;
    if (genResult.playoffRounds) {
      (clonedTournament as any).playoffRounds = genResult.playoffRounds;
    }

    // 5. Validate returned tournament
    const validationReport = this.validator.validateBracketStructure(clonedTournament);
    this.lastValidationReport = validationReport;

    const durationMs = Date.now() - startTime;

    // Collect counts for logs
    const roundsCount = clonedTournament.rounds.length;
    let matchesCount = 0;
    clonedTournament.rounds.forEach(r => matchesCount += r.matches?.length || 0);
    clonedTournament.groups?.forEach(g => {
      g.rounds?.forEach(r => matchesCount += r.matches?.length || 0);
    });
    clonedTournament.stages?.forEach(s => {
      s.rounds?.forEach(r => matchesCount += r.matches?.length || 0);
      s.groups?.forEach(g => {
        g.rounds?.forEach(r => matchesCount += r.matches?.length || 0);
      });
    });

    if (validationReport.isValid) {
      this.logger.addLog(
        SimulationLogLevel.INFO,
        `Validation passed. Bracket structure is 100% valid. Duration: ${durationMs}ms. Rounds: ${roundsCount}. Matches: ${matchesCount}.`,
        { stageId: clonedTournament.id }
      );
    } else {
      this.logger.addLog(
        SimulationLogLevel.ERROR,
        `Validation failed. Errors: ${validationReport.errors.join("; ")}`,
        { stageId: clonedTournament.id }
      );

      // 6. Store validation report / failures
      // Store: reason, match id, round, participant ids, simulation seed
      for (const error of validationReport.errors) {
        let matchId: string | undefined;
        let round: string | number | undefined;
        let participantIds: string[] | undefined;

        const matchIdMatch = error.match(/match[\s\-]+([a-zA-Z0-9\-]+)/i);
        if (matchIdMatch) {
          matchId = matchIdMatch[1];
        }

        const roundMatch = error.match(/round[\s\-]+([a-zA-Z0-9\-]+)/i);
        if (roundMatch) {
          round = roundMatch[1];
        }

        const participantMatch = error.match(/([a-zA-Z0-9\-]{4,})/g);
        if (participantMatch) {
          participantIds = participantMatch.filter(id => id.startsWith('p-') || id.startsWith('user-') || id.startsWith('team-'));
        }

        this.validationFailures.push({
          reason: error,
          matchId,
          round,
          participantIds,
          simulationSeed: activeSeed
        });
      }
    }

    return clonedTournament;
  }

  /**
   * Main driver to run a full configuration setup and return simulated results.
   */
  public async run(config: SimulationConfig): Promise<SimulationResult> {
    return this.runSingle(config);
  }

  /**
   * Executes a single tournament simulation scenario from setup to championship.
   */
  public async runSingle(config: SimulationConfig): Promise<SimulationResult> {
    const startTime = Date.now();
    const simulationId = "sim-" + Math.random().toString(36).substring(2, 11);
    const activeSeed = config.tournamentId || "seed-" + Date.now();
    this.currentSeed = activeSeed;
    
    this.clearLogs();
    this.logger.addLog(SimulationLogLevel.INFO, `Starting simulation ${simulationId} with seed: ${activeSeed}`, { stageId: config.tournamentId });

    let clonedTournament: Tournament | undefined;
    try {
      // 1. Generate tournament structure & initial bracket
      clonedTournament = this.generateBracket(config, activeSeed);
      const initialTournamentState = deepClone(clonedTournament);
      const playedMatchesList: Array<{
        matchId: string;
        scoreA: number;
        scoreB: number;
        playerAName: string;
        playerBName: string;
      }> = [];
      
      const initialReport = this.lastValidationReport;
      if (!initialReport || !initialReport.isValid) {
        throw new Error(`Failed to generate a valid starting bracket. Errors: ${initialReport?.errors.join("; ")}`);
      }

      const format = clonedTournament.format;
      const engine = TournamentEngineFactory.getEngine(format);

      // Helper to convert initial and subsequent PENDING matches with both competitors assigned to READY
      const readyInitialMatches = (tournament: Tournament) => {
        const visitMatches = (matches: Match[]) => {
          matches.forEach(m => {
            if (m.status === MatchStatus.PENDING) {
              const hasA = m.playerAId && m.playerAId !== "TBD" && m.playerAId !== "BYE";
              const hasB = m.playerBId && m.playerBId !== "TBD" && m.playerBId !== "BYE";
              if (hasA && hasB) {
                m.status = MatchStatus.READY;
              }
            }
          });
        };
        if (tournament.rounds) {
          tournament.rounds.forEach(r => visitMatches(r.matches || []));
        }
        if (tournament.groups) {
          tournament.groups.forEach(g => {
            if (g.rounds) {
              g.rounds.forEach(r => visitMatches(r.matches || []));
            }
          });
        }
        if (tournament.stages) {
          tournament.stages.forEach(s => {
            if (s.rounds) {
              s.rounds.forEach(r => visitMatches(r.matches || []));
            }
            if (s.groups) {
              s.groups.forEach(g => {
                if (g.rounds) {
                  g.rounds.forEach(r => visitMatches(r.matches || []));
                }
              });
            }
            if ((s as any).playoffRounds) {
              (s as any).playoffRounds.forEach((r: any) => visitMatches(r.matches || []));
            }
          });
        }
        const pRounds = (tournament as any).playoffRounds || [];
        pRounds.forEach((r: any) => visitMatches(r.matches || []));
      };

      // 4. Start tournament
      clonedTournament.status = TournamentStatus.LIVE;
      (clonedTournament as any).lifecycleState = 'LIVE';
      clonedTournament.isPaused = false;
      if (clonedTournament.stages && clonedTournament.stages.length > 0) {
        clonedTournament.stages = clonedTournament.stages.map((s, idx) => {
          if (idx === 0) {
            return { ...s, status: TournamentStatus.LIVE };
          }
          return s;
        });
      }

      // 5. Convert initial matches: PENDING with both competitors assigned -> READY
      readyInitialMatches(clonedTournament);

      let iteration = 0;
      const maxIterations = 1000;
      let matchesPlayedCount = 0;

      while (iteration < maxIterations) {
        iteration++;
        
        // Collect matches recursively from rounds, groups, stages, playoffRounds
        const allMatches: Match[] = [];
        
        const rounds = clonedTournament.rounds || [];
        rounds.forEach(r => allMatches.push(...(r.matches || [])));

        const groups = clonedTournament.groups || [];
        groups.forEach(g => {
          const gRounds = g.rounds || [];
          gRounds.forEach(r => allMatches.push(...(r.matches || [])));
        });

        const stages = clonedTournament.stages || [];
        stages.forEach(s => {
          const sRounds = s.rounds || [];
          sRounds.forEach(r => allMatches.push(...(r.matches || [])));
          const sGroups = s.groups || [];
          sGroups.forEach(g => {
            const gRounds = g.rounds || [];
            gRounds.forEach(r => allMatches.push(...(r.matches || [])));
          });
        });

        // Playoff rounds can also be at the root of the tournament
        const playoffRounds: Round[] = (clonedTournament as any).playoffRounds || [];
        playoffRounds.forEach(r => allMatches.push(...(r.matches || [])));

        // Deduplicate collected matches by unique match.id, preserving first occurrence and ignoring subsequent duplicates
        const uniqueMatches: Match[] = [];
        const seenIds = new Set<string>();
        const duplicateCounts = new Map<string, number>();

        allMatches.forEach(match => {
          if (!match.id) {
            uniqueMatches.push(match);
            return;
          }
          if (seenIds.has(match.id)) {
            duplicateCounts.set(match.id, (duplicateCounts.get(match.id) || 0) + 1);
          } else {
            seenIds.add(match.id);
            uniqueMatches.push(match);
          }
        });

        if (duplicateCounts.size > 0) {
          duplicateCounts.forEach((count, matchId) => {
            this.logger.addLog(
              SimulationLogLevel.WARN,
              `Duplicate match ID detected. Simulation ID: ${simulationId}, Duplicate Match ID: ${matchId}, Number of duplicates removed: ${count}`,
              { stageId: clonedTournament!.id, matchId }
            );
          });
        }

        // Filter playable matches (status is PENDING, READY, SCHEDULED, LIVE AND both players exist/assigned)
        const playableMatches = uniqueMatches.filter(m => {
          const statusOk = [
            MatchStatus.PENDING,
            MatchStatus.READY,
            MatchStatus.SCHEDULED,
            MatchStatus.LIVE
          ].includes(m.status);

          const playerAOk = !!m.playerAId && m.playerAId !== "TBD" && m.playerAId !== "BYE";
          const playerBOk = !!m.playerBId && m.playerBId !== "TBD" && m.playerBId !== "BYE";
          
          return statusOk && playerAOk && playerBOk;
        });

        if (playableMatches.length === 0) {
          break;
        }

        this.logger.addLog(SimulationLogLevel.INFO, `Round/Iteration ${iteration}: Playing ${playableMatches.length} matches.`, { stageId: clonedTournament.id });

        for (const match of playableMatches) {
          const playerAName = match.playerAName || "TBD";
          const playerBName = match.playerBName || "TBD";

          // Simulate realistic score
          const scoreObj = this.randomScore();
          const scoreA = scoreObj.scoreA;
          const scoreB = scoreObj.scoreB;

          // 6. Execute matches through production match completion flow: reportMatch
          const result = engine.reportMatch(clonedTournament, match.id, scoreA, scoreB, {
            allowCompletedEdit: config.allowCompletedEdit
          });

          playedMatchesList.push({
            matchId: match.id,
            scoreA,
            scoreB,
            playerAName,
            playerBName
          });

          // Reload tournament state / update clonedTournament fields from the report result
          clonedTournament.rounds = result.rounds || [];
          clonedTournament.groups = result.groups;
          clonedTournament.stages = result.stages || [];
          clonedTournament.currentStageId = result.currentStageId;
          if (result.playoffRounds) {
            (clonedTournament as any).playoffRounds = result.playoffRounds;
          } else {
            delete (clonedTournament as any).playoffRounds;
          }
          if (result.championId) {
            clonedTournament.championId = result.championId;
          }
          if (result.runnerUpId) {
            clonedTournament.runnerUpId = result.runnerUpId;
          }
          if (result.placements) {
            clonedTournament.placements = result.placements;
          }
          if (result.participantPlacements) {
            clonedTournament.participantPlacements = result.participantPlacements;
          }

          matchesPlayedCount++;
          
          const winnerName = scoreA > scoreB ? playerAName : playerBName;
          this.logger.addLog(
            SimulationLogLevel.DEBUG,
            `Match ${match.id} played: ${playerAName} vs ${playerBName} (${scoreA}-${scoreB}). Winner: ${winnerName}`,
            { stageId: clonedTournament.id, matchId: match.id }
          );
        }

        // After each round: reload/ready any new matches that are now assigned
        readyInitialMatches(clonedTournament);
      }

      if (iteration >= maxIterations) {
        throw new Error("Simulation exceeded maximum loop safety ceiling (deadlock or infinite loop).");
      }

      // Determine if the tournament successfully completed based on format
      let isSuccess = false;
      let failureReason = "";

      if (format === TournamentFormat.SINGLE_ELIMINATION) {
        if (clonedTournament.championId) {
          isSuccess = true;
        } else {
          failureReason = "Single Elimination simulation finished but no champion exists.";
        }
      } else if (format === TournamentFormat.DOUBLE_ELIMINATION) {
        if (clonedTournament.championId) {
          isSuccess = true;
        } else {
          failureReason = "Double Elimination simulation finished but no champion exists.";
        }
      } else if (format === TournamentFormat.SWISS) {
        const allSwissMatches = clonedTournament.rounds.flatMap(r => r.matches || []);
        const uncompleted = allSwissMatches.filter(m => m.status !== MatchStatus.COMPLETED);
        if (uncompleted.length === 0 && clonedTournament.rounds.length > 0) {
          isSuccess = true;
        } else {
          failureReason = `Swiss simulation finished but has ${uncompleted.length} uncompleted matches or 0 rounds.`;
        }
      } else if (format === TournamentFormat.ROUND_ROBIN) {
        const allRRMatches = clonedTournament.rounds.flatMap(r => r.matches || []);
        const uncompleted = allRRMatches.filter(m => m.status !== MatchStatus.COMPLETED);
        if (uncompleted.length === 0 && clonedTournament.rounds.length > 0) {
          isSuccess = true;
        } else {
          failureReason = `Round Robin simulation finished but has ${uncompleted.length} uncompleted matches.`;
        }
      } else if (format === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
        const allGroupMatches: Match[] = [];
        clonedTournament.groups?.forEach(g => {
          g.rounds?.forEach(r => allGroupMatches.push(...(r.matches || [])));
        });
        clonedTournament.rounds?.forEach(r => allGroupMatches.push(...(r.matches || [])));
        const uncompleted = allGroupMatches.filter(m => m.status !== MatchStatus.COMPLETED);
        if (uncompleted.length === 0) {
          isSuccess = true;
        } else {
          failureReason = `Group stage/Playoffs finished but has ${uncompleted.length} uncompleted matches.`;
        }
      } else if (format === TournamentFormat.MULTI_STAGE) {
        const isComplete = engine.isTournamentComplete(clonedTournament);
        if (isComplete || clonedTournament.championId) {
          isSuccess = true;
        } else {
          failureReason = "Multi-Stage simulation finished but tournament is not complete.";
        }
      } else {
        const isComplete = engine.isTournamentComplete(clonedTournament);
        if (isComplete) {
          isSuccess = true;
        } else {
          failureReason = "Tournament is not complete.";
        }
      }

      if (clonedTournament.status === TournamentStatus.LIVE && !isSuccess) {
        throw new Error(`Simulation failed: Tournament remains LIVE. Reason: ${failureReason}`);
      }

      if (!isSuccess) {
        throw new Error(`Simulation failed: ${failureReason}`);
      }

      clonedTournament.status = TournamentStatus.COMPLETED;

      const championId = clonedTournament.championId;
      const runnerUpId = clonedTournament.runnerUpId;
      let championName = "";
      let runnerUpName = "";

      if (championId) {
        const champ = clonedTournament.participants.find(p => p.id === championId);
        championName = champ?.name || championId;
      }
      if (runnerUpId) {
        const rUp = clonedTournament.participants.find(p => p.id === runnerUpId);
        runnerUpName = rUp?.name || runnerUpId;
      }

      // Validate finished tournament
      const finalReport = this.validate(clonedTournament);
      if (finalReport.isValid) {
        this.logger.addLog(SimulationLogLevel.INFO, `Tournament validated successfully! Integrity check: PASS.`, { stageId: clonedTournament.id });
      } else {
        this.logger.addLog(SimulationLogLevel.ERROR, `Tournament validation failed! Errors: ${finalReport.errors.join("; ")}`, { stageId: clonedTournament.id });
      }

      const durationMs = Date.now() - startTime;

      const summary: SimulationSummary = {
        simulationId,
        durationMs,
        matchesPlayedCount,
        totalParticipants: clonedTournament.participants.length,
        championId,
        championName,
        runnerUpId,
        runnerUpName,
        validationPassed: finalReport.isValid
      };

      // Compile stats for this single run
      const performance: Record<string, any> = {};
      clonedTournament.participants.forEach(p => {
        let wins = 0;
        let losses = 0;
        
        const rounds = clonedTournament.rounds || [];
        rounds.forEach(r => {
          r.matches?.forEach(m => {
            if (m.status === MatchStatus.COMPLETED) {
              if (m.playerAId === p.id) {
                if (m.winnerId === p.id) wins++; else losses++;
              } else if (m.playerBId === p.id) {
                if (m.winnerId === p.id) wins++; else losses++;
              }
            }
          });
        });
        
        clonedTournament.groups?.forEach(g => {
          g.rounds?.forEach(r => {
            r.matches?.forEach(m => {
              if (m.status === MatchStatus.COMPLETED) {
                if (m.playerAId === p.id) {
                  if (m.winnerId === p.id) wins++; else losses++;
                } else if (m.playerBId === p.id) {
                  if (m.winnerId === p.id) wins++; else losses++;
                }
              }
            });
          });
        });

        clonedTournament.stages?.forEach(s => {
          const checkMatches = (mList: Match[]) => {
            mList.forEach(m => {
              if (m.status === MatchStatus.COMPLETED) {
                if (m.playerAId === p.id) {
                  if (m.winnerId === p.id) wins++; else losses++;
                } else if (m.playerBId === p.id) {
                  if (m.winnerId === p.id) wins++; else losses++;
                }
              }
            });
          };

          s.rounds?.forEach(r => checkMatches(r.matches || []));
          s.groups?.forEach(g => g.rounds?.forEach(r => checkMatches(r.matches || [])));
          if ((s as any).playoffRounds) {
            (s as any).playoffRounds.forEach((r: any) => checkMatches(r.matches || []));
          }
        });

        performance[p.name] = {
          wins,
          losses,
          championships: p.id === championId ? 1 : 0,
          runnerUps: p.id === runnerUpId ? 1 : 0
        };
      });

      const statistics: SimulationStatistics = {
        totalSimulations: 1,
        successfulRuns: 1,
        failedRuns: 0,
        averageMatchesPlayed: matchesPlayedCount,
        participantsPerformance: performance
      };

      return {
        simulationId,
        config,
        status: SimulationStatus.COMPLETED,
        summary,
        statistics,
        finalTournamentState: clonedTournament,
        logs: this.logger.getLogs(),
        initialTournamentState,
        playedMatchesList
      };

    } catch (err: any) {
      const durationMs = Date.now() - startTime;
      this.logger.addLog(SimulationLogLevel.ERROR, `Simulation failed: ${err.message}`, { stageId: config.tournamentId });

      const failure: SimulationFailure = {
        error: err.message,
        step: "Execution",
        stack: err.stack,
        partialTournament: clonedTournament
      };

      return {
        simulationId,
        config,
        status: SimulationStatus.FAILED,
        logs: this.logger.getLogs(),
        failure
      };
    }
  }

  /**
   * Runs a batch of multiple tournaments to compile aggregated performance statistics and stress-test routing.
   */
  public async runBatch(config: SimulationConfig, iterations: number): Promise<SimulationResult[]> {
    const results: SimulationResult[] = [];
    const baseSeed = config.tournamentId || "batch-seed-" + Date.now();
    
    for (let i = 0; i < iterations; i++) {
      const runSeed = `${baseSeed}-run-${i}`;
      const runConfig = {
        ...config,
        tournamentId: `${config.tournamentId || "sim-t"}-run-${i}`
      };
      
      const res = await this.runSingle({
        ...runConfig,
        tournamentId: runConfig.tournamentId
      });
      results.push(res);
    }
    
    return results;
  }

  /**
   * Creates an in-memory deep copy of a tournament object to prevent mutating live states.
   */
  public cloneTournament(tournament: Tournament): Tournament {
    const clone = deepClone(tournament);
    this.logger.addLog(SimulationLogLevel.INFO, "Clone created", { stageId: tournament.id });

    const validation = this.validator.validateCloneIntegrity(tournament, clone);
    if (validation.isValid) {
      this.logger.addLog(
        SimulationLogLevel.INFO,
        "Clone validated successfully. Isolation complete.",
        { stageId: tournament.id }
      );
    } else {
      this.logger.addLog(
        SimulationLogLevel.ERROR,
        `Clone failed validation. Details: ${validation.errors.join("; ")}`,
        { stageId: tournament.id }
      );
    }

    return clone;
  }

  /**
   * Generates mock participants in-memory with custom approving and check-in options.
   */
  public generateParticipants(count: number, prefix = "Sim Player", seed?: string): Participant[] {
    const activeSeed = seed || this.currentSeed;
    const rng = new SeededRandom(activeSeed + "-participants");
    const participants: Participant[] = [];
    const safeCount = Math.min(Math.max(count, 2), 128);

    for (let i = 0; i < safeCount; i++) {
      const firstName = rng.pick(FIRST_NAMES);
      const lastName = rng.pick(LAST_NAMES);
      const name = `${prefix} ${firstName} ${lastName}`;
      const username = `${firstName.toLowerCase()}_${lastName.toLowerCase()}_${rng.nextInt(100, 999)}`;
      const country = rng.pick(COUNTRIES);
      const avatarSeed = `avatar-${rng.nextInt(1, 10000)}`;

      const user: UserProfile = {
        id: `user-sim-${i}-${rng.nextInt(10000, 99999)}`,
        name,
        email: `${username}@example.com`,
        username,
        country,
        avatarUrl: `https://api.dicebear.com/7.x/adventurer/svg?seed=${avatarSeed}`,
        role: UserRole.PLAYER,
        wins: 0,
        losses: 0,
        tournamentsPlayedCount: 0,
        isMock: true,
        joinedDate: new Date().toISOString()
      };

      participants.push({
        id: `p-sim-${i}-${rng.nextInt(10000, 99999)}`,
        name,
        email: user.email,
        registrationApproved: true,
        registrationStatus: "Approved",
        seed: i + 1,
        checkedIn: true,
        checkedInAt: new Date().toISOString(),
        registeredAt: new Date().toISOString(),
        isEligible: true,
        isMock: true,
        players: [user]
      });
    }

    return participants;
  }

  /**
   * Generates mock teams in-memory for team-based tournament types.
   */
  public generateTeams(count: number, teamSize = 5, seed?: string, substituteLimit = 0): Team[] {
    const activeSeed = seed || this.currentSeed;
    const rng = new SeededRandom(activeSeed + "-teams");
    const teams: Team[] = [];
    const safeCount = Math.min(Math.max(count, 2), 128);

    for (let i = 0; i < safeCount; i++) {
      const adj = rng.pick(TEAM_ADJECTIVES);
      const noun = rng.pick(TEAM_NOUNS);
      const teamName = `${adj} ${noun}`;
      const tag = (adj.slice(0, 2) + noun.slice(0, 1)).toUpperCase();

      const players: UserProfile[] = [];
      for (let j = 0; j < teamSize; j++) {
        const firstName = rng.pick(FIRST_NAMES);
        const lastName = rng.pick(LAST_NAMES);
        const playerName = `${firstName} ${lastName}`;
        const username = `${firstName.toLowerCase()}_${lastName.toLowerCase()}_${rng.nextInt(100, 999)}`;
        const country = rng.pick(COUNTRIES);
        const avatarSeed = `avatar-${rng.nextInt(1, 10000)}`;

        players.push({
          id: `user-team-${i}-${j}-${rng.nextInt(10000, 99999)}`,
          name: playerName,
          email: `${username}@example.com`,
          username,
          country,
          avatarUrl: `https://api.dicebear.com/7.x/adventurer/svg?seed=${avatarSeed}`,
          role: UserRole.PLAYER,
          wins: 0,
          losses: 0,
          tournamentsPlayedCount: 0,
          isMock: true,
          joinedDate: new Date().toISOString()
        });
      }

      const substitutePlayers: UserProfile[] = [];
      for (let j = 0; j < substituteLimit; j++) {
        const firstName = rng.pick(FIRST_NAMES);
        const lastName = rng.pick(LAST_NAMES);
        const playerName = `${firstName} ${lastName}`;
        const username = `${firstName.toLowerCase()}_${lastName.toLowerCase()}_${rng.nextInt(100, 999)}`;
        const country = rng.pick(COUNTRIES);
        const avatarSeed = `avatar-${rng.nextInt(1, 10000)}`;

        substitutePlayers.push({
          id: `user-team-sub-${i}-${j}-${rng.nextInt(10000, 99999)}`,
          name: playerName,
          email: `${username}@example.com`,
          username,
          country,
          avatarUrl: `https://api.dicebear.com/7.x/adventurer/svg?seed=${avatarSeed}`,
          role: UserRole.PLAYER,
          wins: 0,
          losses: 0,
          tournamentsPlayedCount: 0,
          isMock: true,
          joinedDate: new Date().toISOString()
        });
      }

      const captain = players[0];

      teams.push({
        id: `team-sim-${i}-${rng.nextInt(10000, 99999)}`,
        name: teamName,
        teamName,
        tag,
        captainId: captain.id,
        players,
        substitutePlayers,
        memberNames: [...players.map(p => p.name), ...substitutePlayers.map(p => p.name)],
        teamSize,
        substituteLimit,
        registrationApproved: true,
        checkedIn: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isMock: true,
        seed: i + 1
      });
    }

    return teams;
  }

  /**
   * Generates a complete Tournament object.
   */
  public generateTournament(config: SimulationConfig, seed?: string): Tournament {
    const activeSeed = seed || config.tournamentId || "seed-" + Date.now();
    this.currentSeed = activeSeed;
    const startTime = Date.now();

    const rng = new SeededRandom(activeSeed);

    const game = config.game || rng.pick(GAMES);
    const isTeam = config.isTeamBased || game === "Valorant" || config.competitionMode === "5v5" || (config.teamSize && config.teamSize > 1) || false;
    let participants: Participant[] = [];

    if (isTeam) {
      const teamSize = config.teamSize || config.stagesConfig?.[0]?.minTeamSize || 5;
      const subLimit = config.substituteLimit || 0;
      const teams = this.generateTeams(config.participantCount, teamSize, activeSeed, subLimit);
      participants = teams.map((team, idx) => ({
        id: team.id,
        name: team.teamName,
        teamName: team.teamName,
        registrationApproved: true,
        registrationStatus: "Approved",
        seed: idx + 1,
        checkedIn: true,
        checkedInAt: new Date().toISOString(),
        registeredAt: new Date().toISOString(),
        isEligible: true,
        isMock: true,
        captainId: team.captainId,
        players: team.players,
        substitutePlayers: team.substitutePlayers || []
      }));
    } else {
      participants = this.generateParticipants(config.participantCount, "Sim Player", activeSeed);
    }

    const tournament: Tournament = {
      id: config.tournamentId || `sim-t-${rng.nextInt(10000, 99999)}`,
      name: config.name,
      game,
      format: config.format,
      type: isTeam ? 'Team' : 'Individual',
      teamSize: isTeam ? (config.teamSize || 5) : undefined,
      substituteLimit: isTeam ? (config.substituteLimit || 0) : undefined,
      arena: config.arena || (isTeam ? "Squad Arena" : "Clash Arena"),
      arenaType: config.arenaType || (isTeam ? "Squad Arena" : "Clash Arena"),
      competitionMode: config.competitionMode || (isTeam ? "5v5" : "Individual"),
      playersPerEntry: config.playersPerEntry || (isTeam ? (config.teamSize || 5) : 1),
      rosterConfiguration: config.rosterConfiguration || {
        teamSize: isTeam ? (config.teamSize || 5) : 1,
        playersPerEntry: isTeam ? (config.teamSize || 5) : 1,
        substituteLimit: isTeam ? (config.substituteLimit || 0) : 0
      },
      maxParticipants: config.participantCount,
      isRegistrationOpen: false,
      startDate: new Date().toISOString().split('T')[0],
      description: `Simulated tournament generated deterministically with seed: ${activeSeed}.`,
      status: TournamentStatus.SETUP,
      organizerName: "Simulation Engine",
      announcements: [],
      participants,
      rounds: [],
      groups: [],
      stages: [],
      isMock: true,
      updatedAt: new Date().toISOString()
    };

    const durationMs = Date.now() - startTime;
    this.logger.addLog(
      SimulationLogLevel.INFO,
      `Tournament generated successfully. Participant count: ${participants.length}. Format: ${config.format}. Seed: ${activeSeed}. Generation time: ${durationMs}ms.`,
      { stageId: tournament.id }
    );

    return tournament;
  }

  /**
   * Generates a random realistic match score based on constraints.
   */
  public randomScore(matchFormat?: string): { scoreA: number; scoreB: number } {
    const rng = new SeededRandom(this.currentSeed + "-score-" + Math.random());
    let maxWins = 1; // Default Single Match
    if (matchFormat === "BO3") {
      maxWins = 2;
    } else if (matchFormat === "BO5") {
      maxWins = 3;
    }

    const firstWins = rng.next() > 0.5;
    if (firstWins) {
      const opponentScore = rng.nextInt(0, maxWins);
      return { scoreA: maxWins, scoreB: opponentScore };
    } else {
      const opponentScore = rng.nextInt(0, maxWins);
      return { scoreA: opponentScore, scoreB: maxWins };
    }
  }

  /**
   * Validates a tournament against structural rules using the validator.
   */
  public validate(tournament: Tournament): ValidationReport {
    return this.validator.validateIntegrity(tournament);
  }

  /**
   * Serializes in-memory logs for export.
   */
  public exportLogs(): string {
    return this.logger.export();
  }

  /**
   * Resets active logs.
   */
  public clearLogs(): void {
    this.logger.clear();
  }
}
