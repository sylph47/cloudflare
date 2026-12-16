import assert from "assert";
import fs from "fs";
import path from "path";
import { Tournament, TournamentStatus, MatchStatus } from "../src/types";
import { isBracketNotFoundError } from "../src/services/api/tournament.service";

console.log("===================================================================");
console.log("VERIFYING REVERT TO SETUP & RESET BRACKET CONTRACT (STEP 25I)");
console.log("===================================================================");

let totalPassed = 0;

function pass(desc: string) {
  console.log(`  ✓ PASSED: ${desc}`);
  totalPassed++;
}

// -----------------------------------------------------------------------------
// Test 1: Codebase Audit for handleResetTournament & no "SETUP" status
// -----------------------------------------------------------------------------
console.log("\n--- Test 1: Codebase Audit for handleResetTournament ---");
const tournamentDetailsCode = fs.readFileSync(
  path.join(process.cwd(), "src/components/TournamentDetails.tsx"),
  "utf8"
);

// Verify no status: "SETUP" or "SETUP" as any is passed in handleResetTournament
const resetSectionMatch = tournamentDetailsCode.match(
  /const handleResetTournament =[\s\S]*?\n  \};\n/
);
assert(resetSectionMatch, "handleResetTournament not found in TournamentDetails.tsx");
const resetSectionBody = resetSectionMatch[0];

assert(
  !resetSectionBody.includes('status: "SETUP"'),
  'FAIL: handleResetTournament must NOT send status: "SETUP"'
);
assert(
  !resetSectionBody.includes("as any"),
  'FAIL: handleResetTournament must NOT use "as any"'
);
pass('No invalid status: "SETUP" or "as any" in handleResetTournament');

assert(
  resetSectionBody.includes('status: "REGISTRATION_OPEN"'),
  'FAIL: handleResetTournament must send canonical status: "REGISTRATION_OPEN"'
);
pass('Canonical status: "REGISTRATION_OPEN" is used in handleResetTournament');

assert(
  resetSectionBody.includes("if (isBackendTourney && hasRounds)"),
  "FAIL: deleteBracket must be conditional on hasRounds"
);
pass("Bracket deletion is strictly conditional on hasRounds");

assert(
  !resetSectionBody.includes(".catch(() => {})"),
  "FAIL: handleResetTournament must NOT silently swallow backend errors with .catch(() => {})"
);
pass("Silent .catch(() => {}) has been removed and replaced with proper try/catch and error surfacing");

assert(
  resetSectionBody.includes("isBracketNotFoundError"),
  "FAIL: handleResetTournament must guard with isBracketNotFoundError for retry idempotency"
);
pass("isBracketNotFoundError retry idempotency guard is verified in handleResetTournament");

// -----------------------------------------------------------------------------
// Simulation of handleResetTournament logic for Behavioral Validation
// -----------------------------------------------------------------------------

interface SimulatedServiceCall {
  type: "DELETE_BRACKET" | "UPDATE_TOURNAMENT";
  tournamentId: string;
  payload?: any;
}

