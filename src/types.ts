/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export enum UserRole {
  ORGANIZER = "ORGANIZER",
  PLAYER = "PLAYER",
  DEVELOPER = "DEVELOPER",
  OFFICIAL = "OFFICIAL"
}

export enum StaffRole {
  OWNER = "OWNER",
  ADMIN = "ADMIN",
  MODERATOR = "MODERATOR",
  SCOREKEEPER = "SCOREKEEPER",
  VIEWER = "VIEWER"
}

export interface StaffMember {
  userId: string;
  userName: string;
  role: StaffRole;
  assignedAt: string;
}

export enum TournamentRole {
  OWNER = "OWNER",
  ADMIN = "ADMIN",
  PLAYER = "PLAYER",
  TEAM_CAPTAIN = "TEAM_CAPTAIN"
}

export interface TournamentMembership {
  userId: string;
  role: TournamentRole;
  assignedAt: string;
}

export enum TournamentFormat {
  SINGLE_ELIMINATION = "Single Elimination",
  DOUBLE_ELIMINATION = "Double Elimination",
  ROUND_ROBIN = "Round Robin",
  SWISS = "Swiss",
  GROUP_STAGE_PLAYOFFS = "Group Stage + Playoffs",
  MULTI_STAGE = "Multi-Stage",
  BATTLE_ROYALE = "Battle Royale",
  CUSTOM_STAGE = "Custom Stage"
}

export enum TournamentStatus {
  SETUP = "Setup",
  LIVE = "Live",
  COMPLETED = "Completed"
}

export type ScoreRule = "BRACKET_WINNER_ONLY" | "NUMERIC_SCORE" | "BEST_OF_SERIES";

export type SubUnitType = 'MAP' | 'GAME' | 'SET' | 'ROUND' | 'NONE';

export enum ResultEntryType {
  WIN_DRAW_LOSS = "WIN_DRAW_LOSS",
  NUMERIC_SCORE = "NUMERIC_SCORE",
  ROUND_SCORE = "ROUND_SCORE",
  SET_SCORE = "SET_SCORE",
  CRICKET_SCORE = "CRICKET_SCORE",
  PLACEMENT = "PLACEMENT",
  SUB_UNIT_WINNER = "SUB_UNIT_WINNER"
}

export type GrandFinalFormat = 'single' | 'reset';
export type BracketType = 'winners' | 'losers' | 'grand_final';

export interface Placements {
  first: string;            // Team or Participant ID
  second: string;           // Team or Participant ID
  third: string;            // Team or Participant ID
  fourth?: string;          // Team or Participant ID
  fifthSixth?: string[];    // Array of Team/Participant IDs
  seventhEighth?: string[]; // Array of Team/Participant IDs
  ninthTwelfth?: string[];  // Array of Team/Participant IDs (for 16+ player brackets)
}

export enum MatchStatus {
  LOCKED = "Locked",
  READY = "Ready",
  PENDING = "Pending",
  SCHEDULED = "Scheduled",
  LIVE = "Live",
  COMPLETED = "Completed"
}

export interface UserProfile {
  id: string;
  userId?: string;
  slug?: string;
  canonicalUrl?: string;
  shareUrl?: string;
  name: string;
  email: string;
  avatarUrl?: string;
  role: UserRole;
  passwordHash?: string;
  brandingLogoUrl?: string; // Phase 26 Organizer branding logo
  // stats for player
  wins: number;
  losses: number;
  tournamentsPlayedCount: number;
  // Firebase migration fields
  isMigrated?: boolean;
  firebaseUid?: string;
  isMock?: boolean;
  // Profile Ecosystem Fields
  playerProfileId?: string;
  organizerProfileId?: string;
  username?: string;
  country?: string;
  bio?: string;
  favoriteGames?: string[];
  preferredPlatforms?: string[];
  joinedDate?: string;
  currentRole?: string;
  mobileNumber?: string;
  bcid?: string;
  // Game IDs
  valorantId?: string;
  steamId?: string;
  discordUsername?: string;
  epicId?: string;
  // Organizer Fields
  orgName?: string;
  orgEmail?: string;
  orgPhone?: string;
  orgLogoUrl?: string;
  orgWebsite?: string;
  platformRoles?: string[]; // e.g. ORGANIZER, COMPETITOR, REFEREE, TEAM_MANAGER
  memberships?: TournamentMembership[]; // e.g. OWNER, ADMIN, PLAYER, TEAM_CAPTAIN for various tournaments
}

