-- D1 translation of the original Prisma initial migration.
-- UUIDs are stored as TEXT; timestamps as ISO-8601 TEXT; booleans as INTEGER;
-- PostgreSQL enum types are represented by TEXT CHECK constraints.
PRAGMA foreign_keys = ON;

-- CreateTable
CREATE TABLE "Dummy" (
    "id" INTEGER NOT NULL,
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Dummy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "firebaseUid" TEXT NOT NULL,
    "bcid" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "photoUrl" TEXT,
    "phoneNumber" TEXT,
    "role" TEXT CHECK ("role" IN ('PLAYER', 'ORGANIZER', 'OFFICIAL', 'ADMIN')) NOT NULL DEFAULT 'PLAYER',
    "status" TEXT CHECK ("status" IN ('ACTIVE', 'SUSPENDED', 'DELETED')) NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TEXT NOT NULL,
    "lastLoginAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlayerProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "avatar" TEXT,
    "country" TEXT,
    "state" TEXT,
    "city" TEXT,
    "bio" TEXT,
    "favoriteGames" TEXT,
    "preferredPlatforms" TEXT,
    "isVerified" INTEGER NOT NULL DEFAULT false,
    "visibility" TEXT CHECK ("visibility" IN ('PUBLIC', 'PRIVATE')) NOT NULL DEFAULT 'PUBLIC',
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TEXT NOT NULL,

    CONSTRAINT "PlayerProfile_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PlayerProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE
);

-- CreateTable
CREATE TABLE "OrganizerProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "organizationName" TEXT NOT NULL,
    "organizationLogo" TEXT,
    "website" TEXT,
    "description" TEXT,
    "verified" INTEGER NOT NULL DEFAULT false,
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TEXT NOT NULL,

    CONSTRAINT "OrganizerProfile_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "OrganizerProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE
);

-- CreateTable
CREATE TABLE "OfficialProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "certification" TEXT,
    "experience" TEXT,
    "bio" TEXT,
    "verified" INTEGER NOT NULL DEFAULT false,
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TEXT NOT NULL,

    CONSTRAINT "OfficialProfile_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "OfficialProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE
);

