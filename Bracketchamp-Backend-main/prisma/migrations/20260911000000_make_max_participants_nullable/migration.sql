-- AlterTable
ALTER TABLE "TournamentSettings" ALTER COLUMN "maxParticipants" DROP NOT NULL;
ALTER TABLE "TournamentSettings" ALTER COLUMN "minParticipants" SET DEFAULT 2;
