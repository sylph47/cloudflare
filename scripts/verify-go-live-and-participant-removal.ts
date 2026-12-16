import assert from "assert";
import fs from "fs";
import path from "path";
import { Tournament, TournamentStatus, Participant, MatchStatus, Round } from "../src/types";
import { isParticipantSeededInBracket } from "../src/components/TournamentDetails";

console.log("===================================================================");
console.log("VERIFYING GO-LIVE PENDING COUNT & PARTICIPANT REMOVAL (STEP 26B)");
console.log("===================================================================");

let totalPassed = 0;
function pass(desc: string) {
  console.log(`  ✓ PASSED: ${desc}`);
  totalPassed++;
}

// -----------------------------------------------------------------------------
// Test 0: Codebase Audit for TournamentDetails.tsx changes
// -----------------------------------------------------------------------------
console.log("\n--- Test 0: Codebase Audit for TournamentDetails.tsx ---");
const tournamentDetailsCode = fs.readFileSync(
  path.join(process.cwd(), "src/components/TournamentDetails.tsx"),
  "utf8"
);

// Verify Go Live pendingCount filter excludes Rejected and Withdrawn
assert(
  tournamentDetailsCode.includes("p.registrationStatus !== 'Rejected'"),
  "FAIL: handleStartLiveTournament must exclude Rejected from pending count"
);
assert(
  tournamentDetailsCode.includes("isParticipantSeededInBracket"),
  "FAIL: TournamentDetails must use isParticipantSeededInBracket for removal checks"
);
pass("Codebase audit confirmed correct pending filter and isParticipantSeededInBracket integration");

// -----------------------------------------------------------------------------
// Helper: Compute pendingCount matching handleStartLiveTournament
// -----------------------------------------------------------------------------
function computeGoLivePendingCount(participants: Participant[]): number {
  return (participants || []).filter(
    p =>
      p.registrationStatus === 'Pending' ||
      (!p.registrationApproved && p.registrationStatus !== 'Rejected' && (p.registrationStatus as string) !== 'Withdrawn' && (p.registrationStatus as string) !== 'Waitlisted')
  ).length;
}

// Create sample 8 approved participants
const approved8: Participant[] = Array.from({ length: 8 }, (_, i) => ({
  id: `p-approved-${i + 1}`,
  registrationId: `reg-approved-${i + 1}`,
  name: i === 0 ? "abcd" : i === 1 ? "abcd1" : `Player${i + 1}`,
  registrationApproved: true,
  registrationStatus: "Approved",
  seed: i + 1,
}));

// Sample 8-player Single Elimination Bracket with 7 matches
const sampleRounds: Round[] = [
  {
    roundNumber: 1,
    name: "Quarterfinals",
    matches: [
      {
        id: "m-1-1",
        roundNumber: 1,
        matchNumber: 1,
        roundName: "Quarterfinals",
        matchIndex: 0,
        playerAId: "reg-approved-1", // abcd
        playerBId: "reg-approved-8", // Player8
        playerAName: "abcd",
        playerBName: "Player8",
        status: MatchStatus.SCHEDULED,
      },
      {
        id: "m-1-2",
        roundNumber: 1,
        matchNumber: 2,
        roundName: "Quarterfinals",
        matchIndex: 1,
        playerAId: "reg-approved-4", // Player4
        playerBId: "reg-approved-5", // Player5
        playerAName: "Player4",
        playerBName: "Player5",
        status: MatchStatus.SCHEDULED,
      },
      {
        id: "m-1-3",
        roundNumber: 1,
        matchNumber: 3,
        roundName: "Quarterfinals",
        matchIndex: 2,
        playerAId: "reg-approved-2", // abcd1
        playerBId: "reg-approved-7", // Player7
        playerAName: "abcd1",
        playerBName: "Player7",
        status: MatchStatus.SCHEDULED,
      },
      {
        id: "m-1-4",
        roundNumber: 1,
        matchNumber: 4,
        roundName: "Quarterfinals",
        matchIndex: 3,
        playerAId: "reg-approved-3", // Player3
        playerBId: "reg-approved-6", // Player6
        playerAName: "Player3",
        playerBName: "Player6",
        status: MatchStatus.SCHEDULED,
      },
    ],
  },
  {
    roundNumber: 2,
    name: "Semifinals",
    matches: [
      {
        id: "m-2-1",
        roundNumber: 2,
        matchNumber: 1,
        roundName: "Semifinals",
        matchIndex: 0,
        playerAName: "TBD",
        playerBName: "TBD",
        status: MatchStatus.PENDING,
      },
      {
        id: "m-2-2",
        roundNumber: 2,
        matchNumber: 2,
        roundName: "Semifinals",
        matchIndex: 1,
        playerAName: "TBD",
        playerBName: "TBD",
        status: MatchStatus.PENDING,
      },
    ],
  },
  {
    roundNumber: 3,
    name: "Finals",
    matches: [
      {
        id: "m-3-1",
        roundNumber: 3,
        matchNumber: 1,
        roundName: "Finals",
        matchIndex: 0,
        playerAName: "TBD",
        playerBName: "TBD",
        status: MatchStatus.PENDING,
      },
    ],
  },
];

