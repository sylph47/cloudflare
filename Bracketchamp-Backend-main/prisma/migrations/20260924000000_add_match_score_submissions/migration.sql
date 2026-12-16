-- Migration: 20260924000000_add_match_score_submissions

-- 1. Create ScoreSubmissionStatus enum
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ScoreSubmissionStatus') THEN
    CREATE TYPE "ScoreSubmissionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
  END IF;
END $$;

-- 2. Create MatchScoreSubmission table
CREATE TABLE IF NOT EXISTS "MatchScoreSubmission" (
    "id" UUID NOT NULL,
    "matchId" UUID NOT NULL,
    "submitterRegistrationId" UUID NOT NULL,
    "playerOneScore" INTEGER NOT NULL,
    "playerTwoScore" INTEGER NOT NULL,
    "winnerAOrB" TEXT,
    "screenshotUrl" TEXT,
    "notes" TEXT,
    "status" "ScoreSubmissionStatus" NOT NULL DEFAULT 'PENDING',
    "rejectionReason" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewedByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MatchScoreSubmission_pkey" PRIMARY KEY ("id")
);

-- 3. Create Indexes
CREATE INDEX IF NOT EXISTS "MatchScoreSubmission_matchId_idx" ON "MatchScoreSubmission"("matchId");
CREATE INDEX IF NOT EXISTS "MatchScoreSubmission_submitterRegistrationId_idx" ON "MatchScoreSubmission"("submitterRegistrationId");
CREATE INDEX IF NOT EXISTS "MatchScoreSubmission_status_idx" ON "MatchScoreSubmission"("status");

-- 4. Add Foreign Key constraints
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'MatchScoreSubmission_matchId_fkey'
  ) THEN
    ALTER TABLE "MatchScoreSubmission" ADD CONSTRAINT "MatchScoreSubmission_matchId_fkey"
      FOREIGN KEY ("matchId") REFERENCES "BracketMatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'MatchScoreSubmission_submitterRegistrationId_fkey'
  ) THEN
    ALTER TABLE "MatchScoreSubmission" ADD CONSTRAINT "MatchScoreSubmission_submitterRegistrationId_fkey"
      FOREIGN KEY ("submitterRegistrationId") REFERENCES "Registration"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'MatchScoreSubmission_reviewedByUserId_fkey'
  ) THEN
    ALTER TABLE "MatchScoreSubmission" ADD CONSTRAINT "MatchScoreSubmission_reviewedByUserId_fkey"
      FOREIGN KEY ("reviewedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 5. Add new NotificationType enum values if not present
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum
    WHERE enumlabel = 'SCORE_SUBMISSION_PENDING'
      AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'NotificationType')
  ) THEN
    ALTER TYPE "NotificationType" ADD VALUE 'SCORE_SUBMISSION_PENDING';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_enum
    WHERE enumlabel = 'SCORE_SUBMISSION_APPROVED'
      AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'NotificationType')
  ) THEN
    ALTER TYPE "NotificationType" ADD VALUE 'SCORE_SUBMISSION_APPROVED';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_enum
    WHERE enumlabel = 'SCORE_SUBMISSION_REJECTED'
      AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'NotificationType')
  ) THEN
    ALTER TYPE "NotificationType" ADD VALUE 'SCORE_SUBMISSION_REJECTED';
  END IF;
END $$;
