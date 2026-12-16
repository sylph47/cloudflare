/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SimulationLog, SimulationLogLevel } from "./SimulationTypes";

/**
 * High-performance, memory-isolated log manager for tournament simulations.
 * This class stores logs purely in-memory to strictly prevent database or filesystem writes.
 */
export class SimulationLogger {
  private logs: SimulationLog[] = [];

  /**
   * Appends a log entry to the in-memory array.
   */
  public addLog(
    level: SimulationLogLevel,
    message: string,
    metadata?: { matchId?: string; roundNumber?: number; stageId?: string }
  ): void {
    const entry: SimulationLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date().toISOString(),
      level,
      message,
      matchId: metadata?.matchId,
      roundNumber: metadata?.roundNumber,
      stageId: metadata?.stageId
    };
    this.logs.push(entry);
  }

  /**
   * Retrieves all captured logs, optionally filtered by minimum log level.
   */
  public getLogs(minLevel?: SimulationLogLevel): SimulationLog[] {
    if (!minLevel) {
      return [...this.logs];
    }

    const levelsPriority = [
      SimulationLogLevel.DEBUG,
      SimulationLogLevel.INFO,
      SimulationLogLevel.WARN,
      SimulationLogLevel.ERROR
    ];
    const targetIdx = levelsPriority.indexOf(minLevel);

    return this.logs.filter(log => {
      const currentIdx = levelsPriority.indexOf(log.level);
      return currentIdx >= targetIdx;
    });
  }

  /**
   * Resets the log history in memory.
   */
  public clear(): void {
    this.logs = [];
  }

  /**
   * Serializes the logs to a clean JSON string format for easy download or view.
   */
  public export(): string {
    return JSON.stringify(this.logs, null, 2);
  }
}