export interface Team {
  id: string;
  slug?: string;
  canonicalUrl?: string;
  shareUrl?: string;
  name: string; // compatibility name
  teamName: string; // Phase 9 explicit field
  tag?: string;
  captainId: string;
  captainPlayerProfileId?: string;
  players: UserProfile[]; // references the existing User model
  substitutePlayers?: UserProfile[];
  teamSize?: number;
  substituteLimit?: number;
  logo?: string;
  banner?: string; // Phase 4 Banner
  seed?: number;
  checkedIn?: boolean;
  registrationApproved: boolean;
  createdAt: string;
  updatedAt: string;
  memberNames: string[]; // compatibility
  isMock?: boolean;
  founderId?: string;
  founderName?: string;
}

export interface Participant {
  id: string;
  name: string; // Separate from standard user account representation
  email?: string;
  registrationApproved: boolean;
  teamName?: string;
  seed?: number;
  playoffSeed?: number;
  checkedIn?: boolean;
  registrationIndex?: number;
  players?: UserProfile[];
  substitutePlayers?: UserProfile[];
  captainId?: string;
  isMock?: boolean;
  registrationStatus?: 'Pending' | 'Approved' | 'Waitlisted' | 'Rejected';
  registeredAt?: string;
  checkedInAt?: string;
  checkedOutAt?: string;
  inviteCodeUsed?: string;
  isEligible?: boolean;
  userId?: string;
  playerProfileId?: string;
  registrationId?: string;
  teamId?: string;
  username?: string;
  displayName?: string;
  mobileNumber?: string;
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  checkInStatus?: 'checked-in' | 'checked-out' | 'none';
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  date: string;
  isPinned?: boolean; // Phase 3: Pin announcements
}

export interface MatchScreenshot {
  uploader: string; // User ID or User Name
  uploadTimestamp: string;
  downloadUrl: string;
  originalFilename: string;
  fileSize: number;
}

export type ScoreSubmissionStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface MatchScoreSubmission {
  id: string;
  matchId: string;
  submitterRegistrationId: string;
  submitterRegistration?: {
    id: string;
    participantType?: string;
    playerProfileId?: string;
    playerProfile?: {
      id: string;
      name?: string;
      gamerTag?: string;
      avatarUrl?: string;
      userId?: string;
    } | null;
    teamId?: string | null;
    team?: {
      id: string;
      name?: string;
      logoUrl?: string;
    } | null;
  } | null;
  playerOneScore: number;
  playerTwoScore: number;
  winnerAOrB?: 'A' | 'B' | 'draw' | string | null;
  screenshotUrl?: string | null;
  notes?: string | null;
  status: ScoreSubmissionStatus;
  rejectionReason?: string | null;
  reviewedAt?: string | null;
  reviewedByUserId?: string | null;
  reviewedByUser?: {
    id: string;
    displayName?: string;
    email?: string;
  } | null;
  createdAt: string;
  updatedAt?: string;
}

