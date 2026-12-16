-- CreateTable
CREATE TABLE IF NOT EXISTS "Game" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "category" TEXT NOT NULL,
    "secondaryCategories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "playerType" TEXT NOT NULL,
    "defaultTeamSize" INTEGER,
    "minTeamSize" INTEGER,
    "defaultSubstituteLimit" INTEGER NOT NULL DEFAULT 0,
    "supportsTeams" BOOLEAN NOT NULL DEFAULT false,
    "supportedFormats" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "minParticipants" INTEGER NOT NULL DEFAULT 4,
    "maxParticipants" INTEGER NOT NULL DEFAULT 64,
    "icon" TEXT NOT NULL DEFAULT 'Gamepad2',
    "supportsBestOf" BOOLEAN NOT NULL DEFAULT false,
    "defaultMatchFormat" TEXT NOT NULL DEFAULT 'Single Match',
    "allowedMatchFormats" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "scoreRule" TEXT NOT NULL DEFAULT 'NUMERIC_SCORE',
    "subUnitType" TEXT NOT NULL DEFAULT 'GAME',
    "resultEntryType" TEXT NOT NULL DEFAULT 'NUMERIC_SCORE',
    "arenaType" TEXT,
    "platform" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Game_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "GameCompetitionMode" (
    "id" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "playersPerEntry" INTEGER NOT NULL,
    "teamBased" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "GameCompetitionMode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "GameAlias" (
    "alias" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,

    CONSTRAINT "GameAlias_pkey" PRIMARY KEY ("alias")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Game_name_key" ON "Game"("name");
CREATE INDEX IF NOT EXISTS "Game_active_sortOrder_idx" ON "Game"("active", "sortOrder");
CREATE INDEX IF NOT EXISTS "Game_category_idx" ON "Game"("category");
CREATE UNIQUE INDEX IF NOT EXISTS "GameCompetitionMode_gameId_name_key" ON "GameCompetitionMode"("gameId", "name");
CREATE INDEX IF NOT EXISTS "GameCompetitionMode_gameId_idx" ON "GameCompetitionMode"("gameId");
CREATE INDEX IF NOT EXISTS "GameAlias_gameId_idx" ON "GameAlias"("gameId");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GameCompetitionMode_gameId_fkey') THEN
    ALTER TABLE "GameCompetitionMode" ADD CONSTRAINT "GameCompetitionMode_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GameAlias_gameId_fkey') THEN
    ALTER TABLE "GameAlias" ADD CONSTRAINT "GameAlias_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Seed Authoritative Game Catalog (66 games)
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'valorant', 'Valorant', true, 0, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 5, 5, 2, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Swiss', 'Group Stage + Playoffs']::TEXT[], 4, 128, 'Swords',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'MAP', 'SUB_UNIT_WINNER', 'Squad Arena', 'PC',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('valorant__5v5', 'valorant', '5v5', 5, true, 0)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'cs2', 'Counter-Strike 2', true, 1, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 5, 5, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Swiss', 'Group Stage + Playoffs']::TEXT[], 4, 128, 'Swords',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'MAP', 'SUB_UNIT_WINNER', 'Squad Arena', 'PC',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'lol', 'League of Legends', true, 2, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 5, 5, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Swiss', 'Group Stage + Playoffs']::TEXT[], 4, 128, 'Sparkles',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'GAME', 'SUB_UNIT_WINNER', 'Squad Arena', 'PC',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'dota2', 'Dota 2', true, 3, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 5, 5, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Swiss', 'Group Stage + Playoffs']::TEXT[], 4, 128, 'Sparkles',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'GAME', 'SUB_UNIT_WINNER', 'Squad Arena', 'PC',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'r6s', 'Rainbow Six Siege', true, 4, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 5, 5, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Swiss', 'Group Stage + Playoffs']::TEXT[], 4, 128, 'Shield',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'MAP', 'SUB_UNIT_WINNER', 'Squad Arena', 'PC',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'overwatch2', 'Overwatch 2', true, 5, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 5, 5, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Swiss', 'Group Stage + Playoffs']::TEXT[], 4, 128, 'Zap',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'MAP', 'SUB_UNIT_WINNER', 'Squad Arena', 'PC',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'rocketleague', 'Rocket League', true, 6, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 3, 2, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Round Robin', 'Group Stage + Playoffs']::TEXT[], 2, 64, 'Flame',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5', 'BO7']::TEXT[],
  'BEST_OF_SERIES', 'GAME', 'SUB_UNIT_WINNER', 'Squad Arena', 'PC',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('rocketleague__duel_1v1_', 'rocketleague', 'Duel (1v1)', 1, false, 0)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('rocketleague__doubles_2v2_', 'rocketleague', 'Doubles (2v2)', 2, true, 1)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('rocketleague__standard_3v3_', 'rocketleague', 'Standard (3v3)', 3, true, 2)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'fortnite', 'Fortnite', true, 7, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 4, 4, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Group Stage + Playoffs']::TEXT[], 4, 100, 'Compass',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'PLACEMENT', 'Battle Arena', 'PC',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'apexlegends', 'Apex Legends', true, 8, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 3, 3, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Group Stage + Playoffs']::TEXT[], 3, 60, 'Target',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'PLACEMENT', 'Battle Arena', 'PC',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'pubgpc', 'PUBG PC', true, 9, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 4, 4, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Group Stage + Playoffs']::TEXT[], 4, 100, 'Skull',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'PLACEMENT', 'Squad Arena', 'PC',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'pubgmobile', 'PUBG Mobile', true, 10, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 4, 2, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Group Stage + Playoffs']::TEXT[], 4, 100, 'Smartphone',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'PLACEMENT', 'Battle Arena', 'Mobile',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('pubgmobile__solo', 'pubgmobile', 'Solo', 1, false, 0)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('pubgmobile__duo', 'pubgmobile', 'Duo', 2, true, 1)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('pubgmobile__squad', 'pubgmobile', 'Squad', 4, true, 2)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'bgmi', 'BGMI', true, 11, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 4, 2, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Group Stage + Playoffs']::TEXT[], 4, 100, 'Smartphone',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'PLACEMENT', 'Battle Arena', 'Mobile',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('bgmi__solo', 'bgmi', 'Solo', 1, false, 0)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('bgmi__duo', 'bgmi', 'Duo', 2, true, 1)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('bgmi__squad', 'bgmi', 'Squad', 4, true, 2)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'freefire', 'Free Fire', true, 12, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 4, 2, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Group Stage + Playoffs']::TEXT[], 4, 100, 'Smartphone',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'PLACEMENT', 'Battle Arena', 'Mobile',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('freefire__solo', 'freefire', 'Solo', 1, false, 0)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('freefire__duo', 'freefire', 'Duo', 2, true, 1)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('freefire__squad', 'freefire', 'Squad', 4, true, 2)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'freefiremax', 'Free Fire MAX', true, 13, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 4, 2, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Group Stage + Playoffs']::TEXT[], 4, 100, 'Smartphone',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'PLACEMENT', 'Battle Arena', 'Mobile',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('freefiremax__solo', 'freefiremax', 'Solo', 1, false, 0)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('freefiremax__duo', 'freefiremax', 'Duo', 2, true, 1)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('freefiremax__squad', 'freefiremax', 'Squad', 4, true, 2)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'cod', 'Call of Duty', true, 14, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 5, 5, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Swiss', 'Group Stage + Playoffs']::TEXT[], 4, 64, 'Target',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'MAP', 'SUB_UNIT_WINNER', 'Squad Arena', 'PC',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'codmobile', 'Call of Duty Mobile', true, 15, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 5, 5, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Swiss', 'Group Stage + Playoffs']::TEXT[], 4, 64, 'Smartphone',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'MAP', 'SUB_UNIT_WINNER', 'Squad Arena', 'Mobile',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'codmobile_br', 'Call of Duty: Mobile (Battle Royale)', true, 16, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 4, 2, 0, true,
  ARRAY['Battle Royale']::TEXT[], 4, 100, 'Smartphone',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'PLACEMENT', 'Battle Arena', 'Mobile',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('codmobile_br__solo', 'codmobile_br', 'Solo', 1, false, 0)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('codmobile_br__duo', 'codmobile_br', 'Duo', 2, true, 1)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('codmobile_br__squad', 'codmobile_br', 'Squad', 4, true, 2)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'codmobile_mp', 'Call of Duty: Mobile (Multiplayer)', true, 17, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 5, 5, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Swiss', 'Group Stage + Playoffs']::TEXT[], 4, 64, 'Smartphone',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'MAP', 'SUB_UNIT_WINNER', 'Squad Arena', 'Mobile',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('codmobile_mp__5v5_search_destroy', 'codmobile_mp', '5v5 Search & Destroy', 5, true, 0)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('codmobile_mp__5v5_hardpoint', 'codmobile_mp', '5v5 Hardpoint', 5, true, 1)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'codwarzone', 'Call of Duty: Warzone', true, 18, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 4, 4, 0, true,
  ARRAY['Battle Royale']::TEXT[], 4, 100, 'Target',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'PLACEMENT', 'Battle Arena', 'PC',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'mobilelegends', 'Mobile Legends', true, 19, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 5, 5, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Swiss', 'Group Stage + Playoffs']::TEXT[], 4, 64, 'Smartphone',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'GAME', 'SUB_UNIT_WINNER', 'Squad Arena', 'Mobile',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'honorofkings', 'Honor of Kings', true, 20, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 5, 5, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Swiss', 'Group Stage + Playoffs']::TEXT[], 4, 64, 'Crown',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'GAME', 'SUB_UNIT_WINNER', 'Squad Arena', 'Mobile',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'arenaofvalor', 'Arena of Valor', true, 21, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 5, 5, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Swiss', 'Group Stage + Playoffs']::TEXT[], 4, 64, 'Swords',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'GAME', 'SUB_UNIT_WINNER', 'Squad Arena', 'Mobile',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'clashroyale', 'Clash Royale', true, 22, 'Esports', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Double Elimination', 'Round Robin', 'Swiss']::TEXT[], 2, 128, 'Smartphone',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'GAME', 'SUB_UNIT_WINNER', 'Clash Arena', 'Mobile',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'clashofclans', 'Clash of Clans', true, 23, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 5, 5, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Group Stage + Playoffs']::TEXT[], 2, 64, 'Home',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Mobile',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'brawlstars', 'Brawl Stars', true, 24, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 3, 3, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Round Robin', 'Group Stage + Playoffs']::TEXT[], 2, 64, 'Star',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'GAME', 'SUB_UNIT_WINNER', 'Clash Arena', 'Mobile',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'eafc', 'EA FC', true, 25, 'Esports', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Double Elimination', 'Round Robin', 'Group Stage + Playoffs']::TEXT[], 2, 128, 'Gamepad2',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Clash Arena', 'PC',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'efootball', 'eFootball', true, 26, 'Esports', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Double Elimination', 'Round Robin', 'Group Stage + Playoffs']::TEXT[], 2, 128, 'Gamepad2',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Clash Arena', 'PC',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'tft', 'Teamfight Tactics', true, 27, 'Esports', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Round Robin', 'Swiss', 'Group Stage + Playoffs']::TEXT[], 4, 128, 'Coins',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'PC',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'hearthstone', 'Hearthstone', true, 28, 'Esports', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Double Elimination', 'Swiss', 'Group Stage + Playoffs']::TEXT[], 2, 256, 'Layers',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'GAME', 'SUB_UNIT_WINNER', 'Squad Arena', 'PC',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'marvelrivals', 'Marvel Rivals', true, 29, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 6, 6, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Swiss', 'Group Stage + Playoffs']::TEXT[], 4, 64, 'Zap',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'MAP', 'SUB_UNIT_WINNER', 'Squad Arena', 'PC',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'pokemonunite', 'Pokémon Unite', true, 30, 'Esports', ARRAY[]::TEXT[],
  'TEAM', 5, 5, 0, true,
  ARRAY['Single Elimination', 'Double Elimination', 'Round Robin', 'Group Stage + Playoffs']::TEXT[], 2, 64, 'Flame',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'GAME', 'SUB_UNIT_WINNER', 'Squad Arena', 'Mobile',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'sf6', 'Street Fighter', true, 31, 'Esports', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Double Elimination', 'Swiss']::TEXT[], 2, 512, 'Swords',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'ROUND', 'SUB_UNIT_WINNER', 'Clash Arena', 'PC',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'tekken8', 'Tekken', true, 32, 'Esports', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Double Elimination', 'Swiss']::TEXT[], 2, 512, 'Swords',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'ROUND', 'SUB_UNIT_WINNER', 'Clash Arena', 'PC',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'mk1', 'Mortal Kombat', true, 33, 'Esports', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Double Elimination', 'Swiss']::TEXT[], 2, 512, 'Swords',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'ROUND', 'SUB_UNIT_WINNER', 'Clash Arena', 'PC',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'chess', 'Chess', true, 34, 'Esports', ARRAY['Board Games']::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Swiss', 'Round Robin', 'Single Elimination', 'Double Elimination']::TEXT[], 2, 256, 'Crown',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'BRACKET_WINNER_ONLY', 'NONE', 'WIN_DRAW_LOSS', 'Clash Arena', 'Online',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('chess__individual', 'chess', 'Individual', 1, false, 0)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'carrom', 'Carrom', true, 35, 'Board Games', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, 2, 0, false,
  ARRAY['Single Elimination', 'Double Elimination', 'Round Robin']::TEXT[], 2, 64, 'Disc',
  true, 'Single Match', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'GAME', 'SUB_UNIT_WINNER', 'Clash Arena', 'Board',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('carrom__singles', 'carrom', 'Singles', 1, false, 0)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('carrom__doubles', 'carrom', 'Doubles', 2, true, 1)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('carrom__mixed_doubles', 'carrom', 'Mixed Doubles', 2, true, 2)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'checkers', 'Checkers', true, 36, 'Board Games', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Double Elimination', 'Round Robin']::TEXT[], 2, 128, 'Grid',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Board',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'poker', 'Poker', true, 37, 'Card Games', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Round Robin', 'Group Stage + Playoffs']::TEXT[], 4, 200, 'Layers',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Board',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'bridge', 'Bridge', true, 38, 'Card Games', ARRAY[]::TEXT[],
  'TEAM', 2, 2, 0, true,
  ARRAY['Round Robin', 'Swiss', 'Single Elimination', 'Double Elimination']::TEXT[], 4, 64, 'Layers',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Board',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'football', 'Football', true, 39, 'Sports', ARRAY[]::TEXT[],
  'TEAM', 11, 5, 0, true,
  ARRAY['Round Robin', 'Group Stage + Playoffs', 'Single Elimination', 'Double Elimination']::TEXT[], 2, 32, 'Trophy',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('football__5_a_side', 'football', '5-a-side', 5, true, 0)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('football__7_a_side', 'football', '7-a-side', 7, true, 1)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('football__11_a_side', 'football', '11-a-side', 11, true, 2)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'futsal', 'Futsal', true, 40, 'Sports', ARRAY[]::TEXT[],
  'TEAM', 5, 5, 0, true,
  ARRAY['Round Robin', 'Group Stage + Playoffs', 'Single Elimination', 'Double Elimination']::TEXT[], 2, 32, 'Trophy',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'basketball', 'Basketball', true, 41, 'Sports', ARRAY[]::TEXT[],
  'TEAM', 5, 3, 0, true,
  ARRAY['Round Robin', 'Group Stage + Playoffs', 'Single Elimination', 'Double Elimination']::TEXT[], 2, 64, 'Target',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('basketball__3x3', 'basketball', '3x3', 3, true, 0)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('basketball__5v5', 'basketball', '5v5', 5, true, 1)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'volleyball', 'Volleyball', true, 42, 'Sports', ARRAY[]::TEXT[],
  'TEAM', 6, 6, 0, true,
  ARRAY['Round Robin', 'Group Stage + Playoffs', 'Single Elimination', 'Double Elimination']::TEXT[], 2, 64, 'Trophy',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'SET', 'NUMERIC_SCORE', 'Squad Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'cricket', 'Cricket', true, 43, 'Sports', ARRAY[]::TEXT[],
  'TEAM', 11, 6, 4, true,
  ARRAY['Round Robin', 'Group Stage + Playoffs', 'Single Elimination', 'Double Elimination']::TEXT[], 2, 32, 'Trophy',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'BRACKET_WINNER_ONLY', 'NONE', 'CRICKET_SCORE', 'Squad Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('cricket__6_a_side', 'cricket', '6-a-side', 6, true, 0)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('cricket__8_a_side', 'cricket', '8-a-side', 8, true, 1)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('cricket__11_a_side', 'cricket', '11-a-side', 11, true, 2)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'kabaddi', 'Kabaddi', true, 44, 'Sports', ARRAY[]::TEXT[],
  'TEAM', 7, 7, 0, true,
  ARRAY['Round Robin', 'Group Stage + Playoffs', 'Single Elimination', 'Double Elimination']::TEXT[], 2, 32, 'Shield',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'SET', 'SUB_UNIT_WINNER', 'Squad Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'khokho', 'Kho Kho', true, 45, 'Sports', ARRAY[]::TEXT[],
  'TEAM', 12, 12, 0, true,
  ARRAY['Round Robin', 'Group Stage + Playoffs', 'Single Elimination', 'Double Elimination']::TEXT[], 2, 32, 'Trophy',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'badminton', 'Badminton', true, 46, 'Sports', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, 2, 0, false,
  ARRAY['Single Elimination', 'Double Elimination', 'Round Robin', 'Swiss']::TEXT[], 2, 128, 'Activity',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'SET', 'SUB_UNIT_WINNER', 'Clash Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('badminton__singles', 'badminton', 'Singles', 1, false, 0)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('badminton__doubles', 'badminton', 'Doubles', 2, true, 1)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('badminton__mixed_doubles', 'badminton', 'Mixed Doubles', 2, true, 2)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'tabletennis', 'Table Tennis', true, 47, 'Sports', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, 2, 0, false,
  ARRAY['Single Elimination', 'Double Elimination', 'Round Robin', 'Swiss']::TEXT[], 2, 128, 'Activity',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'GAME', 'SUB_UNIT_WINNER', 'Clash Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('tabletennis__singles', 'tabletennis', 'Singles', 1, false, 0)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('tabletennis__doubles', 'tabletennis', 'Doubles', 2, true, 1)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('tabletennis__mixed_doubles', 'tabletennis', 'Mixed Doubles', 2, true, 2)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'tennis', 'Tennis', true, 48, 'Sports', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, 2, 0, false,
  ARRAY['Single Elimination', 'Double Elimination', 'Round Robin', 'Swiss']::TEXT[], 2, 128, 'Activity',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'SET', 'SUB_UNIT_WINNER', 'Clash Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('tennis__singles', 'tennis', 'Singles', 1, false, 0)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('tennis__doubles', 'tennis', 'Doubles', 2, true, 1)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "GameCompetitionMode" ("id", "gameId", "name", "playersPerEntry", "teamBased", "sortOrder")
