/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Play, Pause, RotateCcw, AlertTriangle, Flame } from "lucide-react";

interface OfficialTimerProps {
  matchId: string;
  initialSeconds?: number;
  onTimeChange?: (seconds: number) => void;
  onStatusChange?: (status: 'RUNNING' | 'PAUSED' | 'STOPPED') => void;
  controlledIsActive?: boolean;
}

export const OfficialTimer: React.FC<OfficialTimerProps> = ({
  matchId,
  initialSeconds = 0,
  onTimeChange,
  onStatusChange,
  controlledIsActive
}) => {
  const [seconds, setSeconds] = React.useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem(`ref_timer_seconds_${matchId}`);
      if (saved) return parseInt(saved);
    }
    return initialSeconds;
  });

  const [isActive, setIsActive] = React.useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem(`ref_timer_active_${matchId}`);
      if (saved) return saved === "true";
    }
    return false;
  });

  const [limitMinutes, setLimitMinutes] = React.useState(10); // Default 10 min limit

  // Reload state when matchId changes
  React.useEffect(() => {
    if (typeof window !== "undefined") {
      const savedSecs = localStorage.getItem(`ref_timer_seconds_${matchId}`);
      setSeconds(savedSecs ? parseInt(savedSecs) : initialSeconds);

      const savedActive = localStorage.getItem(`ref_timer_active_${matchId}`);
      setIsActive(savedActive === "true");
    }
  }, [matchId, initialSeconds]);

  // Persist seconds to localStorage
  React.useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem(`ref_timer_seconds_${matchId}`, seconds.toString());
    }
  }, [seconds, matchId]);

  // Persist active state to localStorage
  React.useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem(`ref_timer_active_${matchId}`, isActive.toString());
    }
  }, [isActive, matchId]);

  // Sync with controller (toolbar commands)
  React.useEffect(() => {
    if (controlledIsActive !== undefined) {
      setIsActive(controlledIsActive);
    }
  }, [controlledIsActive]);

  // Accurate ticking
  React.useEffect(() => {
    let interval: any = null;
    if (isActive) {
      interval = setInterval(() => {
        setSeconds((prev) => {
          const next = prev + 1;
          if (onTimeChange) onTimeChange(next);
          return next;
        });
      }, 1000);
    } else {
      if (interval) clearInterval(interval);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isActive, onTimeChange]);

  const handleStart = () => {
    setIsActive(true);
    if (onStatusChange) onStatusChange('RUNNING');
  };

  const handlePause = () => {
    setIsActive(false);
    if (onStatusChange) onStatusChange('PAUSED');
  };

  const handleReset = () => {
    setIsActive(false);
    setSeconds(0);
    if (onTimeChange) onTimeChange(0);
    if (onStatusChange) onStatusChange('STOPPED');
  };

  const formatTime = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const limitSeconds = limitMinutes * 60;
  const isOvertime = seconds > limitSeconds;
  const overtimeSeconds = seconds - limitSeconds;

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 shadow-xl font-sans" id="official-match-timer">
      <div className="flex items-center justify-between border-b border-slate-900 pb-3 mb-4">
        <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <Flame className="h-4 w-4 text-orange-400 animate-pulse" />
          Official Match Timer
        </h4>
        
        {/* Preset Limit Selector */}
        <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1">
          <span className="text-[10px] text-slate-500 font-bold font-mono">LIMIT:</span>
          <select 
            value={limitMinutes}
            onChange={(e) => setLimitMinutes(Number(e.target.value))}
            className="bg-transparent text-slate-200 text-xs font-bold focus:outline-none cursor-pointer font-mono"
            id="timer-limit-select"
          >
            <option value={1} className="bg-slate-900">1 Min (Test)</option>
            <option value={5} className="bg-slate-900">5 Mins</option>
            <option value={10} className="bg-slate-900">10 Mins</option>
            <option value={15} className="bg-slate-900">15 Mins</option>
            <option value={20} className="bg-slate-900">20 Mins</option>
          </select>
        </div>
      </div>

      <div className="flex flex-col items-center py-4">
        {/* Digital Clock Display */}
        <div className="text-5xl font-extrabold tracking-widest text-white font-mono bg-slate-900/60 border border-slate-850 px-8 py-4 rounded-2xl select-none shadow-inner text-center min-w-[220px]" id="timer-digits">
          {formatTime(seconds)}
        </div>

        {/* Overtime Alert Badge */}
        {isOvertime && (
          <div className="mt-3.5 px-3 py-1 bg-rose-500/10 border border-rose-500/20 text-rose-400 text-[10px] font-bold font-mono uppercase tracking-wider rounded-full flex items-center gap-1.5 animate-pulse" id="timer-overtime-badge">
            <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
            <span>Overtime: +{formatTime(overtimeSeconds)}</span>
          </div>
        )}
      </div>

      {/* Control Actions */}
      <div className="grid grid-cols-3 gap-2.5 mt-3">
        {isActive ? (
          <button 
            onClick={handlePause}
            className="col-span-2 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-amber-950/20"
            id="btn-timer-pause"
          >
            <Pause className="h-3.5 w-3.5" />
            <span>Pause Timer</span>
          </button>
        ) : (
          <button 
            onClick={handleStart}
            className="col-span-2 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-950/20"
            id="btn-timer-start"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Start Timer</span>
          </button>
        )}

        <button 
          onClick={handleReset}
          className="py-2.5 bg-slate-900 border border-slate-800 hover:bg-slate-800 hover:border-slate-700 text-slate-400 hover:text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
          id="btn-timer-reset"
          title="Reset Timer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset</span>
        </button>
      </div>
    </div>
  );
};
