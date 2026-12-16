/**
 * Unified Player Profile & OAuth Account Linking Service
 * Connects strictly to Phase 1 NestJS endpoints:
 * - GET /api/v1/profile/player/me
 * - PUT /api/v1/profile/player
 * - GET /api/v1/profile/player/public/:idOrUsername
 * - GET /api/v1/profile/player/connections
 * - POST /api/v1/profile/player/connections/:provider/initiate
 * - DELETE /api/v1/profile/player/connections/:provider
 */

import { apiDelete, apiGet, apiPost, apiPut } from "../../api/client";
import { API_ENDPOINTS } from "../../api/endpoints";
import {
  ConnectedAccountEntry,
  ConnectedAccountsState,
  DerivedGamePlayed,
  InitiateOAuthResponse,
  OAuthProviderKey,
  PlayerTeamEntry,
  PlayerTeamsAllocation,
  ProfileVisibility,
  TournamentHistoryItem,
  UnifiedPlayerProfile,
  UpdateMyPlayerProfilePayload,
} from "../../types/playerProfile";

export const OAUTH_PROVIDERS: readonly OAuthProviderKey[] = [
  "DISCORD",
  "STEAM",
  "TWITCH",
  "GOOGLE",
] as const;

const PROVIDER_LABELS: Record<OAuthProviderKey, string> = {
  DISCORD: "Discord",
  STEAM: "Steam",
  TWITCH: "Twitch",
  GOOGLE: "Google",
};

export function resolveShareProfileUrl(
  slug: string,
  backendUrl?: string | null
): string {
  const safeSlug = encodeURIComponent(slug || "player");
  if (typeof window !== "undefined" && window.location?.origin) {
    const origin = window.location.origin.replace(/\/+$/, "");
    if (!backendUrl) {
      return `${origin}/players/${safeSlug}`;
    }
    try {
      const parsed = new URL(backendUrl);
      const isBackendLocalhost =
        parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
      const isBrowserLocalhost =
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1";
      if (isBackendLocalhost && !isBrowserLocalhost) {
        return `${origin}/players/${safeSlug}`;
      }
      return backendUrl;
    } catch {
      return `${origin}/players/${safeSlug}`;
    }
  }
  return backendUrl || `/players/${safeSlug}`;
}

export function normalizeConnectedAccounts(raw: any): ConnectedAccountsState {
  const linkedRaw = Array.isArray(raw?.linked) ? raw.linked : [];
  const providersRaw =
    raw?.providers && typeof raw.providers === "object" ? raw.providers : {};

  const providers: Partial<Record<OAuthProviderKey, ConnectedAccountEntry>> = {};

  for (const key of OAUTH_PROVIDERS) {
    const entry =
      providersRaw[key] ||
      providersRaw[key.toLowerCase()] ||
      linkedRaw.find(
        (item: any) => String(item?.provider || "").toUpperCase() === key
      );

    if (entry) {
      providers[key] = {
        provider: key,
        connected: Boolean(entry.connected ?? true),
        externalUserId: entry.externalUserId ?? null,
        username: entry.username ?? null,
        displayName: entry.displayName ?? null,
        avatarUrl: entry.avatarUrl ?? null,
        verifiedAt: entry.verifiedAt ?? null,
        configured: entry.configured !== false,
      };
    }
  }

  const linked: ConnectedAccountEntry[] = linkedRaw.map((item: any) => {
    const providerKey = String(item?.provider || "").toUpperCase();
    return {
      provider: providerKey,
      connected: Boolean(item?.connected ?? true),
      externalUserId: item?.externalUserId ?? null,
      username: item?.username ?? null,
      displayName: item?.displayName ?? null,
      avatarUrl: item?.avatarUrl ?? null,
      verifiedAt: item?.verifiedAt ?? null,
      configured: item?.configured !== false,
    };
  });

  return { linked, providers };
}

export function normalizeGamesPlayed(rawGames: any): DerivedGamePlayed[] {
  if (!Array.isArray(rawGames)) return [];
  const seen = new Set<string>();
  const normalized: DerivedGamePlayed[] = [];

  for (const item of rawGames) {
    const gameId = String(item?.gameId || "").trim();
    if (!gameId) continue;
    const key = gameId.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    normalized.push({
      gameId,
      icon: String(item?.icon || "Gamepad2"),
      tournamentsCount:
        typeof item?.tournamentsCount === "number" && item.tournamentsCount >= 0
          ? item.tournamentsCount
          : 1,
      lastPlayedAt: item?.lastPlayedAt ? String(item.lastPlayedAt) : null,
    });
  }

  return normalized;
}