VALUES ('tennis__mixed_doubles', 'tennis', 'Mixed Doubles', 2, true, 2)
ON CONFLICT ("gameId", "name") DO UPDATE SET
  "playersPerEntry" = EXCLUDED."playersPerEntry",
  "teamBased" = EXCLUDED."teamBased",
  "sortOrder" = EXCLUDED."sortOrder";
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'squash', 'Squash', true, 49, 'Sports', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Double Elimination', 'Round Robin', 'Swiss']::TEXT[], 2, 64, 'Activity',
  true, 'BO3', ARRAY['Single Match', 'BO1', 'BO3', 'BO5']::TEXT[],
  'BEST_OF_SERIES', 'GAME', 'SUB_UNIT_WINNER', 'Squad Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'baseball', 'Baseball', true, 50, 'Sports', ARRAY[]::TEXT[],
  'TEAM', 9, 9, 0, true,
  ARRAY['Round Robin', 'Group Stage + Playoffs', 'Single Elimination', 'Double Elimination']::TEXT[], 2, 32, 'Trophy',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'softball', 'Softball', true, 51, 'Sports', ARRAY[]::TEXT[],
  'TEAM', 9, 9, 0, true,
  ARRAY['Round Robin', 'Group Stage + Playoffs', 'Single Elimination', 'Double Elimination']::TEXT[], 2, 32, 'Trophy',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'hockey', 'Hockey', true, 52, 'Sports', ARRAY[]::TEXT[],
  'TEAM', 11, 11, 0, true,
  ARRAY['Round Robin', 'Group Stage + Playoffs', 'Single Elimination', 'Double Elimination']::TEXT[], 2, 32, 'Trophy',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'rugby', 'Rugby', true, 53, 'Sports', ARRAY[]::TEXT[],
  'TEAM', 15, 15, 0, true,
  ARRAY['Round Robin', 'Group Stage + Playoffs', 'Single Elimination', 'Double Elimination']::TEXT[], 2, 32, 'Shield',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'handball', 'Handball', true, 54, 'Sports', ARRAY[]::TEXT[],
  'TEAM', 7, 7, 0, true,
  ARRAY['Round Robin', 'Group Stage + Playoffs', 'Single Elimination', 'Double Elimination']::TEXT[], 2, 32, 'Trophy',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'athletics', 'Athletics', true, 55, 'Sports', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Round Robin', 'Group Stage + Playoffs']::TEXT[], 2, 128, 'Activity',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'swimming', 'Swimming', true, 56, 'Sports', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Round Robin', 'Group Stage + Playoffs']::TEXT[], 2, 128, 'Activity',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  '8ballpool', '8 Ball Pool', true, 57, 'Board Games', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Double Elimination', 'Round Robin']::TEXT[], 2, 64, 'Circle',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Board',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'snooker', 'Snooker', true, 58, 'Sports', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Double Elimination', 'Round Robin']::TEXT[], 2, 64, 'Circle',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'golf', 'Golf', true, 59, 'Sports', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Round Robin']::TEXT[], 2, 128, 'Target',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'boxing', 'Boxing', true, 60, 'Sports', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination']::TEXT[], 2, 32, 'Shield',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'BRACKET_WINNER_ONLY', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'bowling', 'Bowling', true, 61, 'Sports', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Round Robin']::TEXT[], 2, 64, 'Target',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Sport',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'ludo', 'Ludo', true, 62, 'Board Games', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Round Robin']::TEXT[], 2, 64, 'Grid',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'BRACKET_WINNER_ONLY', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Board',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'uno', 'Uno', true, 63, 'Card Games', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Round Robin']::TEXT[], 2, 64, 'Layers',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Board',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'monopoly', 'Monopoly', true, 64, 'Board Games', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Round Robin']::TEXT[], 2, 32, 'Grid',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'BRACKET_WINNER_ONLY', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Board',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;
