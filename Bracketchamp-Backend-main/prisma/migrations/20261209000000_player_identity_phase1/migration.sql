-- BracTrac Player Identity System: Phase 1 - Additive Database Migration
-- Safe, idempotent PostgreSQL migration preserving all existing data.
--
-- Rollback SQL (manual rollback only; do not execute in migrate deploy):
--   DROP TABLE IF EXISTS "OAuthLinkSession";
--   DROP TABLE IF EXISTS "PlayerPlayedGame";
--   DROP TABLE IF EXISTS "ConnectedAccount";
--   DROP TYPE IF EXISTS "ConnectedAccountProvider";

-- 1. Create ConnectedAccountProvider enum safely
DO $$ BEGIN
  CREATE TYPE "ConnectedAccountProvider" AS ENUM ('DISCORD', 'STEAM', 'TWITCH', 'GOOGLE');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 2. Create ConnectedAccount table
CREATE TABLE IF NOT EXISTS "ConnectedAccount" (
  "id" UUID NOT NULL,
  "playerProfileId" UUID NOT NULL,
  "provider" "ConnectedAccountProvider" NOT NULL,
  "externalUserId" TEXT NOT NULL,
  "externalUsername" TEXT,
  "externalDisplayName" TEXT,
  "externalAvatarUrl" TEXT,
  "verifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ConnectedAccount_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ConnectedAccount_provider_externalUserId_key"
  ON "ConnectedAccount"("provider", "externalUserId");
CREATE UNIQUE INDEX IF NOT EXISTS "ConnectedAccount_playerProfileId_provider_key"
  ON "ConnectedAccount"("playerProfileId", "provider");
CREATE INDEX IF NOT EXISTS "ConnectedAccount_playerProfileId_idx"
  ON "ConnectedAccount"("playerProfileId");
CREATE INDEX IF NOT EXISTS "ConnectedAccount_provider_externalUserId_idx"
  ON "ConnectedAccount"("provider", "externalUserId");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ConnectedAccount_playerProfileId_fkey') THEN
    ALTER TABLE "ConnectedAccount"
      ADD CONSTRAINT "ConnectedAccount_playerProfileId_fkey"
      FOREIGN KEY ("playerProfileId") REFERENCES "PlayerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- 3. Create OAuthLinkSession table for single-use cryptographic state & CSRF nonce binding
CREATE TABLE IF NOT EXISTS "OAuthLinkSession" (
  "id" UUID NOT NULL,
  "playerProfileId" UUID NOT NULL,
  "provider" "ConnectedAccountProvider" NOT NULL,
  "stateHash" TEXT NOT NULL,
  "launchTicketHash" TEXT,
  "nonceHash" TEXT,
  "codeVerifier" TEXT,
  "redirectMode" TEXT NOT NULL DEFAULT 'web',
  "appRedirectUri" TEXT,
  "webOrigin" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "OAuthLinkSession_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "OAuthLinkSession_stateHash_key"
  ON "OAuthLinkSession"("stateHash");
CREATE UNIQUE INDEX IF NOT EXISTS "OAuthLinkSession_launchTicketHash_key"
  ON "OAuthLinkSession"("launchTicketHash");
CREATE INDEX IF NOT EXISTS "OAuthLinkSession_playerProfileId_idx"
  ON "OAuthLinkSession"("playerProfileId");
CREATE INDEX IF NOT EXISTS "OAuthLinkSession_expiresAt_idx"
  ON "OAuthLinkSession"("expiresAt");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'OAuthLinkSession_playerProfileId_fkey') THEN
    ALTER TABLE "OAuthLinkSession"
      ADD CONSTRAINT "OAuthLinkSession_playerProfileId_fkey"
      FOREIGN KEY ("playerProfileId") REFERENCES "PlayerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- 4. Create PlayerPlayedGame table for canonical Games Played derived from actual participation
CREATE TABLE IF NOT EXISTS "PlayerPlayedGame" (
  "id" UUID NOT NULL,
  "playerProfileId" UUID NOT NULL,
  "gameId" TEXT NOT NULL,
  "firstParticipatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastParticipatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "tournamentsCount" INTEGER NOT NULL DEFAULT 1,
  "lastTournamentId" UUID,
  "hasCompletedTournament" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "PlayerPlayedGame_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PlayerPlayedGame_playerProfileId_gameId_key"
  ON "PlayerPlayedGame"("playerProfileId", "gameId");
CREATE INDEX IF NOT EXISTS "PlayerPlayedGame_playerProfileId_idx"
  ON "PlayerPlayedGame"("playerProfileId");
CREATE INDEX IF NOT EXISTS "PlayerPlayedGame_gameId_idx"
  ON "PlayerPlayedGame"("gameId");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PlayerPlayedGame_playerProfileId_fkey') THEN
    ALTER TABLE "PlayerPlayedGame"
      ADD CONSTRAINT "PlayerPlayedGame_playerProfileId_fkey"
      FOREIGN KEY ("playerProfileId") REFERENCES "PlayerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