export function normalizeTeamsAllocation(rawTeams: any): PlayerTeamsAllocation {
  const rawList = Array.isArray(rawTeams?.activeTeams)
    ? rawTeams.activeTeams
    : [];

  const activeTeams: PlayerTeamEntry[] = rawList.map((team: any) => ({
    teamId: String(team?.teamId || team?.id || ""),
    name: String(team?.name || "Team"),
    tag: String(team?.tag || ""),
    logo: team?.logo ?? null,
    description: team?.description ?? null,
    status: String(team?.status || "ACTIVE"),
    role: String(team?.role || "PLAYER"),
    joinedAt: team?.joinedAt ?? null,
    memberCount:
      typeof team?.memberCount === "number"
        ? team.memberCount
        : Array.isArray(team?.roster)
          ? team.roster.length
          : 0,
    roster: Array.isArray(team?.roster)
      ? team.roster.map((m: any) => ({
          playerId: String(m?.playerId || m?.playerProfileId || ""),
          displayName: String(m?.displayName || "Player"),
          username: m?.username ?? null,
          avatar: m?.avatar ?? null,
          role: String(m?.role || "PLAYER"),
          joinedAt: m?.joinedAt ?? null,
        }))
      : [],
  }));

  const primaryRaw = rawTeams?.primaryTeam;
  const primaryTeam: PlayerTeamEntry | null = primaryRaw
    ? activeTeams.find((t) => t.teamId === String(primaryRaw.teamId || primaryRaw.id)) || {
        teamId: String(primaryRaw.teamId || primaryRaw.id || ""),
        name: String(primaryRaw.name || "Team"),
        tag: String(primaryRaw.tag || ""),
        logo: primaryRaw.logo ?? null,
        description: primaryRaw.description ?? null,
        status: String(primaryRaw.status || "ACTIVE"),
        role: String(primaryRaw.role || "PLAYER"),
        joinedAt: primaryRaw.joinedAt ?? null,
        memberCount:
          typeof primaryRaw.memberCount === "number"
            ? primaryRaw.memberCount
            : Array.isArray(primaryRaw.roster)
              ? primaryRaw.roster.length
              : 0,
        roster: Array.isArray(primaryRaw.roster)
          ? primaryRaw.roster.map((m: any) => ({
              playerId: String(m?.playerId || ""),
              displayName: String(m?.displayName || "Player"),
              username: m?.username ?? null,
              avatar: m?.avatar ?? null,
              role: String(m?.role || "PLAYER"),
              joinedAt: m?.joinedAt ?? null,
            }))
          : [],
      }
    : activeTeams[0] || null;

  const isIndependent =
    typeof rawTeams?.isIndependentCompetitor === "boolean"
      ? rawTeams.isIndependentCompetitor && activeTeams.length === 0
      : activeTeams.length === 0;

  return {
    isIndependentCompetitor: isIndependent,
    competitorStatus: isIndependent ? "INDEPENDENT_COMPETITOR" : "TEAM_ROSTER",
    activeTeams,
    primaryTeam,
  };
}

export function normalizeTournamentHistory(
  rawHistory: any
): TournamentHistoryItem[] {
  if (!Array.isArray(rawHistory)) return [];
  return rawHistory.map((item: any) => ({
    tournamentId: String(item?.tournamentId || item?.id || ""),
    name: String(item?.name || "Tournament"),
    slug: item?.slug ?? null,
    gameId: item?.gameId ?? null,
    gameIcon: String(item?.gameIcon || "Gamepad2"),
    bannerImage: item?.bannerImage ?? null,
    logoImage: item?.logoImage ?? null,
    format: String(item?.format || "SINGLE_ELIMINATION"),
    type: String(item?.type || item?.participationType || "SOLO"),
    tournamentStatus: String(item?.tournamentStatus || "COMPLETED"),
    participationType: String(item?.participationType || "PLAYER"),
    registrationId: item?.registrationId ?? null,
    registrationStatus: item?.registrationStatus ?? null,
    checkInStatus: item?.checkInStatus ?? null,
    team: item?.team
      ? {
          teamId: String(item.team.teamId || item.team.id || ""),
          name: String(item.team.name || "Team"),
          tag: String(item.team.tag || ""),
          logo: item.team.logo ?? null,
        }
      : null,
    participatedAt: item?.participatedAt ?? null,
    completedAt: item?.completedAt ?? null,
    result: {
      outcome: item?.result?.outcome || "PARTICIPATED",
      placement:
        typeof item?.result?.placement === "number"
          ? item.result.placement
          : null,
      isChampion: Boolean(item?.result?.isChampion),
      matchesPlayed:
        typeof item?.result?.matchesPlayed === "number"
          ? item.result.matchesPlayed
          : 0,
      wins: typeof item?.result?.wins === "number" ? item.result.wins : 0,
      losses: typeof item?.result?.losses === "number" ? item.result.losses : 0,
      draws: typeof item?.result?.draws === "number" ? item.result.draws : 0,
    },
  }));
}

