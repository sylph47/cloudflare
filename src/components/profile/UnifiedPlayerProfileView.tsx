import React from "react";
import { AlertCircle, Lock, RefreshCw, ShieldAlert } from "lucide-react";
import { BracketChampState, TournamentStatus, UserProfile } from "../../types";
import {
  ProfileVisibility,
  UnifiedPlayerProfile,
  UpdateMyPlayerProfilePayload,
} from "../../types/playerProfile";
import {
  normalizeUnifiedPlayerProfile,
  playerProfileService,
} from "../../services/api/playerProfile.service";
import { deepLinkService } from "../../services/deepLinkService";
import { PlayerIdentityHeader } from "./PlayerIdentityHeader";
import { PlayerProfileEditModal } from "./PlayerProfileEditModal";
import { ConnectedAccountsSection } from "./ConnectedAccountsSection";
import { GamesPlayedSection } from "./GamesPlayedSection";
import { PlayerTeamsSection } from "./PlayerTeamsSection";
import { TournamentHistorySection } from "./TournamentHistorySection";

export interface UnifiedPlayerProfileViewProps {
  mode: "self" | "public";
  identifier?: string;
  currentUser?: UserProfile | null;
  state?: BracketChampState;
  isShowcase?: boolean;
  onBack?: () => void;
  onOpenPublicProfile?: (slugOrId: string) => void;
  onOpenMyProfile?: () => void;
  onSelectTournament?: (tournamentSlugOrId: string) => void;
  onViewTeam?: (teamId: string, teamName?: string) => void;
  onViewPlayer?: (usernameOrId: string, displayName?: string) => void;
  onUserIdentitySynced?: (patch: {
    name?: string;
    avatarUrl?: string;
    bio?: string;
    country?: string;
  }) => void;
  onRequireLogin?: () => void;
  compactContainer?: boolean;
}

function buildShowcaseProfileFallback(
  user: UserProfile,
  state?: BracketChampState
): UnifiedPlayerProfile {
  const tournaments = state?.tournaments || [];
  const teams = (state?.teams || []).filter(
    (t) =>
      t.captainId === user.id ||
      t.players?.some((p) => p.id === user.id) ||
      t.substitutePlayers?.some((p) => p.id === user.id)
  );

  const participated = tournaments.filter((t) =>
    t.participants?.some(
      (p) =>
        p.id === user.id ||
        p.userId === user.id ||
        (user.username && p.username === user.username)
    )
  );

  const gamesMap = new Map<string, { gameId: string; icon: string; count: number }>();
  for (const t of participated) {
    const rawGame = (t.game || "custom").trim();
    const key = rawGame.toLowerCase().replace(/[^a-z0-9]/g, "");
    const existing = gamesMap.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      gamesMap.set(key, {
        gameId: key || "custom",
        icon: "Gamepad2",
        count: 1,
      });
    }
  }

  return normalizeUnifiedPlayerProfile({
    identity: {
      playerId: user.playerProfileId || user.id,
      userId: user.id,
      avatar: user.avatarUrl || null,
      displayName: user.name || user.username || "Demo Player",
      username: user.username || null,
      accountStatus: "ACTIVE",
      isVerified: Boolean((user as { isVerified?: boolean }).isVerified),
      isEmailVerified: true,
      visibility: "PUBLIC",
      country: user.country || null,
      state: null,
      city: null,
      bio: user.bio || null,
      preferredPlatforms: user.preferredPlatforms || [],
      slug: user.username || user.id,
    },
    connectedAccounts: { linked: [], providers: {} },
    gamesPlayed: Array.from(gamesMap.values()).map((g) => ({
      gameId: g.gameId,
      icon: g.icon,
      tournamentsCount: g.count,
    })),
    teams: {
      isIndependentCompetitor: teams.length === 0,
      competitorStatus:
        teams.length === 0 ? "INDEPENDENT_COMPETITOR" : "TEAM_ROSTER",
      activeTeams: teams.map((t) => ({
        teamId: t.id,
        name: t.name,
        tag: t.tag || "",
        logo: t.logo || null,
        status: "ACTIVE",
        role: t.captainId === user.id ? "CAPTAIN" : "PLAYER",
        memberCount: (t.players?.length || 0) + (t.substitutePlayers?.length || 0),
        roster: (t.players || []).map((p) => ({
          playerId: p.id,
          displayName: p.name,
          username: p.username || null,
          avatar: p.avatarUrl || null,
          role: t.captainId === p.id ? "CAPTAIN" : "PLAYER",
        })),
      })),
      primaryTeam: null,
    },
    tournamentHistory: participated.map((t) => ({
      tournamentId: t.id,
      name: t.name,
      slug: t.slug || null,
      gameId: (t.game || "").toLowerCase().replace(/[^a-z0-9]/g, "") || null,
      gameIcon: "Gamepad2",
      bannerImage: t.bannerUrl || null,
      logoImage: t.brandingLogoUrl || null,
      format: String(t.format || "SINGLE_ELIMINATION"),
      type: String(t.type || "SOLO"),
      tournamentStatus: String(t.status || TournamentStatus.LIVE),
      participationType: t.type === "Team" ? "TEAM" : "PLAYER",
      team: null,
      participatedAt: t.startDate || t.updatedAt || null,
      result: {
        outcome:
          t.status === TournamentStatus.COMPLETED
            ? t.championId === user.id
              ? "CHAMPION"
              : "COMPLETED"
            : "IN_PROGRESS",
        placement: t.championId === user.id ? 1 : null,
        isChampion: t.championId === user.id,
        matchesPlayed: 0,
        wins: 0,
        losses: 0,
        draws: 0,
      },
    })),
  });
}

