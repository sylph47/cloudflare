import React from "react";
import {
  Award,
  Car,
  CircleDot,
  Club,
  Compass,
  Crosshair,
  Crown,
  Dice5,
  Disc,
  Flame,
  Gamepad2,
  Grid2x2,
  Shield,
  Spade,
  Sparkles,
  Swords,
  Target,
  Trophy,
  Zap,
} from "lucide-react";

interface GameVisualSpec {
  accentClass: string;
  renderMark: (sizeClass: string) => React.ReactNode;
}

const renderCustomSvg = (
  sizeClass: string,
  paths: React.ReactNode
): React.ReactNode => (
  <svg
    viewBox="0 0 24 24"
    className={sizeClass}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {paths}
  </svg>
);

const GAME_VISUAL_MAP: Record<string, GameVisualSpec> = {
  valorant: {
    accentClass: "text-rose-400 bg-rose-500/12 border-rose-500/30",
    renderMark: (s) => (
      <svg viewBox="0 0 24 24" className={s} fill="currentColor" aria-hidden="true">
        <path d="M3 5.5v7.1l6.4 7.9h4.1L3 5.5zm18 0-6.9 8.6h4.2L21 10.6V5.5z" />
      </svg>
    ),
  },
  cs2: {
    accentClass: "text-amber-400 bg-amber-500/12 border-amber-500/30",
    renderMark: (s) => <Crosshair className={s} aria-hidden="true" />,
  },
  lol: {
    accentClass: "text-sky-400 bg-sky-500/12 border-sky-500/30",
    renderMark: (s) => <Crown className={s} aria-hidden="true" />,
  },
  dota2: {
    accentClass: "text-red-400 bg-red-500/12 border-red-500/30",
    renderMark: (s) =>
      renderCustomSvg(
        s,
        <>
          <rect x="4" y="4" width="16" height="16" rx="2" />
          <path d="M7.5 16.5 16.5 7.5M7.5 7.5h2M14.5 16.5h2" />
        </>
      ),
  },
  r6s: {
    accentClass: "text-slate-200 bg-slate-700/35 border-slate-500/35",
    renderMark: (s) => <Shield className={s} aria-hidden="true" />,
  },
  overwatch2: {
    accentClass: "text-orange-400 bg-orange-500/12 border-orange-500/30",
    renderMark: (s) =>
      renderCustomSvg(
        s,
        <>
          <circle cx="12" cy="12" r="8" />
          <path d="M6.8 14.5 12 8l5.2 6.5" />
        </>
      ),
  },
  rocketleague: {
    accentClass: "text-blue-400 bg-blue-500/12 border-blue-500/30",
    renderMark: (s) => <Car className={s} aria-hidden="true" />,
  },
  fortnite: {
    accentClass: "text-indigo-300 bg-indigo-500/12 border-indigo-500/30",
    renderMark: (s) => <Zap className={s} aria-hidden="true" />,
  },
  apexlegends: {
    accentClass: "text-rose-400 bg-rose-500/12 border-rose-500/30",
    renderMark: (s) =>
      renderCustomSvg(
        s,
        <>
          <path d="M12 3.5 3.5 19.5h4.3L12 11.2l4.2 8.3h4.3L12 3.5z" />
        </>
      ),
  },
  pubgpc: {
    accentClass: "text-yellow-400 bg-yellow-500/12 border-yellow-500/30",
    renderMark: (s) => <Target className={s} aria-hidden="true" />,
  },
  pubgmobile: {
    accentClass: "text-yellow-400 bg-yellow-500/12 border-yellow-500/30",
    renderMark: (s) => <Target className={s} aria-hidden="true" />,
  },
  bgmi: {
    accentClass: "text-amber-400 bg-amber-500/12 border-amber-500/30",
    renderMark: (s) => <Target className={s} aria-hidden="true" />,
  },
  freefire: {
    accentClass: "text-orange-400 bg-orange-500/12 border-orange-500/30",
    renderMark: (s) => <Flame className={s} aria-hidden="true" />,
  },
  freefiremax: {
    accentClass: "text-orange-400 bg-orange-500/12 border-orange-500/30",
    renderMark: (s) => <Flame className={s} aria-hidden="true" />,
  },
  cod: {
    accentClass: "text-emerald-400 bg-emerald-500/12 border-emerald-500/30",
    renderMark: (s) => <Crosshair className={s} aria-hidden="true" />,
  },
  codmobile: {
    accentClass: "text-emerald-400 bg-emerald-500/12 border-emerald-500/30",
    renderMark: (s) => <Crosshair className={s} aria-hidden="true" />,
  },
  codmobile_br: {
    accentClass: "text-emerald-400 bg-emerald-500/12 border-emerald-500/30",
    renderMark: (s) => <Crosshair className={s} aria-hidden="true" />,
  },
  codmobile_mp: {
    accentClass: "text-emerald-400 bg-emerald-500/12 border-emerald-500/30",
    renderMark: (s) => <Crosshair className={s} aria-hidden="true" />,
  },
  codwarzone: {
    accentClass: "text-emerald-400 bg-emerald-500/12 border-emerald-500/30",
    renderMark: (s) => <Crosshair className={s} aria-hidden="true" />,
  },
  mobilelegends: {
    accentClass: "text-cyan-400 bg-cyan-500/12 border-cyan-500/30",
    renderMark: (s) => <Swords className={s} aria-hidden="true" />,
  },
  honorofkings: {
    accentClass: "text-amber-300 bg-amber-500/12 border-amber-500/30",
    renderMark: (s) => <Crown className={s} aria-hidden="true" />,
  },
  arenaofvalor: {
    accentClass: "text-sky-400 bg-sky-500/12 border-sky-500/30",
    renderMark: (s) => <Swords className={s} aria-hidden="true" />,
  },
  clashroyale: {
    accentClass: "text-blue-400 bg-blue-500/12 border-blue-500/30",
    renderMark: (s) => <Crown className={s} aria-hidden="true" />,
  },
  clashofclans: {
    accentClass: "text-amber-400 bg-amber-500/12 border-amber-500/30",
    renderMark: (s) => <Shield className={s} aria-hidden="true" />,
  },
  brawlstars: {
    accentClass: "text-yellow-400 bg-yellow-500/12 border-yellow-500/30",
    renderMark: (s) => <Sparkles className={s} aria-hidden="true" />,
  },
  eafc: {
    accentClass: "text-emerald-400 bg-emerald-500/12 border-emerald-500/30",
    renderMark: (s) =>
      renderCustomSvg(
        s,
        <>
          <circle cx="12" cy="12" r="8.5" />
          <polygon points="12,7.5 16,10.5 14.4,15.5 9.6,15.5 8,10.5" />
        </>
      ),
  },
  efootball: {
    accentClass: "text-blue-400 bg-blue-500/12 border-blue-500/30",
    renderMark: (s) =>
      renderCustomSvg(
        s,
        <>
          <circle cx="12" cy="12" r="8.5" />
          <polygon points="12,7.5 16,10.5 14.4,15.5 9.6,15.5 8,10.5" />
        </>
      ),
  },
  tft: {
    accentClass: "text-amber-300 bg-amber-500/12 border-amber-500/30",
    renderMark: (s) => <Sparkles className={s} aria-hidden="true" />,
  },
  hearthstone: {
    accentClass: "text-sky-300 bg-sky-500/12 border-sky-500/30",
    renderMark: (s) =>
      renderCustomSvg(
        s,
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7c2.4 2.2 2.4 5 0 7.5-2.4-2.5-2.4-5.3 0-7.5z" />
        </>
      ),
  },
  marvelrivals: {
    accentClass: "text-rose-400 bg-rose-500/12 border-rose-500/30",
    renderMark: (s) => <Zap className={s} aria-hidden="true" />,
  },
  pokemonunite: {
    accentClass: "text-amber-300 bg-amber-500/12 border-amber-500/30",
    renderMark: (s) => <CircleDot className={s} aria-hidden="true" />,
  },
  sf6: {
    accentClass: "text-orange-400 bg-orange-500/12 border-orange-500/30",
    renderMark: (s) => <Flame className={s} aria-hidden="true" />,
  },
  tekken8: {
    accentClass: "text-red-400 bg-red-500/12 border-red-500/30",
    renderMark: (s) => <Zap className={s} aria-hidden="true" />,
  },
  mk1: {
    accentClass: "text-amber-400 bg-amber-500/12 border-amber-500/30",
    renderMark: (s) => <Flame className={s} aria-hidden="true" />,
  },
  chess: {
    accentClass: "text-slate-100 bg-slate-700/35 border-slate-500/35",
    renderMark: (s) =>
      renderCustomSvg(
        s,
        <>
          <path d="M8 19h8M9 19l1-5h4l1 5M10 14l-1.5-4.5L12 5l3.5 4.5L14 14" />
        </>
      ),
  },
  carrom: {
    accentClass: "text-amber-300 bg-amber-500/12 border-amber-500/30",
    renderMark: (s) => <Disc className={s} aria-hidden="true" />,
  },
  checkers: {
    accentClass: "text-rose-300 bg-rose-500/12 border-rose-500/30",
    renderMark: (s) => <Grid2x2 className={s} aria-hidden="true" />,
  },
  poker: {
    accentClass: "text-slate-100 bg-slate-700/35 border-slate-500/35",
    renderMark: (s) => <Spade className={s} aria-hidden="true" />,
  },
  bridge: {
    accentClass: "text-emerald-300 bg-emerald-500/12 border-emerald-500/30",
    renderMark: (s) => <Club className={s} aria-hidden="true" />,
  },
  ludo: {
    accentClass: "text-indigo-300 bg-indigo-500/12 border-indigo-500/30",
    renderMark: (s) => <Dice5 className={s} aria-hidden="true" />,
  },
  uno: {
    accentClass: "text-rose-400 bg-rose-500/12 border-rose-500/30",
    renderMark: (s) => <Dice5 className={s} aria-hidden="true" />,
  },
  monopoly: {
    accentClass: "text-emerald-400 bg-emerald-500/12 border-emerald-500/30",
    renderMark: (s) => <Grid2x2 className={s} aria-hidden="true" />,
  },
  scrabble: {
    accentClass: "text-amber-300 bg-amber-500/12 border-amber-500/30",
    renderMark: (s) => <Grid2x2 className={s} aria-hidden="true" />,
  },
  football: {
    accentClass: "text-emerald-400 bg-emerald-500/12 border-emerald-500/30",
    renderMark: (s) =>
      renderCustomSvg(
        s,
        <>
          <circle cx="12" cy="12" r="8.5" />
          <polygon points="12,7.5 16,10.5 14.4,15.5 9.6,15.5 8,10.5" />
        </>
      ),
  },
  futsal: {
    accentClass: "text-emerald-400 bg-emerald-500/12 border-emerald-500/30",
    renderMark: (s) =>
      renderCustomSvg(
        s,
        <>
          <circle cx="12" cy="12" r="8.5" />
          <polygon points="12,7.5 16,10.5 14.4,15.5 9.6,15.5 8,10.5" />
        </>
      ),
  },
  basketball: {
    accentClass: "text-orange-400 bg-orange-500/12 border-orange-500/30",
    renderMark: (s) =>
      renderCustomSvg(
        s,
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M3.5 12h17M12 3.5v17M6.3 6.3c2.8 3.2 2.8 8.2 0 11.4M17.7 6.3c-2.8 3.2-2.8 8.2 0 11.4" />
        </>
      ),
  },
  cricket: {
    accentClass: "text-sky-400 bg-sky-500/12 border-sky-500/30",
    renderMark: (s) =>
      renderCustomSvg(
        s,
        <>
          <path d="M7 20V7M12 20V7M17 20V7M6 7h12" />
        </>
      ),
  },
  badminton: {
    accentClass: "text-teal-300 bg-teal-500/12 border-teal-500/30",
    renderMark: (s) =>
      renderCustomSvg(
        s,
        <>
          <ellipse cx="10" cy="10" rx="5" ry="6.5" transform="rotate(-45 10 10)" />
          <path d="M14.5 14.5 20 20" />
        </>
      ),
  },
  tabletennis: {
    accentClass: "text-rose-400 bg-rose-500/12 border-rose-500/30",
    renderMark: (s) =>
      renderCustomSvg(
        s,
        <>
          <circle cx="10" cy="10" r="6" />
          <path d="M14.5 14.5 19.5 19.5" />
        </>
      ),
  },
  tennis: {
    accentClass: "text-lime-400 bg-lime-500/12 border-lime-500/30",
    renderMark: (s) =>
      renderCustomSvg(
        s,
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M7 5.2c2.8 3.7 2.8 9.9 0 13.6M17 5.2c-2.8 3.7-2.8 9.9 0 13.6" />
        </>
      ),
  },
  "8ballpool": {
    accentClass: "text-slate-100 bg-slate-700/35 border-slate-500/35",
    renderMark: (s) => <CircleDot className={s} aria-hidden="true" />,
  },
  snooker: {
    accentClass: "text-rose-400 bg-rose-500/12 border-rose-500/30",
    renderMark: (s) => <CircleDot className={s} aria-hidden="true" />,
  },
};