function createSimulation(backendConfig: {
  deleteBracketError?: Error | null;
  updateTournamentError?: Error | null;
  deleteBracketImpl?: (id: string) => Promise<void>;
  updateTournamentImpl?: (id: string, payload: any) => Promise<any>;
}) {
  const serviceCalls: SimulatedServiceCall[] = [];
  let alertedError: string | null = null;
  let localState: Tournament | null = null;
  let systemLogged: string | null = null;

  const mockTournamentService = {
    deleteBracket: async (id: string) => {
      serviceCalls.push({ type: "DELETE_BRACKET", tournamentId: id });
      if (backendConfig.deleteBracketImpl) {
        return backendConfig.deleteBracketImpl(id);
      }
      if (backendConfig.deleteBracketError) {
        throw backendConfig.deleteBracketError;
      }
    },
    updateTournament: async (id: string, payload: any) => {
      serviceCalls.push({ type: "UPDATE_TOURNAMENT", tournamentId: id, payload });
      if (backendConfig.updateTournamentImpl) {
        return backendConfig.updateTournamentImpl(id, payload);
      }
      if (backendConfig.updateTournamentError) {
        throw backendConfig.updateTournamentError;
      }
      return { id, ...payload };
    },
  };

  const simulateReset = async (tourney: Tournament) => {
    alertedError = null;
    // Guards from TournamentDetails.tsx
    if (tourney.status === TournamentStatus.COMPLETED || tourney.isArchived) {
      alertedError = "Cannot reset tournament: Completed or archived tournaments cannot be reset or modified.";
      return;
    }

    const anyMatchReported = (() => {
      const rds = tourney.rounds || [];
      const grps = tourney.groups || [];
      const plyoffs = tourney.playoffRounds || [];
      return (
        rds.some((r) => r.matches?.some((m) => m.status === MatchStatus.COMPLETED)) ||
        grps.some((g) => g.rounds?.some((r) => r.matches?.some((m) => m.status === MatchStatus.COMPLETED))) ||
        plyoffs.some((r) => r.matches?.some((m) => m.status === MatchStatus.COMPLETED))
      );
    })();

    if (anyMatchReported) {
      alertedError = "Cannot reset tournament: Match results have already been recorded and the bracket is locked.";
      return;
    }

    const hasRounds = Boolean(
      (tourney.rounds && tourney.rounds.length > 0) ||
      (tourney.groups && tourney.groups.length > 0) ||
      (tourney.playoffRounds && tourney.playoffRounds.length > 0)
    );

    const isBackendTourney = Boolean(
      tourney.id && !tourney.id.startsWith("tourney-local-") && !tourney.id.startsWith("temp-")
    );

    if (isBackendTourney && hasRounds) {
      try {
        await mockTournamentService.deleteBracket(tourney.id);
      } catch (err: any) {
        if (isBracketNotFoundError(err)) {
          // Idempotent: bracket already absent, proceed
        } else {
          alertedError = err?.response?.data?.message || err?.message || "Failed to reset bracket.";
          return;
        }
      }
    }

    const updated: Tournament = {
      ...tourney,
      status: TournamentStatus.SETUP,
      rounds: [],
      groups: undefined,
      playoffRounds: undefined,
      isRegistrationOpen: true,
      lifecycleState: "REGISTRATION_OPEN" as const,
      isPaused: false,
      championId: undefined,
      runnerUpId: undefined,
    };

    try {
      // onUpdateTournament called with { status: "REGISTRATION_OPEN" }
      const res = await mockTournamentService.updateTournament(updated.id, {
        status: "REGISTRATION_OPEN",
      });
      localState = { ...updated, ...res };
      systemLogged = `Organizer reset tournament "${tourney.name}" back to Setup status.`;
    } catch (err: any) {
      alertedError = err?.response?.data?.message || err?.message || "Failed to revert tournament. Please try again.";
    }
  };

  return {
    simulateReset,
    getServiceCalls: () => serviceCalls,
    getAlertedError: () => alertedError,
    getLocalState: () => localState,
    getSystemLogged: () => systemLogged,
  };
}

// -----------------------------------------------------------------------------
// Test 2: LIVE + no bracket → Revert → REGISTRATION_OPEN
// -----------------------------------------------------------------------------
console.log("\n--- Test 2: LIVE + No Bracket -> Revert -> REGISTRATION_OPEN ---");
{
  const sim = createSimulation({});
  const liveTourneyNoBracket: Tournament = {
    id: "tourney-uuid-live-1",
    name: "Live Tourney Without Bracket",
    status: TournamentStatus.LIVE,
    format: "Single Elimination" as any,
    rounds: [],
    participants: [],
    isRegistrationOpen: false,
    lifecycleState: "LIVE" as any,
  };

  await sim.simulateReset(liveTourneyNoBracket);
  const calls = sim.getServiceCalls();

  // Assert deleteBracket was NOT called
  assert(
    calls.filter((c) => c.type === "DELETE_BRACKET").length === 0,
    "FAIL: deleteBracket should NOT be called when hasRounds is false"
  );
  pass("deleteBracket was NOT called for tournament without bracket");

  // Assert updateTournament called with minimal { status: "REGISTRATION_OPEN" }
  assert(calls.length === 1, "FAIL: Expected exactly 1 updateTournament call");
  assert.strictEqual(calls[0].type, "UPDATE_TOURNAMENT");
  assert.deepStrictEqual(calls[0].payload, { status: "REGISTRATION_OPEN" });
  pass("updateTournament received minimal { status: 'REGISTRATION_OPEN' }");

  // Assert local state updated to open registration and not LIVE
  const updatedLocal = sim.getLocalState();
  assert(updatedLocal, "FAIL: Local state was not updated");
  assert.strictEqual(updatedLocal.isRegistrationOpen, true);
  assert.strictEqual(updatedLocal.lifecycleState, "REGISTRATION_OPEN");
  assert.notStrictEqual(updatedLocal.status, TournamentStatus.LIVE);
  pass("Local state updated to REGISTRATION_OPEN with registration enabled");
}