export const UnifiedPlayerProfileView: React.FC<
  UnifiedPlayerProfileViewProps
> = ({
  mode,
  identifier,
  currentUser,
  state,
  isShowcase = false,
  onBack,
  onOpenPublicProfile,
  onOpenMyProfile,
  onSelectTournament,
  onViewTeam,
  onViewPlayer,
  onUserIdentitySynced,
  onRequireLogin,
  compactContainer = false,
}) => {
  const [profile, setProfile] = React.useState<UnifiedPlayerProfile | null>(null);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [errorState, setErrorState] = React.useState<{
    status?: number;
    message: string;
  } | null>(null);
  const [isEditOpen, setIsEditOpen] = React.useState(false);
  const [isTogglingVisibility, setIsTogglingVisibility] = React.useState(false);
  const [actionBannerError, setActionBannerError] = React.useState<string | null>(
    null
  );

  const isMockShowcase = Boolean(isShowcase || currentUser?.isMock);

  const loadProfile = React.useCallback(async () => {
    setIsLoading(true);
    setErrorState(null);
    setActionBannerError(null);

    if (isMockShowcase && currentUser) {
      const demoProfile = buildShowcaseProfileFallback(currentUser, state);
      setProfile(demoProfile);
      setIsLoading(false);
      return;
    }

    try {
      const data =
        mode === "self"
          ? await playerProfileService.getMyProfile()
          : await playerProfileService.getPublicProfile(identifier || "");

      setProfile(data);
      setErrorState(null);

      if (mode === "public" && data?.identity) {
        deepLinkService.updateHeadMetadata({
          title: `${data.identity.displayName}${
            data.identity.username ? ` (@${data.identity.username})` : ""
          } | BracTrac`,
          description:
            data.identity.bio ||
            `Competitor profile for ${data.identity.displayName} on BracTrac.`,
          canonicalUrl: data.identity.canonicalUrl,
          image: data.identity.avatar || undefined,
        });
      }
    } catch (err: any) {
      const status =
        err?.statusCode ||
        err?.status ||
        err?.response?.status ||
        (err?.rawError as any)?.response?.status;
      setProfile(null);
      setErrorState({
        status,
        message:
          status === 404
            ? "Player profile not found."
            : status === 401
              ? "Your session has expired. Sign in again to access your profile."
              : err?.message || "Unable to load player profile right now.",
      });
    } finally {
      setIsLoading(false);
    }
  }, [mode, identifier, isMockShowcase, currentUser, state]);

  React.useEffect(() => {
    if (mode === "public" && !identifier) {
      setIsLoading(false);
      setErrorState({ status: 404, message: "Player profile not found." });
      return;
    }
    loadProfile();
  }, [loadProfile, mode, identifier]);

  const isOwnProfile = React.useMemo(() => {
    if (mode === "self") return true;
    if (!currentUser || !profile?.identity) return false;
    return (
      currentUser.id === profile.identity.userId ||
      (Boolean(currentUser.playerProfileId) &&
        currentUser.playerProfileId === profile.identity.playerId) ||
      (Boolean(currentUser.username) &&
        Boolean(profile.identity.username) &&
        currentUser.username!.toLowerCase() ===
          profile.identity.username!.toLowerCase())
    );
  }, [mode, currentUser, profile]);

  const canManageHere = mode === "self" && !isMockShowcase;

  const handleSaveProfile = async (payload: UpdateMyPlayerProfilePayload) => {
    if (isMockShowcase) {
      throw new Error("Profile editing requires a signed-in BracTrac account.");
    }
    const updated = await playerProfileService.updateMyProfile(payload);
    setProfile(updated);
    onUserIdentitySynced?.({
      name: updated.identity.displayName,
      avatarUrl: updated.identity.avatar || "",
      bio: updated.identity.bio || "",
      country: updated.identity.country || "",
    });
  };

  const handleToggleVisibility = async (nextVisibility: ProfileVisibility) => {
    if (!canManageHere || !profile) return;
    setIsTogglingVisibility(true);
    setActionBannerError(null);
    try {
      const updated = await playerProfileService.updateMyProfile({
        visibility: nextVisibility,
      });
      setProfile(updated);
    } catch (err: any) {
      setActionBannerError(
        err?.message || "Failed to update profile visibility."
      );
    } finally {
      setIsTogglingVisibility(false);
    }
  };

  const handleRefreshConnections = async () => {
    if (!canManageHere) return;
    try {
      const latestConnections = await playerProfileService.getConnectedAccounts();
      setProfile((prev) =>
        prev ? { ...prev, connectedAccounts: latestConnections } : prev
      );
    } catch {
      await loadProfile();
    }
  };

  const containerClass = compactContainer
    ? "space-y-5 text-left"
    : "max-w-6xl mx-auto space-y-6 text-left";

  if (isLoading) {
    return (
      <div className={containerClass} data-testid="player-profile-loading">
        <div className="h-44 rounded-2xl border border-slate-800 bg-slate-900/80 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-6">
            <div className="h-56 rounded-2xl border border-slate-800 bg-slate-900/80 animate-pulse" />
            <div className="h-44 rounded-2xl border border-slate-800 bg-slate-900/80 animate-pulse" />
          </div>
          <div className="lg:col-span-5 space-y-6">
            <div className="h-40 rounded-2xl border border-slate-800 bg-slate-900/80 animate-pulse" />
            <div className="h-64 rounded-2xl border border-slate-800 bg-slate-900/80 animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (errorState || !profile) {
    const is401 = errorState?.status === 401;
    return (
      <div className={`${containerClass} py-10`}>
        <div className="max-w-lg mx-auto rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-400">
            {is401 ? (
              <ShieldAlert className="h-6 w-6" />
            ) : (
              <AlertCircle className="h-6 w-6" />
            )}
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-white">
              {is401
                ? "Sign In Required"
                : errorState?.status === 404
                  ? "Player Not Found"
                  : "Unable to Load Profile"}
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              {errorState?.message || "Player profile could not be loaded."}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {is401 && onRequireLogin ? (
              <button
                type="button"
                onClick={onRequireLogin}
                className="min-h-[40px] rounded-xl bg-orange-500 hover:bg-orange-400 px-4 py-2 text-xs font-bold text-slate-950 transition cursor-pointer"
              >
                Sign In
              </button>
            ) : (
              <button
                type="button"
                onClick={loadProfile}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-orange-500 hover:bg-orange-400 px-4 py-2 text-xs font-bold text-slate-950 transition cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            )}
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-200 transition cursor-pointer"
              >
                Go Back
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={containerClass} data-testid="unified-player-profile">
      {actionBannerError && (
        <div
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300"
          role="alert"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{actionBannerError}</span>
        </div>
      )}

      {isMockShowcase && mode === "self" && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          Showcase preview mode active. Sign in with a live account to edit profile fields or link external Discord, Steam, Twitch, and Google accounts.
        </div>
      )}

      <PlayerIdentityHeader
        identity={profile.identity}
        isOwnProfile={canManageHere}
        isPrivateRedacted={Boolean(profile.isPrivateRedacted)}
        isTogglingVisibility={isTogglingVisibility}
        onEditClick={canManageHere ? () => setIsEditOpen(true) : undefined}
        onToggleVisibility={canManageHere ? handleToggleVisibility : undefined}
        onOpenPublicView={
          mode === "self" && onOpenPublicProfile ? onOpenPublicProfile : undefined
        }
        onBack={onBack}
      />

      {profile.isPrivateRedacted ? (
        <section
          className="rounded-2xl border border-slate-800 bg-slate-900/80 p-8 text-center space-y-3"
          data-testid="private-profile-redacted"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-white">
              This Player Profile Is Private
            </h2>
            <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
              This competitor has restricted public visibility for their bio, location, connected accounts, teams, games played, and tournament history.
            </p>
          </div>
          {isOwnProfile && onOpenMyProfile && (
            <div className="pt-2">
              <button
                type="button"
                onClick={onOpenMyProfile}
                className="min-h-[40px] rounded-xl bg-orange-500 hover:bg-orange-400 px-4 py-2 text-xs font-bold text-slate-950 transition cursor-pointer"
              >
                Manage My Profile
              </button>
            </div>
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Primary Column: Tournament History & Teams */}
          <div className="lg:col-span-7 space-y-6 order-2 lg:order-1">
            <TournamentHistorySection
              history={profile.tournamentHistory}
              onSelectTournament={onSelectTournament}
            />

            <PlayerTeamsSection
              teams={profile.teams}
              onViewTeam={onViewTeam}
              onViewPlayer={onViewPlayer}
            />
          </div>

          {/* Secondary Column: Games Played (icons only) & Connected Accounts */}
          <div className="lg:col-span-5 space-y-6 order-1 lg:order-2">
            <GamesPlayedSection gamesPlayed={profile.gamesPlayed} />

            <ConnectedAccountsSection
              connectedAccounts={profile.connectedAccounts}
              isOwnProfile={canManageHere}
              readOnlyNotice={isMockShowcase}
              onRefreshConnections={handleRefreshConnections}
            />
          </div>
        </div>
      )}

      {canManageHere && (
        <PlayerProfileEditModal
          isOpen={isEditOpen}
          identity={profile.identity}
          onClose={() => setIsEditOpen(false)}
          onSave={handleSaveProfile}
        />
      )}
    </div>
  );
};