export interface Match {
  id: string; // "round-X-match-Y"
  originalLocalId?: string;
  roundNumber: number;
  roundName: string; // e.g. "Round 1", "Semifinals", "Losers Finals"
  matchIndex: number;
  playerAId?: string; // Participant ID
  playerBId?: string; // Participant ID
  playerAName?: string;
  playerBName?: string;
  placeholderA?: string;
  placeholderB?: string;
  scoreA?: number;
  scoreB?: number;
  winnerAOrB?: 'A' | 'B' | 'draw'; // 'A', 'B', or 'draw'
  winnerId?: string;
  notes?: string;
  structuredResult?: {
    type: string;
    subUnitType?: SubUnitType;
    scoreA?: number;
    scoreB?: number;
    winnerAOrB?: 'A' | 'B' | 'draw';
    sets?: Array<{ scoreA: number; scoreB: number }>;
    subUnits?: Array<{ index: number; winner: 'A' | 'B' }>;
    cricket?: {
      runsA: number;
      wicketsA: number;
      oversA: number;
      runsB: number;
      wicketsB: number;
      oversB: number;
    };
    placement?: {
      placementA: number;
      killsA: number;
      placementB: number;
      killsB: number;
    };
  };
  screenshot?: string; // Optional image upload/content (compatibility)
  screenshots?: MatchScreenshot[]; // Phase 26 multiple screenshots
  status: MatchStatus;
  date?: string;
  time?: string;
  resource?: string;
  isDelayed?: boolean;
  delayReason?: string;
  referee?: string;
  refereeId?: string;
  officialAssignments?: any[];
  isOrganizerManaged?: boolean;
  isWalkover?: boolean;
  isForfeit?: boolean;
  internalNotes?: string;
  // Routing helper
  nextMatchId?: string;
  nextMatchSlot?: 'A' | 'B';
  losersNextMatchId?: string;
  losersNextMatchSlot?: 'A' | 'B';
  matchFormat?: "BO1" | "BO3" | "BO5" | "Single Match";
  estimatedStartTime?: string;
  estimatedEndTime?: string;
  actualEndTime?: string;
  bracketType?: BracketType;
  matchId?: string;
  matchNumber?: number;
  slotAFromMatchId?: string;  // Source Match ID feeding playerA
  slotBFromMatchId?: string;  // Source Match ID feeding playerB
  slotAIsLoserSource?: boolean; // True if feeding the loser of source match
  slotBIsLoserSource?: boolean; // True if feeding the loser of source match
  isGrandFinalReset?: boolean;  // True if this is the deciding Grand Finals Reset match (GF-M2)
  scoreSubmissions?: MatchScoreSubmission[];
  groupId?: string;
  roundRobinRoundId?: string;
  groupName?: string;
}

export interface Round {
  roundNumber: number;
  name: string;
  matches: Match[];
  isLosersBracket?: boolean;
  matchFormat?: "BO1" | "BO3" | "BO5" | "Single Match";
}

export interface Group {
  id: string;
  name: string; // "Group A", "Group B"
  participantIds: string[];
  rounds: Round[];
  stageId?: string;
}

export interface StageParticipantSummary {
  id?: string | null;
  stageId?: string;
  registrationId: string;
  sourceStageId?: string | null;
  sourceGroupId?: string | null;
  sourceGroupName?: string | null;
  sourceRank?: number | null;
  seed?: number | null;
  status?: string;
  playerName?: string;
}

export const ROUND_ROBIN_TIEBREAKER_OPTIONS = [
  {
    value: "HEAD_TO_HEAD",
    label: "Head-to-Head",
    description: "Direct match results among tied participants",
  },
  {
    value: "SCORE_DIFFERENCE",
    label: "Score Difference",
    description: "Points/goals scored minus points/goals conceded",
  },
  {
    value: "POINTS_FOR",
    label: "Points For",
    description: "Total points, goals, or score accumulated",
  },
  {
    value: "WINS",
    label: "Wins",
    description: "Total number of match victories",
  },
  {
    value: "WIN_PERCENTAGE",
    label: "Win Percentage",
    description: "Ratio of matches won out of matches played",
  },
  {
    value: "SONNEBORN_BERGER",
    label: "Sonneborn-Berger",
    description: "Sum of defeated opponents' points plus half of drawn opponents' points",
  },
  {
    value: "BUCHHOLZ",
    label: "Buchholz",
    description: "Sum of all opponents' accumulated scores",
  },
] as const;

export type RoundRobinTiebreakerMethod = (typeof ROUND_ROBIN_TIEBREAKER_OPTIONS)[number]["value"];

export const VALID_ROUND_ROBIN_TIEBREAKERS: ReadonlySet<string> = new Set(
  ROUND_ROBIN_TIEBREAKER_OPTIONS.map((o) => o.value)
);

export interface StageOptions {
  tiebreakers?: RoundRobinTiebreakerMethod[];
  [key: string]: any;
}

export function normalizeRoundRobinTiebreakers(raw: unknown): RoundRobinTiebreakerMethod[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: RoundRobinTiebreakerMethod[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const upper = item.trim().toUpperCase();
    if (VALID_ROUND_ROBIN_TIEBREAKERS.has(upper) && !seen.has(upper)) {
      seen.add(upper);
      result.push(upper as RoundRobinTiebreakerMethod);
    }
  }
  return result;
}

