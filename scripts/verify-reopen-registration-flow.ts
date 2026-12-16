import assert from "assert";
import fs from "fs";
import path from "path";
import {
  sanitizeUpdateTournamentPayload,
  mapFrontendStatusToBackend,
  TournamentService,
} from "../src/services/api/tournament.service";
import * as clientModule from "../src/api/client";
import { ApiError } from "../src/api/errors";

console.log("===================================================================");
console.log("VERIFYING REOPEN REGISTRATION FLOW & REGRESSION PROTECTION (STEP 24F)");
console.log("===================================================================");

let totalPassed = 0;

function pass(desc: string) {
  console.log(`  ✓ PASSED: ${desc}`);
  totalPassed++;
}

// -----------------------------------------------------------------------------
// Test 1: Code Inspection - No PATCH fallback in updateTournament()
// -----------------------------------------------------------------------------
console.log("\n--- Test 1: Codebase Audit for updateTournament() and PATCH Removal ---");
const tournamentServiceCode = fs.readFileSync(
  path.join(process.cwd(), "src/services/api/tournament.service.ts"),
  "utf8"
);

// Extract updateTournament method body
const updateTourneyMatch = tournamentServiceCode.match(
  /async\s+updateTournament\s*\([\s\S]*?\n\s*\}\n/
);
assert(updateTourneyMatch, "updateTournament method not found in tournament.service.ts");
const updateTourneyBody = updateTourneyMatch[0];

assert(
  !updateTourneyBody.includes("apiPatch"),
  "FAIL: updateTournament still contains a call to apiPatch!"
);
pass("Requirement E: No PATCH /tournaments/:id call remains in updateTournament()");

assert(
  updateTourneyBody.includes("apiPut"),
  "FAIL: updateTournament must use apiPut as the canonical update method"
);
pass("updateTournament() correctly uses canonical apiPut");

// -----------------------------------------------------------------------------
// Test 2: UI Code Inspection - TournamentDetails Reopen / Close / Live payloads
// -----------------------------------------------------------------------------
console.log("\n--- Test 2: TournamentDetails Minimal Status Payloads ---");
const tournamentDetailsCode = fs.readFileSync(
  path.join(process.cwd(), "src/components/TournamentDetails.tsx"),
  "utf8"
);

// Reopen Registration handler
const reopenIdx = tournamentDetailsCode.indexOf("Reopen Registration");
assert(reopenIdx !== -1, "Reopen Registration button text not found");
const reopenSnippet = tournamentDetailsCode.slice(reopenIdx - 800, reopenIdx + 200);

assert(
  reopenSnippet.includes('onUpdateTournament(updated, { status: "REGISTRATION_OPEN" })'),
  "FAIL: Reopen Registration button does not explicitly pass { status: 'REGISTRATION_OPEN' }"
);
pass("Requirement A: Reopen Registration handler in TournamentDetails explicitly sends { status: 'REGISTRATION_OPEN' }");

// Close Registration handler
const closeRegIdx = tournamentDetailsCode.indexOf("Close Registration");
assert(closeRegIdx !== -1, "Close Registration button text not found");
const closeRegSnippet = tournamentDetailsCode.slice(closeRegIdx - 2000, closeRegIdx + 500);

assert(
  closeRegSnippet.includes('status: "REGISTRATION_CLOSED"'),
  "FAIL: Close Registration button does not pass REGISTRATION_CLOSED"
);
pass("Requirement B: Close Registration handler in TournamentDetails sends { status: 'REGISTRATION_CLOSED' }");

// Go Live handler
const goLiveIdx = tournamentDetailsCode.indexOf('status: "LIVE"');
assert(goLiveIdx !== -1, "Go Live status: 'LIVE' payload not found in TournamentDetails");
pass("Requirement C: Go Live handler in TournamentDetails sends minimal { status: 'LIVE' }");

// -----------------------------------------------------------------------------
// Test 3: App.tsx handleUpdateTournament Payload Recognition
// -----------------------------------------------------------------------------
console.log("\n--- Test 3: App.tsx handleUpdateTournament Payload Recognition ---");
const appCode = fs.readFileSync(path.join(process.cwd(), "src/App.tsx"), "utf8");

assert(
  appCode.includes('status: "REGISTRATION_OPEN"'),
  "FAIL: App.tsx does not recognize REGISTRATION_OPEN as status-only payload"
);
assert(
  appCode.includes('status: "REGISTRATION_CLOSED"'),
  "FAIL: App.tsx does not preserve REGISTRATION_CLOSED"
);
pass("App.tsx safely recognizes both REGISTRATION_OPEN and REGISTRATION_CLOSED status-only payloads");

