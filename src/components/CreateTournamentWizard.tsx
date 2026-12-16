/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Crown,
  Disc,
  Flame,
  Gamepad2,
  Globe,
  Grid,
  HelpCircle,
  Home,
  Layers,
  ListOrdered,
  MapPin,
  Plus,
  Search,
  Settings2,
  Shield,
  Skull,
  Smartphone,
  Sparkles,
  Star,
  Swords,
  Target,
  Timer,
  Trash2,
  Trophy,
  Users,
  X,
  Zap,
  Coins,
  Activity,
} from "lucide-react";
import {
  GrandFinalFormat,
  ROUND_ROBIN_TIEBREAKER_OPTIONS,
  RoundRobinTiebreakerMethod,
  ScoreRule,
  Tournament,
  TournamentFormat,
  TournamentStatus,
  getStageTiebreakers,
  normalizeRoundRobinTiebreakers,
  withStageTiebreakers,
} from "../types";
import { CompetitionMode, GameMetadata, gameMatchesCategory } from "../data/gameCatalog";
import { resolveGameRules } from "../utils/gameRules";
import { FEATURE_FLAGS } from "../utils/featureFlags";
import { isOnlineOrEsportsTournament } from "../utils/tournamentResourceRules";
import { SmartNumberInput } from "./SmartNumberInput";
import { useGameCatalog } from "../hooks/useGameCatalog";

export interface CreateTournamentWizardProps {
  isOrganizer: boolean;
  onCreateTournament: (newTourney: Tournament) => void | Promise<void>;
  onSystemLog: (text: string) => void;
  onCancel: () => void;
  onCreated?: () => void;
}

export type WizardStep = 1 | 2 | 3;

export const WIZARD_STEPS: Array<{
  step: WizardStep;
  title: string;
  subtitle: string;
}> = [
  {
    step: 1,
    title: "Tournament Basics",
    subtitle: "Name, game & location",
  },
  {
    step: 2,
    title: "Format & Structure",
    subtitle: "Bracket, entries & stages",
  },
  {
    step: 3,
    title: "Registration & Rules",
    subtitle: "Dates, access & scoring",
  },
];

const FORMAT_DETAILS: Record<
  string,
  { label: string; shortDesc: string; hint?: string }
> = {
  [TournamentFormat.SINGLE_ELIMINATION]: {
    label: "Single Elimination",
    shortDesc: "Knockout bracket — lose once and you're eliminated.",
  },
  [TournamentFormat.DOUBLE_ELIMINATION]: {
    label: "Double Elimination",
    shortDesc: "Winners & Losers brackets — players get a second chance.",
    hint: "Supports 4 or 8 entries",
  },
  [TournamentFormat.ROUND_ROBIN]: {
    label: "Round Robin",
    shortDesc: "League table where every participant plays everyone else.",
  },
  [TournamentFormat.SWISS]: {
    label: "Swiss",
    shortDesc: "Paired rounds matching players with similar records.",
  },
  [TournamentFormat.GROUP_STAGE_PLAYOFFS]: {
    label: "Group Stage + Playoffs",
    shortDesc: "Round-robin pools followed by a knockout playoff bracket.",
  },
  [TournamentFormat.MULTI_STAGE]: {
    label: "Multi-Stage",
    shortDesc: "Custom multi-phase pipeline with advancement rules.",
  },
  [TournamentFormat.BATTLE_ROYALE]: {
    label: "Battle Royale",
    shortDesc: "Lobby survival & rank placement scoring format.",
  },
};

const ALL_ORDERED_FORMATS: TournamentFormat[] = [
  TournamentFormat.SINGLE_ELIMINATION,
  TournamentFormat.DOUBLE_ELIMINATION,
  TournamentFormat.ROUND_ROBIN,
  TournamentFormat.SWISS,
  TournamentFormat.GROUP_STAGE_PLAYOFFS,
  TournamentFormat.MULTI_STAGE,
  TournamentFormat.BATTLE_ROYALE,
];

type GameFilterTab = "ALL" | "ESPORTS" | "SPORTS" | "BOARD_CARD" | "CUSTOM";

function renderGameIcon(iconName?: string) {
  switch (iconName) {
    case "Swords":
      return <Swords className="h-4 w-4" />;
    case "Sparkles":
      return <Sparkles className="h-4 w-4" />;
    case "Shield":
      return <Shield className="h-4 w-4" />;
    case "Zap":
      return <Zap className="h-4 w-4" />;
    case "Flame":
      return <Flame className="h-4 w-4" />;
    case "Compass":
      return <Compass className="h-4 w-4" />;
    case "Target":
      return <Target className="h-4 w-4" />;
    case "Skull":
      return <Skull className="h-4 w-4" />;
    case "Smartphone":
      return <Smartphone className="h-4 w-4" />;
    case "Crown":
      return <Crown className="h-4 w-4" />;
    case "Home":
      return <Home className="h-4 w-4" />;
    case "Star":
      return <Star className="h-4 w-4" />;
    case "Gamepad2":
      return <Gamepad2 className="h-4 w-4" />;
    case "Coins":
      return <Coins className="h-4 w-4" />;
    case "Layers":
      return <Layers className="h-4 w-4" />;
    case "Fist":
      return <Swords className="h-4 w-4" />;
    case "Timer":
      return <Timer className="h-4 w-4" />;
    case "Disc":
      return <Disc className="h-4 w-4" />;
    case "Grid":
      return <Grid className="h-4 w-4" />;
    case "Trophy":
      return <Trophy className="h-4 w-4" />;
    case "Activity":
      return <Activity className="h-4 w-4" />;
    default:
      return <Gamepad2 className="h-4 w-4" />;
  }
}

export interface RoundRobinTiebreakerSelectorProps {
  value: readonly string[];
  onChange: (next: RoundRobinTiebreakerMethod[]) => void;
  disabled?: boolean;
  stageLabel?: string;
  idPrefix?: string;
  compact?: boolean;
}