function renderIconByToken(iconToken: string | undefined, sizeClass: string) {
  const token = String(iconToken || "").toLowerCase();
  switch (token) {
    case "swords":
      return <Swords className={sizeClass} aria-hidden="true" />;
    case "shield":
      return <Shield className={sizeClass} aria-hidden="true" />;
    case "zap":
      return <Zap className={sizeClass} aria-hidden="true" />;
    case "flame":
      return <Flame className={sizeClass} aria-hidden="true" />;
    case "compass":
      return <Compass className={sizeClass} aria-hidden="true" />;
    case "target":
      return <Target className={sizeClass} aria-hidden="true" />;
    case "sparkles":
      return <Sparkles className={sizeClass} aria-hidden="true" />;
    case "trophy":
      return <Trophy className={sizeClass} aria-hidden="true" />;
    case "award":
      return <Award className={sizeClass} aria-hidden="true" />;
    case "crown":
      return <Crown className={sizeClass} aria-hidden="true" />;
    case "crosshair":
      return <Crosshair className={sizeClass} aria-hidden="true" />;
    default:
      return <Gamepad2 className={sizeClass} aria-hidden="true" />;
  }
}

export interface GameLogoIconProps {
  gameId?: string | null;
  icon?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}

/**
 * Displays ONLY a crisp game icon/logo emblem.
 * Strictly renders NO visible game name text per Phase 2A specification.
 */
