/**
 * Verification script for Tournament Resources - Online vs Offline Isolation
 * Validates domain rules, resource retrieval, UI protection, and assignment sanitization.
 */

import { isOnlineOrEsportsTournament, getAvailableTournamentResources } from "../src/utils/tournamentResourceRules";
import { Tournament, TournamentFormat, Match, MatchStatus } from "../src/types";

let passed = 0;
let failed = 0;

function assert(condition: boolean, msg: string) {
  if (condition) {
    passed++;
    console.log(`  ✓ ${msg}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${msg}`);
  }
}

function assertEquals(actual: any, expected: any, msg: string) {
  if (actual === expected) {
    passed++;
    console.log(`  ✓ ${msg}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${msg} (expected: ${expected}, got: ${actual})`);
  }
}

console.log("=== RUNNING TOURNAMENT RESOURCES VERIFICATION ===");

console.log("\n[1] Testing isOnlineOrEsportsTournament domain rules:");
assert(isOnlineOrEsportsTournament({ isOnline: true }), "Explicit isOnline: true detected as online");
assert(isOnlineOrEsportsTournament({ settings: { isOnline: true } } as any), "settings.isOnline: true detected as online");
assert(isOnlineOrEsportsTournament({ settings: { venueType: "online" } } as any), "settings.venueType: 'online' detected as online");
assert(isOnlineOrEsportsTournament({ category: "ESPORTS" }), "Category ESPORTS detected as online");
assert(isOnlineOrEsportsTournament({ category: "Esports" as any }), "Category Esports detected as online");
assert(isOnlineOrEsportsTournament({ venue: "Online Server" }), "Venue 'Online Server' detected as online");
assert(isOnlineOrEsportsTournament({ metadata: { venue: "Remote Discord" } }), "metadata.venue with 'Remote' detected as online");
assert(isOnlineOrEsportsTournament({ arena: "BATTLE_ROYALE" }), "Arena BATTLE_ROYALE detected as online");
assert(isOnlineOrEsportsTournament({ arenaType: "SQUAD" }), "ArenaType SQUAD detected as online");
assert(isOnlineOrEsportsTournament({ format: TournamentFormat.BATTLE_ROYALE }), "Format BATTLE_ROYALE detected as online");
assert(isOnlineOrEsportsTournament({ game: "Valorant" }), "Catalog game Valorant detected as online esports");
assert(isOnlineOrEsportsTournament({ game: "League of Legends" }), "Catalog game League of Legends detected as online esports");
assert(isOnlineOrEsportsTournament({ game: "Counter-Strike 2" }), "Catalog game Counter-Strike 2 detected as online esports");
assert(isOnlineOrEsportsTournament({ game: "Rocket League" }), "Catalog game Rocket League detected as online esports");

console.log("\n[2] Testing offline / in-person tournament detection:");
assertEquals(isOnlineOrEsportsTournament({ isOnline: false }), false, "Explicit isOnline: false detected as offline");
assertEquals(isOnlineOrEsportsTournament({ settings: { isOnline: false } } as any), false, "settings.isOnline: false detected as offline");
assertEquals(isOnlineOrEsportsTournament({ settings: { venueType: "in_person" } } as any), false, "settings.venueType: 'in_person' detected as offline");
assertEquals(isOnlineOrEsportsTournament({ game: "Basketball", category: "SPORTS" }), false, "Basketball (SPORTS) detected as offline");
assertEquals(isOnlineOrEsportsTournament({ game: "Tennis", venue: "City Tennis Center" }), false, "Tennis at physical venue detected as offline");
assertEquals(isOnlineOrEsportsTournament({ game: "Table Tennis", venue: "Gymnasium" }), false, "Table Tennis detected as offline");
assertEquals(isOnlineOrEsportsTournament({ game: "Badminton" }), false, "Badminton detected as offline");
assertEquals(isOnlineOrEsportsTournament({ game: "Carrom", venue: "Community Hall" }), false, "Carrom (Board Game) at physical venue detected as offline");
assertEquals(isOnlineOrEsportsTournament({ game: "Chess", isOnline: false }), false, "Chess with explicit isOnline: false detected as offline");

