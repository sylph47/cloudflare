-- Multi-Stage Tournament Architecture (Phase 1: Backend Foundation)
-- Safe, idempotent, non-destructive PostgreSQL migration preserving all existing data.

-- 1. Extend MatchFormat enum with BO2
ALTER TYPE "MatchFormat" ADD VALUE IF NOT EXISTS 'BO2';

-- 2. Create new enums safely
DO $$ BEGIN
  CREATE TYPE "StageConfigStatus" AS ENUM ('PENDING_CONFIG', 'CONFIGURED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "StageParticipantSource" AS ENUM ('REGISTRATION_POOL', 'PREVIOUS_STAGE', 'MANUAL');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "StageQualificationRule" AS ENUM ('TOP_OVERALL', 'TOP_PER_GROUP', 'TOP_PERCENTAGE', 'CUSTOM');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "StageSeedingOption" AS ENUM ('PRESERVE', 'RESEED', 'RANDOM', 'CROSS_GROUP');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "StageParticipantStatus" AS ENUM ('ACTIVE', 'QUALIFIED', 'ELIMINATED', 'WITHDRAWN');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "MatchOutcomeType" AS ENUM ('NORMAL', 'DRAW', 'TIE', 'NO_RESULT', 'FORFEIT', 'WALKOVER', 'BYE');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 3. Add supportsDraws to Game catalog table and backfill canonical draw-capable games
ALTER TABLE "Game" ADD COLUMN IF NOT EXISTS "supportsDraws" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Game"
SET "supportsDraws" = true
WHERE "id" IN (
  'football',
  'futsal',
  'eafc',
  'efootball',
  'chess',
  'checkers',
  'hockey',
  'cricket',
  'rugby',
  'handball'
);

-- 4. Add currentStageId to Tournament
ALTER TABLE "Tournament" ADD COLUMN IF NOT EXISTS "currentStageId" UUID;
CREATE INDEX IF NOT EXISTS "Tournament_currentStageId_idx" ON "Tournament"("currentStageId");

-- 5. Extend TournamentStage with normalized stage configuration & metadata columns
ALTER TABLE "TournamentStage" ADD COLUMN IF NOT EXISTS "configStatus" "StageConfigStatus" NOT NULL DEFAULT 'PENDING_CONFIG';
ALTER TABLE "TournamentStage" ADD COLUMN IF NOT EXISTS "participantSource" "StageParticipantSource" NOT NULL DEFAULT 'REGISTRATION_POOL';
ALTER TABLE "TournamentStage" ADD COLUMN IF NOT EXISTS "qualificationRule" "StageQualificationRule";
ALTER TABLE "TournamentStage" ADD COLUMN IF NOT EXISTS "qualificationCount" INTEGER;
ALTER TABLE "TournamentStage" ADD COLUMN IF NOT EXISTS "qualifiersPerGroup" INTEGER;
ALTER TABLE "TournamentStage" ADD COLUMN IF NOT EXISTS "seedingOption" "StageSeedingOption" NOT NULL DEFAULT 'PRESERVE';
ALTER TABLE "TournamentStage" ADD COLUMN IF NOT EXISTS "stageOptions" JSONB;
ALTER TABLE "TournamentStage" ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "TournamentStage" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX IF NOT EXISTS "TournamentStage_tournamentId_order_idx" ON "TournamentStage"("tournamentId", "order");
CREATE INDEX IF NOT EXISTS "TournamentStage_configStatus_idx" ON "TournamentStage"("configStatus");

-- Preserve legacy active/generated stages as CONFIGURED without modifying DRAFT future stages
UPDATE "TournamentStage" ts
SET "configStatus" = 'CONFIGURED'
WHERE ts."status" <> 'DRAFT'
   OR EXISTS (SELECT 1 FROM "SwissRound" sr WHERE sr."stageId" = ts."id")
   OR EXISTS (SELECT 1 FROM "RoundRobinRound" rr WHERE rr."stageId" = ts."id");

-- 6. Create TournamentStageRuleSet (1-to-1 per stage independent rule configuration)
CREATE TABLE IF NOT EXISTS "TournamentStageRuleSet" (
  "id" UUID NOT NULL,
  "stageId" UUID NOT NULL,
  "matchFormat" "MatchFormat" NOT NULL DEFAULT 'BO1',
  "seedingMethod" "SeedingMethod" NOT NULL DEFAULT 'RANDOM',
  "scoreReporting" "ScoreReporting" NOT NULL DEFAULT 'BOTH_PLAYERS',
  "byePlacement" "ByePlacement" NOT NULL DEFAULT 'TOP_SEED',
  "tiebreakMethod" "TiebreakMethod" NOT NULL DEFAULT 'NONE',
  "allowDraws" BOOLEAN NOT NULL DEFAULT false,
  "allowRematches" BOOLEAN NOT NULL DEFAULT false,
  "allowThirdPlaceMatch" BOOLEAN NOT NULL DEFAULT false,
  "checkInRequired" BOOLEAN NOT NULL DEFAULT false,
  "autoAdvanceOnForfeit" BOOLEAN NOT NULL DEFAULT true,
  "disputeWindowMinutes" INTEGER NOT NULL DEFAULT 15,
  "maxTimeoutMinutes" INTEGER NOT NULL DEFAULT 10,
  "requireScreenshotEvidence" BOOLEAN NOT NULL DEFAULT false,
  "requireOfficialApproval" BOOLEAN NOT NULL DEFAULT false,
  "grandFinalResetEnabled" BOOLEAN NOT NULL DEFAULT true,
  "swissRounds" INTEGER NOT NULL DEFAULT 5,
  "swissByePoints" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  "swissWinPoints" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  "swissDrawPoints" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
  "swissLossPoints" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
  "swissPairingMethod" "SwissPairingMethod" NOT NULL DEFAULT 'DUTCH',
  "roundRobinType" "RoundRobinType" NOT NULL DEFAULT 'SINGLE',
  "rrWinPoints" DOUBLE PRECISION NOT NULL DEFAULT 3.0,
  "rrDrawPoints" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  "rrLossPoints" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
  "rrHomeAway" BOOLEAN NOT NULL DEFAULT false,
  "groupCount" INTEGER,
  "qualifiersPerGroup" INTEGER,
  "playoffFormat" "TournamentFormat",
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TournamentStageRuleSet_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "TournamentStageRuleSet_stageId_key" ON "TournamentStageRuleSet"("stageId");
CREATE INDEX IF NOT EXISTS "TournamentStageRuleSet_stageId_idx" ON "TournamentStageRuleSet"("stageId");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TournamentStageRuleSet_stageId_fkey') THEN
    ALTER TABLE "TournamentStageRuleSet"
      ADD CONSTRAINT "TournamentStageRuleSet_stageId_fkey"
      FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- 7. Create TournamentStageParticipant (stage-level qualified/entered participants)
CREATE TABLE IF NOT EXISTS "TournamentStageParticipant" (
  "id" UUID NOT NULL,
  "stageId" UUID NOT NULL,
  "registrationId" UUID NOT NULL,
  "sourceStageId" UUID,
  "sourceRank" INTEGER,
  "seed" INTEGER,
  "status" "StageParticipantStatus" NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TournamentStageParticipant_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "TournamentStageParticipant_stageId_registrationId_key"
  ON "TournamentStageParticipant"("stageId", "registrationId");
CREATE INDEX IF NOT EXISTS "TournamentStageParticipant_stageId_idx" ON "TournamentStageParticipant"("stageId");
CREATE INDEX IF NOT EXISTS "TournamentStageParticipant_registrationId_idx" ON "TournamentStageParticipant"("registrationId");
CREATE INDEX IF NOT EXISTS "TournamentStageParticipant_sourceStageId_idx" ON "TournamentStageParticipant"("sourceStageId");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TournamentStageParticipant_stageId_fkey') THEN
    ALTER TABLE "TournamentStageParticipant"
      ADD CONSTRAINT "TournamentStageParticipant_stageId_fkey"
      FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TournamentStageParticipant_registrationId_fkey') THEN
    ALTER TABLE "TournamentStageParticipant"
      ADD CONSTRAINT "TournamentStageParticipant_registrationId_fkey"
      FOREIGN KEY ("registrationId") REFERENCES "Registration"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TournamentStageParticipant_sourceStageId_fkey') THEN
    ALTER TABLE "TournamentStageParticipant"
      ADD CONSTRAINT "TournamentStageParticipant_sourceStageId_fkey"
      FOREIGN KEY ("sourceStageId") REFERENCES "TournamentStage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 8. Allow multiple brackets per tournament (one per bracketed stage) while keeping legacy rows intact
DROP INDEX IF EXISTS "Bracket_tournamentId_key";
ALTER TABLE "Bracket" ADD COLUMN IF NOT EXISTS "stageId" UUID;
CREATE UNIQUE INDEX IF NOT EXISTS "Bracket_stageId_key" ON "Bracket"("stageId");
CREATE INDEX IF NOT EXISTS "Bracket_tournamentId_idx" ON "Bracket"("tournamentId");
CREATE INDEX IF NOT EXISTS "Bracket_stageId_idx" ON "Bracket"("stageId");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Bracket_stageId_fkey') THEN
    ALTER TABLE "Bracket"
      ADD CONSTRAINT "Bracket_stageId_fkey"
      FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 9. Scope TournamentGroup optionally to stageId with non-destructive partial unique indexes
DROP INDEX IF EXISTS "TournamentGroup_tournamentId_name_key";
ALTER TABLE "TournamentGroup" ADD COLUMN IF NOT EXISTS "stageId" UUID;
CREATE INDEX IF NOT EXISTS "TournamentGroup_tournamentId_name_idx" ON "TournamentGroup"("tournamentId", "name");
CREATE INDEX IF NOT EXISTS "TournamentGroup_stageId_idx" ON "TournamentGroup"("stageId");

CREATE UNIQUE INDEX IF NOT EXISTS "TournamentGroup_legacy_tournament_name_key"
  ON "TournamentGroup"("tournamentId", "name")
  WHERE "stageId" IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "TournamentGroup_stage_name_key"
  ON "TournamentGroup"("stageId", "name")
  WHERE "stageId" IS NOT NULL;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TournamentGroup_stageId_fkey') THEN
    ALTER TABLE "TournamentGroup"
      ADD CONSTRAINT "TournamentGroup_stageId_fkey"
      FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 10. Extend BracketMatch with stageId, matchFormat, and outcomeType
ALTER TABLE "BracketMatch" ADD COLUMN IF NOT EXISTS "stageId" UUID;
ALTER TABLE "BracketMatch" ADD COLUMN IF NOT EXISTS "matchFormat" "MatchFormat";
ALTER TABLE "BracketMatch" ADD COLUMN IF NOT EXISTS "outcomeType" "MatchOutcomeType" NOT NULL DEFAULT 'NORMAL';

CREATE INDEX IF NOT EXISTS "BracketMatch_stageId_idx" ON "BracketMatch"("stageId");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BracketMatch_stageId_fkey') THEN
    ALTER TABLE "BracketMatch"
      ADD CONSTRAINT "BracketMatch_stageId_fkey"
      FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 11. Extend MatchScoreSubmission with outcomeType and structuredResult
ALTER TABLE "MatchScoreSubmission" ADD COLUMN IF NOT EXISTS "outcomeType" "MatchOutcomeType" NOT NULL DEFAULT 'NORMAL';
ALTER TABLE "MatchScoreSubmission" ADD COLUMN IF NOT EXISTS "structuredResult" JSONB;