export function normalizeUnifiedPlayerProfile(
  raw: any,
  options: { isPublicView?: boolean } = {}
): UnifiedPlayerProfile {
  const rawIdentity = raw?.identity || {};
  const rawUser = raw?.user || {};

  const playerId = String(
    rawIdentity.playerId || raw?.id || rawIdentity.userId || ""
  );
  const userId = String(
    rawIdentity.userId || raw?.userId || rawUser?.id || playerId
  );
  const username: string | null =
    rawIdentity.username ?? rawUser?.username ?? null;
  const slug = String(rawIdentity.slug || raw?.slug || username || playerId);

  const rawVisibility = String(
    rawIdentity.visibility || raw?.visibility || "PUBLIC"
  ).toUpperCase();
  const visibility: ProfileVisibility =
    rawVisibility === "PRIVATE" ? "PRIVATE" : "PUBLIC";

  const isPrivateRedacted = Boolean(
    options.isPublicView && visibility === "PRIVATE"
  );

  const canonicalUrl = resolveShareProfileUrl(
    slug,
    rawIdentity.canonicalUrl || raw?.canonicalUrl
  );
  const shareUrl = resolveShareProfileUrl(
    slug,
    rawIdentity.shareUrl || raw?.shareUrl || canonicalUrl
  );

  return {
    identity: {
      playerId,
      userId,
      avatar:
        rawIdentity.avatar ??
        raw?.avatar ??
        rawUser?.photoUrl ??
        null,
      displayName: String(
        rawIdentity.displayName ||
          raw?.displayName ||
          rawUser?.displayName ||
          username ||
          "BracTrac Player"
      ),
      username,
      accountStatus: String(
        rawIdentity.accountStatus || rawUser?.status || "ACTIVE"
      ),
      isVerified: Boolean(rawIdentity.isVerified ?? raw?.isVerified),
      isEmailVerified:
        typeof rawIdentity.isEmailVerified === "boolean"
          ? rawIdentity.isEmailVerified
          : undefined,
      visibility,
      country: isPrivateRedacted
        ? null
        : rawIdentity.country ?? raw?.country ?? null,
      state: isPrivateRedacted ? null : rawIdentity.state ?? raw?.state ?? null,
      city: isPrivateRedacted ? null : rawIdentity.city ?? raw?.city ?? null,
      bio: isPrivateRedacted ? null : rawIdentity.bio ?? raw?.bio ?? null,
      preferredPlatforms: isPrivateRedacted
        ? []
        : Array.isArray(rawIdentity.preferredPlatforms)
          ? rawIdentity.preferredPlatforms
          : Array.isArray(raw?.preferredPlatforms)
            ? raw.preferredPlatforms
            : [],
      slug,
      canonicalUrl,
      shareUrl,
      createdAt: rawIdentity.createdAt ?? raw?.createdAt ?? null,
      updatedAt: rawIdentity.updatedAt ?? raw?.updatedAt ?? null,
    },
    connectedAccounts: isPrivateRedacted
      ? { linked: [], providers: {} }
      : normalizeConnectedAccounts(raw?.connectedAccounts),
    gamesPlayed: isPrivateRedacted
      ? []
      : normalizeGamesPlayed(raw?.gamesPlayed),
    teams: isPrivateRedacted
      ? {
          isIndependentCompetitor: true,
          competitorStatus: "INDEPENDENT_COMPETITOR",
          activeTeams: [],
          primaryTeam: null,
        }
      : normalizeTeamsAllocation(raw?.teams),
    tournamentHistory: isPrivateRedacted
      ? []
      : normalizeTournamentHistory(raw?.tournamentHistory),
    isPrivateRedacted,
  };
}

