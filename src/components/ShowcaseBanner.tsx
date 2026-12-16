/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Sparkles, RefreshCw, LogOut, Sliders, Play, Info } from "lucide-react";
import { getPlaygroundEnabled, setPlaygroundEnabled } from "../demo/showcaseManager";

interface ShowcaseBannerProps {
  experience: 'player' | 'organizer' | 'visitor' | 'official';
  onExit: () => void;
  onReset: () => void;
  onChangeExperience: () => void;
  playgroundEnabled?: boolean;
  onTogglePlayground?: (enabled: boolean) => void;
}

export const ShowcaseBanner: React.FC<ShowcaseBannerProps> = ({
  experience,
  onExit,
  onReset,
  onChangeExperience,
  playgroundEnabled,
  onTogglePlayground
}) => {
  const [internalPlayground, setInternalPlayground] = React.useState(() => getPlaygroundEnabled());
  const playground = playgroundEnabled !== undefined ? playgroundEnabled : internalPlayground;

  const handleTogglePlayground = () => {
    const currentVal = playgroundEnabled !== undefined ? playgroundEnabled : getPlaygroundEnabled();
    const nextVal = !currentVal;
    setInternalPlayground(nextVal);
    setPlaygroundEnabled(nextVal);
    if (onTogglePlayground) {
      onTogglePlayground(nextVal);
    }
  };

  React.useEffect(() => {
    setInternalPlayground(getPlaygroundEnabled());
  }, [experience, playgroundEnabled]);

  React.useEffect(() => {
    const handleToggleEvent = (e: any) => {
      const nextVal = typeof e?.detail === "boolean" ? e.detail : getPlaygroundEnabled();
      setInternalPlayground(nextVal);
    };
    window.addEventListener("bc-playground-toggle", handleToggleEvent);
    return () => window.removeEventListener("bc-playground-toggle", handleToggleEvent);
  }, []);

  const getExperienceLabel = () => {
    switch (experience) {
      case 'player': return '🎮 Player Experience (Alex Johnson)';
      case 'organizer': return '🛠 Organizer Experience (Marcus)';
      case 'visitor': return '👤 Visitor Experience';
      case 'official': return '⚖️ Referee Experience (Zeus)';
      default: return 'Showcase';
    }
  };

  return (
    <div 
      className="bg-slate-900 border-b border-blue-500/30 text-white py-2 px-4 shadow-md flex flex-wrap items-center justify-between gap-3 text-xs relative z-50 font-sans"
      id="showcase-banner"
    >
      {/* Left side: Context details */}
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30 uppercase tracking-wider animate-pulse">
          Showcase Mode
        </span>
        <span className="font-semibold text-slate-200">
          {getExperienceLabel()}
        </span>
        <span className="hidden md:inline text-slate-400">|</span>
        <span className="hidden md:flex items-center gap-1 text-slate-400 text-[11px]">
          <Info className="h-3.5 w-3.5 text-slate-500" />
          Changes exist only in browser memory and reset on reload.
        </span>
      </div>

      {/* Right side: Interactive Controls */}
      <div className="flex items-center gap-2 md:gap-4 ml-auto">
        {/* Playground Toggle */}
        <div className="flex items-center gap-2 bg-slate-950/80 px-2.5 py-1 rounded-lg border border-slate-800">
          <label className="relative inline-flex items-center cursor-pointer select-none">
            <input 
              type="checkbox" 
              checked={playground} 
              onChange={handleTogglePlayground}
              className="sr-only peer"
              id="playground-mode-checkbox"
            />
            <div className="w-8 h-4 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-400 after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3.5 after:transition-all peer-checked:bg-blue-600 peer-checked:after:bg-white peer-checked:after:border-blue-700"></div>
            <span className="ml-2 text-[11px] font-bold text-slate-300 flex items-center gap-1">
              <Sliders className="h-3 w-3 text-slate-400" />
              Playground {playground ? <span className="text-emerald-400 font-extrabold text-[9px] px-1 bg-emerald-500/15 rounded uppercase">ON</span> : <span className="text-slate-400 font-extrabold text-[9px] px-1 bg-slate-500/15 rounded uppercase">OFF</span>}
            </span>
          </label>
        </div>

        {/* Change Experience Button */}
        <button
          onClick={onChangeExperience}
          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white transition flex items-center gap-1 font-semibold cursor-pointer border border-slate-700"
          title="Change Experience"
          id="btn-showcase-change-exp"
        >
          <Sparkles className="h-3 w-3 text-blue-400" />
          <span>Change View</span>
        </button>

        {/* Reset Button */}
        <button
          onClick={onReset}
          className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white transition flex items-center justify-center cursor-pointer border border-slate-700"
          title="Reset Showcase Data"
          id="btn-showcase-reset"
        >
          <RefreshCw className="h-3.5 w-3.5 text-amber-400" />
        </button>

        {/* Exit Button */}
        <button
          onClick={onExit}
          className="px-2.5 py-1 rounded bg-rose-950 hover:bg-rose-900 text-rose-300 hover:text-rose-200 transition flex items-center gap-1 font-semibold cursor-pointer border border-rose-800/50"
          title="Exit Showcase Mode"
          id="btn-showcase-exit"
        >
          <LogOut className="h-3 w-3" />
          <span className="hidden sm:inline">Exit</span>
        </button>
      </div>
    </div>
  );
};
