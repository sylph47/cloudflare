-- D1 table and index definitions for the existing BracTrac game catalog.
-- Canonical catalog seed rows remain to be ported separately from the source migration.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS "Game" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" INTEGER NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "category" TEXT NOT NULL,
    "secondaryCategories" TEXT DEFAULT ARRAY[],
    "playerType" TEXT NOT NULL,
    "defaultTeamSize" INTEGER,
    "minTeamSize" INTEGER,
    "defaultSubstituteLimit" INTEGER NOT NULL DEFAULT 0,
    "supportsTeams" INTEGER NOT NULL DEFAULT false,
    "supportedFormats" TEXT DEFAULT ARRAY[],
    "minParticipants" INTEGER NOT NULL DEFAULT 4,
    "maxParticipants" INTEGER NOT NULL DEFAULT 64,
    "icon" TEXT NOT NULL DEFAULT 'Gamepad2',
    "supportsBestOf" INTEGER NOT NULL DEFAULT false,
    "defaultMatchFormat" TEXT NOT NULL DEFAULT 'Single Match',
    "allowedMatchFormats" TEXT DEFAULT ARRAY[],
    "scoreRule" TEXT NOT NULL DEFAULT 'NUMERIC_SCORE',
    "subUnitType" TEXT NOT NULL DEFAULT 'GAME',
    "resultEntryType" TEXT NOT NULL DEFAULT 'NUMERIC_SCORE',
    "arenaType" TEXT,
    "platform" TEXT,
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Game_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "GameCompetitionMode" (
    "id" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "playersPerEntry" INTEGER NOT NULL,
    "teamBased" INTEGER NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "GameCompetitionMode_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "GameAlias" (
    "alias" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,

    CONSTRAINT "GameAlias_pkey" PRIMARY KEY ("alias")
);

CREATE INDEX IF NOT EXISTS "Game_active_sortOrder_idx" ON "Game"("active", "sortOrder");

CREATE INDEX IF NOT EXISTS "Game_category_idx" ON "Game"("category");

CREATE INDEX IF NOT EXISTS "GameCompetitionMode_gameId_idx" ON "GameCompetitionMode"("gameId");

CREATE INDEX IF NOT EXISTS "GameAlias_gameId_idx" ON "GameAlias"("gameId");

CREATE UNIQUE INDEX IF NOT EXISTS "Game_name_key" ON "Game"("name");

CREATE UNIQUE INDEX IF NOT EXISTS "GameCompetitionMode_gameId_name_key" ON "GameCompetitionMode"("gameId", "name");