/**
 * Strictly constructs UpdatePlayerProfileDto payload without favoriteGames
 * or unsupported/unrequested stats.
 */
export function sanitizeUpdatePlayerProfilePayload(
  input: UpdateMyPlayerProfilePayload
): UpdateMyPlayerProfilePayload {
  const payload: UpdateMyPlayerProfilePayload = {};
  if (input.displayName !== undefined) {
    payload.displayName = input.displayName.trim();
  }
  if (input.avatar !== undefined) {
    payload.avatar = input.avatar.trim();
  }
  if (input.bio !== undefined) {
    payload.bio = input.bio.trim();
  }
  if (input.country !== undefined) {
    payload.country = input.country.trim();
  }
  if (input.state !== undefined) {
    payload.state = input.state.trim();
  }
  if (input.city !== undefined) {
    payload.city = input.city.trim();
  }
  if (Array.isArray(input.preferredPlatforms)) {
    payload.preferredPlatforms = input.preferredPlatforms
      .map((p) => String(p).trim())
      .filter(Boolean);
  }
  if (input.visibility === "PUBLIC" || input.visibility === "PRIVATE") {
    payload.visibility = input.visibility;
  }
  return payload;
}

export function mapOAuthErrorMessage(
  errorCode?: string | null,
  fallbackMessage?: string | null,
  provider?: OAuthProviderKey | string,
  retryAfterSeconds?: number | null
): string {
  const label =
    PROVIDER_LABELS[(String(provider || "").toUpperCase() as OAuthProviderKey)] ||
    "Account";
  const code = String(errorCode || "").toLowerCase();

  if (code === "rate_limited") {
    if (fallbackMessage && fallbackMessage.trim()) {
      return fallbackMessage;
    }
    const waitStr =
      typeof retryAfterSeconds === "number" && retryAfterSeconds > 0
        ? ` Please wait about ${retryAfterSeconds} second${retryAfterSeconds === 1 ? "" : "s"} before trying again.`
        : " Please wait a minute before trying again.";
    return `${label} is temporarily rate-limiting account verification requests.${waitStr}`;
  }
  if (code === "account_already_linked") {
    return `This ${label} account is already linked to another BracTrac player profile.`;
  }
  if (code === "session_expired" || code === "invalid_state") {
    return `Your ${label} linking session expired or failed security verification. Please try again.`;
  }
  if (code === "provider_denied") {
    return `${label} authorization was cancelled.`;
  }
  if (code === "unconfigured") {
    return `${label} linking is not configured on the server yet.`;
  }
  return (
    fallbackMessage ||
    `Unable to complete ${label} account linking. Please try again.`
  );
}

export type ParsedOAuthCallbackResult =
  | { matched: false }
  | {
      matched: true;
      status: "success";
      provider: OAuthProviderKey;
      account: any;
    }
  | {
      matched: true;
      status: "error";
      provider: OAuthProviderKey;
      errorCode: string;
      message: string;
      retryAfterSeconds?: number | null;
    };

/**
 * Validates OAuth popup postMessage origin and payload strictly against
 * the backend origin derived from launchUrl.
 */
export function parseOAuthCallbackMessage(
  event: { origin: string; data: any },
  expectedBackendOrigin: string,
  expectedProvider: OAuthProviderKey
): ParsedOAuthCallbackResult {
  if (!event || event.origin !== expectedBackendOrigin) {
    return { matched: false };
  }
  const data = event.data;
  if (!data || typeof data !== "object") {
    return { matched: false };
  }
  const type = String(data.type || "");
  if (type !== "OAUTH_AUTH_SUCCESS" && type !== "OAUTH_AUTH_ERROR") {
    return { matched: false };
  }
  const provider = String(data.provider || "").toUpperCase();
  if (provider !== expectedProvider) {
    return { matched: false };
  }

  if (type === "OAUTH_AUTH_SUCCESS") {
    return {
      matched: true,
      status: "success",
      provider: expectedProvider,
      account: data.account ?? null,
    };
  }

  const errorCode = String(data.error || "oauth_error");
  const retryAfterSeconds =
    typeof data.retryAfterSeconds === "number" &&
    Number.isFinite(data.retryAfterSeconds) &&
    data.retryAfterSeconds > 0
      ? Math.ceil(data.retryAfterSeconds)
      : null;

  return {
    matched: true,
    status: "error",
    provider: expectedProvider,
    errorCode,
    message: mapOAuthErrorMessage(
      errorCode,
      data.message,
      expectedProvider,
      retryAfterSeconds
    ),
    retryAfterSeconds,
  };
}

