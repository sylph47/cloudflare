-- SQLite/D1 port of BracTrac multi-stage tournament architecture.
-- Foreign keys are declared on new tables. SQLite cannot add FK constraints
-- to existing tables without rebuilding them, so new nullable relation columns
-- are indexed and validated by the application layer.
PRAGMA foreign_keys = ON;

ALTER TABLE "Game" ADD COLUMN "supportsDraws" INTEGER NOT NULL DEFAULT 0;
UPDATE "Game" SET "supportsDraws" = 1 WHERE "id" IN ('football','futsal','eafc','efootball','chess','checkers','hockey','cricket','rugby','handball');
ALTER TABLE "Tournament" ADD COLUMN "currentStageId" TEXT;
ALTER TABLE "TournamentStage" ADD COLUMN "configStatus" TEXT NOT NULL DEFAULT 'PENDING_CONFIG';
ALTER TABLE "TournamentStage" ADD COLUMN "participantSource" TEXT NOT NULL DEFAULT 'REGISTRATION_POOL';
ALTER TABLE "TournamentStage" ADD COLUMN "qualificationRule" TEXT;
ALTER TABLE "TournamentStage" ADD COLUMN "qualificationCount" INTEGER;
ALTER TABLE "TournamentStage" ADD COLUMN "qualifiersPerGroup" INTEGER;
ALTER TABLE "TournamentStage" ADD COLUMN "seedingOption" TEXT NOT NULL DEFAULT 'PRESERVE';
ALTER TABLE "TournamentStage" ADD COLUMN "stageOptions" TEXT;
ALTER TABLE "TournamentStage" ADD COLUMN "createdAt" TEXT NOT NULL DEFAULT '';
ALTER TABLE "TournamentStage" ADD COLUMN "updatedAt" TEXT NOT NULL DEFAULT '';
UPDATE "TournamentStage" SET "createdAt" = CURRENT_TIMESTAMP WHERE "createdAt" = '';
UPDATE "TournamentStage" SET "updatedAt" = CURRENT_TIMESTAMP WHERE "updatedAt" = '';
CREATE INDEX "Tournament_currentStageId_idx" ON "Tournament"("currentStageId");
CREATE INDEX "TournamentStage_tournamentId_order_idx" ON "TournamentStage"("tournamentId","order");
CREATE INDEX "TournamentStage_configStatus_idx" ON "TournamentStage"("configStatus");
UPDATE "TournamentStage" SET "configStatus"='CONFIGURED' WHERE "status"<>'DRAFT' OR EXISTS (SELECT 1 FROM "SwissRound" sr WHERE sr."stageId"="TournamentStage"."id") OR EXISTS (SELECT 1 FROM "RoundRobinRound" rr WHERE rr."stageId"="TournamentStage"."id");
CREATE UNIQUE INDEX "TournamentStageRuleSet_stageId_key" ON "TournamentStageRuleSet"("stageId");
CREATE INDEX "TournamentStageRuleSet_stageId_idx" ON "TournamentStageRuleSet"("stageId");
CREATE UNIQUE INDEX "TournamentStageParticipant_stageId_registrationId_key" ON "TournamentStageParticipant"("stageId","registrationId");
CREATE INDEX "TournamentStageParticipant_stageId_idx" ON "TournamentStageParticipant"("stageId");
CREATE INDEX "TournamentStageParticipant_registrationId_idx" ON "TournamentStageParticipant"("registrationId");
CREATE INDEX "TournamentStageParticipant_sourceStageId_idx" ON "TournamentStageParticipant"("sourceStageId");
DROP INDEX "Bracket_tournamentId_key";
ALTER TABLE "Bracket" ADD COLUMN "stageId" TEXT;
CREATE UNIQUE INDEX "Bracket_stageId_key" ON "Bracket"("stageId");
CREATE INDEX "Bracket_tournamentId_idx" ON "Bracket"("tournamentId");
CREATE INDEX "Bracket_stageId_idx" ON "Bracket"("stageId");
DROP INDEX "TournamentGroup_tournamentId_name_key";
ALTER TABLE "TournamentGroup" ADD COLUMN "stageId" TEXT;
CREATE INDEX "TournamentGroup_tournamentId_name_idx" ON "TournamentGroup"("tournamentId","name");
CREATE INDEX "TournamentGroup_stageId_idx" ON "TournamentGroup"("stageId");
CREATE UNIQUE INDEX "TournamentGroup_legacy_tournament_name_key" ON "TournamentGroup"("tournamentId","name") WHERE "stageId" IS NULL;
CREATE UNIQUE INDEX "TournamentGroup_stage_name_key" ON "TournamentGroup"("stageId","name") WHERE "stageId" IS NOT NULL;
ALTER TABLE "BracketMatch" ADD COLUMN "stageId" TEXT;
ALTER TABLE "BracketMatch" ADD COLUMN "matchFormat" TEXT;
ALTER TABLE "BracketMatch" ADD COLUMN "outcomeType" TEXT NOT NULL DEFAULT 'NORMAL';
CREATE INDEX "BracketMatch_stageId_idx" ON "BracketMatch"("stageId");
ALTER TABLE "MatchScoreSubmission" ADD COLUMN "outcomeType" TEXT NOT NULL DEFAULT 'NORMAL';
ALTER TABLE "MatchScoreSubmission" ADD COLUMN "structuredResult" TEXT;