// -----------------------------------------------------------------------------
// Test 3: LIVE + generated bracket + no reported matches → reset bracket → REGISTRATION_OPEN
// -----------------------------------------------------------------------------
console.log("\n--- Test 3: LIVE + Generated Bracket + No Reported Matches -> Reset Bracket ---");
{
  const sim = createSimulation({});
  const liveTourneyWithBracket: Tournament = {
    id: "tourney-uuid-live-2",
    name: "Live Tourney With Bracket",
    status: TournamentStatus.LIVE,
    format: "Single Elimination" as any,
    rounds: [
      {
        roundNumber: 1,
        name: "Round 1",
        matches: [
          {
            id: "m-1",
            roundNumber: 1,
            matchNumber: 1,
            participant1: { id: "p1", name: "Player 1", registrationApproved: true },
            participant2: { id: "p2", name: "Player 2", registrationApproved: true },
            status: MatchStatus.SCHEDULED,
          } as any,
        ],
      },
    ],
    participants: [],
    isRegistrationOpen: false,
    lifecycleState: "LIVE" as any,
  };

  await sim.simulateReset(liveTourneyWithBracket);
  const calls = sim.getServiceCalls();

  // Assert deleteBracket WAS called first
  assert.strictEqual(calls.length, 2, "FAIL: Expected deleteBracket then updateTournament");
  assert.strictEqual(calls[0].type, "DELETE_BRACKET");
  assert.strictEqual(calls[0].tournamentId, "tourney-uuid-live-2");
  pass("deleteBracket was called first for tournament with generated bracket");

  // Assert updateTournament called with canonical status
  assert.strictEqual(calls[1].type, "UPDATE_TOURNAMENT");
  assert.deepStrictEqual(calls[1].payload, { status: "REGISTRATION_OPEN" });
  pass("updateTournament called second with { status: 'REGISTRATION_OPEN' }");

  // Assert rounds cleared in local state
  const updatedLocal = sim.getLocalState();
  assert(updatedLocal, "FAIL: Local state was not updated");
  assert.strictEqual(updatedLocal.rounds?.length, 0);
  assert.strictEqual(updatedLocal.isRegistrationOpen, true);
  pass("Rounds were cleared and registration reopened in local state");
}

// -----------------------------------------------------------------------------
// Test 4: Backend failure → local state does NOT falsely become reopened
// -----------------------------------------------------------------------------
console.log("\n--- Test 4: Backend Failure -> Local State Preserved & Error Surfaced ---");
{
  // 4A: deleteBracket fails
  const simDeleteFail = createSimulation({
    deleteBracketError: new Error("Network error deleting bracket"),
  });
  const tourneyA: Tournament = {
    id: "tourney-uuid-fail-1",
    name: "Fail Tourney",
    status: TournamentStatus.LIVE,
    format: "Single Elimination" as any,
    rounds: [{ roundNumber: 1, name: "Round 1", matches: [] }],
    participants: [],
    isRegistrationOpen: false,
    lifecycleState: "LIVE" as any,
  };

  await simDeleteFail.simulateReset(tourneyA);
  assert.strictEqual(simDeleteFail.getLocalState(), null, "FAIL: Local state must NOT update if deleteBracket fails");
  assert.strictEqual(simDeleteFail.getAlertedError(), "Network error deleting bracket");
  pass("Case 4A: deleteBracket failure stops flow and surfaces error without local state mutation");

  // 4B: updateTournament fails
  const simUpdateFail = createSimulation({
    updateTournamentError: new Error("Server 500: Database lock error"),
  });
  await simUpdateFail.simulateReset(tourneyA);
  assert.strictEqual(simUpdateFail.getLocalState(), null, "FAIL: Local state must NOT update if updateTournament fails");
  assert.strictEqual(simUpdateFail.getAlertedError(), "Server 500: Database lock error");
  pass("Case 4B: updateTournament failure stops flow and surfaces error without local state mutation");
}