INSERT INTO "Game" (
  "id", "name", "active", "sortOrder", "category", "secondaryCategories",
  "playerType", "defaultTeamSize", "minTeamSize", "defaultSubstituteLimit", "supportsTeams",
  "supportedFormats", "minParticipants", "maxParticipants", "icon",
  "supportsBestOf", "defaultMatchFormat", "allowedMatchFormats",
  "scoreRule", "subUnitType", "resultEntryType", "arenaType", "platform",
  "createdAt", "updatedAt"
) VALUES (
  'scrabble', 'Scrabble', true, 65, 'Board Games', ARRAY[]::TEXT[],
  'INDIVIDUAL', 1, NULL, 0, false,
  ARRAY['Single Elimination', 'Round Robin']::TEXT[], 2, 64, 'Grid',
  false, 'Single Match', ARRAY['Single Match']::TEXT[],
  'NUMERIC_SCORE', 'NONE', 'NUMERIC_SCORE', 'Squad Arena', 'Board',
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "category" = EXCLUDED."category",
  "secondaryCategories" = EXCLUDED."secondaryCategories",
  "playerType" = EXCLUDED."playerType",
  "defaultTeamSize" = EXCLUDED."defaultTeamSize",
  "minTeamSize" = EXCLUDED."minTeamSize",
  "defaultSubstituteLimit" = EXCLUDED."defaultSubstituteLimit",
  "supportsTeams" = EXCLUDED."supportsTeams",
  "supportedFormats" = EXCLUDED."supportedFormats",
  "minParticipants" = EXCLUDED."minParticipants",
  "maxParticipants" = EXCLUDED."maxParticipants",
  "icon" = EXCLUDED."icon",
  "supportsBestOf" = EXCLUDED."supportsBestOf",
  "defaultMatchFormat" = EXCLUDED."defaultMatchFormat",
  "allowedMatchFormats" = EXCLUDED."allowedMatchFormats",
  "scoreRule" = EXCLUDED."scoreRule",
  "subUnitType" = EXCLUDED."subUnitType",
  "resultEntryType" = EXCLUDED."resultEntryType",
  "arenaType" = EXCLUDED."arenaType",
  "platform" = EXCLUDED."platform",
  "updatedAt" = CURRENT_TIMESTAMP;

-- Seed Canonical Game Aliases (61 aliases)
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('soccer', 'football')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('association football', 'football')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('ping pong', 'tabletennis')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('pool', '8ballpool')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('8 ball pool', '8ballpool')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('snooker', 'snooker')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('lawn tennis', 'tennis')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('battlegrounds mobile india', 'bgmi')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('apex', 'apexlegends')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('apex legends', 'apexlegends')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('pubg', 'pubgpc')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('pubg pc', 'pubgpc')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('pubg mobile', 'pubgmobile')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('garena free fire', 'freefire')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('free fire', 'freefire')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('free fire max', 'freefiremax')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('cod warzone', 'codwarzone')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('call of duty warzone', 'codwarzone')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('warzone', 'codwarzone')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('cod mobile br', 'codmobile_br')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('call of duty mobile br', 'codmobile_br')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('counter strike 2', 'cs2')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('counter strike', 'cs2')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('cs 2', 'cs2')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('csgo', 'cs2')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('cs go', 'cs2')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('rainbow six', 'r6s')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('rainbow six siege', 'r6s')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('overwatch', 'overwatch2')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('cod', 'cod')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('call of duty', 'cod')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('cod mobile', 'codmobile')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('call of duty mobile', 'codmobile')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('cod mobile mp', 'codmobile_mp')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('call of duty mobile mp', 'codmobile_mp')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('league of legends', 'lol')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('dota', 'dota2')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('dota 2', 'dota2')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('rocket league', 'rocketleague')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('rl', 'rocketleague')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('tekken 8', 'tekken8')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('tekken 7', 'tekken8')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('tekken', 'tekken8')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('street fighter 6', 'sf6')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('street fighter', 'sf6')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('mortal kombat 1', 'mk1')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('mortal kombat', 'mk1')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('ea fc', 'eafc')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('fifa', 'eafc')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('fifa 23', 'eafc')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('fifa 24', 'eafc')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('ea sports fc', 'eafc')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('ea sports fc 24', 'eafc')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('ea fc 24', 'eafc')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('fc 24', 'eafc')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('pes', 'efootball')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('pro evolution soccer', 'efootball')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('teamfight tactics', 'tft')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('team fight tactics', 'tft')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('tft', 'tft')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
INSERT INTO "GameAlias" ("alias", "gameId")
VALUES ('ludo king', 'ludo')
ON CONFLICT ("alias") DO UPDATE SET "gameId" = EXCLUDED."gameId";
