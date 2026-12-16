export interface TestResult {
  name: string;
  passed: boolean;
  message?: string;
  error?: any;
  durationMs: number;
}

export interface TestSuiteResult {
  suiteName: string;
  results: TestResult[];
  passedCount: number;
  failedCount: number;
  totalDurationMs: number;
}

export interface TestCase {
  name: string;
  fn: () => void | Promise<void>;
}

export interface TestSuite {
  name: string;
  tests: TestCase[];
}

export interface BenchmarkResult {
  operation: string;
  iterations: number;
  totalDurationMs: number;
  avgDurationMs: number;
  opsPerSecond: number;
}