export const RoundRobinTiebreakerSelector: React.FC<RoundRobinTiebreakerSelectorProps> = ({
  value,
  onChange,
  disabled = false,
  stageLabel,
  idPrefix = "rr-tiebreaker",
  compact = false,
}) => {
  const selected = React.useMemo(() => normalizeRoundRobinTiebreakers(value), [value]);
  const optionMap = React.useMemo(
    () => new Map(ROUND_ROBIN_TIEBREAKER_OPTIONS.map((opt) => [opt.value, opt])),
    []
  );
  const availableOptions = React.useMemo(
    () => ROUND_ROBIN_TIEBREAKER_OPTIONS.filter((opt) => !selected.includes(opt.value)),
    [selected]
  );

  const handleAdd = (criterion: RoundRobinTiebreakerMethod) => {
    if (disabled || selected.includes(criterion)) return;
    onChange([...selected, criterion]);
  };

  const handleRemove = (index: number) => {
    if (disabled) return;
    onChange(selected.filter((_, i) => i !== index));
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    if (disabled) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= selected.length) return;
    const next = [...selected];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    onChange(next);
  };

  const handleClear = () => {
    if (disabled || selected.length === 0) return;
    onChange([]);
  };

  return (
    <div
      className={`space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 ${
        compact ? "p-3" : "p-4"
      } text-left`}
      id={`${idPrefix}-container`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
            <ListOrdered className="h-3.5 w-3.5 text-orange-400 shrink-0" />
            <span>
              Round Robin Tiebreakers{stageLabel ? ` · ${stageLabel}` : ""}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 leading-snug">
            <strong className="text-slate-200">Points</strong> are automatically primary. Add and order optional secondary criteria below.
          </p>
        </div>
        {selected.length > 0 && !disabled && (
          <button
            type="button"
            onClick={handleClear}
            className="self-start sm:self-auto px-2.5 py-1 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-[11px] font-semibold text-slate-300 transition cursor-pointer shrink-0"
            id={`${idPrefix}-clear-btn`}
          >
            Clear All (Points Only)
          </button>
        )}
      </div>

      {/* Selected Ordered List */}
      <div className="space-y-1.5">
        {selected.length === 0 ? (
          <div
            className="rounded-lg border border-dashed border-slate-800 bg-slate-900/40 px-3 py-2.5 text-[11px] text-slate-400"
            id={`${idPrefix}-empty-state`}
          >
            <span className="font-semibold text-slate-200 block">
              Points only (no secondary tiebreakers)
            </span>
            <span>
              Participants with equal points remain tied unless you add tiebreakers below.
            </span>
          </div>
        ) : (
          <div className="space-y-1.5" id={`${idPrefix}-selected-list`}>
            {selected.map((criterion, index) => {
              const meta = optionMap.get(criterion);
              return (
                <div
                  key={criterion}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2"
                  id={`${idPrefix}-selected-item-${criterion}`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="h-5 w-5 rounded bg-orange-500/15 border border-orange-500/40 text-orange-300 text-[11px] font-mono font-bold flex items-center justify-center shrink-0">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-100 truncate">
                        {meta?.label || criterion}
                      </div>
                      {!compact && meta?.description && (
                        <div className="text-[10px] text-slate-400 truncate">
                          {meta.description}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={disabled || index === 0}
                      onClick={() => handleMove(index, -1)}
                      title="Move Up"
                      aria-label={`Move ${meta?.label || criterion} up`}
                      className="p-1.5 rounded-lg border border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
                      id={`${idPrefix}-up-${criterion}`}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled || index === selected.length - 1}
                      onClick={() => handleMove(index, 1)}
                      title="Move Down"
                      aria-label={`Move ${meta?.label || criterion} down`}
                      className="p-1.5 rounded-lg border border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
                      id={`${idPrefix}-down-${criterion}`}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => handleRemove(index)}
                      title="Remove tiebreaker"
                      aria-label={`Remove ${meta?.label || criterion}`}
                      className="p-1.5 rounded-lg border border-slate-800 bg-slate-950 text-red-400 hover:border-red-900/60 hover:bg-red-950/30 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
                      id={`${idPrefix}-remove-${criterion}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Available Criteria */}
      {!disabled && (
        <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
          <span className="text-[11px] font-semibold text-slate-400 block">
            {availableOptions.length > 0
              ? "Add Tiebreaker Criterion (in priority order):"
              : "All tiebreaker criteria added."}
          </span>
          {availableOptions.length > 0 && (
            <div className="flex flex-wrap gap-1.5" id={`${idPrefix}-available-list`}>
              {availableOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleAdd(opt.value)}
                  title={opt.description}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:border-orange-500/60 hover:bg-slate-800/80 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
                  id={`${idPrefix}-add-${opt.value}`}
                >
                  <Plus className="h-3 w-3 text-orange-400" />
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const CreateTournamentWizard: React.FC<CreateTournamentWizardProps> = ({
  isOrganizer,
  onCreateTournament,
  onSystemLog,
  onCancel,
  onCreated,
}) => {
  const { games: gameCatalog } = useGameCatalog();

  // Wizard Step Navigation
  const [currentStep, setCurrentStep] = React.useState<WizardStep>(1);
  const [showAdvancedStructure, setShowAdvancedStructure] = React.useState(false);
  const [showAdvancedRules, setShowAdvancedRules] = React.useState(false);

  // Step 1: Basics State
  const [name, setName] = React.useState("");
  const [gameFilterTab, setGameFilterTab] = React.useState<GameFilterTab>("ALL");
  const [searchGameQuery, setSearchGameQuery] = React.useState("");
  const [selectedGame, setSelectedGame] = React.useState<GameMetadata | null>(null);
  const [isCustomGame, setIsCustomGame] = React.useState(false);
  const [category, setCategory] = React.useState<"SPORTS" | "ESPORTS">("ESPORTS");
  const [selectedSport, setSelectedSport] = React.useState<string>("");
  const [selectedEsport, setSelectedEsport] = React.useState<string>("");
  const [customGameName, setCustomGameName] = React.useState("");
  const [selectedCompetitionMode, setSelectedCompetitionMode] = React.useState<CompetitionMode | null>(null);
  const [description, setDescription] = React.useState("");

  // Event mode & location/platform details (preserved safely via metadata.venue + isOnline/venue/location)
  const [eventMode, setEventMode] = React.useState<"online" | "offline">("online");
  const [eventModeManuallySet, setEventModeManuallySet] = React.useState(false);
  const [locationOrPlatform, setLocationOrPlatform] = React.useState("");
  const [discordLink, setDiscordLink] = React.useState("");

  // Step 2: Format & Structure State
  const [format, setFormat] = React.useState<TournamentFormat>(
    TournamentFormat.SINGLE_ELIMINATION
  );
  const [showAllFormats, setShowAllFormats] = React.useState(false);
  const [type, setType] = React.useState<"Individual" | "Team">("Individual");
  const [maxParticipantsInput, setMaxParticipantsInput] = React.useState("8");
  const [minTeamSize, setMinTeamSize] = React.useState(1);
  const [teamSize, setTeamSize] = React.useState(5);
  const [substituteLimit, setSubstituteLimit] = React.useState(0);
  const [seedingMethod, setSeedingMethod] = React.useState<
    "Random" | "Registration Order" | "Manual"
  >("Random");
  const [grandFinalFormat, setGrandFinalFormat] =
    React.useState<GrandFinalFormat>("single");

  // Group Stage Config
  const [groupSetupType, setGroupSetupType] = React.useState<
    "single" | "auto" | "custom"
  >("auto");
  const [numGroups, setNumGroups] = React.useState<number>(2);
  const [qualifiersPerGroup, setQualifiersPerGroup] = React.useState<number>(2);

  // Single-Stage Round Robin Tiebreaker Config
  const [roundRobinTiebreakers, setRoundRobinTiebreakers] = React.useState<
    RoundRobinTiebreakerMethod[]
  >([]);

  // Multi-Stage Pipeline Builder
  const [pipelineStages, setPipelineStages] = React.useState<any[]>([
    {
      name: "Group Stage (Phase 1)",
      format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
      options: { groupCount: 4, roundRobinType: "single", qualificationCount: 2 },
    },
    {
      name: "Playoffs (Phase 2)",
      format: TournamentFormat.SINGLE_ELIMINATION,
      options: { qualificationCount: 8 },
    },
  ]);

  // Step 3: Registration & Rules State
  const [startDate, setStartDate] = React.useState(
    () => new Date().toISOString().split("T")[0]
  );
  const [isRegistrationOpen, setIsRegistrationOpen] = React.useState(true);
  const [isPublic, setIsPublic] = React.useState(true);
  const [registrationType, setRegistrationType] = React.useState<
    "public" | "private" | "approval"
  >("public");
  const [inviteCode, setInviteCode] = React.useState(() =>
    Math.random().toString(36).substring(2, 8).toUpperCase()
  );
  const [registrationStartDate, setRegistrationStartDate] = React.useState("");
  const [registrationEndDate, setRegistrationEndDate] = React.useState("");
  const [waitlistEnabled, setWaitlistEnabled] = React.useState(false);

  // Check-In
  const [checkInEnabled, setCheckInEnabled] = React.useState(true);
  const [checkInDeadline, setCheckInDeadline] = React.useState("");
  const [removeUncheckedOnCheckInClose, setRemoveUncheckedOnCheckInClose] =
    React.useState(false);

  // Match Rules & Scoring
  const [supportsBestOf, setSupportsBestOf] = React.useState(true);
  const [scoreRule, setScoreRule] = React.useState<ScoreRule>("BEST_OF_SERIES");
  const [defaultMatchFormat, setDefaultMatchFormat] = React.useState<
    "BO1" | "BO3" | "BO5" | "Single Match"
  >("BO3");
  const [useBO5GrandFinal, setUseBO5GrandFinal] = React.useState(false);
  const [scoreReporting, setScoreReporting] = React.useState<
    "ORGANIZER_ONLY" | "BOTH_PLAYERS" | "CAPTAIN_ONLY" | "OFFICIAL_ONLY"
  >("ORGANIZER_ONLY");
  const [requireScreenshotEvidence, setRequireScreenshotEvidence] =
    React.useState(false);
  const [rulesNotes, setRulesNotes] = React.useState("");
  const [streamLink, setStreamLink] = React.useState("");

  // Submission / Error State
  const [formError, setFormError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const isSubmittingRef = React.useRef(false);
  const allowSubmitRef = React.useRef(false);

  // Unsaved-changes guard while creation form is open
  React.useEffect(() => {
    const isDirty =
      name.trim() !== "" ||
      selectedGame !== null ||
      isCustomGame ||
      selectedSport !== "" ||
      selectedEsport !== "" ||
      customGameName !== "" ||
      description.trim() !== "" ||
      locationOrPlatform.trim() !== "";
    (window as any).bcHasUnsavedChanges = isDirty;
    return () => {
      (window as any).bcHasUnsavedChanges = false;
    };
  }, [
    name,
    selectedGame,
    isCustomGame,
    selectedSport,
    selectedEsport,
    customGameName,
    description,
    locationOrPlatform,
  ]);

  // Filtered games for Step 1 picker
  const filteredGames = React.useMemo(() => {
    const q = searchGameQuery.trim().toLowerCase();
    return gameCatalog.filter((g) => {
      if (gameFilterTab === "ESPORTS" && !gameMatchesCategory(g, "Esports")) return false;
      if (gameFilterTab === "SPORTS" && !gameMatchesCategory(g, "Sports")) return false;
      if (
        gameFilterTab === "BOARD_CARD" &&
        !gameMatchesCategory(g, "Board Games") &&
        !gameMatchesCategory(g, "Card Games")
      ) {
        return false;
      }
      if (gameFilterTab === "CUSTOM") return false;
      if (!q) return true;
      return (
        g.name.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q) ||
        (g.secondaryCategories || []).some((c) => c.toLowerCase().includes(q)) ||
        (g.platform || "").toLowerCase().includes(q)
      );
    });
  }, [gameCatalog, gameFilterTab, searchGameQuery]);

  // Select a catalog game and apply canonical defaults
  const handleSelectCatalogGame = (game: GameMetadata) => {
    setFormError(null);
    setIsCustomGame(false);
    setSelectedGame(game);
    setCustomGameName("");

    const preferBoardOrSport =
      (gameFilterTab === "BOARD_CARD" &&
        (gameMatchesCategory(game, "Board Games") || gameMatchesCategory(game, "Card Games"))) ||
      (gameFilterTab === "SPORTS" && gameMatchesCategory(game, "Sports"));

    const effectiveCategory = preferBoardOrSport
      ? "SPORTS"
      : gameFilterTab === "ESPORTS" && gameMatchesCategory(game, "Esports")
      ? "ESPORTS"
      : game.category === "Esports"
      ? "ESPORTS"
      : "SPORTS";

    if (effectiveCategory === "ESPORTS") {
      setCategory("ESPORTS");
      setSelectedEsport(game.name);
      setSelectedSport("");
    } else {
      setCategory("SPORTS");
      setSelectedSport(game.name);
      setSelectedEsport("");
    }

    if (!eventModeManuallySet) {
      const onlineDefault = isOnlineOrEsportsTournament({
        category: effectiveCategory,
        game: game.name,
      });
      setEventMode(onlineDefault ? "online" : "offline");
    }

    // Competition Mode & Roster Type defaults
    if (game.competitionModes && game.competitionModes.length > 0) {
      const defaultMode = game.competitionModes[0];
      setSelectedCompetitionMode(defaultMode);
      const nextType = defaultMode.teamBased ? "Team" : "Individual";
      setType(nextType);
      setMinTeamSize(defaultMode.playersPerEntry);
      setTeamSize(defaultMode.playersPerEntry);
      if (nextType === "Individual" && scoreReporting === "CAPTAIN_ONLY") {
        setScoreReporting("BOTH_PLAYERS");
      }
    } else {
      const nextType = game.playerType === "TEAM" ? "Team" : "Individual";
      setType(nextType);
      const dSize = game.defaultTeamSize || (nextType === "Team" ? 5 : 1);
      setMinTeamSize(game.minTeamSize ?? dSize);
      setTeamSize(dSize);
      setSelectedCompetitionMode({
        name: nextType === "Team" ? `${dSize}v${dSize}` : "Individual",
        playersPerEntry: dSize,
        teamBased: nextType === "Team",
      });
      if (nextType === "Individual" && scoreReporting === "CAPTAIN_ONLY") {
        setScoreReporting("BOTH_PLAYERS");
      }
    }

    // Substitute defaults sourced from game catalog metadata
    setSubstituteLimit(game.defaultSubstituteLimit ?? 0);

    // Compatible Format default
    const supported = game.supportedFormats || [];
    if (supported.length > 0 && !supported.includes(format)) {
      setFormat(supported[0]);
    }

    // Canonical Scoring & Series rules
    setSupportsBestOf(game.supportsBestOf);
    setDefaultMatchFormat(game.defaultMatchFormat);
    setScoreRule(game.scoreRule);
    if (!game.supportsBestOf) {
      setUseBO5GrandFinal(false);
    }
  };

  // Switch to Custom Game mode
  const handleSelectCustomMode = (preferredCategory?: "ESPORTS" | "SPORTS") => {
    const nextCat = preferredCategory || category;
    setFormError(null);
    setSelectedGame(null);
    setIsCustomGame(true);
    setGameFilterTab("CUSTOM");
    setCategory(nextCat);

    if (nextCat === "ESPORTS") {
      setSelectedEsport("Other Esport");
      setSelectedSport("");
      setSupportsBestOf(true);
      setDefaultMatchFormat("BO3");
      setScoreRule("BEST_OF_SERIES");
      if (!eventModeManuallySet) setEventMode("online");
    } else {
      setSelectedSport("Other Sport");
      setSelectedEsport("");
      setSupportsBestOf(false);
      setDefaultMatchFormat("Single Match");
      setScoreRule("NUMERIC_SCORE");
      if (!eventModeManuallySet) setEventMode("offline");
    }

    setSelectedCompetitionMode(null);
  };

  // Pipeline helpers for Multi-Stage
  const handleAddPipelineStage = () => {
    setPipelineStages((prev) => [
      ...prev,
      {
        name: `Stage ${prev.length + 1}`,
        format: TournamentFormat.SINGLE_ELIMINATION,
        participantSource: "previous_stage",
        qualificationRule: "top_4",
        qualificationCount: 4,
        options: { qualificationCount: 4 },
      },
    ]);
  };

  const handleRemovePipelineStage = (idx: number) => {
    if (pipelineStages.length <= 1) return;
    setPipelineStages((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUpdatePipelineStage = (idx: number, field: string, value: any) => {
    setPipelineStages((prev) =>
      prev.map((s, i) => {
        if (i !== idx) return s;
        if (field === "format") {
          let options: Record<string, any> = {};
          let stageOptions: Record<string, any> | undefined = undefined;
          if (value === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
            options = {
              groupCount: 4,
              roundRobinType: "single",
              qualificationCount: 2,
            };
          } else if (value === TournamentFormat.SWISS) {
            options = { swissRounds: 5, qualificationCount: 8 };
          } else if (value === TournamentFormat.ROUND_ROBIN) {
            options = { qualificationCount: s.qualificationCount || 4, tiebreakers: [] };
            stageOptions = { tiebreakers: [] };
          } else {
            options = { qualificationCount: 4 };
          }
          return { ...s, format: value, options, stageOptions };
        }
        if (field === "stageOptions.tiebreakers") {
          return withStageTiebreakers(s, value);
        }
        if (field.startsWith("options.")) {
          const optKey = field.split(".")[1];
          return {
            ...s,
            options: {
              ...s.options,
              [optKey]: value,
            },
          };
        }
        return { ...s, [field]: value };
      })
    );
  };

  const resolvedFinalGameName = React.useMemo(() => {
    if (isCustomGame) {
      return customGameName.trim();
    }
    if (category === "ESPORTS") {
      return selectedEsport === "Other Esport"
        ? customGameName.trim()
        : selectedEsport;
    }
    return selectedSport === "Other Sport"
      ? customGameName.trim()
      : selectedSport;
  }, [
    isCustomGame,
    customGameName,
    category,
    selectedEsport,
    selectedSport,
  ]);

  const validateStep1 = (): string | null => {
    if (!name.trim()) {
      return "Tournament name is required.";
    }
    if (!resolvedFinalGameName) {
      return isCustomGame
        ? "Please enter a name for your custom game or sport."
        : "Please select a Sport, Game, or Custom Game.";
    }
    return null;
  };

  const validateStep2 = (): string | null => {
    const parsedMax = parseInt(maxParticipantsInput, 10);
    if (isNaN(parsedMax) || parsedMax < 2) {
      return "Maximum entries must be a positive integer greater than or equal to 2.";
    }
    if (
      format === TournamentFormat.DOUBLE_ELIMINATION &&
      parsedMax !== 4 &&
      parsedMax !== 8
    ) {
      return "Double Elimination supports 4 or 8 participants. Please adjust Max Entries.";
    }
    if (format === TournamentFormat.MULTI_STAGE && pipelineStages.length === 0) {
      return "Multi-Stage tournaments require at least 1 configured stage.";
    }
    return null;
  };

  const goToStep = (targetStep: WizardStep) => {
    setFormError(null);
    if (targetStep <= currentStep) {
      setCurrentStep(targetStep);
      return;
    }
    if (currentStep === 1) {
      const err1 = validateStep1();
      if (err1) {
        setFormError(err1);
        return;
      }
      if (targetStep === 3) {
        const err2 = validateStep2();
        if (err2) {
          setCurrentStep(2);
          setFormError(err2);
          return;
        }
      }
    } else if (currentStep === 2 && targetStep === 3) {
      const err2 = validateStep2();
      if (err2) {
        setFormError(err2);
        return;
      }
    }
    setCurrentStep(targetStep);
  };

  // Formats to show in Step 2 (recommended for game first, or all 7 formats)
  const visibleFormats = React.useMemo(() => {
    if (!FEATURE_FLAGS.ENABLE_ADVANCED_FORMATS) {
      return [TournamentFormat.SINGLE_ELIMINATION];
    }
    if (
      !showAllFormats &&
      selectedGame &&
      Array.isArray(selectedGame.supportedFormats) &&
      selectedGame.supportedFormats.length > 0
    ) {
      const recommended = [...selectedGame.supportedFormats];
      if (!recommended.includes(format)) {
        recommended.push(format);
      }
      return recommended;
    }
    return ALL_ORDERED_FORMATS;
  }, [selectedGame, showAllFormats, format]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentStep !== 3 || !allowSubmitRef.current) {
      allowSubmitRef.current = false;
      return;
    }
    allowSubmitRef.current = false;
    if (isSubmittingRef.current || isSubmitting) {
      return;
    }
    setFormError(null);

    const err1 = validateStep1();
    if (err1) {
      setCurrentStep(1);
      setFormError(err1);
      return;
    }

    if (!isOrganizer) {
      setFormError("Permission Denied: Only Organizers can create tournaments.");
      return;
    }

    const err2 = validateStep2();
    if (err2) {
      setCurrentStep(2);
      setFormError(err2);
      return;
    }

    if (!startDate) {
      setFormError("Please choose a tournament start date.");
      return;
    }

    const parsedMaxParticipants = parseInt(maxParticipantsInput, 10);

    const singleStageNormalizedTiebreakers = normalizeRoundRobinTiebreakers(roundRobinTiebreakers);
    const configuredStages =
      format === TournamentFormat.MULTI_STAGE
        ? pipelineStages.map((stage, idx) => {
            const baseStage = {
              id: `stage-${idx}-${Date.now()}`,
              name: stage.name,
              order: idx + 1,
              format: stage.format,
              status: TournamentStatus.SETUP,
              participantSource:
                stage.participantSource ||
                (idx === 0 ? "registration_pool" : "previous_stage"),
              qualificationRule: stage.qualificationRule || "top_4",
              qualificationCount: stage.qualificationCount || 4,
              options: {
                ...stage.options,
                qualificationCount: stage.qualificationCount || 4,
              },
            };
            return stage.format === TournamentFormat.ROUND_ROBIN
              ? withStageTiebreakers(baseStage, getStageTiebreakers(stage))
              : baseStage;
          })
        : format === TournamentFormat.ROUND_ROBIN
        ? [
            withStageTiebreakers(
              {
                id: `stage-0-${Date.now()}`,
                name: "Stage 1",
                order: 1,
                format: TournamentFormat.ROUND_ROBIN,
                status: TournamentStatus.SETUP,
                participantSource: "registration_pool" as const,
                options: {},
              },
              singleStageNormalizedTiebreakers
            ),
          ]
        : undefined;

    const canonical = resolveGameRules(
      resolvedFinalGameName,
      category,
      supportsBestOf,
      defaultMatchFormat,
      scoreRule
    );
    const resolvedCategory = canonical.category;
    const resolvedSupportsBestOf = isCustomGame ? supportsBestOf : canonical.supportsBestOf;
    const resolvedScoreRule = isCustomGame ? scoreRule : canonical.scoreRule;
    const resolvedDefaultMatchFormat = resolvedSupportsBestOf
      ? defaultMatchFormat || canonical.defaultMatchFormat
      : "Single Match";
    const resolvedUseBO5GrandFinal = resolvedSupportsBestOf
      ? useBO5GrandFinal
      : false;

    // Encode venue / platform safely into whitelisted CreateTournamentMetadataDto fields
    const trimmedLoc = locationOrPlatform.trim();
    const isOnlineEvent = eventMode === "online";
    const resolvedMetadataVenue = isOnlineEvent
      ? trimmedLoc
        ? /online|remote|virtual|discord|twitch|internet/i.test(trimmedLoc)
          ? trimmedLoc
          : `Online · ${trimmedLoc}`
        : "Online"
      : trimmedLoc || undefined;

    const newTourney: Tournament = {
      id: `tourney-${Date.now()}`,
      name: name.trim(),
      game: canonical.name || resolvedFinalGameName,
      competitionMode: selectedCompetitionMode?.name,
      category: resolvedCategory,
      supportsBestOf: resolvedSupportsBestOf,
      scoreRule: resolvedScoreRule,
      defaultMatchFormat: resolvedDefaultMatchFormat,
      useBO5GrandFinal: resolvedUseBO5GrandFinal,
      seedingMethod,
      format,
      grandFinalFormat:
        format === TournamentFormat.DOUBLE_ELIMINATION
          ? grandFinalFormat
          : undefined,
      type,
      tournamentType: type === "Team" ? "TEAM" : "INDIVIDUAL",
      maxParticipants: parsedMaxParticipants,
      isRegistrationOpen,
      isPublic,
      isOnline: isOnlineEvent,
      venue: resolvedMetadataVenue,
      location: !isOnlineEvent ? trimmedLoc || undefined : undefined,
      startDate: new Date(startDate).toDateString(),
      description: description.trim(),
      rules: rulesNotes.trim() || undefined,
      discordLink: discordLink.trim() || undefined,
      streamLink: streamLink.trim() || undefined,
      metadata: {
        ...(resolvedMetadataVenue ? { venue: resolvedMetadataVenue } : {}),
        ...(discordLink.trim() ? { discordUrl: discordLink.trim() } : {}),
        ...(streamLink.trim() ? { streamUrl: streamLink.trim() } : {}),
        ...(rulesNotes.trim() ? { rules: rulesNotes.trim() } : {}),
      },
      status: TournamentStatus.SETUP,
      organizerName: "Organizer",
      announcements: [],
      participants: [],
      rounds: [],
      stages: configuredStages,
      ...(format === TournamentFormat.ROUND_ROBIN
        ? { stageOptions: { tiebreakers: singleStageNormalizedTiebreakers } }
        : {}),
      currentStageId:
        format === TournamentFormat.MULTI_STAGE
          ? configuredStages?.[0]?.id
          : undefined,

      // Registration & Check-In
      registrationType,
      inviteCode: registrationType === "private" ? inviteCode : undefined,
      registrationStartDate,
      registrationEndDate,
      waitlistEnabled,
      minTeamSize: type === "Team" ? minTeamSize : undefined,
      teamSize: type === "Team" ? teamSize : undefined,
      substituteLimit: type === "Team" ? substituteLimit : undefined,
      checkInEnabled,
      checkInDeadline: checkInEnabled ? checkInDeadline : undefined,
      removeUncheckedOnCheckInClose: checkInEnabled
        ? removeUncheckedOnCheckInClose
        : undefined,

      // Group Setup
      groupSetupType:
        format === TournamentFormat.GROUP_STAGE_PLAYOFFS
          ? groupSetupType
          : undefined,
      numGroups:
        format === TournamentFormat.GROUP_STAGE_PLAYOFFS
          ? groupSetupType === "single"
            ? 1
            : numGroups
          : undefined,
      qualifiersPerGroup:
        format === TournamentFormat.GROUP_STAGE_PLAYOFFS
          ? qualifiersPerGroup
          : undefined,

      // Score Reporting & Verification
      scoreReporting,
      requireOfficialApproval:
        scoreReporting !== "ORGANIZER_ONLY" &&
        scoreReporting !== "OFFICIAL_ONLY",
      requireScreenshotEvidence,
      ruleSet: {
        matchFormat: resolvedDefaultMatchFormat,
        scoreReporting,
        requireOfficialApproval:
          scoreReporting !== "ORGANIZER_ONLY" &&
          scoreReporting !== "OFFICIAL_ONLY",
        requireScreenshotEvidence,
      },
    };

    try {
      isSubmittingRef.current = true;
      setIsSubmitting(true);
      await onCreateTournament(newTourney);
      onSystemLog(
        `Created new tournament: "${name.trim()}" [${format}] for ${
          canonical.name || resolvedFinalGameName
        } (${resolvedCategory}) with scoring system ${resolvedScoreRule}`
      );
      if (onCreated) onCreated();
    } catch (err: any) {
      console.error("[CreateTournamentWizard] Backend creation error:", err);
      setFormError(
        err?.message || "Failed to create tournament on the live backend."
      );
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="border border-slate-800 bg-slate-950 p-5 sm:p-6 rounded-3xl space-y-6 max-w-3xl mx-auto text-left"
      id="create-tournament-form-container"
    >
      {/* Guided 3-Step Indicator */}
      <nav aria-label="Tournament creation steps" className="border-b border-slate-800/80 pb-5">
        <ol className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {WIZARD_STEPS.map(({ step, title, subtitle }) => {
            const isActive = currentStep === step;
            const isCompleted = currentStep > step;
            return (
              <li key={step}>
                <button
                  type="button"
                  onClick={() => goToStep(step)}
                  className={`w-full flex items-center gap-3 p-3 rounded-2xl border text-left transition cursor-pointer ${
                    isActive
                      ? "bg-orange-500/10 border-orange-500/70 text-slate-100"
                      : isCompleted
                      ? "bg-emerald-950/20 border-emerald-800/50 text-slate-200 hover:border-emerald-700"
                      : "bg-slate-900/40 border-slate-800/80 text-slate-400 hover:border-slate-700"
                  }`}
                  id={`wizard-step-tab-${step}`}
                  aria-current={isActive ? "step" : undefined}
                >
                  <span
                    className={`h-7 w-7 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 font-mono ${
                      isActive
                        ? "bg-orange-700 text-white"
                        : isCompleted
                        ? "bg-emerald-700 text-white"
                        : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {isCompleted ? <Check className="h-3.5 w-3.5" /> : step}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{title}</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {subtitle}
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <form
        onSubmit={handleSubmit}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.target as HTMLElement)?.tagName === "INPUT") {
            e.preventDefault();
          }
        }}
        className="space-y-6"
      >
        {/* ================= STEP 1: TOURNAMENT BASICS ================= */}
        {currentStep === 1 && (
          <div className="space-y-5 animate-fadeIn" id="wizard-step-1-basics">
            {/* 1. Tournament Name */}
            <div className="space-y-1.5">
              <label
                htmlFor="new-tourney-name"
                className="text-xs font-bold text-slate-200 flex items-center justify-between"
              >
                <span>Tournament Name *</span>
                <span className="text-[11px] font-normal text-slate-400">
                  Displayed on brackets & public pages
                </span>
              </label>
              <input
                type="text"
                placeholder="e.g. Valorant Masters or City Badminton Open"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (formError) setFormError(null);
                }}
                className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-orange-500 transition"
                id="new-tourney-name"
              />
            </div>

            {/* 2. Game / Sport Selection */}
            <div className="space-y-3 bg-slate-900/40 border border-slate-800/80 rounded-2xl p-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-slate-200 block">
                    Game / Sport *
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Select a title for smart defaults, or create a custom competition.
                  </span>
                </div>
                {resolvedFinalGameName && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-300 bg-orange-500/10 border border-orange-500/30 px-2.5 py-1 rounded-lg self-start sm:self-auto">
                    <Trophy className="h-3.5 w-3.5" />
                    {resolvedFinalGameName}
                  </span>
                )}
              </div>

              {/* Filter Tabs & Search */}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="flex flex-wrap gap-1.5 flex-1">
                  {(
                    [
                      { id: "ALL", label: "All Games" },
                      { id: "ESPORTS", label: "Esports" },
                      { id: "SPORTS", label: "Sports" },
                      { id: "BOARD_CARD", label: "Board & Card" },
                      { id: "CUSTOM", label: "Custom Game" },
                    ] as Array<{ id: GameFilterTab; label: string }>
                  ).map((tab) => {
                    const active = gameFilterTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          if (tab.id === "CUSTOM") {
                            handleSelectCustomMode();
                          } else {
                            setGameFilterTab(tab.id);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                          active
                            ? "bg-orange-500/15 border-orange-500 text-orange-300"
                            : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {gameFilterTab !== "CUSTOM" && (
                  <div className="relative sm:w-56">
                    <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search games or sports..."
                      value={searchGameQuery}
                      onChange={(e) => setSearchGameQuery(e.target.value)}
                      className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-orange-500 transition"
                      id="wizard-game-search"
                    />
                  </div>
                )}
              </div>

              {/* Game Catalog Grid or Custom Competition Builder */}
              {gameFilterTab === "CUSTOM" ? (
                <div className="space-y-3 bg-slate-950/60 border border-slate-800 rounded-xl p-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5 sm:col-span-2">
                      <label
                        htmlFor="custom-game-name-input"
                        className="text-xs font-semibold text-slate-300"
                      >
                        Custom Game / Sport Name *
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Kho-Kho, Rocket League 4v4, Debate League"
                        value={customGameName}
                        onChange={(e) => {
                          setCustomGameName(e.target.value);
                          if (formError) setFormError(null);
                        }}
                        className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs text-slate-100 outline-none focus:border-orange-500 transition"
                        id="custom-game-name-input"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-slate-300 block">
                        Category
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {(["ESPORTS", "SPORTS"] as const).map((catOpt) => (
                          <button
                            key={catOpt}
                            type="button"
                            onClick={() => handleSelectCustomMode(catOpt)}
                            className={`py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                              category === catOpt
                                ? "border-orange-500 bg-orange-500/15 text-orange-300"
                                : "border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200"
                            }`}
                          >
                            {catOpt === "ESPORTS" ? "Esports" : "Sports"}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-slate-300 block">
                        Participation Style
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {(["Individual", "Team"] as const).map((rosterOpt) => (
                          <button
                            key={rosterOpt}
                            type="button"
                            onClick={() => {
                              setType(rosterOpt);
                              setMinTeamSize(rosterOpt === "Team" ? 2 : 1);
                              setTeamSize(rosterOpt === "Team" ? 5 : 1);
                            }}
                            className={`py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                              type === rosterOpt
                                ? "border-orange-500 bg-orange-500/15 text-orange-300"
                                : "border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200"
                            }`}
                          >
                            {rosterOpt}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-56 overflow-y-auto pr-1"
                  id="game-list-container"
                >
                  {filteredGames.map((g) => {
                    const isSel = selectedGame?.id === g.id && !isCustomGame;
                    const badgeLabel =
                      gameFilterTab === "BOARD_CARD" && g.secondaryCategories?.includes("Board Games")
                        ? "Board Games"
                        : gameFilterTab === "ESPORTS"
                        ? "Esports"
                        : g.secondaryCategories?.includes("Board Games")
                        ? "Esports · Board"
                        : g.category;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => handleSelectCatalogGame(g)}
                        className={`p-3 rounded-xl border text-left transition flex flex-col justify-between gap-2 cursor-pointer ${
                          isSel
                            ? "border-orange-500 bg-orange-500/10 text-white"
                            : "border-slate-800 bg-slate-950/60 hover:bg-slate-900 hover:border-slate-700 text-slate-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={
                              isSel ? "text-orange-400" : "text-slate-400"
                            }
                          >
                            {renderGameIcon(g.icon)}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500 truncate">
                            {badgeLabel}
                          </span>
                        </div>
                        <span className="text-xs font-semibold leading-snug line-clamp-1">
                          {g.name}
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => handleSelectCustomMode()}
                    className={`p-3 rounded-xl border border-dashed text-left transition flex flex-col justify-between gap-2 cursor-pointer ${
                      isCustomGame
                        ? "border-orange-500 bg-orange-500/10 text-orange-300"
                        : "border-slate-700 bg-slate-950/30 hover:bg-slate-900 text-slate-400 hover:text-slate-200"
                    }`}
                    id="btn-select-custom-game"
                  >
                    <Plus className="h-4 w-4 text-orange-400" />
                    <span className="text-xs font-semibold leading-snug">
                      Other / Custom
                    </span>
                  </button>
                </div>
              )}

              {/* Competition Mode Selector (shown when catalog game has modes like 1v1 / 2v2 / Squad / Singles / Doubles) */}
              {selectedGame &&
                selectedGame.competitionModes &&
                selectedGame.competitionModes.length > 0 && (
                  <div className="pt-2 border-t border-slate-800/80 space-y-2">
                    <span className="text-xs font-semibold text-slate-300 block">
                      Competition Mode ({selectedGame.name})
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {selectedGame.competitionModes.map((mode) => {
                        const isModeSel =
                          selectedCompetitionMode?.name === mode.name;
                        return (
                          <button
                            key={mode.name}
                            type="button"
                            onClick={() => {
                              setSelectedCompetitionMode(mode);
                              const nextType = mode.teamBased
                                ? "Team"
                                : "Individual";
                              setType(nextType);
                              setMinTeamSize(mode.playersPerEntry);
                              setTeamSize(mode.playersPerEntry);
                            }}
                            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                              isModeSel
                                ? "border-orange-500 bg-orange-500/15 text-orange-300"
                                : "border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700"
                            }`}
                          >
                            {mode.name} ·{" "}
                            <span className="text-slate-400 font-normal">
                              {mode.teamBased
                                ? `Team (${mode.playersPerEntry})`
                                : "Solo"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
            </div>

            {/* 3. Event Mode (Online vs Offline) & Location / Platform */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-slate-200 block">
                  Event Format
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEventMode("online");
                      setEventModeManuallySet(true);
                    }}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      eventMode === "online"
                        ? "border-orange-500 bg-orange-500/10 text-orange-300"
                        : "border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200"
                    }`}
                    id="event-mode-online"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>Online</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEventMode("offline");
                      setEventModeManuallySet(true);
                    }}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      eventMode === "offline"
                        ? "border-orange-500 bg-orange-500/10 text-orange-300"
                        : "border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200"
                    }`}
                    id="event-mode-offline"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    <span>Offline / Venue</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="new-tourney-location"
                  className="text-xs font-bold text-slate-200 block"
                >
                  {eventMode === "online"
                    ? "Platform / Lobby Details"
                    : "Venue / Location Details"}
                </label>
                <input
                  type="text"
                  placeholder={
                    eventMode === "online"
                      ? "e.g. Discord Server, Lichess, Game Lobby"
                      : "e.g. City Sports Complex, Hall B"
                  }
                  value={locationOrPlatform}
                  onChange={(e) => setLocationOrPlatform(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-orange-500 transition"
                  id="new-tourney-location"
                />
              </div>
            </div>

            {eventMode === "online" && (
              <div className="space-y-1.5">
                <label
                  htmlFor="new-tourney-discord"
                  className="text-xs font-semibold text-slate-300 block"
                >
                  Community / Discord Invite Link (optional)
                </label>
                <input
                  type="url"
                  placeholder="https://discord.gg/..."
                  value={discordLink}
                  onChange={(e) => setDiscordLink(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-orange-500 transition"
                  id="new-tourney-discord"
                />
              </div>
            )}

            {/* 4. Description */}
            <div className="space-y-1.5">
              <label
                htmlFor="new-tourney-description"
                className="text-xs font-bold text-slate-200 block"
              >
                Description
              </label>
              <textarea
                placeholder="Share tournament overview, prizing highlights, or player expectations..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-orange-500 transition resize-none"
                id="new-tourney-description"
              />
            </div>
          </div>
        )}

        {/* ================= STEP 2: FORMAT & STRUCTURE ================= */}
        {currentStep === 2 && (
          <div className="space-y-6 animate-fadeIn" id="wizard-step-2-structure">
            {/* 1. Tournament Format Selector */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-slate-200 block">
                    Tournament Format *
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {selectedGame
                      ? `Showing formats tailored for ${selectedGame.name}.`
                      : "Choose how matches and progression will run."}
                  </span>
                </div>
                {FEATURE_FLAGS.ENABLE_ADVANCED_FORMATS &&
                  selectedGame &&
                  selectedGame.supportedFormats.length < ALL_ORDERED_FORMATS.length && (
                    <button
                      type="button"
                      onClick={() => setShowAllFormats((v) => !v)}
                      className="text-xs font-semibold text-blue-400 hover:text-blue-300 transition cursor-pointer shrink-0"
                    >
                      {showAllFormats ? "Recommended Only" : "Show All 7 Formats"}
                    </button>
                  )}
              </div>

              {FEATURE_FLAGS.ENABLE_ADVANCED_FORMATS ? (
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                  role="radiogroup"
                  aria-label="Tournament Format"
                  id="new-tourney-format"
                >
                  {visibleFormats.map((fmt) => {
                    const meta = FORMAT_DETAILS[fmt] || {
                      label: fmt,
                      shortDesc: "",
                    };
                    const isSelected = format === fmt;
                    const isRecommended =
                      selectedGame?.supportedFormats?.includes(fmt);
                    return (
                      <button
                        key={fmt}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => {
                          setFormat(fmt);
                          if (formError) setFormError(null);
                        }}
                        className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between gap-1.5 ${
                          isSelected
                            ? "border-orange-500 bg-orange-500/10 text-slate-100"
                            : "border-slate-800 bg-slate-900/50 hover:bg-slate-900 hover:border-slate-700 text-slate-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold">{meta.label}</span>
                          {isRecommended && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-800/40 shrink-0">
                              Recommended
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 leading-snug">
                          {meta.shortDesc}
                        </p>
                        {meta.hint && (
                          <span className="text-[10px] font-mono text-amber-400">
                            {meta.hint}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-slate-400">
                  Single Elimination (Lite Mode)
                </div>
              )}
            </div>

            {/* 2. Participant / Team Limits */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-900/40 border border-slate-800/80 rounded-2xl p-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="new-tourney-max"
                  className="text-xs font-bold text-slate-200 block"
                >
                  Max {type === "Team" ? "Teams" : "Participants"} *
                </label>
                <SmartNumberInput
                  min={2}
                  value={
                    maxParticipantsInput === ""
                      ? ""
                      : parseInt(maxParticipantsInput, 10)
                  }
                  onChange={(val) => {
                    setMaxParticipantsInput(val === "" ? "" : val.toString());
                    if (formError) setFormError(null);
                  }}
                  defaultValue={8}
                  clearableDefaults={[8, 2, 4, 16, 32, 64]}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-100 outline-none focus:border-orange-500 transition"
                  required
                  id="new-tourney-max"
                />
                {format === TournamentFormat.DOUBLE_ELIMINATION ? (
                  <div className="flex items-center gap-2 pt-1">
                    <span className="text-[11px] text-slate-400">Quick set:</span>
                    {[4, 8].map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => {
                          setMaxParticipantsInput(String(sz));
                          setFormError(null);
                        }}
                        className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold border cursor-pointer ${
                          maxParticipantsInput === String(sz)
                            ? "border-orange-500 bg-orange-500/15 text-orange-300"
                            : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600"
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 pt-1 flex-wrap">
                    {[8, 16, 32, 64].map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setMaxParticipantsInput(String(sz))}
                        className={`px-2 py-0.5 rounded text-[11px] font-mono border cursor-pointer ${
                          maxParticipantsInput === String(sz)
                            ? "border-orange-500 bg-orange-500/15 text-orange-300"
                            : "border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-bold text-slate-200 block">
                  Entry Type
                </span>
                <div className="w-full rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-xs text-slate-200 flex items-center justify-between">
                  <span className="flex items-center gap-2 font-medium">
                    <Users className="h-3.5 w-3.5 text-blue-400" />
                    {type === "Team" ? "Team Roster" : "Individual Players"}
                  </span>
                  <span className="text-[10px] font-mono text-blue-400">
                    {selectedCompetitionMode?.name || "AUTO"}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Configured from your game selection (override in Advanced below).
                </p>
              </div>

              {/* Team Roster Size & Subs (shown when Team) */}
              {type === "Team" && (
                <div className="sm:col-span-2 pt-3 border-t border-slate-800/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-200">
                      Team Roster Size
                    </span>
                    <span className="text-xs text-blue-400 font-mono">
                      Max {teamSize + substituteLimit} players / team
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label
                        htmlFor="new-tourney-team-size"
                        className="text-[11px] font-semibold text-slate-400 block"
                      >
                        Active Players per Team
                      </label>
                      <SmartNumberInput
                        min={1}
                        value={teamSize}
                        onChange={(val) => {
                          const actualVal = val === "" ? 1 : val;
                          setTeamSize(actualVal);
                          setMinTeamSize(actualVal);
                        }}
                        defaultValue={5}
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-100 outline-none font-mono"
                        required
                        id="new-tourney-team-size"
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="new-tourney-sub-limit"
                        className="text-[11px] font-semibold text-slate-400 block"
                      >
                        Substitute Limit
                      </label>
                      <SmartNumberInput
                        min={0}
                        value={substituteLimit}
                        onChange={(val) =>
                          setSubstituteLimit(val === "" ? 0 : val)
                        }
                        defaultValue={0}
                        className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-100 outline-none font-mono"
                        required
                        id="new-tourney-sub-limit"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 3. Format-Specific Options */}
            {format === TournamentFormat.BATTLE_ROYALE && (
              <div
                className="p-4 bg-blue-950/20 border border-blue-900/40 rounded-2xl text-left"
                id="battle-royale-info"
              >
                <p className="text-xs text-blue-300 flex items-start gap-2 leading-relaxed">
                  <HelpCircle className="h-4 w-4 text-blue-400 flex-shrink-0 mt-0.5" />
                  <span>
                    <strong>Battle Arena Royale</strong> matches are scored by survival and rank placements in the lobby.
                  </span>
                </p>
              </div>
            )}

            {format === TournamentFormat.DOUBLE_ELIMINATION && (
              <div className="bg-slate-900/45 rounded-2xl border border-slate-800 p-4 space-y-3">
                <div>
                  <h4 className="text-xs font-bold text-slate-200">
                    Double Elimination Grand Final Rule
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Choose whether the Losers Bracket winner must win two sets in Grand Finals.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setGrandFinalFormat("single")}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      grandFinalFormat === "single"
                        ? "border-orange-500 bg-orange-500/10 text-white"
                        : "border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    <div className="text-xs font-bold">Single Grand Final</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      One decisive match determines the champion.
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGrandFinalFormat("reset")}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      grandFinalFormat === "reset"
                        ? "border-orange-500 bg-orange-500/10 text-white"
                        : "border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    <div className="text-xs font-bold">Bracket Reset (Standard)</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      If Losers champion wins Match 1, a reset match is played.
                    </div>
                  </button>
                </div>
              </div>
            )}

            {format === TournamentFormat.GROUP_STAGE_PLAYOFFS && (
              <div
                className="space-y-4 bg-slate-900/45 rounded-2xl border border-slate-800/80 p-5 text-left"
                id="group-stage-setup-panel"
              >
                <div>
                  <h4 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                    <Grid className="h-4 w-4 text-blue-400" /> Group Stage Configuration
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Configure how participants are split into groups and advance to playoffs.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="group-setup-type"
                      className="text-xs font-semibold text-slate-300 block"
                    >
                      Group Setup Mode
                    </label>
                    <select
                      value={groupSetupType}
                      onChange={(e) =>
                        setGroupSetupType(
                          e.target.value as "single" | "auto" | "custom"
                        )
                      }
                      className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-200 outline-none focus:border-blue-600 transition"
                      id="group-setup-type"
                    >
                      <option value="single">Single Group</option>
                      <option value="auto">Auto Split</option>
                      <option value="custom">Custom Groups</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="num-groups-input"
                      className="text-xs font-semibold text-slate-300 block"
                    >
                      Number of Groups
                    </label>
                    <SmartNumberInput
                      min={1}
                      max={32}
                      value={groupSetupType === "single" ? 1 : numGroups}
                      disabled={groupSetupType !== "custom"}
                      onChange={(val) => setNumGroups(val === "" ? 1 : val)}
                      defaultValue={1}
                      className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-200 outline-none focus:border-blue-600 transition disabled:opacity-55 disabled:cursor-not-allowed"
                      id="num-groups-input"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="qualifiers-per-group-select"
                      className="text-xs font-semibold text-slate-300 block"
                    >
                      Qualifiers Per Group
                    </label>
                    <select
                      value={qualifiersPerGroup}
                      onChange={(e) =>
                        setQualifiersPerGroup(parseInt(e.target.value, 10) || 2)
                      }
                      className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-200 outline-none focus:border-blue-600 transition"
                      id="qualifiers-per-group-select"
                    >
                      <option value={1}>1 Qualifier</option>
                      <option value={2}>2 Qualifiers</option>
                      <option value={4}>4 Qualifiers</option>
                      <option value={8}>8 Qualifiers</option>
                    </select>
                  </div>
                </div>

                <div className="p-3 bg-blue-950/20 border border-blue-900/30 rounded-xl text-[11px] text-blue-300 leading-relaxed flex items-start gap-2">
                  <HelpCircle className="h-4 w-4 text-blue-400 mt-0.5 flex-shrink-0" />
                  <div>
                    <span className="font-bold block mb-0.5">
                      Recommended Setup
                    </span>
                    {parseInt(maxParticipantsInput, 10) <= 10 ? (
                      <span>
                        4–10 entries: <strong>Single Group</strong> lets everyone play each other before playoffs.
                      </span>
                    ) : (
                      <span>
                        11+ entries: <strong>Auto Split</strong> or 2–4 groups keeps rounds fast and balanced.
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {format === TournamentFormat.ROUND_ROBIN && (
              <div
                className="space-y-3 bg-slate-900/45 rounded-2xl border border-slate-800/80 p-5 text-left"
                id="round-robin-tiebreaker-panel"
              >
                <RoundRobinTiebreakerSelector
                  value={roundRobinTiebreakers}
                  onChange={setRoundRobinTiebreakers}
                  idPrefix="wizard-single-rr"
                />
              </div>
            )}

            {format === TournamentFormat.MULTI_STAGE && (
              <div
                className="space-y-4 bg-slate-900/40 rounded-2xl border border-slate-800 p-5"
                id="multi-stage-config-panel"
              >
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div>
                    <h4 className="text-xs font-bold text-slate-200">
                      Stage Pipeline Builder
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Define sequential tournament stages and advancement rules.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddPipelineStage}
                    className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-xs font-bold text-white transition flex items-center gap-1 cursor-pointer"
                    id="add-pipeline-stage-btn"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Stage
                  </button>
                </div>

                <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                  {pipelineStages.map((stage, idx) => (
                    <div
                      key={idx}
                      className="bg-slate-950/70 p-4 rounded-xl border border-slate-800 space-y-3 text-left"
                      id={`pipeline-stage-row-${idx}`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="h-5 w-5 rounded bg-blue-950 border border-blue-900 text-blue-400 text-xs font-extrabold flex items-center justify-center font-mono">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={stage.name}
                          onChange={(e) =>
                            handleUpdatePipelineStage(idx, "name", e.target.value)
                          }
                          className="flex-1 bg-transparent border-b border-slate-800 focus:border-blue-600 text-xs font-bold text-slate-100 px-1 py-0.5 outline-none"
                          placeholder="Stage Name"
                        />
                        {pipelineStages.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemovePipelineStage(idx)}
                            className="text-red-400 hover:text-red-300 p-1 transition cursor-pointer"
                            title="Remove Stage"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-400 block">
                            Stage Format
                          </label>
                          <select
                            value={stage.format}
                            onChange={(e) =>
                              handleUpdatePipelineStage(
                                idx,
                                "format",
                                e.target.value as TournamentFormat
                              )
                            }
                            className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-blue-600 transition"
                          >
                            <option value={TournamentFormat.SINGLE_ELIMINATION}>
                              Single Elimination
                            </option>
                            <option value={TournamentFormat.DOUBLE_ELIMINATION}>
                              Double Elimination
                            </option>
                            <option value={TournamentFormat.ROUND_ROBIN}>
                              Round Robin
                            </option>
                            <option value={TournamentFormat.SWISS}>Swiss</option>
                            <option
                              value={TournamentFormat.GROUP_STAGE_PLAYOFFS}
                            >
                              Group Stage
                            </option>
                            <option value={TournamentFormat.BATTLE_ROYALE}>
                              Battle Royale League
                            </option>
                            <option value={TournamentFormat.CUSTOM_STAGE}>
                              Custom Stage
                            </option>
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-400 block">
                            Participants Source
                          </label>
                          <select
                            value={
                              stage.participantSource ||
                              (idx === 0
                                ? "registration_pool"
                                : "previous_stage")
                            }
                            onChange={(e) =>
                              handleUpdatePipelineStage(
                                idx,
                                "participantSource",
                                e.target.value
                              )
                            }
                            className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-blue-600 transition"
                          >
                            <option value="registration_pool">
                              Registration Pool
                            </option>
                            {idx > 0 && (
                              <option value="previous_stage">
                                Previous Stage
                              </option>
                            )}
                            <option value="manual">Manual Selection</option>
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-400 block">
                            Qualification Rule
                          </label>
                          <select
                            value={stage.qualificationRule || "top_4"}
                            onChange={(e) => {
                              const rule = e.target.value;
                              let count = 4;
                              if (rule === "top_2") count = 2;
                              else if (rule === "top_4") count = 4;
                              else if (rule === "top_8") count = 8;
                              handleUpdatePipelineStage(
                                idx,
                                "qualificationRule",
                                rule
                              );
                              handleUpdatePipelineStage(
                                idx,
                                "qualificationCount",
                                count
                              );
                            }}
                            className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-blue-600 transition"
                          >
                            <option value="top_2">Top 2 Players</option>
                            <option value="top_4">Top 4 Players</option>
                            <option value="top_8">Top 8 Players</option>
                            <option value="top_50%">Top 50% Players</option>
                            <option value="custom_number">Custom number</option>
                          </select>
                        </div>

                        {(stage.qualificationRule === "custom_number" ||
                          ![
                            "top_2",
                            "top_4",
                            "top_8",
                            "top_50%",
                          ].includes(stage.qualificationRule || "top_4")) && (
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-slate-400 block">
                              Custom Cut-off Count
                            </label>
                            <SmartNumberInput
                              min={1}
                              value={stage.qualificationCount || 4}
                              onChange={(val) => {
                                handleUpdatePipelineStage(
                                  idx,
                                  "qualificationCount",
                                  val === "" ? 4 : val
                                );
                                handleUpdatePipelineStage(
                                  idx,
                                  "options.qualificationCount",
                                  val === "" ? 4 : val
                                );
                              }}
                              defaultValue={4}
                              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-blue-600 transition font-mono"
                            />
                          </div>
                        )}

                        {stage.format ===
                          TournamentFormat.GROUP_STAGE_PLAYOFFS && (
                          <>
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-400 block">
                                Groups
                              </label>
                              <select
                                value={stage.options?.groupCount || 4}
                                onChange={(e) =>
                                  handleUpdatePipelineStage(
                                    idx,
                                    "options.groupCount",
                                    parseInt(e.target.value, 10)
                                  )
                                }
                                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-blue-600 transition"
                              >
                                <option value="2">2 Groups</option>
                                <option value="4">4 Groups</option>
                                <option value="8">8 Groups</option>
                              </select>
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-400 block">
                                Round Robin Type
                              </label>
                              <select
                                value={
                                  stage.options?.roundRobinType || "single"
                                }
                                onChange={(e) =>
                                  handleUpdatePipelineStage(
                                    idx,
                                    "options.roundRobinType",
                                    e.target.value
                                  )
                                }
                                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-blue-600 transition"
                              >
                                <option value="single">
                                  Single Round Robin
                                </option>
                                <option value="double">
                                  Double Round Robin
                                </option>
                              </select>
                            </div>
                          </>
                        )}

                        {stage.format === TournamentFormat.SWISS && (
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-slate-400 block">
                              Swiss Rounds
                            </label>
                            <SmartNumberInput
                              min={1}
                              value={stage.options?.swissRounds || 5}
                              onChange={(val) =>
                                handleUpdatePipelineStage(
                                  idx,
                                  "options.swissRounds",
                                  val === "" ? 5 : val
                                )
                              }
                              defaultValue={5}
                              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-blue-600 transition font-mono"
                            />
                          </div>
                        )}

                        {stage.format === TournamentFormat.ROUND_ROBIN && (
                          <div className="sm:col-span-2 pt-1">
                            <RoundRobinTiebreakerSelector
                              value={getStageTiebreakers(stage)}
                              onChange={(next) =>
                                handleUpdatePipelineStage(
                                  idx,
                                  "stageOptions.tiebreakers",
                                  next
                                )
                              }
                              stageLabel={stage.name || `Stage ${idx + 1}`}
                              idPrefix={`wizard-stage-${idx}-rr`}
                              compact={true}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 4. Collapsible Advanced Structure Settings */}
            <div className="border border-slate-800/80 rounded-2xl overflow-hidden bg-slate-900/25">
              <button
                type="button"
                onClick={() => setShowAdvancedStructure((v) => !v)}
                className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-900/50 transition cursor-pointer"
                id="toggle-advanced-structure"
              >
                <span className="flex items-center gap-2 text-xs font-bold text-slate-300">
                  <Settings2 className="h-3.5 w-3.5 text-slate-400" />
                  Advanced Structure Options
                  <span className="text-[11px] font-normal text-slate-500">
                    (Seeding, roster override)
                  </span>
                </span>
                {showAdvancedStructure ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </button>

              {showAdvancedStructure && (
                <div className="p-4 pt-3 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="new-tourney-seeding-method"
                      className="text-xs font-semibold text-slate-300 block"
                    >
                      Seeding Method
                    </label>
                    <select
                      value={seedingMethod}
                      onChange={(e) => setSeedingMethod(e.target.value as any)}
                      className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-blue-600 transition"
                      id="new-tourney-seeding-method"
                    >
                      <option value="Random">Random (Default)</option>
                      <option value="Registration Order">
                        Registration Order
                      </option>
                      <option value="Manual">Manual Seeding</option>
                    </select>
                  </div>

                  {FEATURE_FLAGS.ENABLE_TEAM_ROSTER_TYPE && (
                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-slate-300 block">
                        Roster Style Override
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {(["Individual", "Team"] as const).map((rOpt) => (
                          <button
                            key={rOpt}
                            type="button"
                            onClick={() => {
                              setType(rOpt);
                              if (rOpt === "Individual") {
                                setMinTeamSize(1);
                                setTeamSize(1);
                                if (scoreReporting === "CAPTAIN_ONLY") {
                                  setScoreReporting("BOTH_PLAYERS");
                                }
                              } else {
                                setMinTeamSize(2);
                                setTeamSize(
                                  selectedGame?.defaultTeamSize &&
                                    selectedGame.defaultTeamSize > 1
                                    ? selectedGame.defaultTeamSize
                                    : 5
                                );
                              }
                            }}
                            className={`py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                              type === rOpt
                                ? "border-orange-500 bg-orange-500/10 text-orange-300"
                                : "border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200"
                            }`}
                          >
                            {rOpt}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= STEP 3: REGISTRATION & RULES ================= */}
        {currentStep === 3 && (
          <div className="space-y-6 animate-fadeIn" id="wizard-step-3-rules">
            {/* 1. Registration Access & Schedule */}
            <div className="space-y-4 bg-slate-900/40 border border-slate-800/80 rounded-2xl p-4">
              <div>
                <h4 className="text-xs font-bold text-slate-200">
                  Schedule & Registration Access
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Control when the tournament starts and how competitors join.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="new-tourney-date"
                    className="text-xs font-semibold text-slate-300 block"
                  >
                    Start Date *
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-100 outline-none focus:border-orange-500 transition"
                    required
                    id="new-tourney-date"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="new-tourney-reg-type"
                    className="text-xs font-semibold text-slate-300 block"
                  >
                    Registration Access
                  </label>
                  <select
                    value={registrationType}
                    onChange={(e) => {
                      const next = e.target.value as
                        | "public"
                        | "private"
                        | "approval";
                      setRegistrationType(next);
                      if (next === "private" && !inviteCode) {
                        setInviteCode(
                          Math.random()
                            .toString(36)
                            .substring(2, 8)
                            .toUpperCase()
                        );
                      }
                    }}
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-100 outline-none focus:border-orange-500 transition"
                    id="new-tourney-reg-type"
                  >
                    <option value="public">Public (Auto-approve)</option>
                    <option value="approval">Requires Manual Approval</option>
                    <option value="private">Private (Invite Only)</option>
                  </select>
                </div>

                {registrationType === "private" && (
                  <div className="space-y-1.5 sm:col-span-2">
                    <label
                      htmlFor="new-tourney-invite-code"
                      className="text-xs font-semibold text-slate-300 block"
                    >
                      Invite Code
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={inviteCode}
                        onChange={(e) =>
                          setInviteCode(e.target.value.toUpperCase())
                        }
                        className="flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2 text-xs text-slate-100 outline-none focus:border-orange-500 transition font-mono uppercase"
                        placeholder="INVITE CODE"
                        id="new-tourney-invite-code"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setInviteCode(
                            Math.random()
                              .toString(36)
                              .substring(2, 8)
                              .toUpperCase()
                          )
                        }
                        className="px-3.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 font-bold rounded-xl transition cursor-pointer"
                      >
                        Generate
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="new-tourney-visibility"
                    className="text-xs font-semibold text-slate-300 block"
                  >
                    Visibility (Discovery Hub)
                  </label>
                  <select
                    value={isPublic ? "public" : "private"}
                    onChange={(e) => setIsPublic(e.target.value === "public")}
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-100 outline-none"
                    id="new-tourney-visibility"
                  >
                    <option value="public">
                      Public (Listed in tournament hub)
                    </option>
                    <option value="private">
                      Private (Direct link / invite only)
                    </option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="new-tourney-reg"
                    className="text-xs font-semibold text-slate-300 block"
                  >
                    Initial Registration Status
                  </label>
                  <select
                    value={isRegistrationOpen ? "open" : "closed"}
                    onChange={(e) =>
                      setIsRegistrationOpen(e.target.value === "open")
                    }
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-100 outline-none"
                    id="new-tourney-reg"
                  >
                    <option value="open">Open (Accepting entries)</option>
                    <option value="closed">Closed (Draft / Locked)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="new-tourney-checkin-toggle"
                    className="text-xs font-semibold text-slate-300 block"
                  >
                    Participant Check-In
                  </label>
                  <select
                    value={checkInEnabled ? "yes" : "no"}
                    onChange={(e) =>
                      setCheckInEnabled(e.target.value === "yes")
                    }
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-100 outline-none focus:border-blue-600 transition"
                    id="new-tourney-checkin-toggle"
                  >
                    <option value="yes">Yes (Competitors must check in)</option>
                    <option value="no">No (Skip check-in phase)</option>
                  </select>
                </div>

                {checkInEnabled && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="new-tourney-checkin-deadline"
                      className="text-xs font-semibold text-slate-300 block"
                    >
                      Check-In Deadline Date (optional)
                    </label>
                    <input
                      type="date"
                      value={checkInDeadline}
                      onChange={(e) => setCheckInDeadline(e.target.value)}
                      className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2 text-xs text-slate-100 outline-none focus:border-blue-600 transition font-mono"
                      id="new-tourney-checkin-deadline"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* 2. Match Rules & Score Reporting */}
            <div className="space-y-4 bg-slate-900/40 border border-slate-800/80 rounded-2xl p-4">
              <div>
                <h4 className="text-xs font-bold text-slate-200">
                  Match Rules & Score Reporting
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Configure match series length and who is allowed to submit scores.
                </p>
              </div>

              {supportsBestOf ? (
                <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5 flex-1">
                    <label
                      htmlFor="new-tourney-match-format"
                      className="text-xs font-semibold text-slate-300 block"
                    >
                      Match Series Format
                    </label>
                    <select
                      value={defaultMatchFormat}
                      onChange={(e) =>
                        setDefaultMatchFormat(e.target.value as any)
                      }
                      className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs text-slate-100 outline-none focus:border-blue-600 transition"
                      id="new-tourney-match-format"
                    >
                      <option value="BO1">Best of 1 (BO1)</option>
                      <option value="BO3">Best of 3 (BO3)</option>
                      <option value="BO5">Best of 5 (BO5)</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-3 bg-slate-900/60 p-3 rounded-xl border border-slate-800 sm:mt-5 self-start">
                    <input
                      type="checkbox"
                      id="use-bo5-grand-final"
                      checked={useBO5GrandFinal}
                      onChange={(e) => setUseBO5GrandFinal(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-700 bg-slate-950 text-orange-500 focus:ring-0 cursor-pointer"
                    />
                    <div className="text-left">
                      <label
                        htmlFor="use-bo5-grand-final"
                        className="text-xs font-bold text-slate-200 cursor-pointer"
                      >
                        BO5 Grand Final
                      </label>
                      <p className="text-[10px] text-slate-400 leading-tight">
                        Play the final round as Best of 5.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-slate-950/40 px-3.5 py-2.5 rounded-xl border border-slate-800/80 text-xs text-slate-400 flex items-center gap-2">
                  <HelpCircle className="h-4 w-4 text-blue-400 flex-shrink-0" />
                  <span>
                    <strong className="text-slate-200">
                      {resolvedFinalGameName || "This game"}
                    </strong>{" "}
                    uses Single Match ({scoreRule === "BRACKET_WINNER_ONLY" ? "Winner-only" : "Numeric Score"}) by default.
                  </span>
                </div>
              )}

              <div className="space-y-2.5">
                <span className="text-xs font-semibold text-slate-300 block">
                  Score Reporting Mode
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${
                      scoreReporting === "ORGANIZER_ONLY"
                        ? "bg-blue-950/30 border-blue-600 text-white"
                        : "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="scoreReportingOption"
                      value="ORGANIZER_ONLY"
                      checked={scoreReporting === "ORGANIZER_ONLY"}
                      onChange={() => setScoreReporting("ORGANIZER_ONLY")}
                      className="mt-0.5"
                      id="score-reporting-organizer"
                    />
                    <div>
                      <div className="text-xs font-semibold">
                        Organizer / Official Only
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                        Only organizers and assigned referees finalize results.
                      </div>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${
                      scoreReporting === "BOTH_PLAYERS"
                        ? "bg-blue-950/30 border-blue-600 text-white"
                        : "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="scoreReportingOption"
                      value="BOTH_PLAYERS"
                      checked={scoreReporting === "BOTH_PLAYERS"}
                      onChange={() => setScoreReporting("BOTH_PLAYERS")}
                      className="mt-0.5"
                      id="score-reporting-players"
                    />
                    <div>
                      <div className="text-xs font-semibold">
                        Players Can Submit (Approval Required)
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                        Competitors propose scores; organizer approves before finalizing.
                      </div>
                    </div>
                  </label>
                </div>

                {type === "Team" && (
                  <label
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${
                      scoreReporting === "CAPTAIN_ONLY"
                        ? "bg-blue-950/30 border-blue-600 text-white"
                        : "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="scoreReportingOption"
                      value="CAPTAIN_ONLY"
                      checked={scoreReporting === "CAPTAIN_ONLY"}
                      onChange={() => setScoreReporting("CAPTAIN_ONLY")}
                      className="mt-0.5"
                      id="score-reporting-captain"
                    />
                    <div>
                      <div className="text-xs font-semibold">
                        Team Captains Only (Approval Required)
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                        Only team captains or owners can propose scores for official approval.
                      </div>
                    </div>
                  </label>
                )}

                {scoreReporting !== "ORGANIZER_ONLY" &&
                  scoreReporting !== "OFFICIAL_ONLY" && (
                    <div className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl space-y-1.5">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={requireScreenshotEvidence}
                          onChange={(e) =>
                            setRequireScreenshotEvidence(e.target.checked)
                          }
                          className="rounded border-slate-700 bg-slate-800 text-blue-600 focus:ring-0"
                          id="new-tourney-screenshot-req"
                        />
                        <span className="text-xs text-slate-200 font-medium">
                          Require Screenshot Evidence
                        </span>
                      </label>
                      <p className="text-[11px] text-slate-400 leading-relaxed ml-6">
                        Participants must attach screenshot proof when submitting scores.
                      </p>
                    </div>
                  )}
              </div>
            </div>

            {/* 3. Collapsible Advanced Registration & Rule Settings */}
            <div className="border border-slate-800/80 rounded-2xl overflow-hidden bg-slate-900/25">
              <button
                type="button"
                onClick={() => setShowAdvancedRules((v) => !v)}
                className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-900/50 transition cursor-pointer"
                id="toggle-advanced-rules"
              >
                <span className="flex items-center gap-2 text-xs font-bold text-slate-300">
                  <Settings2 className="h-3.5 w-3.5 text-slate-400" />
                  Advanced Registration & Rule Settings
                  <span className="text-[11px] font-normal text-slate-500">
                    (Windows, waitlist, scoring override, rules)
                  </span>
                </span>
                {showAdvancedRules ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </button>

              {showAdvancedRules && (
                <div className="p-4 pt-3 border-t border-slate-800/80 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="new-tourney-reg-start"
                        className="text-xs font-semibold text-slate-300 block"
                      >
                        Registration Opening Date
                      </label>
                      <input
                        type="date"
                        value={registrationStartDate}
                        onChange={(e) =>
                          setRegistrationStartDate(e.target.value)
                        }
                        className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs text-slate-200 outline-none focus:border-blue-600 transition font-mono"
                        id="new-tourney-reg-start"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="new-tourney-reg-end"
                        className="text-xs font-semibold text-slate-300 block"
                      >
                        Registration Closing Date
                      </label>
                      <input
                        type="date"
                        value={registrationEndDate}
                        onChange={(e) =>
                          setRegistrationEndDate(e.target.value)
                        }
                        className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs text-slate-200 outline-none focus:border-blue-600 transition font-mono"
                        id="new-tourney-reg-end"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-800 bg-slate-950/60 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={waitlistEnabled}
                        onChange={(e) => setWaitlistEnabled(e.target.checked)}
                        className="rounded border-slate-700 bg-slate-800 text-orange-500"
                        id="new-tourney-waitlist"
                      />
                      <div>
                        <span className="text-xs font-semibold text-slate-200 block">
                          Enable Waitlist
                        </span>
                        <span className="text-[10px] text-slate-400">
                          Queue extra entries once full.
                        </span>
                      </div>
                    </label>

                    {checkInEnabled && (
                      <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-800 bg-slate-950/60 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={removeUncheckedOnCheckInClose}
                          onChange={(e) =>
                            setRemoveUncheckedOnCheckInClose(e.target.checked)
                          }
                          className="rounded border-slate-700 bg-slate-800 text-orange-500"
                          id="new-tourney-remove-unchecked"
                        />
                        <div>
                          <span className="text-xs font-semibold text-slate-200 block">
                            Drop Unchecked Entries
                          </span>
                          <span className="text-[10px] text-slate-400">
                            Auto-remove no-shows on check-in close.
                          </span>
                        </div>
                      </label>
                    )}
                  </div>

                  {isCustomGame && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="custom-sandbox-scorerule"
                        className="text-xs font-semibold text-slate-300 block"
                      >
                        Scoring System Rule Override
                      </label>
                      <select
                        value={scoreRule}
                        onChange={(e) => {
                          const rule = e.target.value as ScoreRule;
                          setScoreRule(rule);
                          if (rule === "BEST_OF_SERIES") {
                            setSupportsBestOf(true);
                            setDefaultMatchFormat("BO3");
                          } else {
                            setSupportsBestOf(false);
                            setDefaultMatchFormat("Single Match");
                          }
                        }}
                        className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-amber-500 transition cursor-pointer font-mono"
                        id="custom-sandbox-scorerule"
                      >
                        <option value="BEST_OF_SERIES">
                          BEST_OF_SERIES (Best of series format)
                        </option>
                        <option value="NUMERIC_SCORE">
                          NUMERIC_SCORE (Simple points/goals/runs)
                        </option>
                        <option value="BRACKET_WINNER_ONLY">
                          BRACKET_WINNER_ONLY (Winner selector only)
                        </option>
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="new-tourney-stream-link"
                        className="text-xs font-semibold text-slate-300 block"
                      >
                        Broadcast / Stream URL (optional)
                      </label>
                      <input
                        type="url"
                        placeholder="https://twitch.tv/..."
                        value={streamLink}
                        onChange={(e) => setStreamLink(e.target.value)}
                        className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs text-slate-200 outline-none focus:border-blue-600 transition"
                        id="new-tourney-stream-link"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="new-tourney-rules-notes"
                        className="text-xs font-semibold text-slate-300 block"
                      >
                        Specific Match Rules (optional)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Map veto rules, tie-breaker policy..."
                        value={rulesNotes}
                        onChange={(e) => setRulesNotes(e.target.value)}
                        className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs text-slate-200 outline-none focus:border-blue-600 transition"
                        id="new-tourney-rules-notes"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 4. Compact Review Summary Strip */}
            <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-4">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-bold mb-2">
                Ready to Launch — Summary
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block text-[11px]">Event</span>
                  <span className="font-semibold text-slate-100 truncate block">
                    {name.trim() || "Untitled"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Game</span>
                  <span className="font-semibold text-slate-100 truncate block">
                    {resolvedFinalGameName || "Not set"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Format</span>
                  <span className="font-semibold text-slate-100 truncate block">
                    {format} ({maxParticipantsInput || 8})
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Mode</span>
                  <span className="font-semibold text-slate-100 truncate block">
                    {eventMode === "online" ? "Online" : "Offline"} ·{" "}
                    {isPublic ? "Public" : "Private"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Inline Validation / Server Error */}
        {formError && (
          <div
            className="p-3.5 bg-red-950/25 border border-red-900/40 rounded-xl text-red-400 text-xs font-semibold leading-relaxed animate-fadeIn"
            id="create-tournament-form-error"
          >
            ⚠️ {formError}
          </div>
        )}

        {/* Wizard Footer Navigation */}
        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-slate-800/80">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onCancel}
              className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 rounded-xl text-xs font-semibold transition cursor-pointer"
              id="wizard-cancel-btn"
            >
              Cancel
            </button>
            {currentStep > 1 && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => goToStep((currentStep - 1) as WizardStep)}
                className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1"
                id="wizard-back-btn"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
            )}
          </div>

          {currentStep < 3 ? (
            <button
              key="wizard-next-btn"
              type="button"
              onClick={() => {
                allowSubmitRef.current = false;
                goToStep((currentStep + 1) as WizardStep);
              }}
              className="px-6 py-2.5 bg-orange-700 hover:bg-orange-800 text-white rounded-xl text-xs font-bold transition shadow cursor-pointer flex items-center justify-center gap-1.5"
              id="wizard-next-btn"
            >
              <span>
                Next: {currentStep === 1 ? "Format & Structure" : "Registration & Rules"}
              </span>
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              key="wizard-submit-btn"
              type="submit"
              disabled={isSubmitting}
              onClick={() => {
                if (currentStep === 3 && !isSubmittingRef.current) {
                  allowSubmitRef.current = true;
                }
              }}
              className="px-6 py-2.5 bg-orange-700 hover:bg-orange-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl text-xs font-bold text-white transition shadow cursor-pointer flex items-center justify-center gap-2"
              id="new-tourney-submit-btn"
            >
              {isSubmitting ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Creating Tournament...</span>
                </>
              ) : (
                <span>Create Tournament</span>
              )}
            </button>
          )}
        </div>
      </form>
    </div>
  );
};