export function hasExplicitStageTiebreakers(stage?: Partial<Stage> | null): boolean {
  if (!stage) return false;
  return Array.isArray(stage.stageOptions?.tiebreakers) || Array.isArray(stage.options?.tiebreakers);
}

export function getStageTiebreakers(stage?: Partial<Stage> | null): RoundRobinTiebreakerMethod[] {
  if (!stage) return [];
  if (Array.isArray(stage.stageOptions?.tiebreakers)) {
    return normalizeRoundRobinTiebreakers(stage.stageOptions.tiebreakers);
  }
  if (Array.isArray(stage.options?.tiebreakers)) {
    return normalizeRoundRobinTiebreakers(stage.options.tiebreakers);
  }
  return [];
}

export function withStageTiebreakers<T extends Partial<Stage>>(
  stage: T,
  tiebreakers: readonly RoundRobinTiebreakerMethod[] | readonly string[]
): T {
  const normalized = normalizeRoundRobinTiebreakers(tiebreakers);
  const nextStageOptions: StageOptions = {
    ...(stage.stageOptions && typeof stage.stageOptions === "object" ? stage.stageOptions : {}),
    tiebreakers: normalized,
  };
  const nextOptions: Record<string, any> = {
    ...(stage.options && typeof stage.options === "object" ? stage.options : {}),
    tiebreakers: normalized,
  };
  return {
    ...stage,
    stageOptions: nextStageOptions,
    options: nextOptions,
  };
}

export interface Stage {
  id: string;
  name: string;
  order?: number;
  format: TournamentFormat;
  status: TournamentStatus;
  configStatus?: string;
  ruleSet?: any;
  matchFormat?: "BO1" | "BO3" | "BO5" | "Single Match";
  qualifiersPerGroup?: number;
  stageOptions?: StageOptions;
  options?: any;
  rounds?: Round[];
  groups?: Group[];
  playoffRounds?: Round[];
  championId?: string;
  runnerUpId?: string;
  qualificationType?: 'top_overall' | 'top_per_group' | 'wildcard';
  qualificationCount?: number;
  seedingOption?: 'preserve' | 'reseed' | 'random' | 'cross_group' | string;
  qualifiedParticipantIds?: string[];
  qualifiedParticipants?: StageParticipantSummary[];
  participantSource?: 'manual' | 'previous_stage' | 'registration_pool';
  qualificationRule?: 'top_2' | 'top_4' | 'top_8' | 'top_50%' | 'custom_number';
}

export type TournamentLifecycleState =
  | 'DRAFT'
  | 'REGISTRATION_OPEN'
  | 'REGISTRATION_CLOSED'
  | 'CHECK_IN'
  | 'BRACKET_GENERATED'
  | 'LIVE'
  | 'PAUSED'
  | 'COMPLETED'
  | 'ARCHIVED';

