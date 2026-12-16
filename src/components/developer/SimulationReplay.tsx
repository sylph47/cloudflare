/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { ArrowLeft, Play, Pause, SkipBack, SkipForward, ChevronLeft, ChevronRight, Trophy, HelpCircle, Star } from "lucide-react";
import { SimulationResult } from "../../simulator/SimulationTypes";
import { Tournament, Match, MatchStatus, Round } from "../../types";
import { TournamentEngineFactory } from "../../utils/tournamentEngine";
import { BracketView } from "../BracketView";

interface SimulationReplayProps {
  simulation: SimulationResult;
  onBack: () => void;
}

/**
 * Deep cloner utility (copied from simulator context to keep replay completely isolated)
 */
function deepClone<T>(obj: T): T {
  if (obj === null || typeof obj !== "object") {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(item => deepClone(item)) as any;
  }
  const cloned: any = {};
  for (const key of Object.keys(obj)) {
    cloned[key] = deepClone((obj as any)[key]);
  }
  return cloned;
}

export const SimulationReplay: React.FC<SimulationReplayProps> = ({
  simulation,
  onBack
}) => {
  const initialTournament = simulation.initialTournamentState;
  const playedMatches = simulation.playedMatchesList || [];

  const [mode, setMode] = React.useState<"auto" | "replay">("auto");
  const [currentStep, setCurrentStep] = React.useState<number>(0);
  const [isPlaying, setIsPlaying] = React.useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = React.useState<number>(1000); // ms per step

  // Reset step on simulation load
  React.useEffect(() => {
    setCurrentStep(0);
    setIsPlaying(false);
    setMode("auto");
  }, [simulation.simulationId]);

  // Handle auto-playback
  React.useEffect(() => {
    let interval: any = null;
    if (isPlaying && mode === "replay") {
      interval = setInterval(() => {
        setCurrentStep((prev) => {
          if (prev >= playedMatches.length) {
            setIsPlaying(false);
            return prev;
          }
          return prev + 1;
        });
      }, playbackSpeed);
    } else {
      if (interval) clearInterval(interval);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isPlaying, playedMatches.length, playbackSpeed, mode]);

  // Reconstruct tournament state dynamically based on mode
  const currentTournamentState = React.useMemo(() => {
    if (!initialTournament) return undefined;

    const clonedTournament = deepClone(initialTournament);
    const format = clonedTournament.format;
    const engine = TournamentEngineFactory.getEngine(format);

    const stepToApply = mode === "auto" ? playedMatches.length : currentStep;

    // Apply matches sequentially up to stepToApply
    for (let i = 0; i < stepToApply; i++) {
      const pm = playedMatches[i];
      try {
        const result = engine.reportMatch(clonedTournament, pm.matchId, pm.scoreA, pm.scoreB);
        
        clonedTournament.rounds = result.rounds || [];
        clonedTournament.groups = result.groups;
        clonedTournament.stages = result.stages || [];
        clonedTournament.currentStageId = result.currentStageId;
        if (result.playoffRounds) {
          (clonedTournament as any).playoffRounds = result.playoffRounds;
        } else {
          delete (clonedTournament as any).playoffRounds;
        }
        if (result.championId) {
          clonedTournament.championId = result.championId;
        }
        if (result.runnerUpId) {
          clonedTournament.runnerUpId = result.runnerUpId;
        }
        if (result.placements) {
          clonedTournament.placements = result.placements;
        }
        if (result.participantPlacements) {
          clonedTournament.participantPlacements = result.participantPlacements;
        }
      } catch (err) {
        console.error(`Replay match application failure at step ${i}:`, err);
      }
    }

    // Set correct statuses
    if (stepToApply === 0) {
      clonedTournament.status = "SETUP" as any;
    } else if (stepToApply === playedMatches.length) {
      clonedTournament.status = "COMPLETED" as any;
    } else {
      clonedTournament.status = "LIVE" as any;
    }

    return clonedTournament;
  }, [initialTournament, playedMatches, currentStep, mode]);

  if (!initialTournament || playedMatches.length === 0 || !currentTournamentState) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center text-slate-500 shadow-xl max-w-lg mx-auto space-y-4">
        <HelpCircle className="h-12 w-12 text-slate-400 mx-auto" />
        <h3 className="text-sm font-extrabold text-slate-200 uppercase tracking-wide">Replay Data Unavailable</h3>
        <p className="text-xs text-slate-400">This simulation record does not contain the step-by-step match reporting stream needed for playback.</p>
        <button onClick={onBack} className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition">
          Exit Replay
        </button>
      </div>
    );
  }

  // Find round and match info for the active step
  const activeStep = mode === "auto" ? playedMatches.length : currentStep;
  const activeMatchInfo = activeStep > 0 ? playedMatches[activeStep - 1] : null;

  // Jump navigators
  const handleNextMatch = () => {
    if (currentStep < playedMatches.length) setCurrentStep(currentStep + 1);
  };

  const handlePrevMatch = () => {
    if (currentStep > 0) setCurrentStep(currentStep - 1);
  };

  const handleFirstMatch = () => {
    setCurrentStep(0);
    setIsPlaying(false);
  };

  const handleLastMatch = () => {
    setCurrentStep(playedMatches.length);
    setIsPlaying(false);
  };

  // Helper to jump by round
  const handleNextRound = () => {
    if (currentStep >= playedMatches.length) return;
    const advanceCount = Math.max(1, Math.min(8, Math.floor(playedMatches.length / 4)));
    setCurrentStep(prev => Math.min(playedMatches.length, prev + advanceCount));
  };

  const handlePrevRound = () => {
    const retreatCount = Math.max(1, Math.min(8, Math.floor(playedMatches.length / 4)));
    setCurrentStep(prev => Math.max(0, prev - retreatCount));
  };

  const handleJumpToFinal = () => {
    const finalStep = Math.max(0, playedMatches.length - 1);
    setCurrentStep(finalStep);
    setIsPlaying(false);
  };

  const handleJumpToChampion = () => {
    setCurrentStep(playedMatches.length);
    setIsPlaying(false);
  };

  return (
    <div className="space-y-6 flex flex-col h-[85vh]" id="sim-replay-container">
      {/* Top Header Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0 bg-slate-900 border border-slate-800 p-4 rounded-2xl shadow-xl">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 bg-slate-950 hover:bg-slate-850 text-slate-400 hover:text-white rounded-xl border border-slate-800 transition cursor-pointer"
            id="btn-replay-back"
            title="Exit View"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h2 className="text-sm font-black text-white uppercase tracking-wider font-mono flex items-center gap-2">
              <Star className="h-4 w-4 text-amber-400 fill-amber-400/20" />
              {mode === "auto" ? "Simulation Results Workbench" : "Replay Engine Deck"}
            </h2>
            <p className="text-[11px] text-slate-400">
              {mode === "auto" 
                ? `Completed ${playedMatches.length} of ${playedMatches.length} matches` 
                : `Step ${currentStep} of ${playedMatches.length} played matches`
              }
            </p>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="flex bg-slate-950 p-1 rounded-2xl border border-slate-850" id="sim-mode-toggle">
          <button
            onClick={() => {
              setMode("auto");
              setIsPlaying(false);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold font-mono transition flex items-center gap-1.5 cursor-pointer ${
              mode === "auto"
                ? "bg-slate-800 text-white shadow-md"
                : "text-slate-400 hover:text-slate-200"
            }`}
            id="btn-mode-auto"
          >
            Auto Mode
          </button>
          <button
            onClick={() => {
              setMode("replay");
              setCurrentStep(0);
              setIsPlaying(false);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold font-mono transition flex items-center gap-1.5 cursor-pointer ${
              mode === "replay"
                ? "bg-slate-800 text-white shadow-md"
                : "text-slate-400 hover:text-slate-200"
            }`}
            id="btn-mode-replay"
          >
            Replay Mode
          </button>
        </div>

        {/* Step Progression Timeline Slider */}
        {mode === "replay" && (
          <div className="flex-1 max-w-md flex items-center gap-3">
            <span className="text-[10px] font-mono font-bold text-slate-500 select-none">START</span>
            <input
              type="range"
              min="0"
              max={playedMatches.length}
              value={currentStep}
              onChange={(e) => {
                setCurrentStep(parseInt(e.target.value));
                setIsPlaying(false);
              }}
              className="w-full accent-amber-500 h-1.5 bg-slate-950 rounded-lg cursor-pointer"
              id="sim-replay-timeline-slider"
            />
            <span className="text-[10px] font-mono font-bold text-amber-400 select-none">CHAMP</span>
          </div>
        )}

        {/* Playback Controls */}
        {mode === "replay" && (
          <div className="flex items-center gap-2">
            <button
              onClick={handleFirstMatch}
              disabled={currentStep === 0}
              className="p-1.5 bg-slate-950 hover:bg-slate-850 text-slate-400 hover:text-white rounded-lg border border-slate-800 transition disabled:opacity-60 disabled:cursor-not-allowed"
              title="Reset to Start"
              id="btn-replay-first"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={handlePrevMatch}
              disabled={currentStep === 0}
              className="p-1.5 bg-slate-950 hover:bg-slate-850 text-slate-400 hover:text-white rounded-lg border border-slate-800 transition disabled:opacity-60 disabled:cursor-not-allowed"
              title="Previous Match"
              id="btn-replay-prev-match"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="p-2 bg-amber-700 hover:bg-amber-800 text-white rounded-xl transition shadow-md shadow-amber-950/20"
              title={isPlaying ? "Pause playback" : "Play step-by-step"}
              id="btn-replay-play-pause"
            >
              {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
            </button>
            <button
              onClick={handleNextMatch}
              disabled={currentStep >= playedMatches.length}
              className="p-1.5 bg-slate-950 hover:bg-slate-850 text-slate-400 hover:text-white rounded-lg border border-slate-800 transition disabled:opacity-60 disabled:cursor-not-allowed"
              title="Next Match"
              id="btn-replay-next-match"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={handleLastMatch}
              disabled={currentStep >= playedMatches.length}
              className="p-1.5 bg-slate-950 hover:bg-slate-850 text-slate-400 hover:text-white rounded-lg border border-slate-800 transition disabled:opacity-60 disabled:cursor-not-allowed"
              title="Jump to Finish"
              id="btn-replay-last"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Speed & Jump Utility Strip */}
      {mode === "replay" && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-950/40 border border-slate-800 rounded-xl text-xs font-mono shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-slate-500 font-bold uppercase text-[9px]">Speed:</span>
            <select
              value={playbackSpeed}
              onChange={(e) => setPlaybackSpeed(parseInt(e.target.value))}
              className="bg-slate-900 border border-slate-800 rounded px-1.5 py-0.5 text-slate-300 font-bold font-mono focus:outline-none focus:border-amber-500"
              id="sim-replay-speed"
            >
              <option value="1500">Slow (1.5s)</option>
              <option value="1000">Normal (1.0s)</option>
              <option value="500">Fast (0.5s)</option>
              <option value="200">Hyper (0.2s)</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrevRound}
              disabled={currentStep === 0}
              className="px-2 py-1 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded border border-slate-800 hover:text-white transition cursor-pointer disabled:opacity-60"
              id="btn-replay-prev-round"
            >
              Prev Round
            </button>
            <button
              onClick={handleNextRound}
              disabled={currentStep >= playedMatches.length}
              className="px-2 py-1 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded border border-slate-800 hover:text-white transition cursor-pointer disabled:opacity-60"
              id="btn-replay-next-round"
            >
              Next Round
            </button>
            <button
              onClick={handleJumpToFinal}
              disabled={currentStep >= playedMatches.length - 1}
              className="px-2 py-1 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded border border-slate-800 hover:text-white transition cursor-pointer disabled:opacity-60"
              id="btn-replay-jump-final"
            >
              Jump to Final
            </button>
            <button
              onClick={handleJumpToChampion}
              disabled={currentStep >= playedMatches.length}
              className="px-2 py-1 bg-amber-950 hover:bg-amber-900 border border-amber-900/30 text-amber-400 hover:text-amber-300 rounded transition cursor-pointer disabled:opacity-60"
              id="btn-replay-jump-champ"
            >
              Jump to Champion
            </button>
          </div>
        </div>
      )}

      {/* Active Step Match Announcement Card */}
      <div className="shrink-0">
        {mode === "auto" ? (
          <div className="bg-gradient-to-r from-slate-900 to-indigo-950/20 border border-slate-800 rounded-2xl p-5 shadow-xl animate-fadeIn" id="sim-auto-summary-card">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 bg-emerald-950 border border-emerald-900 text-emerald-400 text-[10px] font-black tracking-wider uppercase rounded-md font-mono">
                    Tournament COMPLETED
                  </span>
                  <span className="text-[11px] text-slate-400 font-bold font-mono">
                    AUTO SIMULATION MODE
                  </span>
                </div>
                <div className="text-sm font-sans font-black text-white flex items-center gap-2">
                  <span>Champion:</span>
                  <span className="text-amber-400 flex items-center gap-1 font-mono font-bold uppercase">
                    <Trophy className="h-4 w-4 text-amber-400 fill-amber-400/20 animate-bounce" />
                    {simulation.summary?.championName || "Player X"}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-4 text-xs font-mono font-bold text-slate-400">
                <div className="px-3 py-1.5 bg-slate-950 border border-slate-850 rounded-xl">
                  Completed: <span className="text-white">{playedMatches.length}/{playedMatches.length} matches</span>
                </div>
                <button
                  onClick={() => {
                    setMode("replay");
                    setCurrentStep(0);
                    setIsPlaying(false);
                  }}
                  className="px-4 py-2 bg-amber-700 hover:bg-amber-800 text-white rounded-xl transition shadow-md shadow-amber-950/20 font-sans font-bold flex items-center gap-1.5 cursor-pointer"
                  id="btn-switch-to-replay"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Enter Replay Mode
                </button>
              </div>
            </div>
          </div>
        ) : activeMatchInfo ? (
          <div className="bg-gradient-to-r from-slate-900 to-indigo-950/20 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl animate-fadeIn" id="sim-replay-scorecard">
            <div className="space-y-1">
              <span className="font-mono text-[9px] font-black text-indigo-400 uppercase tracking-widest">
                JUST PLAYED (MATCH #{activeMatchInfo.matchId})
              </span>
              <div className="flex items-center gap-4 text-sm font-sans font-black text-white">
                <span className={activeMatchInfo.scoreA > activeMatchInfo.scoreB ? "text-amber-400" : ""}>{activeMatchInfo.playerAName}</span>
                <span className="font-mono text-xs text-slate-500 px-1.5 py-0.5 bg-slate-950 border border-slate-850 rounded">
                  {activeMatchInfo.scoreA} - {activeMatchInfo.scoreB}
                </span>
                <span className={activeMatchInfo.scoreB > activeMatchInfo.scoreA ? "text-amber-400" : ""}>{activeMatchInfo.playerBName}</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-400 fill-amber-400/10" />
              <span className="text-xs font-bold text-amber-300">
                Winner: {activeMatchInfo.scoreA > activeMatchInfo.scoreB ? activeMatchInfo.playerAName : activeMatchInfo.playerBName}
              </span>
            </div>
          </div>
        ) : (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 text-center text-xs font-mono text-slate-500 shadow-xl" id="sim-replay-scorecard-empty">
            Tournament pristine setup state. No matches have been played yet. Click Play/Pause or Next Match to begin.
          </div>
        )}
      </div>

      {/* Live Interactive Bracket Display Area */}
      <div className="flex-1 bg-slate-950 border border-slate-900 rounded-3xl overflow-hidden relative" id="sim-replay-bracket-frame">
        <BracketView
          tournament={currentTournamentState}
          onMatchClick={() => {}}
          isOrganizer={false}
          onGenerateNextSwiss={() => {}}
          onPropagateGroupPlayoffs={() => {}}
        />
      </div>
    </div>
  );
};