-- CreateTable
CREATE TABLE "Tournament" (
    "id" TEXT NOT NULL,
    "organizerProfileId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "gameTitle" TEXT NOT NULL,
    "bannerImage" TEXT,
    "logoImage" TEXT,
    "status" TEXT CHECK ("status" IN ('DRAFT', 'PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'LIVE', 'COMPLETED', 'ARCHIVED')) NOT NULL DEFAULT 'DRAFT',
    "visibility" TEXT CHECK ("visibility" IN ('PUBLIC', 'PRIVATE', 'UNLISTED')) NOT NULL DEFAULT 'PUBLIC',
    "format" TEXT CHECK ("format" IN ('SINGLE_ELIMINATION', 'DOUBLE_ELIMINATION', 'SWISS', 'ROUND_ROBIN', 'BATTLE_ROYALE', 'MULTI_STAGE', 'GROUP_STAGE_PLAYOFFS')) NOT NULL DEFAULT 'SINGLE_ELIMINATION',
    "type" TEXT CHECK ("type" IN ('SOLO', 'TEAM')) NOT NULL DEFAULT 'SOLO',
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TEXT NOT NULL,
    "publishedAt" TEXT,
    "archivedAt" TEXT,
    "championRegistrationId" TEXT,

    CONSTRAINT "Tournament_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Tournament_organizerProfileId_fkey" FOREIGN KEY ("organizerProfileId") REFERENCES "OrganizerProfile"("id") ON DELETE CASCADE,
    CONSTRAINT "Tournament_championRegistrationId_fkey" FOREIGN KEY ("championRegistrationId") REFERENCES "Registration"("id") ON DELETE SET NULL
);

-- CreateTable
CREATE TABLE "TournamentSettings" (
    "tournamentId" TEXT NOT NULL,
    "maxParticipants" INTEGER NOT NULL,
    "minParticipants" INTEGER NOT NULL,
    "allowTeams" INTEGER NOT NULL DEFAULT false,
    "allowSoloPlayers" INTEGER NOT NULL DEFAULT true,
    "checkInRequired" INTEGER NOT NULL DEFAULT false,
    "allowLateRegistration" INTEGER NOT NULL DEFAULT false,
    "registrationStart" TEXT,
    "registrationEnd" TEXT,
    "tournamentStart" TEXT,
    "tournamentEnd" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',

    CONSTRAINT "TournamentSettings_pkey" PRIMARY KEY ("tournamentId"),
    CONSTRAINT "TournamentSettings_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE
);

-- CreateTable
CREATE TABLE "TournamentStage" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "format" TEXT CHECK ("format" IN ('SINGLE_ELIMINATION', 'DOUBLE_ELIMINATION', 'SWISS', 'ROUND_ROBIN', 'BATTLE_ROYALE', 'MULTI_STAGE', 'GROUP_STAGE_PLAYOFFS')) NOT NULL,
    "status" TEXT CHECK ("status" IN ('DRAFT', 'PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'LIVE', 'COMPLETED', 'ARCHIVED')) NOT NULL DEFAULT 'DRAFT',

    CONSTRAINT "TournamentStage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TournamentStage_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE
);

-- CreateTable
CREATE TABLE "TournamentBranding" (
    "tournamentId" TEXT NOT NULL,
    "primaryColor" TEXT,
    "secondaryColor" TEXT,
    "accentColor" TEXT,
    "theme" TEXT,

    CONSTRAINT "TournamentBranding_pkey" PRIMARY KEY ("tournamentId"),
    CONSTRAINT "TournamentBranding_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE
);

-- CreateTable
CREATE TABLE "TournamentMetadata" (
    "tournamentId" TEXT NOT NULL,
    "rules" TEXT,
    "prizePool" TEXT,
    "venue" TEXT,
    "streamUrl" TEXT,
    "discordUrl" TEXT,
    "website" TEXT,

    CONSTRAINT "TournamentMetadata_pkey" PRIMARY KEY ("tournamentId"),
    CONSTRAINT "TournamentMetadata_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE
);

-- CreateTable
CREATE TABLE "Registration" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "participantType" TEXT CHECK ("participantType" IN ('PLAYER', 'TEAM')) NOT NULL,
    "playerProfileId" TEXT,
    "teamId" TEXT,
    "status" TEXT CHECK ("status" IN ('PENDING', 'APPROVED', 'REJECTED', 'WAITLISTED', 'WITHDRAWN')) NOT NULL DEFAULT 'PENDING',
    "checkInStatus" TEXT CHECK ("checkInStatus" IN ('NOT_OPEN', 'OPEN', 'CHECKED_IN', 'MISSED', 'AUTO_CHECKED_IN')) NOT NULL DEFAULT 'NOT_OPEN',
    "seed" INTEGER,
    "approvedBy" TEXT,
    "approvedAt" TEXT,
    "checkedInAt" TEXT,
    "notes" TEXT,
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TEXT NOT NULL,

    CONSTRAINT "Registration_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Registration_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE,
    CONSTRAINT "Registration_playerProfileId_fkey" FOREIGN KEY ("playerProfileId") REFERENCES "PlayerProfile"("id") ON DELETE CASCADE
);

-- CreateTable
CREATE TABLE "Team" (
    "id" TEXT NOT NULL,
    "ownerPlayerProfileId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tag" TEXT NOT NULL,
    "logo" TEXT,
    "description" TEXT,
    "status" TEXT CHECK ("status" IN ('ACTIVE', 'INACTIVE', 'DISBANDED')) NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TEXT NOT NULL,

    CONSTRAINT "Team_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Team_ownerPlayerProfileId_fkey" FOREIGN KEY ("ownerPlayerProfileId") REFERENCES "PlayerProfile"("id") ON DELETE CASCADE
);

-- CreateTable
CREATE TABLE "TeamMember" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "playerProfileId" TEXT NOT NULL,
    "role" TEXT CHECK ("role" IN ('CAPTAIN', 'CO_CAPTAIN', 'PLAYER')) NOT NULL,
    "status" TEXT CHECK ("status" IN ('PENDING', 'ACCEPTED', 'DECLINED', 'REMOVED')) NOT NULL DEFAULT 'PENDING',
    "joinedAt" TEXT,
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TEXT NOT NULL,

    CONSTRAINT "TeamMember_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TeamMember_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE,
    CONSTRAINT "TeamMember_playerProfileId_fkey" FOREIGN KEY ("playerProfileId") REFERENCES "PlayerProfile"("id") ON DELETE CASCADE
);

-- CreateTable
CREATE TABLE "TournamentRuleSet" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "matchFormat" TEXT CHECK ("matchFormat" IN ('BO1', 'BO3', 'BO5', 'BO7')) NOT NULL DEFAULT 'BO1',
    "seedingMethod" TEXT CHECK ("seedingMethod" IN ('RANDOM', 'MANUAL', 'RANKING', 'REGISTRATION_ORDER')) NOT NULL DEFAULT 'RANDOM',
    "scoreReporting" TEXT CHECK ("scoreReporting" IN ('PLAYER_ONLY', 'CAPTAIN_ONLY', 'OFFICIAL_ONLY', 'ORGANIZER_ONLY', 'BOTH_PLAYERS')) NOT NULL DEFAULT 'BOTH_PLAYERS',
    "byePlacement" TEXT CHECK ("byePlacement" IN ('TOP_SEED', 'BOTTOM_SEED', 'RANDOM')) NOT NULL DEFAULT 'TOP_SEED',
    "tiebreakMethod" TEXT CHECK ("tiebreakMethod" IN ('NONE', 'BUCHHOLZ', 'SONNEBORN_BERGER', 'HEAD_TO_HEAD')) NOT NULL DEFAULT 'NONE',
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
    "swissPairingMethod" TEXT CHECK ("swissPairingMethod" IN ('DUTCH', 'FIDE', 'RANDOM')) NOT NULL DEFAULT 'DUTCH',
    "roundRobinType" TEXT CHECK ("roundRobinType" IN ('SINGLE', 'DOUBLE')) NOT NULL DEFAULT 'SINGLE',
    "rrWinPoints" REAL NOT NULL DEFAULT 3.0,
    "rrDrawPoints" REAL NOT NULL DEFAULT 1.0,
    "rrLossPoints" REAL NOT NULL DEFAULT 0.0,
    "rrHomeAway" INTEGER NOT NULL DEFAULT false,
    "groupCount" INTEGER,
    "qualifiersPerGroup" INTEGER,
    "playoffFormat" "TournamentFormat",
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TEXT NOT NULL,

    CONSTRAINT "TournamentRuleSet_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TournamentRuleSet_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE
);

