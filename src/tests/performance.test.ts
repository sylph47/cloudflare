import { generateSingleElimination, generateDoubleElimination, propagateAdvancements, propagateDoubleElimination } from "../utils/bracketGenerator";
import { validateTournament } from "../utils/engineValidator";
import { Participant, MatchStatus, Round } from "../types";
import { assert } from "./assertions";
import { BenchmarkResult } from "./types";

export const performanceTests = {
  name: "Performance & Engine Benchmarks",
  tests: [
    {
      name: "Run Generation and Validator Benchmarks",
      fn: () => {
        const benchmarks: BenchmarkResult[] = [];

        // Benchmark 1: Single Elimination 64-player generation
        const p64: Participant[] = Array.from({ length: 64 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        const t0 = performance.now();
        const iterations = 500;
        for (let i = 0; i < iterations; i++) {
          generateSingleElimination(p64);
        }
        const t1 = performance.now();
        const genDuration = t1 - t0;

        benchmarks.push({
          operation: "64-Player Single Elimination Generation",
          iterations,
          totalDurationMs: genDuration,
          avgDurationMs: genDuration / iterations,
          opsPerSecond: (iterations / genDuration) * 1000
        });

        // Benchmark 2: Double Elimination 8-player generation
        const p8: Participant[] = Array.from({ length: 8 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        const t2 = performance.now();
        const deIterations = 500;
        for (let i = 0; i < deIterations; i++) {
          generateDoubleElimination(p8, 'reset');
        }
        const t3 = performance.now();
        const deDuration = t3 - t2;

        benchmarks.push({
          operation: "8-Player Double Elimination Generation",
          iterations: deIterations,
          totalDurationMs: deDuration,
          avgDurationMs: deDuration / deIterations,
          opsPerSecond: (deIterations / deDuration) * 1000
        });

        // Benchmark 3: Structural Validator (64-player bracket)
        const rounds64 = generateSingleElimination(p64);
        const t4 = performance.now();
        const valIterations = 300;
        for (let i = 0; i < valIterations; i++) {
          validateTournament(rounds64, "Single Elimination" as any);
        }
        const t5 = performance.now();
        const valDuration = t5 - t4;

        benchmarks.push({
          operation: "64-Player Bracket Validation",
          iterations: valIterations,
          totalDurationMs: valDuration,
          avgDurationMs: valDuration / valIterations,
          opsPerSecond: (valIterations / valDuration) * 1000
        });

        // Store benchmarks on window or print logs to let the runner access them
        if (typeof window !== "undefined") {
          (window as any).__bractracBenchmarks = benchmarks;
        }
        assert(benchmarks.length === 3, "All performance benchmarks completed successfully");
      }
    }
  ]
};
