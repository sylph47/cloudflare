-- Migration: 20260912000000_add_registration_uniqueness_and_notification_dedup
-- 1. Safely resolve any existing duplicate active registrations before index creation:
--    For any player or team with multiple active registrations (PENDING, APPROVED, WAITLISTED)
--    in the same tournament, the earliest created record is retained as active, and subsequent
--    duplicate records are safely transitioned to 'WITHDRAWN' to prevent data loss.

DO $$
BEGIN
  -- Safe duplicate resolution for player registrations
  UPDATE "Registration" r
  SET "status" = 'WITHDRAWN'
  WHERE r."status" IN ('PENDING', 'APPROVED', 'WAITLISTED')
    AND r."playerProfileId" IS NOT NULL
    AND r."id" NOT IN (
      SELECT DISTINCT ON ("tournamentId", "playerProfileId") "id"
      FROM "Registration"
      WHERE "status" IN ('PENDING', 'APPROVED', 'WAITLISTED')
        AND "playerProfileId" IS NOT NULL
      ORDER BY "tournamentId", "playerProfileId", "createdAt" ASC
    );

  -- Safe duplicate resolution for team registrations
  UPDATE "Registration" r
  SET "status" = 'WITHDRAWN'
  WHERE r."status" IN ('PENDING', 'APPROVED', 'WAITLISTED')
    AND r."teamId" IS NOT NULL
    AND r."id" NOT IN (
      SELECT DISTINCT ON ("tournamentId", "teamId") "id"
      FROM "Registration"
      WHERE "status" IN ('PENDING', 'APPROVED', 'WAITLISTED')
        AND "teamId" IS NOT NULL
      ORDER BY "tournamentId", "teamId", "createdAt" ASC
    );
END $$;

-- 2. Drop legacy total unique constraints on Registration to permit historical/withdrawn records
DROP INDEX IF EXISTS "Registration_tournamentId_playerProfileId_key";
DROP INDEX IF EXISTS "Registration_tournamentId_teamId_key";

-- 3. Create PostgreSQL-safe partial unique indexes for active registrations only
CREATE UNIQUE INDEX IF NOT EXISTS "Registration_active_player_unique"
ON "Registration" ("tournamentId", "playerProfileId")
WHERE "playerProfileId" IS NOT NULL AND "status" IN ('PENDING', 'APPROVED', 'WAITLISTED');

CREATE UNIQUE INDEX IF NOT EXISTS "Registration_active_team_unique"
ON "Registration" ("tournamentId", "teamId")
WHERE "teamId" IS NOT NULL AND "status" IN ('PENDING', 'APPROVED', 'WAITLISTED');

-- 4. Add NotificationType enum value REGISTRATION_SUBMITTED if not already added
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum
    WHERE enumlabel = 'REGISTRATION_SUBMITTED'
      AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'NotificationType')
  ) THEN
    ALTER TYPE "NotificationType" ADD VALUE 'REGISTRATION_SUBMITTED';
  END IF;
END $$;

-- 5. Add eventKey column and unique index for notification deduplication
ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS "eventKey" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Notification_recipientId_eventKey_unique"
ON "Notification" ("recipientId", "eventKey")
WHERE "eventKey" IS NOT NULL;
