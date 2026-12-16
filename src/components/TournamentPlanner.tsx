/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { SmartNumberInput } from "./SmartNumberInput";
import { 
  X, 
  Calendar, 
  Clock, 
  Sparkles, 
  Sliders, 
  HelpCircle, 
  AlertTriangle, 
  CheckCircle, 
  Info,
  Trophy,
  Activity,
  MapPin,
  ChevronLeft,
  Copy,
  Plus,
  Users,
  Gamepad2,
  Award,
  Check
} from "lucide-react";
import { calculatePlanner, PlannerInputs, TournamentFormatType } from "../utils/plannerCalculator";

interface TournamentPlannerProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser?: any | null;
  onLoginClick?: () => void;
}

export interface GamePreset {
  id: string;
  name: string;
  category: "Battle Games" | "Team Games" | "Individual / Duo" | "Other";
  emoji: string;
  defaultFormat: TournamentFormatType;
  defaultDuration: number;
  defaultStationLabel: string;
  defaultStations: number;
  ruleVariants: Array<{
    id: string;
    label: string;
    duration: number;
  }>;
}

export const GAME_PRESETS: GamePreset[] = [
  // Battle Games
  {
    id: "bgmi",
    name: "BGMI",
    category: "Battle Games",
    emoji: "📱",
    defaultFormat: "battle_royale",
    defaultDuration: 30,
    defaultStationLabel: "Lobbies",
    defaultStations: 1,
    ruleVariants: [
      { id: "1map", label: "1 Map", duration: 30 },
      { id: "3maps", label: "3 Maps", duration: 90 },
      { id: "5maps", label: "5 Maps", duration: 150 },
      { id: "custom", label: "Custom Maps", duration: 30 }
    ]
  },
  {
    id: "pubgmobile",
    name: "PUBG Mobile",
    category: "Battle Games",
    emoji: "🔥",
    defaultFormat: "battle_royale",
    defaultDuration: 30,
    defaultStationLabel: "Lobbies",
    defaultStations: 1,
    ruleVariants: [
      { id: "1map", label: "1 Map", duration: 30 },
      { id: "3maps", label: "3 Maps", duration: 90 },
      { id: "5maps", label: "5 Maps", duration: 150 },
      { id: "custom", label: "Custom Maps", duration: 30 }
    ]
  },
  {
    id: "freefire",
    name: "Free Fire",
    category: "Battle Games",
    emoji: "🎮",
    defaultFormat: "battle_royale",
    defaultDuration: 30,
    defaultStationLabel: "Lobbies",
    defaultStations: 1,
    ruleVariants: [
      { id: "1map", label: "1 Map", duration: 30 },
      { id: "3maps", label: "3 Maps", duration: 90 },
      { id: "5maps", label: "5 Maps", duration: 150 },
      { id: "custom", label: "Custom Maps", duration: 30 }
    ]
  },
  // Team Games
  {
    id: "valorant",
    name: "Valorant",
    category: "Team Games",
    emoji: "⚔️",
    defaultFormat: "single",
    defaultDuration: 45,
    defaultStationLabel: "Servers",
    defaultStations: 2,
    ruleVariants: [
      { id: "bo1", label: "Best of 1 (BO1)", duration: 45 },
      { id: "bo3", label: "Best of 3 (BO3)", duration: 120 },
      { id: "bo5", label: "Best of 5 (BO5)", duration: 240 }
    ]
  },
  {
    id: "cs2",
    name: "CS2",
    category: "Team Games",
    emoji: "💻",
    defaultFormat: "single",
    defaultDuration: 45,
    defaultStationLabel: "Servers",
    defaultStations: 2,
    ruleVariants: [
      { id: "bo1", label: "Best of 1 (BO1)", duration: 45 },
      { id: "bo3", label: "Best of 3 (BO3)", duration: 120 },
      { id: "bo5", label: "Best of 5 (BO5)", duration: 240 }
    ]
  },
  {
    id: "football",
    name: "Football",
    category: "Team Games",
    emoji: "⚽",
    defaultFormat: "single",
    defaultDuration: 60,
    defaultStationLabel: "Grounds",
    defaultStations: 1,
    ruleVariants: [
      { id: "standard", label: "Short Match (60-min)", duration: 60 },
      { id: "full", label: "Standard Match (90-min)", duration: 90 }
    ]
  },
  {
    id: "cricket",
    name: "Cricket",
    category: "Team Games",
    emoji: "🏏",
    defaultFormat: "single",
    defaultDuration: 120,
    defaultStationLabel: "Grounds",
    defaultStations: 1,
    ruleVariants: [
      { id: "5overs", label: "5 Overs", duration: 40 },
      { id: "6overs", label: "6 Overs", duration: 50 },
      { id: "10overs", label: "10 Overs", duration: 90 },
      { id: "t20", label: "T20 (20 Overs)", duration: 180 },
      { id: "custom", label: "Custom Overs", duration: 120 }
    ]
  },
  {
    id: "basketball",
    name: "Basketball",
    category: "Team Games",
    emoji: "🏀",
    defaultFormat: "single",
    defaultDuration: 40,
    defaultStationLabel: "Courts",
    defaultStations: 1,
    ruleVariants: [
      { id: "fiba", label: "FIBA Format (40-min)", duration: 40 },
      { id: "standard", label: "Standard NBA (48-min)", duration: 48 }
    ]
  },
  // Individual / Duo
  {
    id: "chess",
    name: "Chess",
    category: "Individual / Duo",
    emoji: "♟️",
    defaultFormat: "swiss",
    defaultDuration: 30,
    defaultStationLabel: "Boards",
    defaultStations: 8,
    ruleVariants: [
      { id: "bullet", label: "Bullet (5 min)", duration: 5 },
      { id: "blitz", label: "Blitz (10 min)", duration: 10 },
      { id: "rapid", label: "Rapid (30 min)", duration: 30 },
      { id: "classical", label: "Classical (120 min)", duration: 120 }
    ]
  },
  {
    id: "badminton",
    name: "Badminton",
    category: "Individual / Duo",
    emoji: "🏸",
    defaultFormat: "single",
    defaultDuration: 25,
    defaultStationLabel: "Courts",
    defaultStations: 2,
    ruleVariants: [
      { id: "single", label: "Single Game", duration: 25 },
      { id: "bo3", label: "Best of 3", duration: 50 },
      { id: "bo5", label: "Best of 5", duration: 90 }
    ]
  },
  {
    id: "tennis",
    name: "Tennis",
    category: "Individual / Duo",
    emoji: "🎾",
    defaultFormat: "single",
    defaultDuration: 40,
    defaultStationLabel: "Courts",
    defaultStations: 2,
    ruleVariants: [
      { id: "single", label: "Single Set", duration: 40 },
      { id: "bo3", label: "Best of 3 Sets", duration: 120 },
      { id: "bo5", label: "Best of 5 Sets", duration: 200 }
    ]
  },
  {
    id: "tabletennis",
    name: "Table Tennis",
    category: "Individual / Duo",
    emoji: "🏓",
    defaultFormat: "single",
    defaultDuration: 15,
    defaultStationLabel: "Tables",
    defaultStations: 4,
    ruleVariants: [
      { id: "single", label: "Single Game", duration: 15 },
      { id: "bo3", label: "Best of 3", duration: 30 },
      { id: "bo5", label: "Best of 5", duration: 50 }
    ]
  },
  {
    id: "carrom",
    name: "Carrom",
    category: "Individual / Duo",
    emoji: "⚪",
    defaultFormat: "single",
    defaultDuration: 20,
    defaultStationLabel: "Boards",
    defaultStations: 4,
    ruleVariants: [
      { id: "single", label: "Single Board Match", duration: 20 },
      { id: "bo3", label: "Best of 3 Boards", duration: 40 }
    ]
  },
  // Custom Game
  {
    id: "custom",
    name: "Custom Game",
    category: "Other",
    emoji: "⚙️",
    defaultFormat: "single",
    defaultDuration: 30,
    defaultStationLabel: "Stations",
    defaultStations: 2,
    ruleVariants: [
      { id: "standard", label: "Standard Match", duration: 30 },
      { id: "bo3", label: "Best of 3 Series", duration: 90 }
    ]
  }
];