export interface OpenOAuthLinkPopupOptions {
  provider: OAuthProviderKey;
  launchUrl: string;
  existingPopup?: Window | null;
  onSuccess: (account: any) => void;
  onError: (
    message: string,
    errorCode?: string,
    retryAfterSeconds?: number | null
  ) => void;
  onCancel?: () => void;
  timeoutMs?: number;
}

export function preOpenOAuthPopupWindow(
  provider: OAuthProviderKey
): Window | null {
  if (typeof window === "undefined") {
    return null;
  }

  const width = 520;
  const height = 680;
  const left = Math.max(
    0,
    Math.round(window.screenX + (window.outerWidth - width) / 2)
  );
  const top = Math.max(
    0,
    Math.round(window.screenY + (window.outerHeight - height) / 2)
  );

  const popup = window.open(
    "about:blank",
    `bractrac_oauth_${provider.toLowerCase()}`,
    `width=${width},height=${height},left=${left},top=${top},menubar=no,toolbar=no,status=no,resizable=yes,scrollbars=yes`
  );

  if (popup && !popup.closed) {
    try {
      const label = PROVIDER_LABELS[provider] || provider;
      popup.document.title = `Connecting ${label} · BracTrac`;
      popup.document.body.innerHTML = `<div style="font-family:system-ui,-apple-system,sans-serif;background:#0f172a;color:#e2e8f0;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;text-align:center;"><div style="padding:24px;"><p style="font-size:14px;font-weight:600;margin:0 0 6px;">Connecting ${label}...</p><p style="font-size:12px;color:#94a3b8;margin:0;">Preparing secure authentication session.</p></div></div>`;
    } catch {
      // Ignore cross-window document write issues
    }
  }

  return popup;
}

