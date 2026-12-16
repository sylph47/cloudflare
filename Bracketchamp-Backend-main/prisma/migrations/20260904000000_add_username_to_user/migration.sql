-- AlterTable
ALTER TABLE "User" ADD COLUMN "username" TEXT;

-- Backfill existing users with LOWER(bcid) if username is null
UPDATE "User" SET "username" = LOWER("bcid") WHERE "username" IS NULL;

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");