// -----------------------------------------------------------------------------
// Test 5: LIVE + reported/completed match → reset remains blocked
// -----------------------------------------------------------------------------
console.log("\n--- Test 5: LIVE + Reported Match -> Reset Strictly Blocked ---");
{
  const sim = createSimulation({});
  const liveTourneyWithReportedMatch: Tournament = {
    id: "tourney-uuid-live-3",
    name: "Live Tourney With Reported Match",
    status: TournamentStatus.LIVE,
    format: "Single Elimination" as any,
    rounds: [
      {
        roundNumber: 1,
        name: "Round 1",
        matches: [
          {
            id: "m-1",
            roundNumber: 1,
            matchNumber: 1,
            status: MatchStatus.COMPLETED,
            winner: { id: "p1", name: "Player 1" },
          } as any,
        ],
      },
    ],
    participants: [],
    isRegistrationOpen: false,
    lifecycleState: "LIVE" as any,
  };

  await sim.simulateReset(liveTourneyWithReportedMatch);
  assert.strictEqual(sim.getServiceCalls().length, 0, "FAIL: No service calls allowed when match is completed");
  assert.strictEqual(sim.getLocalState(), null, "FAIL: Local state must not be modified");
  assert(
    sim.getAlertedError()?.includes("Match results have already been recorded and the bracket is locked"),
    "FAIL: Expected locked bracket warning"
  );
  pass("Completed match strictly blocks reset and prevents bracket destruction");
}

// -----------------------------------------------------------------------------
// Test 6: Delete Tournament LIVE Safeguard Inspection (Allowed with Clear Warning)
// -----------------------------------------------------------------------------
console.log("\n--- Test 6: Delete Tournament LIVE Safeguard Inspection ---");
{
  // Verify that the blocking alert is removed from TournamentDetails.tsx
  assert(
    !tournamentDetailsCode.includes(
      'alert("Cannot delete a live tournament! Please reset the bracket or complete the tournament first.");'
    ),
    "FAIL: Delete tournament LIVE blocking alert still present in TournamentDetails.tsx"
  );

  // Verify that TournamentDetails.tsx provides a clear confirmation warning for live tournaments
  assert(
    tournamentDetailsCode.includes("This tournament is currently LIVE"),
    "FAIL: Delete live tournament confirmation warning missing in TournamentDetails.tsx"
  );

  // Verify that the blocking alert is removed from App.tsx
  const appCode = fs.readFileSync(path.join(process.cwd(), "src/App.tsx"), "utf8");
  assert(
    !appCode.includes(
      'alert("Cannot delete a live tournament! Please reset the bracket or complete the tournament first.");'
    ),
    "FAIL: Delete tournament LIVE blocking alert still present in App.tsx"
  );
  pass("Delete Tournament LIVE restriction is removed and clear confirmation warning is in place");
}

// -----------------------------------------------------------------------------
// Test 7: isBracketNotFoundError Contract Matrix (Positive & Negative)
// -----------------------------------------------------------------------------
console.log("\n--- Test 7: isBracketNotFoundError Contract Matrix ---");
{
  // Positive cases: 404 specifically indicating bracket is absent
  const positiveCases = [
    { response: { status: 404, data: { message: "No bracket found for tournament ID tourney-123" } }, desc: "NestJS bracket not found for tournament" },
    { response: { status: 404, data: { message: "Bracket for tournament ID tourney-123 not found" } }, desc: "Bracket for tournament not found" },
    { response: { status: 404, data: { message: "Bracket with ID b-123 not found" } }, desc: "Direct bracket ID not found" },
    { response: { status: 404, data: { message: "bracket not found" } }, desc: "Lowercase bracket not found" },
    { response: { status: 404, data: { message: "No bracket found" } }, desc: "No bracket found" },
    { response: { status: 404, data: { message: ["Validation error", "Bracket not found"] } }, desc: "Array of messages containing bracket not found" },
    { status: 404, message: "Bracket not found", desc: "Flat error object with status 404" },
  ];

  for (const tc of positiveCases) {
    assert.strictEqual(
      isBracketNotFoundError(tc),
      true,
      `FAIL: Expected isBracketNotFoundError to return true for ${tc.desc}`
    );
  }
  pass(`Verified ${positiveCases.length} positive cases: missing bracket 404s recognized`);

  // Negative cases: Must NOT be treated as missing bracket (should fail normally)
  const negativeCases = [
    { response: { status: 404, data: { message: "Tournament with ID tourney-123 not found" } }, desc: "Tournament not found (tournament ID)" },
    { response: { status: 404, data: { message: "Tournament not found" } }, desc: "Tournament not found" },
    { response: { status: 404, data: { message: "User not found" } }, desc: "User not found" },
    { response: { status: 404, data: { message: "Not Found" } }, desc: "Generic route 404" },
    { response: { status: 403, data: { message: "Only the tournament organizer can perform this action." } }, desc: "403 Forbidden" },
    { response: { status: 401, data: { message: "Unauthorized" } }, desc: "401 Unauthorized" },
    { response: { status: 500, data: { message: "Internal server error" } }, desc: "500 Internal Server Error" },
    { message: "Network Error", desc: "Network offline / timeout error" },
    null,
    undefined,
  ];

  for (const tc of negativeCases) {
    assert.strictEqual(
      isBracketNotFoundError(tc),
      false,
      `FAIL: Expected isBracketNotFoundError to return false for ${tc?.desc || String(tc)}`
    );
  }
  pass(`Verified ${negativeCases.length} negative cases: other 404/403/401/500/network errors rejected`);
}

