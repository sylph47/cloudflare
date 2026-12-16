import { RulesService } from '../src/modules/rules/rules.service';
import { CreateRuleSetDto } from '../src/modules/rules/dto/create-rule-set.dto';
const TournamentFormat = {
  SINGLE_ELIMINATION: 'SINGLE_ELIMINATION',
  DOUBLE_ELIMINATION: 'DOUBLE_ELIMINATION',
  ROUND_ROBIN: 'ROUND_ROBIN',
  SWISS: 'SWISS',
} as const;
import { MatchFormat } from '../src/modules/brackets/brackets.service';
import { validateGameMatchFormat } from '../src/modules/rules/game-rules.validator';
import {
  CANONICAL_CATALOG_GAMES,
  CANONICAL_GAME_ALIASES,
  resolveCanonicalGameRule,
} from '../src/modules/rules/canonical-game-rules.generated';

async function runTests() {
  console.log('================================================================');
  console.log('STARTING BACKEND GAME RULES & MATCH FORMAT VALIDATION VERIFICATION');
  console.log('================================================================');

  let passedTests = 0;
  let failedTests = 0;

  function assert(condition: boolean, message: string) {
    if (!condition) {
      failedTests++;
      console.error(`  ❌ FAILED: ${message}`);
      throw new Error(message);
    }
    passedTests++;
    console.log(`  ✓ PASSED: ${message}`);
  }

  const allFormats = [MatchFormat.BO1, MatchFormat.BO3, MatchFormat.BO5, MatchFormat.BO7];

  // ============================================================================
  // SECTION 1: EXPLICIT REGRESSION TESTS FOR MANDATED GAMES
  // ============================================================================
  console.log('\n--- Section 1: Explicit Regression Tests for Mandated Games ---');

  const mandatedNonSeriesGames = [
    'Chess',
    'Football',
    'Cricket',
    'BGMI',
    'PUBG Mobile',
    'Apex Legends',
    'Fortnite',
    'EA FC',
    'Teamfight Tactics',
    'Kho Kho',
    'Futsal',
  ];

  for (const gameName of mandatedNonSeriesGames) {
    const rule = resolveCanonicalGameRule(gameName);
    assert(
      !rule.isCustom && !rule.supportsBestOf,
      `Mandated game "${gameName}" is recognized as canonical non-series game`
    );

    // BO1 must pass
    try {
      validateGameMatchFormat(gameName, MatchFormat.BO1);
      assert(true, `[Regression] ${gameName} with BO1 passes (Single Match backend representation)`);
    } catch (err: any) {
      assert(false, `[Regression] ${gameName} with BO1 should pass: ${err.message}`);
    }

    // undefined matchFormat defaults to BO1 and must pass
    try {
      validateGameMatchFormat(gameName, undefined);
      assert(true, `[Regression] ${gameName} with undefined matchFormat passes`);
    } catch (err: any) {
      assert(false, `[Regression] ${gameName} with undefined should pass: ${err.message}`);
    }

    // BO3, BO5, BO7 must all fail
    for (const fmt of [MatchFormat.BO3, MatchFormat.BO5, MatchFormat.BO7]) {
      try {
        validateGameMatchFormat(gameName, fmt);
        assert(false, `[Regression] ${gameName} with ${fmt} should have failed`);
      } catch (err: any) {
        assert(
          err.status === 400 && err.message.includes('is not supported'),
          `[Regression] ${gameName} with ${fmt} correctly rejected with 400: "${err.message}"`
        );
      }
    }
  }

  const mandatedSeriesGames = [
    { name: 'Valorant', allowed: [MatchFormat.BO1, MatchFormat.BO3, MatchFormat.BO5], disallowed: [MatchFormat.BO7] },
    { name: 'Counter-Strike 2', allowed: [MatchFormat.BO1, MatchFormat.BO3, MatchFormat.BO5], disallowed: [MatchFormat.BO7] },
    { name: 'Tennis', allowed: [MatchFormat.BO1, MatchFormat.BO3, MatchFormat.BO5], disallowed: [MatchFormat.BO7] },
    { name: 'Badminton', allowed: [MatchFormat.BO1, MatchFormat.BO3, MatchFormat.BO5], disallowed: [MatchFormat.BO7] },
    { name: 'Kabaddi', allowed: [MatchFormat.BO1, MatchFormat.BO3, MatchFormat.BO5], disallowed: [MatchFormat.BO7] },
    { name: 'Rocket League', allowed: [MatchFormat.BO1, MatchFormat.BO3, MatchFormat.BO5, MatchFormat.BO7], disallowed: [] },
  ];

  for (const item of mandatedSeriesGames) {
    const rule = resolveCanonicalGameRule(item.name);
    assert(
      !rule.isCustom && rule.supportsBestOf,
      `Mandated game "${item.name}" is recognized as canonical series game`
    );

    for (const fmt of item.allowed) {
      try {
        validateGameMatchFormat(item.name, fmt);
        assert(true, `[Regression] ${item.name} with allowed format ${fmt} passes`);
      } catch (err: any) {
        assert(false, `[Regression] ${item.name} with allowed format ${fmt} should pass: ${err.message}`);
      }
    }

    for (const fmt of item.disallowed) {
      try {
        validateGameMatchFormat(item.name, fmt);
        assert(false, `[Regression] ${item.name} with disallowed format ${fmt} should have failed`);
      } catch (err: any) {
        assert(
          err.status === 400 && err.message.includes('is not supported'),
          `[Regression] ${item.name} with disallowed format ${fmt} correctly rejected with 400: "${err.message}"`
        );
      }
    }
  }

  // ============================================================================
  // SECTION 2: EXHAUSTIVE VERIFICATION OF EVERY CANONICAL GAME (66 GAMES)
  // ============================================================================
  console.log('\n--- Section 2: Exhaustive Verification of All 66 Catalog Games ---');
  const allCatalogGames = Object.values(CANONICAL_CATALOG_GAMES);
  console.log(`Verifying all ${allCatalogGames.length} canonical games from GAME_CATALOG...`);

  let catalogNonSeriesCount = 0;
  let catalogSeriesCount = 0;

  for (const game of allCatalogGames) {
    // 1. BO1 must ALWAYS be accepted for every catalog game
    try {
      validateGameMatchFormat(game.name, MatchFormat.BO1);
    } catch (err: any) {
      assert(false, `Catalog game ${game.name} failed BO1 validation: ${err.message}`);
    }

    if (!game.supportsBestOf) {
      catalogNonSeriesCount++;
      // Non-series games must reject BO3, BO5, BO7
      for (const fmt of [MatchFormat.BO3, MatchFormat.BO5, MatchFormat.BO7]) {
        try {
          validateGameMatchFormat(game.name, fmt);
          assert(false, `Non-series game "${game.name}" incorrectly allowed ${fmt}`);
        } catch (err: any) {
          if (err.status !== 400 || !err.message.includes('is not supported')) {
            assert(false, `Non-series game "${game.name}" threw unexpected error: ${err.message}`);
          }
        }
      }
    } else {
      catalogSeriesCount++;
      // Map catalog allowedMatchFormats to backend MatchFormat values
      const allowedBackendFormats: MatchFormat[] = [];
      for (const fmt of game.allowedMatchFormats) {
        if (fmt === 'Single Match' || fmt === 'BO1') {
          if (!allowedBackendFormats.includes(MatchFormat.BO1)) allowedBackendFormats.push(MatchFormat.BO1);
        } else if (fmt === 'BO3') {
          allowedBackendFormats.push(MatchFormat.BO3);
        } else if (fmt === 'BO5') {
          allowedBackendFormats.push(MatchFormat.BO5);
        } else if (fmt === 'BO7') {
          allowedBackendFormats.push(MatchFormat.BO7);
        }
      }

      // Every allowed format must pass
      for (const fmt of allowedBackendFormats) {
        try {
          validateGameMatchFormat(game.name, fmt);
        } catch (err: any) {
          assert(false, `Series game "${game.name}" failed allowed format ${fmt}: ${err.message}`);
        }
      }

      // Every disallowed format must fail with 400
      const disallowedBackendFormats = allFormats.filter((fmt) => !allowedBackendFormats.includes(fmt));
      for (const fmt of disallowedBackendFormats) {
        try {
          validateGameMatchFormat(game.name, fmt);
          assert(false, `Series game "${game.name}" incorrectly allowed disallowed format ${fmt}`);
        } catch (err: any) {
          if (err.status !== 400 || !err.message.includes('is not supported')) {
            assert(false, `Series game "${game.name}" threw unexpected error for disallowed ${fmt}: ${err.message}`);
          }
        }
      }
    }
  }

  assert(
    catalogNonSeriesCount === 39 && catalogSeriesCount === 27,
    `Verified all 66 games: ${catalogNonSeriesCount} non-series (Single Match only) and ${catalogSeriesCount} series games`
  );

  // Verify Chess single canonical identity supports both Esports and Board Games
  const chessCanonical = CANONICAL_CATALOG_GAMES['chess'];
  assert(
    Boolean(
      chessCanonical &&
        chessCanonical.id === 'chess' &&
        chessCanonical.category === 'Esports' &&
        chessCanonical.secondaryCategories?.includes('Board Games') &&
        chessCanonical.scoreRule === 'BRACKET_WINNER_ONLY'
    ),
    'Chess uses single canonical definition (id: chess) covering Esports and Board Games'
  );

  // Verify all 23 unsupported games are completely removed from canonical catalog and aliases
  const removedGamesList = [
    { id: 'go', name: 'Go' },
    { id: 'shogi', name: 'Shogi' },
    { id: 'xiangqi', name: 'Xiangqi' },
    { id: 'mtg', name: 'Magic The Gathering' },
    { id: 'yugioh', name: 'Yu-Gi-Oh' },
    { id: 'pokemontcg', name: 'Pokémon TCG' },
    { id: 'mma', name: 'MMA' },
    { id: 'archery', name: 'Archery' },
    { id: 'darts', name: 'Darts' },
    { id: 'f1', name: 'F1' },
    { id: 'smashbros', name: 'Super Smash Bros' },
    { id: 'guiltygear', name: 'Guilty Gear' },
    { id: 'chess960', name: 'Chess 960' },
    { id: 'rapidchess', name: 'Rapid Chess' },
    { id: 'blitzchess', name: 'Blitz Chess' },
    { id: 'bulletchess', name: 'Bullet Chess' },
    { id: 'nba2k', name: 'NBA 2K' },
    { id: 'maddennfl', name: 'Madden NFL' },
    { id: 'wwe2k', name: 'WWE 2K' },
    { id: 'granturismo', name: 'Gran Turismo' },
    { id: 'forzahorizon', name: 'Forza Horizon' },
    { id: 'asphalt9', name: 'Asphalt 9' },
    { id: 'trackmania', name: 'Trackmania' },
  ];

  for (const removed of removedGamesList) {
    assert(
      !(removed.id in CANONICAL_CATALOG_GAMES),
      `Removed game "${removed.name}" (${removed.id}) is absent from CANONICAL_CATALOG_GAMES`
    );
    assert(
      !Object.values(CANONICAL_GAME_ALIASES).includes(removed.id),
      `No canonical alias points to removed game ID "${removed.id}"`
    );
    const fallbackRule = resolveCanonicalGameRule(removed.name);
    assert(
      fallbackRule.isCustom === true,
      `Historical reference "${removed.name}" gracefully resolves as custom (isCustom: true)`
    );
  }

  // ============================================================================
  // SECTION 3: CANONICAL ALIAS RESOLUTION VERIFICATION
  // ============================================================================
  console.log('\n--- Section 3: Alias Resolution Verification ---');
  const aliasVerificationList = [
    { alias: 'Soccer', expectedGame: 'Football', format: MatchFormat.BO3, expectReject: true },
    { alias: 'association football', expectedGame: 'Football', format: MatchFormat.BO3, expectReject: true },
    { alias: 'Battlegrounds Mobile India', expectedGame: 'BGMI', format: MatchFormat.BO3, expectReject: true },
    { alias: 'ea sports fc', expectedGame: 'EA FC', format: MatchFormat.BO3, expectReject: true },
    { alias: 'ea fc 24', expectedGame: 'EA FC', format: MatchFormat.BO3, expectReject: true },
    { alias: 'ea fc', expectedGame: 'EA FC', format: MatchFormat.BO3, expectReject: true },
    { alias: 'fifa', expectedGame: 'EA FC', format: MatchFormat.BO3, expectReject: true },
    { alias: 'teamfight tactics', expectedGame: 'Teamfight Tactics', format: MatchFormat.BO3, expectReject: true },
    { alias: 'tft', expectedGame: 'Teamfight Tactics', format: MatchFormat.BO3, expectReject: true },
    { alias: 'apex', expectedGame: 'Apex Legends', format: MatchFormat.BO3, expectReject: true },
    { alias: 'CS 2', expectedGame: 'Counter-Strike 2', format: MatchFormat.BO3, expectReject: false },
    { alias: 'csgo', expectedGame: 'Counter-Strike 2', format: MatchFormat.BO5, expectReject: false },
    { alias: 'Ping Pong', expectedGame: 'Table Tennis', format: MatchFormat.BO3, expectReject: false },
    { alias: 'lawn tennis', expectedGame: 'Tennis', format: MatchFormat.BO3, expectReject: false },
    { alias: 'rl', expectedGame: 'Rocket League', format: MatchFormat.BO7, expectReject: false },
  ];

  for (const item of aliasVerificationList) {
    const resolved = resolveCanonicalGameRule(item.alias);
    assert(
      !resolved.isCustom && resolved.name.toLowerCase() === item.expectedGame.toLowerCase(),
      `Alias "${item.alias}" accurately resolves to canonical "${item.expectedGame}"`
    );

    if (item.expectReject) {
      try {
        validateGameMatchFormat(item.alias, item.format);
        assert(false, `Alias "${item.alias}" with ${item.format} should have been rejected`);
      } catch (err: any) {
        assert(
          err.status === 400 && err.message.includes('is not supported'),
          `Alias "${item.alias}" with ${item.format} correctly rejected with 400: "${err.message}"`
        );
      }
    } else {
      try {
        validateGameMatchFormat(item.alias, item.format);
        assert(true, `Alias "${item.alias}" with ${item.format} is accepted`);
      } catch (err: any) {
        assert(false, `Alias "${item.alias}" with ${item.format} should be accepted: ${err.message}`);
      }
    }
  }

  // ============================================================================
  // SECTION 4: CUSTOM / UNKNOWN COMPETITIONS
  // ============================================================================
  console.log('\n--- Section 4: Custom / Unknown Competitions ---');
  const customGames = [
    'Corporate Showdown',
    'Custom Esports League',
    'My Indie Game',
    'Global Invitational Alpha',
  ];

  for (const customTitle of customGames) {
    const resolved = resolveCanonicalGameRule(customTitle);
    assert(resolved.isCustom === true, `Title "${customTitle}" is recognized as custom (isCustom: true)`);

    // All formats must be accepted for custom competitions
    for (const fmt of allFormats) {
      try {
        validateGameMatchFormat(customTitle, fmt);
        assert(true, `Custom competition "${customTitle}" with ${fmt} is accepted`);
      } catch (err: any) {
        assert(false, `Custom competition "${customTitle}" with ${fmt} should be accepted: ${err.message}`);
      }
    }
  }

  // ============================================================================
  // SECTION 5: RulesService INTEGRATION TESTS (MOCK PRISMA)
  // ============================================================================
  console.log('\n--- Section 5: RulesService Integration Tests ---');

  const createMockService = (gameTitle: string, existingRuleSet: any = null) => {
    const dummyTournament = {
      id: 'tourney-123',
      name: 'Test Tournament',
      gameTitle,
      format: TournamentFormat.SINGLE_ELIMINATION,
      organizerProfile: {
        id: 'org-123',
        userId: 'user-123',
      },
    };

    let storedRuleSet = existingRuleSet;

    const dummyPrisma: any = {
      tournament: {
        findUnique: async ({ where }: any) => {
          if (where.id === 'tourney-123') return dummyTournament;
          return null;
        },
      },
      tournamentRuleSet: {
        findUnique: async ({ where }: any) => {
          if (where.tournamentId === 'tourney-123') return storedRuleSet;
          return null;
        },
        create: async ({ data }: any) => {
          storedRuleSet = { id: 'rule-123', ...data };
          return storedRuleSet;
        },
        update: async ({ data }: any) => {
          const cleanData: any = {};
          for (const key of Object.keys(data)) {
            if (data[key] !== undefined) {
              cleanData[key] = data[key];
            }
          }
          storedRuleSet = { ...storedRuleSet, ...cleanData };
          return storedRuleSet;
        },
      },
    };

    return { service: new RulesService(dummyPrisma), getStored: () => storedRuleSet };
  };

  // Service Test 1: Create RuleSet for Chess with BO3 -> MUST REJECT
  console.log('\n[Service Test 1] Create Chess rules with BO3');
  {
    const { service } = createMockService('Chess');
    const dto: CreateRuleSetDto = { matchFormat: MatchFormat.BO3 };
    try {
      await service.create('tourney-123', 'user-123', dto);
      assert(false, 'Should have thrown BadRequestException for Chess + BO3');
    } catch (err: any) {
      assert(err.status === 400, `Rejected Chess + BO3 with 400: ${err.message}`);
    }
  }

  // Service Test 2: Create RuleSet for Chess with BO1 -> MUST SUCCEED
  console.log('\n[Service Test 2] Create Chess rules with BO1 (Single Match)');
  {
    const { service, getStored } = createMockService('Chess');
    const dto: CreateRuleSetDto = { matchFormat: MatchFormat.BO1 };
    const created = await service.create('tourney-123', 'user-123', dto);
    assert(created.matchFormat === MatchFormat.BO1, 'Successfully created Chess rules with BO1');
    assert(getStored().matchFormat === MatchFormat.BO1, 'Persisted BO1 in storage');
  }

  // Service Test 3: Create RuleSet for Valorant with BO3 -> MUST SUCCEED
  console.log('\n[Service Test 3] Create Valorant rules with BO3');
  {
    const { service, getStored } = createMockService('Valorant');
    const dto: CreateRuleSetDto = { matchFormat: MatchFormat.BO3 };
    const created = await service.create('tourney-123', 'user-123', dto);
    assert(created.matchFormat === MatchFormat.BO3, 'Successfully created Valorant rules with BO3');
    assert(getStored().matchFormat === MatchFormat.BO3, 'Persisted BO3 in storage');
  }

  // Service Test 4: Create RuleSet for Valorant with BO7 -> MUST REJECT
  console.log('\n[Service Test 4] Create Valorant rules with BO7');
  {
    const { service } = createMockService('Valorant');
    const dto: CreateRuleSetDto = { matchFormat: MatchFormat.BO7 };
    try {
      await service.create('tourney-123', 'user-123', dto);
      assert(false, 'Should have thrown BadRequestException for Valorant + BO7');
    } catch (err: any) {
      assert(err.status === 400, `Rejected Valorant + BO7 with 400: ${err.message}`);
    }
  }

  // Service Test 5: Create RuleSet for Rocket League with BO7 -> MUST SUCCEED
  console.log('\n[Service Test 5] Create Rocket League rules with BO7');
  {
    const { service, getStored } = createMockService('Rocket League');
    const dto: CreateRuleSetDto = { matchFormat: MatchFormat.BO7 };
    const created = await service.create('tourney-123', 'user-123', dto);
    assert(created.matchFormat === MatchFormat.BO7, 'Successfully created Rocket League rules with BO7');
    assert(getStored().matchFormat === MatchFormat.BO7, 'Persisted BO7 in storage');
  }

  // Service Test 6: Update RuleSet for Football with BO3 -> MUST REJECT
  console.log('\n[Service Test 6] Update Football rules to BO3');
  {
    const initialRuleSet = { id: 'rule-123', tournamentId: 'tourney-123', matchFormat: MatchFormat.BO1 };
    const { service } = createMockService('Football', initialRuleSet);
    const dto: UpdateRuleSetDto = { matchFormat: MatchFormat.BO3 };
    try {
      await service.update('tourney-123', 'user-123', dto);
      assert(false, 'Should have thrown BadRequestException for Football + BO3 update');
    } catch (err: any) {
      assert(err.status === 400, `Rejected Football update to BO3 with 400: ${err.message}`);
    }
  }

  // Service Test 7: Update RuleSet for Cricket SINGLE_ELIMINATION with allowDraws -> MUST REJECT, valid update succeeds
  console.log('\n[Service Test 7] Cricket SINGLE_ELIMINATION draw rejection and safe update');
  {
    const initialRuleSet = { id: 'rule-123', tournamentId: 'tourney-123', matchFormat: MatchFormat.BO1, allowDraws: false };
    const { service, getStored } = createMockService('Cricket', initialRuleSet);
    const invalidDto: UpdateRuleSetDto = { allowDraws: true };
    try {
      await service.update('tourney-123', 'user-123', invalidDto);
      assert(false, 'Should have thrown BadRequestException for allowDraws in SINGLE_ELIMINATION');
    } catch (err: any) {
      assert(err.status === 400, `Rejected SINGLE_ELIMINATION + allowDraws update with 400: ${err.message}`);
    }

    const validDto: UpdateRuleSetDto = { seedingMethod: 'RANDOM' as any };
    const updated = await service.update('tourney-123', 'user-123', validDto);
    assert(updated.seedingMethod === 'RANDOM', 'Successfully updated non-draw rule setting');
    assert(getStored().matchFormat === MatchFormat.BO1, 'Existing matchFormat untouched and safe');
  }

  // Service Test 8: Custom game creation and update with series format -> MUST SUCCEED
  console.log('\n[Service Test 8] Custom tournament creation and update with BO5');
  {
    const { service, getStored } = createMockService('My Custom League');
    const createDto: CreateRuleSetDto = { matchFormat: MatchFormat.BO5 };
    const created = await service.create('tourney-123', 'user-123', createDto);
    assert(created.matchFormat === MatchFormat.BO5, 'Custom game successfully created with BO5');
    assert(getStored().matchFormat === MatchFormat.BO5, 'Persisted BO5 for custom game');

    const updateDto: UpdateRuleSetDto = { matchFormat: MatchFormat.BO3 };
    const updated = await service.update('tourney-123', 'user-123', updateDto);
    assert(updated.matchFormat === MatchFormat.BO3, 'Custom game successfully updated to BO3');
  }

  // Service Test 9: BO2 + allowDraws allowed for ROUND_ROBIN + Football, rejected for Valorant
  console.log('\n[Service Test 9] Phase 1 BO2 & Draw Validation');
  {
    const createRrMock = (gameTitle: string) => {
      const dummyTournament = {
        id: 'tourney-rr',
        name: 'RR Test',
        gameTitle,
        format: TournamentFormat.ROUND_ROBIN,
        organizerProfile: { id: 'org-123', userId: 'user-123' },
      };
      let storedRuleSet: any = null;
      const dummyPrisma: any = {
        tournament: { findUnique: async ({ where }: any) => (where.id === 'tourney-rr' ? dummyTournament : null) },
        tournamentRuleSet: {
          findUnique: async () => storedRuleSet,
          create: async ({ data }: any) => {
            storedRuleSet = { id: 'rule-rr', ...data };
            return storedRuleSet;
          },
          update: async ({ data }: any) => ({ ...storedRuleSet, ...data }),
        },
      };
      return new RulesService(dummyPrisma);
    };

    const footballService = createRrMock('Football');
    const rrFootball = await footballService.create('tourney-rr', 'user-123', {
      matchFormat: MatchFormat.BO2,
      allowDraws: true,
    });
    assert(rrFootball.matchFormat === MatchFormat.BO2 && rrFootball.allowDraws === true, 'ROUND_ROBIN + Football + BO2 + allowDraws succeeded');

    const valorantService = createRrMock('Valorant');
    try {
      await valorantService.create('tourney-rr', 'user-123', {
        matchFormat: MatchFormat.BO2,
        allowDraws: true,
      });
      assert(false, 'Should have rejected Valorant + BO2 in ROUND_ROBIN');
    } catch (err: any) {
      assert(err.status === 400, `Rejected Valorant + BO2 in ROUND_ROBIN: ${err.message}`);
    }
  }

  console.log('\n================================================================');
  console.log(`VERIFICATION SUMMARY: ${passedTests} PASSED, ${failedTests} FAILED`);
  console.log('================================================================');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal execution error:', err);
  process.exit(1);
});
