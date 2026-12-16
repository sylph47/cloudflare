-- CreateTable
CREATE TABLE "TournamentOfficial" (
    "id" UUID NOT NULL,
    "tournamentId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'REFEREE',
    "status" TEXT NOT NULL DEFAULT 'Available',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TournamentOfficial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatchOfficialAssignment" (
    "id" UUID NOT NULL,
    "matchId" UUID NOT NULL,
    "tournamentOfficialId" UUID NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'MAIN_REFEREE',
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchOfficialAssignment_pkey" PRIMARY KEY ("id")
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

-- AddForeignKey
ALTER TABLE "TournamentOfficial" ADD CONSTRAINT "TournamentOfficial_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentOfficial" ADD CONSTRAINT "TournamentOfficial_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchOfficialAssignment" ADD CONSTRAINT "MatchOfficialAssignment_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "BracketMatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchOfficialAssignment" ADD CONSTRAINT "MatchOfficialAssignment_tournamentOfficialId_fkey" FOREIGN KEY ("tournamentOfficialId") REFERENCES "TournamentOfficial"("id") ON DELETE CASCADE ON UPDATE CASCADE;