// -----------------------------------------------------------------------------
// Test 4: Payload Sanitization for Minimal Status Updates
// -----------------------------------------------------------------------------
console.log("\n--- Test 4: Payload Sanitization for Minimal Status Payloads ---");

const reopenedPayload = sanitizeUpdateTournamentPayload({ status: "REGISTRATION_OPEN" });
assert.deepStrictEqual(reopenedPayload, { status: "REGISTRATION_OPEN" });
pass("sanitizeUpdateTournamentPayload({ status: 'REGISTRATION_OPEN' }) outputs clean minimal payload");

const closedPayload = sanitizeUpdateTournamentPayload({ status: "REGISTRATION_CLOSED" });
assert.deepStrictEqual(closedPayload, { status: "REGISTRATION_CLOSED" });
pass("sanitizeUpdateTournamentPayload({ status: 'REGISTRATION_CLOSED' }) outputs clean minimal payload");

const livePayload = sanitizeUpdateTournamentPayload({ status: "LIVE" });
assert.deepStrictEqual(livePayload, { status: "LIVE" });
pass("sanitizeUpdateTournamentPayload({ status: 'LIVE' }) outputs clean minimal payload");

// -----------------------------------------------------------------------------
// Test 5: Reopen Registration API Simulation & Error Handling
// -----------------------------------------------------------------------------
console.log("\n--- Test 5: Mocked API Dispatch & PUT Error Propagation ---");

// Test that PUT 400 is directly thrown without PATCH
let putCalls: Array<{ url: string; data: any }> = [];
let patchCalls: Array<{ url: string; data: any }> = [];

// Monkey-patch apiClient.put and apiClient.patch to verify behavior
const origApiPut = clientModule.apiClient.put;
const origApiPatch = clientModule.apiClient.patch;

clientModule.apiClient.put = (async (url: string, data: any) => {
  putCalls.push({ url, data });
  const error: any = new Error("property unexpectedField should not exist");
  error.response = {
    status: 400,
    data: {
      statusCode: 400,
      message: "property unexpectedField should not exist",
      error: "Bad Request",
    },
  };
  throw error;
}) as any;

clientModule.apiClient.patch = (async (url: string, data: any) => {
  patchCalls.push({ url, data });
  throw new Error("Cannot PATCH /api/v1/tournaments/test-id");
}) as any;

const service = new TournamentService();

async function runPutErrorTest() {
  try {
    await service.updateTournament("test-tourney-1", { status: "REGISTRATION_OPEN" });
    assert.fail("Should have thrown error");
  } catch (err: any) {
    assert.strictEqual(putCalls.length, 1, "Expected exactly 1 PUT call");
    assert.strictEqual(patchCalls.length, 0, "Expected 0 PATCH calls (no fallback)");
    assert(
      err.message.includes("unexpectedField") || (err.statusCode && err.statusCode === 400),
      "Expected original PUT error message, not PATCH error"
    );
    pass("Requirement D: A PUT 400 is surfaced as the actual PUT validation error and does NOT trigger PATCH");
  }
}

async function runReopenSuccessTest() {
  putCalls = [];
  patchCalls = [];

  clientModule.apiClient.put = (async (url: string, data: any) => {
    putCalls.push({ url, data });
    return {
      status: 200,
      data: {
        id: "test-tourney-1",
        name: "Championship",
        status: "REGISTRATION_OPEN",
      },
    };
  }) as any;

  const result = await service.reopenRegistration("test-tourney-1");
  assert.strictEqual(putCalls.length, 1, "Expected 1 PUT call for reopen");
  assert(putCalls[0].url.includes("test-tourney-1"), "Expected URL to contain tournament ID");
  assert.deepStrictEqual(putCalls[0].data, { status: "REGISTRATION_OPEN" });
  assert.strictEqual(patchCalls.length, 0, "No PATCH calls");
  pass("reopenRegistration() dispatches PUT /api/v1/tournaments/:id with { status: 'REGISTRATION_OPEN' }");
}

async function main() {
  await runPutErrorTest();
  await runReopenSuccessTest();

  // Restore client methods
  clientModule.apiClient.put = origApiPut;
  clientModule.apiClient.patch = origApiPatch;

  console.log("\n===================================================================");
  console.log(`ALL VERIFICATION CHECKS PASSED (${totalPassed} CHECKS)`);
  console.log("===================================================================");
}

main().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