CREATE TABLE IF NOT EXISTS "TournamentStageRuleSet" (
  "id" TEXT NOT NULL,
  "stageId" TEXT NOT NULL,
  "matchFormat" TEXT NOT NULL DEFAULT 'BO1',
  "seedingMethod" TEXT NOT NULL DEFAULT 'RANDOM',
  "scoreReporting" TEXT NOT NULL DEFAULT 'BOTH_PLAYERS',
  "byePlacement" TEXT NOT NULL DEFAULT 'TOP_SEED',
  "tiebreakMethod" TEXT NOT NULL DEFAULT 'NONE',
  "allowDraws" INTEGER NOT NULL DEFAULT false,
  "allowRematches" INTEGER NOT NULL DEFAULT false,
  "allowThirdPlaceMatch" INTEGER NOT NULL DEFAULT false,
  "checkInRequired" INTEGER NOT NULL DEFAULT false,
  "autoAdvanceOnForfeit" INTEGER NOT NULL DEFAULT true,
  "disputeWindowMinutes" INTEGER NOT NULL DEFAULT 15,
  "maxTimeoutMinutes" INTEGER NOT NULL DEFAULT 10,
  "requireScreenshotEvidence" INTEGER NOT NULL DEFAULT false,
  "requireOfficialApproval" INTEGER NOT NULL DEFAULT false,
  "grandFinalResetEnabled" INTEGER NOT NULL DEFAULT true,
  "swissRounds" INTEGER NOT NULL DEFAULT 5,
  "swissByePoints" REAL NOT NULL DEFAULT 1.0,
  "swissWinPoints" REAL NOT NULL DEFAULT 1.0,
  "swissDrawPoints" REAL NOT NULL DEFAULT 0.5,
  "swissLossPoints" REAL NOT NULL DEFAULT 0.0,
  "swissPairingMethod" TEXT NOT NULL DEFAULT 'DUTCH',
  "roundRobinType" TEXT NOT NULL DEFAULT 'SINGLE',
  "rrWinPoints" REAL NOT NULL DEFAULT 3.0,
  "rrDrawPoints" REAL NOT NULL DEFAULT 1.0,
  "rrLossPoints" REAL NOT NULL DEFAULT 0.0,
  "rrHomeAway" INTEGER NOT NULL DEFAULT false,
  "groupCount" INTEGER,
  "qualifiersPerGroup" INTEGER,
  "playoffFormat" TEXT,
  "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TournamentStageRuleSet_pkey" PRIMARY KEY ("id"),
    FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS "TournamentStageParticipant" (
  "id" TEXT NOT NULL,
  "stageId" TEXT NOT NULL,
  "registrationId" TEXT NOT NULL,
  "sourceStageId" TEXT,
  "sourceRank" INTEGER,
  "seed" INTEGER,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TournamentStageParticipant_pkey" PRIMARY KEY ("id"),
    FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE CASCADE,
    FOREIGN KEY ("registrationId") REFERENCES "Registration"("id") ON DELETE CASCADE,
    FOREIGN KEY ("sourceStageId") REFERENCES "TournamentStage"("id") ON DELETE SET NULL
);
