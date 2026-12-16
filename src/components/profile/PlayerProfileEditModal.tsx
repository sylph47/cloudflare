import React from "react";
import { AlertCircle, CheckCircle2, Globe, Loader2, Lock, Upload, X } from "lucide-react";
import {
  PlayerIdentityInfo,
  ProfileVisibility,
  UpdateMyPlayerProfilePayload,
} from "../../types/playerProfile";
import { uploadService } from "../../services/api/upload.service";

interface PlayerProfileEditModalProps {
  isOpen: boolean;
  identity: PlayerIdentityInfo;
  onClose: () => void;
  onSave: (payload: UpdateMyPlayerProfilePayload) => Promise<void>;
}

const PLATFORM_OPTIONS = ["PC", "Console", "Mobile", "Board / Tabletop"] as const;

export const PlayerProfileEditModal: React.FC<PlayerProfileEditModalProps> = ({
  isOpen,
  identity,
  onClose,
  onSave,
}) => {
  const [displayName, setDisplayName] = React.useState(identity.displayName || "");
  const [avatar, setAvatar] = React.useState(identity.avatar || "");
  const [bio, setBio] = React.useState(identity.bio || "");
  const [city, setCity] = React.useState(identity.city || "");
  const [stateVal, setStateVal] = React.useState(identity.state || "");
  const [country, setCountry] = React.useState(identity.country || "");
  const [visibility, setVisibility] = React.useState<ProfileVisibility>(
    identity.visibility === "PRIVATE" ? "PRIVATE" : "PUBLIC"
  );
  const [preferredPlatforms, setPreferredPlatforms] = React.useState<string[]>(
    Array.isArray(identity.preferredPlatforms) ? identity.preferredPlatforms : []
  );

  const [isSaving, setIsSaving] = React.useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!isOpen) return;
    setDisplayName(identity.displayName || "");
    setAvatar(identity.avatar || "");
    setBio(identity.bio || "");
    setCity(identity.city || "");
    setStateVal(identity.state || "");
    setCountry(identity.country || "");
    setVisibility(identity.visibility === "PRIVATE" ? "PRIVATE" : "PUBLIC");
    setPreferredPlatforms(
      Array.isArray(identity.preferredPlatforms) ? identity.preferredPlatforms : []
    );
    setErrorMsg(null);
    setUploadNotice(null);
  }, [isOpen, identity]);

  React.useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSaving) onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen) return null;

  const togglePlatform = (platform: string) => {
    setPreferredPlatforms((prev) =>
      prev.includes(platform)
        ? prev.filter((item) => item !== platform)
        : [...prev, platform]
    );
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedMimes = new Set([
      "image/png",
      "image/jpeg",
      "image/jpg",
      "image/webp",
      "image/gif",
    ]);
    if (file.type && !allowedMimes.has(file.type.toLowerCase())) {
      setErrorMsg("Unsupported image format. Please upload a PNG, JPEG, WEBP, or GIF image.");
      setUploadNotice(null);
      e.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg("Avatar image must be smaller than 5 MB.");
      setUploadNotice(null);
      e.target.value = "";
      return;
    }

    setIsUploadingAvatar(true);
    setErrorMsg(null);
    setUploadNotice(null);
    try {
      const uploadedUrl = await uploadService.uploadUserAvatar(
        identity.userId || identity.playerId,
        file,
        { allowLocalFallback: false }
      );
      setAvatar(uploadedUrl);
      setUploadNotice("Avatar image uploaded. Click Save Changes to apply it to your profile.");
    } catch (err: any) {
      const status = err?.statusCode || err?.status || err?.response?.status;
      setErrorMsg(
        status === 404
          ? "Direct image upload is not enabled on the server yet. Paste a hosted https:// image URL instead."
          : status === 503
            ? err?.message || "Avatar upload storage is not configured on the server yet."
            : status === 413
              ? "Avatar image exceeds the 5 MB upload limit."
              : err?.message || "Failed to upload avatar image."
      );
    } finally {
      setIsUploadingAvatar(false);
      e.target.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = displayName.trim();
    const trimmedAvatar = avatar.trim();
    if (!trimmedName) {
      setErrorMsg("Display name is required.");
      return;
    }
    if (trimmedName.length < 2 || trimmedName.length > 60) {
      setErrorMsg("Display name must be between 2 and 60 characters.");
      return;
    }
    if (trimmedAvatar) {
      if (trimmedAvatar.toLowerCase().startsWith("data:")) {
        setErrorMsg("Please enter a hosted https:// image URL (inline data URLs are not supported).");
        return;
      }
      try {
        const parsedAvatar = new URL(trimmedAvatar);
        if (parsedAvatar.protocol !== "https:" && parsedAvatar.protocol !== "http:") {
          setErrorMsg("Avatar URL must start with https:// or http://.");
          return;
        }
      } catch {
        setErrorMsg("Please enter a valid avatar URL starting with https:// or http://.");
        return;
      }
    }
    if (bio.trim().length > 500) {
      setErrorMsg("Bio must be 500 characters or fewer.");
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    try {
      await onSave({
        displayName: trimmedName,
        avatar: trimmedAvatar,
        bio: bio.trim(),
        city: city.trim(),
        state: stateVal.trim(),
        country: country.trim(),
        preferredPlatforms,
        visibility,
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(
        err?.message || "Could not save profile changes. Please try again."
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-player-profile-title"
        className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden text-left"
      >
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/60 px-6 py-4">
          <div>
            <h2
              id="edit-player-profile-title"
              className="text-base font-bold text-white"
            >
              Edit Player Profile
            </h2>
            <p className="text-xs text-slate-400">
              Games played and tournament records sync automatically from matches.
            </p>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-400 hover:text-white transition cursor-pointer"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300" role="alert">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {uploadNotice && (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300" role="status">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
              <span>{uploadNotice}</span>
            </div>
          )}

          {/* Avatar + Display Name */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="edit-profile-display-name"
                className="block text-xs font-semibold text-slate-300"
              >
                Display Name
              </label>
              <input
                id="edit-profile-display-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={60}
                required
                className="w-full min-h-[42px] rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-orange-500 focus:outline-none"
                placeholder="Your competitor name"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="edit-profile-avatar-url"
                className="block text-xs font-semibold text-slate-300"
              >
                Avatar Image
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="edit-profile-avatar-url"
                  type="text"
                  value={avatar}
                  onChange={(e) => {
                    setAvatar(e.target.value);
                    setUploadNotice(null);
                  }}
                  className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-orange-500 focus:outline-none"
                  placeholder="https://..."
                />
                <label className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 cursor-pointer transition">
                  {isUploadingAvatar ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  <span>Upload</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleAvatarUpload}
                    disabled={isUploadingAvatar}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Bio */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="edit-profile-bio"
                className="block text-xs font-semibold text-slate-300"
              >
                Bio
              </label>
              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                {bio.length}/500
              </span>
            </div>
            <textarea
              id="edit-profile-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={3}
              maxLength={500}
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-orange-500 focus:outline-none"
              placeholder="Share your competitive background, roles, or schedule..."
            />
          </div>

          {/* Location */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="edit-profile-city"
                className="block text-xs font-semibold text-slate-300"
              >
                City
              </label>
              <input
                id="edit-profile-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-orange-500 focus:outline-none"
                placeholder="City"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="edit-profile-state"
                className="block text-xs font-semibold text-slate-300"
              >
                State / Region
              </label>
              <input
                id="edit-profile-state"
                type="text"
                value={stateVal}
                onChange={(e) => setStateVal(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-orange-500 focus:outline-none"
                placeholder="State or region"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="edit-profile-country"
                className="block text-xs font-semibold text-slate-300"
              >
                Country
              </label>
              <input
                id="edit-profile-country"
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-orange-500 focus:outline-none"
                placeholder="Country"
              />
            </div>
          </div>

          {/* Preferred Platforms */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-300">
              Preferred Platforms
            </span>
            <div className="flex flex-wrap gap-2">
              {PLATFORM_OPTIONS.map((platform) => {
                const selected = preferredPlatforms.includes(platform);
                return (
                  <button
                    key={platform}
                    type="button"
                    onClick={() => togglePlatform(platform)}
                    className={`min-h-[38px] rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      selected
                        ? "border-orange-500/60 bg-orange-500/15 text-orange-300"
                        : "border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                    }`}
                  >
                    {platform}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Profile Visibility */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-300">
              Profile Visibility
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setVisibility("PUBLIC")}
                className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition cursor-pointer ${
                  visibility === "PUBLIC"
                    ? "border-orange-500/60 bg-orange-500/10"
                    : "border-slate-800 bg-slate-950 hover:border-slate-700"
                }`}
              >
                <Globe
                  className={`h-4 w-4 mt-0.5 shrink-0 ${
                    visibility === "PUBLIC" ? "text-orange-400" : "text-slate-500"
                  }`}
                />
                <div>
                  <span className="block text-xs font-bold text-white">Public</span>
                  <span className="block text-[11px] text-slate-400 mt-0.5">
                    Shareable link displays full identity, teams, and match history.
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setVisibility("PRIVATE")}
                className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition cursor-pointer ${
                  visibility === "PRIVATE"
                    ? "border-amber-500/60 bg-amber-500/10"
                    : "border-slate-800 bg-slate-950 hover:border-slate-700"
                }`}
              >
                <Lock
                  className={`h-4 w-4 mt-0.5 shrink-0 ${
                    visibility === "PRIVATE" ? "text-amber-400" : "text-slate-500"
                  }`}
                />
                <div>
                  <span className="block text-xs font-bold text-white">Private</span>
                  <span className="block text-[11px] text-slate-400 mt-0.5">
                    Hides bio, location, connections, teams, games, and history from public visitors.
                  </span>
                </div>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-800 pt-4">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="min-h-[42px] rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-4 py-2 text-xs font-bold text-slate-200 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || isUploadingAvatar}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-60 px-5 py-2 text-xs font-bold text-slate-950 transition cursor-pointer"
              id="btn-save-player-profile"
            >
              {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{isSaving ? "Saving..." : "Save Changes"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
