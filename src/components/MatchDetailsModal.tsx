/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { SmartNumberInput } from "./SmartNumberInput";
import { X, Camera, Trophy, MessageSquare, Trash2, Eye, AlertCircle, ShieldCheck } from "lucide-react";
import { Match, MatchStatus, ScoreRule, MatchScreenshot, UserProfile, Participant, ResultEntryType, UserRole, SubUnitType } from "../types";
import { ConfirmationModal } from "./ConfirmationModal";
import { MediaUploadZone } from "./MediaUploadZone";
import { MatchScoreSubmissionsReview } from "./MatchScoreSubmissionsReview";
import { gameSupportsDraws, resolveGameRules, resolveEffectiveMatchFormat, isBestOfFormat, resolveSubUnitType } from "../utils/gameRules";
import { getResultEntryTypeForGame, getSubUnitTypeForGame } from "../data/gameCatalog";
import { isAssignedMatchReferee, getMatchOfficiatingStatus } from "../utils/permissionService";
import { officialService } from "../services/api/official.service";
import { isBackendTournament } from "../demo/showcaseManager";

interface MatchDetailsModalProps {
  match: Match;
  scoreRule?: ScoreRule;
  onClose: () => void;
  onSubmit: (
    scoreA: number,
    scoreB: number,
    notes: string,
    winnerAOrB: 'A' | 'B' | 'draw',
    screenshot?: string,
    screenshots?: MatchScreenshot[],
    structuredResult?: any
  ) => void;
  onReset?: () => void;
  isOrganizer: boolean;
  canEdit?: boolean;
  currentUser?: UserProfile | null;
  isTeam?: boolean;
  onViewProfile?: (id: string, type: "player" | "team", nameFallback?: string) => void;
  isPlayable?: boolean;
  lockedReason?: string;
  onReportDispute?: (reason: string) => void;
  disputes?: {
    matchId: string;
    userId: string;
    userName: string;
    reason: string;
    timestamp: string;
  }[];
  participants?: Participant[];
  onResolveDispute?: (matchId: string) => void;
  tournamentFormat?: string;
  game?: string;
  tournamentId?: string;
  tournament?: any;
  onRefreshTournament?: () => Promise<void> | void;
}

