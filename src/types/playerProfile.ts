/**
 * Unified Player Profile contracts aligned with Phase 1 Backend API
 * (/api/v1/profile/player/me and /api/v1/profile/player/public/:idOrUsername)
 */

export type OAuthProviderKey = 'DISCORD' | 'STEAM' | 'TWITCH' | 'GOOGLE';

export type ProfileVisibility = 'PUBLIC' | 'PRIVATE';

export interface PlayerIdentityInfo {
  playerId: string;
  userId: string;
  avatar: string | null;
  displayName: string;
  username: string | null;
  accountStatus: string;
  isVerified: boolean;
  isEmailVerified?: boolean;
  visibility: ProfileVisibility;
  country: string | null;
  state: string | null;
  city: string | null;
  bio: string | null;
  preferredPlatforms: string[];
  slug: string;
  canonicalUrl: string;
  shareUrl: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ConnectedAccountEntry {
  provider: OAuthProviderKey | string;
  connected: boolean;
  externalUserId: string | null;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  verifiedAt: string | null;
  configured: boolean;
}

export interface ConnectedAccountsState {
  linked: ConnectedAccountEntry[];
  providers: Partial<Record<OAuthProviderKey, ConnectedAccountEntry>>;
}

export interface DerivedGamePlayed {
  gameId: string;
  icon: string;
  tournamentsCount: number;
  lastPlayedAt?: string | null;
}

export interface PlayerTeamRosterMember {
  playerId: string;
  displayName: string;
  username: string | null;
  avatar: string | null;
  role: string;
  joinedAt?: string | null;
}

export interface PlayerTeamEntry {
  teamId: string;
  name: string;
  tag: string;
  logo: string | null;
  description: string | null;
  status: string;
  role: string;
  joinedAt?: string | null;
  memberCount: number;
  roster: PlayerTeamRosterMember[];
}

export interface PlayerTeamsAllocation {
  isIndependentCompetitor: boolean;
  competitorStatus: 'INDEPENDENT_COMPETITOR' | 'TEAM_ROSTER';
  activeTeams: PlayerTeamEntry[];
  primaryTeam: PlayerTeamEntry | null;
}

export type TournamentOutcome =
  | 'CHAMPION'
  | 'RUNNER_UP'
  | 'COMPLETED'
  | 'IN_PROGRESS'
  | 'PARTICIPATED';

export interface TournamentHistoryResult {
  outcome: TournamentOutcome;
  placement: number | null;
  isChampion: boolean;
  matchesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
}

export interface TournamentHistoryTeamInfo {
  teamId: string;
  name: string;
  tag: string;
  logo: string | null;
}

export interface TournamentHistoryItem {
  tournamentId: string;
  name: string;
  slug: string | null;
  gameId: string | null;
  gameIcon: string;
  bannerImage: string | null;
  logoImage: string | null;
  format: string;
  type: string;
  tournamentStatus: string;
  participationType: 'PLAYER' | 'TEAM' | string;
  registrationId?: string | null;
  registrationStatus?: string | null;
  checkInStatus?: string | null;
  team: TournamentHistoryTeamInfo | null;
  participatedAt?: string | null;
  completedAt?: string | null;
  result: TournamentHistoryResult;
}

export interface UnifiedPlayerProfile {
  identity: PlayerIdentityInfo;
  connectedAccounts: ConnectedAccountsState;
  gamesPlayed: DerivedGamePlayed[];
  teams: PlayerTeamsAllocation;
  tournamentHistory: TournamentHistoryItem[];
  /** True when the viewed profile has visibility PRIVATE and we are viewing public data */
  isPrivateRedacted?: boolean;
}

export interface UpdateMyPlayerProfilePayload {
  displayName?: string;
  avatar?: string;
  country?: string;
  state?: string;
  city?: string;
  bio?: string;
  preferredPlatforms?: string[];
  visibility?: ProfileVisibility;
}

export interface InitiateOAuthResponse {
  provider: OAuthProviderKey | string;
  authorizationUrl?: string;
  launchUrl: string;
  expiresAt?: string;
}