-- CreateTable
CREATE TABLE "Bracket" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "status" TEXT CHECK ("status" IN ('DRAFT', 'GENERATED', 'LIVE', 'COMPLETED', 'ARCHIVED')) NOT NULL DEFAULT 'DRAFT',
    "totalRounds" INTEGER NOT NULL,
    "generatedAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TEXT NOT NULL,

    CONSTRAINT "Bracket_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Bracket_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE
);

-- CreateTable
CREATE TABLE "BracketMatch" (
    "id" TEXT NOT NULL,
    "bracketId" TEXT,
    "swissRoundId" TEXT,
    "roundRobinRoundId" TEXT,
    "groupId" TEXT,
    "round" INTEGER NOT NULL,
    "matchNumber" INTEGER NOT NULL,
    "playerOneRegistrationId" TEXT,
    "playerTwoRegistrationId" TEXT,
    "seedOne" INTEGER,
    "seedTwo" INTEGER,
    "winnerRegistrationId" TEXT,
    "nextMatchId" TEXT,
    "nextMatchSlot" "NextMatchSlot",
    "loserNextMatchId" TEXT,
    "loserNextMatchSlot" "NextMatchSlot",
    "bracketSide" TEXT CHECK ("bracketSide" IN ('WINNERS', 'LOSERS', 'GRAND_FINAL')) NOT NULL DEFAULT 'WINNERS',
    "status" TEXT CHECK ("status" IN ('PENDING', 'READY', 'LIVE', 'COMPLETED', 'BYE')) NOT NULL DEFAULT 'PENDING',
    "isBye" INTEGER NOT NULL DEFAULT false,
    "isGrandFinalReset" INTEGER NOT NULL DEFAULT false,
    "isNeutral" INTEGER NOT NULL DEFAULT false,
    "scheduledTime" TEXT,
    "completedAt" TEXT,
    "playerOneScore" INTEGER NOT NULL DEFAULT 0,
    "playerTwoScore" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TEXT NOT NULL,

    CONSTRAINT "BracketMatch_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "BracketMatch_bracketId_fkey" FOREIGN KEY ("bracketId") REFERENCES "Bracket"("id") ON DELETE CASCADE,
    CONSTRAINT "BracketMatch_swissRoundId_fkey" FOREIGN KEY ("swissRoundId") REFERENCES "SwissRound"("id") ON DELETE CASCADE,
    CONSTRAINT "BracketMatch_roundRobinRoundId_fkey" FOREIGN KEY ("roundRobinRoundId") REFERENCES "RoundRobinRound"("id") ON DELETE CASCADE,
    CONSTRAINT "BracketMatch_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "TournamentGroup"("id") ON DELETE CASCADE,
    CONSTRAINT "BracketMatch_playerOneRegistrationId_fkey" FOREIGN KEY ("playerOneRegistrationId") REFERENCES "Registration"("id") ON DELETE SET NULL,
    CONSTRAINT "BracketMatch_playerTwoRegistrationId_fkey" FOREIGN KEY ("playerTwoRegistrationId") REFERENCES "Registration"("id") ON DELETE SET NULL,
    CONSTRAINT "BracketMatch_winnerRegistrationId_fkey" FOREIGN KEY ("winnerRegistrationId") REFERENCES "Registration"("id") ON DELETE SET NULL
);

