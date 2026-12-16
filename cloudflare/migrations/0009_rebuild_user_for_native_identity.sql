-- Rebuild User to match the source Prisma nullability and support Firebase-independent accounts.
-- Deferred FK checks allow child tables to retain REFERENCES "User"("id") while the
-- parent table is replaced inside this single D1 migration transaction.
PRAGMA defer_foreign_keys = ON;

CREATE TABLE "User_new" (
  "id" TEXT NOT NULL,
  "firebaseUid" TEXT,
  "bcid" TEXT,
  "username" TEXT,
  "email" TEXT NOT NULL,
  "passwordHash" TEXT,
  "isEmailVerified" INTEGER NOT NULL DEFAULT 0,
  "displayName" TEXT NOT NULL,
  "photoUrl" TEXT,
  "phoneNumber" TEXT,
  "role" TEXT NOT NULL DEFAULT 'PLAYER'
    CHECK ("role" IN ('PLAYER', 'ORGANIZER', 'OFFICIAL', 'ADMIN')),
  "status" TEXT NOT NULL DEFAULT 'ACTIVE'
    CHECK ("status" IN ('ACTIVE', 'SUSPENDED', 'DELETED')),
  "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TEXT NOT NULL,
  "lastLoginAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

INSERT INTO "User_new" (
  "id", "firebaseUid", "bcid", "username", "email", "passwordHash",
  "isEmailVerified", "displayName", "photoUrl", "phoneNumber", "role",
  "status", "createdAt", "updatedAt", "lastLoginAt"
)
SELECT
  "id", "firebaseUid", "bcid", "username", "email", "passwordHash",
  "isEmailVerified", "displayName", "photoUrl", "phoneNumber", "role",
  "status", "createdAt", "updatedAt", "lastLoginAt"
FROM "User";

DROP TABLE "User";
ALTER TABLE "User_new" RENAME TO "User";

-- Recreate all User uniqueness constraints. Nullable legacy identity fields permit
-- multiple native-only users while retaining uniqueness for any historical values.
CREATE UNIQUE INDEX "User_firebaseUid_key"
  ON "User"("firebaseUid") WHERE "firebaseUid" IS NOT NULL;
CREATE UNIQUE INDEX "User_bcid_key"
  ON "User"("bcid") WHERE "bcid" IS NOT NULL;
CREATE UNIQUE INDEX "User_username_key"
  ON "User"("username") WHERE "username" IS NOT NULL;
CREATE UNIQUE INDEX "User_email_key"
  ON "User"("email");

-- Existing child-table foreign keys continue to target the restored "User" name.
-- D1 checks deferred foreign keys when the migration transaction commits.