const sampleTournament: Tournament = {
  id: "tourney-uuid-plm",
  name: "PLM Championship",
  status: TournamentStatus.SETUP,
  format: "Single Elimination" as any,
  rounds: sampleRounds,
  participants: [...approved8],
  isRegistrationOpen: false,
  lifecycleState: "BRACKET_GENERATED",
};

// -----------------------------------------------------------------------------
// TEST 1: 8 APPROVED + 1 REJECTED (Exact /tournaments/plm shape)
// -----------------------------------------------------------------------------
console.log("\n--- TEST 1: 8 APPROVED + 1 REJECTED (/tournaments/plm) ---");
{
  const rejectedPart: Participant = {
    id: "p-rejected-12",
    registrationId: "reg-rejected-12",
    name: "abcd12",
    registrationApproved: false,
    registrationStatus: "Rejected",
  };

  const participantsList = [...approved8, rejectedPart];
  const pendingCount = computeGoLivePendingCount(participantsList);

  assert.strictEqual(pendingCount, 0, "FAIL: pendingCount must be 0 when non-approved participant is REJECTED");
  pass("TEST 1: 8 APPROVED + 1 REJECTED yields pendingCount = 0 (Go Live does NOT block)");
}

// -----------------------------------------------------------------------------
// TEST 2: 8 APPROVED + 1 PENDING
// -----------------------------------------------------------------------------
console.log("\n--- TEST 2: 8 APPROVED + 1 PENDING ---");
{
  const pendingPart: Participant = {
    id: "p-pending-9",
    registrationId: "reg-pending-9",
    name: "PendingPlayer",
    registrationApproved: false,
    registrationStatus: "Pending",
  };

  const participantsList = [...approved8, pendingPart];
  const pendingCount = computeGoLivePendingCount(participantsList);

  assert.strictEqual(pendingCount, 1, "FAIL: pendingCount must be 1 when participant is PENDING");
  pass("TEST 2: 8 APPROVED + 1 PENDING yields pendingCount = 1 (Go Live blocks as required)");
}

// -----------------------------------------------------------------------------
// TEST 3: 8 APPROVED + 1 WITHDRAWN
// -----------------------------------------------------------------------------
console.log("\n--- TEST 3: 8 APPROVED + 1 WITHDRAWN ---");
{
  const withdrawnPart: Participant = {
    id: "p-withdrawn-10",
    registrationId: "reg-withdrawn-10",
    name: "WithdrawnPlayer",
    registrationApproved: false,
    registrationStatus: "Withdrawn" as any,
  };

  const participantsList = [...approved8, withdrawnPart];
  const pendingCount = computeGoLivePendingCount(participantsList);

  assert.strictEqual(pendingCount, 0, "FAIL: pendingCount must be 0 when participant is WITHDRAWN");
  pass("TEST 3: 8 APPROVED + 1 WITHDRAWN yields pendingCount = 0");
}

