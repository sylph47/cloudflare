-- D1 port of native authentication persistence from the existing Prisma migrations.
-- User table rebuild is intentionally separate: SQLite requires a coordinated table
-- rebuild to remove NOT NULL from legacy firebaseUid/bcid columns without breaking
-- every existing foreign-key reference. Do not enable native registration until
-- that compatibility rebuild is included and applied.
PRAGMA foreign_keys = ON;

CREATE TABLE "OtpVerification" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "email" TEXT NOT NULL,
  "otpHash" TEXT NOT NULL,
  "type" TEXT NOT NULL CHECK ("type" IN ('REGISTRATION','PASSWORD_RESET')),
  "expiresAt" TEXT NOT NULL,
  "consumed" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "OtpVerification_email_type_idx"
  ON "OtpVerification"("email","type");

CREATE INDEX "OtpVerification_email_type_createdAt_idx"
  ON "OtpVerification"("email","type","createdAt");

-- These columns are additive and safe for existing user rows.
ALTER TABLE "User" ADD COLUMN "passwordHash" TEXT;
ALTER TABLE "User" ADD COLUMN "isEmailVerified" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN "username" TEXT;

-- Preserve the source migration's username backfill when BCID exists.
UPDATE "User" SET "username" = lower("bcid") WHERE "username" IS NULL AND "bcid" IS NOT NULL;

CREATE UNIQUE INDEX "User_username_key" ON "User"("username") WHERE "username" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "User_email_key" ON "User"("email");
