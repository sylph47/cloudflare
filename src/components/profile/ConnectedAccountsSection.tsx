import React from "react";
import {
  AlertCircle,
  CheckCircle2,
  Link2,
  Loader2,
  Unlink,
} from "lucide-react";
import {
  ConnectedAccountEntry,
  ConnectedAccountsState,
  OAuthProviderKey,
} from "../../types/playerProfile";
import { OAUTH_PROVIDER_CONFIG, ProviderLogo } from "./ProviderIcons";
import {
  OAUTH_PROVIDERS,
  openOAuthLinkPopup,
  playerProfileService,
  preOpenOAuthPopupWindow,
} from "../../services/api/playerProfile.service";

interface ConnectedAccountsSectionProps {
  connectedAccounts: ConnectedAccountsState;
  isOwnProfile: boolean;
  isLoading?: boolean;
  readOnlyNotice?: boolean;
  onRefreshConnections?: () => Promise<void>;
}

export const ConnectedAccountsSection: React.FC<ConnectedAccountsSectionProps> = ({
  connectedAccounts,
  isOwnProfile,
  isLoading = false,
  readOnlyNotice = false,
  onRefreshConnections,
}) => {
  const [linkingProvider, setLinkingProvider] =
    React.useState<OAuthProviderKey | null>(null);
  const [unlinkingProvider, setUnlinkingProvider] =
    React.useState<OAuthProviderKey | null>(null);
  const [confirmUnlinkProvider, setConfirmUnlinkProvider] =
    React.useState<OAuthProviderKey | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [actionErrorMeta, setActionErrorMeta] = React.useState<{
    errorCode?: string;
    retryAfterSeconds?: number | null;
  } | null>(null);
  const [actionSuccess, setActionSuccess] = React.useState<string | null>(null);

  const activePopupDisposeRef = React.useRef<
    ((options?: { closePopup?: boolean }) => void) | null
  >(null);
  const activeAttemptIdRef = React.useRef<number>(0);

  React.useEffect(() => {
    return () => {
      activeAttemptIdRef.current += 1;
      activePopupDisposeRef.current?.({ closePopup: true });
      activePopupDisposeRef.current = null;
    };
  }, []);

  const getEntry = (provider: OAuthProviderKey): ConnectedAccountEntry => {
    const fromMap = connectedAccounts.providers?.[provider];
    if (fromMap) return fromMap;
    const fromLinked = connectedAccounts.linked?.find(
      (item) => String(item.provider).toUpperCase() === provider
    );
    if (fromLinked) return fromLinked;
    return {
      provider,
      connected: false,
      externalUserId: null,
      username: null,
      displayName: null,
      avatarUrl: null,
      verifiedAt: null,
      configured: true,
    };
  };

  const handleLinkClick = async (provider: OAuthProviderKey) => {
    if (!isOwnProfile || readOnlyNotice) return;
    activeAttemptIdRef.current += 1;
    const attemptId = activeAttemptIdRef.current;
    activePopupDisposeRef.current?.({ closePopup: true });
    activePopupDisposeRef.current = null;

    setActionError(null);
    setActionErrorMeta(null);
    setActionSuccess(null);
    setConfirmUnlinkProvider(null);

    // Open popup synchronously within user click gesture to prevent async popup blocking
    const preOpenedPopup = preOpenOAuthPopupWindow(provider);
    if (!preOpenedPopup || preOpenedPopup.closed) {
      setLinkingProvider(null);
      setActionError(
        "Your browser blocked the authentication popup. Allow popups for this site and try again."
      );
      return;
    }

    setLinkingProvider(provider);
    activePopupDisposeRef.current = () => {
      try {
        if (!preOpenedPopup.closed) preOpenedPopup.close();
      } catch {
        // Ignore
      }
    };

    try {
      const initRes = await playerProfileService.initiateConnection(provider);
      if (attemptId !== activeAttemptIdRef.current) {
        try {
          if (!preOpenedPopup.closed) preOpenedPopup.close();
        } catch {}
        return;
      }

      const launchUrl = initRes?.launchUrl || initRes?.authorizationUrl;
      if (!launchUrl) {
        try {
          if (!preOpenedPopup.closed) preOpenedPopup.close();
        } catch {}
        activePopupDisposeRef.current = null;
        setLinkingProvider(null);
        setActionError("Server did not return an authorization launch URL.");
        return;
      }

      const { dispose } = openOAuthLinkPopup({
        provider,
        launchUrl,
        existingPopup: preOpenedPopup,
        onSuccess: async () => {
          activePopupDisposeRef.current = null;
          setLinkingProvider(null);
          setActionError(null);
          setActionErrorMeta(null);
          setActionSuccess(
            `${OAUTH_PROVIDER_CONFIG[provider].label} account linked and verified.`
          );
          await onRefreshConnections?.();
        },
        onError: (message, errorCode, retryAfterSeconds) => {
          activePopupDisposeRef.current = null;
          setLinkingProvider(null);
          setActionError(message);
          setActionErrorMeta({
            errorCode,
            retryAfterSeconds: retryAfterSeconds ?? null,
          });
        },
        onCancel: () => {
          activePopupDisposeRef.current = null;
          setLinkingProvider(null);
        },
      });
      activePopupDisposeRef.current = dispose;
    } catch (err: any) {
      try {
        if (!preOpenedPopup.closed) preOpenedPopup.close();
      } catch {}
      activePopupDisposeRef.current = null;
      if (attemptId !== activeAttemptIdRef.current) return;

      setLinkingProvider(null);
      const status = err?.statusCode || err?.response?.status;
      if (status === 503) {
        setActionError(
          `${OAUTH_PROVIDER_CONFIG[provider].label} OAuth is not configured on this server yet.`
        );
        setActionErrorMeta({ errorCode: "unconfigured" });
      } else if (status === 429) {
        setActionError(
          err?.message ||
            `${OAUTH_PROVIDER_CONFIG[provider].label} is temporarily rate-limiting authentication requests. Please wait a minute and try again.`
        );
        setActionErrorMeta({ errorCode: "rate_limited" });
      } else {
        setActionError(
          err?.message ||
            `Failed to initiate ${OAUTH_PROVIDER_CONFIG[provider].label} linking.`
        );
        setActionErrorMeta(null);
      }
    }
  };

  const handleConfirmUnlink = async (provider: OAuthProviderKey) => {
    if (!isOwnProfile || readOnlyNotice) return;
    setActionError(null);
    setActionErrorMeta(null);
    setActionSuccess(null);
    setUnlinkingProvider(provider);

    try {
      await playerProfileService.unlinkConnection(provider);
      setConfirmUnlinkProvider(null);
      setActionSuccess(
        `${OAUTH_PROVIDER_CONFIG[provider].label} account unlinked.`
      );
      await onRefreshConnections?.();
    } catch (err: any) {
      setActionError(
        err?.message ||
          `Failed to unlink ${OAUTH_PROVIDER_CONFIG[provider].label}.`
      );
    } finally {
      setUnlinkingProvider(null);
    }
  };

  // On public profiles, show only linked accounts
  const visibleProviders = isOwnProfile
    ? OAUTH_PROVIDERS
    : OAUTH_PROVIDERS.filter((p) => getEntry(p).connected);

  return (
    <section
      className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6 space-y-4 text-left"
      aria-labelledby="section-connected-accounts"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3.5">
        <div>
          <h2
            id="section-connected-accounts"
            className="text-sm font-bold text-white tracking-tight"
          >
            Connected Accounts
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {isOwnProfile
              ? "Verify your Discord, Steam, Twitch, and Google accounts through official OAuth."
              : "Verified gaming and social accounts linked to this profile."}
          </p>
        </div>
        {linkingProvider && (
          <button
            type="button"
            onClick={() => {
              activeAttemptIdRef.current += 1;
              activePopupDisposeRef.current?.({ closePopup: true });
              activePopupDisposeRef.current = null;
              setLinkingProvider(null);
            }}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin text-orange-400" />
            <span>Waiting for {OAUTH_PROVIDER_CONFIG[linkingProvider].label} · Cancel</span>
          </button>
        )}
      </div>

      {actionError && (
        <div
          className={
            actionErrorMeta?.errorCode === "rate_limited"
              ? "flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200"
              : "flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300"
          }
          role="alert"
          data-error-code={actionErrorMeta?.errorCode || "error"}
        >
          <AlertCircle
            className={
              actionErrorMeta?.errorCode === "rate_limited"
                ? "h-4 w-4 shrink-0 mt-0.5 text-amber-400"
                : "h-4 w-4 shrink-0 mt-0.5 text-rose-400"
            }
          />
          <div className="space-y-0.5">
            {actionErrorMeta?.errorCode === "rate_limited" && (
              <p className="font-semibold text-amber-300">
                Temporary Provider Rate Limit
                {typeof actionErrorMeta.retryAfterSeconds === "number" &&
                actionErrorMeta.retryAfterSeconds > 0
                  ? ` · Wait ~${actionErrorMeta.retryAfterSeconds}s`
                  : ""}
              </p>
            )}
            <span>{actionError}</span>
          </div>
        </div>
      )}

      {actionSuccess && (
        <div
          className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300"
          role="status"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-20 rounded-xl border border-slate-800 bg-slate-950/60 animate-pulse"
            />
          ))}
        </div>
      ) : visibleProviders.length === 0 ? (
        <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 px-4 py-6 text-center text-xs text-slate-400">
          No external accounts linked on this public profile.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {visibleProviders.map((providerKey) => {
            const config = OAUTH_PROVIDER_CONFIG[providerKey];
            const entry = getEntry(providerKey);
            const isConnected = entry.connected;
            const isConfigured = entry.configured !== false;
            const isLinkingThis = linkingProvider === providerKey;
            const isUnlinkingThis = unlinkingProvider === providerKey;
            const isConfirming = confirmUnlinkProvider === providerKey;
            const handleDisplay =
              entry.displayName && entry.username && entry.displayName !== entry.username
                ? `${entry.displayName} (@${entry.username})`
                : entry.username || entry.displayName || "Verified Account";

            return (
              <div
                key={providerKey}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3.5"
                data-provider={providerKey}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${config.accentBg} ${config.accentBorder} ${config.accentText}`}
                  >
                    <ProviderLogo provider={providerKey} className="h-5 w-5" />
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-100">
                        {config.label}
                      </span>
                      {isConnected ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Connected
                        </span>
                      ) : !isConfigured ? (
                        <span className="text-[11px] font-medium text-slate-500">
                          Unavailable
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-500">
                          Not connected
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {isConnected
                        ? handleDisplay
                        : !isConfigured
                          ? "Provider OAuth unavailable on server"
                          : config.description}
                    </p>
                  </div>
                </div>

                {isOwnProfile && !readOnlyNotice && (
                  <div className="shrink-0">
                    {isConnected ? (
                      isConfirming ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isUnlinkingThis}
                            onClick={() => handleConfirmUnlink(providerKey)}
                            className="min-h-[36px] rounded-lg bg-rose-600 hover:bg-rose-500 px-2.5 py-1 text-xs font-bold text-white transition cursor-pointer disabled:opacity-60"
                          >
                            {isUnlinkingThis ? "..." : "Confirm"}
                          </button>
                          <button
                            type="button"
                            disabled={isUnlinkingThis}
                            onClick={() => setConfirmUnlinkProvider(null)}
                            className="min-h-[36px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:text-white transition cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmUnlinkProvider(providerKey)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 hover:border-rose-500/40 hover:text-rose-300 px-3 py-1.5 text-xs font-semibold text-slate-300 transition cursor-pointer"
                          id={`btn-unlink-${providerKey.toLowerCase()}`}
                        >
                          <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Unlink</span>
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        disabled={!isConfigured || Boolean(linkingProvider)}
                        onClick={() => handleLinkClick(providerKey)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:border-orange-500/60 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition cursor-pointer"
                        id={`btn-link-${providerKey.toLowerCase()}`}
                      >
                        {isLinkingThis ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-orange-400" />
                        ) : (
                          <Link2 className="h-3.5 w-3.5 text-orange-400" aria-hidden="true" />
                        )}
                        <span>{isLinkingThis ? "Linking..." : "Connect"}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