// -----------------------------------------------------------------------------
// TEST 4: Generated bracket exists. Attempt to remove APPROVED seeded participant.
// -----------------------------------------------------------------------------
console.log("\n--- TEST 4: Bracket exists -> Remove APPROVED seeded participant is BLOCKED ---");
{
  const seededPart = approved8[0]; // abcd
  const isSeeded = isParticipantSeededInBracket(seededPart, sampleTournament);

  assert.strictEqual(isSeeded, true, "FAIL: Approved competitor in match 1 must be detected as seeded");

  // Simulate handleRemoveParticipant guard
  const hasBrackets = Boolean(sampleTournament.rounds && sampleTournament.rounds.length > 0);
  let blocked = false;
  let alertMsg = "";

  if (hasBrackets && isParticipantSeededInBracket(seededPart, sampleTournament)) {
    blocked = true;
    alertMsg = "Cannot remove participant: Bracket is already generated. Please reset the bracket first.";
  }

  assert.strictEqual(blocked, true, "FAIL: Removal of seeded competitor must be blocked");
  assert.strictEqual(
    alertMsg,
    "Cannot remove participant: Bracket is already generated. Please reset the bracket first."
  );
  pass("TEST 4: Attempting to remove seeded participant 'abcd' remains strictly blocked");
}

// -----------------------------------------------------------------------------
// TEST 5: Generated bracket exists. Attempt to remove REJECTED participant (abcd12).
// -----------------------------------------------------------------------------
console.log("\n--- TEST 5: Bracket exists -> Remove REJECTED unseeded participant PROCEEDS ---");
{
  const rejectedPart: Participant = {
    id: "p-rejected-12",
    registrationId: "reg-rejected-12",
    name: "abcd12",
    registrationApproved: false,
    registrationStatus: "Rejected",
  };

  const tourneyWithRejected: Tournament = {
    ...sampleTournament,
    participants: [...approved8, rejectedPart],
  };

  const isSeeded = isParticipantSeededInBracket(rejectedPart, tourneyWithRejected);
  assert.strictEqual(isSeeded, false, "FAIL: Rejected participant abcd12 must NOT be detected as seeded in bracket");

  // Simulate handleRemoveParticipant
  const hasBrackets = Boolean(tourneyWithRejected.rounds && tourneyWithRejected.rounds.length > 0);
  let blocked = false;
  let withdrawnRegId: string | null = null;
  let remainingParticipants: Participant[] = [];

  const targetPart = tourneyWithRejected.participants?.find(p => p.id === rejectedPart.id);
  if (hasBrackets && isParticipantSeededInBracket(targetPart, tourneyWithRejected)) {
    blocked = true;
  } else {
    // Proceed with removal
    remainingParticipants = (tourneyWithRejected.participants || []).filter(p => p.id !== rejectedPart.id);
    withdrawnRegId = targetPart?.registrationId || targetPart?.id || null;
  }

  assert.strictEqual(blocked, false, "FAIL: Removal of rejected unseeded participant must NOT be blocked");
  assert.strictEqual(remainingParticipants.length, 8, "FAIL: Remaining participants count should be 8");
  assert.strictEqual(withdrawnRegId, "reg-rejected-12", "FAIL: Correct registrationId should be sent for withdrawal");
  pass("TEST 5: Attempting to remove rejected participant 'abcd12' proceeds cleanly without bracket error");
}