export const MatchDetailsModal: React.FC<MatchDetailsModalProps> = ({
  match,
  scoreRule = "BEST_OF_SERIES",
  onClose,
  onSubmit,
  onReset,
  isOrganizer,
  canEdit = true,
  currentUser = null,
  isTeam = false,
  onViewProfile,
  isPlayable = true,
  lockedReason = "Waiting for previous matches",
  onReportDispute,
  disputes = [],
  participants = [],
  onResolveDispute,
  tournamentFormat,
  game,
  tournamentId,
  tournament,
  onRefreshTournament
}) => {
  const effectiveTournament = tournament || (match as any).tournament || (match as any).bracket?.tournament;
  const effectiveCanEdit = isPlayable && canEdit;

  const [modalOfficials, setModalOfficials] = React.useState<any[]>(() => {
    return (effectiveTournament as any)?.officials || (effectiveTournament as any)?.tournamentOfficials || [];
  });

  React.useEffect(() => {
    const existing = (effectiveTournament as any)?.officials || (effectiveTournament as any)?.tournamentOfficials;
    if (Array.isArray(existing) && existing.length > 0) {
      setModalOfficials(existing);
      return;
    }
    const tId = tournamentId || effectiveTournament?.id || (match as any)?.tournamentId || (match as any)?.bracket?.tournamentId;
    if (tId && isBackendTournament(effectiveTournament || tId, currentUser)) {
      officialService.getTournamentOfficials(tId).then((fetched) => {
        if (Array.isArray(fetched) && fetched.length > 0) {
          setModalOfficials(fetched);
          if (effectiveTournament) {
            effectiveTournament.officials = fetched;
          }
        }
      }).catch(() => {});
    }
  }, [effectiveTournament, tournamentId, match]);

  const tournamentWithOfficials = React.useMemo(() => {
    if (!effectiveTournament && modalOfficials.length === 0) return effectiveTournament;
    return {
      ...(effectiveTournament || {}),
      officials: modalOfficials.length > 0 ? modalOfficials : ((effectiveTournament as any)?.officials || []),
    };
  }, [effectiveTournament, modalOfficials]);

  const officiatingStatus = React.useMemo(() => {
    return getMatchOfficiatingStatus(match, tournamentWithOfficials);
  }, [match, tournamentWithOfficials]);

  const isAssignedReferee = React.useMemo(() => {
    return isAssignedMatchReferee(currentUser, match, tournamentWithOfficials);
  }, [currentUser, match, tournamentWithOfficials]);

  const canReportScore = isOrganizer || isAssignedReferee;

  const playerAName = match.playerAName || match.placeholderA || "TBD (To Be Determined)";
  const playerBName = match.playerBName || match.placeholderB || "TBD (To Be Determined)";

  const isRealCompetitor = (id: string | undefined, name: string | undefined): boolean => {
    if (!id || !name) return false;
    const cleanId = id.trim().toUpperCase();
    const cleanName = name.trim().toUpperCase();
    if (cleanId === "" || cleanId === "TBD" || cleanId === "BYE") return false;
    if (cleanName === "" || cleanName === "TBD" || cleanName === "BYE") return false;
    return true;
  };

  const hasBothRealParticipants = isRealCompetitor(match.playerAId, match.playerAName) && 
                                 isRealCompetitor(match.playerBId, match.playerBName);

  // Helper functions for metadata parsing
  const parseMatchNotesMetadata = (notesStr: string) => {
    if (!notesStr) return null;
    const foundMeta = notesStr.match(/<!--(?:BRACKETCHAMP|BRACTRAC)_RESULT:\s*({.*?})\s*-->/s);
    if (foundMeta) {
      try {
        return JSON.parse(foundMeta[1]);
      } catch (e) {
        console.error("Failed to parse result metadata", e);
      }
    }
    return null;
  };

  const cleanMatchNotes = (notesStr: string) => {
    if (!notesStr) return "";
    let cleaned = notesStr.replace(/<!--(?:BRACKETCHAMP|BRACTRAC)_RESULT:\s*({.*?})\s*-->/gs, "");
    cleaned = cleaned.replace(/\n*=== (?:BracketChamp|BracTrac) Auto-Generated Result ===\n*[\s\S]*/g, "");
    return cleaned.trim();
  };

  const generateNotesWithMetadata = (userNotes: string, metadata: any, humanSummary: string) => {
    const clean = userNotes.trim();
    const metaComment = `<!--BRACTRAC_RESULT: ${JSON.stringify(metadata)} -->`;
    const autoSummary = `\n\n=== BracTrac Auto-Generated Result ===\n${humanSummary}`;
    return `${clean}${autoSummary}\n${metaComment}`;
  };

  const canonical = React.useMemo(() => {
    return resolveGameRules(game || "");
  }, [game]);

  const effectiveFormat: string = React.useMemo(() => {
    return resolveEffectiveMatchFormat(match, effectiveTournament, canonical);
  }, [match, effectiveTournament, canonical]);

  const subUnitType: SubUnitType = React.useMemo(() => {
    return resolveSubUnitType(effectiveFormat, game, canonical);
  }, [effectiveFormat, game, canonical]);

  const isBestOfSubUnit = React.useMemo(() => {
    return isBestOfFormat(effectiveFormat);
  }, [effectiveFormat]);

  const unitLabel = React.useMemo(() => {
    switch (subUnitType) {
      case "MAP": return "Map";
      case "SET": return "Set";
      case "ROUND": return "Round";
      case "GAME": return "Game";
      default: return "Game";
    }
  }, [subUnitType]);

  const maxUnits = React.useMemo(() => {
    switch (effectiveFormat) {
      case "BO1": return 1;
      case "BO3": return 3;
      case "BO5": return 5;
      case "BO7": return 7;
      default: return 3;
    }
  }, [effectiveFormat]);

  const targetWins = React.useMemo(() => {
    return Math.ceil(maxUnits / 2);
  }, [maxUnits]);

  const resultEntryType = React.useMemo(() => {
    if (isBestOfSubUnit) {
      return ResultEntryType.SUB_UNIT_WINNER;
    }
    return getResultEntryTypeForGame(game || "");
  }, [isBestOfSubUnit, game]);

  const metadata = React.useMemo(() => {
    if (match.structuredResult) {
      return match.structuredResult;
    }
    return parseMatchNotesMetadata(match.notes || "");
  }, [match.structuredResult, match.notes]);

  const [scoreA, setScoreA] = React.useState<number>(match.scoreA ?? 0);
  const [scoreB, setScoreB] = React.useState<number>(match.scoreB ?? 0);
  const [notes, setNotes] = React.useState<string>(() => cleanMatchNotes(match.notes || ""));
  const [screenshot, setScreenshot] = React.useState<string>(match.screenshot ?? "");
  const [screenshots, setScreenshots] = React.useState<MatchScreenshot[]>(match.screenshots || []);
  const [winnerAOrB, setWinnerAOrB] = React.useState<'A' | 'B' | 'draw'>(
    match.winnerAOrB ?? (match.status === MatchStatus.COMPLETED && !match.winnerId ? 'draw' : 'A')
  );

  // Initialize Sub-Unit Winners ('A' | 'B' | null)
  const initialSubUnits = React.useMemo<('A' | 'B' | null)[]>(() => {
    const arr: ('A' | 'B' | null)[] = Array.from({ length: maxUnits }, () => null);

    if (metadata) {
      if (Array.isArray(metadata.subUnits) && metadata.subUnits.length > 0) {
        metadata.subUnits.forEach((u: any, idx: number) => {
          if (idx < maxUnits && (u.winner === 'A' || u.winner === 'B')) {
            arr[idx] = u.winner;
          }
        });
        return arr;
      }
      if (Array.isArray(metadata.sets) && metadata.sets.length > 0) {
        metadata.sets.forEach((s: any, idx: number) => {
          if (idx < maxUnits) {
            const sA = Number(s.scoreA) || 0;
            const sB = Number(s.scoreB) || 0;
            if (sA > sB) arr[idx] = 'A';
            else if (sB > sA) arr[idx] = 'B';
          }
        });
        return arr;
      }
    }

    return arr;
  }, [metadata, maxUnits]);

  const [subUnits, setSubUnits] = React.useState<('A' | 'B' | null)[]>(initialSubUnits);

  const visibleSubUnitsCount = React.useMemo(() => {
    if (!isBestOfSubUnit) return 0;
    let winsA = 0;
    let winsB = 0;
    let requiredCount = 1;

    for (let i = 0; i < maxUnits; i++) {
      const winner = subUnits[i];
      if (winner === 'A') winsA++;
      else if (winner === 'B') winsB++;

      if (winsA >= targetWins || winsB >= targetWins) {
        requiredCount = i + 1;
        break;
      }

      if (winner !== null && i + 1 < maxUnits) {
        requiredCount = i + 2;
      }
    }

    if (subUnits.every(w => w === null) && match.status === MatchStatus.COMPLETED) {
      const totalPlayed = (match.scoreA ?? 0) + (match.scoreB ?? 0);
      if (totalPlayed > 0 && totalPlayed <= maxUnits) {
        return totalPlayed;
      }
    }

    return Math.min(requiredCount, maxUnits);
  }, [isBestOfSubUnit, subUnits, maxUnits, targetWins, match.status, match.scoreA, match.scoreB]);

  const handleSelectSubUnitWinner = (unitIndex: number, winner: 'A' | 'B') => {
    if (!canReportScore || !effectiveCanEdit) return;

    setSubUnits(prev => {
      const next = [...prev];
      if (next[unitIndex] === winner) {
        // Toggle unselect
        next[unitIndex] = null;
        for (let j = unitIndex + 1; j < next.length; j++) {
          next[j] = null;
        }
      } else {
        next[unitIndex] = winner;
        let curWinsA = 0;
        let curWinsB = 0;
        for (let j = 0; j <= unitIndex; j++) {
          if (next[j] === 'A') curWinsA++;
          if (next[j] === 'B') curWinsB++;
        }
        if (curWinsA >= targetWins || curWinsB >= targetWins) {
          for (let j = unitIndex + 1; j < next.length; j++) {
            next[j] = null;
          }
        }
      }
      return next;
    });
  };

  // Initialize Sets / Maps
  const initialSets = React.useMemo(() => {
    let size = 3;
    if (effectiveFormat === "BO1" || effectiveFormat === "Single Match") {
      size = 1;
    } else if (effectiveFormat === "BO5") {
      size = 5;
    } else if (effectiveFormat === "BO7") {
      size = 7;
    }
    
    let baseSets = Array.from({ length: size }, () => ({ scoreA: 0, scoreB: 0 }));
    
    if (metadata && (metadata.type === "SET_SCORE" || metadata.type === "ROUND_SCORE") && Array.isArray(metadata.sets)) {
      const loadedSets = metadata.sets;
      const result = baseSets.map((s, idx) => {
        if (loadedSets[idx]) {
          return { scoreA: loadedSets[idx].scoreA ?? 0, scoreB: loadedSets[idx].scoreB ?? 0 };
        }
        return s;
      });
      return result;
    }
    return baseSets;
  }, [metadata, effectiveFormat]);

  const [sets, setSets] = React.useState(initialSets);

  // Initialize Cricket
  const initialCricket = React.useMemo(() => {
    let baseCricket = {
      runsA: 0, wicketsA: 0, oversA: 0,
      runsB: 0, wicketsB: 0, oversB: 0
    };
    if (metadata && metadata.type === "CRICKET_SCORE" && metadata.cricket) {
      return metadata.cricket;
    }
    if (match.scoreA !== undefined) baseCricket.runsA = match.scoreA;
    if (match.scoreB !== undefined) baseCricket.runsB = match.scoreB;
    return baseCricket;
  }, [metadata, match.scoreA, match.scoreB]);

  const [cricket, setCricket] = React.useState(initialCricket);

  // Initialize Placement
  const initialPlacement = React.useMemo(() => {
    let basePlacement = {
      placementA: 1, killsA: 0,
      placementB: 1, killsB: 0
    };
    if (metadata && metadata.type === "PLACEMENT" && metadata.placement) {
      return metadata.placement;
    }
    return basePlacement;
  }, [metadata]);

  const [placement, setPlacement] = React.useState(initialPlacement);

  React.useEffect(() => {
    const isDirty = canReportScore && (
      scoreA !== (match.scoreA ?? 0) ||
      scoreB !== (match.scoreB ?? 0) ||
      notes !== cleanMatchNotes(match.notes || "")
    );
    (window as any).bcHasUnsavedChanges = isDirty;
    return () => {
      (window as any).bcHasUnsavedChanges = false;
    };
  }, [canReportScore, scoreA, scoreB, notes, match]);

  // Dispute States
  const [disputeReason, setDisputeReason] = React.useState("Inaccurate score reported");
  const [disputeMessage, setDisputeMessage] = React.useState("");

  const activeDisputes = React.useMemo(() => disputes.filter(d => d.matchId === match.id), [disputes, match.id]);
  const hasDispute = activeDisputes.length > 0;

  const getDisputeEligibility = () => {
    if (!currentUser) return { allowed: false, reason: "You must be logged in to report a score dispute." };
    if (isOrganizer || isAssignedReferee) return { allowed: false, reason: "Officials and organizers cannot file match disputes." };
    
    const uId = currentUser.id;
    
    // Individual match check
    if (!isTeam) {
      if (match.playerAId === uId || match.playerBId === uId) {
        return { allowed: true };
      }
      return { allowed: false, reason: "Only participants in this exact match can report a dispute." };
    } else {
      // Team match check
      if (participants.length > 0) {
        const partA = participants.find(p => p.id === match.playerAId);
        const partB = participants.find(p => p.id === match.playerBId);
        
        const isMemberOrCaptainA = partA && (
          partA.id === uId ||
          partA.players?.some(pl => pl.id === uId) ||
          partA.substitutePlayers?.some(pl => pl.id === uId)
        );
        const isMemberOrCaptainB = partB && (
          partB.id === uId ||
          partB.players?.some(pl => pl.id === uId) ||
          partB.substitutePlayers?.some(pl => pl.id === uId)
        );
        
        if (isMemberOrCaptainA || isMemberOrCaptainB) {
          return { allowed: true };
        }
      }
      
      return { allowed: false, reason: "Only registered players or captains of the teams in this match can report a dispute." };
    }
  };

  const eligibility = getDisputeEligibility();
  const [showDisputeForm, setShowDisputeForm] = React.useState(false);

  // Custom Confirmation Modal state
  const [confirmModal, setConfirmModal] = React.useState<{
    isOpen: boolean;
    title: string;
    description: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: "",
    description: "",
    onConfirm: () => {}
  });

  // Focus trapping, Escape key, and focus restoration
  const modalRef = React.useRef<HTMLDivElement>(null);
  const lastActiveElementRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    lastActiveElementRef.current = document.activeElement as HTMLElement;
    return () => {
      const elem = lastActiveElementRef.current;
      if (elem) {
        setTimeout(() => elem.focus(), 50);
      }
    };
  }, []);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (confirmModal.isOpen) return; // Let confirmation modal handle its own keys
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key === "Tab") {
        const focusableElements = modalRef.current?.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (!focusableElements || focusableElements.length === 0) return;

        const firstElement = focusableElements[0] as HTMLElement;
        const lastElement = focusableElements[focusableElements.length - 1] as HTMLElement;

        if (e.shiftKey) {
          if (document.activeElement === firstElement) {
            lastElement.focus();
            e.preventDefault();
          }
        } else {
          if (document.activeElement === lastElement) {
            firstElement.focus();
            e.preventDefault();
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    // Autofocus Close button or first interactive element
    const firstInput = modalRef.current?.querySelector("input, select, button") as HTMLElement;
    if (firstInput) {
      firstInput.focus();
    }

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, confirmModal.isOpen]);

  // Sync scoreA, scoreB, and winnerAOrB from subUnits when isBestOfSubUnit
  React.useEffect(() => {
    if (!isBestOfSubUnit) return;
    const hasAnySubUnit = subUnits.some(w => w !== null);
    if (!hasAnySubUnit && match.status === MatchStatus.COMPLETED && (match.scoreA !== undefined || match.scoreB !== undefined)) {
      // Preserve existing aggregate series score for historical completed matches without sub-unit metadata
      return;
    }
    const winsA = subUnits.filter(w => w === 'A').length;
    const winsB = subUnits.filter(w => w === 'B').length;
    setScoreA(winsA);
    setScoreB(winsB);
    if (winsA > winsB) {
      setWinnerAOrB('A');
    } else if (winsB > winsA) {
      setWinnerAOrB('B');
    }
  }, [isBestOfSubUnit, subUnits, match.status, match.scoreA, match.scoreB]);

  // Auto detect winner choice on score change (for single matches)
  React.useEffect(() => {
    if (resultEntryType === ResultEntryType.WIN_DRAW_LOSS || isBestOfSubUnit) {
      // Manual selection handles WIN_DRAW_LOSS and isBestOfSubUnit
      return;
    }
    if (scoreA > scoreB) {
      setWinnerAOrB('A');
    } else if (scoreB > scoreA) {
      setWinnerAOrB('B');
    } else {
      if (gameSupportsDraws(game || "")) {
        setWinnerAOrB('draw');
      } else {
        setWinnerAOrB('A');
      }
    }
  }, [scoreA, scoreB, resultEntryType, isBestOfSubUnit, game]);

  const liveValidation = React.useMemo(() => {
    let isComplete = false;
    let statusText = "";
    let statusType: "waiting" | "incomplete" | "ready" | "winner" = "waiting";

    if (isBestOfSubUnit) {
      const winsA = subUnits.filter(w => w === 'A').length;
      const winsB = subUnits.filter(w => w === 'B').length;
      if (winsA >= targetWins) {
        return {
          isComplete: true,
          statusText: `Series Ready (${playerAName} won ${winsA}-${winsB})`,
          statusType: "winner" as const
        };
      }
      if (winsB >= targetWins) {
        return {
          isComplete: true,
          statusText: `Series Ready (${playerBName} won ${winsB}-${winsA})`,
          statusType: "winner" as const
        };
      }
      const hasAnySubUnit = subUnits.some(w => w !== null);
      if (!hasAnySubUnit && match.status === MatchStatus.COMPLETED) {
        const isA = (match.scoreA ?? 0) > (match.scoreB ?? 0) || match.winnerAOrB === 'A';
        const isB = (match.scoreB ?? 0) > (match.scoreA ?? 0) || match.winnerAOrB === 'B';
        const winName = isA ? playerAName : isB ? playerBName : "Decided";
        return {
          isComplete: true,
          statusText: `Series Completed (${winName} won ${match.scoreA ?? 0}-${match.scoreB ?? 0})`,
          statusType: "winner" as const
        };
      }
      const decidedCount = subUnits.filter(w => w !== null).length;
      return {
        isComplete: false,
        statusText: `Waiting for ${unitLabel} ${decidedCount + 1}...`,
        statusType: "waiting" as const
      };
    } else if (resultEntryType === ResultEntryType.WIN_DRAW_LOSS) {
      isComplete = true;
      if (winnerAOrB === 'draw') {
        statusText = "Draw Selected";
        statusType = "ready";
      } else {
        statusText = "Winner Detected";
        statusType = "winner";
      }
    } else if (resultEntryType === ResultEntryType.NUMERIC_SCORE) {
      if (scoreA === 0 && scoreB === 0) {
        statusText = "Incomplete Result";
        statusType = "incomplete";
        isComplete = false;
      } else {
        isComplete = true;
        if (scoreA === scoreB) {
          statusText = "Series Ready (Draw)";
          statusType = "ready";
        } else {
          statusText = "Winner Detected";
          statusType = "winner";
        }
      }
    } else if (resultEntryType === ResultEntryType.SET_SCORE || resultEntryType === ResultEntryType.ROUND_SCORE) {
      const isRound = resultEntryType === ResultEntryType.ROUND_SCORE;
      const label = isRound ? "Map" : (game?.toLowerCase().trim() === "carrom" ? "Board" : "Set");
      
      let winsA = 0;
      let winsB = 0;
      let playedCount = 0;
      let nextUnplayedIdx = -1;

      sets.forEach((s, idx) => {
        const sA = Number(s.scoreA) || 0;
        const sB = Number(s.scoreB) || 0;
        if (sA > 0 || sB > 0) {
          playedCount++;
          if (sA > sB) winsA++;
          else if (sB > sA) winsB++;
        } else {
          if (nextUnplayedIdx === -1) {
            nextUnplayedIdx = idx;
          }
        }
      });

      const targetWinsLocal = Math.ceil(sets.length / 2);
      if (winsA >= targetWinsLocal || winsB >= targetWinsLocal) {
        isComplete = true;
        statusText = "Series Ready";
        statusType = "winner";
      } else if (playedCount === sets.length) {
        isComplete = true;
        if (winsA === winsB) {
          statusText = "Series Ready (Draw)";
          statusType = "ready";
        } else {
          statusText = "Series Ready";
          statusType = "winner";
        }
      } else {
        isComplete = false;
        const nextNum = nextUnplayedIdx !== -1 ? nextUnplayedIdx + 1 : playedCount + 1;
        statusText = `Waiting for ${label} ${nextNum}...`;
        statusType = "waiting";
      }
    } else if (resultEntryType === ResultEntryType.CRICKET_SCORE) {
      if (cricket.runsA === 0 && cricket.runsB === 0) {
        statusText = "Incomplete Result";
        statusType = "incomplete";
        isComplete = false;
      } else {
        isComplete = true;
        if (cricket.runsA === cricket.runsB) {
          statusText = "Series Ready (Draw)";
          statusType = "ready";
        } else {
          statusText = "Winner Detected";
          statusType = "winner";
        }
      }
    } else if (resultEntryType === ResultEntryType.PLACEMENT) {
      if (placement.placementA === 1 && placement.placementB === 1 && scoreA === 0 && scoreB === 0) {
        statusText = "Incomplete Result";
        statusType = "incomplete";
        isComplete = false;
      } else {
        isComplete = true;
        if (scoreA === scoreB) {
          statusText = "Series Ready (Draw)";
          statusType = "ready";
        } else {
          statusText = "Winner Detected";
          statusType = "winner";
        }
      }
    }

    return { isComplete, statusText, statusType };
  }, [isBestOfSubUnit, subUnits, targetWins, unitLabel, resultEntryType, scoreA, scoreB, winnerAOrB, sets, cricket, placement, game, playerAName, playerBName]);

  const handleScreenshotChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setScreenshot(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canReportScore) return;

    let humanSummary = "";
    let serializationMeta: any = null;

    if (isBestOfSubUnit) {
      const winsA = subUnits.filter(w => w === 'A').length;
      const winsB = subUnits.filter(w => w === 'B').length;
      const hasAnySubUnit = subUnits.some(w => w !== null);

      const finalScoreA = hasAnySubUnit ? winsA : scoreA;
      const finalScoreB = hasAnySubUnit ? winsB : scoreB;
      const seriesWinner: 'A' | 'B' = hasAnySubUnit
        ? (winsA >= targetWins ? 'A' : winsB >= targetWins ? 'B' : (winsA > winsB ? 'A' : 'B'))
        : (winnerAOrB === 'B' ? 'B' : 'A');

      const playedUnitsList = subUnits
        .slice(0, visibleSubUnitsCount)
        .map((w, idx) => ({
          unitIndex: idx,
          unitNumber: idx + 1,
          winner: w,
          winnerName: w === 'A' ? playerAName : playerBName,
        }))
        .filter(u => u.winner !== null);

      const breakdown = playedUnitsList
        .map(u => `${unitLabel} ${u.unitNumber}: ${u.winnerName}`)
        .join(" | ");

      humanSummary = playedUnitsList.length > 0
        ? `Series result (${effectiveFormat}): ${playerAName} (${finalScoreA}) vs (${finalScoreB}) ${playerBName}\n${unitLabel}s breakdown: ${breakdown}`
        : `Series result (${effectiveFormat}): ${playerAName} (${finalScoreA}) vs (${finalScoreB}) ${playerBName}`;

      serializationMeta = hasAnySubUnit ? {
        type: "BEST_OF_SUB_UNITS",
        subUnitType,
        matchFormat: effectiveFormat,
        scoreA: finalScoreA,
        scoreB: finalScoreB,
        winnerAOrB: seriesWinner,
        subUnits: playedUnitsList,
        sets: playedUnitsList.map(u => ({
          scoreA: u.winner === 'A' ? 1 : 0,
          scoreB: u.winner === 'B' ? 1 : 0
        }))
      } : (metadata || null);

      onSubmit(finalScoreA, finalScoreB, notes, seriesWinner, screenshot, screenshots, serializationMeta);
      return;
    }

    if (resultEntryType === ResultEntryType.WIN_DRAW_LOSS) {
      humanSummary = `Result declared: ${winnerAOrB === 'A' ? playerAName : winnerAOrB === 'B' ? playerBName : "Draw"}`;
      serializationMeta = { type: "WIN_DRAW_LOSS", winnerAOrB };
    } else if (resultEntryType === ResultEntryType.NUMERIC_SCORE) {
      humanSummary = `Final score: ${playerAName} ${scoreA} - ${scoreB} ${playerBName}`;
      serializationMeta = { type: resultEntryType, scoreA, scoreB };
    } else if (resultEntryType === ResultEntryType.SET_SCORE || resultEntryType === ResultEntryType.ROUND_SCORE) {
      const isRound = resultEntryType === ResultEntryType.ROUND_SCORE;
      const label = isRound ? "Map" : (game?.toLowerCase().trim() === "carrom" ? "Board" : "Set");
      const setDetails = sets
        .map((s, i) => `${label} ${i + 1}: ${s.scoreA}-${s.scoreB}`)
        .join(" | ");
      humanSummary = `${isRound ? "Match" : "Series"} result: ${playerAName} (${scoreA}) vs (${scoreB}) ${playerBName}\n${label}s breakdown: ${setDetails}`;
      serializationMeta = { type: resultEntryType, sets };
    } else if (resultEntryType === ResultEntryType.CRICKET_SCORE) {
      humanSummary = `${playerAName}: ${cricket.runsA}/${cricket.wicketsA} in ${cricket.oversA} ov | ${playerBName}: ${cricket.runsB}/${cricket.wicketsB} in ${cricket.oversB} ov`;
      serializationMeta = { type: "CRICKET_SCORE", cricket };
    } else if (resultEntryType === ResultEntryType.PLACEMENT) {
      humanSummary = `${playerAName}: Rank #${placement.placementA} with ${placement.killsA} kills (${scoreA} pts) | ${playerBName}: Rank #${placement.placementB} with ${placement.killsB} kills (${scoreB} pts)`;
      serializationMeta = { type: "PLACEMENT", placement };
    }

    onSubmit(scoreA, scoreB, notes, winnerAOrB, screenshot, screenshots, serializationMeta);
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  const hasNotesSaved = Boolean(notes.trim());
  const evidenceCount = (screenshot ? 1 : 0) + screenshots.length;

  const formatBannerTitle = isBestOfSubUnit
    ? `${unitLabel} Winner (${effectiveFormat})`
    : resultEntryType === ResultEntryType.WIN_DRAW_LOSS
    ? "Win / Draw / Loss"
    : resultEntryType === ResultEntryType.NUMERIC_SCORE
    ? `Numeric Score (${effectiveFormat || "Single Match"})`
    : resultEntryType === ResultEntryType.ROUND_SCORE
    ? `Round Score (${effectiveFormat || "Single Match"})`
    : resultEntryType === ResultEntryType.SET_SCORE
    ? `Set / Board Score (${effectiveFormat || "BO3"})`
    : resultEntryType === ResultEntryType.CRICKET_SCORE
    ? "Cricket Innings Score"
    : "Battle Royale Placement & Kills";

  const formatBannerHint = isBestOfSubUnit
    ? `First to ${targetWins} ${unitLabel.toLowerCase()} win${targetWins === 1 ? "" : "s"}`
    : resultEntryType === ResultEntryType.WIN_DRAW_LOSS
    ? "Select winner or draw"
    : resultEntryType === ResultEntryType.NUMERIC_SCORE
    ? "Winner auto-detected from score"
    : resultEntryType === ResultEntryType.ROUND_SCORE
    ? "Enter rounds per map"
    : resultEntryType === ResultEntryType.SET_SCORE
    ? "Enter scores per played set"
    : resultEntryType === ResultEntryType.CRICKET_SCORE
    ? "Enter runs, wickets & overs"
    : "Rank & kills auto-calculate points";

  const displayedSeriesScoreA =
    resultEntryType === ResultEntryType.SET_SCORE || resultEntryType === ResultEntryType.ROUND_SCORE
      ? sets.filter(
          (s) =>
            (Number(s.scoreA) || 0) > (Number(s.scoreB) || 0) &&
            ((Number(s.scoreA) || 0) > 0 || (Number(s.scoreB) || 0) > 0)
        ).length
      : scoreA;

  const displayedSeriesScoreB =
    resultEntryType === ResultEntryType.SET_SCORE || resultEntryType === ResultEntryType.ROUND_SCORE
      ? sets.filter(
          (s) =>
            (Number(s.scoreB) || 0) > (Number(s.scoreA) || 0) &&
            ((Number(s.scoreA) || 0) > 0 || (Number(s.scoreB) || 0) > 0)
        ).length
      : scoreB;

  const statusToneClass =
    liveValidation.statusType === "winner"
      ? "text-orange-400"
      : liveValidation.statusType === "ready"
      ? "text-emerald-400"
      : liveValidation.statusType === "incomplete"
      ? "text-slate-400"
      : "text-blue-400";

  return (
    <div
      className="fixed inset-0 z-50 flex justify-center items-start md:items-center p-0 sm:p-3 lg:p-4 bg-slate-950/80 backdrop-blur-sm cursor-pointer overflow-y-auto"
      id="match-details-overlay"
      onClick={handleBackdropClick}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="match-details-title"
        className="w-full max-w-4xl min-h-[100dvh] sm:min-h-0 sm:rounded-2xl border-0 sm:border border-slate-800 bg-slate-900 shadow-2xl transition-all cursor-default flex flex-col sm:my-auto"
        id="match-details-modal"
      >
        {/* Compact Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 bg-slate-950/60 px-4 py-2 sm:px-5 sm:py-2.5 sm:rounded-t-2xl shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 id="match-details-title" className="text-sm sm:text-base font-bold text-slate-100 whitespace-nowrap">
                Match Details
              </h3>
              <span className="text-slate-500 text-xs" aria-hidden="true">·</span>
              <span className="text-xs font-mono font-semibold text-blue-400 truncate">
                {match.roundName}
              </span>
              {isAssignedReferee && (
                <>
                  <span className="text-slate-500 text-xs" aria-hidden="true">·</span>
                  <span
                    className="text-[11px] font-medium text-emerald-400 inline-flex items-center gap-1 whitespace-nowrap"
                    id="header-official-referee-badge"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    {officiatingStatus.type === "OVERRIDE" ? "Match Referee (Override)" : "Tournament Referee (Default)"}
                  </span>
                </>
              )}
              {officiatingStatus.type === "ORGANIZER_MANAGED" && (
                <>
                  <span className="text-slate-500 text-xs" aria-hidden="true">·</span>
                  <span
                    className="text-[11px] font-medium text-purple-300 inline-flex items-center gap-1 whitespace-nowrap"
                    id="header-organizer-managed-badge"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                    Organizer-Managed
                  </span>
                </>
              )}
              {!isAssignedReferee && officiatingStatus.type === "OVERRIDE" && (
                <>
                  <span className="text-slate-500 text-xs" aria-hidden="true">·</span>
                  <span className="text-[11px] font-medium text-amber-400 truncate">
                    Override: {officiatingStatus.refereeName}
                  </span>
                </>
              )}
              {!isAssignedReferee && officiatingStatus.type === "DEFAULT" && (
                <>
                  <span className="text-slate-500 text-xs" aria-hidden="true">·</span>
                  <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap">
                    Tournament Default
                  </span>
                </>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close match details"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition shrink-0 cursor-pointer"
            id="btn-close-match-modal"
          >
            <X className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>
        </div>

        {/* Form wraps body + bottom-fixed footer without internal body scroll */}
        <form onSubmit={handleFormSubmit} className="flex flex-col flex-1">
          <div className="px-3.5 py-2.5 sm:px-5 sm:py-3 space-y-2.5 flex-1">
            {/* Organizer / Admin Pending Score Submissions Review Panel */}
            <MatchScoreSubmissionsReview
              matchId={match.matchId || match.id}
              match={match}
              isOrganizer={isOrganizer}
              isAdmin={(currentUser?.role as any) === "admin" || (currentUser?.role as any) === "SUPER_ADMIN" || currentUser?.role === UserRole.DEVELOPER}
              currentUser={currentUser}
              participants={participants}
              tournament={effectiveTournament}
              onApproved={async () => {
                if (onRefreshTournament) {
                  await onRefreshTournament();
                }
                onClose();
              }}
              onRejected={async () => {
                if (onRefreshTournament) {
                  await onRefreshTournament();
                }
              }}
              onRefreshTournament={onRefreshTournament}
            />

            {/* Compact Rules & Live Status Strip */}
            <div
              className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-1.5 rounded-lg border border-slate-800/80 bg-slate-950/60"
              id="match-rules-format-banner"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-bold text-slate-200 whitespace-nowrap">
                  {formatBannerTitle}
                </span>
                <span className="text-slate-500 text-xs hidden sm:inline" aria-hidden="true">·</span>
                <span className="text-[11px] text-slate-400 hidden sm:inline truncate">
                  {formatBannerHint}
                </span>
              </div>
              {hasBothRealParticipants && (
                <span className={`text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap ${statusToneClass}`}>
                  {liveValidation.statusType === "winner" && <Trophy className="w-3 h-3 shrink-0" />}
                  {liveValidation.statusText}
                </span>
              )}
            </div>

            {/* Wide 2-Column Workspace: Score & Rounds (Left) + Notes, Evidence & Notices (Right) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
              <div className="lg:col-span-7 space-y-2.5">
                {/* Game-Aware Best-Of Sub-Unit Winner Result Entry UI (All Visible Rounds) */}
                {isBestOfSubUnit && (
                  <div className="space-y-2" id="best-of-subunit-entry-section">
                    {/* Unified Series Scoreboard */}
                    <div
                      className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 sm:px-3.5"
                      id="live-series-summary"
                    >
                      <div className="flex items-center justify-between gap-2 sm:gap-3">
                        <div className="flex-1 min-w-0 text-left">
                          <div className="flex items-center gap-1.5">
                            {winnerAOrB === "A" && liveValidation.isComplete && (
                              <Trophy className="h-3.5 w-3.5 text-orange-400 shrink-0" />
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                if (onViewProfile && match.playerAId && !match.playerAId.startsWith("mock-")) {
                                  onViewProfile(match.playerAId, isTeam ? "team" : "player", playerAName);
                                }
                              }}
                              disabled={!onViewProfile || !match.playerAId || match.playerAId.startsWith("mock-")}
                              className={`font-bold text-xs sm:text-sm truncate text-left ${
                                match.playerAId && !match.playerAId.startsWith("mock-") && onViewProfile
                                  ? "text-blue-400 hover:underline cursor-pointer"
                                  : "text-slate-100 cursor-default"
                              }`}
                              title={playerAName}
                            >
                              {playerAName}
                            </button>
                          </div>
                          <span className="text-[10px] font-mono text-slate-500 block">
                            {winnerAOrB === "A" && liveValidation.isComplete ? (
                              <span className="text-orange-400 font-semibold">Series Winner</span>
                            ) : (
                              `${unitLabel} wins`
                            )}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800">
                          <span
                            className={`text-lg sm:text-xl font-black tabular-nums leading-none ${
                              winnerAOrB === "A" && liveValidation.isComplete
                                ? "text-orange-400"
                                : scoreA > 0
                                ? "text-slate-100"
                                : "text-slate-400"
                            }`}
                          >
                            {scoreA}
                          </span>
                          <span className="text-xs font-mono text-slate-500 font-bold">:</span>
                          <span
                            className={`text-lg sm:text-xl font-black tabular-nums leading-none ${
                              winnerAOrB === "B" && liveValidation.isComplete
                                ? "text-orange-400"
                                : scoreB > 0
                                ? "text-slate-100"
                                : "text-slate-400"
                            }`}
                          >
                            {scoreB}
                          </span>
                        </div>

                        <div className="flex-1 min-w-0 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (onViewProfile && match.playerBId && !match.playerBId.startsWith("mock-")) {
                                  onViewProfile(match.playerBId, isTeam ? "team" : "player", playerBName);
                                }
                              }}
                              disabled={!onViewProfile || !match.playerBId || match.playerBId.startsWith("mock-")}
                              className={`font-bold text-xs sm:text-sm truncate text-right ${
                                match.playerBId && !match.playerBId.startsWith("mock-") && onViewProfile
                                  ? "text-blue-400 hover:underline cursor-pointer"
                                  : "text-slate-100 cursor-default"
                              }`}
                              title={playerBName}
                            >
                              {playerBName}
                            </button>
                            {winnerAOrB === "B" && liveValidation.isComplete && (
                              <Trophy className="h-3.5 w-3.5 text-orange-400 shrink-0" />
                            )}
                          </div>
                          <span className="text-[10px] font-mono text-slate-500 block">
                            {winnerAOrB === "B" && liveValidation.isComplete ? (
                              <span className="text-orange-400 font-semibold">Series Winner</span>
                            ) : (
                              `${unitLabel} wins`
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* All Visible Rounds / Maps Simultaneously Rendered in Compact Rows */}
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 divide-y divide-slate-800/70">
                      {Array.from({ length: visibleSubUnitsCount }).map((_, idx) => {
                        const currentWinner = subUnits[idx];
                        const isActivePending = !liveValidation.isComplete && currentWinner === null && idx === visibleSubUnitsCount - 1;
                        return (
                          <div
                            key={idx}
                            className={`flex items-center justify-between gap-2 px-2.5 py-1.5 transition-colors first:rounded-t-xl last:rounded-b-xl ${
                              isActivePending ? "bg-blue-950/15" : ""
                            }`}
                            id={`subunit-row-${idx}`}
                          >
                            <div className="flex items-center gap-1.5 w-24 sm:w-28 shrink-0">
                              <span
                                className={`text-xs font-mono font-bold tabular-nums whitespace-nowrap ${
                                  isActivePending ? "text-blue-300" : "text-slate-300"
                                }`}
                              >
                                {unitLabel} {idx + 1}
                              </span>
                              <span className="text-[10px] font-mono text-slate-500 whitespace-nowrap">
                                /{maxUnits}
                              </span>
                              {isActivePending && (
                                <span className="text-[10px] font-semibold text-blue-400 hidden sm:inline">
                                  · Next
                                </span>
                              )}
                            </div>

                            <div className="grid grid-cols-2 gap-1.5 flex-1 min-w-0">
                              <button
                                type="button"
                                disabled={!canReportScore || !effectiveCanEdit}
                                onClick={() => handleSelectSubUnitWinner(idx, "A")}
                                className={`min-h-[34px] py-1 px-2.5 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed disabled:opacity-75 ${
                                  currentWinner === "A"
                                    ? "bg-orange-500 hover:bg-orange-400 text-slate-950 font-bold shadow-sm ring-1 ring-orange-300/60"
                                    : isActivePending
                                    ? "bg-slate-900 hover:bg-slate-800 text-slate-100 border border-slate-700"
                                    : "bg-slate-900/80 hover:bg-slate-800 text-slate-300 border border-slate-800"
                                }`}
                                id={`btn-subunit-${idx}-winner-a`}
                              >
                                {currentWinner === "A" && <span className="font-black">✓</span>}
                                <span className="truncate">{playerAName}</span>
                              </button>

                              <button
                                type="button"
                                disabled={!canReportScore || !effectiveCanEdit}
                                onClick={() => handleSelectSubUnitWinner(idx, "B")}
                                className={`min-h-[34px] py-1 px-2.5 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed disabled:opacity-75 ${
                                  currentWinner === "B"
                                    ? "bg-orange-500 hover:bg-orange-400 text-slate-950 font-bold shadow-sm ring-1 ring-orange-300/60"
                                    : isActivePending
                                    ? "bg-slate-900 hover:bg-slate-800 text-slate-100 border border-slate-700"
                                    : "bg-slate-900/80 hover:bg-slate-800 text-slate-300 border border-slate-800"
                                }`}
                                id={`btn-subunit-${idx}-winner-b`}
                              >
                                {currentWinner === "B" && <span className="font-black">✓</span>}
                                <span className="truncate">{playerBName}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

            {/* Universal Result Entry UI: WIN_DRAW_LOSS */}
            {!isBestOfSubUnit && resultEntryType === ResultEntryType.WIN_DRAW_LOSS && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {/* Card Player A */}
                <button
                  type="button"
                  disabled={!canReportScore || !effectiveCanEdit}
                  onClick={() => {
                    setWinnerAOrB("A");
                    setScoreA(1);
                    setScoreB(0);
                  }}
                  className={`p-3 rounded-xl border text-center transition flex flex-col items-center justify-center gap-1 group cursor-pointer disabled:cursor-not-allowed ${
                    winnerAOrB === "A"
                      ? "border-orange-500 bg-orange-950/15"
                      : winnerAOrB === "B" || winnerAOrB === "draw"
                      ? "border-slate-800 bg-slate-950/70 hover:border-slate-700 hover:bg-slate-900/40"
                      : "border-slate-800 bg-slate-950 hover:border-slate-700 hover:bg-slate-900/40"
                  }`}
                  id="btn-select-winner-a"
                >
                  <span className="text-[10px] font-mono text-slate-500 uppercase">Side A</span>
                  <span className="font-bold text-sm text-slate-100 truncate max-w-full flex items-center justify-center gap-1">
                    {winnerAOrB === "A" && <Trophy className="h-3.5 w-3.5 text-orange-400 shrink-0" />}
                    {playerAName}
                  </span>
                  <span className={`text-[10px] font-semibold ${winnerAOrB === "A" ? "text-orange-400" : "text-slate-500"}`}>
                    {winnerAOrB === "A" ? "✓ Winner" : "Select winner"}
                  </span>
                </button>

                {/* Draw Button */}
                {gameSupportsDraws(game || "") ? (
                  <button
                    type="button"
                    disabled={!canReportScore || !effectiveCanEdit}
                    onClick={() => {
                      setWinnerAOrB("draw");
                      setScoreA(0);
                      setScoreB(0);
                    }}
                    className={`p-3 rounded-xl border text-center transition flex flex-col items-center justify-center gap-1 group cursor-pointer disabled:cursor-not-allowed ${
                      winnerAOrB === "draw"
                        ? "border-orange-500 bg-orange-950/15"
                        : winnerAOrB === "A" || winnerAOrB === "B"
                        ? "border-slate-800 bg-slate-950/70 hover:border-slate-700 hover:bg-slate-900/40"
                        : "border-slate-800 bg-slate-950 hover:border-slate-700 hover:bg-slate-900/40"
                    }`}
                    id="btn-select-draw"
                  >
                    <span className="text-[10px] font-mono text-slate-500 uppercase">Outcome</span>
                    <span className="font-bold text-sm text-slate-100">Draw / Tie</span>
                    <span className={`text-[10px] font-semibold ${winnerAOrB === "draw" ? "text-orange-400" : "text-slate-500"}`}>
                      {winnerAOrB === "draw" ? "✓ Selected Draw" : "Select draw"}
                    </span>
                  </button>
                ) : (
                  <div className="flex items-center justify-center border border-dashed border-slate-800 rounded-xl p-3 text-[11px] text-slate-500 text-center">
                    Draws disabled
                  </div>
                )}

                {/* Card Player B */}
                <button
                  type="button"
                  disabled={!canReportScore || !effectiveCanEdit}
                  onClick={() => {
                    setWinnerAOrB("B");
                    setScoreA(0);
                    setScoreB(1);
                  }}
                  className={`p-3 rounded-xl border text-center transition flex flex-col items-center justify-center gap-1 group cursor-pointer disabled:cursor-not-allowed ${
                    winnerAOrB === "B"
                      ? "border-orange-500 bg-orange-950/15"
                      : winnerAOrB === "A" || winnerAOrB === "draw"
                      ? "border-slate-800 bg-slate-950/70 hover:border-slate-700 hover:bg-slate-900/40"
                      : "border-slate-800 bg-slate-950 hover:border-slate-700 hover:bg-slate-900/40"
                  }`}
                  id="btn-select-winner-b"
                >
                  <span className="text-[10px] font-mono text-slate-500 uppercase">Side B</span>
                  <span className="font-bold text-sm text-slate-100 truncate max-w-full flex items-center justify-center gap-1">
                    {winnerAOrB === "B" && <Trophy className="h-3.5 w-3.5 text-orange-400 shrink-0" />}
                    {playerBName}
                  </span>
                  <span className={`text-[10px] font-semibold ${winnerAOrB === "B" ? "text-orange-400" : "text-slate-500"}`}>
                    {winnerAOrB === "B" ? "✓ Winner" : "Select winner"}
                  </span>
                </button>
              </div>
            )}

            {/* NUMERIC_SCORE */}
            {!isBestOfSubUnit && resultEntryType === ResultEntryType.NUMERIC_SCORE && (() => {
              const isWinnerA = winnerAOrB === "A" && (scoreA > 0 || scoreB > 0);
              const isWinnerB = winnerAOrB === "B" && (scoreA > 0 || scoreB > 0);
              const hasPlayed = scoreA > 0 || scoreB > 0;
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Competitor A */}
                  <div
                    className={`p-3 rounded-xl border text-center transition ${
                      isWinnerA
                        ? "border-orange-500 bg-orange-950/15"
                        : isWinnerB
                        ? "border-slate-800 bg-slate-950/70"
                        : "border-slate-800 bg-slate-950"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div
                        onClick={() => {
                          if (onViewProfile && match.playerAId && !match.playerAId.startsWith("mock-")) {
                            onViewProfile(match.playerAId, isTeam ? "team" : "player", playerAName);
                          }
                        }}
                        className={`font-bold text-sm truncate flex items-center gap-1 ${
                          match.playerAId && !match.playerAId.startsWith("mock-")
                            ? "text-blue-400 hover:text-blue-300 hover:underline cursor-pointer"
                            : "text-slate-200"
                        }`}
                        title={playerAName}
                      >
                        {isWinnerA && <Trophy className="h-3.5 w-3.5 text-orange-400 shrink-0" />}
                        {playerAName}
                      </div>
                      <span className="text-[10px] font-mono text-slate-500 shrink-0">
                        {isWinnerA ? (
                          <span className="text-orange-400 font-bold">Winner</span>
                        ) : winnerAOrB === "draw" && hasPlayed ? (
                          "Draw"
                        ) : (
                          "Side A"
                        )}
                      </span>
                    </div>
                    {canReportScore && match.playerAId ? (
                      <SmartNumberInput
                        min={0}
                        value={scoreA}
                        onChange={(val) => {
                          const sA = val === "" ? 0 : Number(val);
                          setScoreA(sA);
                          if (sA > scoreB) setWinnerAOrB("A");
                          else if (scoreB > sA) setWinnerAOrB("B");
                          else setWinnerAOrB("draw");
                        }}
                        defaultValue={0}
                        disabled={!effectiveCanEdit}
                        className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-center text-lg font-extrabold tabular-nums text-orange-400 outline-none focus:border-orange-500 transition disabled:opacity-75"
                        id="score-input-a"
                        required
                      />
                    ) : (
                      <div className="text-xl font-extrabold tabular-nums text-slate-100">{match.scoreA ?? "-"}</div>
                    )}
                  </div>

                  {/* Competitor B */}
                  <div
                    className={`p-3 rounded-xl border text-center transition ${
                      isWinnerB
                        ? "border-orange-500 bg-orange-950/15"
                        : isWinnerA
                        ? "border-slate-800 bg-slate-950/70"
                        : "border-slate-800 bg-slate-950"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div
                        onClick={() => {
                          if (onViewProfile && match.playerBId && !match.playerBId.startsWith("mock-")) {
                            onViewProfile(match.playerBId, isTeam ? "team" : "player", playerBName);
                          }
                        }}
                        className={`font-bold text-sm truncate flex items-center gap-1 ${
                          match.playerBId && !match.playerBId.startsWith("mock-")
                            ? "text-blue-400 hover:text-blue-300 hover:underline cursor-pointer"
                            : "text-slate-200"
                        }`}
                        title={playerBName}
                      >
                        {isWinnerB && <Trophy className="h-3.5 w-3.5 text-orange-400 shrink-0" />}
                        {playerBName}
                      </div>
                      <span className="text-[10px] font-mono text-slate-500 shrink-0">
                        {isWinnerB ? (
                          <span className="text-orange-400 font-bold">Winner</span>
                        ) : winnerAOrB === "draw" && hasPlayed ? (
                          "Draw"
                        ) : (
                          "Side B"
                        )}
                      </span>
                    </div>
                    {canReportScore && match.playerBId ? (
                      <SmartNumberInput
                        min={0}
                        value={scoreB}
                        onChange={(val) => {
                          const sB = val === "" ? 0 : Number(val);
                          setScoreB(sB);
                          if (scoreA > sB) setWinnerAOrB("A");
                          else if (sB > scoreA) setWinnerAOrB("B");
                          else setWinnerAOrB("draw");
                        }}
                        defaultValue={0}
                        disabled={!effectiveCanEdit}
                        className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-center text-lg font-extrabold tabular-nums text-orange-400 outline-none focus:border-orange-500 transition disabled:opacity-75"
                        id="score-input-b"
                        required
                      />
                    ) : (
                      <div className="text-xl font-extrabold tabular-nums text-slate-100">{match.scoreB ?? "-"}</div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* SET_SCORE / ROUND_SCORE */}
            {!isBestOfSubUnit && (resultEntryType === ResultEntryType.SET_SCORE || resultEntryType === ResultEntryType.ROUND_SCORE) && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-800 bg-slate-950/75">
                  <span className={`text-xs sm:text-sm font-bold truncate flex-1 ${winnerAOrB === "A" ? "text-orange-400" : "text-slate-200"}`} title={playerAName}>
                    {playerAName}
                  </span>
                  <div className="flex items-center gap-2 shrink-0 px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-800 tabular-nums">
                    <span className={`text-lg font-black ${winnerAOrB === "A" ? "text-orange-400" : "text-slate-200"}`}>{scoreA}</span>
                    <span className="text-xs font-mono text-slate-500">:</span>
                    <span className={`text-lg font-black ${winnerAOrB === "B" ? "text-orange-400" : "text-slate-200"}`}>{scoreB}</span>
                  </div>
                  <span className={`text-xs sm:text-sm font-bold truncate flex-1 text-right ${winnerAOrB === "B" ? "text-orange-400" : "text-slate-200"}`} title={playerBName}>
                    {playerBName}
                  </span>
                </div>

                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold block">
                    {unitLabel}-by-{unitLabel} Scores
                  </span>
                  <div
                    className={`grid gap-2 ${
                      sets.length === 1
                        ? "grid-cols-1"
                        : sets.length === 3
                        ? "grid-cols-1 sm:grid-cols-3"
                        : "grid-cols-2 sm:grid-cols-3 md:grid-cols-5"
                    }`}
                  >
                    {sets.map((set, idx) => (
                      <div key={idx} className="flex flex-col bg-slate-900/50 p-2 rounded-lg border border-slate-800/80">
                        <div className="text-[10px] font-mono font-bold text-slate-400 mb-1.5 text-center">
                          {unitLabel} {idx + 1}
                        </div>
                        {canReportScore ? (
                          <div className="flex items-center justify-between gap-1">
                            <SmartNumberInput
                              min={0}
                              value={set.scoreA}
                              onChange={(val) => {
                                const updatedSets = [...sets];
                                updatedSets[idx].scoreA = val === "" ? 0 : Number(val);
                                setSets(updatedSets);

                                let winsA = 0;
                                let winsB = 0;
                                updatedSets.forEach((s) => {
                                  const sA = Number(s.scoreA) || 0;
                                  const sB = Number(s.scoreB) || 0;
                                  if (sA > sB) winsA++;
                                  else if (sB > sA) winsB++;
                                });
                                setScoreA(winsA);
                                setScoreB(winsB);
                                if (winsA > winsB) setWinnerAOrB("A");
                                else if (winsB > winsA) setWinnerAOrB("B");
                                else setWinnerAOrB("draw");
                              }}
                              defaultValue={0}
                              disabled={!effectiveCanEdit}
                              className="w-full rounded bg-slate-950 border border-slate-800 text-center py-1 text-xs font-bold tabular-nums text-blue-400 outline-none focus:border-orange-500 transition"
                            />
                            <span className="text-xs font-mono text-slate-500 px-0.5">-</span>
                            <SmartNumberInput
                              min={0}
                              value={set.scoreB}
                              onChange={(val) => {
                                const updatedSets = [...sets];
                                updatedSets[idx].scoreB = val === "" ? 0 : Number(val);
                                setSets(updatedSets);

                                let winsA = 0;
                                let winsB = 0;
                                updatedSets.forEach((s) => {
                                  const sA = Number(s.scoreA) || 0;
                                  const sB = Number(s.scoreB) || 0;
                                  if (sA > sB) winsA++;
                                  else if (sB > sA) winsB++;
                                });
                                setScoreA(winsA);
                                setScoreB(winsB);
                                if (winsA > winsB) setWinnerAOrB("A");
                                else if (winsB > winsA) setWinnerAOrB("B");
                                else setWinnerAOrB("draw");
                              }}
                              defaultValue={0}
                              disabled={!effectiveCanEdit}
                              className="w-full rounded bg-slate-950 border border-slate-800 text-center py-1 text-xs font-bold tabular-nums text-blue-400 outline-none focus:border-orange-500 transition"
                            />
                          </div>
                        ) : (
                          <div className="text-center font-bold text-xs tabular-nums text-slate-300 py-1">
                            {set.scoreA} - {set.scoreB}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* CRICKET_SCORE */}
            {!isBestOfSubUnit && resultEntryType === ResultEntryType.CRICKET_SCORE && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Cricket Competitor A */}
                <div
                  className={`p-3 rounded-xl border transition ${
                    winnerAOrB === "A" ? "border-orange-500 bg-orange-950/15" : "border-slate-800 bg-slate-950"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-bold text-sm text-slate-200 truncate" title={playerAName}>
                      {playerAName}
                    </span>
                    {winnerAOrB === "A" && <span className="text-[10px] font-bold text-orange-400 shrink-0">✓ Winner</span>}
                  </div>
                  {canReportScore ? (
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center gap-2">
                        <label className="text-[11px] font-mono text-slate-400">Runs</label>
                        <SmartNumberInput
                          min={0}
                          value={cricket.runsA}
                          onChange={(val) => {
                            const updated = { ...cricket, runsA: val === "" ? 0 : Number(val) };
                            setCricket(updated);
                            setScoreA(updated.runsA);
                            if (updated.runsA > cricket.runsB) setWinnerAOrB("A");
                            else if (cricket.runsB > updated.runsA) setWinnerAOrB("B");
                            else setWinnerAOrB("draw");
                          }}
                          defaultValue={0}
                          disabled={!effectiveCanEdit}
                          className="w-20 rounded bg-slate-900 border border-slate-800 text-center py-1 text-xs font-bold tabular-nums text-orange-400 outline-none focus:border-orange-500"
                        />
                      </div>
                      <div className="flex justify-between items-center gap-2">
                        <label className="text-[11px] font-mono text-slate-400">Wickets</label>
                        <SmartNumberInput
                          min={0}
                          max={11}
                          value={cricket.wicketsA}
                          onChange={(val) => {
                            setCricket((prev) => ({ ...prev, wicketsA: val === "" ? 0 : Number(val) }));
                          }}
                          defaultValue={0}
                          disabled={!effectiveCanEdit}
                          className="w-20 rounded bg-slate-900 border border-slate-800 text-center py-1 text-xs font-bold tabular-nums text-slate-200 outline-none focus:border-orange-500"
                        />
                      </div>
                      <div className="flex justify-between items-center gap-2">
                        <label className="text-[11px] font-mono text-slate-400">Overs</label>
                        <SmartNumberInput
                          min={0}
                          max={50}
                          step={0.1}
                          value={cricket.oversA}
                          onChange={(val) => {
                            setCricket((prev) => ({ ...prev, oversA: val === "" ? 0 : Number(val) }));
                          }}
                          defaultValue={0}
                          disabled={!effectiveCanEdit}
                          className="w-20 rounded bg-slate-900 border border-slate-800 text-center py-1 text-xs font-bold tabular-nums text-slate-200 outline-none focus:border-orange-500"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="text-sm font-bold tabular-nums text-slate-300">
                      {cricket.runsA} / {cricket.wicketsA} ({cricket.oversA} ov)
                    </div>
                  )}
                </div>

                {/* Cricket Competitor B */}
                <div
                  className={`p-3 rounded-xl border transition ${
                    winnerAOrB === "B" ? "border-orange-500 bg-orange-950/15" : "border-slate-800 bg-slate-950"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-bold text-sm text-slate-200 truncate" title={playerBName}>
                      {playerBName}
                    </span>
                    {winnerAOrB === "B" && <span className="text-[10px] font-bold text-orange-400 shrink-0">✓ Winner</span>}
                  </div>
                  {canReportScore ? (
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center gap-2">
                        <label className="text-[11px] font-mono text-slate-400">Runs</label>
                        <SmartNumberInput
                          min={0}
                          value={cricket.runsB}
                          onChange={(val) => {
                            const updated = { ...cricket, runsB: val === "" ? 0 : Number(val) };
                            setCricket(updated);
                            setScoreB(updated.runsB);
                            if (cricket.runsA > updated.runsB) setWinnerAOrB("A");
                            else if (updated.runsB > cricket.runsA) setWinnerAOrB("B");
                            else setWinnerAOrB("draw");
                          }}
                          defaultValue={0}
                          disabled={!effectiveCanEdit}
                          className="w-20 rounded bg-slate-900 border border-slate-800 text-center py-1 text-xs font-bold tabular-nums text-orange-400 outline-none focus:border-orange-500"
                        />
                      </div>
                      <div className="flex justify-between items-center gap-2">
                        <label className="text-[11px] font-mono text-slate-400">Wickets</label>
                        <SmartNumberInput
                          min={0}
                          max={11}
                          value={cricket.wicketsB}
                          onChange={(val) => {
                            setCricket((prev) => ({ ...prev, wicketsB: val === "" ? 0 : Number(val) }));
                          }}
                          defaultValue={0}
                          disabled={!effectiveCanEdit}
                          className="w-20 rounded bg-slate-900 border border-slate-800 text-center py-1 text-xs font-bold tabular-nums text-slate-200 outline-none focus:border-orange-500"
                        />
                      </div>
                      <div className="flex justify-between items-center gap-2">
                        <label className="text-[11px] font-mono text-slate-400">Overs</label>
                        <SmartNumberInput
                          min={0}
                          max={50}
                          step={0.1}
                          value={cricket.oversB}
                          onChange={(val) => {
                            setCricket((prev) => ({ ...prev, oversB: val === "" ? 0 : Number(val) }));
                          }}
                          defaultValue={0}
                          disabled={!effectiveCanEdit}
                          className="w-20 rounded bg-slate-900 border border-slate-800 text-center py-1 text-xs font-bold tabular-nums text-slate-200 outline-none focus:border-orange-500"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="text-sm font-bold tabular-nums text-slate-300">
                      {cricket.runsB} / {cricket.wicketsB} ({cricket.oversB} ov)
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* PLACEMENT */}
            {!isBestOfSubUnit && resultEntryType === ResultEntryType.PLACEMENT && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Placement Competitor A */}
                <div
                  className={`p-3 rounded-xl border transition ${
                    winnerAOrB === "A" ? "border-orange-500 bg-orange-950/15" : "border-slate-800 bg-slate-950"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-bold text-sm text-slate-200 truncate" title={playerAName}>
                      {playerAName}
                    </span>
                    {winnerAOrB === "A" && <span className="text-[10px] font-bold text-orange-400 shrink-0">✓ Winner</span>}
                  </div>
                  {canReportScore ? (
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center gap-2">
                        <label className="text-[11px] font-mono text-slate-400">Placement Rank</label>
                        <SmartNumberInput
                          min={1}
                          max={100}
                          value={placement.placementA}
                          onChange={(val) => {
                            const updated = { ...placement, placementA: val === "" ? 1 : Number(val) };
                            setPlacement(updated);

                            const calcPoints = (p: number, k: number) => {
                              const placementPts = p === 1 ? 15 : p === 2 ? 12 : p === 3 ? 10 : p === 4 ? 8 : p === 5 ? 6 : p === 6 ? 4 : p === 7 ? 2 : p <= 10 ? 1 : 0;
                              return placementPts + k;
                            };
                            const ptsA = calcPoints(updated.placementA, updated.killsA);
                            const ptsB = calcPoints(placement.placementB, placement.killsB);
                            setScoreA(ptsA);

                            if (ptsA > ptsB) setWinnerAOrB("A");
                            else if (ptsB > ptsA) setWinnerAOrB("B");
                            else {
                              if (updated.placementA < placement.placementB) setWinnerAOrB("A");
                              else if (placement.placementB < updated.placementA) setWinnerAOrB("B");
                              else setWinnerAOrB("draw");
                            }
                          }}
                          defaultValue={1}
                          disabled={!effectiveCanEdit}
                          className="w-16 rounded bg-slate-900 border border-slate-800 text-center py-1 text-xs font-bold tabular-nums text-slate-200 outline-none focus:border-orange-500"
                        />
                      </div>
                      <div className="flex justify-between items-center gap-2">
                        <label className="text-[11px] font-mono text-slate-400">Kills</label>
                        <SmartNumberInput
                          min={0}
                          value={placement.killsA}
                          onChange={(val) => {
                            const updated = { ...placement, killsA: val === "" ? 0 : Number(val) };
                            setPlacement(updated);

                            const calcPoints = (p: number, k: number) => {
                              const placementPts = p === 1 ? 15 : p === 2 ? 12 : p === 3 ? 10 : p === 4 ? 8 : p === 5 ? 6 : p === 6 ? 4 : p === 7 ? 2 : p <= 10 ? 1 : 0;
                              return placementPts + k;
                            };
                            const ptsA = calcPoints(placement.placementA, updated.killsA);
                            const ptsB = calcPoints(placement.placementB, placement.killsB);
                            setScoreA(ptsA);

                            if (ptsA > ptsB) setWinnerAOrB("A");
                            else if (ptsB > ptsA) setWinnerAOrB("B");
                            else {
                              if (placement.placementA < placement.placementB) setWinnerAOrB("A");
                              else if (placement.placementB < placement.placementA) setWinnerAOrB("B");
                              else setWinnerAOrB("draw");
                            }
                          }}
                          defaultValue={0}
                          disabled={!effectiveCanEdit}
                          className="w-16 rounded bg-slate-900 border border-slate-800 text-center py-1 text-xs font-bold tabular-nums text-slate-200 outline-none focus:border-orange-500"
                        />
                      </div>
                      <div className="flex justify-between items-center gap-2 border-t border-slate-800 pt-1.5">
                        <span className="text-[10px] font-mono text-orange-400 font-bold uppercase">Points</span>
                        <span className="text-xs font-black tabular-nums text-orange-400">{scoreA} pts</span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs font-bold tabular-nums text-slate-300 space-y-0.5">
                      <p>Rank #{placement.placementA} · {placement.killsA} Kills</p>
                      <p className="text-orange-400">{scoreA} Total Pts</p>
                    </div>
                  )}
                </div>

                {/* Placement Competitor B */}
                <div
                  className={`p-3 rounded-xl border transition ${
                    winnerAOrB === "B" ? "border-orange-500 bg-orange-950/15" : "border-slate-800 bg-slate-950"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-bold text-sm text-slate-200 truncate" title={playerBName}>
                      {playerBName}
                    </span>
                    {winnerAOrB === "B" && <span className="text-[10px] font-bold text-orange-400 shrink-0">✓ Winner</span>}
                  </div>
                  {canReportScore ? (
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center gap-2">
                        <label className="text-[11px] font-mono text-slate-400">Placement Rank</label>
                        <SmartNumberInput
                          min={1}
                          max={100}
                          value={placement.placementB}
                          onChange={(val) => {
                            const updated = { ...placement, placementB: val === "" ? 1 : Number(val) };
                            setPlacement(updated);

                            const calcPoints = (p: number, k: number) => {
                              const placementPts = p === 1 ? 15 : p === 2 ? 12 : p === 3 ? 10 : p === 4 ? 8 : p === 5 ? 6 : p === 6 ? 4 : p === 7 ? 2 : p <= 10 ? 1 : 0;
                              return placementPts + k;
                            };
                            const ptsA = calcPoints(placement.placementA, placement.killsA);
                            const ptsB = calcPoints(updated.placementB, placement.killsB);
                            setScoreB(ptsB);

                            if (ptsA > ptsB) setWinnerAOrB("A");
                            else if (ptsB > ptsA) setWinnerAOrB("B");
                            else {
                              if (placement.placementA < updated.placementB) setWinnerAOrB("A");
                              else if (updated.placementB < placement.placementA) setWinnerAOrB("B");
                              else setWinnerAOrB("draw");
                            }
                          }}
                          defaultValue={1}
                          disabled={!effectiveCanEdit}
                          className="w-16 rounded bg-slate-900 border border-slate-800 text-center py-1 text-xs font-bold tabular-nums text-slate-200 outline-none focus:border-orange-500"
                        />
                      </div>
                      <div className="flex justify-between items-center gap-2">
                        <label className="text-[11px] font-mono text-slate-400">Kills</label>
                        <SmartNumberInput
                          min={0}
                          value={placement.killsB}
                          onChange={(val) => {
                            const updated = { ...placement, killsB: val === "" ? 0 : Number(val) };
                            setPlacement(updated);

                            const calcPoints = (p: number, k: number) => {
                              const placementPts = p === 1 ? 15 : p === 2 ? 12 : p === 3 ? 10 : p === 4 ? 8 : p === 5 ? 6 : p === 6 ? 4 : p === 7 ? 2 : p <= 10 ? 1 : 0;
                              return placementPts + k;
                            };
                            const ptsA = calcPoints(placement.placementA, placement.killsA);
                            const ptsB = calcPoints(placement.placementB, updated.killsB);
                            setScoreB(ptsB);

                            if (ptsA > ptsB) setWinnerAOrB("A");
                            else if (ptsB > ptsA) setWinnerAOrB("B");
                            else {
                              if (placement.placementA < placement.placementB) setWinnerAOrB("A");
                              else if (placement.placementB < placement.placementA) setWinnerAOrB("B");
                              else setWinnerAOrB("draw");
                            }
                          }}
                          defaultValue={0}
                          disabled={!effectiveCanEdit}
                          className="w-16 rounded bg-slate-900 border border-slate-800 text-center py-1 text-xs font-bold tabular-nums text-slate-200 outline-none focus:border-orange-500"
                        />
                      </div>
                      <div className="flex justify-between items-center gap-2 border-t border-slate-800 pt-1.5">
                        <span className="text-[10px] font-mono text-orange-400 font-bold uppercase">Points</span>
                        <span className="text-xs font-black tabular-nums text-orange-400">{scoreB} pts</span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs font-bold tabular-nums text-slate-300 space-y-0.5">
                      <p>Rank #{placement.placementB} · {placement.killsB} Kills</p>
                      <p className="text-orange-400">{scoreB} Total Pts</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Compact Live Summary Strip for Non-SubUnit Formats */}
            {!isBestOfSubUnit && hasBothRealParticipants && (
              <div
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-800/70 bg-slate-950/60 text-xs"
                id="live-series-summary"
              >
                <span className="font-mono text-slate-400 tabular-nums truncate">
                  {playerAName} <strong className="text-slate-100">{displayedSeriesScoreA}</strong> : <strong className="text-slate-100">{displayedSeriesScoreB}</strong> {playerBName}
                </span>
                {liveValidation.isComplete && (
                  <span className="font-bold text-orange-400 inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                    <Trophy className="w-3 h-3" />
                    {winnerAOrB === "A" ? playerAName : winnerAOrB === "B" ? playerBName : "Draw / Tie"}
                  </span>
                )}
              </div>
            )}

            {!isOrganizer && match.status === MatchStatus.COMPLETED && (
              <div className="flex items-center gap-2 rounded-lg bg-emerald-950/20 border border-emerald-800/30 px-3 py-2">
                <Trophy className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <p className="text-xs text-emerald-300">
                  {winnerAOrB ? (
                    <>Winner: <span className="font-bold">{winnerAOrB === "A" ? playerAName : winnerAOrB === "B" ? playerBName : "Draw / Tie"}</span></>
                  ) : (
                    <span className="font-bold text-slate-300">Result: Draw / Tie</span>
                  )}
                </p>
              </div>
            )}
              </div>

              {/* Right Column: Match Notes, Evidence / Screenshot & Contextual Notices (All Visible) */}
              <div className="lg:col-span-5 space-y-2.5">
                {/* Match Notes (Directly Visible) */}
                <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="match-notes-input"
                      className="flex items-center gap-1.5 text-xs font-semibold text-slate-200"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                      <span>Match Notes</span>
                    </label>
                    {hasNotesSaved && (
                      <span className="text-[11px] font-normal text-slate-500">Added</span>
                    )}
                  </div>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    disabled={!canReportScore || !effectiveCanEdit}
                    placeholder="Notes about maps, match details, or conduct..."
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-blue-600 transition disabled:opacity-75 resize-none"
                    rows={2}
                    id="match-notes-input"
                  />
                </div>

                {/* Evidence / Screenshot (Directly Visible) */}
                <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                      <Camera className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                      <span>Evidence / Screenshot</span>
                    </span>
                    {evidenceCount > 0 && (
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {evidenceCount} attached
                      </span>
                    )}
                  </div>

                  {screenshot ? (
                    <div className="relative rounded-lg overflow-hidden border border-slate-800 bg-slate-950 p-1.5">
                      <img src={screenshot} alt="Match screenshot evidence" className="max-h-20 mx-auto rounded object-contain" />
                      {canReportScore && effectiveCanEdit && (
                        <button
                          type="button"
                          onClick={() => setScreenshot("")}
                          className="absolute top-1.5 right-1.5 rounded-md bg-red-700 p-1 text-white hover:bg-red-800 transition cursor-pointer"
                          title="Remove Screenshot"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ) : (
                    canReportScore && effectiveCanEdit && (
                      <label className="flex items-center justify-center gap-2 h-10 px-3 rounded-lg border border-dashed border-slate-800 bg-slate-950 hover:bg-slate-900/60 cursor-pointer transition text-slate-400 hover:text-slate-200">
                        <Camera className="h-3.5 w-3.5 shrink-0" />
                        <span className="text-[11px] font-sans truncate">Upload quick local screenshot</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleScreenshotChange}
                          className="hidden"
                        />
                      </label>
                    )
                  )}

                  {/* Cloud Match Evidence (Screenshots) */}
                  {screenshots.length > 0 && (
                    <div className="space-y-1.5" id="cloud-screenshots-container">
                      <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500 font-bold">
                        Cloud Screenshots ({screenshots.length})
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5" id="match-screenshots-list">
                        {screenshots.map((snap, idx) => (
                          <div
                            key={idx}
                            className="relative rounded-lg border border-slate-800 bg-slate-950 p-1.5 space-y-1 flex flex-col justify-between"
                            id={`snap-card-${idx}`}
                          >
                            <img src={snap.downloadUrl} alt={snap.originalFilename} className="max-h-14 mx-auto rounded object-contain" loading="lazy" />
                            <div className="text-[10px] text-slate-400 font-mono leading-tight">
                              <p className="font-sans font-bold text-slate-300 truncate" title={snap.originalFilename}>
                                {snap.originalFilename}
                              </p>
                              <p className="truncate">
                                {(snap.fileSize / 1024).toFixed(1)} KB · {snap.uploader}
                              </p>
                            </div>
                            <div className="flex gap-1.5 justify-end">
                              <a
                                href={snap.downloadUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[10px] font-bold text-blue-400 hover:text-blue-300 cursor-pointer flex items-center gap-0.5 border border-blue-500/20 bg-blue-500/5 px-1.5 py-0.5 rounded"
                              >
                                <Eye className="w-2.5 h-2.5" /> View
                              </a>
                              {canReportScore && effectiveCanEdit && (
                                <button
                                  type="button"
                                  onClick={() => setScreenshots((prev) => prev.filter((_, i) => i !== idx))}
                                  className="text-[10px] font-bold text-red-400 hover:text-red-300 cursor-pointer flex items-center gap-0.5 border border-red-500/20 bg-red-500/5 px-1.5 py-0.5 rounded"
                                >
                                  <Trash2 className="w-2.5 h-2.5" /> Delete
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {canReportScore && effectiveCanEdit && (
                    <MediaUploadZone
                      storagePath={`screenshots/matches/${match.id}/${Date.now()}_screenshot`}
                      onUploadSuccess={() => {}}
                      onUploadComplete={(meta) => {
                        const newScreenshot: MatchScreenshot = {
                          uploader: currentUser?.name || "Organizer",
                          uploadTimestamp: new Date().toLocaleString(),
                          downloadUrl: meta.downloadUrl,
                          originalFilename: meta.filename,
                          fileSize: meta.size,
                        };
                        setScreenshots((prev) => [...prev, newScreenshot]);
                      }}
                      label="Attach Cloud Match Evidence Screenshot"
                      maxSizeMB={5}
                    />
                  )}
                </div>

                {/* Contextual Alerts (Referee notice / Disputes / Competitor Dispute Form) */}
                {canReportScore && isAssignedReferee && !isOrganizer && (
                  <div className="px-3 py-2 bg-blue-950/20 border border-blue-500/30 rounded-lg text-left" id="assigned-referee-match-banner">
                    <div className="flex items-center gap-1.5 text-blue-400 font-bold text-[11px] font-mono">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      OFFICIAL MATCH REFEREE ASSIGNMENT
                    </div>
                    <p className="text-[11px] text-blue-200 mt-0.5 leading-snug">
                      You are explicitly assigned to officiate this match and submit official scores.
                    </p>
                  </div>
                )}

                {canReportScore && hasDispute && (
                  <div className="p-2.5 bg-red-950/20 border border-red-500/30 rounded-lg space-y-1.5 text-left" id="admin-dispute-alert">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-red-400 font-bold text-[11px] font-mono">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        ACTIVE MATCH DISPUTE FILED
                      </div>
                      {onResolveDispute && (
                        <button
                          type="button"
                          onClick={() => onResolveDispute(match.id)}
                          className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold rounded transition cursor-pointer inline-flex items-center gap-1 shrink-0"
                          id="btn-resolve-dispute"
                        >
                          <Trophy className="w-3 h-3" />
                          Resolve Dispute
                        </button>
                      )}
                    </div>
                    <div className="space-y-1">
                      {activeDisputes.map((d, index) => (
                        <div key={index} className="text-[11px] text-slate-300 bg-slate-950/60 px-2.5 py-1.5 rounded border border-slate-900 leading-snug">
                          <span className="text-slate-500 font-mono">
                            @{d.userName} ({new Date(d.timestamp).toLocaleString()}):
                          </span>{" "}
                          <span className="font-medium">{d.reason}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {!canReportScore && (
                  <div className="space-y-2">
                    {hasDispute ? (
                      <div className="p-2.5 border border-red-900/50 bg-red-950/20 rounded-lg text-left" id="competitor-dispute-notice">
                        <p className="text-xs font-bold text-red-400 flex items-center gap-1.5 font-mono">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" /> Score Dispute Under Review
                        </p>
                        <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                          An issue has been filed regarding this match&apos;s results. Tournament directors have been notified.
                        </p>
                      </div>
                    ) : (
                      eligibility.allowed && onReportDispute && (
                        <div className="space-y-2">
                          {!showDisputeForm ? (
                            <button
                              type="button"
                              onClick={() => setShowDisputeForm(true)}
                              className="w-full py-2 bg-red-950/40 hover:bg-red-950/65 border border-red-900/30 text-xs font-bold text-red-400 rounded-lg transition cursor-pointer"
                              id="btn-raise-dispute-trigger"
                            >
                              Report Score Dispute / Issue
                            </button>
                          ) : (
                            <div className="bg-slate-950/80 border border-red-900/30 rounded-xl p-2.5 space-y-2 text-left">
                              <div className="flex justify-between items-center">
                                <h4 className="text-xs font-bold text-red-400 flex items-center gap-1">
                                  <AlertCircle className="w-3.5 h-3.5" />
                                  File Dispute Report
                                </h4>
                                <button
                                  type="button"
                                  onClick={() => setShowDisputeForm(false)}
                                  className="text-[11px] font-semibold text-slate-400 hover:text-slate-200 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>

                              <div className="space-y-1">
                                <label className="text-[10px] font-mono uppercase text-slate-400 block font-semibold">Dispute Type</label>
                                <select
                                  value={disputeReason}
                                  onChange={(e) => setDisputeReason(e.target.value)}
                                  className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200"
                                  id="select-dispute-reason"
                                >
                                  <option value="Inaccurate score reported">Inaccurate score reported</option>
                                  <option value="Opponent unsporting behavior">Opponent unsporting behavior / cheating</option>
                                  <option value="Opponent did not show up">No-show / disconnect</option>
                                  <option value="Technical game issue">Technical game issue / crash</option>
                                </select>
                              </div>

                              <div className="space-y-1">
                                <label className="text-[10px] font-mono uppercase text-slate-400 block font-semibold">Message / Explanation</label>
                                <textarea
                                  value={disputeMessage}
                                  onChange={(e) => setDisputeMessage(e.target.value)}
                                  placeholder="Provide any context or details about the issue..."
                                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-red-500 transition"
                                  rows={2}
                                  id="input-dispute-message"
                                />
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  if (!disputeMessage.trim()) {
                                    alert("Please enter an explanation of the issue.");
                                    return;
                                  }
                                  const fullDispute = `[${disputeReason}] ${disputeMessage.trim()}`;
                                  onReportDispute(fullDispute);
                                  setShowDisputeForm(false);
                                  setDisputeMessage("");
                                }}
                                className="w-full py-2 bg-red-700 hover:bg-red-800 text-xs font-bold text-white rounded-lg transition cursor-pointer"
                                id="btn-submit-dispute"
                              >
                                Submit Dispute
                              </button>
                            </div>
                          )}
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Fixed Bottom Action Footer */}
          <div className="sticky bottom-0 z-10 border-t border-slate-800/80 bg-slate-950/95 backdrop-blur-sm px-4 py-2.5 sm:px-5 sm:rounded-b-2xl shrink-0 mt-auto">
            {canReportScore ? (
              !isPlayable && match.status !== MatchStatus.COMPLETED ? (
                <div
                  className="py-2 px-3 bg-amber-950/20 border border-amber-900/40 rounded-lg text-amber-400 text-xs text-center font-semibold leading-tight"
                  id="waiting-previous-matches-warning"
                >
                  {lockedReason}
                </div>
              ) : effectiveCanEdit ? (
                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2">
                  {isOrganizer && match.status === MatchStatus.COMPLETED && onReset && (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmModal({
                          isOpen: true,
                          title: "Reset Match Result?",
                          description: "Are you sure you want to reset this match result? This will clear the reported score and un-propagate any bracket advancements from this match. This action is irreversible.",
                          onConfirm: () => {
                            onReset();
                            setConfirmModal((prev) => ({ ...prev, isOpen: false }));
                          },
                        });
                      }}
                      className="rounded-lg border border-slate-800 bg-slate-950 hover:bg-red-950/20 text-red-400 hover:text-red-300 px-3.5 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0"
                      id="btn-undo-match-result"
                    >
                      Undo / Reset Result
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={!hasBothRealParticipants || !liveValidation.isComplete}
                    title={!liveValidation.isComplete ? "Complete all required scores first" : ""}
                    className={`flex-1 min-h-[40px] rounded-lg px-4 py-2 text-xs font-bold shadow-md transition cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 ${
                      !liveValidation.isComplete
                        ? "bg-slate-800 text-slate-300 hover:bg-slate-800"
                        : "bg-blue-700 hover:bg-blue-800 text-white"
                    }`}
                    id="btn-submit-match-result"
                  >
                    {match.status === MatchStatus.COMPLETED ? "Update Result" : "Submit Result"}
                  </button>
                </div>
              ) : (
                <div
                  className="py-2 px-3 bg-red-950/20 border border-red-900/50 rounded-lg text-red-400 text-xs text-center font-medium leading-tight"
                  id="edit-forbidden-warning"
                >
                  This result cannot be edited because later rounds have already been completed.
                </div>
              )
            ) : (
              <div className="text-center text-[11px] text-slate-500 font-mono py-0.5">
                Viewing in Participant mode. Only Organizers and assigned match referees can report scores.
              </div>
            )}
          </div>
        </form>
      </div>

      {/* Reusable Confirmation Modal */}
      <ConfirmationModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        description={confirmModal.description}
        onConfirm={confirmModal.onConfirm}
        isDestructive={true}
        confirmText="Reset Match"
        onCancel={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
