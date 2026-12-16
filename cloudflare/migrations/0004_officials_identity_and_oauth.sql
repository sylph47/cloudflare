-- Cloudflare D1 port of official management, invitations and player identity.
-- Provider enum values are enforced with SQLite CHECK constraints.
PRAGMA foreign_keys = ON;

-- CreateTable
CREATE TABLE "TournamentOfficial" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'REFEREE',
    "status" TEXT NOT NULL DEFAULT 'Available',
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TEXT NOT NULL,

    CONSTRAINT "TournamentOfficial_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TournamentOfficial_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE,
    CONSTRAINT "TournamentOfficial_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE
);

-- CreateTable
CREATE TABLE "MatchOfficialAssignment" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "tournamentOfficialId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'MAIN_REFEREE',
    "assignedAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchOfficialAssignment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MatchOfficialAssignment_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "BracketMatch"("id") ON DELETE CASCADE,
    CONSTRAINT "MatchOfficialAssignment_tournamentOfficialId_fkey" FOREIGN KEY ("tournamentOfficialId") REFERENCES "TournamentOfficial"("id") ON DELETE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "TournamentOfficial_tournamentId_userId_key" ON "TournamentOfficial"("tournamentId", "userId");

-- CreateIndex
CREATE INDEX "TournamentOfficial_tournamentId_idx" ON "TournamentOfficial"("tournamentId");

-- CreateIndex
CREATE INDEX "TournamentOfficial_userId_idx" ON "TournamentOfficial"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "MatchOfficialAssignment_matchId_tournamentOfficialId_key" ON "MatchOfficialAssignment"("matchId", "tournamentOfficialId");

-- CreateIndex
CREATE INDEX "MatchOfficialAssignment_matchId_idx" ON "MatchOfficialAssignment"("matchId");

-- CreateIndex
CREATE INDEX "MatchOfficialAssignment_tournamentOfficialId_idx" ON "MatchOfficialAssignment"("tournamentOfficialId");

-- CreateTable
CREATE TABLE "OfficialInvitation" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "invitedByUserId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phoneNumber" TEXT,
    "role" TEXT NOT NULL DEFAULT 'REFEREE',
    "tokenHash" TEXT NOT NULL,
    "inviteCode" TEXT NOT NULL,
    "status" TEXT CHECK ("status" IN ('PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED', 'DECLINED')) NOT NULL DEFAULT 'PENDING',
    "expiresAt" TEXT NOT NULL,
    "acceptedAt" TEXT,
    "acceptedByUserId" TEXT,
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TEXT NOT NULL,

    CONSTRAINT "OfficialInvitation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "OfficialInvitation_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE,
    CONSTRAINT "OfficialInvitation_invitedByUserId_fkey" FOREIGN KEY ("invitedByUserId") REFERENCES "User"("id") ON DELETE CASCADE,
    CONSTRAINT "OfficialInvitation_acceptedByUserId_fkey" FOREIGN KEY ("acceptedByUserId") REFERENCES "User"("id") ON DELETE SET NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "OfficialInvitation_tokenHash_key" ON "OfficialInvitation"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "OfficialInvitation_inviteCode_key" ON "OfficialInvitation"("inviteCode");

-- CreateIndex
CREATE INDEX "OfficialInvitation_tournamentId_idx" ON "OfficialInvitation"("tournamentId");

-- CreateIndex
CREATE INDEX "OfficialInvitation_email_idx" ON "OfficialInvitation"("email");

-- CreateIndex
CREATE INDEX "OfficialInvitation_phoneNumber_idx" ON "OfficialInvitation"("phoneNumber");

-- CreateIndex
CREATE INDEX "OfficialInvitation_status_idx" ON "OfficialInvitation"("status");

-- CreateIndex
CREATE INDEX "OfficialInvitation_acceptedByUserId_idx" ON "OfficialInvitation"("acceptedByUserId");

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
  "id" TEXT NOT NULL,
  "playerProfileId" TEXT NOT NULL,
  "provider" TEXT CHECK ("provider" IN ('DISCORD', 'STEAM', 'TWITCH', 'GOOGLE')) NOT NULL,
  "externalUserId" TEXT NOT NULL,
  "externalUsername" TEXT,
  "externalDisplayName" TEXT,
  "externalAvatarUrl" TEXT,
  "verifiedAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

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
  "id" TEXT NOT NULL,
  "playerProfileId" TEXT NOT NULL,
  "provider" TEXT CHECK ("provider" IN ('DISCORD', 'STEAM', 'TWITCH', 'GOOGLE')) NOT NULL,
  "stateHash" TEXT NOT NULL,
  "launchTicketHash" TEXT,
  "nonceHash" TEXT,
  "codeVerifier" TEXT,
  "redirectMode" TEXT NOT NULL DEFAULT 'web',
  "appRedirectUri" TEXT,
  "webOrigin" TEXT,
  "expiresAt" TEXT NOT NULL,
  "consumedAt" TEXT,
  "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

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
  "id" TEXT NOT NULL,
  "playerProfileId" TEXT NOT NULL,
  "gameId" TEXT NOT NULL,
  "firstParticipatedAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastParticipatedAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "tournamentsCount" INTEGER NOT NULL DEFAULT 1,
  "lastTournamentId" TEXT,
  "hasCompletedTournament" INTEGER NOT NULL DEFAULT false,
  "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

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
