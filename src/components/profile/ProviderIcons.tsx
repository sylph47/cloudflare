import React from "react";
import { OAuthProviderKey } from "../../types/playerProfile";

export interface ProviderUiConfig {
  key: OAuthProviderKey;
  label: string;
  description: string;
  accentBg: string;
  accentBorder: string;
  accentText: string;
}

export const OAUTH_PROVIDER_CONFIG: Record<OAuthProviderKey, ProviderUiConfig> = {
  DISCORD: {
    key: "DISCORD",
    label: "Discord",
    description: "Verified Discord identity",
    accentBg: "bg-[#5865F2]/12",
    accentBorder: "border-[#5865F2]/30",
    accentText: "text-[#8ea1ff]",
  },
  STEAM: {
    key: "STEAM",
    label: "Steam",
    description: "Verified Steam OpenID",
    accentBg: "bg-sky-500/12",
    accentBorder: "border-sky-500/30",
    accentText: "text-sky-300",
  },
  TWITCH: {
    key: "TWITCH",
    label: "Twitch",
    description: "Verified Twitch channel",
    accentBg: "bg-[#9146FF]/12",
    accentBorder: "border-[#9146FF]/30",
    accentText: "text-[#b886ff]",
  },
  GOOGLE: {
    key: "GOOGLE",
    label: "Google",
    description: "Verified Google account",
    accentBg: "bg-slate-800/80",
    accentBorder: "border-slate-700",
    accentText: "text-slate-100",
  },
};

export const ProviderLogo: React.FC<{
  provider: OAuthProviderKey | string;
  className?: string;
}> = ({ provider, className = "h-5 w-5" }) => {
  const key = String(provider || "").toUpperCase();

  if (key === "DISCORD") {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
        <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
      </svg>
    );
  }

  if (key === "STEAM") {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
        <path d="M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658a3.387 3.387 0 0 1 1.912-.59c.064 0 .127.003.19.008l2.861-4.142V8.91a4.528 4.528 0 0 1 4.524-4.524c2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396a3.406 3.406 0 0 1-3.329-2.707L.453 15.24C1.832 20.289 6.469 24 11.979 24c6.627 0 12-5.373 12-12s-5.373-12-12-12zM7.54 18.21l-1.473-.61a2.54 2.54 0 0 0 4.87-.79c0-1.404-1.139-2.54-2.544-2.54a2.515 2.515 0 0 0-.77.12l1.523.63a1.869 1.869 0 0 1-1.606 3.19zm8.4-5.736c1.662 0 3.014-1.351 3.014-3.014 0-1.662-1.352-3.015-3.014-3.015-1.663 0-3.015 1.353-3.015 3.015 0 1.663 1.352 3.014 3.015 3.014zm0-4.906a1.894 1.894 0 1 1 0 3.788 1.894 1.894 0 0 1 0-3.788z" />
      </svg>
    );
  }

  if (key === "TWITCH") {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
        <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0 1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 5.04c1.66 0 3.15.57 4.32 1.69l3.24-3.24C17.6 1.66 15.05.5 12 .5 7.48.5 3.57 3.09 1.66 6.86l3.77 2.93C6.32 7.05 8.93 5.04 12 5.04z"
      />
      <path
        fill="#4285F4"
        d="M23.5 12.27c0-.85-.08-1.67-.22-2.46H12v4.65h6.45c-.28 1.5-1.12 2.77-2.38 3.62l3.69 2.86c2.16-1.99 3.74-4.92 3.74-8.67z"
      />
      <path
        fill="#FBBC05"
        d="M5.43 14.21a6.94 6.94 0 0 1 0-4.42L1.66 6.86a11.5 11.5 0 0 0 0 10.28l3.77-2.93z"
      />
      <path
        fill="#34A853"
        d="M12 23.5c3.05 0 5.61-1.01 7.48-2.74l-3.69-2.86c-1.01.68-2.3 1.08-3.79 1.08-3.07 0-5.68-2.01-6.57-4.77l-3.77 2.93C3.57 20.91 7.48 23.5 12 23.5z"
      />
    </svg>
  );
};
