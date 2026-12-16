import { validateMatchScore, resolveGameRules, populateMatchFormats } from "../utils/gameRules";
import { GAME_CATALOG, KNOWN_GAME_ALIASES, gameMatchesCategory } from "../data/gameCatalog";
import { isOnlineOrEsportsTournament } from "../utils/tournamentResourceRules";
import {
  extractTournamentMetadataRules,
  buildCreateTournamentPayload,
  normalizeTournamentDto
} from "../services/api/tournament.service";
import { normalizeApiError } from "../api/errors";
import { TournamentFormat } from "../types";
import { assert, assertEquals } from "./assertions";

export const gameRulesTests = {
  name: "Game Rules Validation & Canonical Resolver",
  tests: [
    {
      name: "Canonical Resolver - Chess (Esports & Online)",
      fn: () => {
        const rules = resolveGameRules("Chess");
        assertEquals(rules.supportsBestOf, false, "Chess does not support Best of");
        assertEquals(rules.defaultMatchFormat, "Single Match", "Chess defaults to Single Match");
        assertEquals(rules.scoreRule, "BRACKET_WINNER_ONLY", "Chess uses BRACKET_WINNER_ONLY");
        assertEquals(rules.category, "ESPORTS", "Chess category maps to ESPORTS");
        assertEquals(rules.rawCategory, "Esports", "Chess raw category is Esports");
      }
    },
    {
      name: "Canonical Resolver - Football / Soccer (Traditional Sports)",
      fn: () => {
        const rules = resolveGameRules("Football");
        assertEquals(rules.supportsBestOf, false, "Football does not support Best of");
        assertEquals(rules.defaultMatchFormat, "Single Match", "Football defaults to Single Match");
        assertEquals(rules.scoreRule, "NUMERIC_SCORE", "Football uses NUMERIC_SCORE");
        assertEquals(rules.category, "SPORTS", "Football category is SPORTS");
      }
    },
    {
      name: "Canonical Resolver - Valorant & CS2 (Esports Series)",
      fn: () => {
        const valRules = resolveGameRules("Valorant");
        assertEquals(valRules.supportsBestOf, true, "Valorant supports Best of");
        assertEquals(valRules.defaultMatchFormat, "BO3", "Valorant defaults to BO3");
        assertEquals(valRules.scoreRule, "BEST_OF_SERIES", "Valorant uses BEST_OF_SERIES");
        assertEquals(valRules.category, "ESPORTS", "Valorant category is ESPORTS");

        const csRules = resolveGameRules("CS2");
        assertEquals(csRules.supportsBestOf, true, "CS2 supports Best of");
        assertEquals(csRules.defaultMatchFormat, "BO3", "CS2 defaults to BO3");
        assertEquals(csRules.category, "ESPORTS", "CS2 category is ESPORTS");
      }
    },
    {
      name: "Canonical Resolver - Tennis & Badminton (Sports with Series)",
      fn: () => {
        const tennisRules = resolveGameRules("Tennis");
        assertEquals(tennisRules.supportsBestOf, true, "Tennis supports Best of sets");
        assertEquals(tennisRules.defaultMatchFormat, "BO3", "Tennis defaults to BO3");
        assertEquals(tennisRules.category, "SPORTS", "Tennis category is SPORTS");

        const badmintonRules = resolveGameRules("Badminton");
        assertEquals(badmintonRules.supportsBestOf, true, "Badminton supports Best of");
        assertEquals(badmintonRules.defaultMatchFormat, "BO3", "Badminton defaults to BO3");
        assertEquals(badmintonRules.category, "SPORTS", "Badminton category is SPORTS");
      }
    },
    {
      name: "Canonical Resolver - Battle Royale",
      fn: () => {
        const apexRules = resolveGameRules("Apex Legends");
        assertEquals(apexRules.supportsBestOf, false, "Apex Legends does not support Best of series");
        assertEquals(apexRules.defaultMatchFormat, "Single Match", "Apex Legends defaults to Single Match");
        assertEquals(apexRules.scoreRule, "NUMERIC_SCORE", "Apex Legends uses NUMERIC_SCORE");
      }
    },
    {
      name: "populateMatchFormats - Enforces Single Match for Non-Series Games",
      fn: () => {
        const mockRounds = [
          {
            roundNumber: 1,
            roundName: "Quarterfinals",
            matches: [
              { id: "m1", matchNumber: 1, matchFormat: "BO3" as any, status: "Ready" as any, scoreA: 0, scoreB: 0 }
            ]
          },
          {
            roundNumber: 2,
            roundName: "Grand Finals",
            matches: [
              { id: "m2", matchNumber: 2, matchFormat: "BO5" as any, status: "Ready" as any, scoreA: 0, scoreB: 0 }
            ]
          }
        ];

        // For Chess, even if passed supportsBestOf: true, it must enforce Single Match
        const populated = populateMatchFormats(mockRounds as any, true, "BO3", true, "Chess");
        assertEquals(populated[0].matches[0].matchFormat, "Single Match", "Chess round 1 match format forced to Single Match");
        assertEquals(populated[1].matches[0].matchFormat, "Single Match", "Chess Grand Finals match format forced to Single Match");
      }
    },
    {
      name: "populateMatchFormats - Preserves BO3/BO5 for Series Games",
      fn: () => {
        const mockRounds = [
          {
            roundNumber: 1,
            roundName: "Quarterfinals",
            matches: [
              { id: "m1", matchNumber: 1, status: "Ready" as any, scoreA: 0, scoreB: 0 }
            ]
          },
          {
            roundNumber: 2,
            roundName: "Grand Finals",
            matches: [
              { id: "m2", matchNumber: 2, status: "Ready" as any, scoreA: 0, scoreB: 0 }
            ]
          }
        ];

        const populated = populateMatchFormats(mockRounds as any, true, "BO3", true, "Valorant");
        assertEquals(populated[0].matches[0].matchFormat, "BO3", "Valorant round 1 match format is BO3");
        assertEquals(populated[1].matches[0].matchFormat, "BO5", "Valorant Grand Finals match format upgraded to BO5");
      }
    },
    {
      name: "Best of 1 (BO1) Rules",
      fn: () => {
        // Valid BO1 scores
        assertEquals(validateMatchScore(1, 0, "BO1", "BEST_OF_SERIES"), null, "1-0 is valid BO1");
        assertEquals(validateMatchScore(0, 1, "BO1", "BEST_OF_SERIES"), null, "0-1 is valid BO1");

        // Invalid BO1 scores
        assert(validateMatchScore(2, 0, "BO1", "BEST_OF_SERIES") !== null, "2-0 is invalid for BO1");
        assert(validateMatchScore(1, 1, "BO1", "BEST_OF_SERIES") !== null, "1-1 is invalid for BO1");
        assert(validateMatchScore(0, 0, "BO1", "BEST_OF_SERIES") !== null, "0-0 is invalid for BO1");
      }
    },
    {
      name: "Best of 3 (BO3) Rules",
      fn: () => {
        // Valid BO3 scores
        assertEquals(validateMatchScore(2, 0, "BO3", "BEST_OF_SERIES"), null, "2-0 is valid BO3");
        assertEquals(validateMatchScore(2, 1, "BO3", "BEST_OF_SERIES"), null, "2-1 is valid BO3");
        assertEquals(validateMatchScore(0, 2, "BO3", "BEST_OF_SERIES"), null, "0-2 is valid BO3");
        assertEquals(validateMatchScore(1, 2, "BO3", "BEST_OF_SERIES"), null, "1-2 is valid BO3");

        // Invalid BO3 scores
        assert(validateMatchScore(3, 0, "BO3", "BEST_OF_SERIES") !== null, "3-0 is invalid for BO3");
        assert(validateMatchScore(2, 2, "BO3", "BEST_OF_SERIES") !== null, "2-2 is invalid for BO3");
        assert(validateMatchScore(1, 0, "BO3", "BEST_OF_SERIES") !== null, "1-0 is incomplete for BO3");
      }
    },
    {
      name: "Best of 5 (BO5) Rules",
      fn: () => {
        // Valid BO5 scores
        assertEquals(validateMatchScore(3, 0, "BO5", "BEST_OF_SERIES"), null, "3-0 is valid BO5");
        assertEquals(validateMatchScore(3, 1, "BO5", "BEST_OF_SERIES"), null, "3-1 is valid BO5");
        assertEquals(validateMatchScore(3, 2, "BO5", "BEST_OF_SERIES"), null, "3-2 is valid BO5");

        // Invalid BO5 scores
        assert(validateMatchScore(4, 0, "BO5", "BEST_OF_SERIES") !== null, "4-0 is invalid for BO5");
        assert(validateMatchScore(3, 3, "BO5", "BEST_OF_SERIES") !== null, "3-3 is invalid for BO5");
        assert(validateMatchScore(2, 1, "BO5", "BEST_OF_SERIES") !== null, "2-1 is incomplete for BO5");
      }
    },
    {
      name: "Best of 7 (BO7) Rules",
      fn: () => {
        // Valid BO7 scores (first to 4)
        assertEquals(validateMatchScore(4, 0, "BO7", "BEST_OF_SERIES"), null, "4-0 is valid BO7");
        assertEquals(validateMatchScore(4, 1, "BO7", "BEST_OF_SERIES"), null, "4-1 is valid BO7");
        assertEquals(validateMatchScore(4, 2, "BO7", "BEST_OF_SERIES"), null, "4-2 is valid BO7");
        assertEquals(validateMatchScore(4, 3, "BO7", "BEST_OF_SERIES"), null, "4-3 is valid BO7");
        assertEquals(validateMatchScore(1, 4, "BO7", "BEST_OF_SERIES"), null, "1-4 is valid BO7");

        // Invalid BO7 scores
        assert(validateMatchScore(5, 0, "BO7", "BEST_OF_SERIES") !== null, "5-0 is invalid for BO7");
        assert(validateMatchScore(4, 4, "BO7", "BEST_OF_SERIES") !== null, "4-4 is invalid for BO7");
        assert(validateMatchScore(3, 2, "BO7", "BEST_OF_SERIES") !== null, "3-2 is incomplete for BO7");
      }
    },
    {
      name: "Game-Aware Sub-Unit Winner Resolution",
      fn: () => {
        const dota = resolveGameRules("Dota 2");
        assertEquals(dota.subUnitType, "GAME", "Dota 2 subUnitType is GAME");
        assertEquals(dota.supportsBestOf, true, "Dota 2 supportsBestOf is true");

        const lol = resolveGameRules("League of Legends");
        assertEquals(lol.subUnitType, "GAME", "League of Legends subUnitType is GAME");

        const cs2 = resolveGameRules("CS2");
        assertEquals(cs2.subUnitType, "MAP", "CS2 subUnitType is MAP");

        const val = resolveGameRules("Valorant");
        assertEquals(val.subUnitType, "MAP", "Valorant subUnitType is MAP");

        const tennis = resolveGameRules("Tennis");
        assertEquals(tennis.subUnitType, "SET", "Tennis subUnitType is SET");

        const badm = resolveGameRules("Badminton");
        assertEquals(badm.subUnitType, "SET", "Badminton subUnitType is SET");

        const kabaddi = resolveGameRules("Kabaddi");
        assertEquals(kabaddi.subUnitType, "SET", "Kabaddi subUnitType is SET");

        const tt = resolveGameRules("Table Tennis");
        assertEquals(tt.subUnitType, "GAME", "Table Tennis subUnitType is GAME");

        const tekken = resolveGameRules("Tekken 8");
        assertEquals(tekken.subUnitType, "ROUND", "Tekken 8 subUnitType is ROUND");

        const carrom = resolveGameRules("Carrom");
        assertEquals(carrom.subUnitType, "GAME", "Carrom subUnitType is GAME");

        const eafc = resolveGameRules("EA Sports FC 24");
        assertEquals(eafc.subUnitType, "NONE", "EA Sports FC subUnitType is NONE");

        const cricket = resolveGameRules("Cricket");
        assertEquals(cricket.subUnitType, "NONE", "Cricket subUnitType is NONE");
      }
    },
    {
      name: "Numeric Scoring Rules",
      fn: () => {
        // Valid numeric scores
        assertEquals(validateMatchScore(10, 5, "Single Match", "NUMERIC_SCORE"), null, "10-5 is valid");
        assertEquals(validateMatchScore(0, 10, "Single Match", "NUMERIC_SCORE"), null, "0-10 is valid");
        assertEquals(validateMatchScore(105, 98, "Single Match", "NUMERIC_SCORE"), null, "105-98 is valid");

        // Invalid numeric scores
        assert(validateMatchScore(5, 5, "Single Match", "NUMERIC_SCORE") !== null, "Tie scores (5-5) are not permitted in brackets");
      }
    },
    {
      name: "Bracket Winner Only Rules",
      fn: () => {
        // Under BRACKET_WINNER_ONLY, no scores are strictly validated or mandated
        assertEquals(validateMatchScore(10, 10, "Single Match", "BRACKET_WINNER_ONLY"), null, "Tie scores are bypassed for Bracket Winner Only");
        assertEquals(validateMatchScore(-5, 0, "Single Match", "BRACKET_WINNER_ONLY"), null, "Negative values bypassed for Bracket Winner Only");
      }
    },
    {
      name: "Score Ranges Protection",
      fn: () => {
        assert(validateMatchScore(-1, 5, "Single Match", "NUMERIC_SCORE") !== null, "Scores cannot be negative");
        assert(validateMatchScore(5, -2, "Single Match", "NUMERIC_SCORE") !== null, "Scores cannot be negative");
      }
    },
    {
      name: "Tournament Creation RuleSet MatchFormat Propagation",
      fn: () => {
        // CS2 default resolves to BO3
        const cs2Rules = resolveGameRules("Counter-Strike 2");
        assertEquals(cs2Rules.supportsBestOf, true, "CS2 supports Best of");
        assertEquals(cs2Rules.defaultMatchFormat, "BO3", "CS2 defaultMatchFormat is BO3");

        // Canonical non-series game resolves to Single Match
        const chessRules = resolveGameRules("Chess");
        assertEquals(chessRules.supportsBestOf, false, "Chess does not support Best of");
        assertEquals(chessRules.defaultMatchFormat, "Single Match", "Chess default is Single Match");
      }
    },
    {
      name: "Grand Final BO5 vs BO3 format propagation and populateMatchFormats",
      fn: () => {
        // Mock 2-round bracket (Round 1: Semifinals, Round 2: Finals)
        const mockRounds = [
          {
            roundNumber: 1,
            matches: [
              { id: "m-1", round: 1, matchNumber: 1 },
              { id: "m-2", round: 1, matchNumber: 2 }
            ]
          },
          {
            roundNumber: 2,
            matches: [
              { id: "m-3", round: 2, matchNumber: 1 }
            ]
          }
        ];

        // 1. BO5 Grand Final ON: regular matches = BO3, final match = BO5
        const roundsWithBO5GF = populateMatchFormats(mockRounds, true, "BO3", true, "Counter-Strike 2");
        assertEquals(roundsWithBO5GF[0].matches[0].matchFormat, "BO3", "Round 1 match 1 is BO3");
        assertEquals(roundsWithBO5GF[0].matches[1].matchFormat, "BO3", "Round 1 match 2 is BO3");
        assertEquals(roundsWithBO5GF[1].matches[0].matchFormat, "BO5", "Grand Final match is BO5");

        // 2. BO5 Grand Final OFF: all matches = BO3
        const roundsWithoutBO5GF = populateMatchFormats(mockRounds, true, "BO3", false, "Counter-Strike 2");
        assertEquals(roundsWithoutBO5GF[0].matches[0].matchFormat, "BO3", "Round 1 match 1 is BO3");
        assertEquals(roundsWithoutBO5GF[0].matches[1].matchFormat, "BO3", "Round 1 match 2 is BO3");
        assertEquals(roundsWithoutBO5GF[1].matches[0].matchFormat, "BO3", "Grand Final match is BO3 when disabled");
      }
    },
    {
      name: "Grand Final BO5 Metadata - JSON with BO5 enabled",
      fn: () => {
        const input = '{"text":"Rules","useBO5GrandFinal":true}';
        const expected = {
          rulesText: "Rules",
          useBO5GrandFinal: true
        };
        const actual = extractTournamentMetadataRules(input);
        assertEquals(actual, expected, "JSON metadata with BO5 enabled parsed correctly");
        assertEquals(actual.rulesText, "Rules");
        assertEquals(actual.useBO5GrandFinal, true);
      }
    },
    {
      name: "Grand Final BO5 Metadata - Legacy plain-text rules",
      fn: () => {
        const input = 'Standard rules without JSON';
        const expected = {
          rulesText: "Standard rules without JSON",
          useBO5GrandFinal: false
        };
        const actual = extractTournamentMetadataRules(input);
        assertEquals(actual, expected, "Legacy plain-text rules parsed correctly");
        assertEquals(actual.rulesText, "Standard rules without JSON");
        assertEquals(actual.useBO5GrandFinal, false);
      }
    },
    {
      name: "Grand Final BO5 Metadata - Null/empty metadata",
      fn: () => {
        const input = null;
        const expected = {
          rulesText: undefined,
          useBO5GrandFinal: false
        };
        const actual = extractTournamentMetadataRules(input);
        assertEquals(actual, expected, "Null metadata parsed correctly");
        assertEquals(actual.rulesText, undefined);
        assertEquals(actual.useBO5GrandFinal, false);
      }
    },
    {
      name: "Regression 9.A: Tournament Creation Payload - useBO5GrandFinal stripped from outbound ruleSet",
      fn: () => {
        const payloadInput = {
          name: "Championship",
          game: "Counter-Strike 2",
          format: TournamentFormat.SINGLE_ELIMINATION,
          useBO5GrandFinal: true,
          ruleSet: {
            matchFormat: "BO3",
            useBO5GrandFinal: true,
            scoreReporting: "ORGANIZER_ONLY" as const,
          }
        };

        const outboundBody = buildCreateTournamentPayload(payloadInput as any);

        assert(outboundBody.ruleSet !== undefined, "ruleSet exists in payload");
        assertEquals(outboundBody.ruleSet.useBO5GrandFinal, undefined, "useBO5GrandFinal stripped from outbound ruleSet");
        assert(!("useBO5GrandFinal" in outboundBody.ruleSet), "useBO5GrandFinal key absent from outbound ruleSet");
        assertEquals(outboundBody.ruleSet.matchFormat, "BO3", "matchFormat BO3 is preserved");
      }
    },
    {
      name: "Regression 9.B: Tournament Creation Payload - useBO5GrandFinal preserved in metadata and hydrated",
      fn: () => {
        const payloadInput = {
          name: "CS2 Majors",
          game: "Counter-Strike 2",
          format: TournamentFormat.SINGLE_ELIMINATION,
          rules: "Standard fair play rules",
          useBO5GrandFinal: true,
        };

        const outboundBody = buildCreateTournamentPayload(payloadInput as any);

        assert(typeof outboundBody.metadata?.rules === "string", "metadata.rules is a string");
        const parsedRules = JSON.parse(outboundBody.metadata.rules);
        assertEquals(parsedRules.useBO5GrandFinal, true, "useBO5GrandFinal persisted in metadata.rules JSON");
        assertEquals(parsedRules.text, "Standard fair play rules", "Rules text preserved");
        assert(!("useBO5GrandFinal" in outboundBody.metadata), "useBO5GrandFinal absent as direct metadata property");

        const backendResponse = {
          id: "tourney-123",
          name: outboundBody.name,
          gameTitle: outboundBody.gameTitle,
          format: outboundBody.format,
          metadata: outboundBody.metadata,
          ruleSet: outboundBody.ruleSet,
        };
        const normalized = normalizeTournamentDto(backendResponse);
        assertEquals(normalized.useBO5GrandFinal, true, "Hydrated top-level useBO5GrandFinal is true");
        assertEquals(normalized.rules, "Standard fair play rules", "Hydrated rules text is clean");
      }
    },
    {
      name: "Regression 9.C: Tournament Bracket - BO3 + useBO5GrandFinal=true produces BO3 regular matches and BO5 Grand Final",
      fn: () => {
        const rounds = [
          {
            roundNumber: 1,
            matches: [
              { id: "m-1", round: 1, matchNumber: 1 },
              { id: "m-2", round: 1, matchNumber: 2 }
            ]
          },
          {
            roundNumber: 2,
            matches: [
              { id: "m-3", round: 2, matchNumber: 1 }
            ]
          }
        ];

        const populated = populateMatchFormats(rounds, true, "BO3", true, "Counter-Strike 2");
        assertEquals(populated[0].matches[0].matchFormat, "BO3", "Semi-final match 1 is BO3");
        assertEquals(populated[0].matches[1].matchFormat, "BO3", "Semi-final match 2 is BO3");
        assertEquals(populated[1].matches[0].matchFormat, "BO5", "Grand Final is BO5");
      }
    },
    {
      name: "Regression 9.D: Tournament Creation Payload - Normal tournament creation without BO5 GF still works",
      fn: () => {
        const standardPayload = {
          name: "Weekly Valorant Cup",
          game: "Valorant",
          format: TournamentFormat.SINGLE_ELIMINATION,
          rules: "Standard rules only",
          useBO5GrandFinal: false,
          ruleSet: {
            matchFormat: "BO3",
            scoreReporting: "ORGANIZER_ONLY" as const,
          }
        };

        const outboundBody = buildCreateTournamentPayload(standardPayload as any);

        assertEquals(outboundBody.name, "Weekly Valorant Cup");
        assertEquals(outboundBody.gameTitle, "Valorant");
        assertEquals(outboundBody.format, "SINGLE_ELIMINATION");
        assertEquals(outboundBody.ruleSet.matchFormat, "BO3");
        assertEquals(outboundBody.ruleSet.useBO5GrandFinal, undefined);
        assert(!("useBO5GrandFinal" in outboundBody.ruleSet));
        assertEquals(outboundBody.metadata?.rules, "Standard rules only", "Plain-text rules preserved directly without JSON wrapping");

        const normalized = normalizeTournamentDto({
          id: "tourney-standard",
          name: outboundBody.name,
          gameTitle: outboundBody.gameTitle,
          format: outboundBody.format,
          metadata: outboundBody.metadata,
          ruleSet: outboundBody.ruleSet,
        });
        assertEquals(normalized.useBO5GrandFinal, false, "useBO5GrandFinal is false");
        assertEquals(normalized.rules, "Standard rules only");
      }
    },
    {
      name: "Regression 8: API Error Normalization - Exposes backend validation errors array instead of masking",
      fn: () => {
        const mockAxiosError = {
          isAxiosError: true,
          response: {
            status: 400,
            data: {
              statusCode: 400,
              message: "Validation failed",
              error: "Bad Request",
              errors: ["property useBO5GrandFinal should not exist"]
            }
          }
        };

        const normalized = normalizeApiError(mockAxiosError);
        assertEquals(
          normalized.message,
          "Validation failed: property useBO5GrandFinal should not exist",
          "Normalized error exposes validation details"
        );
        assertEquals(normalized.statusCode, 400);
        assert(Array.isArray(normalized.errors), "errors array is preserved on ApiError");
        assertEquals(normalized.errors?.[0], "property useBO5GrandFinal should not exist");
      }
    },
    {
      name: "Catalog Removal - 66 Canonical Games Remain & 23 Unsupported Games Removed",
      fn: () => {
        assertEquals(GAME_CATALOG.length, 66, "Canonical catalog contains exactly 66 supported games");

        const removedGames = [
          { id: "go", name: "Go" },
          { id: "shogi", name: "Shogi" },
          { id: "xiangqi", name: "Xiangqi" },
          { id: "mtg", name: "Magic The Gathering" },
          { id: "yugioh", name: "Yu-Gi-Oh" },
          { id: "pokemontcg", name: "Pokémon TCG" },
          { id: "mma", name: "MMA" },
          { id: "archery", name: "Archery" },
          { id: "darts", name: "Darts" },
          { id: "f1", name: "F1" },
          { id: "smashbros", name: "Super Smash Bros" },
          { id: "guiltygear", name: "Guilty Gear" },
          { id: "chess960", name: "Chess 960" },
          { id: "rapidchess", name: "Rapid Chess" },
          { id: "blitzchess", name: "Blitz Chess" },
          { id: "bulletchess", name: "Bullet Chess" },
          { id: "nba2k", name: "NBA 2K" },
          { id: "maddennfl", name: "Madden NFL" },
          { id: "wwe2k", name: "WWE 2K" },
          { id: "granturismo", name: "Gran Turismo" },
          { id: "forzahorizon", name: "Forza Horizon" },
          { id: "asphalt9", name: "Asphalt 9" },
          { id: "trackmania", name: "Trackmania" }
        ];

        for (const removed of removedGames) {
          assert(
            !GAME_CATALOG.some(g => g.id === removed.id || g.name.toLowerCase() === removed.name.toLowerCase()),
            `${removed.name} is permanently removed from GAME_CATALOG`
          );
          assert(
            !Object.values(KNOWN_GAME_ALIASES).includes(removed.id),
            `No alias points to removed game ${removed.id}`
          );
          // Historical tournaments remain readable via custom fallback
          const resolved = resolveGameRules(removed.name);
          assertEquals(resolved.isCustom, true, `Historical "${removed.name}" falls back cleanly as custom`);
          assertEquals(resolved.name, removed.name, `Historical "${removed.name}" preserves display name`);
        }
      }
    },
    {
      name: "Chess Dual-Category - Single Canonical Identity in Both Esports and Board Games",
      fn: () => {
        const chessEntries = GAME_CATALOG.filter(
          g => g.id === "chess" || g.name.toLowerCase().includes("chess")
        );
        assertEquals(chessEntries.length, 1, "Only one canonical Chess entry exists in GAME_CATALOG");

        const chess = chessEntries[0];
        assertEquals(chess.id, "chess", "Canonical Chess ID is chess");
        assertEquals(gameMatchesCategory(chess, "Esports"), true, "Chess appears in Esports");
        assertEquals(gameMatchesCategory(chess, "Board Games"), true, "Chess appears in Board Games");

        const esportsChess = resolveGameRules("Chess", "ESPORTS");
        const boardChess = resolveGameRules("Chess", "SPORTS");
        assertEquals(esportsChess.id, "chess", "Esports Chess resolves to canonical ID chess");
        assertEquals(boardChess.id, "chess", "Board Games Chess resolves to canonical ID chess");
        assertEquals(esportsChess.scoreRule, "BRACKET_WINNER_ONLY", "Esports Chess uses BRACKET_WINNER_ONLY");
        assertEquals(boardChess.scoreRule, "BRACKET_WINNER_ONLY", "Board Games Chess uses BRACKET_WINNER_ONLY");
        assertEquals(boardChess.rawCategory, "Board Games", "Board Games Chess preserves Board Games rawCategory");
        assertEquals(isOnlineOrEsportsTournament({ game: "Chess", category: "ESPORTS" }), true, "Esports Chess defaults online");
        assertEquals(isOnlineOrEsportsTournament({ game: "Chess", category: "SPORTS" }), false, "Board Games Chess supports offline venues");
      }
    }
  ]
};