export const TournamentPlanner: React.FC<TournamentPlannerProps> = ({ 
  isOpen, 
  onClose,
  currentUser = null,
  onLoginClick
}) => {
  const [step, setStep] = React.useState<1 | 2>(1);
  const [selectedGameId, setSelectedGameId] = React.useState<string | null>(null);
  
  // Rules Variant and overrides
  const [selectedRuleId, setSelectedRuleId] = React.useState<string>("");
  const [isDurationOverridden, setIsDurationOverridden] = React.useState<boolean>(false);
  const [isBlueprintSubmitted, setIsBlueprintSubmitted] = React.useState<boolean>(false);
  const [copied, setCopied] = React.useState<boolean>(false);

  // Configuration settings - supporting empty values for editing
  const [format, setFormat] = React.useState<TournamentFormatType>("single");
  const [participants, setParticipants] = React.useState<number | "">(16);
  const [startDate, setStartDate] = React.useState(() => {
    return new Date().toISOString().split("T")[0];
  });
  const [endDate, setEndDate] = React.useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split("T")[0];
  });
  const [startTime, setStartTime] = React.useState("09:00");
  const [endTime, setEndTime] = React.useState("17:00");
  const [matchDuration, setMatchDuration] = React.useState<number | "">(30);
  const [breakTime, setBreakTime] = React.useState<number | "">(15);
  const [stations, setStations] = React.useState<number | "">(2);

  // Focus traps and closing via Escape key
  const modalRef = React.useRef<HTMLDivElement>(null);
  const lastActiveElementRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      lastActiveElementRef.current = document.activeElement as HTMLElement;
      modalRef.current?.focus();
    } else {
      lastActiveElementRef.current?.focus();
    }
  }, [isOpen]);

  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Retrieve current game metadata
  const selectedPreset = React.useMemo(() => {
    return GAME_PRESETS.find(g => g.id === selectedGameId) || null;
  }, [selectedGameId]);

  // Handle choosing game preset
  const handleSelectGame = (gameId: string) => {
    const preset = GAME_PRESETS.find(g => g.id === gameId);
    if (!preset) return;
    
    setSelectedGameId(gameId);
    setFormat(preset.defaultFormat);
    setStations(preset.defaultStations);
    
    // Auto-select first rule variant
    const firstRule = preset.ruleVariants[0];
    if (firstRule) {
      setSelectedRuleId(firstRule.id);
      setMatchDuration(firstRule.duration);
    } else {
      setSelectedRuleId("");
      setMatchDuration(preset.defaultDuration);
    }
    
    setIsDurationOverridden(false);
    setIsBlueprintSubmitted(false);
    setStep(2);
  };

  // Handle rule variant selection
  const handleSelectRuleVariant = (ruleId: string) => {
    setSelectedRuleId(ruleId);
    if (selectedPreset) {
      const variant = selectedPreset.ruleVariants.find(v => v.id === ruleId);
      if (variant && !isDurationOverridden) {
        setMatchDuration(variant.duration);
      }
    }
  };

  // When manual duration input occurs
  const handleManualDurationChange = (val: number | "") => {
    setMatchDuration(val);
    setIsDurationOverridden(true);
  };

  // Reset duration to rule suggestion
  const handleResetDurationToPreset = () => {
    if (selectedPreset) {
      const variant = selectedPreset.ruleVariants.find(v => v.id === selectedRuleId);
      if (variant) {
        setMatchDuration(variant.duration);
      } else {
        setMatchDuration(selectedPreset.defaultDuration);
      }
      setIsDurationOverridden(false);
    }
  };

  // Validation timing: only enforce onBlur
  const handleParticipantsBlur = () => {
    if (participants === "" || participants < 2) {
      setParticipants(2);
    } else if (participants > 512) {
      setParticipants(512);
    }
  };

  const handleMatchDurationBlur = () => {
    if (matchDuration === "" || matchDuration < 1) {
      setMatchDuration(1);
    }
  };

  const handleBreakTimeBlur = () => {
    if (breakTime === "" || breakTime < 0) {
      setBreakTime(0);
    }
  };

  const handleStationsBlur = () => {
    if (stations === "" || stations < 1) {
      setStations(1);
    }
  };

  if (!isOpen) return null;

  // Determine current rule variant name for display
  const ruleVariantLabel = selectedPreset?.ruleVariants.find(v => v.id === selectedRuleId)?.label || "Standard Match";

  // Calculate Battle Royale maps count based on rule option
  const getMapsCount = () => {
    if (format !== "battle_royale") return undefined;
    if (selectedRuleId === "1map") return 1;
    if (selectedRuleId === "3maps") return 3;
    if (selectedRuleId === "5maps") return 5;
    return 3; // default Custom
  };

  // Perform live calculations with safe defaults during editing
  const results = calculatePlanner({
    format,
    participants: participants === "" ? 2 : Math.max(2, participants),
    startDate,
    endDate,
    startTime,
    endTime,
    matchDuration: matchDuration === "" ? 1 : Math.max(1, matchDuration),
    breakTime: breakTime === "" ? 0 : Math.max(0, breakTime),
    stations: stations === "" ? 1 : Math.max(1, stations),
    mapsCount: getMapsCount()
  });

  // Handle copying plan to clipboard
  const handleCopyBlueprint = () => {
    if (!selectedPreset) return;
    const formatLabels: Record<string, string> = {
      single: "Single Elimination",
      double: "Double Elimination",
      robin: "Round Robin",
      swiss: "Swiss Format",
      battle_royale: "Battle Royale"
    };

    const text = `
=== ${selectedPreset.emoji} ${selectedPreset.name} TOURNAMENT BLUEPRINT ===
Sport/Game: ${selectedPreset.name} (${selectedPreset.category})
Rule Variant: ${ruleVariantLabel}
Format: ${formatLabels[format] || format}
Participants/Teams: ${participants === "" ? 2 : participants}
Planned Matches/Maps: ${results.totalMatches}
Stations Count: ${stations === "" ? 1 : stations} ${selectedPreset.defaultStationLabel}
Estimated Match Duration: ${matchDuration === "" ? 1 : matchDuration} minutes (Buffer: ${breakTime === "" ? 0 : breakTime} mins)

Timeline:
Start Date: ${startDate} | End Date: ${endDate}
Session Hours: ${startTime} - ${endTime}
Calendar Duration: ${results.eventDays} Day(s)

Feasibility Audit:
Total Operating Window: ${results.availableHours.toFixed(1)} Hours
Required Match Runtime: ${results.requiredHours.toFixed(1)} Hours
Timeline Feasibility: ${results.feasibility}
${results.suggestions.length > 0 ? "Suggestions:\n" + results.suggestions.map(s => `- ${s}`).join("\n") : ""}

Generated with BracTrac Planner.
`;
    navigator.clipboard.writeText(text.trim());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Handle CTA Submit (Simulate / Bridge Creation)
  const handleCreateTournamentFromPlan = () => {
    setIsBlueprintSubmitted(true);
    if (!currentUser) {
      // Guest: Send to existing signup/login flow
      onClose();
      if (onLoginClick) {
        onLoginClick();
      } else {
        window.dispatchEvent(new CustomEvent("bc-login-click"));
      }
    } else {
      // Logged in: Send to existing create tournament flow via custom window event
      onClose();
      window.dispatchEvent(new CustomEvent("bc-create-tournament-from-plan"));
    }
  };

  // Handle secondary Adjust Plan click
  const handleAdjustPlan = () => {
    // Focused edit feedback
    const leftCol = document.getElementById("planner-form-panel");
    if (leftCol) {
      leftCol.scrollIntoView({ behavior: "smooth" });
    }
  };

  // Grouped games
  const categorizedPresets = {
    "Battle Games": GAME_PRESETS.filter(p => p.category === "Battle Games"),
    "Team Games": GAME_PRESETS.filter(p => p.category === "Team Games"),
    "Individual / Duo": GAME_PRESETS.filter(p => p.category === "Individual / Duo"),
    "Other": GAME_PRESETS.filter(p => p.category === "Other")
  };

  return (
    <div 
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/85 backdrop-blur-sm scroll-smooth"
      id="tournament-planner-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="planner-title"
    >
      <div className="min-h-screen w-full flex items-start lg:items-center justify-center p-3 sm:p-4 pt-12 pb-32 md:py-8 lg:p-6">
        <div 
          ref={modalRef}
          tabIndex={-1}
          className="relative w-full max-w-4xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden focus:outline-none mt-0 mb-auto lg:my-auto"
        >
        {/* Header decoration line */}
        <div className="h-1.5 w-full bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-600" />
        
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-500/10 text-blue-400 border border-blue-900/30 rounded-xl">
              <Sparkles className="h-5 w-5 animate-pulse" />
            </div>
            <div className="text-left">
              <h3 id="planner-title" className="text-lg font-black text-slate-100 tracking-tight">
                Tournament Scheduling & Feasibility Planner
              </h3>
              <p className="text-xs text-slate-400">
                Determine your tournament's required hours, station counts, and matches before starting.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-100 bg-slate-950/40 hover:bg-slate-800 border border-slate-800 rounded-lg transition"
            aria-label="Close planner"
            type="button"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* WORKSPACE BODY */}
        {isBlueprintSubmitted ? (
          /* CONVERSION LAUNCH ROADMAP OVERLAY */
          <div className="p-8 space-y-6 text-left animate-fadeIn">
            <div className="max-w-2xl mx-auto space-y-6">
              
              <div className="flex items-center gap-3.5 pb-4 border-b border-slate-800">
                <div className="p-3 bg-emerald-500/15 text-emerald-400 border border-emerald-900/40 rounded-2xl">
                  <CheckCircle className="h-6 w-6 animate-bounce" />
                </div>
                <div>
                  <h4 className="text-lg font-black text-slate-100 tracking-tight">
                    Your Blueprint is Ready!
                  </h4>
                  <p className="text-xs text-slate-400">
                    You have calculated a feasible structure. Here is how to create this tournament on BracTrac:
                  </p>
                </div>
              </div>

              {/* Specs Cards */}
              {selectedPreset && (
                <div className="p-5 rounded-2xl bg-slate-950 border border-slate-850 grid grid-cols-2 sm:grid-cols-4 gap-4 text-left">
                  <div className="space-y-0.5">
                    <span className="text-[9px] font-mono font-bold text-slate-500 uppercase block">Game / Sport</span>
                    <p className="text-xs font-black text-slate-200 truncate flex items-center gap-1.5">
                      <span>{selectedPreset.emoji}</span>
                      <span>{selectedPreset.name}</span>
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[9px] font-mono font-bold text-slate-500 uppercase block">Rule Variant</span>
                    <p className="text-xs font-black text-slate-200 truncate">{ruleVariantLabel}</p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[9px] font-mono font-bold text-slate-500 uppercase block">Total Matches</span>
                    <p className="text-xs font-black text-slate-200 font-mono">
                      {results.totalMatches} {results.totalMatches === 1 ? 'Match' : 'Matches'}
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[9px] font-mono font-bold text-slate-500 uppercase block">Required Runtime</span>
                    <p className="text-xs font-black text-slate-200 font-mono">{results.requiredHours.toFixed(1)} Hours</p>
                  </div>
                </div>
              )}

              {/* Step roadmap */}
              <div className="space-y-4">
                <h5 className="text-[10px] font-mono font-bold tracking-wider uppercase text-slate-500">Launch Roadmap</h5>
                
                <div className="space-y-3">
                  <div className="p-4 bg-slate-950/40 border border-slate-850 rounded-xl flex gap-3">
                    <div className="w-5 h-5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-900/40 text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </div>
                    <div className="text-xs space-y-0.5">
                      <strong className="text-slate-200 font-bold block">Log in / Register an Account</strong>
                      <p className="text-slate-400">Click the Login or Sign Up button in the top right to verify your identity as an organizer.</p>
                    </div>
                  </div>

                  <div className="p-4 bg-slate-950/40 border border-slate-850 rounded-xl flex gap-3">
                    <div className="w-5 h-5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-900/40 text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </div>
                    <div className="text-xs space-y-0.5">
                      <strong className="text-slate-200 font-bold block">Open Organizer Dashboard</strong>
                      <p className="text-slate-400">Navigate to your custom workspace dashboard and click the green "Create Tournament" button.</p>
                    </div>
                  </div>

                  <div className="p-4 bg-slate-950/40 border border-slate-850 rounded-xl flex gap-3">
                    <div className="w-5 h-5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-900/40 text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </div>
                    <div className="text-xs space-y-0.5">
                      <strong className="text-slate-200 font-bold block">Fill Preset Details</strong>
                      <p className="text-slate-400">Enter your game name, select the pre-planned bracket format, and define your stations count.</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap gap-3 pt-4 border-t border-slate-800">
                <button
                  onClick={handleCopyBlueprint}
                  className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 transition active:scale-[0.98] cursor-pointer shadow-md shadow-blue-500/15"
                  type="button"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied ? "Specs Copied!" : "Copy Blueprint Specs"}
                </button>
                <button
                  onClick={() => setIsBlueprintSubmitted(false)}
                  className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 text-xs font-bold rounded-xl transition cursor-pointer active:scale-[0.98]"
                  type="button"
                >
                  Back to Planner
                </button>
                <button
                  onClick={onClose}
                  className="px-5 py-2.5 bg-transparent text-slate-500 hover:text-slate-300 text-xs font-bold rounded-xl transition cursor-pointer"
                  type="button"
                >
                  Close
                </button>
              </div>

            </div>
          </div>
        ) : step === 1 ? (
          /* STEP 1: CHOOSE COMPETITION GRID */
          <div className="p-6 pb-12 space-y-6 lg:max-h-[75vh] lg:overflow-y-auto custom-scrollbar">
            <div className="text-left space-y-1">
              <h4 className="text-sm font-black text-slate-200 uppercase tracking-wider font-mono">
                Step 1: Choose Your Game or Sport
              </h4>
              <p className="text-xs text-slate-400">
                Select your competition discipline below. We'll pre-fill intelligent tournament rules, average game times, and station setups.
              </p>
            </div>

            {/* Battle Games Category */}
            <div className="space-y-3 text-left">
              <h5 className="text-[10px] font-mono tracking-widest font-black text-orange-500 uppercase flex items-center gap-1.5">
                <Gamepad2 className="h-3.5 w-3.5" />
                Battle Games (Large Lobbies)
              </h5>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {categorizedPresets["Battle Games"].map(game => (
                  <button
                    key={game.id}
                    onClick={() => handleSelectGame(game.id)}
                    className="p-4 bg-slate-950/40 hover:bg-slate-950 border border-slate-850 hover:border-orange-500/50 rounded-2xl transition duration-200 flex items-center gap-3.5 text-left group cursor-pointer active:scale-[0.99] hover:shadow-lg hover:shadow-orange-500/5"
                  >
                    <span className="text-2xl shrink-0 group-hover:scale-110 transition-transform duration-200">
                      {game.emoji}
                    </span>
                    <div className="min-w-0">
                      <strong className="text-xs font-black text-slate-200 block group-hover:text-slate-100 truncate">
                        {game.name}
                      </strong>
                      <span className="text-[9px] font-mono text-slate-500 block">
                        {game.defaultDuration} min | {game.defaultStationLabel}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Team Games Category */}
            <div className="space-y-3 text-left pt-2">
              <h5 className="text-[10px] font-mono tracking-widest font-black text-blue-400 uppercase flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" />
                Team Games & Esports
              </h5>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
                {categorizedPresets["Team Games"].map(game => (
                  <button
                    key={game.id}
                    onClick={() => handleSelectGame(game.id)}
                    className="p-4 bg-slate-950/40 hover:bg-slate-950 border border-slate-850 hover:border-blue-500/40 rounded-2xl transition duration-200 flex items-center gap-3.5 text-left group cursor-pointer active:scale-[0.99] hover:shadow-lg hover:shadow-blue-500/5"
                  >
                    <span className="text-2xl shrink-0 group-hover:scale-110 transition-transform duration-200">
                      {game.emoji}
                    </span>
                    <div className="min-w-0">
                      <strong className="text-xs font-black text-slate-200 block group-hover:text-slate-100 truncate">
                        {game.name}
                      </strong>
                      <span className="text-[9px] font-mono text-slate-500 block">
                        {game.defaultDuration} min | {game.defaultStationLabel}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Individual / Duo Category */}
            <div className="space-y-3 text-left pt-2">
              <h5 className="text-[10px] font-mono tracking-widest font-black text-emerald-400 uppercase flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5" />
                Individual / Duo Matches
              </h5>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
                {categorizedPresets["Individual / Duo"].map(game => (
                  <button
                    key={game.id}
                    onClick={() => handleSelectGame(game.id)}
                    className="p-4 bg-slate-950/40 hover:bg-slate-950 border border-slate-850 hover:border-emerald-500/40 rounded-2xl transition duration-200 flex items-center gap-3.5 text-left group cursor-pointer active:scale-[0.99] hover:shadow-lg hover:shadow-emerald-500/5"
                  >
                    <span className="text-2xl shrink-0 group-hover:scale-110 transition-transform duration-200">
                      {game.emoji}
                    </span>
                    <div className="min-w-0">
                      <strong className="text-xs font-black text-slate-200 block group-hover:text-slate-100 truncate">
                        {game.name}
                      </strong>
                      <span className="text-[9px] font-mono text-slate-500 block">
                        {game.defaultDuration} min | {game.defaultStationLabel}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Game Selection */}
            <div className="space-y-3 text-left pt-2">
              <h5 className="text-[10px] font-mono tracking-widest font-black text-purple-400 uppercase flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5" />
                Something Else
              </h5>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {categorizedPresets["Other"].map(game => (
                  <button
                    key={game.id}
                    onClick={() => handleSelectGame(game.id)}
                    className="p-4 bg-gradient-to-r from-slate-950/40 to-purple-950/5 hover:to-purple-950/15 border border-slate-850 hover:border-purple-500/40 rounded-2xl transition duration-200 flex items-center gap-3.5 text-left group cursor-pointer active:scale-[0.99]"
                  >
                    <span className="text-2xl shrink-0 group-hover:scale-110 transition-transform duration-200">
                      {game.emoji}
                    </span>
                    <div className="min-w-0">
                      <strong className="text-xs font-black text-slate-200 block group-hover:text-slate-100 truncate">
                        {game.name}
                      </strong>
                      <span className="text-[9px] font-mono text-slate-500 block">
                        Custom rules and setup options.
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* STEP 2 & 3: DETAILED CONFIGURATION & CALCULATIONS */
          <div className="grid grid-cols-1 lg:grid-cols-12" id="planner-form-panel">
            
            {/* Left Column: Form Controls (7 cols) */}
            <div className="lg:col-span-7 p-6 pb-12 lg:pb-6 space-y-5 border-b lg:border-b-0 lg:border-r border-slate-800 lg:max-h-[75vh] lg:overflow-y-auto overflow-visible custom-scrollbar">
              
              {/* Back to games header */}
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                <button
                  onClick={() => setStep(1)}
                  className="text-xs text-blue-400 hover:text-blue-300 font-bold flex items-center gap-1 cursor-pointer"
                  type="button"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Back to Sports & Games
                </button>
                {selectedPreset && (
                  <span className="text-xs text-slate-300 font-black flex items-center gap-1.5 bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-850">
                    <span>{selectedPreset.emoji}</span>
                    <span>{selectedPreset.name}</span>
                  </span>
                )}
              </div>

              {/* 1. Rule Presets Section */}
              {selectedPreset && selectedPreset.ruleVariants.length > 0 && (
                <div className="p-4 bg-slate-950/40 border border-slate-850 rounded-2xl space-y-3 text-left">
                  <h5 className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400 flex items-center gap-1.5">
                    <Award className="h-4 w-4 text-orange-400" />
                    Sport/Game Rules Variant
                  </h5>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {selectedPreset.ruleVariants.map(variant => (
                      <button
                        key={variant.id}
                        onClick={() => handleSelectRuleVariant(variant.id)}
                        className={`p-2.5 text-xs font-bold rounded-xl border text-center transition cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                          selectedRuleId === variant.id 
                            ? "bg-orange-500/10 text-orange-400 border-orange-500/30" 
                            : "bg-slate-900/60 hover:bg-slate-900 text-slate-400 border-slate-800/80 hover:text-slate-200"
                        }`}
                        type="button"
                      >
                        <span className="truncate max-w-full block">{variant.label}</span>
                        <span className={`text-[9px] font-mono block ${selectedRuleId === variant.id ? "text-orange-300" : "text-slate-400"}`}>~{variant.duration} min</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 2. Format & Players Configuration */}
              <div className="p-4 bg-slate-950/40 border border-slate-850 rounded-2xl space-y-4 text-left">
                <h5 className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400 flex items-center gap-1.5">
                  <Trophy className="h-4 w-4 text-blue-400" />
                  Tournament Bracket Structure
                </h5>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Bracket Format</label>
                    <select
                      value={format}
                      onChange={(e) => setFormat(e.target.value as TournamentFormatType)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
                    >
                      <option value="single">Single Elimination</option>
                      <option value="double">Double Elimination</option>
                      <option value="swiss">Swiss Format</option>
                      <option value="robin">Round Robin</option>
                      {selectedPreset?.defaultFormat === "battle_royale" && (
                        <option value="battle_royale">Battle Royale</option>
                      )}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      {format === "battle_royale" ? "Lobby Teams / Players" : "Participants Count"}
                    </label>
                    <SmartNumberInput
                      min={2}
                      max={512}
                      value={participants}
                      onChange={setParticipants}
                      defaultValue={16}
                      clearableDefaults={[16, 2, 4, 8, 32, 64]}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500 font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* 3. Dates & Operating Hours */}
              <div className="p-4 bg-slate-950/40 border border-slate-850 rounded-2xl space-y-4 text-left">
                <h5 className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400 flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-emerald-400" />
                  Event Timeline & Hours
                </h5>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Start Date</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        if (new Date(e.target.value) > new Date(endDate)) {
                          setEndDate(e.target.value);
                        }
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">End Date</label>
                    <input
                      type="date"
                      value={endDate}
                      min={startDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Daily Session Start</label>
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Daily Session End</label>
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* 4. Match Specific parameters & Venues/Stations */}
              <div className="p-4 bg-slate-950/40 border border-slate-850 rounded-2xl space-y-4 text-left">
                <h5 className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400 flex items-center gap-1.5">
                  <Sliders className="h-4 w-4 text-purple-400" />
                  Match Timings & Venue
                </h5>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Avg Match Duration</label>
                    <div className="relative">
                      <SmartNumberInput
                        min={1}
                        value={matchDuration}
                        onChange={handleManualDurationChange}
                        defaultValue={30}
                        clearableDefaults={[30, 15, 45, 60]}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-3 pr-8 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500 font-mono"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono text-slate-500">min</span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Match Break/Turnover</label>
                    <div className="relative">
                      <SmartNumberInput
                        min={0}
                        value={breakTime}
                        onChange={setBreakTime}
                        defaultValue={15}
                        clearableDefaults={[15, 0, 5, 10]}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-3 pr-8 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500 font-mono"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono text-slate-500">min</span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      {selectedPreset?.defaultStationLabel || "Stations"} Count
                    </label>
                    <SmartNumberInput
                      min={1}
                      value={stations}
                      onChange={setStations}
                      defaultValue={2}
                      clearableDefaults={[2, 1, 4, 8]}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500 font-mono"
                    />
                  </div>

                </div>

                {/* Estimate indicator and override badge */}
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 px-1">
                  <span>
                    {isDurationOverridden ? (
                      <span className="text-amber-400 flex items-center gap-1">
                        ⚠️ Manually overridden by user
                      </span>
                    ) : (
                      <span className="text-blue-400 flex items-center gap-1">
                        ✨ Estimated based on selected rules
                      </span>
                    )}
                  </span>
                  {isDurationOverridden && selectedPreset && (
                    <button
                      onClick={handleResetDurationToPreset}
                      className="text-blue-400 hover:text-blue-300 font-bold hover:underline bg-transparent"
                      type="button"
                    >
                      Reset to variant suggestion ({selectedPreset.ruleVariants.find(v => v.id === selectedRuleId)?.duration || selectedPreset.defaultDuration} min)
                    </button>
                  )}
                </div>

                <div className="flex items-start gap-2 p-3 bg-slate-950/40 rounded-xl border border-slate-900 text-[10px] text-slate-500 leading-relaxed text-left">
                  <MapPin className="h-3.5 w-3.5 text-slate-500 mt-0.5 shrink-0" />
                  <span>
                    <strong>Available {selectedPreset?.defaultStationLabel || "Stations"}:</strong> Setup capacity. Increasing this count lets you host more parallel matches and drastically reduces required calendar days.
                  </span>
                </div>
              </div>

            </div>

            {/* Right Column: Visual Calculations Summary & Blueprint Conversion (5 cols) */}
            <div className="lg:col-span-5 p-6 bg-slate-950/30 flex flex-col justify-between border-t lg:border-t-0 border-slate-800 lg:sticky lg:top-6 lg:self-start">
              
              <div className="space-y-5 text-left">
                <span className="text-[10px] font-mono font-bold tracking-widest text-blue-500 uppercase block">LIVE AUDIT REPORT</span>
                
                {/* Visual Header */}
                {selectedPreset && (
                  <div className="p-4 bg-slate-950 border border-slate-850 rounded-2xl text-left space-y-1">
                    <span className="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-widest block">SELECTED COMPETITION</span>
                    <h4 className="text-sm font-black text-slate-100 flex items-center gap-1.5">
                      <span>{selectedPreset.emoji}</span>
                      <span>{selectedPreset.name} Tournament Plan</span>
                    </h4>
                    <p className="text-[10px] text-slate-400 font-mono">
                      Rule Variant: <strong className="text-orange-400 font-bold">{ruleVariantLabel}</strong>
                    </p>
                  </div>
                )}

                {/* Calculations Box */}
                <div className="space-y-3 p-4 bg-slate-950/40 border border-slate-900 rounded-2xl">
                  
                  {/* Total Matches */}
                  <div className="flex justify-between items-center pb-2.5 border-b border-slate-900/50">
                    <span className="text-xs text-slate-400 font-medium">Total Matches Planned</span>
                    <span className="text-xs font-black text-slate-200 font-mono">
                      {results.totalMatches} {results.totalMatches === 1 ? 'Match' : 'Matches'}
                    </span>
                  </div>

                  {/* Swiss Rounds Detail */}
                  {results.swissRounds && (
                    <div className="flex justify-between items-center pb-2.5 border-b border-slate-900/50 text-slate-400">
                      <span className="text-[11px] font-medium pl-3">↳ Swiss Rounds Required</span>
                      <span className="text-xs font-bold font-mono text-slate-300">
                        {results.swissRounds} Rounds
                      </span>
                    </div>
                  )}

                  {/* Event Calendar Window */}
                  <div className="flex justify-between items-center pb-2.5 border-b border-slate-900/50">
                    <span className="text-xs text-slate-400 font-medium">Calendar Event Duration</span>
                    <span className="text-xs font-black text-slate-200 font-mono">
                      {results.eventDays} {results.eventDays === 1 ? 'Day' : 'Days'}
                    </span>
                  </div>

                  {/* Total Available Hours */}
                  <div className="flex justify-between items-center pb-2.5 border-b border-slate-900/50">
                    <span className="text-xs text-slate-400 font-medium">Total Operating Window</span>
                    <span className="text-xs font-black text-slate-200 font-mono">
                      {results.availableHours.toFixed(1)} Hours
                    </span>
                  </div>

                  {/* Total Required Hours */}
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-slate-400 font-medium">Est. Required Match Time</span>
                    <span className="text-xs font-black text-slate-200 font-mono">
                      {results.requiredHours.toFixed(1)} Hours
                    </span>
                  </div>
                </div>

                {/* Feasibility Alert Status Box */}
                <div className="space-y-2">
                  {results.feasibility === "Comfortable" && (
                    <div className="p-3.5 rounded-xl border border-emerald-900/40 bg-emerald-950/20 text-emerald-400 space-y-1">
                      <div className="flex items-center gap-1.5 font-black text-xs">
                        <CheckCircle className="h-4 w-4 shrink-0" />
                        Comfortable Timeline ✅
                      </div>
                      <p className="text-[10px] text-slate-400 leading-relaxed">
                        Your operating window is ample. You have plenty of extra time to handle delays or schedule breaks.
                      </p>
                    </div>
                  )}

                  {results.feasibility === "Tight" && (
                    <div className="p-3.5 rounded-xl border border-amber-900/40 bg-amber-950/20 text-amber-400 space-y-1">
                      <div className="flex items-center gap-1.5 font-black text-xs">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        Tight Timeline ⚠️
                      </div>
                      <p className="text-[10px] text-slate-400 leading-relaxed">
                        Your schedule has very little room for error. A minor delay in match times could push events past the scheduled daily end times.
                      </p>
                    </div>
                  )}

                  {results.feasibility === "Needs Adjustment" && (
                    <div className="p-3.5 rounded-xl border border-red-900/40 bg-red-950/20 text-red-400 space-y-1">
                      <div className="flex items-center gap-1.5 font-black text-xs">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        Needs Timeline Adjustment ❌
                      </div>
                      <p className="text-[10px] text-slate-400 leading-relaxed">
                        Error: The total required match runtime exceeds the available operating hours. Increase stations or daily hours to fit all matches.
                      </p>
                    </div>
                  )}
                </div>

                {/* CONVERSION SECTION (BLUEPRINT IS READY) */}
                <div className="p-4 bg-blue-950/35 border border-blue-900/45 rounded-2xl space-y-3 mt-4 text-left">
                  <div className="space-y-1">
                    <h5 className="text-xs font-black text-slate-100 flex items-center gap-1.5">
                      <Sparkles className="h-4 w-4 text-blue-400 animate-pulse" />
                      Your Tournament Blueprint is Ready
                    </h5>
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      Transform this calculated sport plan into an active live-bracket tournament with BracTrac!
                    </p>
                  </div>
                  <div className="flex flex-col gap-2 pt-1">
                    <button
                      onClick={handleCreateTournamentFromPlan}
                      className="w-full py-2.5 bg-gradient-to-r from-blue-700 to-indigo-700 hover:from-blue-800 hover:to-indigo-800 text-white text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 shadow-md shadow-blue-500/15 active:scale-[0.98] cursor-pointer"
                      type="button"
                    >
                      <Trophy className="h-3.5 w-3.5 text-blue-100" />
                      Create Tournament From This Plan
                    </button>
                    <button
                      onClick={handleAdjustPlan}
                      className="w-full py-2 bg-slate-900 hover:bg-slate-850 text-slate-300 border border-slate-800 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 active:scale-[0.98] cursor-pointer"
                      type="button"
                    >
                      <Sliders className="h-3.5 w-3.5 text-slate-400" />
                      Adjust Plan
                    </button>
                  </div>
                </div>

              </div>

              {/* Bottom Disclaimer */}
              <div className="pt-4 border-t border-slate-800/80 mt-5 flex items-start gap-2 text-[9px] text-slate-500 text-left">
                <Info className="h-3.5 w-3.5 text-slate-500 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  This is a standalone game intelligence planner. Calculations are for simulation only and will not modify current tournaments.
                </p>
              </div>

            </div>

          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between p-5 bg-slate-950/40 border-t border-slate-800">
          <div>
            {!isBlueprintSubmitted && step === 2 && (
              <button
                onClick={() => setStep(1)}
                className="px-4 py-2 hover:bg-slate-800 text-slate-400 hover:text-slate-200 text-xs font-bold rounded-xl transition cursor-pointer"
                type="button"
              >
                ← Back to Games
              </button>
            )}
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-slate-900 hover:bg-slate-850 active:scale-[0.98] border border-slate-800 text-xs font-bold rounded-xl text-slate-300 hover:text-slate-100 transition cursor-pointer"
            type="button"
          >
            Close Planner
          </button>
        </div>

      </div>
    </div>
  </div>
  );
};