export const GameLogoIcon: React.FC<GameLogoIconProps> = ({
  gameId,
  icon,
  size = "md",
  className = "",
}) => {
  const normalizedId = String(gameId || "")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "");

  const spec = GAME_VISUAL_MAP[normalizedId];

  const boxClass =
    size === "sm"
      ? "h-8 w-8 rounded-lg"
      : size === "lg"
        ? "h-12 w-12 rounded-xl"
        : "h-10 w-10 rounded-xl";

  const iconClass =
    size === "sm"
      ? "h-4 w-4"
      : size === "lg"
        ? "h-6 w-6"
        : "h-5 w-5";

  const accentClass =
    spec?.accentClass || "text-orange-400 bg-orange-500/12 border-orange-500/25";

  return (
    <div
      className={`inline-flex items-center justify-center border shrink-0 select-none ${boxClass} ${accentClass} ${className}`}
      data-game-id={normalizedId || "custom"}
      aria-label="Game logo"
    >
      {spec ? spec.renderMark(iconClass) : renderIconByToken(icon || undefined, iconClass)}
    </div>
  );
};

export function hasGameLogoSpec(gameId: string): boolean {
  const normalizedId = String(gameId || "")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "");
  return Boolean(GAME_VISUAL_MAP[normalizedId]);
}