-- CreateTable
CREATE TABLE "RoundRobinRound" (
    "id" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "roundNumber" INTEGER NOT NULL,
    "status" TEXT CHECK ("status" IN ('PENDING', 'LIVE', 'COMPLETED')) NOT NULL DEFAULT 'PENDING',
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TEXT,

    CONSTRAINT "RoundRobinRound_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RoundRobinRound_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE CASCADE
);

-- CreateTable
CREATE TABLE "RoundRobinStanding" (
    "id" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "groupId" TEXT,
    "gamesPlayed" INTEGER NOT NULL DEFAULT 0,
    "wins" INTEGER NOT NULL DEFAULT 0,
    "losses" INTEGER NOT NULL DEFAULT 0,
    "draws" INTEGER NOT NULL DEFAULT 0,
    "points" REAL NOT NULL DEFAULT 0.0,
    "pointsFor" INTEGER NOT NULL DEFAULT 0,
    "pointsAgainst" INTEGER NOT NULL DEFAULT 0,
    "scoreDifference" INTEGER NOT NULL DEFAULT 0,
    "winPercentage" REAL NOT NULL DEFAULT 0.0,
    "currentRank" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TEXT NOT NULL,

    CONSTRAINT "RoundRobinStanding_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RoundRobinStanding_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE CASCADE,
    CONSTRAINT "RoundRobinStanding_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "Registration"("id") ON DELETE CASCADE,
    CONSTRAINT "RoundRobinStanding_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "TournamentGroup"("id") ON DELETE CASCADE
);

-- CreateTable
CREATE TABLE "SwissRound" (
    "id" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "roundNumber" INTEGER NOT NULL,
    "status" TEXT CHECK ("status" IN ('PENDING', 'LIVE', 'COMPLETED')) NOT NULL DEFAULT 'PENDING',
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TEXT,

    CONSTRAINT "SwissRound_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SwissRound_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE CASCADE
);

-- CreateTable
CREATE TABLE "SwissStanding" (
    "id" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "wins" INTEGER NOT NULL DEFAULT 0,
    "losses" INTEGER NOT NULL DEFAULT 0,
    "draws" INTEGER NOT NULL DEFAULT 0,
    "points" REAL NOT NULL DEFAULT 0.0,
    "buchholz" REAL NOT NULL DEFAULT 0.0,
    "medianBuchholz" REAL NOT NULL DEFAULT 0.0,
    "sonnebornBerger" REAL NOT NULL DEFAULT 0.0,
    "currentRank" INTEGER NOT NULL DEFAULT 1,
    "scoreGroup" REAL NOT NULL DEFAULT 0.0,
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TEXT NOT NULL,

    CONSTRAINT "SwissStanding_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SwissStanding_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE CASCADE,
    CONSTRAINT "SwissStanding_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "Registration"("id") ON DELETE CASCADE
);

-- CreateTable
CREATE TABLE "PairingHistory" (
    "id" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "playerOneId" TEXT NOT NULL,
    "playerTwoId" TEXT,
    "roundNumber" INTEGER NOT NULL,
    "winnerId" TEXT,
    "isBye" INTEGER NOT NULL DEFAULT false,
    "standingsProcessedAt" TEXT,
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PairingHistory_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PairingHistory_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE CASCADE,
    CONSTRAINT "PairingHistory_playerOneId_fkey" FOREIGN KEY ("playerOneId") REFERENCES "Registration"("id") ON DELETE CASCADE,
    CONSTRAINT "PairingHistory_playerTwoId_fkey" FOREIGN KEY ("playerTwoId") REFERENCES "Registration"("id") ON DELETE CASCADE
);

-- CreateTable
CREATE TABLE "TournamentGroup" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TEXT NOT NULL,

    CONSTRAINT "TournamentGroup_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TournamentGroup_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE
);

-- CreateTable
CREATE TABLE "GroupParticipant" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TEXT NOT NULL,

    CONSTRAINT "GroupParticipant_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GroupParticipant_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "TournamentGroup"("id") ON DELETE CASCADE,
    CONSTRAINT "GroupParticipant_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "Registration"("id") ON DELETE CASCADE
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