export interface Tournament {
  slug?: string;
  canonicalUrl?: string;
  shareUrl?: string;
  promotedSlots?: number;
  playoffSlots?: number;
  relegatedSlots?: number;
  id: string;
  name: string;
  game: string;
  category?: "SPORTS" | "ESPORTS" | "Sports" | "Esports";
  supportsBestOf?: boolean;
  scoreRule?: ScoreRule;
  defaultMatchFormat?: "BO1" | "BO3" | "BO5" | "Single Match";
  useBO5GrandFinal?: boolean;
  seedingMethod?: 'Random' | 'Registration Order' | 'Manual';
  format: TournamentFormat;
  type: 'Individual' | 'Team';
  tournamentType?: 'INDIVIDUAL' | 'TEAM';
  maxParticipants: number;
  isRegistrationOpen: boolean;
  canRegister?: boolean;
  isFull?: boolean;
  currentParticipantCount?: number;
  registrationCloseReason?: string | null;
  userRegistrationStatus?: string | null;
  userRegistrationId?: string | null;
  currentUserRegistration?: any;
  registrations?: any[];
  settings?: any;
  groupCount?: number;
  minParticipants?: number;
  startDate: string;
  description: string;
  status: TournamentStatus;
  lifecycleState?: TournamentLifecycleState;
  isPaused?: boolean;
  organizerName: string;
  ownerId?: string;
  organizerId?: string;
  organizerProfileId?: string;
  organizerProfile?: {
    id?: string;
    userId?: string;
    organizationName?: string;
    [key: string]: any;
  };
  ownerName?: string;
  staff?: StaffMember[];
  officials?: any[];
  tournamentOfficials?: any[];
  announcements: Announcement[];
  participants: Participant[];
  rounds: Round[]; // For brackets
  groups?: Group[]; // For Group Stage + Playoffs
  playoffRounds?: Round[]; // For Group Stage + Playoffs playoff phase
  championId?: string;
  runnerUpId?: string;
  grandFinalFormat?: GrandFinalFormat; // 'single' (Option B) or 'reset' (Option A)
  placements?: Placements;    // Extended team placement list
  season?: string;
  participantPlacements?: Record<string, string>;
  isArchived?: boolean;
  isPublic?: boolean; // Phase 2: Public visibility flag
  bracketLocked?: boolean; // Phase 3: Explicit bracket lock
  teamSize?: number;
  competitionMode?: string;
  substituteLimit?: number;
  arena?: string;
  arenaType?: string;
  venue?: string;
  location?: string;
  isOnline?: boolean;
  metadata?: any;
  playersPerEntry?: number;
  rosterConfiguration?: any;
  updatedAt?: string;
  bannerUrl?: string; // Phase 26 Tournament banner
  rules?: string; // Optional tournament rules
  brandingLogoUrl?: string; // Phase 26 Organizer branding logo
  sponsorImages?: string[]; // Phase 3 Branding: Sponsor images list
  streamLink?: string;
  discordLink?: string;
  youtubeLink?: string;
  twitchLink?: string;
  websiteLink?: string;
  stages?: Stage[];
  stageOptions?: StageOptions;
  currentStageId?: string;
  isMock?: boolean;
  
  // Scoring & Tiebreaks
  scoringPreset?: 'Casual' | 'Sports' | 'Esports';
  scoringSystem?: {
    ptsWin: number;
    ptsDraw: number;
    ptsLoss: number;
    useSeries?: boolean;
    useMapDiff?: boolean;
    useGameDiff?: boolean;
  };
  tiebreakers?: string[];
  playoffSeedingMode?: 'standard' | 'cross_group' | 'overall_seed' | 'random' | 'manual';
  groupSetupType?: 'single' | 'auto' | 'custom';
  numGroups?: number;
  qualifiersPerGroup?: number;
  
  // Registration Settings
  registrationType?: 'public' | 'private' | 'approval';
  inviteCode?: string;
  registrationStartDate?: string;
  registrationEndDate?: string;
  waitlistEnabled?: boolean;
  minTeamSize?: number;
  
  // Check-In Settings
  checkInEnabled?: boolean;
  isCheckInActive?: boolean;
  checkInDeadline?: string;
  removeUncheckedOnCheckInClose?: boolean;
  lastCheckInReminderAt?: string;
  disputes?: {
    matchId: string;
    userId: string;
    userName: string;
    reason: string;
    timestamp: string;
  }[];
  resources?: string[];
  schedulingSettings?: {
    startDate?: string;
    startTime?: string;
    endTime?: string;
    matchDuration?: number;
    bufferTime?: number;
  };

  // Score Reporting & Verification
  scoreReporting?: 'ORGANIZER_ONLY' | 'OFFICIAL_ONLY' | 'PLAYER_ONLY' | 'BOTH_PLAYERS' | 'CAPTAIN_ONLY';
  requireOfficialApproval?: boolean;
  requireScreenshotEvidence?: boolean;
  ruleSet?: any;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  user: string;
  action: string;
  entity: string;
  entityId: string;
  ipPlaceholder: string;
  devicePlaceholder: string;
}

import { NotificationCategory as NewNotificationCategory, AppNotification as NewAppNotification, NotificationPreferences, DEFAULT_PREFERENCES } from "./notificationTypes";

export type NotificationCategory = NewNotificationCategory;
export type AppNotification = NewAppNotification;
export { DEFAULT_PREFERENCES };
export type { NotificationPreferences };


export interface BracTracState {
  currentUser: UserProfile | null;
  users: UserProfile[]; // to mock users / register
  teams: Team[];
  tournaments: Tournament[];
  systemLogs: string[]; // High quality functional feedback log
  auditLogs?: AuditLog[]; // Phase 27 Immutable Audit Logs
  notifications?: AppNotification[]; // Clean, real, event-driven notifications
}

export type BracketChampState = BracTracState;