console.log("\n[3] Testing getAvailableTournamentResources for online tournaments:");
const onlineTourney: Partial<Tournament> = {
  id: "t-val-1",
  name: "Valorant Masters",
  game: "Valorant",
  category: "ESPORTS",
  isOnline: true
};
const onlineRes = getAvailableTournamentResources(onlineTourney);
assertEquals(onlineRes.length, 0, "Online tournament returns empty physical resources list");

const onlineWithLegacyTables: Partial<Tournament> = {
  id: "t-apex-1",
  name: "Apex Championship",
  game: "Apex Legends",
  category: "ESPORTS",
  resources: ["Table 1", "Table 2", "Table 3"]
};
const strippedRes = getAvailableTournamentResources(onlineWithLegacyTables);
assertEquals(strippedRes.length, 0, "Online tournament with legacy tables strictly returns empty list");

console.log("\n[4] Testing getAvailableTournamentResources for offline tournaments:");
const offlineCustomTourney: Partial<Tournament> = {
  id: "t-tabletennis-1",
  name: "National Table Tennis",
  game: "Table Tennis",
  category: "SPORTS",
  resources: ["Court 1", "Court 2", "Court 3", "Court 4"]
};
const customRes = getAvailableTournamentResources(offlineCustomTourney);
assertEquals(customRes.length, 4, "Offline tournament retains custom resources");
assertEquals(customRes[0], "Court 1", "Offline tournament returns first custom resource Court 1");

const offlineDefaultTourney: Partial<Tournament> = {
  id: "t-badminton-1",
  name: "Regional Badminton",
  game: "Badminton",
  category: "SPORTS"
};
const defRes = getAvailableTournamentResources(offlineDefaultTourney);
assertEquals(defRes.length, 3, "Offline tournament receives established defaults");
assertEquals(defRes[0], "Table 1", "Default resource 0 is Table 1");

console.log("\n[5] Testing assignment sanitization (Prevent accidental physical resource assignment):");
const applyResource = (tourney: Partial<Tournament>, requestedResource: string): string | undefined => {
  const isOnline = isOnlineOrEsportsTournament(tourney);
  return isOnline ? undefined : (requestedResource || undefined);
};

const onlineAssigned = applyResource(onlineTourney, "Table 1");
assertEquals(onlineAssigned, undefined, "Online tournament strips 'Table 1' assignment to undefined");

const offlineAssigned = applyResource(offlineDefaultTourney, "Table 1");
assertEquals(offlineAssigned, "Table 1", "Offline tournament preserves 'Table 1' assignment");

console.log("\n[6] Testing smart schedule simulation:");
const matches: Match[] = [
  { id: "m-1", roundNumber: 1, roundName: "R1", matchIndex: 0, status: MatchStatus.READY, playerAName: "A", playerBName: "B" },
  { id: "m-2", roundNumber: 1, roundName: "R1", matchIndex: 1, status: MatchStatus.READY, playerAName: "C", playerBName: "D" }
];

const simulateSchedule = (tourney: Partial<Tournament>, mList: Match[]) => {
  const isOnline = isOnlineOrEsportsTournament(tourney);
  const resourceList = isOnline ? [] : (tourney.resources || ["Table 1", "Table 2", "Table 3"]);
  const lanes = isOnline ? ["Virtual Lane 1"] : resourceList;
  return mList.map((m, idx) => ({
    ...m,
    date: "2026-10-15",
    time: `10:0${idx * 30}`,
    resource: isOnline ? undefined : lanes[idx % lanes.length],
    status: MatchStatus.SCHEDULED
  }));
};

const onlineSched = simulateSchedule(onlineTourney, matches);
assert(onlineSched[0].date === "2026-10-15" && onlineSched[0].time === "10:00", "Online schedule preserves dates and times");
assertEquals(onlineSched[0].status, MatchStatus.SCHEDULED, "Online schedule updates status to SCHEDULED");
assertEquals(onlineSched[0].resource, undefined, "Online match 1 resource is undefined");
assertEquals(onlineSched[1].resource, undefined, "Online match 2 resource is undefined");

const offlineSched = simulateSchedule(offlineDefaultTourney, matches);
assertEquals(offlineSched[0].resource, "Table 1", "Offline match 1 resource is Table 1");
assertEquals(offlineSched[1].resource, "Table 2", "Offline match 2 resource is Table 2");

console.log(`\n========================================`);
console.log(`RESULTS: ${passed} passed, ${failed} failed`);
console.log(`========================================\n`);

if (failed > 0) {
  process.exit(1);
}