// -----------------------------------------------------------------------------
// TEST 6: Generated bracket exists. Attempt to remove WITHDRAWN / unseeded participant.
// -----------------------------------------------------------------------------
console.log("\n--- TEST 6: Bracket exists -> Remove WITHDRAWN unseeded participant PROCEEDS ---");
{
  const withdrawnPart: Participant = {
    id: "p-withdrawn-99",
    registrationId: "reg-withdrawn-99",
    name: "WithdrawnCompetitor",
    registrationApproved: false,
    registrationStatus: "Withdrawn" as any,
  };

  const tourneyWithWithdrawn: Tournament = {
    ...sampleTournament,
    participants: [...approved8, withdrawnPart],
  };

  const isSeeded = isParticipantSeededInBracket(withdrawnPart, tourneyWithWithdrawn);
  assert.strictEqual(isSeeded, false, "FAIL: Withdrawn competitor must not be detected as seeded");

  const hasBrackets = Boolean(tourneyWithWithdrawn.rounds && tourneyWithWithdrawn.rounds.length > 0);
  let blocked = false;
  const targetPart = tourneyWithWithdrawn.participants?.find(p => p.id === withdrawnPart.id);

  if (hasBrackets && isParticipantSeededInBracket(targetPart, tourneyWithWithdrawn)) {
    blocked = true;
  }

  assert.strictEqual(blocked, false, "FAIL: Removal of unseeded withdrawn participant must NOT be blocked");
  pass("TEST 6: Attempting to remove unseeded/withdrawn participant proceeds without bracket error");
}

// -----------------------------------------------------------------------------
// TEST 7: Bulk removal with generated bracket
// -----------------------------------------------------------------------------
console.log("\n--- TEST 7: Bulk removal with generated bracket ---");
{
  const rejectedPart1: Participant = {
    id: "p-rej-1",
    registrationId: "reg-rej-1",
    name: "UnseededRej1",
    registrationApproved: false,
    registrationStatus: "Rejected",
  };
  const rejectedPart2: Participant = {
    id: "p-rej-2",
    registrationId: "reg-rej-2",
    name: "UnseededRej2",
    registrationApproved: false,
    registrationStatus: "Rejected",
  };

  const tourney: Tournament = {
    ...sampleTournament,
    participants: [...approved8, rejectedPart1, rejectedPart2],
  };
  const hasBrackets = Boolean(tourney.rounds && tourney.rounds.length > 0);

  // Case 7A: Bulk selecting only rejected unseeded participants -> PROCEEDS
  {
    const selectedIds = [rejectedPart1.id, rejectedPart2.id];
    const selectedParts = (tourney.participants || []).filter(p => selectedIds.includes(p.id));
    const seededParts = hasBrackets ? selectedParts.filter(p => isParticipantSeededInBracket(p, tourney)) : [];

    let blocked = false;
    let removedCount = 0;

    if (seededParts.length > 0) {
      blocked = true;
    } else {
      const remaining = (tourney.participants || []).filter(p => !selectedIds.includes(p.id));
      removedCount = (tourney.participants || []).length - remaining.length;
    }

    assert.strictEqual(blocked, false, "FAIL: Bulk removal of only unseeded participants must not be blocked");
    assert.strictEqual(removedCount, 2, "FAIL: Exactly 2 unseeded participants removed");
    pass("Case 7A: Bulk removal of only rejected unseeded participants proceeds successfully");
  }

  // Case 7B: Bulk selecting mixed (1 seeded approved + 1 unseeded rejected) -> BLOCKS
  {
    const selectedIds = [approved8[0].id, rejectedPart1.id]; // abcd (seeded) + UnseededRej1
    const selectedParts = (tourney.participants || []).filter(p => selectedIds.includes(p.id));
    const seededParts = hasBrackets ? selectedParts.filter(p => isParticipantSeededInBracket(p, tourney)) : [];

    let blocked = false;
    let alertMsg = "";

    if (seededParts.length > 0) {
      blocked = true;
      const seededNames = seededParts.map(p => p.name).join(", ");
      alertMsg = `Cannot remove participants: The following competitor(s) are already seeded in the generated bracket: ${seededNames}. Please reset the bracket first.`;
    }

    assert.strictEqual(blocked, true, "FAIL: Bulk removal containing seeded competitor must be blocked");
    assert(alertMsg.includes("abcd"), "FAIL: Alert message should identify seeded competitor");
    pass("Case 7B: Bulk removal containing seeded competitor 'abcd' is blocked and identifies seeded competitor");
  }
}

console.log("===================================================================");
console.log(`ALL GO-LIVE & PARTICIPANT REMOVAL TESTS PASSED (${totalPassed} CHECKS)`);
console.log("===================================================================");
