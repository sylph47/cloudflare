-- CreateEnum
CREATE TYPE "Role" AS ENUM ('PLAYER', 'ORGANIZER', 'OFFICIAL', 'ADMIN');

-- CreateEnum
CREATE TYPE "Status" AS ENUM ('ACTIVE', 'SUSPENDED', 'DELETED');

-- CreateEnum
CREATE TYPE "Visibility" AS ENUM ('PUBLIC', 'PRIVATE');

-- CreateEnum
CREATE TYPE "TournamentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'LIVE', 'COMPLETED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "TournamentVisibility" AS ENUM ('PUBLIC', 'PRIVATE', 'UNLISTED');

-- CreateEnum
CREATE TYPE "TournamentType" AS ENUM ('SOLO', 'TEAM');

-- CreateEnum
CREATE TYPE "TournamentFormat" AS ENUM ('SINGLE_ELIMINATION', 'DOUBLE_ELIMINATION', 'SWISS', 'ROUND_ROBIN', 'BATTLE_ROYALE', 'MULTI_STAGE', 'GROUP_STAGE_PLAYOFFS');

-- CreateEnum
CREATE TYPE "ParticipantType" AS ENUM ('PLAYER', 'TEAM');

-- CreateEnum
CREATE TYPE "RegistrationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'WAITLISTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "CheckInStatus" AS ENUM ('NOT_OPEN', 'OPEN', 'CHECKED_IN', 'MISSED', 'AUTO_CHECKED_IN');

-- CreateEnum
CREATE TYPE "TeamStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'DISBANDED');

-- CreateEnum
CREATE TYPE "TeamMemberRole" AS ENUM ('CAPTAIN', 'CO_CAPTAIN', 'PLAYER');

-- CreateEnum
CREATE TYPE "InvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'REMOVED');

-- CreateEnum
CREATE TYPE "MatchFormat" AS ENUM ('BO1', 'BO3', 'BO5', 'BO7');

-- CreateEnum
CREATE TYPE "SeedingMethod" AS ENUM ('RANDOM', 'MANUAL', 'RANKING', 'REGISTRATION_ORDER');

-- CreateEnum
CREATE TYPE "ScoreReporting" AS ENUM ('PLAYER_ONLY', 'CAPTAIN_ONLY', 'OFFICIAL_ONLY', 'ORGANIZER_ONLY', 'BOTH_PLAYERS');

-- CreateEnum
CREATE TYPE "ByePlacement" AS ENUM ('TOP_SEED', 'BOTTOM_SEED', 'RANDOM');

-- CreateEnum
CREATE TYPE "TiebreakMethod" AS ENUM ('NONE', 'BUCHHOLZ', 'SONNEBORN_BERGER', 'HEAD_TO_HEAD');