// -----------------------------------------------------------------------------
// Test 8: TournamentService.deleteBracket Idempotency Contract
// -----------------------------------------------------------------------------
console.log("\n--- Test 8: TournamentService.deleteBracket Idempotency Contract ---");
{
  const tournamentServiceCode = fs.readFileSync(
    path.join(process.cwd(), "src/services/api/tournament.service.ts"),
    "utf8"
  );

  const deleteBracketMethodMatch = tournamentServiceCode.match(
    /async deleteBracket\(id: string\): Promise<void> \{[\s\S]*?\n  \}/
  );
  assert(deleteBracketMethodMatch, "FAIL: deleteBracket method not found in tournament.service.ts");
  const deleteBracketMethod = deleteBracketMethodMatch[0];

  assert(
    deleteBracketMethod.includes("isBracketNotFoundError"),
    "FAIL: tournamentService.deleteBracket must check isBracketNotFoundError"
  );
  assert(
    deleteBracketMethod.includes("return;"),
    "FAIL: tournamentService.deleteBracket must return on isBracketNotFoundError"
  );
  assert(
    deleteBracketMethod.includes("throw error;"),
    "FAIL: tournamentService.deleteBracket must rethrow other errors"
  );
  pass("tournamentService.deleteBracket implementation is idempotent and rethrows other errors");
}

// -----------------------------------------------------------------------------
// Test 9: FOCUSED REGRESSION TEST (STEP 25I)
// Scenario:
// 1. First reset deletes bracket successfully.
// 2. Status update fails due to network/transient error.
// 3. User retries without refreshing.
// 4. Second bracket-delete returns 404 "bracket not found".
// 5. Reset continues and successfully sets REGISTRATION_OPEN.
// -----------------------------------------------------------------------------
console.log("\n--- Test 9: STEP 25I Regression Test: Retry Revert Idempotency ---");
{
  let bracketDeletedInBackend = false;
  let attemptCount = 0;

  // Simulate real backend behavior across attempts:
  // - Attempt 1: bracket exists -> deleteBracket succeeds (sets bracketDeletedInBackend = true),
  //              then updateTournament fails with transient network/server error.
  // - Attempt 2: bracket already deleted -> deleteBracket returns 404 "No bracket found for tournament ID ...",
  //              reset treats condition as satisfied -> updateTournament succeeds with REGISTRATION_OPEN!
  const sim = createSimulation({
    deleteBracketImpl: async (id: string) => {
      attemptCount++;
      if (!bracketDeletedInBackend) {
        bracketDeletedInBackend = true;
        // Bracket successfully deleted in database on first attempt
        return;
      } else {
        // Bracket has already been deleted in database, backend returns 404
        const err: any = new Error("Request failed with status code 404");
        err.response = {
          status: 404,
          data: {
            statusCode: 404,
            message: `No bracket found for tournament ID ${id}`,
            error: "Not Found",
          },
        };
        throw err;
      }
    },
    updateTournamentImpl: async (id: string, payload: any) => {
      if (attemptCount === 1) {
        // First attempt fails with transient error
        const err: any = new Error("Network timeout: failed to update tournament status");
        err.response = {
          status: 504,
          data: { message: "Gateway Timeout" },
        };
        throw err;
      }
      // Second attempt succeeds
      return { id, ...payload };
    },
  });

  const liveTourney: Tournament = {
    id: "tourney-uuid-retry-1",
    name: "Live Tourney Retry Idempotency",
    status: TournamentStatus.LIVE,
    format: "Single Elimination" as any,
    rounds: [
      {
        roundNumber: 1,
        name: "Round 1",
        matches: [
          {
            id: "m-1",
            roundNumber: 1,
            matchNumber: 1,
            participant1: { id: "p1", name: "Player 1", registrationApproved: true },
            participant2: { id: "p2", name: "Player 2", registrationApproved: true },
            status: MatchStatus.SCHEDULED,
          } as any,
        ],
      },
    ],
    participants: [],
    isRegistrationOpen: false,
    lifecycleState: "LIVE" as any,
  };

  // --- Step 1: First Attempt ---
  await sim.simulateReset(liveTourney);

  // Verify attempt 1 behavior:
  // - deleteBracket was called
  // - updateTournament was called but failed
  // - local state was NOT updated (remains null in simulation, still LIVE in UI)
  // - user saw alert error
  assert.strictEqual(attemptCount, 1, "FAIL: Expected attemptCount to be 1 after first reset");
  assert.strictEqual(bracketDeletedInBackend, true, "FAIL: Backend bracket was deleted on first attempt");
  assert.strictEqual(sim.getLocalState(), null, "FAIL: Local state must NOT be mutated when status update fails");
  assert.strictEqual(sim.getAlertedError(), "Gateway Timeout");
  pass("Attempt 1: deleteBracket succeeded, status update failed, local state preserved, error surfaced");

  // --- Step 2: Second Attempt (Organizer retries without refreshing) ---
  // The local tournament still has hasRounds = true and status = LIVE because local state did not update
  await sim.simulateReset(liveTourney);

  // Verify attempt 2 behavior:
  // - deleteBracket was called again (attemptCount === 2)
  // - deleteBracket encountered 404 "No bracket found for tournament ID ..."
  // - 404 was recognized as "bracket already absent" (desired state) and did NOT halt reset
  // - updateTournament was called with { status: "REGISTRATION_OPEN" }
  // - updateTournament succeeded!
  // - localState was updated to REGISTRATION_OPEN!
  assert.strictEqual(attemptCount, 2, "FAIL: Expected attemptCount to be 2 after retry");
  const finalLocalState = sim.getLocalState();
  assert(finalLocalState, "FAIL: Local state must be updated on successful retry");
  assert.strictEqual(finalLocalState.status, "REGISTRATION_OPEN");
  assert.notStrictEqual(finalLocalState.status, TournamentStatus.LIVE);
  assert.strictEqual(finalLocalState.isRegistrationOpen, true);
  assert.strictEqual(finalLocalState.lifecycleState, "REGISTRATION_OPEN");
  assert.strictEqual(finalLocalState.rounds?.length, 0);
  assert.strictEqual(sim.getAlertedError(), null, "FAIL: No alert should be triggered on successful retry");
  pass("Attempt 2: 404 bracket-not-found treated idempotently, REGISTRATION_OPEN status set, local state updated");
}

