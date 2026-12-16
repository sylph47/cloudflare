import { TestSuiteResult, TestResult } from "./types";
import { singleEliminationTests } from "./singleElimination.test";
import { doubleElimination4Tests } from "./doubleElimination4.test";
import { doubleElimination8Tests } from "./doubleElimination8.test";
import { gameRulesTests } from "./gameRules.test";
import { engineValidatorTests } from "./engineValidator.test";
import { routingTests } from "./routing.test";
import { propagationTests } from "./propagation.test";
import { byeGenerationTests } from "./byeGeneration.test";
import { performanceTests } from "./performance.test";
import { regressionTests } from "./regression.test";
import { analyticsTests } from "./analytics.test";
import { tournamentEngineTests } from "./tournamentEngine.test";
import { registrationTests } from "./registration.test";
import { productionAuditTests } from "./productionAudit.test";
import { realtimeAuditTests } from "./realtimeAudit.test";
import { simulationCloneTests } from "./simulationClone.test";
import { simulationGeneratorTests } from "./simulationGenerator.test";
import { simulationBracketGenerationTests } from "./simulationBracketGeneration.test";
import { simulationFullPlayTests } from "./simulationFullPlay.test";
import { notificationClickThroughTests } from "./notificationClickThrough.test";
import { tournamentResourcesTests } from "./tournamentResources.test";
import { doubleEliminationArbitraryTests } from "./doubleEliminationArbitrary.test";
import { refereeScoringPermissionsTests } from "./refereeScoringPermissions.test";
import { showcaseOwnershipAndAuthTests } from "./showcaseOwnershipAndAuth.test";
import { showcasePlaygroundSyncTests } from "./showcasePlaygroundSync.test";
import { refereeCompletedWorkOrdersTests } from "./refereeCompletedWorkOrders.test";
import { tournamentSyncReconciliationTests } from "./tournamentSyncReconciliation.test";
import { liveMatchesDeduplicationTests } from "./liveMatchesDeduplication.test";

const ALL_SUITES = [
  singleEliminationTests,
  doubleElimination4Tests,
  doubleElimination8Tests,
  doubleEliminationArbitraryTests,
  gameRulesTests,
  engineValidatorTests,
  routingTests,
  propagationTests,
  byeGenerationTests,
  performanceTests,
  regressionTests,
  analyticsTests,
  tournamentEngineTests,
  registrationTests,
  productionAuditTests,
  realtimeAuditTests,
  simulationCloneTests,
  simulationGeneratorTests,
  simulationBracketGenerationTests,
  simulationFullPlayTests,
  notificationClickThroughTests,
  tournamentResourcesTests,
  refereeScoringPermissionsTests,
  showcaseOwnershipAndAuthTests,
  showcasePlaygroundSyncTests,
  refereeCompletedWorkOrdersTests,
  tournamentSyncReconciliationTests,
  liveMatchesDeduplicationTests
];

export async function runAllTests(): Promise<TestSuiteResult[]> {
  const suiteResults: TestSuiteResult[] = [];

  for (const suite of ALL_SUITES) {
    const results: TestResult[] = [];
    let passedCount = 0;
    let failedCount = 0;
    const suiteStart = performance.now();

    for (const test of suite.tests) {
      const testStart = performance.now();
      let passed = false;
      let message = "Test completed successfully.";
      let error: any = null;

      try {
        await test.fn();
        passed = true;
        passedCount++;
      } catch (err: any) {
        passed = false;
        failedCount++;
        error = err;
        message = err?.message || "An unexpected error occurred during execution.";
      }

      const testDuration = performance.now() - testStart;
      results.push({
        name: test.name,
        passed,
        message,
        error,
        durationMs: testDuration
      });
    }

    const suiteDuration = performance.now() - suiteStart;
    suiteResults.push({
      suiteName: suite.name,
      results,
      passedCount,
      failedCount,
      totalDurationMs: suiteDuration
    });
  }

  return suiteResults;
}

if (typeof process !== "undefined" && process.argv && process.argv[1]?.endsWith("testRunner.ts")) {
  runAllTests().then((results) => {
    let totalPassed = 0;
    let totalFailed = 0;
    for (const r of results) {
      totalPassed += r.passedCount;
      totalFailed += r.failedCount;
      console.log(`${r.suiteName}: ${r.passedCount} passed, ${r.failedCount} failed`);
      if (r.failedCount > 0) {
        for (const t of r.results) {
          if (!t.passed) {
            console.log(`  ❌ ${t.name}: ${t.message}`);
            if (t.error && t.error.stack) {
              console.log(t.error.stack);
            }
          }
        }
      }
    }
    console.log(`Total: ${totalPassed} passed, ${totalFailed} failed`);
    process.exit(totalFailed > 0 ? 1 : 0);
  }).catch((err) => {
    console.error("Fatal error running tests:", err);
    process.exit(1);
  });
}