-- CreateEnum
CREATE TYPE "BracketStatus" AS ENUM ('DRAFT', 'GENERATED', 'LIVE', 'COMPLETED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "MatchStatus" AS ENUM ('PENDING', 'READY', 'LIVE', 'COMPLETED', 'BYE');

-- CreateEnum
CREATE TYPE "NextMatchSlot" AS ENUM ('PLAYER_ONE', 'PLAYER_TWO');

-- CreateEnum
CREATE TYPE "BracketSide" AS ENUM ('WINNERS', 'LOSERS', 'GRAND_FINAL');

-- CreateEnum
CREATE TYPE "SwissRoundStatus" AS ENUM ('PENDING', 'LIVE', 'COMPLETED');

-- CreateEnum
CREATE TYPE "SwissPairingMethod" AS ENUM ('DUTCH', 'FIDE', 'RANDOM');

-- CreateEnum
CREATE TYPE "RoundRobinType" AS ENUM ('SINGLE', 'DOUBLE');

-- CreateEnum
CREATE TYPE "RoundRobinRoundStatus" AS ENUM ('PENDING', 'LIVE', 'COMPLETED');

-- CreateTable
CREATE TABLE "Dummy" (
    "id" SERIAL NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Dummy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "firebaseUid" TEXT NOT NULL,
    "bcid" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "photoUrl" TEXT,
    "phoneNumber" TEXT,
    "role" "Role" NOT NULL DEFAULT 'PLAYER',
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastLoginAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlayerProfile" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "displayName" TEXT NOT NULL,
    "avatar" TEXT,
    "country" TEXT,
    "state" TEXT,
    "city" TEXT,
    "bio" TEXT,
    "favoriteGames" TEXT[],
    "preferredPlatforms" TEXT[],
    "isVerified" BOOLEAN NOT NULL DEFAULT false,
    "visibility" "Visibility" NOT NULL DEFAULT 'PUBLIC',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlayerProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrganizerProfile" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "organizationName" TEXT NOT NULL,
    "organizationLogo" TEXT,
    "website" TEXT,
    "description" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrganizerProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfficialProfile" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "certification" TEXT,
    "experience" TEXT,
    "bio" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OfficialProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tournament" (
    "id" UUID NOT NULL,
    "organizerProfileId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "gameTitle" TEXT NOT NULL,
    "bannerImage" TEXT,
    "logoImage" TEXT,
    "status" "TournamentStatus" NOT NULL DEFAULT 'DRAFT',
    "visibility" "TournamentVisibility" NOT NULL DEFAULT 'PUBLIC',
    "format" "TournamentFormat" NOT NULL DEFAULT 'SINGLE_ELIMINATION',
    "type" "TournamentType" NOT NULL DEFAULT 'SOLO',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "championRegistrationId" UUID,

    CONSTRAINT "Tournament_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentSettings" (
    "tournamentId" UUID NOT NULL,
    "maxParticipants" INTEGER NOT NULL,
    "minParticipants" INTEGER NOT NULL,
    "allowTeams" BOOLEAN NOT NULL DEFAULT false,
    "allowSoloPlayers" BOOLEAN NOT NULL DEFAULT true,
    "checkInRequired" BOOLEAN NOT NULL DEFAULT false,
    "allowLateRegistration" BOOLEAN NOT NULL DEFAULT false,
    "registrationStart" TIMESTAMP(3),
    "registrationEnd" TIMESTAMP(3),
    "tournamentStart" TIMESTAMP(3),
    "tournamentEnd" TIMESTAMP(3),
    "timezone" TEXT NOT NULL DEFAULT 'UTC',

    CONSTRAINT "TournamentSettings_pkey" PRIMARY KEY ("tournamentId")
);

-- CreateTable
CREATE TABLE "TournamentStage" (
    "id" UUID NOT NULL,
    "tournamentId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "format" "TournamentFormat" NOT NULL,
    "status" "TournamentStatus" NOT NULL DEFAULT 'DRAFT',

    CONSTRAINT "TournamentStage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentBranding" (
    "tournamentId" UUID NOT NULL,
    "primaryColor" TEXT,
    "secondaryColor" TEXT,
    "accentColor" TEXT,
    "theme" TEXT,

    CONSTRAINT "TournamentBranding_pkey" PRIMARY KEY ("tournamentId")
);

-- CreateTable
CREATE TABLE "TournamentMetadata" (
    "tournamentId" UUID NOT NULL,
    "rules" TEXT,
    "prizePool" TEXT,
    "venue" TEXT,
    "streamUrl" TEXT,
    "discordUrl" TEXT,
    "website" TEXT,

    CONSTRAINT "TournamentMetadata_pkey" PRIMARY KEY ("tournamentId")
);

-- CreateTable
CREATE TABLE "Registration" (
    "id" UUID NOT NULL,
    "tournamentId" UUID NOT NULL,
    "participantType" "ParticipantType" NOT NULL,
    "playerProfileId" UUID,
    "teamId" UUID,
    "status" "RegistrationStatus" NOT NULL DEFAULT 'PENDING',
    "checkInStatus" "CheckInStatus" NOT NULL DEFAULT 'NOT_OPEN',
    "seed" INTEGER,
    "approvedBy" UUID,
    "approvedAt" TIMESTAMP(3),
    "checkedInAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Registration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Team" (
    "id" UUID NOT NULL,
    "ownerPlayerProfileId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "tag" TEXT NOT NULL,
    "logo" TEXT,
    "description" TEXT,
    "status" "TeamStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Team_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamMember" (
    "id" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "playerProfileId" UUID NOT NULL,
    "role" "TeamMemberRole" NOT NULL,
    "status" "InvitationStatus" NOT NULL DEFAULT 'PENDING',
    "joinedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeamMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentRuleSet" (
    "id" UUID NOT NULL,
    "tournamentId" UUID NOT NULL,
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
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TournamentRuleSet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Bracket" (
    "id" UUID NOT NULL,
    "tournamentId" UUID NOT NULL,
    "status" "BracketStatus" NOT NULL DEFAULT 'DRAFT',
    "totalRounds" INTEGER NOT NULL,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Bracket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BracketMatch" (
    "id" UUID NOT NULL,
    "bracketId" UUID,
    "swissRoundId" UUID,
    "roundRobinRoundId" UUID,
    "groupId" UUID,
    "round" INTEGER NOT NULL,
    "matchNumber" INTEGER NOT NULL,
    "playerOneRegistrationId" UUID,
    "playerTwoRegistrationId" UUID,
    "seedOne" INTEGER,
    "seedTwo" INTEGER,
    "winnerRegistrationId" UUID,
    "nextMatchId" UUID,
    "nextMatchSlot" "NextMatchSlot",
    "loserNextMatchId" UUID,
    "loserNextMatchSlot" "NextMatchSlot",
    "bracketSide" "BracketSide" NOT NULL DEFAULT 'WINNERS',
    "status" "MatchStatus" NOT NULL DEFAULT 'PENDING',
    "isBye" BOOLEAN NOT NULL DEFAULT false,
    "isGrandFinalReset" BOOLEAN NOT NULL DEFAULT false,
    "isNeutral" BOOLEAN NOT NULL DEFAULT false,
    "scheduledTime" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "playerOneScore" INTEGER NOT NULL DEFAULT 0,
    "playerTwoScore" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BracketMatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoundRobinRound" (
    "id" UUID NOT NULL,
    "stageId" UUID NOT NULL,
    "roundNumber" INTEGER NOT NULL,
    "status" "RoundRobinRoundStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "RoundRobinRound_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoundRobinStanding" (
    "id" UUID NOT NULL,
    "stageId" UUID NOT NULL,
    "registrationId" UUID NOT NULL,
    "groupId" UUID,
    "gamesPlayed" INTEGER NOT NULL DEFAULT 0,
    "wins" INTEGER NOT NULL DEFAULT 0,
    "losses" INTEGER NOT NULL DEFAULT 0,
    "draws" INTEGER NOT NULL DEFAULT 0,
    "points" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "pointsFor" INTEGER NOT NULL DEFAULT 0,
    "pointsAgainst" INTEGER NOT NULL DEFAULT 0,
    "scoreDifference" INTEGER NOT NULL DEFAULT 0,
    "winPercentage" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "currentRank" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoundRobinStanding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SwissRound" (
    "id" UUID NOT NULL,
    "stageId" UUID NOT NULL,
    "roundNumber" INTEGER NOT NULL,
    "status" "SwissRoundStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "SwissRound_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SwissStanding" (
    "id" UUID NOT NULL,
    "stageId" UUID NOT NULL,
    "registrationId" UUID NOT NULL,
    "wins" INTEGER NOT NULL DEFAULT 0,
    "losses" INTEGER NOT NULL DEFAULT 0,
    "draws" INTEGER NOT NULL DEFAULT 0,
    "points" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "buchholz" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "medianBuchholz" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "sonnebornBerger" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "currentRank" INTEGER NOT NULL DEFAULT 1,
    "scoreGroup" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SwissStanding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PairingHistory" (
    "id" UUID NOT NULL,
    "stageId" UUID NOT NULL,
    "playerOneId" UUID NOT NULL,
    "playerTwoId" UUID,
    "roundNumber" INTEGER NOT NULL,
    "winnerId" UUID,
    "isBye" BOOLEAN NOT NULL DEFAULT false,
    "standingsProcessedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PairingHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentGroup" (
    "id" UUID NOT NULL,
    "tournamentId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TournamentGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupParticipant" (
    "id" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "registrationId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GroupParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_firebaseUid_key" ON "User"("firebaseUid");

-- CreateIndex
CREATE UNIQUE INDEX "User_bcid_key" ON "User"("bcid");

-- CreateIndex
CREATE UNIQUE INDEX "PlayerProfile_userId_key" ON "PlayerProfile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "OrganizerProfile_userId_key" ON "OrganizerProfile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "OfficialProfile_userId_key" ON "OfficialProfile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Tournament_slug_key" ON "Tournament"("slug");

-- CreateIndex
CREATE INDEX "Tournament_organizerProfileId_idx" ON "Tournament"("organizerProfileId");

-- CreateIndex
CREATE INDEX "Tournament_championRegistrationId_idx" ON "Tournament"("championRegistrationId");

-- CreateIndex
CREATE INDEX "TournamentStage_tournamentId_idx" ON "TournamentStage"("tournamentId");

-- CreateIndex
CREATE INDEX "Registration_tournamentId_idx" ON "Registration"("tournamentId");

-- CreateIndex
CREATE INDEX "Registration_playerProfileId_idx" ON "Registration"("playerProfileId");

-- CreateIndex
CREATE UNIQUE INDEX "Registration_tournamentId_playerProfileId_key" ON "Registration"("tournamentId", "playerProfileId");

-- CreateIndex
CREATE UNIQUE INDEX "Registration_tournamentId_teamId_key" ON "Registration"("tournamentId", "teamId");

-- CreateIndex
CREATE UNIQUE INDEX "Team_name_key" ON "Team"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Team_tag_key" ON "Team"("tag");

-- CreateIndex
CREATE INDEX "Team_ownerPlayerProfileId_idx" ON "Team"("ownerPlayerProfileId");

-- CreateIndex
CREATE INDEX "TeamMember_teamId_idx" ON "TeamMember"("teamId");

-- CreateIndex
CREATE INDEX "TeamMember_playerProfileId_idx" ON "TeamMember"("playerProfileId");

-- CreateIndex
CREATE UNIQUE INDEX "TeamMember_teamId_playerProfileId_key" ON "TeamMember"("teamId", "playerProfileId");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentRuleSet_tournamentId_key" ON "TournamentRuleSet"("tournamentId");

-- CreateIndex
CREATE INDEX "TournamentRuleSet_tournamentId_idx" ON "TournamentRuleSet"("tournamentId");

-- CreateIndex
CREATE UNIQUE INDEX "Bracket_tournamentId_key" ON "Bracket"("tournamentId");

-- CreateIndex
CREATE INDEX "Bracket_tournamentId_idx" ON "Bracket"("tournamentId");

-- CreateIndex
CREATE INDEX "BracketMatch_bracketId_idx" ON "BracketMatch"("bracketId");

-- CreateIndex
CREATE INDEX "BracketMatch_swissRoundId_idx" ON "BracketMatch"("swissRoundId");

-- CreateIndex
CREATE INDEX "BracketMatch_roundRobinRoundId_idx" ON "BracketMatch"("roundRobinRoundId");

-- CreateIndex
CREATE INDEX "BracketMatch_groupId_idx" ON "BracketMatch"("groupId");

-- CreateIndex
CREATE INDEX "BracketMatch_playerOneRegistrationId_idx" ON "BracketMatch"("playerOneRegistrationId");

-- CreateIndex
CREATE INDEX "BracketMatch_playerTwoRegistrationId_idx" ON "BracketMatch"("playerTwoRegistrationId");

-- CreateIndex
CREATE INDEX "BracketMatch_winnerRegistrationId_idx" ON "BracketMatch"("winnerRegistrationId");

-- CreateIndex
CREATE INDEX "RoundRobinRound_stageId_idx" ON "RoundRobinRound"("stageId");

-- CreateIndex
CREATE UNIQUE INDEX "RoundRobinRound_stageId_roundNumber_key" ON "RoundRobinRound"("stageId", "roundNumber");

-- CreateIndex
CREATE INDEX "RoundRobinStanding_stageId_idx" ON "RoundRobinStanding"("stageId");

-- CreateIndex
CREATE INDEX "RoundRobinStanding_registrationId_idx" ON "RoundRobinStanding"("registrationId");

-- CreateIndex
CREATE INDEX "RoundRobinStanding_groupId_idx" ON "RoundRobinStanding"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "RoundRobinStanding_stageId_registrationId_key" ON "RoundRobinStanding"("stageId", "registrationId");

-- CreateIndex
CREATE INDEX "SwissRound_stageId_idx" ON "SwissRound"("stageId");

-- CreateIndex
CREATE UNIQUE INDEX "SwissRound_stageId_roundNumber_key" ON "SwissRound"("stageId", "roundNumber");

-- CreateIndex
CREATE INDEX "SwissStanding_stageId_idx" ON "SwissStanding"("stageId");

-- CreateIndex
CREATE INDEX "SwissStanding_registrationId_idx" ON "SwissStanding"("registrationId");

-- CreateIndex
CREATE UNIQUE INDEX "SwissStanding_stageId_registrationId_key" ON "SwissStanding"("stageId", "registrationId");

-- CreateIndex
CREATE INDEX "PairingHistory_stageId_idx" ON "PairingHistory"("stageId");

-- CreateIndex
CREATE INDEX "PairingHistory_playerOneId_idx" ON "PairingHistory"("playerOneId");

-- CreateIndex
CREATE INDEX "PairingHistory_playerTwoId_idx" ON "PairingHistory"("playerTwoId");

-- CreateIndex
CREATE UNIQUE INDEX "PairingHistory_stageId_playerOneId_playerTwoId_key" ON "PairingHistory"("stageId", "playerOneId", "playerTwoId");

-- CreateIndex
CREATE INDEX "TournamentGroup_tournamentId_idx" ON "TournamentGroup"("tournamentId");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentGroup_tournamentId_name_key" ON "TournamentGroup"("tournamentId", "name");

-- CreateIndex
CREATE INDEX "GroupParticipant_groupId_idx" ON "GroupParticipant"("groupId");

-- CreateIndex
CREATE INDEX "GroupParticipant_registrationId_idx" ON "GroupParticipant"("registrationId");

-- CreateIndex
CREATE UNIQUE INDEX "GroupParticipant_groupId_registrationId_key" ON "GroupParticipant"("groupId", "registrationId");

-- AddForeignKey
ALTER TABLE "PlayerProfile" ADD CONSTRAINT "PlayerProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizerProfile" ADD CONSTRAINT "OrganizerProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficialProfile" ADD CONSTRAINT "OfficialProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tournament" ADD CONSTRAINT "Tournament_organizerProfileId_fkey" FOREIGN KEY ("organizerProfileId") REFERENCES "OrganizerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tournament" ADD CONSTRAINT "Tournament_championRegistrationId_fkey" FOREIGN KEY ("championRegistrationId") REFERENCES "Registration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentSettings" ADD CONSTRAINT "TournamentSettings_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentStage" ADD CONSTRAINT "TournamentStage_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentBranding" ADD CONSTRAINT "TournamentBranding_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMetadata" ADD CONSTRAINT "TournamentMetadata_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Registration" ADD CONSTRAINT "Registration_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Registration" ADD CONSTRAINT "Registration_playerProfileId_fkey" FOREIGN KEY ("playerProfileId") REFERENCES "PlayerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Team" ADD CONSTRAINT "Team_ownerPlayerProfileId_fkey" FOREIGN KEY ("ownerPlayerProfileId") REFERENCES "PlayerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamMember" ADD CONSTRAINT "TeamMember_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamMember" ADD CONSTRAINT "TeamMember_playerProfileId_fkey" FOREIGN KEY ("playerProfileId") REFERENCES "PlayerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentRuleSet" ADD CONSTRAINT "TournamentRuleSet_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bracket" ADD CONSTRAINT "Bracket_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BracketMatch" ADD CONSTRAINT "BracketMatch_bracketId_fkey" FOREIGN KEY ("bracketId") REFERENCES "Bracket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BracketMatch" ADD CONSTRAINT "BracketMatch_swissRoundId_fkey" FOREIGN KEY ("swissRoundId") REFERENCES "SwissRound"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BracketMatch" ADD CONSTRAINT "BracketMatch_roundRobinRoundId_fkey" FOREIGN KEY ("roundRobinRoundId") REFERENCES "RoundRobinRound"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BracketMatch" ADD CONSTRAINT "BracketMatch_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "TournamentGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BracketMatch" ADD CONSTRAINT "BracketMatch_playerOneRegistrationId_fkey" FOREIGN KEY ("playerOneRegistrationId") REFERENCES "Registration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BracketMatch" ADD CONSTRAINT "BracketMatch_playerTwoRegistrationId_fkey" FOREIGN KEY ("playerTwoRegistrationId") REFERENCES "Registration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BracketMatch" ADD CONSTRAINT "BracketMatch_winnerRegistrationId_fkey" FOREIGN KEY ("winnerRegistrationId") REFERENCES "Registration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoundRobinRound" ADD CONSTRAINT "RoundRobinRound_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoundRobinStanding" ADD CONSTRAINT "RoundRobinStanding_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoundRobinStanding" ADD CONSTRAINT "RoundRobinStanding_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "Registration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoundRobinStanding" ADD CONSTRAINT "RoundRobinStanding_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "TournamentGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SwissRound" ADD CONSTRAINT "SwissRound_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SwissStanding" ADD CONSTRAINT "SwissStanding_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SwissStanding" ADD CONSTRAINT "SwissStanding_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "Registration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PairingHistory" ADD CONSTRAINT "PairingHistory_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PairingHistory" ADD CONSTRAINT "PairingHistory_playerOneId_fkey" FOREIGN KEY ("playerOneId") REFERENCES "Registration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PairingHistory" ADD CONSTRAINT "PairingHistory_playerTwoId_fkey" FOREIGN KEY ("playerTwoId") REFERENCES "Registration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentGroup" ADD CONSTRAINT "TournamentGroup_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupParticipant" ADD CONSTRAINT "GroupParticipant_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "TournamentGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupParticipant" ADD CONSTRAINT "GroupParticipant_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "Registration"("id") ON DELETE CASCADE ON UPDATE CASCADE;
