-- CreateEnum
CREATE TYPE "OfficialInviteStatus" AS ENUM ('PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED', 'DECLINED');

-- CreateTable
CREATE TABLE "OfficialInvitation" (
    "id" UUID NOT NULL,
    "tournamentId" UUID NOT NULL,
    "invitedByUserId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phoneNumber" TEXT,
    "role" TEXT NOT NULL DEFAULT 'REFEREE',
    "tokenHash" TEXT NOT NULL,
    "inviteCode" TEXT NOT NULL,
    "status" "OfficialInviteStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "acceptedByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OfficialInvitation_pkey" PRIMARY KEY ("id")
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

-- AddForeignKey
ALTER TABLE "OfficialInvitation" ADD CONSTRAINT "OfficialInvitation_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficialInvitation" ADD CONSTRAINT "OfficialInvitation_invitedByUserId_fkey" FOREIGN KEY ("invitedByUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficialInvitation" ADD CONSTRAINT "OfficialInvitation_acceptedByUserId_fkey" FOREIGN KEY ("acceptedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
