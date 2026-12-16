import React from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Globe,
  Lock,
  MapPin,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { PlayerIdentityInfo, ProfileVisibility } from "../../types/playerProfile";

interface PlayerIdentityHeaderProps {
  identity: PlayerIdentityInfo;
  isOwnProfile: boolean;
  isPrivateRedacted?: boolean;
  isTogglingVisibility?: boolean;
  onEditClick?: () => void;
  onToggleVisibility?: (next: ProfileVisibility) => void;
  onOpenPublicView?: (slugOrId: string) => void;
  onBack?: () => void;
}

export const PlayerIdentityHeader: React.FC<PlayerIdentityHeaderProps> = ({
  identity,
  isOwnProfile,
  isPrivateRedacted = false,
  isTogglingVisibility = false,
  onEditClick,
  onToggleVisibility,
  onOpenPublicView,
  onBack,
}) => {
  const [avatarError, setAvatarError] = React.useState(false);
  const [copiedId, setCopiedId] = React.useState(false);
  const [copiedUrl, setCopiedUrl] = React.useState(false);

  React.useEffect(() => {
    setAvatarError(false);
  }, [identity.avatar]);

  const locationText = React.useMemo(() => {
    return [identity.city, identity.state, identity.country]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(", ");
  }, [identity.city, identity.state, identity.country]);

  const initials = React.useMemo(() => {
    const words = (identity.displayName || "P").trim().split(/\s+/);
    if (words.length >= 2) {
      return `${words[0][0] || ""}${words[1][0] || ""}`.toUpperCase();
    }
    return (identity.displayName || "P").slice(0, 2).toUpperCase();
  }, [identity.displayName]);

  const copyText = async (value: string, setter: (v: boolean) => void) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
      } else {
        const el = document.createElement("textarea");
        el.value = value;
        el.style.position = "fixed";
        el.style.opacity = "0";
        document.body.appendChild(el);
        el.focus();
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
      }
      setter(true);
      setTimeout(() => setter(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const formattedAccountStatus = identity.accountStatus
    ? identity.accountStatus.charAt(0).toUpperCase() +
      identity.accountStatus.slice(1).toLowerCase()
    : "Active";

  const showAvatarImg = Boolean(identity.avatar) && !avatarError;

  return (
    <section
      className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/95 p-5 sm:p-7 text-left"
      aria-labelledby="profile-display-name"
    >
      {/* Subtle architectural accent rule */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-orange-500/60 via-slate-700/40 to-transparent"
        aria-hidden="true"
      />

      {onBack && (
        <div className="mb-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-slate-700 hover:text-white transition cursor-pointer"
          >
            Back
          </button>
        </div>
      )}

      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
        {/* Left: Avatar & Core Identity */}
        <div className="flex flex-col sm:flex-row sm:items-start gap-5 min-w-0 flex-1">
          <div className="relative shrink-0">
            {showAvatarImg ? (
              <img
                src={identity.avatar!}
                alt={`${identity.displayName} avatar`}
                onError={() => setAvatarError(true)}
                className="h-20 w-20 sm:h-24 sm:w-24 rounded-2xl object-cover border border-slate-700/80 bg-slate-950"
              />
            ) : (
              <div className="h-20 w-20 sm:h-24 sm:w-24 rounded-2xl border border-slate-700/80 bg-slate-950 flex items-center justify-center text-2xl font-extrabold tracking-tight text-slate-200 select-none">
                {initials}
              </div>
            )}
            {identity.isVerified && (
              <span
                title="Verified Player"
                className="absolute -bottom-1.5 -right-1.5 inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-900 bg-emerald-500 text-slate-950 shadow-sm"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1
                id="profile-display-name"
                className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white truncate"
              >
                {identity.displayName}
              </h1>
              {identity.isVerified && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Verified
                </span>
              )}
            </div>

            {/* Secondary Identity Row: @username · Player ID · Status · Visibility */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-slate-400 font-mono">
              {identity.username ? (
                <span className="text-orange-400 font-semibold">
                  @{identity.username}
                </span>
              ) : (
                <span className="text-slate-500">Unclaimed handle</span>
              )}

              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>

              <button
                type="button"
                onClick={() => copyText(identity.playerId, setCopiedId)}
                className="inline-flex items-center gap-1.5 text-slate-400 hover:text-slate-200 transition cursor-pointer"
                title="Copy Player ID"
              >
                <span>ID: {identity.playerId.slice(0, 10)}</span>
                {copiedId ? (
                  <Check className="h-3 w-3 text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3 text-slate-500" />
                )}
              </button>

              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>

              <span
                className={
                  identity.accountStatus?.toUpperCase() === "ACTIVE"
                    ? "text-emerald-400 font-semibold"
                    : "text-amber-400 font-semibold"
                }
              >
                {formattedAccountStatus}
              </span>

              {isOwnProfile && typeof identity.isEmailVerified === "boolean" && (
                <>
                  <span className="text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    <UserCheck className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    {identity.isEmailVerified ? "Email Verified" : "Email Pending"}
                  </span>
                </>
              )}

              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>

              <span className="inline-flex items-center gap-1 text-slate-300">
                {identity.visibility === "PRIVATE" ? (
                  <>
                    <Lock className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                    Private
                  </>
                ) : (
                  <>
                    <Globe className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    Public
                  </>
                )}
              </span>
            </div>

            {/* Bio & Location */}
            {!isPrivateRedacted && (
              <div className="space-y-2 pt-1">
                {identity.bio ? (
                  <p className="text-sm text-slate-300 leading-relaxed max-w-2xl whitespace-pre-line">
                    {identity.bio}
                  </p>
                ) : isOwnProfile ? (
                  <p className="text-xs text-slate-500">
                    No bio added yet. Edit your profile to introduce yourself to teammates and organizers.
                  </p>
                ) : null}

                {(locationText || identity.preferredPlatforms.length > 0) && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 pt-0.5">
                    {locationText && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        <span>{locationText}</span>
                      </span>
                    )}
                    {locationText && identity.preferredPlatforms.length > 0 && (
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                    )}
                    {identity.preferredPlatforms.length > 0 && (
                      <span className="text-slate-400">
                        Platforms:{" "}
                        <span className="text-slate-200 font-medium">
                          {identity.preferredPlatforms.join(", ")}
                        </span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Canonical Shareable Profile URL Bar */}
            <div className="pt-2 flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-1.5 max-w-full min-w-0">
                <span className="text-[11px] font-mono text-slate-400 truncate max-w-[230px] sm:max-w-[340px]">
                  {identity.canonicalUrl}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(identity.shareUrl || identity.canonicalUrl, setCopiedUrl)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-400 hover:text-orange-300 shrink-0 cursor-pointer"
                  id="btn-copy-player-share-url"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span className="text-emerald-400">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy link</span>
                    </>
                  )}
                </button>
              </div>

              {isOwnProfile && onOpenPublicView && (
                <button
                  type="button"
                  onClick={() => onOpenPublicView(identity.slug || identity.username || identity.playerId)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-slate-700 hover:text-white transition cursor-pointer"
                  id="btn-open-public-player-view"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  Public View
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right: Own Profile Controls */}
        {isOwnProfile && (
          <div className="flex flex-wrap sm:flex-nowrap lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0">
            {onEditClick && (
              <button
                type="button"
                onClick={onEditClick}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-orange-500 hover:bg-orange-400 px-4 py-2 text-xs font-bold text-slate-950 transition cursor-pointer"
                id="btn-edit-player-profile"
              >
                <Edit3 className="h-4 w-4" aria-hidden="true" />
                Edit Profile
              </button>
            )}

            {onToggleVisibility && (
              <div
                className="inline-flex rounded-xl border border-slate-800 bg-slate-950 p-1"
                role="group"
                aria-label="Profile privacy visibility"
              >
                <button
                  type="button"
                  disabled={isTogglingVisibility}
                  onClick={() => {
                    if (identity.visibility !== "PUBLIC") {
                      onToggleVisibility("PUBLIC");
                    }
                  }}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                    identity.visibility === "PUBLIC"
                      ? "bg-slate-800 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                  id="btn-visibility-public"
                >
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  Public
                </button>
                <button
                  type="button"
                  disabled={isTogglingVisibility}
                  onClick={() => {
                    if (identity.visibility !== "PRIVATE") {
                      onToggleVisibility("PRIVATE");
                    }
                  }}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                    identity.visibility === "PRIVATE"
                      ? "bg-amber-500/20 text-amber-300"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                  id="btn-visibility-private"
                >
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  Private
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