export function openOAuthLinkPopup(
  options: OpenOAuthLinkPopupOptions
): { dispose: (disposeOptions?: { closePopup?: boolean }) => void; blocked: boolean } {
  if (typeof window === "undefined") {
    return { dispose: () => {}, blocked: true };
  }

  let expectedBackendOrigin = window.location.origin;
  try {
    expectedBackendOrigin = new URL(options.launchUrl).origin;
  } catch {
    try {
      if (options.existingPopup && !options.existingPopup.closed) {
        options.existingPopup.close();
      }
    } catch {
      // Ignore
    }
    options.onError(
      "Invalid OAuth launch URL received from server.",
      "invalid_launch_url"
    );
    return { dispose: () => {}, blocked: false };
  }

  const width = 520;
  const height = 680;
  const left = Math.max(
    0,
    Math.round(window.screenX + (window.outerWidth - width) / 2)
  );
  const top = Math.max(
    0,
    Math.round(window.screenY + (window.outerHeight - height) / 2)
  );

  let popup: Window | null = options.existingPopup ?? null;
  if (popup) {
    if (popup.closed) {
      options.onCancel?.();
      return { dispose: () => {}, blocked: false };
    }
    try {
      popup.location.replace(options.launchUrl);
    } catch {
      popup = window.open(
        options.launchUrl,
        `bractrac_oauth_${options.provider.toLowerCase()}`,
        `width=${width},height=${height},left=${left},top=${top},menubar=no,toolbar=no,status=no,resizable=yes,scrollbars=yes`
      );
    }
  } else {
    popup = window.open(
      options.launchUrl,
      `bractrac_oauth_${options.provider.toLowerCase()}`,
      `width=${width},height=${height},left=${left},top=${top},menubar=no,toolbar=no,status=no,resizable=yes,scrollbars=yes`
    );
  }

  if (!popup || popup.closed) {
    options.onError(
      "Your browser blocked the authentication popup. Allow popups for this site and try again.",
      "popup_blocked"
    );
    return { dispose: () => {}, blocked: true };
  }

  let settled = false;
  let closedGraceTimer: ReturnType<typeof setTimeout> | null = null;
  let timeoutTimer: ReturnType<typeof setTimeout> | null = null;
  let closePollTimer: ReturnType<typeof setInterval> | null = null;

  const dispose = (disposeOptions?: { closePopup?: boolean }) => {
    window.removeEventListener("message", handleMessage);
    if (closePollTimer) clearInterval(closePollTimer);
    if (closedGraceTimer) clearTimeout(closedGraceTimer);
    if (timeoutTimer) clearTimeout(timeoutTimer);
    closePollTimer = null;
    closedGraceTimer = null;
    timeoutTimer = null;
    if (disposeOptions?.closePopup) {
      try {
        if (popup && !popup.closed) popup.close();
      } catch {
        // Ignore cross-origin close errors
      }
    }
  };

  const handleMessage = (event: MessageEvent) => {
    if (settled) return;
    const parsed = parseOAuthCallbackMessage(
      { origin: event.origin, data: event.data },
      expectedBackendOrigin,
      options.provider
    );
    if (!parsed.matched) return;

    settled = true;
    dispose({ closePopup: true });

    if (parsed.status === "success") {
      options.onSuccess(parsed.account);
    } else {
      options.onError(
        parsed.message,
        parsed.errorCode,
        parsed.retryAfterSeconds ?? null
      );
    }
  };

  window.addEventListener("message", handleMessage);

  closePollTimer = setInterval(() => {
    if (settled) return;
    if (popup && popup.closed) {
      if (closePollTimer) {
        clearInterval(closePollTimer);
        closePollTimer = null;
      }
      // Allow a brief grace period in case postMessage arrives simultaneously with close
      closedGraceTimer = setTimeout(() => {
        if (!settled) {
          settled = true;
          dispose();
          options.onCancel?.();
        }
      }, 600);
    }
  }, 350);

  timeoutTimer = setTimeout(() => {
    if (!settled) {
      settled = true;
      dispose({ closePopup: true });
      options.onError(
        `${PROVIDER_LABELS[options.provider]} authentication timed out. Please try again.`,
        "timeout"
      );
    }
  }, options.timeoutMs ?? 180000);

  return { dispose, blocked: false };
}

class PlayerProfileService {
  async getMyProfile(): Promise<UnifiedPlayerProfile> {
    const raw = await apiGet<any>(API_ENDPOINTS.PROFILES.PLAYER_ME);
    return normalizeUnifiedPlayerProfile(raw, { isPublicView: false });
  }

  async getPublicProfile(idOrUsername: string): Promise<UnifiedPlayerProfile> {
    const raw = await apiGet<any>(
      API_ENDPOINTS.PROFILES.PLAYER_PUBLIC(idOrUsername)
    );
    return normalizeUnifiedPlayerProfile(raw, { isPublicView: true });
  }

  async updateMyProfile(
    payload: UpdateMyPlayerProfilePayload
  ): Promise<UnifiedPlayerProfile> {
    const sanitized = sanitizeUpdatePlayerProfilePayload(payload);
    await apiPut<any>(API_ENDPOINTS.PROFILES.PLAYER, sanitized);
    return this.getMyProfile();
  }

  async getConnectedAccounts(): Promise<ConnectedAccountsState> {
    const raw = await apiGet<any>(API_ENDPOINTS.PROFILES.CONNECTIONS);
    return normalizeConnectedAccounts(raw);
  }

  async initiateConnection(
    provider: OAuthProviderKey,
    webOrigin?: string
  ): Promise<InitiateOAuthResponse> {
    const origin =
      webOrigin ||
      (typeof window !== "undefined" ? window.location.origin : "");
    return apiPost<InitiateOAuthResponse>(
      API_ENDPOINTS.PROFILES.CONNECTION_INITIATE(provider),
      {
        clientType: "web",
        webOrigin: origin,
      }
    );
  }

  async unlinkConnection(
    provider: OAuthProviderKey
  ): Promise<{ unlinked: boolean; provider: string }> {
    return apiDelete<{ unlinked: boolean; provider: string }>(
      API_ENDPOINTS.PROFILES.CONNECTION_UNLINK(provider)
    );
  }
}

export const playerProfileService = new PlayerProfileService();
