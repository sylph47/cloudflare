import {
  resolveEffectiveMatchFormat,
  isBestOfFormat,
  resolveSubUnitType,
  validateMatchScore,
  resolveGameRules
} from "../src/utils/gameRules";
import { TournamentFormat, MatchStatus } from "../src/types";

function runTests() {
  console.log("=== STARTING UNIVERSAL SCORING VERIFICATION ===\n");
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, msg: string) {
    if (condition) {
      console.log(`  ✓ ${msg}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${msg}`);
      failed++;
    }
  }

  // 1. Tournament-level BO3 rule applied to Group Stage match
  console.log("Test 1: Tournament-level BO3 rule applied to Group Stage match");
  const groupStageTourney = {
    id: "tourney-gs-1",
    format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
    game: "Valorant",
    defaultMatchFormat: "BO3",
    ruleSet: { matchFormat: "BO3", allowDraws: false },
    stages: [
      { id: "stage-1", name: "Group Stage", format: TournamentFormat.ROUND_ROBIN, order: 1 }
    ]
  };
  const groupMatch = {
    id: "gm-1",
    groupId: "group-a",
    groupName: "Pool A",
    roundNumber: 1,
    matchNumber: 1,
    playerAName: "Team Alpha",
    playerBName: "Team Beta",
    status: MatchStatus.PENDING
  };

  const groupMatchFormat = resolveEffectiveMatchFormat(groupMatch, groupStageTourney);
  assert(groupMatchFormat === "BO3", `Group stage match inherited tournament BO3 format (got: ${groupMatchFormat})`);
  assert(isBestOfFormat(groupMatchFormat) === true, "isBestOfFormat is true for group stage BO3");
  assert(resolveSubUnitType(groupMatchFormat, "Valorant") === "MAP", "Sub-unit type resolved to MAP for Valorant BO3");

  // 2. Tournament-level BO3 rule applied to Elimination match
  console.log("\nTest 2: Tournament-level BO3 rule applied to Elimination match");
  const elimTourney = {
    id: "tourney-se-1",
    format: TournamentFormat.SINGLE_ELIMINATION,
    game: "Valorant",
    defaultMatchFormat: "BO3",
    ruleSet: { matchFormat: "BO3", allowDraws: false }
  };
  const elimMatch = {
    id: "em-1",
    roundNumber: 1,
    matchNumber: 1,
    playerAName: "Team Alpha",
    playerBName: "Team Beta",
    status: MatchStatus.PENDING
  };

  const elimMatchFormat = resolveEffectiveMatchFormat(elimMatch, elimTourney);
  assert(elimMatchFormat === "BO3", `Elimination match inherited tournament BO3 format (got: ${elimMatchFormat})`);
  assert(isBestOfFormat(elimMatchFormat) === true, "isBestOfFormat is true for elimination BO3");
  assert(resolveSubUnitType(elimMatchFormat, "Valorant") === "MAP", "Sub-unit type resolved to MAP for elimination BO3");
  assert(groupMatchFormat === elimMatchFormat, "Group stage and elimination match format resolution is 100% identical");

  // 3. Multi-Stage tournament: Phase 1 (Group Stage) and Phase 2 (Playoffs) both inherit tournament BO3
  console.log("\nTest 3: Multi-Stage tournament Phase 1 and Phase 2 match scoring");
  const multiStageTourney = {
    id: "tourney-ms-1",
    format: TournamentFormat.MULTI_STAGE,
    game: "Rocket League",
    defaultMatchFormat: "BO3",
    ruleSet: { matchFormat: "BO3", allowDraws: false },
    stages: [
      { id: "stage-p1", name: "Phase 1 - Groups", format: TournamentFormat.ROUND_ROBIN, order: 1 },
      { id: "stage-p2", name: "Phase 2 - Playoffs", format: TournamentFormat.SINGLE_ELIMINATION, order: 2 }
    ]
  };
  const p1Match = { id: "p1-m1", stageId: "stage-p1", roundNumber: 1, playerAName: "P1", playerBName: "P2" };
  const p2Match = { id: "p2-m1", stageId: "stage-p2", roundNumber: 1, playerAName: "P1", playerBName: "P3" };

  const p1Fmt = resolveEffectiveMatchFormat(p1Match, multiStageTourney);
  const p2Fmt = resolveEffectiveMatchFormat(p2Match, multiStageTourney);
  assert(p1Fmt === "BO3", `Phase 1 match inherits BO3 (got: ${p1Fmt})`);
  assert(p2Fmt === "BO3", `Phase 2 match inherits BO3 (got: ${p2Fmt})`);
  assert(isBestOfFormat(p1Fmt) && isBestOfFormat(p2Fmt), "Both phases use identical Best-Of format handling");

  // 4. Score Validation for BO3: 2-0 and 2-1 are valid; 1-0 or 3-0 is invalid
  console.log("\nTest 4: BO3 score validation");
  const errValid20 = validateMatchScore(2, 0, "BO3");
  const errValid21 = validateMatchScore(2, 1, "BO3");
  const errInvalid10 = validateMatchScore(1, 0, "BO3");
  const errInvalid30 = validateMatchScore(3, 0, "BO3");

  assert(errValid20 === null, "Score 2-0 is valid for BO3");
  assert(errValid21 === null, "Score 2-1 is valid for BO3");
  assert(errInvalid10 !== null, "Score 1-0 is invalid for BO3 (must be first to 2 wins)");
  assert(errInvalid30 !== null, "Score 3-0 is invalid for BO3");

  // 5. Stage-specific override: Stage 1 has explicit BO1 override
  console.log("\nTest 5: Explicit Stage-level override");
  const stageOverrideTourney = {
    id: "tourney-override",
    format: TournamentFormat.MULTI_STAGE,
    defaultMatchFormat: "BO3",
    ruleSet: { matchFormat: "BO3" },
    stages: [
      { id: "stage-bo1", name: "Qualifier", order: 1, options: { matchFormat: "BO1" } },
      { id: "stage-bo3", name: "Main Stage", order: 2 }
    ]
  };
  const bo1StageMatch = { id: "sm-1", stageId: "stage-bo1" };
  const bo3StageMatch = { id: "sm-2", stageId: "stage-bo3" };

  const bo1Fmt = resolveEffectiveMatchFormat(bo1StageMatch, stageOverrideTourney);
  const bo3Fmt = resolveEffectiveMatchFormat(bo3StageMatch, stageOverrideTourney);
  assert(bo1Fmt === "BO1", `Stage with explicit BO1 override resolves to BO1 (got: ${bo1Fmt})`);
  assert(bo3Fmt === "BO3", `Stage without override inherits tournament BO3 (got: ${bo3Fmt})`);

  // 6. Grand Final BO5 override
  console.log("\nTest 6: Grand Final BO5 override");
  const gfTourney = {
    id: "tourney-gf",
    defaultMatchFormat: "BO3",
    ruleSet: { matchFormat: "BO3" },
    useBO5GrandFinal: true
  };
  const gfMatch = { id: "gf-1", bracketType: "grand_final" };
  const regularMatch = { id: "semi-1", bracketType: "winners" };

  const gfFmt = resolveEffectiveMatchFormat(gfMatch, gfTourney);
  const regularFmt = resolveEffectiveMatchFormat(regularMatch, gfTourney);
  assert(gfFmt === "BO5", `Grand Final with useBO5GrandFinal resolves to BO5 (got: ${gfFmt})`);
  assert(regularFmt === "BO3", `Regular match in same tournament remains BO3 (got: ${regularFmt})`);
  assert(validateMatchScore(3, 1, "BO5") === null, "Score 3-1 is valid for BO5");

  // 7. Numeric scoring and Draw handling
  console.log("\nTest 7: Numeric Scoring and Draws");
  const footballTourney = {
    id: "tourney-football",
    format: TournamentFormat.ROUND_ROBIN,
    game: "Football",
    defaultMatchFormat: "Single Match",
    ruleSet: { matchFormat: "Single Match", allowDraws: true }
  };
  const footMatch = { id: "fm-1" };
  const footFmt = resolveEffectiveMatchFormat(footMatch, footballTourney);
  assert(footFmt === "Single Match", `Football resolves to Single Match (got: ${footFmt})`);
  assert(isBestOfFormat(footFmt) === false, "isBestOfFormat is false for Single Match");
  assert(validateMatchScore(1, 1, footFmt, "NUMERIC_SCORE", true) === null, "1-1 draw is valid when allowDraws is true");

  console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