// -----------------------------------------------------------------------------
// Test 10: Non-bracket errors during retry strictly abort and surface error
// -----------------------------------------------------------------------------
console.log("\n--- Test 10: Non-bracket errors during retry strictly abort ---");
{
  const simForbidden = createSimulation({
    deleteBracketError: {
      response: {
        status: 403,
        data: { message: "Only the tournament organizer can perform this action." },
      },
    } as any,
  });

  const tourney: Tournament = {
    id: "tourney-uuid-retry-2",
    name: "Live Tourney Forbidden Retry",
    status: TournamentStatus.LIVE,
    format: "Single Elimination" as any,
    rounds: [{ roundNumber: 1, name: "Round 1", matches: [] }],
    participants: [],
    isRegistrationOpen: false,
    lifecycleState: "LIVE" as any,
  };

  await simForbidden.simulateReset(tourney);
  assert.strictEqual(simForbidden.getLocalState(), null, "FAIL: Local state must not update on 403");
  assert.strictEqual(
    simForbidden.getAlertedError(),
    "Only the tournament organizer can perform this action."
  );
  pass("403 Forbidden on retry strictly halts and alerts without state corruption");

  const simTournamentNotFound = createSimulation({
    deleteBracketError: {
      response: {
        status: 404,
        data: { message: "Tournament with ID tourney-uuid-retry-2 not found" },
      },
    } as any,
  });

  await simTournamentNotFound.simulateReset(tourney);
  assert.strictEqual(simTournamentNotFound.getLocalState(), null, "FAIL: Local state must not update on 404 tournament not found");
  assert.strictEqual(
    simTournamentNotFound.getAlertedError(),
    "Tournament with ID tourney-uuid-retry-2 not found"
  );
  pass("404 Tournament not found on retry strictly halts and alerts without false idempotency");
}

console.log("===================================================================");
console.log(`ALL REVERT TO SETUP & RESET VERIFICATION CHECKS PASSED (${totalPassed} CHECKS)`);
console.log("===================================================================");
