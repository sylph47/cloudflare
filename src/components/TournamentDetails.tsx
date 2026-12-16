/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { SmartNumberInput } from "./SmartNumberInput";
import {
  Tournament,
  TournamentStatus,
  TournamentFormat,
  Participant,
  Match,
  Announcement,
  MatchStatus,
  UserProfile,
  ScoreRule,
  Round,
  Team,
  UserRole,
  StaffRole,
  StaffMember,
  TournamentLifecycleState,
  ROUND_ROBIN_TIEBREAKER_OPTIONS,
  RoundRobinTiebreakerMethod,
  getStageTiebreakers,
  hasExplicitStageTiebreakers,
  normalizeRoundRobinTiebreakers,
  withStageTiebreakers,
} from "../types";
import { RoundRobinTiebreakerSelector } from "./CreateTournamentWizard";
import { getTournamentMetrics } from "../utils/tournamentMetrics";
import * as permissions from "../utils/permissionService";
import {
  Trophy, Users, Calendar, ShieldAlert, FileText, CheckCircle, Clock, Bell,
  Plus, Trash2, ArrowLeft, Send, Upload, Award, Play, RotateCcw, Download, Trash, UserPlus,
  Layers, ArrowRight, ArrowDown, QrCode, UserCheck, UserX, Share2, AlertTriangle, Search,
  Lock, Unlock, Pause, Copy, Archive, Check, Circle, AlertCircle
} from "lucide-react";
import { BracketView } from "./BracketView";
import { ConfirmationModal } from "./ConfirmationModal";
import { MediaUploadZone } from "./MediaUploadZone";
import {
  generateSingleElimination,
  generateDoubleElimination,
  generateRoundRobin,
  generateSwiss,
  generateGroupStageAndPlayoffs,
  getNextPowerOfTwo,
  quickFillParticipants,
  getGroupStandings
} from "../utils/bracketGenerator";
import { populateMatchFormats, GAME_RULES, resolveGameRules } from "../utils/gameRules";
import { gameMatchesCategory } from "../data/gameCatalog";
import { useGameCatalog } from "../hooks/useGameCatalog";
import { validateTournament } from "../utils/engineValidator";
import { TournamentAnalyticsTab } from "./TournamentAnalyticsTab";
import { TournamentEngineFactory } from "../utils/tournamentEngine";
import { MatchAdminSection } from "./MatchAdminSection";
import { ParticipantsAdminSection } from "./ParticipantsAdminSection";
import { getTournamentLifecycleState, renderStatusBadge, checkAndCloseRegistration } from "../utils/lifecycleService";
import { TournamentStandingsTab } from "./TournamentStandingsTab";
import { generateFinalStandings } from "../utils/tournamentEngine";
import { TournamentOperationsCenter } from "./TournamentOperationsCenter";
import { OfficialManagementPanel } from "./OfficialManagementPanel";
import { TournamentPlanningSection } from "./TournamentPlanningSection";
import { DisputeResolutionCenter } from "./DisputeResolutionCenter";
import { schedulerService } from "../services/schedulerService";
import { tournamentService, mapBackendBracketToRounds, isBracketNotFoundError, AdvanceStageResponse } from "../services/api/tournament.service";
import { eventDispatcher } from "../notificationEvents";
import { getAuthToken } from "../api/client";
import { AUTH_TOKEN_KEY } from "../api/interceptors";
import { isBackendTournament, isShowcaseReadOnlyBlocked, hasTournamentOrganizerAccess } from "../demo/showcaseManager";
import { runBackendStageAdvancement, resolveAuthoritativeStageQualifiers } from "../utils/stageAdvancement";

export type TournamentWorkspaceTabKey =
  | 'overview'
  | 'operations'
  | 'officials'
  | 'brackets'
  | 'participants'
  | 'settings'
  | 'staff'
  | 'analytics'
  | 'registration'
  | 'checkin'
  | 'matches'
  | 'standings'
  | 'disputes'
  | 'planning';

export type TournamentWorkspaceSectionKey =
  | 'overview'
  | 'participants'
  | 'schedule_bracket'
  | 'live_desk'
  | 'analytics'
  | 'settings'
  | 'disputes';

export interface WorkspaceSubTabConfig {
  key: TournamentWorkspaceTabKey;
  label: string;
}

export interface WorkspaceSectionConfig {
  key: TournamentWorkspaceSectionKey;
  label: string;
  defaultTab: TournamentWorkspaceTabKey;
  tabs: WorkspaceSubTabConfig[];
}

export function getTournamentWorkspaceSections(params: {
  isOrganizer: boolean;
  isOwner: boolean;
  isStaff: boolean;
  checkInEnabled?: boolean;
}): WorkspaceSectionConfig[] {
  const { isOrganizer, isOwner, isStaff, checkInEnabled } = params;

  if (isOrganizer) {
    const sections: WorkspaceSectionConfig[] = [
      {
        key: 'overview',
        label: 'Overview',
        defaultTab: 'overview',
        tabs: [{ key: 'overview', label: 'Overview' }],
      },
      {
        key: 'participants',
        label: 'Participants',
        defaultTab: 'participants',
        tabs: [
          { key: 'participants', label: 'Roster & Approvals' },
          { key: 'registration', label: 'Registration & Invites' },
          { key: 'checkin', label: 'Check-In Desk' },
          ...(isOwner ? [{ key: 'staff' as const, label: 'Staff & Roles' }] : []),
        ],
      },
      {
        key: 'schedule_bracket',
        label: 'Schedule & Bracket',
        defaultTab: 'brackets',
        tabs: [
          { key: 'brackets', label: 'Brackets & Pools' },
          { key: 'matches', label: 'Matches & Scoring' },
          { key: 'standings', label: 'Standings' },
          { key: 'planning', label: 'Stages & Planner' },
        ],
      },
      {
        key: 'live_desk',
        label: 'Live Desk',
        defaultTab: 'operations',
        tabs: [
          { key: 'operations', label: 'Live Operations' },
          { key: 'officials', label: 'Officials & Referees' },
          { key: 'disputes', label: 'Disputes & Approvals' },
        ],
      },
    ];

    if (isStaff || isOwner) {
      sections.push({
        key: 'analytics',
        label: 'Analytics',
        defaultTab: 'analytics',
        tabs: [{ key: 'analytics', label: 'Analytics' }],
      });
    }

    if (isOrganizer || isOwner) {
      sections.push({
        key: 'settings',
        label: 'Settings',
        defaultTab: 'settings',
        tabs: [{ key: 'settings', label: 'Settings' }],
      });
    }

    return sections;
  }

  const nonOrganizerSections: WorkspaceSectionConfig[] = [
    {
      key: 'overview',
      label: 'Overview',
      defaultTab: 'overview',
      tabs: [{ key: 'overview', label: 'Overview' }],
    },
    {
      key: 'participants',
      label: 'Entry & Roster',
      defaultTab: 'registration',
      tabs: [
        { key: 'registration', label: 'Registration' },
        ...(checkInEnabled ? [{ key: 'checkin' as const, label: 'Check-In' }] : []),
        { key: 'participants', label: 'Participants & Teams' },
        ...(isOwner ? [{ key: 'staff' as const, label: 'Staff' }] : []),
      ],
    },
    {
      key: 'schedule_bracket',
      label: 'Matches & Bracket',
      defaultTab: 'brackets',
      tabs: [
        { key: 'brackets', label: 'Bracket' },
        { key: 'matches', label: 'Matches & Schedule' },
        { key: 'standings', label: 'Standings' },
      ],
    },
    {
      key: 'disputes',
      label: 'Disputes',
      defaultTab: 'disputes',
      tabs: [{ key: 'disputes', label: 'Disputes' }],
    },
  ];

  if (isStaff || isOwner) {
    nonOrganizerSections.push({
      key: 'analytics',
      label: 'Analytics',
      defaultTab: 'analytics',
      tabs: [{ key: 'analytics', label: 'Analytics' }],
    });
  }

  if (isOwner) {
    nonOrganizerSections.push({
      key: 'settings',
      label: 'Settings',
      defaultTab: 'settings',
      tabs: [{ key: 'settings', label: 'Settings' }],
    });
  }

  return nonOrganizerSections;
}

interface TournamentDetailsProps {
  tournament: Tournament;
  currentUser: UserProfile | null;
  authLoading?: boolean;
  tournamentLoading?: boolean;
  isOrganizer: boolean;
  onBack: () => void;
  onUpdateTournament: (updated: Tournament, apiPayload?: any) => Promise<any> | void;
  onDeleteTournament: (id: string) => Promise<void> | void;
  onCreateTournament?: (newTourney: Tournament) => void;
  onMatchClick: (match: Match) => void;
  onGenerateNextSwiss: (tournamentId: string) => void;
  onPropagateGroupPlayoffs: (tournamentId: string, sourceStageId?: string, targetStageId?: string) => Promise<void> | void;
  onAdvanceStage?: (tournamentId: string, sourceStageId: string, targetStageId?: string) => Promise<AdvanceStageResponse | void>;
  onSystemLog: (text: string) => void;
  teams: Team[];
  users: UserProfile[];
  onViewPublicPage?: (id: string) => void;
  onViewProfile?: (id: string, type: 'player' | 'team', nameFallback?: string) => void;
  systemLogs?: string[];
}

export const matchParticipantToUser = (
  p: Participant | null | undefined,
  user: UserProfile | null | undefined,
  teams?: Team[]
): boolean => {
  if (!user || !p) return false;
  if (p.id === user.id) return true;
  if (p.userId && p.userId === user.id) return true;
  if (p.playerProfileId && (user as any).playerProfileId && p.playerProfileId === (user as any).playerProfileId) return true;
  if (p.email && user.email && p.email.toLowerCase() === user.email.toLowerCase()) return true;
  if (p.captainId === user.id) return true;
  if (p.players && p.players.some(pl => pl.id === user.id || (pl as any).userId === user.id || (pl.email && user.email && pl.email.toLowerCase() === user.email.toLowerCase()))) return true;
  if (teams && teams.some(t => t.captainId === user.id && (t.id === p.id || t.id === p.teamId))) return true;
  return false;
};

/**
 * Helper to check whether a participant is actively seeded/involved in the generated bracket rounds or matches.
 */
export function isParticipantSeededInBracket(part: Participant | undefined | null, tourney: Tournament): boolean {
  if (!part || !tourney) return false;

  // 1. Gather all candidate identity keys for the participant
  const candidateKeys = new Set<string>();
  if (part.id) candidateKeys.add(String(part.id));
  if (part.registrationId) candidateKeys.add(String(part.registrationId));
  if (part.userId) candidateKeys.add(String(part.userId));
  if (part.playerProfileId) candidateKeys.add(String(part.playerProfileId));
  if (part.teamId) candidateKeys.add(String(part.teamId));

  const candidateNames = new Set<string>();
  if (part.name && part.name.trim().length > 0 && part.name !== 'Participant') {
    candidateNames.add(part.name.trim().toLowerCase());
  }
  if (part.displayName && part.displayName.trim().length > 0 && part.displayName !== 'Participant') {
    candidateNames.add(part.displayName.trim().toLowerCase());
  }

  // 2. Gather all matches across rounds, groups, and playoff rounds
  const matches: any[] = [];
  if (Array.isArray(tourney.rounds)) {
    for (const r of tourney.rounds) {
      if (Array.isArray(r.matches)) matches.push(...r.matches);
    }
  }
  if (Array.isArray(tourney.groups)) {
    for (const g of tourney.groups) {
      if (Array.isArray(g.rounds)) {
        for (const r of g.rounds) {
          if (Array.isArray(r.matches)) matches.push(...r.matches);
        }
      }
    }
  }
  if (Array.isArray(tourney.playoffRounds)) {
    for (const r of tourney.playoffRounds) {
      if (Array.isArray(r.matches)) matches.push(...r.matches);
    }
  }

  if (matches.length === 0) return false;

  // 3. Inspect every match for reference to this participant
  for (const m of matches) {
    const matchIds = [
      m.playerAId,
      m.playerBId,
      m.playerOneRegistrationId,
      m.playerTwoRegistrationId,
      m.winnerId,
      m.winnerRegistrationId,
      m.participant1?.id,
      m.participant1?.registrationId,
      m.participant2?.id,
      m.participant2?.registrationId,
    ].filter(Boolean);

    for (const id of matchIds) {
      if (candidateKeys.has(String(id))) {
        return true;
      }
    }

    // Name matching check as fallback if IDs were formatted differently
    const matchNames = [
      m.playerAName,
      m.playerBName,
      m.participant1?.name,
      m.participant2?.name,
    ].filter(Boolean);

    for (const name of matchNames) {
      const clean = String(name).trim().toLowerCase();
      if (clean && clean !== 'bye' && clean !== 'tbd' && clean !== 'placeholder' && candidateNames.has(clean)) {
        return true;
      }
    }
  }

  return false;
}

function formatCountdownTime(dateStr: string): string {
  const target = Date.parse(dateStr);
  if (isNaN(target)) {
    return "";
  }
  const diff = target - Date.now();
  if (diff <= 0) {
    return "00h 00m 00s";
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / 1000 / 60) % 60);
  const seconds = Math.floor((diff / 1000) % 60);

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  parts.push(`${hours.toString().padStart(2, '0')}h`);
  parts.push(`${minutes.toString().padStart(2, '0')}m`);
  parts.push(`${seconds.toString().padStart(2, '0')}s`);
  return parts.join(" ");
}

const CountdownTimer: React.FC<{ dateStr: string; labelText: string }> = ({ dateStr, labelText }) => {
  const [timeStr, setTimeStr] = React.useState<string>(() => formatCountdownTime(dateStr));

  React.useEffect(() => {
    const calc = () => {
      setTimeStr(formatCountdownTime(dateStr));
    };
    calc();
    const timer = setInterval(calc, 1000);
    return () => clearInterval(timer);
  }, [dateStr]);

  if (!timeStr) return null;

  return (
    <div className="bg-slate-950 border border-slate-800 px-3.5 py-2.5 sm:px-4 rounded-2xl w-full flex flex-row items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="p-1.5 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400 shrink-0">
          <Clock className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <span className="text-[10px] font-mono font-bold text-slate-500 uppercase tracking-wider block truncate">{labelText}</span>
          <span className="text-xs font-semibold text-slate-300 block truncate tabular-nums">{new Date(dateStr).toLocaleString()}</span>
        </div>
      </div>
      <div className="font-mono text-base font-black tabular-nums text-blue-400 bg-blue-950/20 border border-blue-900/30 px-2.5 py-1 rounded-xl text-center shadow-inner shrink-0 whitespace-nowrap">
        {timeStr}
      </div>
    </div>
  );
};

export const TournamentDetails: React.FC<TournamentDetailsProps> = ({
  tournament,
  currentUser,
  authLoading = false,
  tournamentLoading = false,
  isOrganizer: isOrganizerProp,
  onBack,
  onUpdateTournament,
  onDeleteTournament,
  onCreateTournament,
  onMatchClick,
  onGenerateNextSwiss,
  onPropagateGroupPlayoffs,
  onAdvanceStage,
  onSystemLog,
  teams,
  users,
  onViewPublicPage,
  onViewProfile,
  systemLogs = []
}) => {
  const { id, name, game, format, type, maxParticipants, isRegistrationOpen, startDate, description, status, organizerName, announcements, participants, category, supportsBestOf, defaultMatchFormat, useBO5GrandFinal } = tournament;
  const isOrganizer = isOrganizerProp && hasTournamentOrganizerAccess(currentUser, tournament);

  const currentStage = getTournamentLifecycleState(tournament);
  const isSetupStage = ['DRAFT', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'CHECK_IN', 'BRACKET_GENERATED'].includes(currentStage);

  const metrics = getTournamentMetrics(tournament);
  const approvedCount = metrics.approvedRegistrations;
  const remainingSlots = metrics.availableSlots;

  const verifyPermission = React.useCallback((action?: 'edit' | 'generate' | 'report' | 'undo' | 'approve' | 'teams' | 'delete' | 'staff' | 'quick'): boolean => {
    if (!currentUser) {
      alert("Authentication Required: Please sign in.");
      return false;
    }
    if (isShowcaseReadOnlyBlocked(currentUser, tournament)) {
      alert(`Action Blocked: Showcase is in Read-Only mode. To perform this action, please toggle "Playground Mode" to "ON" in the top banner!`);
      return false;
    }
    let allowed = false;
    let errorMsg = "";
    const act = action || 'edit';
    
    switch (act) {
      case 'edit':
        allowed = permissions.canEditTournament(currentUser.id, tournament);
        errorMsg = "You do not have permission to modify settings for this tournament. Only the Owner can change settings.";
        break;
      case 'generate':
        allowed = permissions.canGenerateBracket(currentUser.id, tournament);
        errorMsg = "You do not have permission to generate brackets for this tournament. Only Owner and Admin can generate brackets.";
        break;
      case 'report':
        allowed = permissions.canReportScore(currentUser.id, tournament);
        errorMsg = "You do not have permission to report match scores for this tournament.";
        break;
      case 'undo':
        allowed = permissions.canUndoScore(currentUser.id, tournament);
        errorMsg = "You do not have permission to edit or undo match scores for this tournament. Only Owner and Admin can perform edits and undos.";
        break;
      case 'approve':
        allowed = permissions.canApproveRegistration(currentUser.id, tournament);
        errorMsg = "You do not have permission to approve registrations for this tournament.";
        break;
      case 'teams':
        allowed = permissions.canManageTeams(currentUser.id, tournament);
        errorMsg = "You do not have permission to manage participants or teams for this tournament.";
        break;
      case 'delete':
        allowed = permissions.canDeleteTournament(currentUser.id, tournament);
        errorMsg = "You do not have permission to delete this tournament. Only the Owner has deletion authority.";
        break;
      case 'staff':
        allowed = permissions.canManageStaff(currentUser.id, tournament);
        errorMsg = "You do not have permission to manage staff for this tournament. Only the Owner has access.";
        break;
      case 'quick':
        allowed = permissions.canQuickFill(currentUser.id, tournament);
        errorMsg = "You do not have permission to quick-fill participants for this tournament.";
        break;
      default:
        allowed = false;
        errorMsg = "Permission Denied: Unauthorized action.";
    }
    if (!allowed) {
      alert(errorMsg);
      onSystemLog(`Permission Denied: User "${currentUser.name}" attempted unpermitted action: "${act}" on tournament "${name}".`);
      return false;
    }
    return true;
  }, [tournament, currentUser, onSystemLog, name]);

  const [activeTab, setActiveTab] = React.useState<'overview' | 'operations' | 'officials' | 'brackets' | 'participants' | 'settings' | 'staff' | 'analytics' | 'registration' | 'checkin' | 'matches' | 'standings' | 'disputes' | 'planning'>(
    tournament.status === TournamentStatus.SETUP ? 'overview' : 'brackets'
  );

  const [showGenerationConfirm, setShowGenerationConfirm] = React.useState(false);
  const [generationStats, setGenerationStats] = React.useState<{
    approvedCount: number;
    nearestPowerOfTwo: number;
    byes: number;
  }>({ approvedCount: 0, nearestPowerOfTwo: 0, byes: 0 });

  const [selectedStageId, setSelectedStageId] = React.useState<string | undefined>(undefined);
  const [isAdvancingStage, setIsAdvancingStage] = React.useState(false);
  const [stageAdvancementError, setStageAdvancementError] = React.useState<string | null>(null);
  const [stageAdvancementSuccess, setStageAdvancementSuccess] = React.useState<string | null>(null);

  React.useEffect(() => {
    setSelectedStageId(tournament.currentStageId);
    setStageAdvancementError(null);
  }, [tournament.id, tournament.currentStageId]);

  const activeStageId = selectedStageId || tournament.currentStageId || (tournament.stages?.[0]?.id);

  const displayTournament = React.useMemo(() => {
    if (tournament.format !== TournamentFormat.MULTI_STAGE || !tournament.stages) {
      return tournament;
    }
    const targetStage = tournament.stages.find(s => s.id === activeStageId);
    if (!targetStage) return tournament;

    const stageRounds = (targetStage.rounds && targetStage.rounds.length > 0)
      ? targetStage.rounds.map(sr => {
          const matchingRootRound = tournament.rounds?.find(rr => rr.roundNumber === sr.roundNumber || (rr as any).id === (sr as any).id);
          return {
            ...sr,
            matches: (sr.matches || []).map(sm => {
              const matchingRootMatch = matchingRootRound?.matches?.find(rm =>
                rm.id === sm.id ||
                rm.matchId === sm.id ||
                (rm.roundNumber === sm.roundNumber && (rm.matchIndex === sm.matchIndex || rm.matchNumber === sm.matchNumber))
              );
              if (matchingRootMatch && (matchingRootMatch.date || matchingRootMatch.time || (matchingRootMatch as any).scheduledTime)) {
                return {
                  ...sm,
                  date: matchingRootMatch.date || sm.date,
                  time: matchingRootMatch.time || sm.time,
                  resource: matchingRootMatch.resource || sm.resource,
                  estimatedStartTime: matchingRootMatch.estimatedStartTime || sm.estimatedStartTime,
                  estimatedEndTime: matchingRootMatch.estimatedEndTime || sm.estimatedEndTime,
                  scheduledTime: (matchingRootMatch as any).scheduledTime || (sm as any).scheduledTime,
                  schedules: (matchingRootMatch as any).schedules || (sm as any).schedules,
                };
              }
              return sm;
            })
          };
        })
      : [];

    const isStageGroup =
      targetStage.format === TournamentFormat.GROUP_STAGE_PLAYOFFS ||
      Boolean(targetStage.groups && targetStage.groups.length > 0);

    return {
      ...tournament,
      currentStageId: targetStage.id,
      rounds: stageRounds,
      groups: isStageGroup
        ? ((targetStage.groups && targetStage.groups.length > 0)
            ? targetStage.groups
            : tournament.groups?.filter(g => !g.stageId || g.stageId === targetStage.id))
        : targetStage.groups,
      playoffRounds: targetStage.playoffRounds,
      championId: targetStage.championId,
      runnerUpId: targetStage.runnerUpId,
      defaultMatchFormat: targetStage.matchFormat || targetStage.ruleSet?.matchFormat || tournament.defaultMatchFormat,
      status: targetStage.status === TournamentStatus.COMPLETED
        ? TournamentStatus.COMPLETED
        : targetStage.status === TournamentStatus.LIVE
          ? TournamentStatus.LIVE
          : TournamentStatus.SETUP
    };
  }, [tournament, activeStageId]);

  // Custom Confirmation Modal state
  const [confirmModal, setConfirmModal] = React.useState<{
    isOpen: boolean;
    title: string;
    description: string;
    onConfirm: () => void;
    isDestructive?: boolean;
    confirmText?: string;
  }>({
    isOpen: false,
    title: "",
    description: "",
    onConfirm: () => {},
    isDestructive: false,
    confirmText: "Confirm"
  });

  const [validationAlert, setValidationAlert] = React.useState<{
    title: string;
    message: string;
  } | null>(null);

  // Explicit registration state model to prevent flash of incorrect status and guarantee persistence across refreshes
  const isBackendTourney = isBackendTournament(tournament, currentUser);

  const [registrationLookupError, setRegistrationLookupError] = React.useState<string | null>(null);
  const [registrationActionError, setRegistrationActionError] = React.useState<string | null>(null);
  const [regLookupTrigger, setRegLookupTrigger] = React.useState<number>(0);
  const [isSubmittingRegistration, setIsSubmittingRegistration] = React.useState<boolean>(false);

  // Derive initial resolved state to prevent unnecessary skeleton flicker when state is already known
  const isInitiallyResolved = React.useMemo(() => {
    if (authLoading) return false;
    if (!currentUser) return true;
    if (!isBackendTourney) return true;
    if (typeof tournament.userRegistrationStatus === "string") return true;
    return false;
  }, [authLoading, currentUser, isBackendTourney, tournament.userRegistrationStatus]);

  const [registrationStatusLoading, setRegistrationStatusLoading] = React.useState<boolean>(!isInitiallyResolved);
  const [registrationStatusResolved, setRegistrationStatusResolved] = React.useState<boolean>(isInitiallyResolved);

  const [authoritativeRegStatus, setAuthoritativeRegStatus] = React.useState<string | null>(() => {
    if (typeof tournament.userRegistrationStatus === "string") {
      return tournament.userRegistrationStatus.toUpperCase();
    }
    return null;
  });

  const [authoritativeRegId, setAuthoritativeRegId] = React.useState<string | null>(() => {
    return tournament.userRegistrationId || null;
  });

  // Stable team IDs string to prevent effect churn on reference changes
  const teamIdsKey = React.useMemo(() => {
    if (!teams || teams.length === 0) return "";
    return teams.map(t => t.id).filter(Boolean).sort().join(",");
  }, [teams]);

  React.useEffect(() => {
    let isMounted = true;

    // 1. If auth is still loading/restoring, hold in loading state
    if (authLoading) {
      setRegistrationStatusLoading(true);
      setRegistrationStatusResolved(false);
      setRegistrationLookupError(null);
      console.log("[REGISTRATION DEBUG] Holding registration resolution: auth loading", {
        authLoading,
        tourneyId: tournament.id,
      });
      return;
    }

    // 2. Guest user (not logged in): resolve immediately as not registered
    if (!currentUser) {
      console.log("[REGISTRATION DEBUG] Resolving as guest/unauthenticated user");
      setRegistrationStatusLoading(false);
      setRegistrationStatusResolved(true);
      setAuthoritativeRegStatus(null);
      setAuthoritativeRegId(null);
      setRegistrationLookupError(null);
      return;
    }

    // 3. Local/mock tournament: derive from participants synchronously
    if (!isBackendTourney) {
      const match = participants.find(p => matchParticipantToUser(p, currentUser, teams));
      if (match) {
        const s = (match.registrationStatus || (match.registrationApproved ? "Approved" : "Pending")).toUpperCase();
        setAuthoritativeRegStatus(s);
        setAuthoritativeRegId(match.registrationId || match.id);
      } else {
        setAuthoritativeRegStatus(null);
        setAuthoritativeRegId(null);
      }
      setRegistrationStatusLoading(false);
      setRegistrationStatusResolved(true);
      setRegistrationLookupError(null);
      return;
    }

    // 4. Backend tournament:
    // If tournament prop already has userRegistrationStatus as a registered status string
    if (typeof tournament.userRegistrationStatus === "string") {
      const statusUpper = tournament.userRegistrationStatus.toUpperCase();
      console.log("[REGISTRATION DEBUG] Tournament prop has userRegistrationStatus:", statusUpper);
      setAuthoritativeRegStatus(statusUpper);
      setAuthoritativeRegId(tournament.userRegistrationId || null);
      setRegistrationStatusLoading(false);
      setRegistrationStatusResolved(true);
      setRegistrationLookupError(null);
      return;
    }

    // Check if tournament.participants already has a match in state
    const existingMatch = participants.find(p => matchParticipantToUser(p, currentUser, teams));
    if (existingMatch) {
      const s = (existingMatch.registrationStatus || (existingMatch.registrationApproved ? "Approved" : "Pending")).toUpperCase();
      console.log("[REGISTRATION DEBUG] Local participants array matched existing user registration:", {
        id: existingMatch.id,
        status: s,
      });
      setAuthoritativeRegStatus(s);
      setAuthoritativeRegId(existingMatch.registrationId || existingMatch.id);
      setRegistrationStatusLoading(false);
      setRegistrationStatusResolved(true);
      setRegistrationLookupError(null);
      return;
    }

    // Asynchronously verify backend registration status for the logged-in user
    setRegistrationStatusLoading(true);
    setRegistrationLookupError(null);

    const userTeamIds = teams && teams.length > 0 ? teams.map(t => t.id).filter(Boolean) : [];
    const playerProfileId = (currentUser as any)?.playerProfileId;

    console.log("[REGISTRATION DEBUG] Invoking tournamentService.getUserRegistration", {
      tournamentId: tournament.id,
      userId: currentUser.id,
      playerProfileId,
      userTeamIdsCount: userTeamIds.length,
      currentParticipantsCount: participants.length,
      tournamentMetrics: getTournamentMetrics(tournament),
    });

    tournamentService.getUserRegistration(tournament.id, currentUser.id, playerProfileId, userTeamIds)
      .then(res => {
        if (!isMounted) return;
        console.log("[REGISTRATION DEBUG] getUserRegistration response:", res);
        if (res) {
          setAuthoritativeRegStatus(res.status);
          setAuthoritativeRegId(res.id);
          setRegistrationLookupError(null);
        } else {
          // If query returned null, re-check participants fallback
          const pMatch = participants.find(p => matchParticipantToUser(p, currentUser, teams));
          if (pMatch) {
            const s = (pMatch.registrationStatus || (pMatch.registrationApproved ? "Approved" : "Pending")).toUpperCase();
            console.log("[REGISTRATION DEBUG] Null from getUserRegistration, but pMatch found in participants:", s);
            setAuthoritativeRegStatus(s);
            setAuthoritativeRegId(pMatch.registrationId || pMatch.id);
          } else {
            console.log("[REGISTRATION DEBUG] Verified: user is not registered in this tournament");
            setAuthoritativeRegStatus(null);
            setAuthoritativeRegId(null);
          }
          setRegistrationLookupError(null);
        }
        setRegistrationStatusLoading(false);
        setRegistrationStatusResolved(true);
      })
      .catch(err => {
        if (!isMounted) return;
        console.error("[REGISTRATION DEBUG] Error resolving registration status:", err?.message || err);
        const pMatch = participants.find(p => matchParticipantToUser(p, currentUser, teams));
        if (pMatch) {
          const s = (pMatch.registrationStatus || (pMatch.registrationApproved ? "Approved" : "Pending")).toUpperCase();
          setAuthoritativeRegStatus(s);
          setAuthoritativeRegId(pMatch.registrationId || pMatch.id);
          setRegistrationStatusResolved(true);
          setRegistrationLookupError(null);
        } else {
          // Do NOT silently treat network/backend error as unregistered! Report error clearly and allow retry
          setRegistrationLookupError(err?.message || "Failed to verify registration status");
          setRegistrationStatusResolved(false);
        }
        setRegistrationStatusLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [
    tournament.id,
    tournament.userRegistrationStatus,
    tournament.userRegistrationId,
    tournament.canRegister,
    currentUser?.id,
    (currentUser as any)?.playerProfileId,
    teamIdsKey,
    authLoading,
    isBackendTourney,
    regLookupTrigger,
  ]);

  const calculateDuration = () => {
    if (!tournament.startDate) return "N/A";
    const start = new Date(tournament.startDate).getTime();
    if (isNaN(start)) return "N/A";
    
    const end = status === TournamentStatus.COMPLETED && tournament.updatedAt
      ? new Date(tournament.updatedAt).getTime()
      : Date.now();
      
    const diffMs = end - start;
    if (diffMs < 0) return "Not started yet";
    
    const diffMins = Math.floor(diffMs / 60000);
    const diffHrs = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHrs / 24);
    
    if (diffDays > 0) return `${diffDays}d ${diffHrs % 24}h`;
    if (diffHrs > 0) return `${diffHrs}h ${diffMins % 60}m`;
    return `${diffMins}m`;
  };

  const handleStartLiveTournament = async () => {
    if (!verifyPermission('edit')) return;

    // Check pending registrations where approval is required
    const pendingCount = (participants || []).filter(
      p =>
        p.registrationStatus === 'Pending' ||
        (!p.registrationApproved && p.registrationStatus !== 'Rejected' && (p.registrationStatus as string) !== 'Withdrawn' && (p.registrationStatus as string) !== 'Waitlisted')
    ).length;
    if (pendingCount > 0) {
      alert(`Cannot go live yet: There are ${pendingCount} pending registration(s) that must be approved or rejected before going live.`);
      return;
    }

    // Check approved participant count against minimum required for the format
    const approvedCount = (participants || []).filter(p => p.registrationApproved).length;
    let minRequired = 2;
    if (format === TournamentFormat.DOUBLE_ELIMINATION) {
      minRequired = 4;
    } else if (format === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
      minRequired = Math.max(2, tournament.groupCount || 2);
    }
    if (tournament.minParticipants && tournament.minParticipants > minRequired) {
      minRequired = tournament.minParticipants;
    }

    if (approvedCount < minRequired) {
      const formatMsg = format === TournamentFormat.DOUBLE_ELIMINATION 
        ? "Double Elimination requires at least 4" 
        : format === TournamentFormat.GROUP_STAGE_PLAYOFFS
          ? `Group Stage with Playoffs requires at least ${minRequired}`
          : "At least 2 approved participants are required";
      alert(`Cannot go live yet. This tournament has ${approvedCount} approved participant(s), but ${formatMsg}.`);
      return;
    }

    // Check bracket presence: bracket must be generated before tournament can go live
    const hasBrackets = (tournament.rounds && tournament.rounds.length > 0) || 
                        (tournament.groups && tournament.groups.length > 0) || 
                        (tournament.playoffRounds && tournament.playoffRounds.length > 0);
    if (!hasBrackets && !tournament.bracketLocked) {
      alert("Cannot go live yet: Please generate the bracket tree before starting the tournament live.");
      return;
    }
    
    let updatedStages = tournament.stages;
    if (updatedStages && updatedStages.length > 0) {
      updatedStages = updatedStages.map((s, idx) => {
        if (idx === 0) {
          return { ...s, status: TournamentStatus.LIVE };
        }
        return s;
      });
    }

    const isBackendTourney = isBackendTournament(tournament, currentUser);
    if (isBackendTourney) {
      try {
        await tournamentService.updateTournament(tournament.id, {
          status: "LIVE" as any
        });
        const refreshed = await tournamentService.getTournament(tournament.id);
        if (refreshed) {
          onUpdateTournament({
            ...refreshed,
            status: TournamentStatus.LIVE,
            lifecycleState: 'LIVE' as const,
            isPaused: false,
          });
          onSystemLog(`Tournament "${name}" has officially started and is now LIVE on server!`);
          setActiveTab('brackets');
          return;
        }
      } catch (err: any) {
        console.error("[TournamentDetails] Backend tournament start failed:", err);
        alert(`Failed to start tournament on server: ${err?.message || "Please check backend connection and permissions."}`);
        onSystemLog(`[ERROR] Failed to start tournament on server: ${err?.message}`);
        return;
      }
    }

    const updated = {
      ...tournament,
      status: TournamentStatus.LIVE,
      lifecycleState: 'LIVE' as const,
      isPaused: false,
      stages: updatedStages
    };
    onUpdateTournament(updated);
    onSystemLog(`Tournament "${name}" has officially started and is now LIVE!`);
    setActiveTab('brackets');
  };

  const handleDuplicateTournament = () => {
    if (!onCreateTournament) return;
    const duplicated: Tournament = {
      ...tournament,
      id: `t-dup-${Date.now()}`,
      name: `${name} (Copy)`,
      status: TournamentStatus.SETUP,
      lifecycleState: 'DRAFT' as const,
      isPaused: false,
      isArchived: false,
      rounds: [],
      groups: undefined,
      playoffRounds: undefined,
      championId: undefined,
      runnerUpId: undefined,
      updatedAt: new Date().toISOString()
    };
    onCreateTournament(duplicated);
    onSystemLog(`Duplicated tournament "${name}" into a new setup draft "${duplicated.name}".`);
    alert(`Tournament "${name}" duplicated successfully!`);
  };

  const handleExportParticipantList = () => {
    const header = "Seed,Name,Status,Approved\n";
    const rows = participants.map((p) => `${p.seed || ""},"${p.name}",${p.checkedIn ? "Checked In" : "Registered"},${p.registrationApproved ? "Approved" : "Pending"}`).join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name.replace(/\s+/g, "_")}_participants.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onSystemLog(`Exported participants data for tournament "${name}".`);
  };

  const isOwner = currentUser ? permissions.canEditTournament(currentUser.id, tournament) : false;
  const canGenBracket = currentUser ? permissions.canGenerateBracket(currentUser.id, tournament) : false;
  const canCheckIn = currentUser ? permissions.canManageCheckIn(currentUser.id, tournament) : false;
  const canApproveReg = currentUser ? permissions.canApproveRegistration(currentUser.id, tournament) : false;
  const canManageTms = currentUser ? permissions.canManageTeams(currentUser.id, tournament) : false;
  const isStaff = currentUser ? permissions.getStaffRole(currentUser.id, tournament) !== null : false;
  const hasBrackets = !!((tournament.rounds && tournament.rounds.length > 0) || (tournament.groups && tournament.groups.length > 0) || (tournament.playoffRounds && tournament.playoffRounds.length > 0));

  const workspaceSections = React.useMemo(
    () =>
      getTournamentWorkspaceSections({
        isOrganizer,
        isOwner,
        isStaff,
        checkInEnabled: Boolean(tournament.checkInEnabled),
      }),
    [isOrganizer, isOwner, isStaff, tournament.checkInEnabled]
  );

  const currentSection = React.useMemo(
    () =>
      workspaceSections.find((sec) => sec.tabs.some((t) => t.key === activeTab)) ||
      workspaceSections[0],
    [workspaceSections, activeTab]
  );

  const currentSubTab = React.useMemo(
    () =>
      currentSection.tabs.find((t) => t.key === activeTab) ||
      currentSection.tabs[0],
    [currentSection, activeTab]
  );

  React.useEffect(() => {
    const isPermitted = workspaceSections.some((sec) =>
      sec.tabs.some((t) => t.key === activeTab)
    );
    if (!isPermitted) {
      setActiveTab(tournament.status === TournamentStatus.SETUP ? 'overview' : 'brackets');
    }
  }, [workspaceSections, activeTab, tournament.status]);

  // Staff states
  const [selectedAddUserId, setSelectedAddUserId] = React.useState<string>("");
  const [selectedAddRole, setSelectedAddRole] = React.useState<StaffRole>(StaffRole.ADMIN);

  // Add Staff Member
  const handleAddStaffMember = () => {
    if (!verifyPermission('staff')) return;
    if (!selectedAddUserId) {
      alert("Please select a registered user to add as staff.");
      return;
    }
    const targetUser = users.find(u => u.id === selectedAddUserId);
    if (!targetUser) return;

    const currentStaff = Array.isArray(tournament.staff) ? tournament.staff : [];
    if (currentStaff.some(s => s.userId === selectedAddUserId)) {
      alert("This user is already a staff member.");
      return;
    }

    const newStaff: StaffMember = {
      userId: targetUser.id,
      userName: targetUser.name,
      role: selectedAddRole,
      assignedAt: new Date().toISOString()
    };

    const updated = {
      ...tournament,
      staff: [...currentStaff, newStaff]
    };

    onUpdateTournament(updated);
    setSelectedAddUserId("");
    onSystemLog(`Staff Added: User "${targetUser.name}" added to tournament "${name}" as "${selectedAddRole}".`);
    alert(`Successfully added ${targetUser.name} as ${selectedAddRole}!`);
  };

  // Update Staff Role
  const handleUpdateStaffRole = (userId: string, newRole: StaffRole) => {
    if (!verifyPermission('staff')) return;
    
    const currentStaff = Array.isArray(tournament.staff) ? tournament.staff : [];
    const target = currentStaff.find(s => s.userId === userId);
    if (!target) return;

    if (target.role === StaffRole.OWNER) {
      alert("Cannot change OWNER role directly. Use Transfer Ownership action instead.");
      return;
    }

    const updatedStaff = currentStaff.map(s => {
      if (s.userId === userId) {
        return { ...s, role: newRole };
      }
      return s;
    });

    const updated = {
      ...tournament,
      staff: updatedStaff
    };

    onUpdateTournament(updated);
    onSystemLog(`Staff Updated: User "${target.userName}" role changed to "${newRole}" in tournament "${name}".`);
    alert(`Successfully changed ${target.userName}'s role to ${newRole}!`);
  };

  // Remove Staff Member
  const handleRemoveStaffMember = (userId: string) => {
    if (!verifyPermission('staff')) return;

    const currentStaff = Array.isArray(tournament.staff) ? tournament.staff : [];
    const target = currentStaff.find(s => s.userId === userId);
    if (!target) return;

    if (target.role === StaffRole.OWNER) {
      alert("Cannot remove the Owner.");
      return;
    }

    const updatedStaff = currentStaff.filter(s => s.userId !== userId);

    const updated = {
      ...tournament,
      staff: updatedStaff
    };

    onUpdateTournament(updated);
    onSystemLog(`Staff Removed: User "${target.userName}" was removed from the staff of tournament "${name}".`);
    alert(`Successfully removed ${target.userName} from staff list.`);
  };

  // Transfer Ownership
  const handleTransferOwnership = (userId: string) => {
    if (!verifyPermission('staff')) return;

    const currentStaff = Array.isArray(tournament.staff) ? tournament.staff : [];
    const target = currentStaff.find(s => s.userId === userId);
    if (!target) {
      alert("Selected user is not on the staff list.");
      return;
    }

    const confirmTransfer = window.confirm(`Are you sure you want to transfer ownership to ${target.userName}? This will demote you to ADMIN.`);
    if (!confirmTransfer) return;

    // Set new owner as OWNER, demote original owner (currentUser) to ADMIN
    const updatedStaff = currentStaff.map(s => {
      if (s.userId === userId) {
        return { ...s, role: StaffRole.OWNER };
      }
      if (s.userId === currentUser?.id) {
        return { ...s, role: StaffRole.ADMIN };
      }
      return s;
    });

    const updated = {
      ...tournament,
      ownerId: target.userId,
      ownerName: target.userName,
      organizerName: target.userName,
      staff: updatedStaff
    };

    onUpdateTournament(updated);
    onSystemLog(`Ownership Transferred: User "${target.userName}" is now the Owner of "${name}". "${currentUser?.name}" demoted to Admin.`);
    alert(`Ownership successfully transferred to ${target.userName}! You are now an Admin.`);
    setActiveTab('overview');
  };
  
  // Tournament rename state
  const [tourneyName, setTourneyName] = React.useState(tournament.name);
  React.useEffect(() => {
    setTourneyName(tournament.name);
  }, [tournament.name]);

  // Round Robin qualification slot states
  const [promotedSlotsInput, setPromotedSlotsInput] = React.useState(tournament.promotedSlots ?? 2);
  const [playoffSlotsInput, setPlayoffSlotsInput] = React.useState(tournament.playoffSlots ?? 4);
  const [relegatedSlotsInput, setRelegatedSlotsInput] = React.useState(tournament.relegatedSlots ?? 2);

  const readSingleStageTiebreakersFromTournament = React.useCallback((t: Tournament): RoundRobinTiebreakerMethod[] => {
    if (t.stages && t.stages.length > 0 && hasExplicitStageTiebreakers(t.stages[0])) {
      return getStageTiebreakers(t.stages[0]);
    }
    if (Array.isArray(t.stageOptions?.tiebreakers)) {
      return normalizeRoundRobinTiebreakers(t.stageOptions.tiebreakers);
    }
    if (Array.isArray(t.tiebreakers)) {
      return normalizeRoundRobinTiebreakers(t.tiebreakers);
    }
    return [];
  }, []);

  const readStageTiebreakersMapFromTournament = React.useCallback(
    (t: Tournament): Record<string, RoundRobinTiebreakerMethod[]> => {
      const map: Record<string, RoundRobinTiebreakerMethod[]> = {};
      (t.stages || []).forEach((st) => {
        if (st.format === TournamentFormat.ROUND_ROBIN) {
          map[st.id] = getStageTiebreakers(st);
        }
      });
      return map;
    },
    []
  );

  const [singleRoundRobinTiebreakers, setSingleRoundRobinTiebreakers] = React.useState<RoundRobinTiebreakerMethod[]>(() =>
    readSingleStageTiebreakersFromTournament(tournament)
  );
  const [stageTiebreakersById, setStageTiebreakersById] = React.useState<Record<string, RoundRobinTiebreakerMethod[]>>(() =>
    readStageTiebreakersMapFromTournament(tournament)
  );
  const [savingTiebreakersTarget, setSavingTiebreakersTarget] = React.useState<string | null>(null);
  const [tiebreakerSaveStatus, setTiebreakerSaveStatus] = React.useState<{
    type: "success" | "error";
    target: string;
    message: string;
  } | null>(null);

  React.useEffect(() => {
    if (tournament.promotedSlots !== undefined) setPromotedSlotsInput(tournament.promotedSlots);
    if (tournament.playoffSlots !== undefined) setPlayoffSlotsInput(tournament.playoffSlots);
    if (tournament.relegatedSlots !== undefined) setRelegatedSlotsInput(tournament.relegatedSlots);
  }, [tournament.promotedSlots, tournament.playoffSlots, tournament.relegatedSlots]);

  React.useEffect(() => {
    setSingleRoundRobinTiebreakers(readSingleStageTiebreakersFromTournament(tournament));
    setStageTiebreakersById(readStageTiebreakersMapFromTournament(tournament));
  }, [tournament, readSingleStageTiebreakersFromTournament, readStageTiebreakersMapFromTournament]);

  const handleSaveSingleStageTiebreakers = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!verifyPermission('edit')) return;
    if (tournament.status === TournamentStatus.COMPLETED || tournament.isArchived) {
      setTiebreakerSaveStatus({
        type: "error",
        target: "single",
        message: "Completed or archived tournaments are read-only.",
      });
      return;
    }

    const nextTiebreakers = normalizeRoundRobinTiebreakers(singleRoundRobinTiebreakers);
    const updatedStages =
      tournament.stages && tournament.stages.length > 0
        ? tournament.stages.map((st, idx) => (idx === 0 ? withStageTiebreakers(st, nextTiebreakers) : st))
        : [
            withStageTiebreakers(
              {
                id: "stage-1",
                name: "Stage 1",
                order: 1,
                format: TournamentFormat.ROUND_ROBIN,
                status: tournament.status || TournamentStatus.SETUP,
                participantSource: "registration_pool" as const,
                options: {},
              },
              nextTiebreakers
            ),
          ];

    const updated: Tournament = {
      ...tournament,
      stageOptions: {
        ...(tournament.stageOptions || {}),
        tiebreakers: nextTiebreakers,
      },
      stages: updatedStages,
    };

    setSavingTiebreakersTarget("single");
    setTiebreakerSaveStatus(null);
    try {
      await onUpdateTournament(updated);
      const summary =
        nextTiebreakers.length > 0 ? nextTiebreakers.join(" -> ") : "Points only (empty)";
      onSystemLog(`Saved Round Robin tiebreaker order: ${summary}`);
      setTiebreakerSaveStatus({
        type: "success",
        target: "single",
        message:
          nextTiebreakers.length > 0
            ? `Saved Round Robin tiebreakers (${nextTiebreakers.length} criteria).`
            : "Saved Points-only ranking (no secondary tiebreakers).",
      });
    } catch (err: any) {
      setTiebreakerSaveStatus({
        type: "error",
        target: "single",
        message: err?.message || "Failed to save Round Robin tiebreaker settings.",
      });
    } finally {
      setSavingTiebreakersTarget(null);
    }
  };

  const handleSaveStageTiebreakers = async (stageId: string, sourceTarget: string = stageId) => {
    if (!verifyPermission('edit')) return;
    const targetStage = (tournament.stages || []).find((st) => st.id === stageId);
    if (!targetStage) return;
    if (
      targetStage.status === TournamentStatus.COMPLETED ||
      tournament.status === TournamentStatus.COMPLETED ||
      tournament.isArchived
    ) {
      setTiebreakerSaveStatus({
        type: "error",
        target: sourceTarget,
        message: "Completed stages or archived tournaments cannot modify tiebreaker rules.",
      });
      return;
    }

    const nextTiebreakers = normalizeRoundRobinTiebreakers(
      stageTiebreakersById[stageId] ?? getStageTiebreakers(targetStage)
    );
    const updatedStages = (tournament.stages || []).map((st) =>
      st.id === stageId ? withStageTiebreakers(st, nextTiebreakers) : st
    );

    setSavingTiebreakersTarget(sourceTarget);
    setTiebreakerSaveStatus(null);
    try {
      await onUpdateTournament({
        ...tournament,
        stages: updatedStages,
      });
      const summary =
        nextTiebreakers.length > 0 ? nextTiebreakers.join(" -> ") : "Points only (empty)";
      onSystemLog(`Saved tiebreaker order for "${targetStage.name}": ${summary}`);
      setTiebreakerSaveStatus({
        type: "success",
        target: sourceTarget,
        message:
          nextTiebreakers.length > 0
            ? `Saved tiebreakers for ${targetStage.name}.`
            : `Saved Points-only ranking for ${targetStage.name}.`,
      });
    } catch (err: any) {
      setTiebreakerSaveStatus({
        type: "error",
        target: sourceTarget,
        message: err?.message || `Failed to save tiebreakers for ${targetStage.name}.`,
      });
    } finally {
      setSavingTiebreakersTarget(null);
    }
  };

  React.useEffect(() => {
    const isDirty = activeTab === 'settings' && (
      tourneyName !== tournament.name
    );
    (window as any).bcHasUnsavedChanges = isDirty;
    return () => {
      (window as any).bcHasUnsavedChanges = false;
    };
  }, [activeTab, tourneyName, tournament.name]);

  React.useEffect(() => {
    const { updated, tournament: updatedT } = checkAndCloseRegistration(tournament);
    if (updated) {
      onUpdateTournament(updatedT);
    }
  }, [tournament, onUpdateTournament]);

  // New Registration & Check-In States
  const [inputInviteCode, setInputInviteCode] = React.useState("");
  const [selectedTeammateId, setSelectedTeammateId] = React.useState("");
  const [qrCodeUrl, setQrCodeUrl] = React.useState("");

  // Registration Extension States
  const [isExtendModalOpen, setIsExtendModalOpen] = React.useState(false);
  const [extendNewDate, setExtendNewDate] = React.useState("");
  const [extendReason, setExtendReason] = React.useState("");

  React.useEffect(() => {
    import("qrcode").then((QRCode) => {
      const slug = tournament.slug || tournament.id;
      const link = window.location.origin + "/tournaments/" + slug + (tournament.inviteCode ? "?inviteCode=" + tournament.inviteCode : "");
      QRCode.toDataURL(link, { margin: 2, scale: 4 }, (err, url) => {
        if (!err && url) {
          setQrCodeUrl(url);
        }
      });
    }).catch((err) => {
      console.warn("Failed to generate QR code", err);
    });
  }, [tournament.id, tournament.slug, tournament.inviteCode]);

  // Helper to look up game metadata canonically from GAME_CATALOG and resolveGameRules
  const getGameMeta = React.useCallback((gameName: string, catOverride?: string) => {
    if (!gameName) return null;
    const resolved = resolveGameRules(gameName, catOverride);
    return {
      name: resolved.name,
      category: resolved.category,
      rawCategory: resolved.rawCategory,
      supportsBestOf: resolved.supportsBestOf,
      defaultMatchFormat: resolved.defaultMatchFormat,
      scoreRule: resolved.scoreRule,
      isCustom: resolved.isCustom
    };
  }, []);

  const { games: gameCatalog } = useGameCatalog();

  // Edit Game rules states
  const initialGameMeta = getGameMeta(game, category);
  const initialIsPredefined = !!initialGameMeta && !initialGameMeta.isCustom;
  const [editCategorySelect, setEditCategorySelect] = React.useState<"SPORTS" | "ESPORTS" | "Sports" | "Esports">(
    category || initialGameMeta?.category || "ESPORTS"
  );
  const [editGameSelect, setEditGameSelect] = React.useState<string>(
    initialIsPredefined ? initialGameMeta!.name : (game ? "Custom" : "Valorant")
  );
  const [editCustomGame, setEditCustomGame] = React.useState<string>(
    initialIsPredefined ? "" : (game || "")
  );
  const [editScoreRuleSelect, setEditScoreRuleSelect] = React.useState<ScoreRule>(
    tournament.scoreRule || initialGameMeta?.scoreRule || "BEST_OF_SERIES"
  );
  const [editMatchFormatSelect, setEditMatchFormatSelect] = React.useState<"BO1" | "BO3" | "BO5" | "Single Match">(
    tournament.supportsBestOf === false ? "Single Match" : (defaultMatchFormat || initialGameMeta?.defaultMatchFormat || "BO3")
  );
  const [editUseBO5GrandFinal, setEditUseBO5GrandFinal] = React.useState<boolean>(
    tournament.supportsBestOf === false ? false : !!useBO5GrandFinal
  );

  React.useEffect(() => {
    const meta = getGameMeta(game, category);
    setEditCategorySelect(category || meta?.category || "ESPORTS");
    const isPredefined = !!meta && !meta.isCustom;
    setEditGameSelect(isPredefined ? meta!.name : (game ? "Custom" : "Valorant"));
    setEditCustomGame(isPredefined ? "" : (game || ""));
    setEditScoreRuleSelect(tournament.scoreRule || meta?.scoreRule || "BEST_OF_SERIES");
    setEditMatchFormatSelect(tournament.supportsBestOf === false ? "Single Match" : (defaultMatchFormat || meta?.defaultMatchFormat || "BO3"));
    setEditUseBO5GrandFinal(tournament.supportsBestOf === false ? false : !!useBO5GrandFinal);

    const method = tournament.seedingMethod || 'Random';
    if (method === 'Registration Order') {
      setSeedingMode('registration');
    } else if (method === 'Manual') {
      setSeedingMode('manual');
    } else {
      setSeedingMode('random');
    }
  }, [tournament]);

  // Team registration state
  const [selectedTeamToRegisterId, setSelectedTeamToRegisterId] = React.useState<string>("");
  const userCaptainedTeams = React.useMemo(() => {
    return teams ? teams.filter(t => t.captainId === currentUser?.id) : [];
  }, [teams, currentUser]);

  React.useEffect(() => {
    if (userCaptainedTeams.length > 0 && !selectedTeamToRegisterId) {
      setSelectedTeamToRegisterId(userCaptainedTeams[0].id);
    }
  }, [userCaptainedTeams, selectedTeamToRegisterId]);

  // Participant manual form input states
  const [manualName, setManualName] = React.useState("");
  const [manualTeamName, setManualTeamName] = React.useState("");
  const [seedingMode, setSeedingMode] = React.useState<'random' | 'manual' | 'registration'>(() => {
    const method = tournament.seedingMethod || 'Random';
    if (method === 'Registration Order') return 'registration';
    if (method === 'Manual') return 'manual';
    return 'random';
  });
  const [showAddForm, setShowAddForm] = React.useState(false);

  // Bracket Generation UX Polish Sprint state & helpers
  interface SeedingSummary {
    competitorCount: number;
    seedingApplied: 'Random' | 'Registration Order' | 'Manual';
    byesInserted: number;
  }
  const [seedingSummary, setSeedingSummary] = React.useState<SeedingSummary | null>(null);
  const [showAdvancedSeeding, setShowAdvancedSeeding] = React.useState(false);
  const [validationReport, setValidationReport] = React.useState<any | null>(null);

  // Participants Administration States
  const [participantSearch, setParticipantSearch] = React.useState('');
  const [participantFilter, setParticipantFilter] = React.useState<'all' | 'approved' | 'pending' | 'rejected' | 'checked-in' | 'checked-out'>('all');
  const [selectedParticipantIds, setSelectedParticipantIds] = React.useState<string[]>([]);
  const [draggedPartId, setDraggedPartId] = React.useState<string | null>(null);
  const [partSortBy, setPartSortBy] = React.useState<"seed" | "name" | "wins" | "losses" | "date">("seed");
  const [partSortOrder, setPartSortOrder] = React.useState<"asc" | "desc">("asc");
  const [showAddPartForm, setShowAddPartForm] = React.useState(false);
  const [addPartName, setAddPartName] = React.useState("");
  const [addPartEmail, setAddPartEmail] = React.useState("");
  const [editingSeedPartId, setEditingSeedPartId] = React.useState<string | null>(null);
  const [newSeedValue, setNewSeedValue] = React.useState<number>(1);



  React.useEffect(() => {
    if (seedingSummary) {
      const timer = setTimeout(() => {
        setSeedingSummary(null);
      }, 6000);
      return () => clearTimeout(timer);
    }
  }, [seedingSummary]);

  const getByesCount = React.useCallback((approvedCount: number, format: TournamentFormat, rounds: any[], groups: any[]) => {
    if (format === TournamentFormat.SINGLE_ELIMINATION || format === TournamentFormat.DOUBLE_ELIMINATION) {
      const size = getNextPowerOfTwo(approvedCount);
      return size > approvedCount ? size - approvedCount : 0;
    }
    let count = 0;
    const seenMatches = new Set<string>();
    const scanMatches = (matches: any[]) => {
      matches.forEach(m => {
        if (!seenMatches.has(m.id)) {
          seenMatches.add(m.id);
          if (m.playerAName === "BYE" || m.playerBName === "BYE") {
            count++;
          }
        }
      });
    };
    if (rounds) {
      rounds.forEach(r => {
        if (r.roundNumber === 1 && r.matches) {
          scanMatches(r.matches);
        }
      });
    }
    if (groups) {
      groups.forEach(g => {
        if (g.rounds) {
          g.rounds.forEach((r: any) => {
            if (r.roundNumber === 1 && r.matches) {
              scanMatches(r.matches);
            }
          });
        }
      });
    }
    return count;
  }, []);

  const anyMatchReported = React.useMemo(() => {
    const rds = tournament.rounds || [];
    const grps = tournament.groups || [];
    const plyoffs = tournament.playoffRounds || [];

    const hasCompletedRoundMatch = rds.some(r => r.matches?.some(m => m.status === MatchStatus.COMPLETED));
    const hasCompletedGroupMatch = grps.some(g => g.rounds?.some(r => r.matches?.some(m => m.status === MatchStatus.COMPLETED)));
    const hasCompletedPlayoffMatch = plyoffs.some(r => r.matches?.some(m => m.status === MatchStatus.COMPLETED));

    return hasCompletedRoundMatch || hasCompletedGroupMatch || hasCompletedPlayoffMatch;
  }, [tournament]);

  const isLocked = status === TournamentStatus.LIVE || status === TournamentStatus.COMPLETED || anyMatchReported;
  const hasRounds = !!((tournament.rounds && tournament.rounds.length > 0) || (tournament.groups && tournament.groups.length > 0) || (tournament.playoffRounds && tournament.playoffRounds.length > 0));
  
  // Announcement input states
  const [annTitle, setAnnTitle] = React.useState("");
  const [annContent, setAnnContent] = React.useState("");

  // Refs or file uploads
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const csvFileInputRef = React.useRef<HTMLInputElement>(null);
  const [csvSummary, setCsvSummary] = React.useState<{
    imported: number;
    skipped: string[];
    failed: string[];
  } | null>(null);

  // --- TAB ACTION HANDLERS ---

  // Submit announcement
  const handleAddAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyPermission('edit')) return;
    if (!annTitle.trim() || !annContent.trim()) return;

    const newAnn: Announcement = {
      id: `ann-${Date.now()}`,
      title: annTitle,
      content: annContent,
      date: new Date().toLocaleDateString()
    };

    const updated = {
      ...tournament,
      announcements: [newAnn, ...announcements]
    };

    onUpdateTournament(updated);
    setAnnTitle("");
    setAnnContent("");
    onSystemLog(`New announcement posted to "${name}": "${newAnn.title}"`);
  };

  // Add participant manually
  const handleAddParticipant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyPermission('teams')) return;
    if (!manualName.trim()) return;

    if (hasBrackets) {
      alert("Cannot add participant: Bracket is already generated. Please reset the bracket first.");
      return;
    }
    if (tournament.status !== TournamentStatus.SETUP) {
      alert("Cannot add participant: Tournament is already active or completed.");
      return;
    }
    if (tournament.isArchived) {
      alert("Cannot add participant to an archived tournament.");
      return;
    }

    // Check caps
    if (participants.length >= maxParticipants) {
      alert("This tournament has already reached its maximum participant limit.");
      return;
    }

    const approvedCount = participants.filter(p => p.registrationApproved).length;

    const newPart: Participant = {
      id: `p-man-${Date.now()}`,
      name: manualName,
      email: `${manualName.toLowerCase().replace(/\s+/g, '')}@manual.com`,
      registrationApproved: true, // Manually added are approved by default
      teamName: manualTeamName.trim() || undefined,
      seed: approvedCount + 1,
      checkedIn: true,
      registrationIndex: participants.length
    };

    const updated = {
      ...tournament,
      participants: [...participants, newPart]
    };

    onUpdateTournament(updated);
    setManualName("");
    setManualTeamName("");
    setShowAddForm(false);
    onSystemLog(`Organizer manually added and approved "${newPart.name}" for "${name}".`);
  };

  // Approve pending participant
  const handleApproveParticipant = async (pId: string) => {
    if (!verifyPermission('approve')) return;

    if (hasBrackets) {
      alert("Cannot approve participant: Bracket is already generated. Please reset the bracket first.");
      return;
    }
    if (tournament.status !== TournamentStatus.SETUP) {
      alert("Cannot approve participant: Tournament is already active or completed.");
      return;
    }
    if (tournament.isArchived) {
      alert("Cannot approve participant in an archived tournament.");
      return;
    }

    const targetPart = participants.find(p => p.id === pId);
    if (!targetPart) {
      alert("Participant not found.");
      return;
    }

    const isBackendTourney = isBackendTournament(tournament, currentUser);
    let registrationId: string | null = null;

    if (isBackendTourney) {
      registrationId =
        targetPart.registrationId ||
        tournament.registrations?.find((r: any) =>
          r.id === pId ||
          (targetPart.playerProfileId && r.playerProfileId === targetPart.playerProfileId) ||
          (targetPart.userId && (r.userId === targetPart.userId || r.playerProfile?.userId === targetPart.userId)) ||
          (targetPart.teamId && r.teamId === targetPart.teamId)
        )?.id ||
        (!pId.startsWith('p-') && !pId.startsWith('mock-') ? pId : null);

      if (!registrationId) {
        alert("Cannot approve participant: Registration record not found for this participant. Please refresh the page.");
        return;
      }
    }

    const approvedCount = participants.filter(p => p.registrationApproved).length;
    const nextSeed = approvedCount + 1;

    let apiResponse: any = null;
    if (isBackendTourney && registrationId) {
      try {
        apiResponse = await tournamentService.approveRegistration(registrationId, nextSeed);
      } catch (err: any) {
        console.error(`[TournamentDetails] approveRegistration(${registrationId}) failed:`, err);
        const errMsg = err?.response?.data?.message || err?.message || "Failed to approve registration.";
        alert(errMsg);
        return;
      }
    }

    const updatedParts = participants.map((p, idx) => {
      if (p.id === pId || (registrationId && p.registrationId === registrationId)) {
        return {
          ...p,
          registrationApproved: true,
          registrationStatus: 'Approved' as const,
          seed: nextSeed,
          checkedIn: tournament.checkInEnabled ? false : true,
          registrationIndex: p.registrationIndex !== undefined ? p.registrationIndex : idx,
          registrationId: registrationId || p.registrationId,
        };
      }
      return p;
    });

    const updatedRegistrations = Array.isArray(tournament.registrations)
      ? tournament.registrations.map((r: any) => {
          if (
            (registrationId && r.id === registrationId) ||
            r.id === pId ||
            (targetPart.playerProfileId && r.playerProfileId === targetPart.playerProfileId) ||
            (targetPart.teamId && r.teamId === targetPart.teamId)
          ) {
            return {
              ...r,
              ...(apiResponse || {}),
              status: 'APPROVED',
              seed: nextSeed,
            };
          }
          return r;
        })
      : tournament.registrations;

    const updated = {
      ...tournament,
      participants: updatedParts,
      registrations: updatedRegistrations,
    };

    onUpdateTournament(updated, false);
    onSystemLog(`Approved registration for player "${targetPart.name}" in tournament "${name}".`);
  };

  // Reject pending participant
  const handleRejectParticipant = async (pId: string) => {
    if (!verifyPermission('approve')) return;

    if (hasBrackets) {
      alert("Cannot reject participant: Bracket is already generated. Please reset the bracket first.");
      return;
    }
    if (tournament.status !== TournamentStatus.SETUP) {
      alert("Cannot reject participant: Tournament is already active or completed.");
      return;
    }
    if (tournament.isArchived) {
      alert("Cannot reject participant in an archived tournament.");
      return;
    }

    const targetPart = participants.find(p => p.id === pId);
    if (!targetPart) {
      alert("Participant not found.");
      return;
    }

    const isBackendTourney = isBackendTournament(tournament, currentUser);
    let registrationId: string | null = null;

    if (isBackendTourney) {
      registrationId =
        targetPart.registrationId ||
        tournament.registrations?.find((r: any) =>
          r.id === pId ||
          (targetPart.playerProfileId && r.playerProfileId === targetPart.playerProfileId) ||
          (targetPart.userId && (r.userId === targetPart.userId || r.playerProfile?.userId === targetPart.userId)) ||
          (targetPart.teamId && r.teamId === targetPart.teamId)
        )?.id ||
        (!pId.startsWith('p-') && !pId.startsWith('mock-') ? pId : null);

      if (!registrationId) {
        alert("Cannot reject participant: Registration record not found for this participant. Please refresh the page.");
        return;
      }
    }

    let apiResponse: any = null;
    if (isBackendTourney && registrationId) {
      try {
        apiResponse = await tournamentService.rejectRegistration(registrationId);
      } catch (err: any) {
        console.error(`[TournamentDetails] rejectRegistration(${registrationId}) failed:`, err);
        const errMsg = err?.response?.data?.message || err?.message || "Failed to reject registration.";
        alert(errMsg);
        return;
      }
    }

    const updatedParts = participants.map(p => {
      if (p.id === pId || (registrationId && p.registrationId === registrationId)) {
        return {
          ...p,
          registrationApproved: false,
          registrationStatus: 'Rejected' as const,
          seed: undefined,
          registrationId: registrationId || p.registrationId,
        };
      }
      return p;
    });

    const updatedRegistrations = Array.isArray(tournament.registrations)
      ? tournament.registrations.map((r: any) => {
          if (
            (registrationId && r.id === registrationId) ||
            r.id === pId ||
            (targetPart.playerProfileId && r.playerProfileId === targetPart.playerProfileId) ||
            (targetPart.teamId && r.teamId === targetPart.teamId)
          ) {
            return {
              ...r,
              ...(apiResponse || {}),
              status: 'REJECTED',
              seed: null,
            };
          }
          return r;
        })
      : tournament.registrations;

    const updated = {
      ...tournament,
      participants: updatedParts,
      registrations: updatedRegistrations,
    };

    onUpdateTournament(updated, false);
    onSystemLog(`Rejected registration for player "${targetPart.name}" in tournament "${name}".`);
  };

  // Remove participant
  const handleRemoveParticipant = (pId: string) => {
    if (!verifyPermission('teams')) return;

    const targetPart = participants.find(p => p.id === pId);
    if (!targetPart) return;

    if (hasBrackets && isParticipantSeededInBracket(targetPart, tournament)) {
      alert("Cannot remove participant: Bracket is already generated. Please reset the bracket first.");
      return;
    }
    if (tournament.status !== TournamentStatus.SETUP) {
      alert("Cannot remove participant: Tournament is already active or completed.");
      return;
    }
    if (tournament.isArchived) {
      alert("Cannot remove participant from an archived tournament.");
      return;
    }

    const deletedUser = targetPart;
    const updatedParts = participants.filter(p => p.id !== pId);

    // Re-assign seeds sequentially for remaining approved participants
    let approvedCounter = 0;
    const reseededParts = updatedParts.map(p => {
      if (p.registrationApproved) {
        approvedCounter++;
        return { ...p, seed: approvedCounter };
      }
      return p;
    });

    const updated = {
      ...tournament,
      participants: reseededParts
    };

    onUpdateTournament(updated);
    onSystemLog(`Removed participant "${deletedUser?.name}" from tournament "${name}".`);

    const isBackendTourney = isBackendTournament(tournament, currentUser);
    const registrationId = targetPart.registrationId || (!pId.startsWith('p-') && !pId.startsWith('mock-') ? pId : undefined);
    if (isBackendTourney && registrationId) {
      tournamentService.withdrawRegistration(registrationId).catch(err => {
        console.warn(`[TournamentDetails] Backend withdrawRegistration(${registrationId}) notice:`, err?.message);
      });
    }
  };

  // Bulk actions for Participants Management
  const handleBulkApprove = async (explicitIds?: string[]) => {
    if (!verifyPermission('approve')) return;
    const toApproveIds = explicitIds && explicitIds.length > 0 ? explicitIds : [...selectedParticipantIds];
    if (toApproveIds.length === 0) return;

    if (hasBrackets) {
      alert("Cannot approve participants: Bracket is already generated. Please reset the bracket first.");
      return;
    }
    if (tournament.status !== TournamentStatus.SETUP) {
      alert("Cannot approve participants: Tournament is already active or completed.");
      return;
    }
    if (tournament.isArchived) {
      alert("Cannot approve participants in an archived tournament.");
      return;
    }
    
    let approvedCount = participants.filter(p => p.registrationApproved).length;
    const isBackendTourney = isBackendTournament(tournament, currentUser);

    const successfulApprovedIds = new Set<string>();
    const successfulRegIds = new Set<string>();
    const failedParticipants: string[] = [];

    for (const pId of toApproveIds) {
      const part = participants.find(p => p.id === pId);
      if (!part || part.registrationApproved) continue;

      let regId: string | null = null;
      if (isBackendTourney) {
        regId =
          part.registrationId ||
          tournament.registrations?.find((r: any) =>
            r.id === pId ||
            (part.playerProfileId && r.playerProfileId === part.playerProfileId) ||
            (part.userId && (r.userId === part.userId || r.playerProfile?.userId === part.userId)) ||
            (part.teamId && r.teamId === part.teamId)
          )?.id ||
          (!pId.startsWith('p-') && !pId.startsWith('mock-') ? pId : null);

        if (!regId) {
          failedParticipants.push(part.name || pId);
          continue;
        }

        try {
          approvedCount++;
          await tournamentService.approveRegistration(regId, approvedCount);
          successfulApprovedIds.add(pId);
          successfulRegIds.add(regId);
        } catch (err: any) {
          approvedCount--;
          console.error(`[TournamentDetails] Bulk approve failed for ${part.name}:`, err);
          failedParticipants.push(part.name || pId);
        }
      } else {
        approvedCount++;
        successfulApprovedIds.add(pId);
      }
    }

    if (successfulApprovedIds.size > 0) {
      let seedAssigner = participants.filter(p => p.registrationApproved).length;
      const updatedParts = participants.map((p, idx) => {
        if (successfulApprovedIds.has(p.id)) {
          seedAssigner++;
          return {
            ...p,
            registrationApproved: true,
            registrationStatus: 'Approved' as const,
            seed: seedAssigner,
            checkedIn: tournament.checkInEnabled ? false : true,
            registrationIndex: p.registrationIndex !== undefined ? p.registrationIndex : idx,
          };
        }
        return p;
      });

      const updatedRegistrations = Array.isArray(tournament.registrations)
        ? tournament.registrations.map((r: any) => {
            if (successfulRegIds.has(r.id) || successfulApprovedIds.has(r.id)) {
              return { ...r, status: 'APPROVED' };
            }
            return r;
          })
        : tournament.registrations;

      const updated = {
        ...tournament,
        participants: updatedParts,
        registrations: updatedRegistrations,
      };

      onUpdateTournament(updated, false);
      setSelectedParticipantIds([]);
      onSystemLog(`Bulk approved ${successfulApprovedIds.size} registration request(s).`);
    }

    if (failedParticipants.length > 0) {
      alert(`Failed to approve ${failedParticipants.length} participant(s): ${failedParticipants.join(', ')}`);
    }
  };

  const handleBulkReject = async (explicitIds?: string[]) => {
    if (!verifyPermission('approve')) return;
    const toRejectIds = explicitIds && explicitIds.length > 0 ? explicitIds : [...selectedParticipantIds];
    if (toRejectIds.length === 0) return;

    if (hasBrackets) {
      alert("Cannot reject participants: Bracket is already generated. Please reset the bracket first.");
      return;
    }
    if (tournament.status !== TournamentStatus.SETUP) {
      alert("Cannot reject participants: Tournament is already active or completed.");
      return;
    }
    if (tournament.isArchived) {
      alert("Cannot reject participants in an archived tournament.");
      return;
    }

    const isBackendTourney = isBackendTournament(tournament, currentUser);

    const successfulRejectedIds = new Set<string>();
    const successfulRegIds = new Set<string>();
    const failedParticipants: string[] = [];

    for (const pId of toRejectIds) {
      const part = participants.find(p => p.id === pId);
      if (!part) continue;

      let regId: string | null = null;
      if (isBackendTourney) {
        regId =
          part.registrationId ||
          tournament.registrations?.find((r: any) =>
            r.id === pId ||
            (part.playerProfileId && r.playerProfileId === part.playerProfileId) ||
            (part.userId && (r.userId === part.userId || r.playerProfile?.userId === part.userId)) ||
            (part.teamId && r.teamId === part.teamId)
          )?.id ||
          (!pId.startsWith('p-') && !pId.startsWith('mock-') ? pId : null);

        if (!regId) {
          failedParticipants.push(part.name || pId);
          continue;
        }

        try {
          await tournamentService.rejectRegistration(regId);
          successfulRejectedIds.add(pId);
          successfulRegIds.add(regId);
        } catch (err: any) {
          console.error(`[TournamentDetails] Bulk reject failed for ${part.name}:`, err);
          failedParticipants.push(part.name || pId);
        }
      } else {
        successfulRejectedIds.add(pId);
      }
    }

    if (successfulRejectedIds.size > 0) {
      const updatedParts = participants.map(p => {
        if (successfulRejectedIds.has(p.id)) {
          return {
            ...p,
            registrationApproved: false,
            registrationStatus: 'Rejected' as const,
            seed: undefined,
          };
        }
        return p;
      });

      const updatedRegistrations = Array.isArray(tournament.registrations)
        ? tournament.registrations.map((r: any) => {
            if (successfulRegIds.has(r.id) || successfulRejectedIds.has(r.id)) {
              return { ...r, status: 'REJECTED', seed: null };
            }
            return r;
          })
        : tournament.registrations;

      const updated = {
        ...tournament,
        participants: updatedParts,
        registrations: updatedRegistrations,
      };

      onUpdateTournament(updated, false);
      setSelectedParticipantIds([]);
      onSystemLog(`Bulk rejected ${successfulRejectedIds.size} registration request(s).`);
    }

    if (failedParticipants.length > 0) {
      alert(`Failed to reject ${failedParticipants.length} participant(s): ${failedParticipants.join(', ')}`);
    }
  };

  const handleBulkRemove = () => {
    if (!verifyPermission('teams')) return;
    if (selectedParticipantIds.length === 0) return;

    if (tournament.status !== TournamentStatus.SETUP) {
      alert("Cannot remove participants: Tournament is already active or completed.");
      return;
    }
    if (tournament.isArchived) {
      alert("Cannot remove participants from an archived tournament.");
      return;
    }

    const selectedParts = participants.filter(p => selectedParticipantIds.includes(p.id));
    const seededParts = hasBrackets ? selectedParts.filter(p => isParticipantSeededInBracket(p, tournament)) : [];

    if (seededParts.length > 0) {
      const seededNames = seededParts.map(p => p.name).join(', ');
      alert(`Cannot remove participants: The following competitor(s) are already seeded in the generated bracket: ${seededNames}. Please reset the bracket first.`);
      return;
    }

    const isBackendTourney = isBackendTournament(tournament, currentUser);

    if (isBackendTourney) {
      selectedParts.forEach(p => {
        const regId = p.registrationId || (!p.id.startsWith('p-') && !p.id.startsWith('mock-') ? p.id : undefined);
        if (regId) {
          tournamentService.withdrawRegistration(regId).catch(err => {
            console.warn(`[TournamentDetails] Backend withdrawRegistration(${regId}) notice:`, err?.message);
          });
        }
      });
    }

    const updatedParts = participants.filter(p => !selectedParticipantIds.includes(p.id));

    // Re-assign seeds sequentially
    let approvedCounter = 0;
    const reseededParts = updatedParts.map(p => {
      if (p.registrationApproved) {
        approvedCounter++;
        return { ...p, seed: approvedCounter };
      }
      return p;
    });

    const updated = {
      ...tournament,
      participants: reseededParts
    };
    onUpdateTournament(updated);
    setSelectedParticipantIds([]);
    onSystemLog(`Bulk removed ${selectedParticipantIds.length} participant(s).`);
  };

  const handleExportCSV = () => {
    // Generate filtered list
    let list = normalizedParticipants;
    if (participantSearch.trim()) {
      const q = participantSearch.toLowerCase();
      list = list.filter(p => 
        p.name.toLowerCase().includes(q) || 
        (p.email && p.email.toLowerCase().includes(q)) || 
        (p.teamName && p.teamName.toLowerCase().includes(q))
      );
    }
    if (participantFilter === 'approved') {
      list = list.filter(p => p.registrationApproved || p.registrationStatus === 'Approved');
    } else if (participantFilter === 'pending') {
      list = list.filter(p => p.registrationStatus === 'Pending' || (!p.registrationApproved && p.registrationStatus !== 'Rejected'));
    } else if (participantFilter === 'rejected') {
      list = list.filter(p => p.registrationStatus === 'Rejected');
    } else if (participantFilter === 'checked-in') {
      list = list.filter(p => p.registrationApproved && p.checkedIn);
    } else if (participantFilter === 'checked-out') {
      list = list.filter(p => p.registrationApproved && !p.checkedIn);
    }

    if (list.length === 0) {
      alert("No participants to export.");
      return;
    }
    const headers = ["ID", "Name", "Email", "Team Name", "Seed", "Registration Status", "Check-In Status"];
    const rows = list.map(p => [
      p.id,
      p.name,
      p.email || "",
      p.teamName || "",
      p.seed !== undefined ? p.seed.toString() : "",
      p.registrationStatus || (p.registrationApproved ? "Approved" : "Pending"),
      p.checkedIn ? "Checked In" : "Awaiting"
    ]);

    const csvContent = "data:text/csv;charset=utf-8," 
      + [headers.join(","), ...rows.map(e => e.map(val => `"${val.replace(/"/g, '""')}"`).join(","))].join("\n");
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `${name.replace(/\s+/g, "_")}_participants_export.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onSystemLog(`Exported ${list.length} filtered participant(s) to CSV.`);
  };

  const handleAutoRenumberSeeds = () => {
    if (!verifyPermission('teams')) return;
    if (isLocked) {
      alert("Seeding is locked as tournament is live.");
      return;
    }
    const approved = [...participants.filter(p => p.registrationApproved)].sort((a, b) => (a.seed || 999) - (b.seed || 999));
    const pendingAndOthers = participants.filter(p => !p.registrationApproved);
    
    const updatedApproved = approved.map((p, idx) => ({
      ...p,
      seed: idx + 1
    }));

    const updated = {
      ...tournament,
      participants: [...updatedApproved, ...pendingAndOthers]
    };
    onUpdateTournament(updated);
    onSystemLog(`Auto-renumbered seeds sequentially from 1 to ${updatedApproved.length}.`);
  };

  const handleEditSeedManual = (pId: string, newSeedVal: number) => {
    if (!verifyPermission('teams')) return;
    if (isLocked) return;
    if (isNaN(newSeedVal) || newSeedVal <= 0) return;

    const targetApproved = participants.filter(p => p.registrationApproved);
    const maxSeed = targetApproved.length;
    const finalSeed = Math.min(newSeedVal, maxSeed);

    const oldSeed = participants.find(p => p.id === pId)?.seed;
    if (!oldSeed) return;

    const updatedParts = participants.map(p => {
      if (!p.registrationApproved) return p;
      if (p.id === pId) {
        return { ...p, seed: finalSeed };
      }
      if (p.seed === finalSeed) {
        return { ...p, seed: oldSeed };
      }
      return p;
    });

    const updated = {
      ...tournament,
      participants: updatedParts
    };
    onUpdateTournament(updated);
    onSystemLog(`Manually set seed of competitor to ${finalSeed} (swapped with previous seed holder).`);
  };

  const handleDragStart = (e: React.DragEvent, id: string) => {
    if (isLocked || status !== TournamentStatus.SETUP) {
      e.preventDefault();
      return;
    }
    setDraggedPartId(id);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDropParticipantRow = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (!draggedPartId || draggedPartId === targetId) return;

    const sourcePart = participants.find(p => p.id === draggedPartId);
    const targetPart = participants.find(p => p.id === targetId);

    if (!sourcePart || !targetPart || !sourcePart.registrationApproved || !targetPart.registrationApproved) return;

    const sourceSeed = sourcePart.seed;
    const targetSeed = targetPart.seed;

    if (sourceSeed === undefined || targetSeed === undefined) return;

    const updatedParts = participants.map(p => {
      if (p.id === draggedPartId) {
        return { ...p, seed: targetSeed };
      }
      if (p.id === targetId) {
        return { ...p, seed: sourceSeed };
      }
      return p;
    });

    const updated = {
      ...tournament,
      participants: updatedParts
    };
    onUpdateTournament(updated);
    setDraggedPartId(null);
    onSystemLog(`Reseeded via drag-and-drop: swapped seeds of "${sourcePart.name}" and "${targetPart.name}".`);
  };

  // Helper: Shuffle array
  const shuffleArray = (arr: any[]) => {
    const newArr = [...arr];
    for (let i = newArr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [newArr[i], newArr[j]] = [newArr[j], newArr[i]];
    }
    return newArr;
  };

  // Seeding: Set Seeding Mode and sort
  const handleSetSeedingMode = (mode: 'random' | 'manual' | 'registration') => {
    if (!verifyPermission('teams')) return;
    if (isLocked) {
      alert("Permission Denied: Tournament is locked because it is live.");
      return;
    }
    setSeedingMode(mode);

    const seedingMethodName: 'Random' | 'Registration Order' | 'Manual' = 
      mode === 'registration' ? 'Registration Order' : 
      mode === 'manual' ? 'Manual' : 'Random';

    if (mode === 'registration') {
      const approved = [...participants.filter(p => p.registrationApproved)];
      const pending = participants.filter(p => !p.registrationApproved);

      // Sort approved by registrationIndex or creation order
      approved.sort((a, b) => {
        const idxA = a.registrationIndex !== undefined ? a.registrationIndex : 99999;
        const idxB = b.registrationIndex !== undefined ? b.registrationIndex : 99999;
        return idxA - idxB;
      });

      const updatedApproved = approved.map((p, idx) => ({
        ...p,
        seed: idx + 1
      }));

      const updated = {
        ...tournament,
        seedingMethod: seedingMethodName,
        participants: [...updatedApproved, ...pending]
      };

      onUpdateTournament(updated);
      onSystemLog(`Seeding Method set to "Registration Order". Seeds sequentially assigned by registration index.`);
    } else {
      const updated = {
        ...tournament,
        seedingMethod: seedingMethodName
      };

      onUpdateTournament(updated);
      if (mode === 'random') {
        onSystemLog(`Seeding Method set to "Random". Participants will be shuffled automatically when starting.`);
      } else if (mode === 'manual') {
        onSystemLog(`Seeding Method set to "Manual". Reorder participants in the table to set custom seed positions.`);
      }
    }
  };

  // Seeding: Move participant in list
  const handleMoveParticipant = (pId: string, direction: 'up' | 'down') => {
    if (!verifyPermission('teams')) return;
    if (isLocked) {
      alert("Permission Denied: Tournament is locked because it is live.");
      return;
    }
    const approved = [...participants.filter(p => p.registrationApproved)];
    const pending = participants.filter(p => !p.registrationApproved);

    // Sort approved by seed just in case
    approved.sort((a, b) => (a.seed || 0) - (b.seed || 0));

    const idx = approved.findIndex(p => p.id === pId);
    if (idx === -1) return;

    if (direction === 'up' && idx > 0) {
      const temp = approved[idx];
      approved[idx] = approved[idx - 1];
      approved[idx - 1] = temp;
    } else if (direction === 'down' && idx < approved.length - 1) {
      const temp = approved[idx];
      approved[idx] = approved[idx + 1];
      approved[idx + 1] = temp;
    } else {
      return;
    }

    const updatedApproved = approved.map((p, idx) => ({
      ...p,
      seed: idx + 1
    }));

    const updated = {
      ...tournament,
      participants: [...updatedApproved, ...pending]
    };

    onUpdateTournament(updated);
    onSystemLog(`Manually moved "${approved[idx].name}" ${direction} in seed order.`);
  };

  // Seeding: Update participant seed value directly
  const handleUpdateParticipantSeed = (pId: string, newSeedVal: number) => {
    if (!verifyPermission('teams')) return;
    const approved = [...participants.filter(p => p.registrationApproved)];
    const pending = participants.filter(p => !p.registrationApproved);

    approved.sort((a, b) => (a.seed || 0) - (b.seed || 0));

    const pIdx = approved.findIndex(p => p.id === pId);
    if (pIdx === -1) return;

    const target = approved[pIdx];
    approved.splice(pIdx, 1);

    const insertIdx = Math.max(0, Math.min(newSeedVal - 1, approved.length));
    approved.splice(insertIdx, 0, target);

    const updatedApproved = approved.map((p, idx) => ({
      ...p,
      seed: idx + 1
    }));

    const updated = {
      ...tournament,
      participants: [...updatedApproved, ...pending]
    };

    onUpdateTournament(updated);
    onSystemLog(`Manually assigned seed ${newSeedVal} to "${target.name}".`);
  };

  // Participant: Toggle Check-In
  const handleToggleCheckIn = (pId: string) => {
    if (!verifyPermission('approve')) return;
    if (tournament.status !== TournamentStatus.SETUP) {
      alert("Cannot modify check-in: Tournament has already started or completed.");
      return;
    }
    const updated = {
      ...tournament,
      participants: participants.map(p => {
        if (p.id === pId) {
          const nextVal = p.checkedIn === undefined ? false : !p.checkedIn;
          return { 
            ...p, 
            checkedIn: nextVal,
            checkInStatus: nextVal ? 'checked-in' as const : 'checked-out' as const
          };
        }
        return p;
      })
    };
    onUpdateTournament(updated);
    const pName = participants.find(p => p.id === pId)?.name || "Competitor";
    onSystemLog(`Toggled check-in status of "${pName}".`);
  };

  // Download Sample CSV template
  const handleDownloadSampleCSV = () => {
    const headers = "Name,Email,Team,Seed\n";
    const rows = [
      "John Doe,john@example.com,Team Liquid,1",
      "Jane Smith,jane@example.com,Team SoloMid,2",
      "Lee Sang-hyeok,faker@t1.gg,T1,",
      "Marcus Lest,marcus@example.com,,3"
    ].join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "bractrac_sample.csv");
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onSystemLog("Downloaded sample CSV template.");
  };

  // Real CSV file parsing and importing
  const handleCSVFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!verifyPermission('teams')) return;
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (!text) return;

      try {
        const lines = text.split(/\r?\n/);
        if (lines.length === 0) {
          alert("CSV file is empty.");
          return;
        }

        // Find header mapping (case-insensitive)
        const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
        const nameIdx = headers.findIndex(h => h.includes('name'));
        const emailIdx = headers.findIndex(h => h.includes('email'));
        const teamIdx = headers.findIndex(h => h.includes('team'));

        if (nameIdx === -1) {
          alert("Invalid CSV format. Could not find a 'Name' column header.");
          return;
        }

        let importedCount = 0;
        const skippedList: string[] = [];
        const failedList: string[] = [];
        const newParticipants: Participant[] = [];

        // Track existing names and emails for duplicate validation
        const existingNames = new Set(participants.map(p => p.name.toLowerCase()));
        const existingEmails = new Set(participants.map(p => (p.email || "").toLowerCase()).filter(Boolean));

        const pendingNames = new Set<string>();
        const pendingEmails = new Set<string>();

        for (let i = 1; i < lines.length; i++) {
          const line = lines[i].trim();
          if (!line) continue;

          // Simple CSV parser supporting quotes (commas inside quotes are preserved)
          const values: string[] = [];
          let current = "";
          let inQuotes = false;
          for (let j = 0; j < line.length; j++) {
            const char = line[j];
            if (char === '"') {
              inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
              values.push(current.trim());
              current = "";
            } else {
              current += char;
            }
          }
          values.push(current.trim());

          const rawName = values[nameIdx];
          const nameValue = rawName ? rawName.replace(/^"|"$/g, '').trim() : "";
          const rawEmail = emailIdx !== -1 && values[emailIdx] ? values[emailIdx].replace(/^"|"$/g, '').trim() : "";
          const rawTeam = teamIdx !== -1 && values[teamIdx] ? values[teamIdx].replace(/^"|"$/g, '').trim() : "";

          if (!nameValue) {
            failedList.push(`Row ${i + 1}: Missing 'Name' field.`);
            continue;
          }

          // Case-insensitive duplicate checks
          const nameLower = nameValue.toLowerCase();
          const emailLower = rawEmail.toLowerCase();

          if (existingNames.has(nameLower) || pendingNames.has(nameLower)) {
            skippedList.push(`"${nameValue}" (Duplicate competitor name)`);
            continue;
          }

          if (emailLower && (existingEmails.has(emailLower) || pendingEmails.has(emailLower))) {
            skippedList.push(`"${nameValue}" (Duplicate email: ${rawEmail})`);
            continue;
          }

          if (participants.length + newParticipants.length >= maxParticipants) {
            failedList.push(`"${nameValue}" (Max tournament capacity of ${maxParticipants} reached)`);
            continue;
          }

          // In team tournaments, use Team column value if provided, or fallback to name
          const finalName = type === "Team" && rawTeam ? rawTeam : nameValue;
          
          const newPart: Participant = {
            id: `p-csv-${Date.now()}-${i}`,
            name: finalName,
            email: rawEmail || `${nameValue.toLowerCase().replace(/\s+/g, '')}@csv-import.com`,
            registrationApproved: true // Organizers' imports are pre-approved
          };

          newParticipants.push(newPart);
          pendingNames.add(nameLower);
          if (emailLower) pendingEmails.add(emailLower);
          importedCount++;
        }

        if (newParticipants.length > 0) {
          const updated = {
            ...tournament,
            participants: [...participants, ...newParticipants]
          };
          onUpdateTournament(updated);
          onSystemLog(`CSV Import Complete: Successfully added ${newParticipants.length} approved competitors to "${name}".`);
        }

        setCsvSummary({
          imported: importedCount,
          skipped: skippedList,
          failed: failedList
        });

      } catch (err: any) {
        alert("Failed to read CSV file: " + err.message);
      }

      // Reset the file selector to allow re-uploads
      if (e.target) {
        e.target.value = "";
      }
    };

    reader.readAsText(file);
  };

  // Player action: Join tournament
  const handlePlayerSelfJoin = async (enteredCode?: string) => {
    if (!currentUser || isSubmittingRegistration) return;
    if (isShowcaseReadOnlyBlocked(currentUser, tournament)) {
      alert(`Action Blocked: Showcase is in Read-Only mode. Please toggle "Playground Mode" to "ON" in the top banner!`);
      return;
    }
    setRegistrationActionError(null);

    const { updated: isClosedNow, tournament: latestT } = checkAndCloseRegistration(tournament);
    if (isClosedNow) {
      onUpdateTournament(latestT);
      const msg = "Registration is currently closed!";
      setRegistrationActionError(msg);
      return;
    }

    if (!tournament.isRegistrationOpen) {
      const msg = "Registration is currently closed!";
      setRegistrationActionError(msg);
      return;
    }
    if (hasBrackets) {
      const msg = "Registration is closed as brackets have already been generated.";
      setRegistrationActionError(msg);
      return;
    }
    if (tournament.status !== TournamentStatus.SETUP) {
      const msg = "Registration is not allowed for live or completed tournaments!";
      setRegistrationActionError(msg);
      return;
    }
    if (tournament.isArchived) {
      const msg = "Registration is not allowed for archived tournaments!";
      setRegistrationActionError(msg);
      return;
    }

    // Check private invite code
    if (tournament.registrationType === 'private') {
      const codeToVerify = enteredCode || inputInviteCode;
      if (codeToVerify.trim().toUpperCase() !== (tournament.inviteCode || "").trim().toUpperCase()) {
        const msg = "Invalid invite code! Please check your code and try again.";
        setRegistrationActionError(msg);
        return;
      }
    }

    const approvedCount = participants.filter(p => p.registrationApproved).length;
    const isFull = approvedCount >= (tournament.maxParticipants || 8);

    if (isFull) {
      const msg = "Roster is full!";
      setRegistrationActionError(msg);
      return;
    }

    if (currentUser.role === UserRole.ORGANIZER && currentUser.email?.toLowerCase() !== 'abcd@gmail.com') {
      const msg = "Tournament organizers are not permitted to register as competitors.";
      setRegistrationActionError(msg);
      return;
    }

    const isAssignedReferee = (((tournament as any).officials || []).some((o: any) => o.userId === currentUser.id || o.id === currentUser.id)) ||
      (((tournament as any).matchOfficials || []).some((o: any) => o.userId === currentUser.id || o.id === currentUser.id));
    if (isAssignedReferee) {
      const msg = "Officials assigned to this tournament cannot register as competitors.";
      setRegistrationActionError(msg);
      return;
    }

    const standardName = currentUser.name;
    const isAlreadyRegisteredIndiv = participants.some(p => matchParticipantToUser(p, currentUser, teams));
    const isAlreadyRegisteredInTeam = participants.some(p => p.players?.some(pl => pl.id === currentUser.id || (pl as any).userId === currentUser.id));

    if (isAlreadyRegisteredIndiv || isAlreadyRegisteredInTeam) {
      const msg = "You are already registered in this tournament!";
      setRegistrationActionError(msg);
      return;
    }

    // Determine registration status
    let status: 'Pending' | 'Approved' | 'Rejected' = 'Pending';
    let approved = false;

    if (tournament.registrationType === 'approval') {
      status = 'Pending';
      approved = false;
    } else {
      status = 'Approved';
      approved = true;
    }

    if (isBackendTourney) {
      setIsSubmittingRegistration(true);
      const endpoint = `/tournaments/${tournament.id}/register/player`;
      try {
        const regRes = await tournamentService.registerPlayer(tournament.id);
        const actualRegId = regRes?.id || regRes?.registration?.id || regRes?.data?.id;
        if (!actualRegId) {
          throw new Error("Backend response did not contain a valid registration ID");
        }

        const backendStatusRaw = regRes?.status || regRes?.registrationStatus || regRes?.registration?.status;
        const resolvedStatus = backendStatusRaw ? String(backendStatusRaw).toUpperCase() : status.toUpperCase();
        const isApprovedBackend = resolvedStatus === "APPROVED";

        // Update authoritative registration state only after confirmed success
        setAuthoritativeRegId(actualRegId);
        setAuthoritativeRegStatus(resolvedStatus);
        setRegistrationStatusResolved(true);
        setRegistrationStatusLoading(false);
        setRegistrationActionError(null);
        setRegistrationLookupError(null);

        const selfPart: Participant = {
          id: actualRegId,
          userId: currentUser.id,
          playerProfileId: (currentUser as any).playerProfileId || regRes?.playerProfileId,
          registrationId: actualRegId,
          name: standardName,
          displayName: standardName,
          username: currentUser.username || currentUser.name,
          email: currentUser.email,
          mobileNumber: currentUser.mobileNumber,
          registrationApproved: isApprovedBackend,
          registrationStatus: (isApprovedBackend ? 'Approved' : 'Pending') as any,
          approvalStatus: isApprovedBackend ? 'approved' : 'pending',
          registeredAt: regRes?.createdAt || new Date().toISOString(),
          checkedIn: false,
          checkInStatus: 'none'
        };

        const currentCount = tournament.currentParticipantCount ?? participants.length;
        const updated = {
          ...tournament,
          userRegistrationStatus: resolvedStatus,
          userRegistrationId: actualRegId,
          currentParticipantCount: currentCount + 1,
          participants: [...participants, selfPart]
        };

        onUpdateTournament(updated);
        onSystemLog(`Player "${standardName}" registered for "${name}" (Status: ${resolvedStatus}, ID: ${actualRegId}).`);

        // Synchronize authoritative backend notifications
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent('sync-notifications'));
        }

        setInputInviteCode("");
      } catch (err: any) {
        const statusCode = err?.statusCode || err?.status || err?.response?.status || "UNKNOWN_STATUS";
        const errorMsg = err?.message || err?.error || "Registration failed. Please check your connection and try again.";

        console.error(`[TournamentDetails] Registration failed: HTTP ${statusCode} from POST ${endpoint}:`, {
          error: err,
          message: err?.message,
          statusCode,
          endpoint,
          tournamentId: tournament.id,
          userId: currentUser.id,
        });

        // Failure handling: do NOT increment count, do NOT switch button to Withdraw, keep unregistered
        setRegistrationActionError(`Registration failed (${statusCode}): ${errorMsg}`);
        onSystemLog(`[ERROR] Registration failed for player "${standardName}" on "${name}": HTTP ${statusCode} on POST ${endpoint} - ${errorMsg}`);
      } finally {
        setIsSubmittingRegistration(false);
      }
    } else {
      // Local-only tournament: preserve existing local-only behavior
      const regStatusUpper = status.toUpperCase();
      const localRegId = `local-reg-${Date.now()}-${currentUser.id}`;
      setAuthoritativeRegStatus(regStatusUpper);
      setAuthoritativeRegId(localRegId);
      setRegistrationStatusResolved(true);
      setRegistrationStatusLoading(false);
      setRegistrationActionError(null);
      setRegistrationLookupError(null);

      const selfPart: Participant = {
        id: currentUser.id,
        userId: currentUser.id,
        playerProfileId: (currentUser as any).playerProfileId,
        registrationId: localRegId,
        name: standardName,
        displayName: standardName,
        username: currentUser.username || currentUser.name,
        email: currentUser.email,
        mobileNumber: currentUser.mobileNumber,
        registrationApproved: approved,
        registrationStatus: status,
        approvalStatus: approved ? 'approved' : 'pending',
        registeredAt: new Date().toISOString(),
        checkedIn: false,
        checkInStatus: 'none'
      };

      const currentCount = tournament.currentParticipantCount ?? participants.length;
      const updated = {
        ...tournament,
        userRegistrationStatus: regStatusUpper,
        userRegistrationId: localRegId,
        currentParticipantCount: currentCount + 1,
        participants: [...participants, selfPart]
      };

      onUpdateTournament(updated);
      onSystemLog(`Player "${standardName}" registered for "${name}" (Status: ${status}, Local).`);

      // Emit real-time registration event to notification dispatcher
      eventDispatcher.emit({
        type: 'REGISTRATION_RECEIVED',
        timestamp: new Date().toISOString(),
        recipientId: tournament.organizerId || tournament.ownerId || 'all',
        recipientType: 'Organizer',
        title: 'New Player Registration',
        message: `${standardName} registered for "${name}".`,
        relatedTournamentId: tournament.id,
        priority: 'NORMAL',
        metadata: {
          tournamentId: tournament.id,
          registrationId: localRegId,
          playerName: standardName,
          status: regStatusUpper,
        },
      });

      setInputInviteCode("");
    }
  };

  // Player action: Leave tournament
  const handlePlayerSelfLeave = async () => {
    if (!currentUser || isSubmittingRegistration) return;
    if (isShowcaseReadOnlyBlocked(currentUser, tournament)) {
      alert(`Action Blocked: Showcase is in Read-Only mode. Please toggle "Playground Mode" to "ON" in the top banner!`);
      return;
    }
    setRegistrationActionError(null);

    if (hasBrackets) {
      const msg = "Cannot withdraw: Bracket has already been generated. Please contact the tournament organizer.";
      setRegistrationActionError(msg);
      return;
    }
    if (tournament.status !== TournamentStatus.SETUP) {
      const msg = "Cannot withdraw: Tournament is already active or completed.";
      setRegistrationActionError(msg);
      return;
    }
    if (tournament.isArchived) {
      const msg = "Cannot withdraw from an archived tournament.";
      setRegistrationActionError(msg);
      return;
    }

    let regIdToWithdraw = authoritativeRegId || myParticipantRecord?.registrationId || tournament.userRegistrationId;

    if (isBackendTourney) {
      if (!regIdToWithdraw || regIdToWithdraw === currentUser.id || regIdToWithdraw.startsWith("tourney-local-") || regIdToWithdraw.startsWith("temp-")) {
        // Attempt to resolve confirmed registration ID from backend before withdrawing
        try {
          setIsSubmittingRegistration(true);
          const queried = await tournamentService.getUserRegistration(tournament.id, currentUser.id, (currentUser as any)?.playerProfileId);
          if (queried && queried.id) {
            regIdToWithdraw = queried.id;
            setAuthoritativeRegId(queried.id);
          }
        } catch (lookupErr) {
          console.warn("[TournamentDetails] Could not re-query registration ID before withdrawal:", lookupErr);
        } finally {
          setIsSubmittingRegistration(false);
        }
      }

      if (!regIdToWithdraw || regIdToWithdraw === currentUser.id) {
        const errorMsg = "Unable to locate a confirmed backend registration ID to withdraw. Please refresh the page.";
        console.error(`[TournamentDetails] Withdrawal aborted: missing valid backend registration ID for user ${currentUser.id} on tournament ${tournament.id}`);
        setRegistrationActionError(errorMsg);
        return;
      }

      setIsSubmittingRegistration(true);
      const endpoint = `/registrations/${regIdToWithdraw}/withdraw`;
      try {
        await tournamentService.withdrawRegistration(regIdToWithdraw);

        // Update authoritative registration state only after confirmed success
        setAuthoritativeRegStatus("WITHDRAWN");
        setAuthoritativeRegId(null);
        setRegistrationStatusResolved(true);
        setRegistrationStatusLoading(false);
        setRegistrationActionError(null);
        setRegistrationLookupError(null);

        const updatedParts = participants.filter(p => !matchParticipantToUser(p, currentUser, teams));
        const currentCount = tournament.currentParticipantCount ?? participants.length;
        const updated = {
          ...tournament,
          userRegistrationStatus: "WITHDRAWN",
          userRegistrationId: null,
          currentParticipantCount: Math.max(0, currentCount - 1),
          participants: updatedParts
        };

        onUpdateTournament(updated);
        onSystemLog(`Player "${currentUser.name}" withdrew registration (ID: ${regIdToWithdraw}) for "${name}".`);
      } catch (err: any) {
        const statusCode = err?.statusCode || err?.status || err?.response?.status || "UNKNOWN_STATUS";
        const errorMsg = err?.message || err?.error || "Withdrawal failed. Please check your connection and try again.";

        console.error(`[TournamentDetails] Withdrawal failed: HTTP ${statusCode} from PATCH ${endpoint}:`, {
          error: err,
          message: err?.message,
          statusCode,
          endpoint,
          registrationId: regIdToWithdraw,
          tournamentId: tournament.id,
          userId: currentUser.id,
        });

        // If withdrawal fails, preserve registered state and show an error; do not silently convert to WITHDRAWN
        setRegistrationActionError(`Withdrawal failed (${statusCode}): ${errorMsg}`);
        onSystemLog(`[ERROR] Withdrawal failed for player "${currentUser.name}" (ID: ${regIdToWithdraw}): HTTP ${statusCode} on PATCH ${endpoint} - ${errorMsg}`);
      } finally {
        setIsSubmittingRegistration(false);
      }
    } else {
      // Local-only tournament
      setAuthoritativeRegStatus("WITHDRAWN");
      setAuthoritativeRegId(null);
      setRegistrationStatusResolved(true);
      setRegistrationStatusLoading(false);
      setRegistrationActionError(null);
      setRegistrationLookupError(null);

      const updatedParts = participants.filter(p => !matchParticipantToUser(p, currentUser, teams));
      const currentCount = tournament.currentParticipantCount ?? participants.length;
      const updated = {
        ...tournament,
        userRegistrationStatus: "WITHDRAWN",
        userRegistrationId: null,
        currentParticipantCount: Math.max(0, currentCount - 1),
        participants: updatedParts
      };

      onUpdateTournament(updated);
      onSystemLog(`Player "${currentUser.name}" withdrew local registration for "${name}".`);
    }
  };

  // Team action: Join tournament
  const handleTeamSelfJoin = (teamId: string, enteredCode?: string) => {
    if (!currentUser || isSubmittingRegistration) return;
    if (isShowcaseReadOnlyBlocked(currentUser, tournament)) {
      alert(`Action Blocked: Showcase is in Read-Only mode. Please toggle "Playground Mode" to "ON" in the top banner!`);
      return;
    }

    const { updated: isClosedNow, tournament: latestT } = checkAndCloseRegistration(tournament);
    if (isClosedNow) {
      onUpdateTournament(latestT);
      alert("Registration is currently closed!");
      return;
    }

    if (!tournament.isRegistrationOpen) {
      alert("Registration is currently closed!");
      return;
    }
    if (hasBrackets) {
      alert("Registration is closed as brackets have already been generated.");
      return;
    }
    if (tournament.status !== TournamentStatus.SETUP) {
      alert("Registration is not allowed for live or completed tournaments!");
      return;
    }
    if (tournament.isArchived) {
      alert("Registration is not allowed for archived tournaments!");
      return;
    }

    const team = teams.find(t => t.id === teamId);
    if (!team) {
      alert("Selected team not found!");
      return;
    }

    // Check private invite code
    if (tournament.registrationType === 'private') {
      const codeToVerify = enteredCode || inputInviteCode;
      if (codeToVerify.trim().toUpperCase() !== (tournament.inviteCode || "").trim().toUpperCase()) {
        alert("Invalid invite code! Please check your code and try again.");
        return;
      }
    }

    const approvedCount = participants.filter(p => p.registrationApproved).length;
    const isFull = approvedCount >= (tournament.maxParticipants || 8);

    if (isFull) {
      alert("Roster is full!");
      return;
    }

    const isAlreadyRegistered = participants.some(p => p.id === team.id || p.name === team.teamName);
    if (isAlreadyRegistered) {
      alert("This team is already registered for this tournament!");
      return;
    }

    // Validate roster size limit
    const t_teamSize = tournament.teamSize !== undefined ? tournament.teamSize : 5;
    const t_subLimit = tournament.substituteLimit !== undefined ? tournament.substituteLimit : 0;
    const maximumRoster = t_teamSize + t_subLimit;
    const totalTeamRoster = (team.players || []).length + (team.substitutePlayers || []).length;
    if (totalTeamRoster > maximumRoster) {
      alert(`Cannot register team: Team roster size (${totalTeamRoster}) exceeds the tournament's maximum allowed roster size (${maximumRoster}). Please adjust your team roster on your team's dashboard.`);
      return;
    }

    // Validate that no players in this team are already registered in this tournament
    const teamPlayers = team.players || [];
    for (const tp of teamPlayers) {
      const inIndiv = participants.some(p => p.id === tp.id);
      const inTeam = participants.some(p => p.players?.some(pl => pl.id === tp.id));
      if (inIndiv || inTeam) {
        alert(`Cannot register team: Member "${tp.name}" is already registered in this tournament.`);
        return;
      }
    }

    // Determine registration status
    let status: 'Pending' | 'Approved' | 'Rejected' = 'Pending';
    let approved = false;

    if (tournament.registrationType === 'approval') {
      status = 'Pending';
      approved = false;
    } else {
      status = 'Approved';
      approved = true;
    }

    // Calculate initial team eligibility based on roster size
    const rosterSize = team.players?.length || 0;
    const isEligible = rosterSize >= (tournament.minTeamSize || 3);

    const teamPart: Participant = {
      id: team.id,
      userId: currentUser.id,
      name: team.teamName,
      displayName: team.teamName,
      username: currentUser.username || currentUser.name,
      email: currentUser.email,
      mobileNumber: currentUser.mobileNumber,
      registrationApproved: approved,
      registrationStatus: status,
      approvalStatus: approved ? 'approved' : 'pending',
      registeredAt: new Date().toISOString(),
      players: team.players || [],
      substitutePlayers: team.substitutePlayers || [],
      captainId: team.captainId || currentUser.id,
      teamName: team.teamName,
      isEligible,
      checkedIn: false,
      checkInStatus: 'none'
    };

    const updated = {
      ...tournament,
      participants: [...participants, teamPart]
    };

    onUpdateTournament(updated);
    onSystemLog(`Team "${team.teamName}" registered for "${name}" (Status: ${status}, Eligible: ${isEligible}).`);
    setInputInviteCode("");
  };

  // Team action: Leave/Withdraw tournament
  const handleTeamSelfLeave = async (teamId: string) => {
    if (!currentUser || isSubmittingRegistration) return;
    if (isShowcaseReadOnlyBlocked(currentUser, tournament)) {
      alert(`Action Blocked: Showcase is in Read-Only mode. Please toggle "Playground Mode" to "ON" in the top banner!`);
      return;
    }
    setRegistrationActionError(null);

    const team = participants.find(p => p.id === teamId || p.teamId === teamId);
    if (!team) return;
    if (team.captainId && team.captainId !== currentUser.id) {
      setRegistrationActionError("Only the team captain can withdraw the team from the tournament.");
      return;
    }

    if (hasBrackets) {
      setRegistrationActionError("Cannot withdraw: Bracket has already been generated. Please contact the tournament organizer.");
      return;
    }
    if (tournament.status !== TournamentStatus.SETUP) {
      setRegistrationActionError("Cannot withdraw: Tournament is already active or completed.");
      return;
    }
    if (tournament.isArchived) {
      setRegistrationActionError("Cannot withdraw from an archived tournament.");
      return;
    }

    const regIdToWithdraw = authoritativeRegId || team.registrationId || team.id;
    if (isBackendTourney && regIdToWithdraw && !regIdToWithdraw.startsWith("tourney-local-") && !regIdToWithdraw.startsWith("temp-")) {
      setIsSubmittingRegistration(true);
      const endpoint = `/registrations/${regIdToWithdraw}/withdraw`;
      try {
        await tournamentService.withdrawRegistration(regIdToWithdraw);
      } catch (err: any) {
        const statusCode = err?.statusCode || err?.status || err?.response?.status || "UNKNOWN_STATUS";
        const errorMsg = err?.message || err?.error || "Withdrawal failed. Please try again.";
        console.error(`[TournamentDetails] Team withdrawal failed: HTTP ${statusCode} from PATCH ${endpoint}:`, err);
        setRegistrationActionError(`Withdrawal failed (${statusCode}): ${errorMsg}`);
        setIsSubmittingRegistration(false);
        return;
      } finally {
        setIsSubmittingRegistration(false);
      }
    }

    setAuthoritativeRegStatus("WITHDRAWN");
    setAuthoritativeRegId(null);
    setRegistrationStatusResolved(true);
    setRegistrationStatusLoading(false);
    setRegistrationActionError(null);
    setRegistrationLookupError(null);
    
    const updatedParts = participants.filter(p => p.id !== teamId && p.teamId !== teamId);
    
    const updated = {
      ...tournament,
      userRegistrationStatus: "WITHDRAWN",
      userRegistrationId: null,
      currentParticipantCount: Math.max(0, (tournament.currentParticipantCount ?? participants.length) - 1),
      participants: updatedParts
    };

    onUpdateTournament(updated);
    const teamName = team.name || (team as any).teamName || "Unknown Team";
    onSystemLog(`Team "${teamName}" (Captain: ${currentUser.name}) withdrew registration request for "${name}".`);
  };

  // Team captain invites a teammate
  const handleInviteTeammate = (teamPartId: string, userId: string) => {
    const team = participants.find(p => p.id === teamPartId);
    if (!team) return;
    if (team.captainId !== currentUser?.id) {
      alert("Only the team captain can invite or add teammates.");
      return;
    }

    if (hasBrackets) {
      alert("Cannot edit roster: Brackets have already been generated.");
      return;
    }
    if (tournament.status !== TournamentStatus.SETUP) {
      alert("Cannot edit roster: Tournament has already started or completed.");
      return;
    }
    if (tournament.isArchived) {
      alert("Cannot edit roster for an archived tournament.");
      return;
    }

    const invitedUser = users.find(u => u.id === userId);
    if (!invitedUser) return;

    // Same player joining multiple teams in same tournament or registered as individual check
    const inIndiv = participants.some(p => p.id === userId);
    const inTeam = participants.some(p => p.players?.some(pl => pl.id === userId));
    if (inIndiv || inTeam) {
      alert("Cannot add player: This competitor is already registered in this tournament.");
      return;
    }

    const updatedParts = participants.map(p => {
      if (p.id === teamPartId) {
        const currentPlayers = p.players || [];
        const currentSubs = p.substitutePlayers || [];
        const t_teamSize = tournament.teamSize !== undefined ? tournament.teamSize : 5;
        const t_subLimit = tournament.substituteLimit !== undefined ? tournament.substituteLimit : 0;
        const maximumRoster = t_teamSize + t_subLimit;

        if (currentPlayers.length + currentSubs.length >= maximumRoster) {
          alert(`Team roster is full (maximum ${maximumRoster} players).`);
          return p;
        }
        if (currentPlayers.some(pl => pl.id === userId) || currentSubs.some(pl => pl.id === userId)) {
          alert("This player is already on the team!");
          return p;
        }

        let updatedPlayers = [...currentPlayers];
        let updatedSubs = [...currentSubs];
        if (currentPlayers.length < t_teamSize) {
          updatedPlayers.push(invitedUser);
        } else {
          updatedSubs.push(invitedUser);
        }

        const isEligible = updatedPlayers.length >= (tournament.minTeamSize || t_teamSize);
        return {
          ...p,
          players: updatedPlayers,
          substitutePlayers: updatedSubs,
          isEligible
        };
      }
      return p;
    });

    const updated = {
      ...tournament,
      participants: updatedParts
    };
    onUpdateTournament(updated);
    onSystemLog(`Added player "${invitedUser.name}" to team in tournament "${name}".`);
    setSelectedTeammateId("");
  };



  // Toggle check-in active state
  const handleToggleCheckInActive = (active: boolean) => {
    if (!isOrganizer || !verifyPermission('teams')) return;
    const updated = {
      ...tournament,
      isCheckInActive: active
    };
    onUpdateTournament(updated);
    onSystemLog(`Organizer ${active ? 'opened' : 'closed'} check-in phase manually.`);
  };

  // Competitor self check-in
  const handleSelfCheckIn = (pId: string) => {
    if (!currentUser) {
      alert("Error: You must be logged in to check-in!");
      return;
    }
    if (isShowcaseReadOnlyBlocked(currentUser, tournament)) {
      alert(`Action Blocked: Showcase is in Read-Only mode. Please toggle "Playground Mode" to "ON" in the top banner!`);
      return;
    }

    // Verify code does NOT use participants[0], display name matching, or cached users.
    // Must update specifically where participant.userId === currentUser.id (or captain/player check-in)
    let part = participants.find(p => p.userId === currentUser.id);
    if (!part) {
      part = participants.find(p => p.id === currentUser.id || p.players?.some(pl => pl.id === currentUser.id));
    }

    if (!part) {
      alert("Error: Competitor participant record not found. Please make sure you are registered and approved.");
      return;
    }

    const actualPId = part.id;

    if (!tournament.isCheckInActive) {
      alert("Check-in window is not open.");
      return;
    }
    if (tournament.status !== TournamentStatus.SETUP) {
      alert("Cannot check-in: Tournament has already started or completed.");
      return;
    }
    if (!part.registrationApproved) {
      alert("Cannot check-in: You are not approved yet.");
      return;
    }
    if (tournament.type === 'Team' && !part.isEligible) {
      alert("Cannot check-in: Team roster is under the minimum size requirement.");
      return;
    }

    const updatedParts = participants.map(p => {
      if (p.id === actualPId) {
        return {
          ...p,
          checkedIn: true,
          checkedInAt: new Date().toISOString(),
          checkInStatus: 'checked-in' as const
        };
      }
      return p;
    });
    const updated = {
      ...tournament,
      participants: updatedParts
    };
    onUpdateTournament(updated);
    const pName = part.name || "";
    onSystemLog(`Competitor "${pName}" checked in.`);
    alert(`Success: Check-in confirmed for "${pName}"!`);
  };

  // Force check-in/out override by organizer
  const handleForceCheckInStatus = (pId: string, checkedIn: boolean) => {
    if (!isOrganizer || !verifyPermission('teams')) return;
    if (tournament.status !== TournamentStatus.SETUP) {
      alert("Cannot modify check-in status: Tournament has already started or completed.");
      return;
    }

    const updatedParts = participants.map(p => {
      if (p.id === pId) {
        return {
          ...p,
          checkedIn,
          checkedInAt: checkedIn ? new Date().toISOString() : undefined,
          checkedOutAt: !checkedIn ? new Date().toISOString() : undefined,
          checkInStatus: checkedIn ? 'checked-in' as const : 'checked-out' as const
        };
      }
      return p;
    });
    const updated = {
      ...tournament,
      participants: updatedParts
    };
    onUpdateTournament(updated);
    const pName = participants.find(p => p.id === pId)?.name || "";
    onSystemLog(`Organizer force ${checkedIn ? 'checked in' : 'checked out'} competitor "${pName}".`);
  };

  // Close check-in and run automatic actions
  const handleCloseCheckIn = () => {
    if (!isOrganizer || !verifyPermission('teams')) return;
    
    let updatedParts = [...participants];
    
    // 1. Remove unchecked if configured
    if (tournament.removeUncheckedOnCheckInClose) {
      const unchecked = updatedParts.filter(p => p.registrationApproved && !p.checkedIn);
      if (unchecked.length > 0) {
        onSystemLog(`Check-In Close Action: Automatically removed ${unchecked.length} unchecked competitors.`);
        updatedParts = updatedParts.filter(p => !p.registrationApproved || p.checkedIn);
      }
    }

    // 2. Re-generate bracket if SETUP but already has rounds
    let finalRounds = tournament.rounds;
    if (tournament.status === TournamentStatus.SETUP && tournament.rounds && tournament.rounds.length > 0) {
      onSystemLog(`Check-In Close Action: Regenerating bracket due to roster changes.`);
      // Run identical bracket generation logic with the new processed participants
      const approved = updatedParts.filter(p => p.registrationApproved);
      const pending = updatedParts.filter(p => !p.registrationApproved);
      const finalParticipants = [...approved, ...pending];
      
      const { generateSingleElimination, generateDoubleElimination, generateRoundRobin, generateSwiss, generateGroupStageAndPlayoffs } = require("../utils/bracketGenerator");
      const { multiStageEngine } = require("../utils/tournamentEngine");

      if (format === TournamentFormat.SINGLE_ELIMINATION) {
        finalRounds = generateSingleElimination(finalParticipants);
      } else if (format === TournamentFormat.DOUBLE_ELIMINATION) {
        finalRounds = generateDoubleElimination(finalParticipants, tournament.grandFinalFormat);
      } else if (format === TournamentFormat.ROUND_ROBIN) {
        finalRounds = generateRoundRobin(finalParticipants);
      } else if (format === TournamentFormat.SWISS) {
        finalRounds = generateSwiss(finalParticipants);
      } else if (format === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
        const resolvedNumGroups = tournament.groupSetupType === 'single'
          ? 1
          : tournament.groupSetupType === 'custom'
          ? (tournament.numGroups || 2)
          : (finalParticipants.length <= 10 ? 1 : 4);
        const { groups } = generateGroupStageAndPlayoffs(finalParticipants, {
          numGroups: resolvedNumGroups,
          playoffSeedingMode: tournament.playoffSeedingMode,
          qualifiersPerGroup: tournament.qualifiersPerGroup
        });
        finalRounds = groups.flatMap((g: any) => g.rounds);
      } else if (format === TournamentFormat.MULTI_STAGE) {
        const res = multiStageEngine.generateBracket(finalParticipants, { stages: tournament.stages });
        finalRounds = res.rounds || [];
      }
    }

    const hasBrackets = (finalRounds && finalRounds.length > 0) || 
                        (tournament.groups && tournament.groups.length > 0) || 
                        (tournament.playoffRounds && tournament.playoffRounds.length > 0);

    const updated = {
      ...tournament,
      participants: updatedParts,
      isCheckInActive: false,
      rounds: finalRounds,
      lifecycleState: (hasBrackets ? 'BRACKET_GENERATED' : 'REGISTRATION_CLOSED') as TournamentLifecycleState
    };

    const scheduledUpdated = schedulerService.autoScheduleTournament(updated);
    onUpdateTournament(scheduledUpdated);
    onSystemLog(`Participant check-in has been closed successfully.`);
    alert("Check-in closed! Unchecked competitors have been removed (if configured) and bracket automatically updated.");
  };



  // Organizer controls: Start Tournament / Generate active stage bracket
  const handleStartTournament = () => {
    if (!verifyPermission('generate')) return;

    if (tournament.status === TournamentStatus.COMPLETED || tournament.isArchived) {
      alert("Cannot generate bracket: Tournament is already completed or archived.");
      return;
    }

    const isMultiStage = format === TournamentFormat.MULTI_STAGE && Array.isArray(tournament.stages) && tournament.stages.length > 0;
    const selectedStage = isMultiStage
      ? (tournament.stages!.find(s => s.id === activeStageId) || tournament.stages![0])
      : undefined;
    const selectedStageIndex = selectedStage && tournament.stages
      ? tournament.stages.findIndex(s => s.id === selectedStage.id)
      : -1;
    const isSubsequentStage = Boolean(
      isMultiStage &&
      selectedStage &&
      (selectedStageIndex > 0 || selectedStage.participantSource === 'previous_stage')
    );

    const hasBrackets = isMultiStage && selectedStage
      ? Boolean(
          (selectedStage.rounds && selectedStage.rounds.length > 0) ||
          (selectedStage.groups && selectedStage.groups.length > 0) ||
          (selectedStage.playoffRounds && selectedStage.playoffRounds.length > 0)
        )
      : Boolean(
          (tournament.rounds && tournament.rounds.length > 0) ||
          (tournament.groups && tournament.groups.length > 0) ||
          (tournament.playoffRounds && tournament.playoffRounds.length > 0)
        );

    const activeStageMatchReported = isMultiStage && selectedStage
      ? Boolean(
          selectedStage.rounds?.some(r => r.matches?.some(m => m.status === MatchStatus.COMPLETED)) ||
          selectedStage.groups?.some(g => g.rounds?.some(r => r.matches?.some(m => m.status === MatchStatus.COMPLETED))) ||
          selectedStage.playoffRounds?.some(r => r.matches?.some(m => m.status === MatchStatus.COMPLETED))
        )
      : anyMatchReported;

    if (hasBrackets) {
      if (activeStageMatchReported) {
        alert("Cannot regenerate bracket: Match results have already been recorded and the bracket is locked.");
        return;
      }
      setConfirmModal({
        isOpen: true,
        title: "Regenerate bracket?",
        description: "Current bracket layout will be replaced.\nPlayer registrations and check-ins will remain.",
        confirmText: "Regenerate",
        isDestructive: true,
        onConfirm: () => {
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
          executeBracketGeneration(true);
        }
      });
      return;
    }

    // Start Validation 1: Registration open check (first stage / single stage)
    if (!isSubsequentStage && tournament.isRegistrationOpen) {
      alert("Cannot start tournament: Registration is still open. Please go to Settings and close registration first.");
      return;
    }

    const activeFormat = isMultiStage && selectedStage ? selectedStage.format : format;
    const minRequired = activeFormat === TournamentFormat.DOUBLE_ELIMINATION ? 4 : 2;
    const effectiveParticipantCount = isSubsequentStage && selectedStage
      ? (resolveAuthoritativeStageQualifiers(tournament, selectedStage).qualifiers.length ||
         selectedStage.qualifiedParticipantIds?.length ||
         0)
      : participants.filter(p => p.registrationApproved).length;

    // Start Validation 2: Minimum participant count check
    if (effectiveParticipantCount < minRequired) {
      const msg = isSubsequentStage
        ? `Cannot generate bracket for ${selectedStage?.name || 'next stage'}: At least ${minRequired} qualified participants from the previous stage are required. Finalize and advance the previous stage first.`
        : `Cannot start tournament: Minimum participant count not reached. You have only ${effectiveParticipantCount} approved participant(s) but need at least ${minRequired} (Double Elimination requires 4).`;
      setStageAdvancementError(msg);
      if (!isMultiStage) {
        alert(msg);
      }
      return;
    }

    // Start Validation 3: Check-in completed check (first stage / single stage)
    if (!isSubsequentStage && tournament.checkInEnabled) {
      const unchecked = participants.filter(p => p.registrationApproved && !p.checkedIn);
      if (unchecked.length > 0) {
        alert(`Cannot start tournament: ${unchecked.length} approved participant(s) have not checked in. All approved participants must check in when check-in is enabled.`);
        return;
      }
    }

    // Determine nearest power of two
    const nearestPowerOfTwo = Math.pow(2, Math.ceil(Math.log2(effectiveParticipantCount)));
    const byes = nearestPowerOfTwo - effectiveParticipantCount;

    setGenerationStats({
      approvedCount: effectiveParticipantCount,
      nearestPowerOfTwo,
      byes
    });
    setShowGenerationConfirm(true);
  };

  // Execution of bracket generation after confirmation
  const executeBracketGeneration = async (forceRandomSeed?: boolean) => {
    setShowGenerationConfirm(false);
    setStageAdvancementError(null);

    const isMultiStage = format === TournamentFormat.MULTI_STAGE && Array.isArray(tournament.stages) && tournament.stages.length > 0;
    const targetStage = isMultiStage
      ? (tournament.stages!.find(s => s.id === activeStageId) || tournament.stages![0])
      : undefined;
    const targetStageIndex = targetStage && tournament.stages
      ? tournament.stages.findIndex(s => s.id === targetStage.id)
      : -1;
    const isSubsequentStage = Boolean(
      isMultiStage &&
      targetStage &&
      (targetStageIndex > 0 || targetStage.participantSource === 'previous_stage')
    );

    const approvedCount = participants.filter(p => p.registrationApproved).length;
    const approved = participants.filter(p => p.registrationApproved);
    const pending = participants.filter(p => !p.registrationApproved);

    let processedApproved = [...approved];

    const currentSeedMode = forceRandomSeed ? 'random' : seedingMode;
    const seedingLogText = currentSeedMode === 'random' ? 'Random Shuffling' : (currentSeedMode === 'registration' ? 'Registration Order' : 'Manual Seeding');
    const seedingText: 'Random' | 'Registration Order' | 'Manual' = 
      currentSeedMode === 'random' ? 'Random' : (currentSeedMode === 'registration' ? 'Registration Order' : 'Manual');
    const effectiveGenCount = isSubsequentStage && targetStage
      ? (targetStage.qualifiedParticipantIds?.length || generationStats.approvedCount || approvedCount)
      : approvedCount;
    const byes = getByesCount(effectiveGenCount, targetStage?.format || format, [], []);

    if (currentSeedMode === 'random') {
      const shuffled = shuffleArray(approved);
      processedApproved = shuffled.map((p, idx) => ({
        ...p,
        seed: idx + 1
      }));
    } else if (currentSeedMode === 'registration') {
      processedApproved.sort((a, b) => {
        const idxA = a.registrationIndex !== undefined ? a.registrationIndex : 99999;
        const idxB = b.registrationIndex !== undefined ? b.registrationIndex : 99999;
        return idxA - idxB;
      });
      processedApproved = processedApproved.map((p, idx) => ({
        ...p,
        seed: idx + 1
      }));
    } else if (currentSeedMode === 'manual') {
      processedApproved.sort((a, b) => (a.seed || 0) - (b.seed || 0));
    }

    const finalParticipants = [...processedApproved, ...pending];

    // Persist to backend if connected
    let backendRounds: Round[] | null = null;
    const isBackendTourney = isBackendTournament(tournament, currentUser);
    if (isBackendTourney) {
      try {
        const scopedStageId = isMultiStage ? targetStage?.id : undefined;

        if (!isSubsequentStage) {
          await tournamentService.syncParticipants(tournament.id, processedApproved);
          if (forceRandomSeed || !isMultiStage) {
            await tournamentService.deleteBracket(tournament.id, scopedStageId).catch(() => {});
          }
        } else if (forceRandomSeed && scopedStageId) {
          await tournamentService.deleteBracket(tournament.id, scopedStageId).catch(() => {});
        }

        const generatedBracket = await tournamentService.generateBracket(tournament.id, scopedStageId);
        const refreshed = await tournamentService.getTournament(tournament.id);
        const refreshedTargetStage = scopedStageId
          ? refreshed?.stages?.find(s => s.id === scopedStageId)
          : refreshed?.stages?.[0];
        const stageMatchFmt =
          targetStage?.matchFormat ||
          targetStage?.ruleSet?.matchFormat ||
          refreshedTargetStage?.matchFormat ||
          refreshedTargetStage?.ruleSet?.matchFormat ||
          (generatedBracket as any)?.matchFormat ||
          (refreshed as any)?.ruleSet?.matchFormat ||
          tournament.ruleSet?.matchFormat ||
          tournament.defaultMatchFormat;

        if (refreshedTargetStage?.rounds && refreshedTargetStage.rounds.length > 0) {
          backendRounds = refreshedTargetStage.rounds;
        } else {
          const backendBracket = (generatedBracket && Array.isArray(generatedBracket.matches) && generatedBracket.matches.length > 0)
            ? generatedBracket
            : (await tournamentService.getBracket(tournament.id, scopedStageId).catch(() => null));
          if (backendBracket && Array.isArray(backendBracket.matches) && backendBracket.matches.length > 0) {
            backendBracket.tournament = {
              ...(refreshed || tournament),
              format: (refreshedTargetStage?.format || targetStage?.format || (refreshed || tournament).format) as any,
              ruleSet: refreshedTargetStage?.ruleSet || targetStage?.ruleSet || (refreshed || tournament).ruleSet,
            };
            backendRounds = mapBackendBracketToRounds(backendBracket, refreshed?.participants || finalParticipants, stageMatchFmt);
          } else if (!isSubsequentStage && refreshed?.rounds && refreshed.rounds.length > 0) {
            backendRounds = refreshed.rounds;
          } else if (!(refreshedTargetStage?.groups && refreshedTargetStage.groups.length > 0)) {
            throw new Error("Server did not return generated bracket data.");
          }
        }

        const existingStageMap = new Map((tournament.stages || []).map(s => [s.id, s]));
        const updatedStages = (refreshed?.stages || tournament.stages || []).map((s, idx) => {
          const prevLocal = existingStageMap.get(s.id);
          const isTarget = scopedStageId ? s.id === scopedStageId : idx === 0;
          if (isTarget) {
            return {
              ...prevLocal,
              ...s,
              matchFormat: s.matchFormat || prevLocal?.matchFormat || (stageMatchFmt as any),
              ruleSet: s.ruleSet || prevLocal?.ruleSet,
              qualifiedParticipantIds: (s.qualifiedParticipantIds && s.qualifiedParticipantIds.length > 0)
                ? s.qualifiedParticipantIds
                : prevLocal?.qualifiedParticipantIds,
              qualifiedParticipants: (s.qualifiedParticipants && s.qualifiedParticipants.length > 0)
                ? s.qualifiedParticipants
                : prevLocal?.qualifiedParticipants,
              rounds: (backendRounds && backendRounds.length > 0) ? backendRounds : (s.rounds || []),
              status: s.status === TournamentStatus.COMPLETED ? TournamentStatus.COMPLETED : TournamentStatus.LIVE,
            };
          }
          return {
            ...prevLocal,
            ...s,
            qualifiedParticipantIds: (s.qualifiedParticipantIds && s.qualifiedParticipantIds.length > 0)
              ? s.qualifiedParticipantIds
              : prevLocal?.qualifiedParticipantIds,
            qualifiedParticipants: (s.qualifiedParticipants && s.qualifiedParticipants.length > 0)
              ? s.qualifiedParticipants
              : prevLocal?.qualifiedParticipants,
          };
        });

        const updated: Tournament = {
          ...tournament,
          ...(refreshed || {}),
          rounds: (backendRounds && backendRounds.length > 0) ? backendRounds : (refreshed?.rounds || []),
          groups: refreshed?.groups || tournament.groups,
          stages: updatedStages.length > 0 ? updatedStages : tournament.stages,
          currentStageId: scopedStageId || refreshed?.currentStageId || tournament.currentStageId || (updatedStages.length > 0 ? updatedStages[0].id : undefined),
          status: isSubsequentStage ? (refreshed?.status || tournament.status) : TournamentStatus.SETUP,
          lifecycleState: 'BRACKET_GENERATED' as const,
          bracketLocked: true,
          isRegistrationOpen: false,
          seedingMethod: seedingLogText as any,
        };
        await onUpdateTournament(updated, false);
        if (scopedStageId) setSelectedStageId(scopedStageId);
        setActiveTab('brackets');
        onSystemLog(`Tournament "${name}" ${targetStage ? `${targetStage.name} ` : ""}bracket generated on server with ${effectiveGenCount} players.`);
        setSeedingSummary({
          competitorCount: effectiveGenCount,
          seedingApplied: seedingText,
          byesInserted: byes
        });
        return;
      } catch (err: any) {
        console.error("[TournamentDetails] Backend bracket persistence failed:", err);
        const errMsg = `Failed to generate bracket on server: ${err?.message || "Please ensure participants and stage configuration are valid."}`;
        setStageAdvancementError(errMsg);
        if (!isMultiStage) {
          alert(errMsg);
        }
        onSystemLog(`[ERROR] Server bracket generation failed for "${name}": ${err?.message}`);
        return; // Do NOT generate local fallback for persisted backend tournament
      }
    }

    // Generate matches based on format
    let generatedRounds = backendRounds && backendRounds.length > 0 ? backendRounds : [];
    let groupCollection = undefined;
    let playoffCollection = undefined;
    let multiStageResult = undefined;

    if (generatedRounds.length === 0) {
      if (format === TournamentFormat.SINGLE_ELIMINATION) {
        generatedRounds = generateSingleElimination(finalParticipants);
      } else if (format === TournamentFormat.DOUBLE_ELIMINATION) {
        generatedRounds = generateDoubleElimination(finalParticipants, tournament.grandFinalFormat);
      } else if (format === TournamentFormat.ROUND_ROBIN) {
        generatedRounds = generateRoundRobin(finalParticipants);
      } else if (format === TournamentFormat.SWISS) {
        generatedRounds = generateSwiss(finalParticipants);
      } else if (format === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
        const resolvedNumGroups = tournament.groupSetupType === 'single'
          ? 1
          : tournament.groupSetupType === 'custom'
          ? (tournament.numGroups || 2)
          : (finalParticipants.length <= 10 ? 1 : 4);
        const { groups, playoffRounds } = generateGroupStageAndPlayoffs(finalParticipants, {
          numGroups: resolvedNumGroups,
          playoffSeedingMode: tournament.playoffSeedingMode,
          qualifiersPerGroup: tournament.qualifiersPerGroup
        });
        groupCollection = groups;
        playoffCollection = playoffRounds;
      } else if (format === TournamentFormat.MULTI_STAGE) {
        const multiStageEngine = TournamentEngineFactory.getEngine(TournamentFormat.MULTI_STAGE);
        multiStageResult = multiStageEngine.generateBracket(finalParticipants, { stages: tournament.stages });
        generatedRounds = multiStageResult.rounds || [];
        groupCollection = multiStageResult.groups;
        playoffCollection = multiStageResult.playoffRounds;
      }
    }

    // Populate match formats based on game rules
    const formattedRounds = populateMatchFormats(
      generatedRounds,
      tournament.supportsBestOf,
      tournament.defaultMatchFormat,
      tournament.useBO5GrandFinal,
      tournament.game
    );

    // Validate the generated Double Elimination tournament
    if (format === TournamentFormat.DOUBLE_ELIMINATION) {
      const report = validateTournament(formattedRounds, format);
      if (!report.isValid) {
        setValidationReport(report);
        onSystemLog(`Double Elimination validation failed for "${name}". Preventing tournament start.`);
        return;
      }
    }

    const formattedPlayoffRounds = playoffCollection
      ? populateMatchFormats(
          playoffCollection,
          tournament.supportsBestOf,
          tournament.defaultMatchFormat,
          tournament.useBO5GrandFinal,
          tournament.game
        )
      : undefined;

    const formattedGroups = groupCollection
      ? groupCollection.map(group => ({
          ...group,
          rounds: populateMatchFormats(
            group.rounds,
            tournament.supportsBestOf,
            tournament.defaultMatchFormat,
            tournament.useBO5GrandFinal,
            tournament.game
          )
        }))
      : undefined;

    const updated: Tournament = {
      ...tournament,
      status: TournamentStatus.SETUP,
      lifecycleState: 'BRACKET_GENERATED' as const,
      participants: finalParticipants,
      rounds: formattedRounds,
      groups: formattedGroups,
      playoffRounds: formattedPlayoffRounds,
      isRegistrationOpen: false,
      seedingMethod: currentSeedMode === 'random' ? 'Random' : currentSeedMode === 'manual' ? 'Manual' : 'Registration Order',
      stages: multiStageResult?.stages || tournament.stages,
      currentStageId: multiStageResult?.currentStageId || tournament.currentStageId
    };

    const scheduledUpdated = schedulerService.autoScheduleTournament(updated);
    await onUpdateTournament(scheduledUpdated, false);
    setActiveTab('brackets'); // Open bracket tab automatically!
    onSystemLog(`Tournament "${name}" bracket generated! Bracket generated with ${approvedCount} players sorted by ${seedingLogText}.`);
    
    setSeedingSummary({
      competitorCount: approvedCount,
      seedingApplied: seedingText,
      byesInserted: byes
    });
  };

  // Organizer controls: Quick-Fill and Start Tournament
  const handleQuickFillAndStartTournament = async () => {
    if (!verifyPermission('quick')) return;

    if (format === TournamentFormat.DOUBLE_ELIMINATION) {
      if (tournament.maxParticipants !== 4 && tournament.maxParticipants !== 8) {
        alert("Double Elimination supports 4 or 8 participants.");
        return;
      }
    }

    const count = tournament.maxParticipants || 8;
    const isTeam = tournament.type === "Team" || tournament.tournamentType === "TEAM";
    const seedingText: 'Random' | 'Registration Order' | 'Manual' = 
      seedingMode === 'random' ? 'Random' : (seedingMode === 'registration' ? 'Registration Order' : 'Manual');

    const processedParticipants = quickFillParticipants(
      tournament.participants || [],
      count,
      seedingMode,
      isTeam
    );

    const pending = (tournament.participants || []).filter(p => !p.registrationApproved);
    const finalParticipants = [...processedParticipants, ...pending];

    // Persist mock participants and bracket to backend
    let backendRounds: Round[] | null = null;
    const isBackendTourney = isBackendTournament(tournament, currentUser);
    if (isBackendTourney) {
      try {
        const scopedStageId =
          format === TournamentFormat.MULTI_STAGE && tournament.stages && tournament.stages.length > 0
            ? (tournament.stages.find(s => s.id === activeStageId)?.id || tournament.stages[0].id)
            : undefined;
        await tournamentService.syncParticipants(tournament.id, processedParticipants);
        await tournamentService.deleteBracket(tournament.id, scopedStageId).catch(() => {});
        const generatedBracket = await tournamentService.generateBracket(tournament.id, scopedStageId);
        const refreshed = await tournamentService.getTournament(tournament.id);
        const backendBracket = (generatedBracket && Array.isArray(generatedBracket.matches) && generatedBracket.matches.length > 0)
          ? generatedBracket
          : (await tournamentService.getBracket(tournament.id, scopedStageId).catch(() => null));
        const resolvedTourneyFormat = (refreshed as any)?.ruleSet?.matchFormat || tournament.ruleSet?.matchFormat || (tournament as any).matchFormat || tournament.defaultMatchFormat || (backendBracket as any)?.matchFormat;
        if (backendBracket && Array.isArray(backendBracket.matches) && backendBracket.matches.length > 0) {
          backendBracket.tournament = refreshed || tournament;
          backendRounds = mapBackendBracketToRounds(backendBracket, refreshed?.participants || finalParticipants, resolvedTourneyFormat);
        } else if (refreshed?.rounds && refreshed.rounds.length > 0) {
          backendRounds = refreshed.rounds;
        } else {
          throw new Error("Server did not return generated bracket data.");
        }

        const resolvedGroups = refreshed?.groups || (backendBracket as any)?.groups || tournament.groups;

        const updatedStages = (refreshed?.stages || tournament.stages || []).map((s, idx) => {
          if (idx === 0) {
            return {
              ...s,
              rounds: backendRounds || s.rounds || [],
              groups: resolvedGroups || s.groups,
              status: TournamentStatus.LIVE,
            };
          }
          return s;
        });

        const updated: Tournament = {
          ...tournament,
          ...(refreshed || {}),
          rounds: backendRounds || [],
          groups: resolvedGroups,
          stages: updatedStages.length > 0 ? updatedStages : tournament.stages,
          currentStageId: tournament.currentStageId || (updatedStages.length > 0 ? updatedStages[0].id : undefined),
          status: TournamentStatus.SETUP,
          lifecycleState: 'BRACKET_GENERATED' as const,
          bracketLocked: true,
          isRegistrationOpen: false,
          seedingMethod: seedingText as any,
        };
        await onUpdateTournament(updated, false);
        setActiveTab('brackets');
        onSystemLog(`Tournament "${name}" Quick-Fill complete! Bracket generated with ${count} players on server.`);
        setSeedingSummary({
          competitorCount: count,
          seedingApplied: seedingText,
          byesInserted: 0
        });
        return;
      } catch (err: any) {
        console.error("[TournamentDetails] Quick-Fill backend sync failed:", err);
        alert(`Failed to sync quick-fill and bracket on server: ${err?.message || "Please check backend status."}`);
        onSystemLog(`[ERROR] Server quick-fill sync failed for "${name}": ${err?.message}`);
        return; // Do NOT generate local fallback for persisted backend tournament
      }
    }

    // Generate matches based on format
    let generatedRounds: any[] = backendRounds && backendRounds.length > 0 ? backendRounds : [];
    let groupCollection: any[] | undefined = undefined;
    let playoffCollection: any[] | undefined = undefined;
    let multiStageResult = undefined;

    if (generatedRounds.length === 0) {
      if (format === TournamentFormat.SINGLE_ELIMINATION) {
        generatedRounds = generateSingleElimination(processedParticipants);
      } else if (format === TournamentFormat.DOUBLE_ELIMINATION) {
        generatedRounds = generateDoubleElimination(processedParticipants, tournament.grandFinalFormat);
      } else if (format === TournamentFormat.ROUND_ROBIN) {
        generatedRounds = generateRoundRobin(processedParticipants);
      } else if (format === TournamentFormat.SWISS) {
        generatedRounds = generateSwiss(processedParticipants);
      } else if (format === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
        const resolvedNumGroups = tournament.groupSetupType === 'single'
          ? 1
          : tournament.groupSetupType === 'custom'
          ? (tournament.numGroups || 2)
          : (processedParticipants.length <= 10 ? 1 : 4);
        const { groups, playoffRounds } = generateGroupStageAndPlayoffs(processedParticipants, {
          numGroups: resolvedNumGroups,
          playoffSeedingMode: tournament.playoffSeedingMode,
          qualifiersPerGroup: tournament.qualifiersPerGroup
        });
        groupCollection = groups;
        playoffCollection = playoffRounds;
      } else if (format === TournamentFormat.MULTI_STAGE) {
        const multiStageEngine = TournamentEngineFactory.getEngine(TournamentFormat.MULTI_STAGE);
        multiStageResult = multiStageEngine.generateBracket(processedParticipants, { stages: tournament.stages });
        generatedRounds = multiStageResult.rounds || [];
        groupCollection = multiStageResult.groups;
        playoffCollection = multiStageResult.playoffRounds;
      }
    }

    // Populate match formats based on game rules
    const formattedRounds = populateMatchFormats(
      generatedRounds,
      tournament.supportsBestOf,
      tournament.defaultMatchFormat,
      tournament.useBO5GrandFinal,
      tournament.game
    );

    // Validate the generated Double Elimination tournament
    if (format === TournamentFormat.DOUBLE_ELIMINATION) {
      const report = validateTournament(formattedRounds, format);
      if (!report.isValid) {
        setValidationReport(report);
        onSystemLog(`Double Elimination validation failed for "${name}". Preventing tournament start.`);
        return;
      }
    }

    const formattedPlayoffRounds = playoffCollection
      ? populateMatchFormats(
          playoffCollection,
          tournament.supportsBestOf,
          tournament.defaultMatchFormat,
          tournament.useBO5GrandFinal,
          tournament.game
        )
      : undefined;

    const formattedGroups = groupCollection
      ? groupCollection.map(group => ({
          ...group,
          rounds: populateMatchFormats(
            group.rounds,
            tournament.supportsBestOf,
            tournament.defaultMatchFormat,
            tournament.useBO5GrandFinal,
            tournament.game
          )
        }))
      : undefined;

    const updated: Tournament = {
      ...tournament,
      participants: finalParticipants,
      status: TournamentStatus.SETUP,
      lifecycleState: 'BRACKET_GENERATED' as const,
      rounds: formattedRounds,
      groups: formattedGroups,
      playoffRounds: formattedPlayoffRounds,
      isRegistrationOpen: false,
      championId: undefined,
      runnerUpId: undefined,
      stages: multiStageResult?.stages || tournament.stages,
      currentStageId: multiStageResult?.currentStageId || tournament.currentStageId
    };

    const scheduledUpdated = schedulerService.autoScheduleTournament(updated);
    await onUpdateTournament(scheduledUpdated, false);
    setActiveTab('brackets'); // Open bracket tab automatically!
    const term = tournament.tournamentType === 'TEAM' ? 'teams' : 'participants';
    onSystemLog(`⚡ Instant Quick-Fill: Generated bracket for "${name}" with ${count} pre-seeded ${term}.`);

    const byes = getByesCount(count, format, formattedRounds || [], formattedGroups || []);
    setSeedingSummary({
      competitorCount: count,
      seedingApplied: seedingText,
      byesInserted: byes
    });
  };

  // Organizer controls: Reset Tournament
  const handleResetTournament = () => {
    if (!verifyPermission('edit')) return;
    if (tournament.status === TournamentStatus.COMPLETED || tournament.isArchived) {
      alert("Cannot reset tournament: Completed or archived tournaments cannot be reset or modified.");
      return;
    }
    if (anyMatchReported) {
      alert("Cannot reset tournament: Match results have already been recorded and the bracket is locked.");
      return;
    }
    setConfirmModal({
      isOpen: true,
      title: hasRounds ? "Reset Tournament Bracket?" : "Revert Tournament to Setup?",
      description: hasRounds
        ? "Are you sure you want to reset this tournament? All bracket match progress, recorded scores, schedules, and analytics will be permanently cleared. This action is irreversible."
        : "Revert this tournament back to Setup mode so you can manage participants, approve registrations, and generate the bracket. This action will unlock the tournament.",
      confirmText: hasRounds ? "Reset Bracket" : "Revert to Setup",
      isDestructive: true,
      onConfirm: async () => {
        const isBackendTourney = isBackendTournament(tournament, currentUser);
        if (isBackendTourney && hasRounds) {
          try {
            await tournamentService.deleteBracket(tournament.id);
          } catch (err: any) {
            if (isBracketNotFoundError(err)) {
              console.info("[TournamentDetails] Bracket already absent during reset retry; proceeding.");
            } else {
              console.error("[TournamentDetails] Failed to delete bracket during reset:", err);
              const errMsg = err?.response?.data?.message || err?.message || "Failed to reset bracket.";
              alert(errMsg);
              return;
            }
          }
        }

        const updated: Tournament = {
          ...tournament,
          status: TournamentStatus.SETUP,
          rounds: [],
          groups: undefined,
          playoffRounds: undefined,
          isRegistrationOpen: true,
          lifecycleState: 'REGISTRATION_OPEN' as const,
          isPaused: false,
          championId: undefined,
          runnerUpId: undefined
        };

        try {
          await onUpdateTournament(updated, { status: "REGISTRATION_OPEN" });
          setActiveTab('brackets');
          onSystemLog(`Organizer reset tournament "${name}" back to Setup status.`);
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (err: any) {
          console.error("[TournamentDetails] Failed to revert tournament status:", err);
          const errMsg = err?.response?.data?.message || err?.message || "Failed to revert tournament. Please try again.";
          alert(errMsg);
        }
      }
    });
  };

  // Actions: Export Backup
  const handleExportBackup = () => {
    if (!verifyPermission('edit')) return;
    try {
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(tournament, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `bracket_backup_${id}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      onSystemLog(`Backups generated: Saved local snapshot JSON for "${name}".`);
    } catch (e) {
      alert("Failed to export backup.");
    }
  };

  // Actions: Import Backup
  const handleImportBackupClick = () => {
    if (!verifyPermission('edit')) return;
    setConfirmModal({
      isOpen: true,
      title: "Import Tournament Backup?",
      description: "Are you sure you want to import a tournament backup file? This will overwrite all current participants, brackets, configuration rules, and matches. This action is irreversible.",
      confirmText: "Import JSON Backup",
      isDestructive: false,
      onConfirm: () => {
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
        // Slight delay to allow modal animation and let browser click event trigger input select
        setTimeout(() => {
          fileInputRef.current?.click();
        }, 100);
      }
    });
  };

  const handleImportFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!verifyPermission('edit')) return;
    const file = e.target.files?.[0];
    if (!file) return;

    const fileReader = new FileReader();
    fileReader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed && parsed.id && parsed.name) {
          onUpdateTournament(parsed);
          alert("Backup restored successfully!");
          onSystemLog(`Backups restored: Loaded JSON backup override for "${name}".`);
        } else {
          alert("Invalid backup file format. Must be a tournament JSON representation.");
        }
      } catch (err) {
        alert("Failed to parse JSON file.");
      }
    };
    fileReader.readAsText(file);
    // Reset file input value so same file can be uploaded again if needed
    e.target.value = "";
  };

  // Pre-process and normalize participants list safely
  const normalizedParticipants = React.useMemo(() => {
    let approvedCount = 0;
    return participants.map((p, idx) => {
      const isApproved = p.registrationApproved;
      if (isApproved) {
        approvedCount++;
      }
      return {
        ...p,
        registrationIndex: p.registrationIndex !== undefined ? p.registrationIndex : idx,
        seed: p.seed !== undefined ? p.seed : (isApproved ? approvedCount : undefined),
        checkedIn: p.checkedIn !== undefined ? p.checkedIn : true
      };
    });
  }, [participants]);

  const approvedList = React.useMemo(() => {
    return normalizedParticipants.filter(p => p.registrationApproved).sort((a, b) => (a.seed || 0) - (b.seed || 0));
  }, [normalizedParticipants]);

  const pendingList = React.useMemo(() => {
    return normalizedParticipants.filter(p => !p.registrationApproved);
  }, [normalizedParticipants]);

  const participantStatsMap = React.useMemo(() => {
    const stats = new Map<string, { wins: number; losses: number }>();
    participants.forEach(p => {
      stats.set(p.id, { wins: 0, losses: 0 });
    });

    const allRoundsList: Round[] = [];
    if (tournament.rounds) allRoundsList.push(...tournament.rounds);
    if (tournament.groups) {
      tournament.groups.forEach(g => {
        if (g.rounds) allRoundsList.push(...g.rounds);
      });
    }
    if (tournament.playoffRounds) allRoundsList.push(...tournament.playoffRounds);

    allRoundsList.flatMap(r => r.matches).forEach(m => {
      if (m.status === MatchStatus.COMPLETED) {
        if (m.winnerId) {
          const winnerStat = stats.get(m.winnerId) || { wins: 0, losses: 0 };
          winnerStat.wins++;
          stats.set(m.winnerId, winnerStat);

          const loserId = m.winnerId === m.playerAId ? m.playerBId : m.playerAId;
          if (loserId) {
            const loserStat = stats.get(loserId) || { wins: 0, losses: 0 };
            loserStat.losses++;
            stats.set(loserId, loserStat);
          }
        }
      }
    });

    return stats;
  }, [participants, tournament]);

  const processedParts = React.useMemo(() => {
    let list = [...normalizedParticipants];

    if (participantSearch.trim()) {
      const query = participantSearch.toLowerCase();
      list = list.filter(p => p.name.toLowerCase().includes(query));
    }

    if (participantFilter === 'approved') {
      list = list.filter(p => p.registrationApproved || p.registrationStatus === 'Approved');
    } else if (participantFilter === 'pending') {
      list = list.filter(p => !p.registrationApproved && p.registrationStatus !== 'Rejected');
    } else if (participantFilter === 'rejected') {
      list = list.filter(p => p.registrationStatus === 'Rejected');
    }

    list.sort((a, b) => {
      let valA: any = 0;
      let valB: any = 0;

      if (partSortBy === 'seed') {
        valA = a.seed || 9999;
        valB = b.seed || 9999;
      } else if (partSortBy === 'name') {
        valA = a.name.toLowerCase();
        valB = b.name.toLowerCase();
      } else if (partSortBy === 'wins') {
        valA = participantStatsMap.get(a.id)?.wins || 0;
        valB = participantStatsMap.get(b.id)?.wins || 0;
      } else if (partSortBy === 'losses') {
        valA = participantStatsMap.get(a.id)?.losses || 0;
        valB = participantStatsMap.get(b.id)?.losses || 0;
      } else if (partSortBy === 'date') {
        valA = a.registeredAt ? new Date(a.registeredAt).getTime() : 0;
        valB = b.registeredAt ? new Date(b.registeredAt).getTime() : 0;
      }

      if (valA < valB) return partSortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return partSortOrder === 'asc' ? 1 : -1;
      return 0;
    });

    return list;
  }, [normalizedParticipants, participantSearch, participantFilter, partSortBy, partSortOrder, participantStatsMap]);

  const handleAddParticipantManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyPermission('edit')) return;
    if (!addPartName.trim()) return;

    if (hasBrackets) {
      alert("Cannot add participant: Bracket is already generated. Please reset the bracket first.");
      return;
    }
    if (tournament.status !== TournamentStatus.SETUP) {
      alert("Cannot add participant: Tournament is already active or completed.");
      return;
    }
    if (tournament.isArchived) {
      alert("Cannot add participant to an archived tournament.");
      return;
    }

    if (participants.length >= maxParticipants) {
      alert("Tournament has reached capacity.");
      return;
    }

    const approvedCount = participants.filter(p => p.registrationApproved).length;
    const newPart: Participant = {
      id: `p-man-${Date.now()}`,
      name: addPartName.trim(),
      email: addPartEmail.trim() || `${addPartName.toLowerCase().replace(/\s+/g, '')}@manual.com`,
      registrationApproved: true,
      registrationStatus: 'Approved',
      seed: approvedCount + 1,
      checkedIn: true,
      registeredAt: new Date().toISOString()
    };

    const updated = {
      ...tournament,
      participants: [...participants, newPart]
    };

    onUpdateTournament(updated);
    setAddPartName("");
    setAddPartEmail("");
    setShowAddPartForm(false);
    onSystemLog(`Manual competitor "${newPart.name}" registered and approved.`);
  };

  const saveParticipantSeed = (pId: string) => {
    if (!verifyPermission('edit')) return;
    const updated = participants.map(p => {
      if (p.id === pId) {
        return {
          ...p,
          seed: newSeedValue
        };
      }
      return p;
    });
    onUpdateTournament({
      ...tournament,
      participants: updated
    });
    onSystemLog(`Updated participant seed position to #${newSeedValue}.`);
    setEditingSeedPartId(null);
  };

  const confirmRemoveParticipant = (pId: string, pName: string) => {
    setConfirmModal({
      isOpen: true,
      title: "Remove Competitor",
      description: `Are you sure you want to permanently remove "${pName}" from the tournament? This will discard their registration and any match seeds.`,
      confirmText: "Remove Competitor",
      isDestructive: true,
      onConfirm: () => {
        handleRemoveParticipant(pId);
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
      }
    });
  };
  // Authoritative registration status logic prioritizing authoritativeRegStatus / tournament.userRegistrationStatus
  const normalizedUserRegStatus = authoritativeRegStatus || (
    tournament.userRegistrationStatus
      ? tournament.userRegistrationStatus.toUpperCase()
      : null
  );

  const isUserApproved = normalizedUserRegStatus === "APPROVED";
  const isUserPending = normalizedUserRegStatus === "PENDING";
  const isUserRejected = normalizedUserRegStatus === "REJECTED";
  const isUserWithdrawn = normalizedUserRegStatus === "WITHDRAWN";
  const isUserWaitlisted = normalizedUserRegStatus === "WAITLISTED";

  // Find participant record matching current user across all supported ID attributes
  const myParticipantRecord = React.useMemo(() => {
    if (!currentUser) return null;
    return participants.find(p => matchParticipantToUser(p, currentUser, teams)) || null;
  }, [participants, currentUser, teams]);

  const registeredCaptainedTeam = React.useMemo(() => {
    if (!currentUser || !teams) return null;
    const userCaptainedTeams = teams.filter(t => t.captainId === currentUser.id);
    return participants.find(p => userCaptainedTeams.some(team => team.id === p.id || team.id === p.teamId)) || null;
  }, [participants, currentUser, teams]);

  const isTeamRegistered = Boolean(
    currentUser &&
    (
      registeredCaptainedTeam ||
      (tournament.type === 'Team' && myParticipantRecord) ||
      ((tournament.tournamentType === 'TEAM' || tournament.type === 'Team') && (isUserApproved || isUserPending || isUserWaitlisted))
    )
  );

  // Standard player registered condition:
  // Derived only from current-user registration, NEVER participant count
  const standardPlayerRegistered = Boolean(
    currentUser &&
    registrationStatusResolved &&
    (
      isUserApproved ||
      isUserPending ||
      isUserWaitlisted ||
      (myParticipantRecord && !isUserWithdrawn && !isUserRejected)
    )
  );

  const isResolvingRegStatus = (!registrationStatusResolved || registrationStatusLoading) && !registrationLookupError;

  const matchStats = React.useMemo(() => {
    const allRoundsList: Round[] = [];
    if (tournament.rounds) allRoundsList.push(...tournament.rounds);
    if (tournament.groups) {
      tournament.groups.forEach(g => {
        if (g.rounds) allRoundsList.push(...g.rounds);
      });
    }
    if (tournament.playoffRounds) allRoundsList.push(...tournament.playoffRounds);

    const allMatches = allRoundsList.flatMap(r => r.matches);
    const totalMatches = allMatches.length;
    const completedMatches = allMatches.filter(m => m.status === MatchStatus.COMPLETED).length;
    const activeMatches = allMatches.filter(m => m.status === MatchStatus.LIVE).length;
    const progressPercent = totalMatches > 0 ? Math.round((completedMatches / totalMatches) * 100) : 0;
    const remainingMatches = totalMatches - completedMatches;

    return {
      totalMatches,
      completedMatches,
      activeMatches,
      remainingMatches,
      progressPercent
    };
  }, [tournament]);

  return (
    <div className="space-y-2 w-full" id="tournament-detail-view-container">
      {/* Hidden CSV File Input */}
      <input
        type="file"
        ref={csvFileInputRef}
        accept=".csv"
        className="hidden"
        onChange={handleCSVFileChange}
        id="csv-file-uploader-input"
      />

      {/* Hidden JSON Backup File Input */}
      <input
        type="file"
        ref={fileInputRef}
        accept=".json"
        className="hidden"
        onChange={handleImportFileChange}
        id="backup-file-uploader-input"
      />

      {/* Tournament Engine Validation Error Modal */}
      {validationReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4" id="engine-validation-modal">
          <div className="w-full max-w-lg rounded-2xl border border-red-500 bg-slate-950 p-6 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between border-b border-red-950 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-red-400 animate-pulse" />
                <h3 className="text-base font-bold text-red-400 font-sans tracking-tight">Tournament Engine Validation Error</h3>
              </div>
              <button
                onClick={() => setValidationReport(null)}
                className="text-slate-400 hover:text-white font-mono text-xs font-bold p-1 rounded hover:bg-slate-900 transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 font-sans text-sm">
              <p className="text-slate-300">
                The tournament bracket generator has failed structural validation checks. Start is blocked to prevent broken game states.
              </p>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 font-mono">Failed Checks</h4>
                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {validationReport.checks.filter((c: any) => !c.passed).map((check: any, idx: number) => (
                    <div key={idx} className="flex items-start gap-2 bg-red-950/40 border border-red-900/50 rounded-lg p-2.5">
                      <div className="text-xs font-semibold text-red-400 font-mono mt-0.5">● {check.name}:</div>
                      <div className="text-xs text-red-300 leading-relaxed">{check.message}</div>
                    </div>
                  ))}
                </div>
              </div>

              {validationReport.suggestedFixes.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 font-mono">Suggested Fixes</h4>
                  <ul className="list-disc list-inside space-y-1 bg-slate-900/60 rounded-lg p-3 border border-slate-800 text-xs text-slate-300 leading-relaxed">
                    {validationReport.suggestedFixes.map((fix: string, idx: number) => (
                      <li key={idx}>{fix}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setValidationReport(null)}
                className="px-4 py-2 bg-red-700 hover:bg-red-800 active:bg-red-900 text-white text-xs font-medium rounded-lg transition-colors shadow-lg shadow-red-600/10"
              >
                Acknowledge and Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CSV Import Summary Modal */}
      {csvSummary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4" id="csv-summary-modal">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950 p-6 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
              <h3 className="text-sm font-bold text-slate-200">CSV Participant Import Summary</h3>
              <button
                onClick={() => setCsvSummary(null)}
                className="text-slate-400 hover:text-white font-mono text-xs font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="bg-emerald-950/20 border border-emerald-900/40 p-3 rounded-xl">
                  <p className="text-xl font-black text-emerald-400">{csvSummary.imported}</p>
                  <p className="text-[10px] text-slate-400 font-mono font-bold uppercase mt-1">Imported</p>
                </div>
                <div className="bg-amber-950/20 border border-amber-900/40 p-3 rounded-xl">
                  <p className="text-xl font-black text-amber-400">{csvSummary.skipped.length}</p>
                  <p className="text-[10px] text-slate-400 font-mono font-bold uppercase mt-1">Skipped</p>
                </div>
                <div className="bg-red-950/20 border border-red-900/40 p-3 rounded-xl">
                  <p className="text-xl font-black text-red-400">{csvSummary.failed.length}</p>
                  <p className="text-[10px] text-slate-400 font-mono font-bold uppercase mt-1">Failed</p>
                </div>
              </div>

              {csvSummary.skipped.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[10px] font-mono text-slate-400 font-bold uppercase tracking-wider">Skipped Rows:</p>
                  <div className="max-h-24 overflow-y-auto p-2.5 bg-slate-900 border border-slate-800 rounded-lg text-[10px] font-mono text-slate-400 space-y-1">
                    {csvSummary.skipped.map((skip, i) => (
                      <div key={i}>{skip}</div>
                    ))}
                  </div>
                </div>
              )}

              {csvSummary.failed.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[10px] font-mono text-slate-400 font-bold uppercase tracking-wider">Failed / Error Rows:</p>
                  <div className="max-h-24 overflow-y-auto p-2.5 bg-slate-900 border border-slate-850 rounded-lg text-[10px] font-mono text-red-400 space-y-1">
                    {csvSummary.failed.map((fail, i) => (
                      <div key={i}>{fail}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setCsvSummary(null)}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 rounded-xl text-xs font-bold text-white transition"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Breadcrumbs */}
      <div className="flex items-center gap-2 text-xs font-medium text-slate-500 px-0.5 flex-wrap" id="tourney-breadcrumbs">
        <button 
          onClick={onBack}
          className="hover:text-amber-400 transition cursor-pointer font-semibold uppercase tracking-wider text-[10px]"
        >
          {isOrganizer ? "Organizer Dashboard" : "Player Dashboard"}
        </button>
        <span className="text-slate-500">/</span>
        <button 
          onClick={() => setActiveTab('overview')}
          className={`hover:text-amber-400 transition cursor-pointer font-bold ${activeTab === 'overview' ? 'text-slate-300' : ''}`}
          title={name}
        >
          {name.length > 20 ? name.slice(0, 20) + '...' : name}
        </button>
        {activeTab !== 'overview' && (
          <>
            <span className="text-slate-500">/</span>
            {currentSection.tabs.length > 1 ? (
              <>
                <button
                  onClick={() => setActiveTab(currentSection.defaultTab)}
                  className="hover:text-amber-400 transition cursor-pointer text-slate-400 font-semibold"
                >
                  {currentSection.label}
                </button>
                <span className="text-slate-500">/</span>
                <span className="text-amber-400 font-bold">
                  {currentSubTab.label}
                </span>
              </>
            ) : (
              <span className="text-amber-400 font-bold">
                {currentSection.label}
              </span>
            )}
          </>
        )}
      </div>

      {/* Detail view header strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-950 px-4 py-2.5 sm:px-5 rounded-2xl border border-slate-800">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onBack}
            className="p-2 rounded-xl border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-900 transition shrink-0"
            id="btn-back-to-dashboard"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white truncate">{name}</h2>
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-blue-400 bg-blue-950/40 px-2 py-0.5 rounded border border-blue-900">
                {game}
              </span>
              <span className={`text-[10px] font-mono font-semibold uppercase tracking-wider px-2 py-0.5 rounded border ${
                status === TournamentStatus.LIVE
                  ? "bg-blue-900/10 text-blue-400 border-blue-800"
                  : status === TournamentStatus.COMPLETED
                  ? "bg-emerald-950/20 text-emerald-400 border-emerald-800/20"
                  : "bg-slate-900 text-slate-400 border-slate-800"
              }`}>
                {status}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              {(() => {
                const canonical = resolveGameRules(game, category, supportsBestOf, defaultMatchFormat);
                const resolvedCategory = category || canonical.category;
                const isSeries = supportsBestOf !== undefined ? supportsBestOf : canonical.supportsBestOf;
                const matchRuleStr = isSeries && defaultMatchFormat
                  ? `${defaultMatchFormat}${useBO5GrandFinal ? ' (BO5 Grand Final)' : ''}`
                  : 'Single Match';

                return (
                  <>
                    Hosted by {organizerName} • Format: {format}
                    {resolvedCategory && ` • Category: ${resolvedCategory}`}
                    {` • Match Rules: ${matchRuleStr}`}
                  </>
                );
              })()}
            </p>
          </div>
        </div>

        {/* Quick status button indicators */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {onViewPublicPage && (
            <button
              onClick={() => onViewPublicPage(tournament.id)}
              className="px-3.5 py-1.5 rounded-xl border border-blue-800/40 bg-blue-950/20 hover:bg-blue-950/30 text-blue-400 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              id="btn-view-public-spectator"
              title="View this tournament as a public spectator"
            >
              👁 Public Page
            </button>
          )}

          {isOrganizer && status !== TournamentStatus.COMPLETED && !tournament.isArchived && !anyMatchReported && (
            <>
              {status === TournamentStatus.SETUP && (
                <button
                  onClick={handleQuickFillAndStartTournament}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold transition shadow cursor-pointer"
                  id="top-bar-quick-fill-btn"
                  title={`Populate ${tournament.maxParticipants || 8} players and generate bracket instantly`}
                >
                  <span>⚡ Quick-Fill & Generate</span>
                </button>
              )}
              <button
                onClick={handleStartTournament}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold transition shadow cursor-pointer"
                id="top-bar-start-btn"
                title={hasRounds ? "Regenerate and reconstruct the match bracket with current participants" : "Analyze registered entries and generate the tournament match tree"}
              >
                <Play className="h-3.5 w-3.5" />
                <span>{hasRounds ? "Regenerate Bracket" : "Generate Bracket"}</span>
              </button>
            </>
          )}

          {!isOrganizer && status === TournamentStatus.SETUP && isRegistrationOpen && (
            isResolvingRegStatus ? (
              <div className="h-8 w-28 bg-slate-800 animate-pulse rounded-xl" id="skeleton-reg-action-top" />
            ) : registrationLookupError ? (
              <button
                onClick={() => {
                  setRegistrationLookupError(null);
                  setRegistrationStatusLoading(true);
                  setRegistrationStatusResolved(false);
                  setRegLookupTrigger(prev => prev + 1);
                }}
                className="px-3 py-1.5 rounded-xl border border-amber-800/60 bg-amber-950/30 hover:bg-amber-950/50 text-amber-400 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                id="btn-retry-reg-check"
                title="Failed to verify registration status. Click to retry."
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry Check
              </button>
            ) : isUserRejected ? (
              <div className="px-3.5 py-1.5 rounded-xl border border-red-800/60 bg-red-950/20 text-red-400 text-xs font-bold font-mono">
                Registration Rejected
              </div>
            ) : (standardPlayerRegistered || isTeamRegistered) ? (
              <button
                onClick={
                  (tournament.tournamentType === 'TEAM' || tournament.type === 'Team')
                    ? () => handleTeamSelfLeave(registeredCaptainedTeam?.id || authoritativeRegId || '')
                    : handlePlayerSelfLeave
                }
                disabled={isSubmittingRegistration}
                className="px-4 py-2 rounded-xl border border-red-800/40 bg-red-950/10 hover:bg-red-950/20 disabled:opacity-60 disabled:cursor-not-allowed text-red-400 text-xs font-bold transition cursor-pointer"
                id="btn-leave-tourney-detail"
              >
                {isSubmittingRegistration ? "Withdrawing..." : "Withdraw Request"}
              </button>
            ) : (
              <button
                onClick={() => handlePlayerSelfJoin()}
                disabled={isSubmittingRegistration}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
                id="btn-join-tourney-detail"
              >
                {isSubmittingRegistration ? "Submitting..." : "Register Entry"}
              </button>
            )
          )}
        </div>
      </div>

      {/* Dynamic Action Alerts */}
      {(() => {
        const isCompletedStatus =
          status === TournamentStatus.COMPLETED ||
          String(status).toUpperCase() === "COMPLETED";
        const completedChampionName = tournament.championId
          ? tournament.participants?.find((p) => p.id === tournament.championId)?.name || null
          : null;

        if (!registrationActionError && !seedingSummary && !isLocked && !isCompletedStatus) {
          return null;
        }

        return (
          <div className="w-full space-y-2.5" id="details-dynamic-alerts">
            {registrationActionError && (
              <div className="p-4 bg-red-950/40 border border-red-800/60 rounded-2xl space-y-2 shadow-lg animate-fadeIn text-left relative" id="registration-action-error-card">
                <button 
                  onClick={() => setRegistrationActionError(null)} 
                  className="absolute top-3 right-3 text-slate-400 hover:text-slate-200 text-sm focus:outline-none cursor-pointer"
                  title="Dismiss"
                >
                  ✕
                </button>
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-5 w-5 text-red-400 shrink-0" />
                  <h4 className="text-xs font-bold text-red-400 font-mono uppercase tracking-wide">
                    Registration Notice
                  </h4>
                </div>
                <p className="text-xs text-red-200 font-medium pl-7">
                  {registrationActionError}
                </p>
              </div>
            )}

            {seedingSummary && (
              <div className="p-4 bg-emerald-950/20 border border-emerald-800/60 rounded-2xl space-y-2 shadow-lg animate-fadeIn text-left relative" id="bracket-generation-summary-card">
                <button 
                  onClick={() => setSeedingSummary(null)} 
                  className="absolute top-3 right-3 text-slate-500 hover:text-slate-300 text-sm focus:outline-none cursor-pointer"
                  title="Dismiss"
                >
                  ✕
                </button>
                <div className="flex items-center gap-2">
                  <div className="h-5 w-5 rounded-full bg-emerald-500/10 border border-emerald-500 flex items-center justify-center text-emerald-400 font-bold text-[10px]">
                    ✓
                  </div>
                  <h4 className="text-xs font-bold text-emerald-400 font-mono uppercase tracking-wide">
                    Bracket Generated Successfully
                  </h4>
                </div>
                <div className="space-y-1 pl-7 text-[11px] font-medium text-slate-300 font-mono">
                  <div className="flex items-center gap-1.5">
                    <span className="text-emerald-400">✓</span>
                    <span>{seedingSummary.competitorCount} competitors seeded</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-emerald-400">✓</span>
                    <span>{seedingSummary.seedingApplied === 'Random' ? 'Random seeding' : seedingSummary.seedingApplied === 'Registration Order' ? 'Registration order' : 'Manual'} seeding applied</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-emerald-400">✓</span>
                    <span>{seedingSummary.byesInserted} BYE{seedingSummary.byesInserted === 1 ? '' : 's'} inserted{seedingSummary.byesInserted !== 0 ? ' automatically' : ''}</span>
                  </div>
                </div>
              </div>
            )}

            {isCompletedStatus ? (
              <div className="flex items-start gap-3 p-4 bg-emerald-950/20 border border-emerald-800/50 rounded-2xl text-emerald-300 text-xs text-left animate-fadeIn" id="completed-tournament-alert">
                <Trophy className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <span className="text-xs font-bold font-sans flex items-center gap-1.5 uppercase tracking-wider text-emerald-300">
                    TOURNAMENT COMPLETED
                  </span>
                  <p className="font-sans font-medium text-emerald-200 leading-relaxed">
                    {completedChampionName
                      ? `Champion: ${completedChampionName}. Final bracket results, placements, and match outcomes are finalized.`
                      : "This tournament has concluded. Final bracket results, placements, and match outcomes are finalized."}
                  </p>
                </div>
              </div>
            ) : isLocked ? (
              <div className="flex items-start gap-3 p-4 bg-blue-950/20 border border-blue-900/50 rounded-2xl text-blue-300 text-xs text-left animate-fadeIn" id="locked-bracket-alert">
                <div className="h-5 w-5 rounded-full bg-blue-500/20 border border-blue-500 flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                  ℹ
                </div>
                <div>
                  <p className="font-sans font-medium text-blue-200">The bracket has been locked because the tournament is now live.</p>
                </div>
              </div>
            ) : null}
          </div>
        );
      })()}

      {/* Grouped Tournament Workspace Navigation */}
      <div className="space-y-1.5">
        <div className="flex overflow-x-auto border-b border-slate-800 scrollbar-none" id="tourney-tabs-container">
          {workspaceSections.map((section) => {
            const isSectionActive = currentSection.key === section.key;
            const targetTab = section.tabs.some((t) => t.key === activeTab)
              ? activeTab
              : section.defaultTab;
            return (
              <button
                key={section.key}
                type="button"
                onClick={() => setActiveTab(targetTab)}
                className={`px-4 sm:px-5 py-2 text-xs font-semibold whitespace-nowrap border-b-2 transition cursor-pointer ${
                  isSectionActive
                    ? "border-blue-600 text-slate-100 font-bold"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
                id={section.tabs.length === 1 ? `tournament-tab-${section.tabs[0].key}` : `tournament-section-${section.key}`}
                data-section={section.key}
              >
                {section.label}
              </button>
            );
          })}
        </div>

        {currentSection.tabs.length > 1 && (
          <div
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none"
            id="tourney-subtabs-container"
          >
            {currentSection.tabs.map((subTab) => {
              const isSubActive = activeTab === subTab.key;
              return (
                <button
                  key={subTab.key}
                  type="button"
                  onClick={() => setActiveTab(subTab.key)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border transition cursor-pointer ${
                    isSubActive
                      ? "bg-slate-800 border-slate-700 text-white"
                      : "bg-slate-950/60 border-slate-800/80 text-slate-400 hover:text-slate-200 hover:border-slate-700"
                  }`}
                  id={`tournament-tab-${subTab.key}`}
                >
                  {subTab.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* TAB CONTENT SPACES */}
      <div className="min-h-[340px] pt-1.5">
        {/* 1. OVERVIEW */}
        {activeTab === 'overview' && (() => {
          // Calculate stats
          const {
            totalRegistrations: registeredCount,
            approvedRegistrations: approvedCount,
            checkedInCount,
            capacity,
            registrationProgress: regProgress,
            checkInProgress,
          } = getTournamentMetrics(tournament);

          const totalParticipants = registeredCount;

          const allRoundsList: Round[] = [];
          if (tournament.rounds) allRoundsList.push(...tournament.rounds);
          if (tournament.groups) {
            tournament.groups.forEach(g => {
              if (g.rounds) allRoundsList.push(...g.rounds);
            });
          }
          if (tournament.playoffRounds) allRoundsList.push(...tournament.playoffRounds);

          const allMatches = allRoundsList.flatMap(r => r?.matches || []);
          const totalMatches = allMatches.length;
          const completedMatches = allMatches.filter(m => m?.status === MatchStatus.COMPLETED).length;
          const activeMatches = allMatches.filter(m => m?.status === MatchStatus.LIVE).length;
          const remainingMatches = totalMatches - completedMatches;
          
          const progressPercent = totalMatches > 0 ? Math.round((completedMatches / totalMatches) * 100) : 0;

          // Current Active Round calculation
          let currentRoundText = "N/A";
          if (tournament.rounds && tournament.rounds.length > 0) {
            const completedRounds = tournament.rounds.filter(r => r?.matches && r.matches.some(m => m?.status === MatchStatus.COMPLETED));
            if (completedRounds.length > 0) {
              const maxCompletedRoundIdx = Math.max(...tournament.rounds.map((r, i) => (r?.matches && r.matches.some(m => m?.status === MatchStatus.COMPLETED)) ? i : -1));
              if (maxCompletedRoundIdx >= 0 && maxCompletedRoundIdx < tournament.rounds.length) {
                if (maxCompletedRoundIdx < tournament.rounds.length - 1) {
                  currentRoundText = tournament.rounds[maxCompletedRoundIdx + 1]?.name || `Round ${maxCompletedRoundIdx + 2}`;
                } else {
                  currentRoundText = tournament.rounds[maxCompletedRoundIdx]?.name || `Round ${maxCompletedRoundIdx + 1}`;
                }
              }
            } else {
              currentRoundText = tournament.rounds[0]?.name || "Round 1";
            }
          }

          const stagesList: { key: TournamentLifecycleState; label: string }[] = [
            { key: 'DRAFT', label: 'Draft' },
            { key: 'REGISTRATION_OPEN', label: 'Registration' },
            { key: 'CHECK_IN', label: tournament.checkInEnabled ? 'Check-In' : 'Bracket Prep' },
            { key: 'BRACKET_GENERATED', label: 'Bracket Ready' },
            { key: 'LIVE', label: 'Live' },
            { key: 'COMPLETED', label: 'Completed' }
          ];

          const getStageIndex = (s: TournamentLifecycleState) => {
            const map: Record<TournamentLifecycleState, number> = {
              'DRAFT': 0,
              'REGISTRATION_OPEN': 1,
              'REGISTRATION_CLOSED': 2,
              'CHECK_IN': 2,
              'BRACKET_GENERATED': 3,
              'LIVE': 4,
              'PAUSED': 4,
              'COMPLETED': 5,
              'ARCHIVED': 5
            };
            return map[s] ?? 0;
          };
          const currentIdx = getStageIndex(currentStage);

          // Find current user participant
          const myParticipant = currentUser 
            ? tournament.participants.find(p => p.id === currentUser.id || p.email === currentUser.email)
            : null;

          // Upcoming & last match for the current player
          const playerUpcomingMatch = myParticipant
            ? allMatches.find(m => m.status !== MatchStatus.COMPLETED && (m.playerAId === myParticipant.id || m.playerBId === myParticipant.id))
            : null;

          const playerLastMatch = myParticipant
            ? (() => {
                const completed = allMatches.filter(m => m.status === MatchStatus.COMPLETED && (m.playerAId === myParticipant.id || m.playerBId === myParticipant.id));
                return completed.length > 0 ? completed[completed.length - 1] : null;
              })()
            : null;

          // Curated Activity Timeline Parser
          const curatedActivity = (() => {
            if (!systemLogs || systemLogs.length === 0) return [];
            const curated: { id: string; text: string; time?: string; type: 'system' | 'match' | 'player' | 'milestone' }[] = [];
            const seenText = new Set<string>();

            systemLogs.forEach((log, index) => {
              if (!log) return;
              let text = log.trim();
              if (seenText.has(text)) return;
              seenText.add(text);

              let time: string | undefined;
              const timeMatch = text.match(/^\[(.*?)\]\s*(.*)$/);
              if (timeMatch) {
                time = timeMatch[1];
                text = timeMatch[2];
              }

              let type: 'system' | 'match' | 'player' | 'milestone' = 'system';
              if (text.toLowerCase().includes('score') || text.toLowerCase().includes('completed match') || text.toLowerCase().includes('reported')) {
                type = 'match';
              } else if (text.toLowerCase().includes('register') || text.toLowerCase().includes('check-in') || text.toLowerCase().includes('join')) {
                type = 'player';
              } else if (text.toLowerCase().includes('bracket') || text.toLowerCase().includes('live') || text.toLowerCase().includes('championship')) {
                type = 'milestone';
              }

              curated.push({ id: `${index}-${text}`, text, time, type });
            });

            return curated.slice(-5).reverse();
          })();

          // Next relevant target deadline calculation
          let countdownTarget: string | null = null;
          let countdownLabel = "";
          if (currentStage === 'REGISTRATION_OPEN' && startDate) {
            countdownTarget = startDate;
            countdownLabel = "Registration closes & matches start in";
          } else if (tournament.isCheckInActive && tournament.checkInDeadline) {
            countdownTarget = tournament.checkInDeadline;
            countdownLabel = "Check-in window closes in";
          } else if (currentStage === 'BRACKET_GENERATED' && startDate) {
            countdownTarget = startDate;
            countdownLabel = "Tournament matches begin in";
          } else if (currentStage === 'LIVE') {
            const nextMatch = allMatches.find(m => m.status !== MatchStatus.COMPLETED && m.date);
            if (nextMatch && nextMatch.date) {
              countdownTarget = nextMatch.date;
              countdownLabel = `Next match (${nextMatch.roundName}) scheduled in`;
            }
          }

          return (
            <div className="w-full space-y-2.5 text-left animate-fadeIn" id="overview-tab-content">
              {/* TOURNAMENT STATUS BANNER (+ INLINE COUNTDOWN ON LARGE DESKTOP) */}
              <div className={countdownTarget ? "grid grid-cols-1 xl:grid-cols-12 gap-2.5 items-stretch" : ""}>
                <div className={`relative overflow-hidden border border-slate-800 bg-slate-950 px-4 py-2.5 sm:px-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg ${countdownTarget ? "xl:col-span-8" : ""}`}>
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] uppercase font-bold tracking-widest font-mono text-blue-400">Tournament Control Room</span>
                      {tournament.isPaused && <span className="px-2 py-0.5 bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 text-[9px] font-bold uppercase rounded-full">PAUSED</span>}
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-2.5 min-w-0">
                      <h3 className="text-lg sm:text-xl font-black text-slate-100 font-sans truncate shrink-0">{name}</h3>
                      <p className="text-xs text-slate-400 leading-snug truncate">{description || "Welcome to the official tournament console. Access matchups, schedule updates, and standings live."}</p>
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center gap-3">
                    {renderStatusBadge(currentStage, tournament.isCheckInActive)}
                  </div>
                </div>

                {countdownTarget && (
                  <div className="xl:col-span-4 flex">
                    <CountdownTimer dateStr={countdownTarget} labelText={countdownLabel} />
                  </div>
                )}
              </div>

              {/* MULTI-COLUMN DESKTOP WORKSPACE GRID */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-3 items-start">
                
                {/* LEFT PRIMARY CONTROL AREA */}
                <div className="lg:col-span-7 xl:col-span-8 space-y-2.5">
                  
                  {/* STAGED LIFECYCLE STEPPER */}
                  <div className="bg-slate-950 border border-slate-800 px-4 py-2.5 sm:px-5 rounded-2xl space-y-1.5 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold font-mono text-slate-400 uppercase tracking-wider flex items-center gap-2">
                        <Layers className="h-3.5 w-3.5 text-blue-400" />
                        Tournament Progress Roadmap
                      </h4>
                      <span className="text-[10px] font-mono text-slate-500 tabular-nums hidden sm:inline">
                        Stage {currentIdx + 1} of {stagesList.length} · {stagesList[currentIdx]?.label}
                      </span>
                    </div>

                    <div className="relative pt-1 pb-0">
                      {/* Connection bar */}
                      <div className="relative hidden md:block mx-[8.333%]">
                        <div className="absolute top-[14px] left-0 right-0 h-0.5 bg-slate-900 z-0" />
                        <div 
                          className="absolute top-[14px] left-0 h-0.5 bg-blue-600 z-0 transition-all duration-500"
                          style={{ width: `${(Math.min(stagesList.length - 1, currentIdx) / (stagesList.length - 1)) * 100}%` }}
                        />
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-6 gap-2 relative z-10">
                        {stagesList.map((st, idx) => {
                          const isCompleted = idx < currentIdx || (idx === currentIdx && st.key === 'COMPLETED' && currentIdx === 5);
                          const isActive = idx === currentIdx && !isCompleted;
                          
                          return (
                            <div key={st.key} className="flex flex-col items-center text-center space-y-1">
                              <div className={`w-7 h-7 rounded-full flex items-center justify-center transition-all duration-300 border ${
                                isCompleted 
                                  ? "bg-emerald-950/40 border-emerald-500 text-emerald-400"
                                  : isActive
                                  ? "bg-blue-950 border-blue-500 text-blue-400 ring-2 ring-blue-950"
                                  : "bg-slate-950 border-slate-900 text-slate-500"
                              }`}>
                                {isCompleted ? (
                                  <Check className="h-3.5 w-3.5" />
                                ) : isActive && st.key === 'LIVE' && currentStage === 'PAUSED' ? (
                                  <Pause className="h-3.5 w-3.5 text-yellow-400" />
                                ) : isActive && st.key === 'LIVE' ? (
                                  <Play className="h-3.5 w-3.5" />
                                ) : (
                                  <span className="text-[11px] font-mono font-bold tabular-nums">{idx + 1}</span>
                                )}
                              </div>
                              <div className="leading-tight">
                                <span className={`text-[11px] font-bold block ${
                                  isActive ? "text-slate-100" : isCompleted ? "text-slate-300" : "text-slate-500"
                                }`}>{st.label}</span>
                                <span className="text-[9px] text-slate-500 font-mono block">
                                  {isCompleted ? "DONE" : isActive ? "ACTIVE" : "LOCKED"}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* ORGANIZER ACTION CENTER */}
                  {isOrganizer ? (
                    <div className="bg-slate-950 border border-slate-800 px-4 py-3 sm:px-5 rounded-2xl space-y-2.5 shadow-lg">
                      <div className="flex items-center justify-between border-b border-slate-900 pb-2">
                        <div className="space-y-0.5">
                          <span className="text-[10px] font-mono font-bold text-blue-400 uppercase tracking-widest block">ADMINISTRATOR CONTROL DESK</span>
                          <h4 className="text-sm font-black text-slate-100">Recommended Stage Transition Action</h4>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-950/30 text-blue-400 border border-blue-900/40 flex items-center gap-1">
                          <ShieldAlert className="w-3 h-3" /> Owner / Admin
                        </span>
                      </div>

                      {(() => {
                        const pendingRegCount = participants.filter(
                          (p) => p.registrationStatus === 'Pending' || (!p.registrationApproved && p.registrationStatus !== 'Rejected' && String(p.registrationStatus || '').toUpperCase() !== 'WITHDRAWN')
                        ).length;
                        const openDisputesCount = (tournament.disputes || []).filter(
                          (d: any) => d && d.status !== 'Resolved' && d.status !== 'RESOLVED' && !d.resolved
                        ).length;
                        if (pendingRegCount === 0 && openDisputesCount === 0) return null;
                        return (
                          <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 bg-amber-950/20 border border-amber-800/40 rounded-xl text-xs" id="overview-organizer-alerts">
                            <AlertCircle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                            <span className="font-semibold text-amber-300">Attention needed:</span>
                            {pendingRegCount > 0 && (
                              <button
                                type="button"
                                onClick={() => setActiveTab('participants')}
                                className="px-2.5 py-0.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-200 font-semibold transition cursor-pointer"
                              >
                                {pendingRegCount} pending registration{pendingRegCount === 1 ? '' : 's'}
                              </button>
                            )}
                            {openDisputesCount > 0 && (
                              <button
                                type="button"
                                onClick={() => setActiveTab('disputes')}
                                className="px-2.5 py-0.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-rose-300 font-semibold transition cursor-pointer"
                              >
                                {openDisputesCount} open dispute{openDisputesCount === 1 ? '' : 's'}
                              </button>
                            )}
                          </div>
                        );
                      })()}

                      <div className="px-3.5 py-2.5 bg-slate-900/30 border border-slate-850 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider block">
                            STAGE STATUS: <strong className="text-blue-400">{currentStage.replace("_", " ")}</strong>
                          </span>
                          <p className="text-xs text-slate-300 font-medium">
                            {currentStage === 'DRAFT' && "Ready to launch registration? Opening registration allows players to enroll online."}
                            {currentStage === 'REGISTRATION_OPEN' && "Enrollments are live! Close registration once registration spots are filled or deadline hits."}
                            {currentStage === 'REGISTRATION_CLOSED' && (
                              tournament.checkInEnabled
                                ? "Seeding matches. Recommended: Activate player check-in to clear inactive competitors."
                                : "Check-in not required. You are now ready to generate tournament matchmaking and brackets."
                            )}
                            {currentStage === 'CHECK_IN' && "Check-in window is open. Close check-in to auto-prune absent players and generate bracket."}
                            {currentStage === 'BRACKET_GENERATED' && "Schedules and visual pairings are calculated. Trigger Live mode to begin score submission."}
                            {currentStage === 'LIVE' && "The tournament is running! Awaiting score reports. Complete all matches to declare winners."}
                            {currentStage === 'PAUSED' && "Tournament matches are paused. Resume live play to allow reports."}
                            {currentStage === 'COMPLETED' && "Tournament has finished. Archive the records to lock standings and close actions."}
                            {currentStage === 'ARCHIVED' && "The tournament has been archived for historical reference."}
                          </p>
                        </div>

                        {/* HIGH CONTRAST CONSOLIDATED ACTION BUTTON */}
                        <div className="shrink-0 w-full sm:w-auto">
                          {currentStage === 'DRAFT' && (
                            <button
                              onClick={async () => {
                                if (!verifyPermission('edit')) return;
                                const updated = {
                                  ...tournament,
                                  isRegistrationOpen: true,
                                  lifecycleState: 'REGISTRATION_OPEN' as const
                                };
                                try {
                                  await onUpdateTournament(updated);
                                  onSystemLog(`Organizer opened tournament registration.`);
                                  alert("Registration is now open!");
                                } catch (err: any) {
                                  console.error("Failed to open tournament registration:", err);
                                  alert(err?.message || "Failed to open registration. Please try again.");
                                }
                              }}
                              className="w-full sm:w-auto px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-black rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 shadow-lg shadow-blue-900/20"
                            >
                              <UserPlus className="h-4 w-4" />
                              Open Registration
                            </button>
                          )}

                          {currentStage === 'REGISTRATION_OPEN' && (
                            <button
                              onClick={async () => {
                                if (!verifyPermission('edit')) return;
                                const updated = {
                                  ...tournament,
                                  isRegistrationOpen: false,
                                  lifecycleState: 'REGISTRATION_CLOSED' as const
                                };
                                try {
                                  await onUpdateTournament(updated, { status: "REGISTRATION_CLOSED" as any });
                                  onSystemLog(`Organizer closed tournament registration.`);
                                  alert("Registration is now closed!");
                                } catch (err: any) {
                                  console.error("Failed to close tournament registration:", err);
                                  alert(err?.message || "Failed to close registration. Please try again.");
                                }
                              }}
                              className="w-full sm:w-auto px-5 py-2.5 bg-orange-700 hover:bg-orange-800 text-white text-xs font-black rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 shadow-lg shadow-orange-950/20"
                            >
                              <Lock className="h-4 w-4" />
                              Close Registration
                            </button>
                          )}

                          {currentStage === 'REGISTRATION_CLOSED' && (
                            tournament.checkInEnabled ? (
                              <button
                                onClick={() => {
                                  if (!verifyPermission('edit')) return;
                                  const updated = {
                                    ...tournament,
                                    isCheckInActive: true,
                                    lifecycleState: 'REGISTRATION_CLOSED' as const
                                  };
                                  onUpdateTournament(updated);
                                  onSystemLog(`Organizer opened check-in phase manually.`);
                                  alert("Check-in is now open!");
                                }}
                                className="w-full sm:w-auto px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-black rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 shadow-lg shadow-purple-950/20"
                              >
                                <Clock className="h-4 w-4" />
                                Open Check-In Window
                              </button>
                            ) : (
                              <button
                                onClick={handleStartTournament}
                                className="w-full sm:w-auto px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-black rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 shadow-lg shadow-purple-950/20"
                              >
                                <Plus className="h-4 w-4" />
                                Generate Bracket Tree
                              </button>
                            )
                          )}

                          {currentStage === 'CHECK_IN' && (
                            <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
                              <button
                                onClick={() => {
                                  if (!verifyPermission('edit')) return;
                                  const updated = {
                                    ...tournament,
                                    lastCheckInReminderAt: new Date().toISOString()
                                  };
                                  onUpdateTournament(updated);
                                  onSystemLog(`Organizer triggered check-in reminders.`);
                                  alert("Check-in reminder has been dispatched to all unchecked players!");
                                }}
                                className="w-full sm:w-auto px-5 py-2.5 bg-amber-700 hover:bg-amber-800 text-white text-xs font-black rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 shadow-lg shadow-amber-950/20"
                                id="btn-send-checkin-reminder"
                              >
                                <Bell className="h-4 w-4" />
                                Send Check-In Reminder
                              </button>
                              <button
                                onClick={handleCloseCheckIn}
                                className="w-full sm:w-auto px-5 py-2.5 bg-red-700 hover:bg-red-800 text-white text-xs font-black rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 shadow-lg shadow-red-950/20"
                              >
                                <CheckCircle className="h-4 w-4" />
                                Close & Finalize Check-In
                              </button>
                            </div>
                          )}

                          {currentStage === 'BRACKET_GENERATED' && (
                            <button
                              onClick={handleStartLiveTournament}
                              className="w-full sm:w-auto px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-950/20"
                            >
                              <Play className="h-4 w-4" />
                              Go Live Now
                            </button>
                          )}

                          {(currentStage === 'LIVE' || currentStage === 'PAUSED') && (() => {
                            const engine = TournamentEngineFactory.getEngine(tournament.format);
                            const canComplete = engine.isTournamentComplete(tournament);

                            if (canComplete) {
                              return (
                                <button
                                  onClick={() => {
                                    if (!verifyPermission('edit')) return;
                                    setConfirmModal({
                                      isOpen: true,
                                      title: "Finish & Complete Tournament?",
                                      description: "Are you sure you want to finish and close this tournament? This will establish final championship standings, lock the brackets permanently, and notify participants. This action is irreversible.",
                                      confirmText: "Finish Tournament",
                                      isDestructive: false,
                                      onConfirm: () => {
                                        const withStandings = generateFinalStandings(tournament);
                                        const updated = {
                                          ...withStandings,
                                          status: TournamentStatus.COMPLETED,
                                          lifecycleState: 'COMPLETED' as const,
                                          updatedAt: new Date().toISOString()
                                        };
                                        onUpdateTournament(updated);
                                        onSystemLog(`Tournament completed! Final standings archived.`);
                                        setConfirmModal(prev => ({ ...prev, isOpen: false }));
                                      }
                                    });
                                  }}
                                  className="w-full sm:w-auto px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 shadow-lg"
                                >
                                  <Trophy className="h-4 w-4" />
                                  Finish Tournament
                                </button>
                              );
                            }

                            return (
                              <button
                                onClick={() => setActiveTab('matches')}
                                className="w-full sm:w-auto px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-black rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 shadow-lg"
                              >
                                <ArrowRight className="h-4 w-4" />
                                Go to Scoring Sheet
                              </button>
                            );
                          })()}

                          {currentStage === 'COMPLETED' && (
                            <button
                              onClick={() => {
                                if (!verifyPermission('edit')) return;
                                setConfirmModal({
                                  isOpen: true,
                                  title: "Archive Tournament?",
                                  description: "Are you sure you want to archive this tournament? This will mark it as read-only and place it in the archives. You can still duplicate or restore it later.",
                                  confirmText: "Archive Tournament",
                                  isDestructive: true,
                                  onConfirm: () => {
                                    const updated = {
                                      ...tournament,
                                      isArchived: true,
                                      lifecycleState: 'ARCHIVED' as const,
                                      updatedAt: new Date().toISOString()
                                    };
                                    onUpdateTournament(updated);
                                    onSystemLog(`Organizer archived tournament "${name}".`);
                                    setConfirmModal(prev => ({ ...prev, isOpen: false }));
                                  }
                                });
                              }}
                              className="w-full sm:w-auto px-5 py-2.5 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 text-xs font-black rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5"
                            >
                              <Archive className="h-4 w-4" />
                              Archive Record
                            </button>
                          )}

                          {currentStage === 'ARCHIVED' && (
                            <span className="text-xs text-slate-500 font-mono italic bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-850">
                              Archived Locked
                            </span>
                          )}
                        </div>
                      </div>

                      {/* ADVANCED ADMIN SUB ACTIONS */}
                      <div className="flex gap-2.5 flex-wrap pt-2 border-t border-slate-900">
                        {currentStage === 'REGISTRATION_CLOSED' && (
                          <button
                            onClick={async () => {
                              if (!verifyPermission('edit')) return;
                              if (hasBrackets) {
                                alert("Cannot open registration: Bracket is already generated. Please reset the bracket first.");
                                return;
                              }
                              const updated = {
                                ...tournament,
                                isRegistrationOpen: true,
                                lifecycleState: 'REGISTRATION_OPEN' as const
                              };
                              try {
                                await onUpdateTournament(updated, { status: "REGISTRATION_OPEN" });
                                onSystemLog(`Organizer reopened tournament registration.`);
                                alert("Registration reopened!");
                              } catch (err: any) {
                                console.error("Failed to reopen tournament registration:", err);
                                alert(err?.message || "Failed to reopen registration. Please try again.");
                              }
                            }}
                            className="px-3 py-1.5 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-slate-100 text-[10px] font-bold rounded-lg transition"
                          >
                            Reopen Registration
                          </button>
                        )}
                        {currentStage === 'REGISTRATION_CLOSED' && tournament.status !== TournamentStatus.LIVE && remainingSlots > 0 && (
                          <button
                            id="btn-extend-registration"
                            onClick={() => {
                              if (!verifyPermission('edit')) return;
                              setExtendNewDate(tournament.registrationEndDate || "");
                              setExtendReason("");
                              setIsExtendModalOpen(true);
                            }}
                            className="px-3 py-1.5 bg-sky-950/20 border border-sky-900/40 hover:bg-sky-900/25 text-sky-400 hover:text-sky-100 text-[10px] font-bold rounded-lg transition"
                          >
                            Extend Registration
                          </button>
                        )}
                        {hasRounds && !anyMatchReported && (
                          <button
                            onClick={handleResetTournament}
                            className="px-3 py-1.5 bg-red-950/10 border border-red-950/35 hover:bg-red-950/25 text-red-400 text-[10px] font-bold rounded-lg transition"
                          >
                            Reset Bracket Tree
                          </button>
                        )}
                        {(currentStage === 'LIVE' || currentStage === 'PAUSED') && (
                          <button
                            onClick={() => {
                              if (!verifyPermission('edit')) return;
                              const updated = {
                                ...tournament,
                                isPaused: currentStage === 'LIVE',
                                lifecycleState: (currentStage === 'LIVE' ? 'PAUSED' : 'LIVE') as any
                              };
                              onUpdateTournament(updated);
                              onSystemLog(`Organizer ${currentStage === 'LIVE' ? 'paused' : 'resumed'} matches manually.`);
                              alert(`Tournament ${currentStage === 'LIVE' ? 'paused' : 'resumed'}!`);
                            }}
                            className="px-3 py-1.5 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-slate-100 text-[10px] font-bold rounded-lg transition flex items-center gap-1"
                          >
                            {currentStage === 'LIVE' ? <Pause className="w-3 h-3 text-yellow-400" /> : <Play className="w-3 h-3 text-emerald-400" />}
                            {currentStage === 'LIVE' ? 'Pause Matches' : 'Resume Matches'}
                          </button>
                        )}
                        <button
                          onClick={handleDuplicateTournament}
                          className="px-3 py-1.5 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-slate-100 text-[10px] font-bold rounded-lg transition flex items-center gap-1"
                        >
                          <Copy className="w-3 h-3" /> Duplicate
                        </button>
                        <button
                          onClick={handleExportParticipantList}
                          className="px-3 py-1.5 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-slate-100 text-[10px] font-mono rounded-lg transition flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" /> Export CSV
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* PLAYER OR SPECTATOR VIEW DASHBOARD */
                    <div className="space-y-2.5">
                      {myParticipant ? (
                        /* PLAYER FOCUS DASHBOARD */
                        <div className="bg-slate-950 border border-slate-800 px-4 py-3 sm:px-5 rounded-2xl space-y-3 shadow-lg">
                          <div className="flex items-center justify-between border-b border-slate-900 pb-2">
                            <div className="space-y-0.5">
                              <span className="text-[10px] font-mono font-bold text-emerald-400 uppercase tracking-widest block">COMPETITOR FOCUS CABIN</span>
                              <h4 className="text-sm font-black text-slate-100">My Personal Hub: {myParticipant.name}</h4>
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-950/40 text-emerald-400 border border-emerald-900/40 flex items-center gap-1">
                              <UserCheck className="w-3 h-3" /> Registered
                            </span>
                          </div>

                          {/* Quick Status Info Bar */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div className="bg-slate-900/40 border border-slate-900 px-3 py-2.5 rounded-xl flex items-center justify-between">
                              <span className="text-xs text-slate-400 font-sans">Enrollment Status:</span>
                              <span className={`text-xs font-bold ${myParticipant.registrationApproved ? 'text-emerald-400' : 'text-yellow-400'}`}>
                                {myParticipant.registrationApproved ? 'Approved & Checked' : 'Pending Verification'}
                              </span>
                            </div>

                            <div className="bg-slate-900/40 border border-slate-900 px-3 py-2.5 rounded-xl flex items-center justify-between">
                              <span className="text-xs text-slate-400 font-sans">Check-In Status:</span>
                              {myParticipant.checkedIn ? (
                                <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                                  <CheckCircle className="w-3.5 h-3.5" /> Checked In
                                </span>
                              ) : tournament.isCheckInActive ? (
                                <button
                                  onClick={() => handleSelfCheckIn(myParticipant.id)}
                                  className="px-3 py-1 bg-blue-700 hover:bg-blue-800 text-white text-[10px] font-extrabold uppercase rounded-lg transition"
                                >
                                  Check-In Now
                                </button>
                              ) : (
                                <span className="text-xs font-bold text-slate-500">Not Active</span>
                              )}
                            </div>
                          </div>

                          {/* MATCH CENTER CARDS */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {/* Upcoming match */}
                            <div className="p-3 bg-slate-900/20 border border-slate-850 rounded-xl space-y-2">
                              <span className="text-[10px] font-mono font-bold text-slate-500 uppercase tracking-widest block">UPCOMING MATCH</span>
                              {playerUpcomingMatch ? (() => {
                                const isPlayerA = playerUpcomingMatch.playerAId === myParticipant.id;
                                const oppId = isPlayerA ? playerUpcomingMatch.playerBId : playerUpcomingMatch.playerAId;
                                const opponent = tournament.participants.find(p => p.id === oppId);
                                return (
                                  <div className="space-y-1.5">
                                    <div className="text-xs text-slate-300 font-bold">
                                      VS <span className="text-blue-400">{opponent ? opponent.name : "TBD"}</span>
                                    </div>
                                    <p className="text-[10px] text-slate-500 font-mono">Round: {playerUpcomingMatch.roundName}</p>
                                    <button
                                      onClick={() => onMatchClick(playerUpcomingMatch)}
                                      className="w-full text-center py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-white text-[10px] font-bold rounded-lg border border-slate-800 transition"
                                    >
                                      View Match Details
                                    </button>
                                  </div>
                                );
                              })() : (
                                <p className="text-xs text-slate-500 italic">No scheduled active matches pending.</p>
                              )}
                            </div>

                            {/* Last Match */}
                            <div className="p-3 bg-slate-900/20 border border-slate-850 rounded-xl space-y-2">
                              <span className="text-[10px] font-mono font-bold text-slate-500 uppercase tracking-widest block">PREVIOUS OUTCOME</span>
                              {playerLastMatch ? (() => {
                                const isPlayerA = playerLastMatch.playerAId === myParticipant.id;
                                const oppId = isPlayerA ? playerLastMatch.playerBId : playerLastMatch.playerAId;
                                const opponent = tournament.participants.find(p => p.id === oppId);
                                const isWinner = playerLastMatch.winnerId === myParticipant.id;
                                const myScore = isPlayerA ? playerLastMatch.scoreA : playerLastMatch.scoreB;
                                const oppScore = isPlayerA ? playerLastMatch.scoreB : playerLastMatch.scoreA;
                                return (
                                  <div className="space-y-1 text-xs">
                                    <div className="flex justify-between font-bold">
                                      <span className={isWinner ? "text-emerald-400" : "text-red-400"}>
                                        {isWinner ? "Victory" : "Defeat"}
                                      </span>
                                      <span className="text-slate-400 font-mono tabular-nums">
                                        {myScore} - {oppScore}
                                      </span>
                                    </div>
                                    <p className="text-[10px] text-slate-400 mt-0.5">vs {opponent ? opponent.name : "Unknown player"}</p>
                                    <p className="text-[9px] text-slate-500 font-mono">Finished: {playerLastMatch.roundName}</p>
                                  </div>
                                );
                              })() : (
                                <p className="text-xs text-slate-500 italic">No matches played yet in this bracket.</p>
                              )}
                            </div>
                          </div>
                        </div>
                      ) : (
                        /* SPECTATOR COMPANION WELCOME CARD */
                        <div className="bg-slate-950 border border-slate-800 px-4 py-3 sm:px-5 rounded-2xl space-y-2 text-left shadow-lg">
                          <span className="text-[10px] font-mono font-bold text-blue-400 uppercase tracking-widest block">SPECTATOR COMPANION</span>
                          <h4 className="text-sm font-black text-slate-100">Welcome to {name}!</h4>
                          <p className="text-xs text-slate-400 leading-snug font-sans">
                            You are currently tracking this tournament as an observer. Use the tabs above to explore real-time matchups, progress brackets, and look up leaderboards. Stay tuned for live matches!
                          </p>
                          <div className="flex gap-2.5 pt-1">
                            <button
                              onClick={() => setActiveTab('brackets')}
                              className="px-3.5 py-1.5 bg-slate-900 border border-slate-850 hover:bg-slate-800 text-slate-300 text-xs font-bold rounded-xl transition"
                            >
                              Explore Brackets
                            </button>
                            <button
                              onClick={() => setActiveTab('standings')}
                              className="px-3.5 py-1.5 bg-slate-900 border border-slate-850 hover:bg-slate-800 text-slate-300 text-xs font-bold rounded-xl transition"
                            >
                              View Standings
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* TOURNAMENT SUMMARY STATS DETAILS */}
                  <div className="bg-slate-950 border border-slate-800 px-4 py-3 sm:px-5 rounded-2xl space-y-2 shadow-sm">
                    <h4 className="text-xs font-bold font-mono text-slate-400 uppercase tracking-wider border-b border-slate-900 pb-1.5">
                      Tournament Summary / Specifications
                    </h4>
                    
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-semibold">
                      <div className="px-2.5 py-1.5 bg-slate-900/30 border border-slate-900 rounded-xl">
                        <span className="text-[10px] font-mono text-slate-500 block uppercase font-bold leading-tight">Game Title</span>
                        <p className="text-slate-200 mt-0.5 truncate leading-tight">{game || "Generic Game"}</p>
                      </div>
                      <div className="px-2.5 py-1.5 bg-slate-900/30 border border-slate-900 rounded-xl">
                        <span className="text-[10px] font-mono text-slate-500 block uppercase font-bold leading-tight">Bracket Style</span>
                        <p className="text-slate-200 mt-0.5 truncate leading-tight">{format}</p>
                      </div>
                      <div className="px-2.5 py-1.5 bg-slate-900/30 border border-slate-900 rounded-xl">
                        <span className="text-[10px] font-mono text-slate-500 block uppercase font-bold leading-tight">Match Series</span>
                        <p className="text-slate-200 mt-0.5 truncate leading-tight">{defaultMatchFormat || "Best of 1"}</p>
                      </div>
                      <div className="px-2.5 py-1.5 bg-slate-900/30 border border-slate-900 rounded-xl">
                        <span className="text-[10px] font-mono text-slate-500 block uppercase font-bold leading-tight">Current Round</span>
                        <p className="text-slate-200 mt-0.5 truncate leading-tight">{currentRoundText}</p>
                      </div>
                      <div className="px-2.5 py-1.5 bg-slate-900/30 border border-slate-900 rounded-xl">
                        <span className="text-[10px] font-mono text-slate-500 block uppercase font-bold leading-tight">Arena Venue</span>
                        <p className="text-blue-400 mt-0.5 truncate font-mono leading-tight">Online / Remote Server</p>
                      </div>
                      <div className="px-2.5 py-1.5 bg-slate-900/30 border border-slate-900 rounded-xl">
                        <span className="text-[10px] font-mono text-slate-500 block uppercase font-bold leading-tight">Operational Logs</span>
                        <p className="text-slate-200 mt-0.5 truncate tabular-nums leading-tight">{systemLogs.length} Events Logged</p>
                      </div>
                      <div className="px-2.5 py-1.5 bg-slate-900/30 border border-slate-900 rounded-xl">
                        <span className="text-[10px] font-mono text-slate-500 block uppercase font-bold leading-tight">Registered Count</span>
                        <p className="text-slate-200 mt-0.5 truncate tabular-nums leading-tight">{registeredCount} {tournament.type === 'Team' ? 'Teams' : 'Players'} Registered</p>
                      </div>
                      <div className="px-2.5 py-1.5 bg-slate-900/30 border border-slate-900 rounded-xl">
                        <span className="text-[10px] font-mono text-slate-500 block uppercase font-bold leading-tight">Organizer Account</span>
                        <p className="text-slate-200 mt-0.5 truncate leading-tight">{organizerName || "Administrator"}</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* RIGHT TELEMETRY & LIVE TIMELINE COLUMN */}
                <div className="lg:col-span-5 xl:col-span-4 space-y-2.5">
                  
                  {/* SIDE-BY-SIDE METRIC CARDS */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    
                    {/* Registered count */}
                    <div className="bg-slate-950 border border-slate-800 px-3.5 py-3 rounded-2xl flex flex-col justify-between space-y-1.5 text-left">
                      <span className="text-[10px] font-mono text-slate-500 uppercase font-bold tracking-wider">Registered Slots</span>
                      <div className="flex justify-between items-baseline gap-2">
                        <span className="text-xl font-black text-slate-100 tabular-nums leading-none">{registeredCount} / {capacity || "∞"}</span>
                        <span className="text-[11px] font-mono text-blue-400 font-bold tabular-nums whitespace-nowrap">{regProgress}% Filled</span>
                      </div>
                      <div className="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden">
                        <div className="bg-blue-600 h-1.5 rounded-full transition-all duration-300" style={{ width: `${Math.min(100, regProgress)}%` }} />
                      </div>
                    </div>

                    {/* Match Progression */}
                    <div className="bg-slate-950 border border-slate-800 px-3.5 py-3 rounded-2xl flex flex-col justify-between space-y-1.5 text-left">
                      <span className="text-[10px] font-mono text-slate-500 uppercase font-bold tracking-wider">Match Progression</span>
                      <div className="flex justify-between items-baseline gap-2">
                        <span className="text-xl font-black text-slate-100 tabular-nums leading-none">{completedMatches} / {totalMatches}</span>
                        <span className="text-[11px] font-mono text-blue-400 font-bold tabular-nums whitespace-nowrap">{progressPercent}% Done</span>
                      </div>
                      <div className="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden">
                        <div className="bg-blue-600 h-1.5 rounded-full transition-all duration-300" style={{ width: `${progressPercent}%` }} />
                      </div>
                    </div>

                    {/* Check-In count */}
                    {tournament.checkInEnabled && (
                      <div className="sm:col-span-2 bg-slate-950 border border-slate-800 px-3.5 py-2.5 rounded-2xl flex flex-col justify-between space-y-1.5 text-left">
                        <div className="flex justify-between items-baseline gap-2">
                          <span className="text-[10px] font-mono text-slate-500 uppercase font-bold tracking-wider">Competitor Check-In</span>
                          <div className="flex items-baseline gap-2">
                            <span className="text-base font-black text-slate-100 tabular-nums leading-none">{checkedInCount} / {approvedCount}</span>
                            <span className="text-[11px] font-mono text-emerald-400 font-bold tabular-nums">{checkInProgress}% Checked</span>
                          </div>
                        </div>
                        <div className="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden">
                          <div className="bg-emerald-600 h-1.5 rounded-full transition-all duration-300" style={{ width: `${Math.min(100, checkInProgress)}%` }} />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* CURATED RECENT CHRONOLOGICAL TIMELINE */}
                  <div className="bg-slate-950 border border-slate-800 px-4 py-3 sm:px-5 rounded-2xl space-y-2 text-left shadow-sm">
                    <h4 className="text-xs font-bold font-mono text-slate-300 uppercase tracking-widest flex items-center gap-2 border-b border-slate-900 pb-1.5">
                      <Layers className="h-3.5 w-3.5 text-blue-400" />
                      Live Event Timeline
                    </h4>

                    {curatedActivity.length > 0 ? (
                      <div className="relative border-l border-slate-900 pl-4 ml-1.5 space-y-2 py-0.5">
                        {curatedActivity.map((evt) => (
                          <div key={evt.id} className="relative space-y-0.5">
                            {/* Bullet */}
                            <div className={`absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full border border-slate-950 ${
                              evt.type === 'match' ? 'bg-amber-500' :
                              evt.type === 'player' ? 'bg-emerald-500' :
                              evt.type === 'milestone' ? 'bg-blue-500' : 'bg-slate-600'
                            }`} />
                            
                            <div className="flex justify-between items-baseline gap-2">
                              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                {evt.type === 'match' ? 'Match Update' :
                                 evt.type === 'player' ? 'Player Entry' :
                                 evt.type === 'milestone' ? 'Milestone' : 'System Event'}
                              </span>
                              {evt.time && <span className="text-[9px] text-slate-500 font-mono tabular-nums">{evt.time}</span>}
                            </div>
                            <p className="text-xs text-slate-300 font-medium leading-snug">{evt.text}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-2.5 text-center text-xs text-slate-500 italic">
                        No activity recorded yet for this session.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* REGISTRATION TAB */}
        {activeTab === 'registration' && (
          <div className="space-y-6 max-w-4xl mx-auto animate-fadeIn" id="registration-tab-content">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Roster & Slot Status Card */}
              <div className="md:col-span-1 border border-slate-800 bg-slate-950/45 p-5 rounded-2xl space-y-4 text-left">
                <h4 className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400">
                  Roster Capacity
                </h4>

                {/* Elegant Progress bar */}
                {(() => {
                  const { approvedRegistrations: approvedCount, capacity: limit } = getTournamentMetrics(tournament);
                  const percent = Math.min(100, limit > 0 ? (approvedCount / limit) * 100 : 0);
                  return (
                    <div className="space-y-2">
                      <div className="flex justify-between items-end">
                        <span className="text-2xl font-bold font-mono text-slate-100">{approvedCount}</span>
                        <span className="text-xs font-mono text-slate-500">/ {limit} Approved Slots</span>
                      </div>
                      <div className="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden">
                        <div 
                          className="bg-blue-600 h-1.5 rounded-full transition-all duration-500" 
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                  );
                })()}

                {/* Info List */}
                <div className="space-y-3 pt-3 border-t border-slate-900/50 text-xs text-slate-400">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Type:</span>
                    <span className="font-mono text-slate-300 capitalize">{tournament.registrationType || "Public"}</span>
                  </div>
                  {tournament.registrationType === 'private' && (
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Invite Code:</span>
                      <span className="font-mono px-1.5 py-0.5 bg-slate-900 border border-slate-800 rounded text-slate-200 uppercase font-bold text-[11px]">
                        {tournament.inviteCode || "N/A"}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500">Dates:</span>
                    <span className="font-mono text-slate-300">
                      {tournament.registrationStartDate || "Anytime"} to {tournament.registrationEndDate || "Anytime"}
                    </span>
                  </div>
                </div>

                {/* QR Code and Invitation Links */}
                <div className="pt-4 border-t border-slate-900/50 space-y-3">
                  <h5 className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-500">
                    Registration QR & Invitation
                  </h5>
                  {qrCodeUrl ? (
                    <div className="flex flex-col items-center bg-white p-3 rounded-xl max-w-[150px] mx-auto border border-slate-200">
                      <img src={qrCodeUrl} alt="Invite QR" className="w-full h-auto" referrerPolicy="no-referrer" />
                      <span className="text-[8px] font-mono text-slate-600 font-bold mt-1">SCAN TO REGISTER</span>
                    </div>
                  ) : (
                    <div className="h-28 bg-slate-900 rounded-xl flex items-center justify-center border border-dashed border-slate-800">
                      <span className="text-[10px] font-mono text-slate-500">Loading QR Code...</span>
                    </div>
                  )}

                  <button
                    onClick={() => {
                      const slug = tournament.slug || tournament.id;
                      const link = window.location.origin + "/tournaments/" + slug + (tournament.inviteCode ? "?inviteCode=" + tournament.inviteCode : "");
                      navigator.clipboard.writeText(link);
                      alert("Canonical Shareable Link copied to clipboard!");
                    }}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-850 border border-slate-800 hover:border-slate-700 text-slate-300 font-bold text-[10px] rounded-xl transition"
                    id="copy-invite-link-btn"
                  >
                    <Share2 className="w-3.5 h-3.5 text-blue-400" />
                    Copy Invite Link
                  </button>
                </div>
              </div>

              {/* Player Self Registration Card & Organizer Manager Grid */}
              <div className="md:col-span-2 space-y-6 text-left">
                {/* 1. Player Registration Console */}
                <div className="border border-slate-800 bg-slate-950/45 p-5 rounded-2xl space-y-4">
                  <h4 className="text-[10px] font-mono tracking-wider font-bold uppercase text-blue-400">
                    Your Registration Status
                  </h4>

                  {currentUser ? (
                    (() => {
                      if (isResolvingRegStatus) {
                        return (
                          <div className="space-y-3 p-4 bg-slate-900/60 rounded-xl border border-slate-850" id="skeleton-reg-console">
                            <div className="h-4 w-32 bg-slate-800 animate-pulse rounded" />
                            <div className="h-9 w-full bg-slate-800 animate-pulse rounded-lg" />
                          </div>
                        );
                      }

                      if (registrationLookupError) {
                        return (
                          <div className="space-y-3 p-4 bg-slate-900/60 rounded-xl border border-amber-900/40 text-center" id="error-reg-console">
                            <p className="text-xs text-amber-400 font-medium">{registrationLookupError}</p>
                            <button
                              onClick={() => {
                                setRegistrationLookupError(null);
                                setRegistrationStatusLoading(true);
                                setRegistrationStatusResolved(false);
                                setRegLookupTrigger(prev => prev + 1);
                              }}
                              className="px-3.5 py-1.5 rounded-xl border border-amber-800/60 bg-amber-950/30 hover:bg-amber-950/50 text-amber-400 text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer"
                              id="btn-retry-reg-check-console"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Retry Check
                            </button>
                          </div>
                        );
                      }

                      const myReg = participants.find(p => matchParticipantToUser(p, currentUser, teams));
                      const myRegisteredTeam = tournament.type === 'Team' 
                        ? participants.find(p => p.captainId === currentUser.id || p.players?.some(pl => pl.id === currentUser.id || (pl as any).userId === currentUser.id))
                        : null;

                      let activeReg = myReg || myRegisteredTeam;
                      if (!activeReg && (isUserApproved || isUserPending || isUserWaitlisted)) {
                        activeReg = {
                          id: authoritativeRegId || currentUser.id,
                          userId: currentUser.id,
                          registrationId: authoritativeRegId || undefined,
                          name: currentUser.name || "You",
                          displayName: currentUser.name || "You",
                          registrationApproved: isUserApproved,
                          registrationStatus: (isUserApproved ? 'Approved' : isUserWaitlisted ? 'Waitlisted' : 'Pending') as any,
                          email: currentUser.email,
                        };
                      }

                      if (activeReg) {
                        return (
                          <div className="space-y-4">
                            <div className="flex flex-wrap items-center justify-between p-4 bg-slate-900/60 rounded-xl border border-slate-850 gap-4">
                              <div className="space-y-1">
                                <p className="text-xs text-slate-400 font-medium">
                                  Registered as: <span className="text-slate-100 font-bold">{activeReg.name}</span>
                                </p>
                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] font-mono text-slate-500 uppercase font-semibold">Status:</span>
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono uppercase ${
                                    activeReg.registrationStatus === 'Approved' ? 'bg-emerald-950 border border-emerald-800 text-emerald-400' :
                                    activeReg.registrationStatus === 'Rejected' ? 'bg-red-950 border border-red-800 text-red-400' :
                                    'bg-slate-900 border border-slate-700 text-slate-400'
                                  }`}>
                                    {activeReg.registrationStatus || (activeReg.registrationApproved ? 'Approved' : 'Pending')}
                                  </span>
                                </div>
                                {tournament.type === 'Team' && (
                                  <p className="text-[10px] font-mono text-slate-500">
                                    Team Size: {activeReg.players?.length || 0} players (Min Roster Required: {tournament.minTeamSize || 3})
                                  </p>
                                )}
                              </div>

                              <button
                                onClick={() => {
                                  if (tournament.type === 'Team') {
                                    handleTeamSelfLeave(activeReg.id);
                                  } else {
                                    handlePlayerSelfLeave();
                                  }
                                }}
                                disabled={isSubmittingRegistration}
                                className="px-3.5 py-2 bg-red-950/40 hover:bg-red-950/80 border border-red-900/50 text-red-400 text-[10px] font-bold rounded-xl transition disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                                id="self-withdraw-reg-btn"
                              >
                                {isSubmittingRegistration ? "Withdrawing..." : "Withdraw Roster Request"}
                              </button>
                            </div>

                            {/* TEAM TOURNEY ONLY: Captain Invite Teammates Section */}
                            {tournament.type === 'Team' && activeReg.captainId === currentUser.id && (
                              <div className="space-y-3 p-4 bg-slate-900/30 rounded-xl border border-slate-850">
                                <h5 className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400">
                                  🛡️ Invite Teammates (Captain controls)
                                </h5>
                                <p className="text-[10px] text-slate-500">
                                  Your roster needs at least <strong className="text-slate-300">{tournament.minTeamSize || 3}</strong> players to be marked eligible. Current size: {activeReg.players?.length || 0}.
                                </p>

                                <div className="flex gap-2">
                                  <select
                                    value={selectedTeammateId}
                                    onChange={(e) => setSelectedTeammateId(e.target.value)}
                                    className="flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-300 outline-none focus:border-blue-600 transition"
                                    id="captain-teammate-select"
                                  >
                                    <option value="">Select teammate to add...</option>
                                    {users
                                      .filter(u => u.id !== currentUser.id && !activeReg.players?.some(p => p.id === u.id))
                                      .map(u => (
                                        <option key={u.id} value={u.id}>{u.name} ({u.role || "Player"})</option>
                                      ))}
                                  </select>
                                  <button
                                    onClick={() => handleInviteTeammate(activeReg.id, selectedTeammateId)}
                                    disabled={!selectedTeammateId}
                                    className="px-4 bg-blue-700 hover:bg-blue-800 disabled:bg-slate-850 disabled:text-slate-400 text-xs font-bold text-white rounded-xl transition"
                                    id="captain-invite-teammate-btn"
                                  >
                                    Add Player
                                  </button>
                                </div>

                                <div className="space-y-1.5 pt-2">
                                  <span className="text-[9px] font-mono text-slate-500 uppercase block">Current Roster List:</span>
                                  <div className="flex flex-wrap gap-1.5">
                                    {(activeReg.players || []).map((pl: any) => (
                                      <span key={pl.id} className="text-[10px] bg-slate-900 border border-slate-800 text-slate-300 px-2.5 py-1 rounded-full font-mono">
                                        {pl.name} {pl.id === activeReg.captainId ? "👑" : ""}
                                      </span>
                                    ))}
                                  </div>
                                </div>

                                {/* Eligibility Warning */}
                                {!activeReg.isEligible && (
                                  <div className="flex items-center gap-1.5 p-2 bg-amber-950/20 border border-amber-900/55 rounded-lg text-[10px] text-amber-400">
                                    <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                                    <span>Team roster is under minimum size! You will not be allowed to check-in or start until you have added at least {tournament.minTeamSize || 3} players.</span>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      }

                      // Not Registered Yet
                      if (!tournament.isRegistrationOpen) {
                        return (
                          <div className="p-4 bg-slate-900/50 rounded-xl border border-slate-850 text-center">
                            <span className="text-xs text-slate-500 font-mono">Registration is currently closed for this tournament.</span>
                          </div>
                        );
                      }

                      return (
                        <div className="space-y-4">
                          <p className="text-xs text-slate-400">
                            You are not registered. Click below to sign up!
                          </p>

                          {tournament.registrationType === 'private' && (
                            <div className="space-y-2 p-4 bg-slate-900/30 rounded-xl border border-slate-850">
                              <label className="text-[10px] font-mono uppercase text-slate-400 block">
                                Enter Private Invite Code
                              </label>
                              <input
                                type="text"
                                value={inputInviteCode}
                                onChange={(e) => setInputInviteCode(e.target.value.toUpperCase())}
                                placeholder="INVITE CODE"
                                className="w-full font-mono uppercase tracking-widest text-center text-xs px-3 py-2 rounded-xl border border-slate-800 bg-slate-950 text-slate-100 outline-none focus:border-blue-600 transition"
                                id="player-enter-invite-code"
                              />
                            </div>
                          )}

                          {tournament.type === 'Team' ? (
                            <div className="space-y-3 p-4 bg-slate-900/30 rounded-xl border border-slate-850">
                              <span className="text-[10px] font-mono uppercase text-slate-400 block">Select Your Registered Team</span>
                              <div className="flex flex-col sm:flex-row gap-2">
                                <select
                                  id="player-team-select-join"
                                  className="flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-xs text-slate-300 outline-none focus:border-blue-600 transition"
                                >
                                  <option value="">Choose one of your teams...</option>
                                  {teams
                                    .filter(t => t.captainId === currentUser.id)
                                    .map(t => (
                                      <option key={t.id} value={t.id}>{t.teamName}</option>
                                    ))}
                                </select>
                                <button
                                  onClick={() => {
                                    const selectEl = document.getElementById("player-team-select-join") as HTMLSelectElement;
                                    if (selectEl && selectEl.value) {
                                      handleTeamSelfJoin(selectEl.value);
                                    } else {
                                      alert("Please select a team to register!");
                                    }
                                  }}
                                  disabled={isSubmittingRegistration}
                                  className="px-4 py-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 disabled:cursor-not-allowed text-xs font-bold text-white rounded-xl transition"
                                >
                                  {isSubmittingRegistration ? "Registering..." : "Register My Team"}
                                </button>
                              </div>
                              <p className="text-[10px] text-slate-500 font-mono">
                                Note: Only captains can register teams. Private tournaments require entering the Invite Code above.
                              </p>
                            </div>
                          ) : (
                            <button
                              onClick={() => handlePlayerSelfJoin()}
                              disabled={isSubmittingRegistration}
                              className="w-full py-3 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 disabled:cursor-not-allowed text-xs font-bold text-white rounded-xl transition shadow-lg shadow-blue-900/10 flex items-center justify-center gap-2"
                              id="self-register-btn"
                            >
                              {isSubmittingRegistration ? "Submitting Registration..." : "Register for Tournament (Individual)"}
                            </button>
                          )}

                          {/* Quick simulate visit invite link */}
                          {tournament.registrationType === 'private' && (
                            <button
                              onClick={() => {
                                handlePlayerSelfJoin(tournament.inviteCode);
                              }}
                              disabled={isSubmittingRegistration}
                              className="w-full py-2 border border-dashed border-slate-850 bg-slate-900/20 hover:bg-slate-900/60 disabled:opacity-60 disabled:cursor-not-allowed text-slate-400 hover:text-slate-300 text-[10px] font-mono rounded-xl transition"
                              id="simulate-invite-link-btn"
                            >
                              {isSubmittingRegistration ? "Submitting..." : "⚡ Simulate Visiting Invite Code Link (Auto-register with SECRET)"}
                            </button>
                          )}
                        </div>
                      );
                    })()
                  ) : (
                    <p className="text-xs text-slate-500 font-mono">Please log in to view or manage your registration status.</p>
                  )}
                </div>

                {/* 2. ORGANIZER MANAGEMENT PANEL */}
                {isOrganizer && (
                  <div className="border border-slate-800 bg-slate-950/45 p-5 rounded-2xl space-y-4">
                    <div className="flex justify-between items-center pb-2 border-b border-slate-900">
                      <h4 className="text-[10px] font-mono tracking-wider font-bold uppercase text-amber-400">
                        🛡️ Organizer Dashboard (Registration Management)
                      </h4>
                      <button
                        onClick={handleExportParticipantList}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-slate-300 text-[10px] font-bold rounded-lg transition"
                        id="org-export-participants-btn"
                      >
                        <Download className="w-3.5 h-3.5 text-blue-400" />
                        Export List
                      </button>
                    </div>

                    {/* Pending Registrations list */}
                    <div className="space-y-3">
                      <h5 className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400">
                        Pending Approvals ({participants.filter(p => p.registrationStatus === 'Pending' || (!p.registrationApproved && p.registrationStatus !== 'Rejected')).length})
                      </h5>

                      {participants.filter(p => p.registrationStatus === 'Pending' || (!p.registrationApproved && p.registrationStatus !== 'Rejected')).length === 0 ? (
                        <p className="text-[11px] text-slate-500 font-mono">No pending registrations requiring approval.</p>
                      ) : (
                        <div className="space-y-2">
                          {participants
                            .filter(p => p.registrationStatus === 'Pending' || (!p.registrationApproved && p.registrationStatus !== 'Rejected'))
                            .map((p) => (
                              <div key={p.id} className="flex justify-between items-center p-3 bg-slate-900 border border-slate-850 rounded-xl">
                                <div className="space-y-0.5">
                                  <span className="text-xs font-bold text-slate-100 block">{p.name}</span>
                                  <span className="text-[9px] text-slate-500 font-mono block">{p.email}</span>
                                </div>
                                <div className="flex gap-1.5">
                                  <button
                                    onClick={() => handleApproveParticipant(p.id)}
                                    className="p-1.5 bg-emerald-950/50 hover:bg-emerald-950/85 border border-emerald-900/50 text-emerald-400 rounded-lg transition"
                                    title="Approve registration"
                                  >
                                    <UserCheck className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => handleRejectParticipant(p.id)}
                                    className="p-1.5 bg-red-950/50 hover:bg-red-950/85 border border-red-900/50 text-red-400 rounded-lg transition"
                                    title="Reject registration"
                                  >
                                    <UserX className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>

                    {/* Approved Competitors list */}
                    <div className="space-y-3 pt-2">
                      <h5 className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400">
                        Approved Competitors ({participants.filter(p => p.registrationApproved).length})
                      </h5>

                      {participants.filter(p => p.registrationApproved).length === 0 ? (
                        <p className="text-[11px] text-slate-500 font-mono">No approved competitors registered yet.</p>
                      ) : (
                        <div className="space-y-2">
                          {participants
                            .filter(p => p.registrationApproved)
                            .map((p) => (
                              <div key={p.id} className="flex justify-between items-center p-2.5 bg-slate-900/40 border border-slate-900 rounded-xl">
                                <div className="space-y-0.5">
                                  <span className="text-xs font-bold text-slate-200 block">{p.name}</span>
                                  <span className="text-[9px] text-slate-500 font-mono block">Seed #{p.seed || "N/A"}</span>
                                </div>
                                <button
                                  onClick={() => handleRemoveParticipant(p.id)}
                                  className="p-1 text-slate-500 hover:text-red-400 hover:bg-red-950/25 border border-transparent hover:border-red-900/30 rounded-lg transition"
                                  title="Remove from tournament"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* CHECK-IN TAB */}
        {activeTab === 'checkin' && (
          <div className="space-y-6 max-w-4xl mx-auto animate-fadeIn" id="checkin-tab-content">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
              {/* Check-In Dashboard Status Card */}
              <div className="md:col-span-1 border border-slate-800 bg-slate-950/45 p-5 rounded-2xl space-y-4">
                <h4 className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400">
                  Check-In Window
                </h4>

                {/* Checked in stats */}
                {(() => {
                  const { checkedInCount, approvedRegistrations: totalApproved, checkInProgress: percent } = getTournamentMetrics(tournament);
                  return (
                    <div className="space-y-2">
                      <div className="flex justify-between items-end">
                        <span className="text-2xl font-bold font-mono text-slate-100">{checkedInCount}</span>
                        <span className="text-xs font-mono text-slate-500">/ {totalApproved} Checked In</span>
                      </div>
                      <div className="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden">
                        <div 
                          className="bg-emerald-500 h-1.5 rounded-full transition-all duration-500" 
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                  );
                })()}

                {/* Status indicator */}
                <div className="flex items-center gap-2 p-3 bg-slate-900 border border-slate-850 rounded-xl">
                  <div className={`w-2.5 h-2.5 rounded-full ${tournament.isCheckInActive !== false ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`} />
                  <div className="space-y-0.5">
                    <span className="text-[10px] font-mono text-slate-500 uppercase font-bold block">Status</span>
                    <span className="text-xs font-bold text-slate-200">
                      {tournament.isCheckInActive !== false ? "Check-in Open & Active" : "Check-in Closed"}
                    </span>
                  </div>
                </div>

                {/* Checkin settings and deadlines */}
                <div className="space-y-2 text-xs text-slate-400 border-t border-slate-900/50 pt-3">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Deadline:</span>
                    <span className="font-mono text-slate-300">{tournament.checkInDeadline || "N/A"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Remove Unchecked:</span>
                    <span className="font-mono text-slate-300">{tournament.removeUncheckedOnCheckInClose ? "Yes" : "No"}</span>
                  </div>
                </div>

                {/* Organizer Checkin Controls */}
                {isOrganizer && (
                  <div className="pt-4 border-t border-slate-900/50 space-y-3">
                    <h5 className="text-[10px] font-mono tracking-wider font-bold uppercase text-amber-400 block">
                      🛡️ Organizer Direct Controls
                    </h5>

                    {tournament.isCheckInActive !== false ? (
                      <button
                        onClick={handleCloseCheckIn}
                        className="w-full flex items-center justify-center gap-2 px-3 py-2.5 bg-red-950/30 hover:bg-red-950/80 border border-red-900 text-red-400 font-bold text-[11px] rounded-xl transition"
                        id="org-close-checkin-btn"
                      >
                        <UserX className="w-4 h-4 text-red-400" />
                        Close Check-In & Execute Actions
                      </button>
                    ) : (
                      <button
                        onClick={() => handleToggleCheckInActive(true)}
                        className="w-full flex items-center justify-center gap-2 px-3 py-2.5 bg-emerald-950/30 hover:bg-emerald-950/80 border border-emerald-900 text-emerald-400 font-bold text-[11px] rounded-xl transition"
                        id="org-open-checkin-btn"
                      >
                        <UserCheck className="w-4 h-4 text-emerald-400" />
                        Manually Re-Open Check-In
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Player Check-In Console & Overrides List */}
              <div className="md:col-span-2 space-y-6">
                {/* 1. Competitor Personal Checkin Panel */}
                <div className="border border-slate-800 bg-slate-950/45 p-5 rounded-2xl space-y-4">
                  <h4 className="text-[10px] font-mono tracking-wider font-bold uppercase text-blue-400">
                    Your Competitor Check-In Console
                  </h4>

                  {currentUser ? (
                    (() => {
                      const approvedList = participants.filter(p => p.registrationApproved);
                      const myPart = approvedList.find(p => matchParticipantToUser(p, currentUser, teams));

                      if (!myPart) {
                        return (
                          <div className="p-4 bg-slate-900/50 rounded-xl border border-slate-850 text-center">
                            <span className="text-xs text-slate-500 font-mono">You must be an Approved competitor in this tournament to check-in.</span>
                          </div>
                        );
                      }

                      if (tournament.isCheckInActive === false) {
                        return (
                          <div className="p-4 bg-slate-900/50 rounded-xl border border-slate-850 text-center space-y-2">
                            <span className="text-xs text-slate-500 font-mono block">Check-in phase is closed.</span>
                            {myPart.checkedIn ? (
                              <span className="text-[11px] font-bold text-emerald-400 font-mono uppercase">Checked In successfully before closing</span>
                            ) : (
                              <span className="text-[11px] font-bold text-red-400 font-mono uppercase">Missed check-in (Status: Checked Out)</span>
                            )}
                          </div>
                        );
                      }

                      if (myPart.checkedIn) {
                        return (
                          <div className="flex flex-col items-center justify-center p-6 bg-emerald-950/20 border border-emerald-900/40 rounded-xl text-center space-y-2 shadow-lg shadow-emerald-900/5">
                            <CheckCircle className="w-8 h-8 text-emerald-400" />
                            <h5 className="text-sm font-bold text-slate-100">Checked In Successfully!</h5>
                            <p className="text-[10px] text-slate-400 font-mono">Timestamp: {new Date(myPart.checkedInAt || "").toLocaleString()}</p>
                            <p className="text-[10px] text-slate-500">You are ready to play. Matches will be generated once check-in closes.</p>
                          </div>
                        );
                      }

                      // Eligible Roster Checks for Team
                      if (tournament.type === 'Team' && !myPart.isEligible) {
                        return (
                          <div className="p-4 bg-slate-900/50 border border-amber-900/50 rounded-xl text-center space-y-1">
                            <AlertTriangle className="w-6 h-6 text-amber-400 mx-auto" />
                            <p className="text-xs text-slate-400 font-medium">Cannot Check-In: Team roster is under minimum required size ({tournament.minTeamSize || 3}).</p>
                            <p className="text-[10px] text-slate-500 font-mono">Invite more teammates in the Registration tab first.</p>
                          </div>
                        );
                      }

                      return (
                        <div className="space-y-4">
                          <p className="text-xs text-slate-400">
                            Check-in is open! Please click below to confirm your presence and participate in the tournament bracket:
                          </p>
                          <button
                            onClick={() => handleSelfCheckIn(myPart.id)}
                            className="w-full py-4 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold font-mono tracking-wide rounded-xl transition shadow-lg shadow-emerald-900/10 uppercase"
                            id="self-checkin-btn"
                          >
                            ✔️ Confirm Presence & Check-In
                          </button>
                        </div>
                      );
                    })()
                  ) : (
                    <p className="text-xs text-slate-500 font-mono">Please log in to check-in.</p>
                  )}
                </div>

                {/* 2. FORCE OVERRIDES COMPETITOR GRID */}
                <div className="border border-slate-800 bg-slate-950/45 p-5 rounded-2xl space-y-4">
                  <h4 className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400">
                    Approved Competitor Attendance List
                  </h4>

                  {participants.filter(p => p.registrationApproved).length === 0 ? (
                    <p className="text-xs text-slate-500 font-mono text-center py-4">No approved competitors registered in this tournament.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {participants
                        .filter(p => p.registrationApproved)
                        .map((p) => (
                          <div key={p.id} className="flex justify-between items-center p-3 bg-slate-900 border border-slate-850 rounded-xl">
                            <div className="space-y-0.5">
                              <span className="text-xs font-bold text-slate-100 block">{p.name}</span>
                              <span className={`text-[9px] font-mono block ${p.checkedIn ? 'text-emerald-400' : 'text-slate-500'}`}>
                                {p.checkedIn ? `Checked In (${new Date(p.checkedInAt || "").toLocaleTimeString()})` : "Absent (Not Checked In)"}
                              </span>
                            </div>

                            {isOrganizer ? (
                              <button
                                onClick={() => handleForceCheckInStatus(p.id, !p.checkedIn)}
                                className={`px-3 py-1.5 rounded-lg border text-[10px] font-mono font-bold transition ${
                                  p.checkedIn
                                    ? "bg-red-950/20 hover:bg-red-950/60 border-red-900/50 text-red-400"
                                    : "bg-emerald-950/20 hover:bg-emerald-950/60 border-emerald-900/50 text-emerald-400"
                                }`}
                                id={`force-checkin-override-${p.id}`}
                              >
                                {p.checkedIn ? "Force Out" : "Force In"}
                              </button>
                            ) : (
                              <span className={`text-[10px] font-mono font-bold px-2 py-1 rounded ${
                                p.checkedIn
                                  ? "bg-emerald-950/30 border border-emerald-900/30 text-emerald-400"
                                  : "bg-slate-900 border border-slate-800 text-slate-500"
                              }`}>
                                {p.checkedIn ? "Checked In" : "Absent"}
                              </span>
                            )}
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. PARTICIPANTS */}
        {activeTab === 'participants' && (
          <div className="space-y-6" id="participants-tab-content">
            {isOrganizer ? (
              // FULLY PROFESSIONAL ORGANIZER PARTICIPANTS SECTION
              <div className="space-y-6 text-left animate-fadeIn">
                {/* Add participant / Search block */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border border-slate-800 bg-slate-950/30 p-5 rounded-2xl">
                  <div className="flex-1 flex flex-col sm:flex-row gap-3">
                    {/* Search Input */}
                    <div className="relative flex-1">
                      <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                      <input
                        type="text"
                        value={participantSearch}
                        onChange={(e) => setParticipantSearch(e.target.value)}
                        placeholder="Search competitors..."
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-100 outline-none focus:border-blue-500"
                      />
                    </div>

                    {/* Status Filter */}
                    <select
                      value={participantFilter}
                      onChange={(e: any) => setParticipantFilter(e.target.value)}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-300 outline-none focus:border-blue-500 cursor-pointer"
                    >
                      <option value="all">All Approval States</option>
                      <option value="approved">Approved</option>
                      <option value="pending">Pending Review</option>
                      <option value="rejected">Rejected</option>
                    </select>

                    {/* Sort By Selector */}
                    <select
                      value={partSortBy}
                      onChange={(e: any) => setPartSortBy(e.target.value)}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-300 outline-none focus:border-blue-500 cursor-pointer"
                    >
                      <option value="seed">Sort by Seed</option>
                      <option value="name">Sort by Name</option>
                      <option value="wins">Sort by Wins</option>
                      <option value="losses">Sort by Losses</option>
                      <option value="date">Sort by Reg Date</option>
                    </select>

                    {/* Sort Order Toggle */}
                    <button
                      onClick={() => setPartSortOrder(p => p === 'asc' ? 'desc' : 'asc')}
                      className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-400 hover:text-white transition"
                    >
                      {partSortOrder === 'asc' ? '▲ Asc' : '▼ Desc'}
                    </button>
                  </div>

                  {status === TournamentStatus.SETUP && (
                    <button
                      onClick={() => setShowAddPartForm(p => !p)}
                      className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Add Competitor</span>
                    </button>
                  )}
                </div>

                {/* Add Manual Participant Form */}
                {showAddPartForm && status === TournamentStatus.SETUP && (
                  <form onSubmit={handleAddParticipantManual} className="max-w-md border border-slate-800 bg-slate-950/60 p-5 rounded-2xl space-y-4 animate-fadeIn">
                    <div className="flex justify-between items-center border-b border-slate-850 pb-2.5">
                      <h4 className="text-xs font-bold text-slate-200">Register Manual Competitor</h4>
                      <button type="button" onClick={() => setShowAddPartForm(false)} className="text-slate-500 hover:text-white text-xs">✕</button>
                    </div>
                    <div className="space-y-3">
                      <div>
                        <label className="text-[10px] font-mono font-bold text-slate-400 uppercase block mb-1">Competitor Name</label>
                        <input
                          type="text"
                          required
                          value={addPartName}
                          onChange={(e) => setAddPartName(e.target.value)}
                          placeholder="e.g. Alpha Striker"
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-mono font-bold text-slate-400 uppercase block mb-1">Contact Email (Optional)</label>
                        <input
                          type="email"
                          value={addPartEmail}
                          onChange={(e) => setAddPartEmail(e.target.value)}
                          placeholder="e.g. competitor@example.com"
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowAddPartForm(false)}
                        className="px-3.5 py-1.5 rounded-lg border border-slate-800 text-xs text-slate-400 hover:text-white transition"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs transition"
                      >
                        Add & Approve
                      </button>
                    </div>
                  </form>
                )}

                {/* Participants Table Container */}
                <div className="border border-slate-800 bg-slate-950/15 rounded-2xl overflow-hidden shadow-xl">
                  {processedParts.length === 0 ? (
                    <div className="p-12 text-center text-slate-500 text-xs font-sans">
                      No competitors found matching current criteria.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs font-sans whitespace-nowrap">
                        <thead>
                          <tr className="border-b border-slate-800 font-mono text-[10px] text-slate-500 uppercase">
                            <th className="py-3.5 px-4">Seed</th>
                            <th className="py-3.5 px-4">Competitor Name</th>
                            <th className="py-3.5 px-4">Status</th>
                            <th className="py-3.5 px-4">Wins</th>
                            <th className="py-3.5 px-4">Losses</th>
                            <th className="py-3.5 px-4">Check-In</th>
                            <th className="py-3.5 px-4">Registration Date</th>
                            <th className="py-3.5 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-850">
                          {processedParts.map((p) => {
                            const isApproved = p.registrationApproved || p.registrationStatus === 'Approved';
                            const isPending = !isApproved && p.registrationStatus !== 'Rejected';
                            const isRejected = p.registrationStatus === 'Rejected';
                            const pStats = participantStatsMap.get(p.id) || { wins: 0, losses: 0 };
                            const regDateStr = p.registeredAt ? new Date(p.registeredAt).toLocaleDateString() : "N/A";

                            return (
                              <tr key={p.id} className="hover:bg-slate-900/10 transition-colors">
                                {/* Seed Column */}
                                <td className="py-3.5 px-4 font-mono font-bold text-slate-400">
                                  {editingSeedPartId === p.id ? (
                                    <div className="flex items-center gap-1.5">
                                      <SmartNumberInput
                                        min={1}
                                        value={newSeedValue}
                                        onChange={(val) => setNewSeedValue(val === "" ? 1 : val)}
                                        defaultValue={1}
                                        className="w-14 bg-slate-950 border border-slate-800 rounded px-1.5 py-0.5 text-center text-xs text-white font-mono"
                                      />
                                      <button onClick={() => saveParticipantSeed(p.id)} className="text-emerald-400 hover:text-emerald-300 font-mono text-xs font-extrabold">✓</button>
                                      <button onClick={() => setEditingSeedPartId(null)} className="text-red-400 hover:text-red-300 font-mono text-xs font-extrabold">✕</button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-1.5">
                                      <span>#{p.seed || "—"}</span>
                                      {status === TournamentStatus.SETUP && isApproved && (
                                        <button
                                          onClick={() => {
                                            setEditingSeedPartId(p.id);
                                            setNewSeedValue(p.seed || 1);
                                          }}
                                          className="text-slate-500 hover:text-blue-400 p-0.5 transition"
                                          title="Edit seed position"
                                        >
                                          ✎
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </td>

                                {/* Name Column */}
                                <td className="py-3.5 px-4 font-semibold text-slate-200">
                                  {p.name}
                                </td>

                                {/* Status Column */}
                                <td className="py-3.5 px-4">
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase border ${
                                    isApproved ? "bg-emerald-950/10 border-emerald-800 text-emerald-400" :
                                    isRejected ? "bg-red-950/10 border-red-800 text-red-400" :
                                    "bg-amber-950/10 border-amber-800 text-amber-400"
                                  }`}>
                                    {isApproved ? "Approved" : isRejected ? "Rejected" : "Pending"}
                                  </span>
                                </td>

                                {/* Wins Column */}
                                <td className="py-3.5 px-4 font-mono font-bold text-emerald-400">
                                  {pStats.wins}
                                </td>

                                {/* Losses Column */}
                                <td className="py-3.5 px-4 font-mono font-bold text-red-400">
                                  {pStats.losses}
                                </td>

                                {/* Check-In Column */}
                                <td className="py-3.5 px-4">
                                  <button
                                    onClick={() => handleToggleCheckIn(p.id)}
                                    disabled={!isApproved}
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase border transition cursor-pointer disabled:opacity-50 ${
                                      p.checkedIn 
                                        ? "bg-emerald-950/10 border-emerald-800 text-emerald-400" 
                                        : "bg-slate-900 border-slate-800 text-slate-500"
                                    }`}
                                  >
                                    {p.checkedIn ? "Checked In" : "Not Checked In"}
                                  </button>
                                </td>

                                {/* Registration Date */}
                                <td className="py-3.5 px-4 text-slate-400 font-mono">
                                  {regDateStr}
                                </td>

                                {/* Action Buttons */}
                                <td className="py-3.5 px-4 text-right">
                                  <div className="flex justify-end gap-1.5">
                                    {/* Approve / Reject Actions (Only in SETUP status and if not approved) */}
                                    {status === TournamentStatus.SETUP && isPending && (
                                      <>
                                        <button
                                          onClick={() => handleApproveParticipant(p.id)}
                                          className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[10px] rounded-lg transition cursor-pointer"
                                        >
                                          Approve
                                        </button>
                                        <button
                                          onClick={() => handleRejectParticipant(p.id)}
                                          className="px-2.5 py-1 bg-red-950/40 hover:bg-red-900/40 text-red-400 font-bold text-[10px] rounded-lg transition border border-red-900/30 cursor-pointer"
                                        >
                                          Reject
                                        </button>
                                      </>
                                    )}

                                    {/* View Profile Action */}
                                    {onViewProfile && (
                                      <button
                                        onClick={() => {
                                          const isTeam = tournament.tournamentType === "TEAM" || tournament.type === "Team";
                                          const targetId = isTeam
                                            ? p.id
                                            : (p.username || p.playerProfileId || p.userId || p.name);
                                          onViewProfile(targetId, isTeam ? "team" : "player", p.name);
                                        }}
                                        className="px-2.5 py-1 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-[10px] font-bold text-slate-300 rounded-lg transition cursor-pointer"
                                      >
                                        Profile
                                      </button>
                                    )}

                                    {/* Remove Action (Always allowed with confirmation) */}
                                    <button
                                      onClick={() => confirmRemoveParticipant(p.id, p.name)}
                                      className="px-2.5 py-1 bg-slate-900 hover:bg-red-950/20 text-slate-500 hover:text-red-400 border border-slate-800 hover:border-red-900/30 text-[10px] font-bold rounded-lg transition cursor-pointer"
                                    >
                                      Remove
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              // Spectator View of Participants Tab
              <>
                <ParticipantsAdminSection
                  tournament={tournament}
                  currentUser={currentUser}
                  isOrganizer={isOrganizer}
                  status={status}
                  isLocked={isLocked}
                  normalizedParticipants={normalizedParticipants}
                  participants={participants}
                  onUpdateTournament={onUpdateTournament}
                  onSystemLog={onSystemLog}
                  onViewProfile={onViewProfile}
                  handleToggleCheckIn={handleToggleCheckIn}
                  handleApproveParticipant={handleApproveParticipant}
                  handleRejectParticipant={handleRejectParticipant}
                  handleBulkApprove={handleBulkApprove}
                  handleBulkReject={handleBulkReject}
                  handleRemoveParticipant={handleRemoveParticipant}
                  verifyPermission={verifyPermission}
                />

                {/* Self registration registry pool card for general players */}
                {status === TournamentStatus.SETUP && isRegistrationOpen && (
                  currentUser?.role === UserRole.PLAYER ? (
                    <div className="max-w-md mx-auto border border-slate-800 bg-slate-950 p-5 rounded-2xl text-center space-y-4 animate-fadeIn">
                      <h3 className="text-xs font-extrabold tracking-wider uppercase text-slate-300 font-mono">
                        {tournament.tournamentType === "TEAM" ? "Team Registration Request" : "Participant Registry Request"}
                      </h3>
                      <p className="text-xs text-slate-400 leading-relaxed font-sans">
                        {tournament.tournamentType === "TEAM" 
                          ? "Select one of your captained teams to submit a registration request."
                          : "Submit a registration request to join this tournament's entry roster."}
                      </p>

                      <div className="pt-2">
                        {(tournament.tournamentType === "TEAM" || tournament.type === "Team") ? (
                          isResolvingRegStatus ? (
                            <div className="space-y-3 p-4 bg-slate-900/60 rounded-xl border border-slate-850">
                              <div className="h-4 w-32 bg-slate-800 animate-pulse rounded mx-auto" />
                              <div className="h-9 w-full bg-slate-800 animate-pulse rounded-lg" />
                            </div>
                          ) : registrationLookupError ? (
                            <div className="space-y-3 p-4 bg-slate-900/60 rounded-xl border border-amber-900/40 text-center">
                              <p className="text-xs text-amber-400 font-medium">{registrationLookupError}</p>
                              <button
                                onClick={() => {
                                  setRegistrationLookupError(null);
                                  setRegistrationStatusLoading(true);
                                  setRegistrationStatusResolved(false);
                                  setRegLookupTrigger(prev => prev + 1);
                                }}
                                className="px-3.5 py-1.5 rounded-xl border border-amber-800/60 bg-amber-950/30 hover:bg-amber-950/50 text-amber-400 text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Retry Check
                              </button>
                            </div>
                          ) : (isTeamRegistered || standardPlayerRegistered) ? (
                            <div className="space-y-3 text-left">
                              <div className="text-xs text-amber-400 bg-amber-950/25 border border-amber-800/40 p-2.5 rounded-lg font-mono text-center">
                                ✓ Team "{registeredCaptainedTeam?.name || participants.find(p => p.players?.some(pl => pl.id === currentUser?.id))?.name || 'Registered'}" Registered! Awaiting Organizer Approval.
                              </div>
                              <button
                                onClick={() => handleTeamSelfLeave(registeredCaptainedTeam?.id || authoritativeRegId || '')}
                                className="w-full py-2 rounded-lg border border-red-800 bg-red-950/20 hover:bg-red-950/30 text-xs font-bold text-red-400 transition cursor-pointer"
                              >
                                Withdraw Team Request
                              </button>
                            </div>
                          ) : userCaptainedTeams.length > 0 ? (
                            <div className="space-y-3 text-left">
                              <div className="space-y-1.5">
                                <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400">
                                  Select Your Team
                                </label>
                                <select
                                  value={selectedTeamToRegisterId}
                                  onChange={(e) => setSelectedTeamToRegisterId(e.target.value)}
                                  className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-blue-600"
                                  id="select-team-to-register"
                                >
                                  {userCaptainedTeams.map((team) => (
                                    <option key={team.id} value={team.id}>
                                      {team.teamName}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              {selectedTeamToRegisterId && (
                                <div className="p-3 bg-slate-900/50 border border-slate-850 rounded-xl space-y-1">
                                  <span className="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-wider block">
                                    Team Members
                                  </span>
                                  <p className="text-xs text-slate-300 font-medium">
                                    {teams.find(t => t.id === selectedTeamToRegisterId)?.players?.map(p => p.name).join(', ') || 
                                     teams.find(t => t.id === selectedTeamToRegisterId)?.memberNames?.join(', ') || "No players"}
                                  </p>
                                </div>
                              )}
                              {remainingSlots <= 0 ? (
                                <button
                                  disabled
                                  className="w-full py-2 rounded-lg bg-slate-800 text-slate-500 text-xs font-bold transition shadow cursor-not-allowed text-center"
                                  id="btn-team-register-full"
                                >
                                  Registration is Full
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleTeamSelfJoin(selectedTeamToRegisterId)}
                                  disabled={!selectedTeamToRegisterId || isSubmittingRegistration}
                                  className="w-full py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-xs font-bold text-white transition shadow disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-1.5"
                                  id="btn-team-register"
                                >
                                  {isSubmittingRegistration ? "Registering..." : "Register Team (Submit Request)"}
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="text-xs text-amber-400 bg-amber-950/20 border border-amber-900/30 p-4 rounded-xl text-left space-y-2">
                              <p className="font-bold">⚠️ You must be a Team Captain to register a team!</p>
                              <p className="text-[11px] text-slate-400 leading-normal">
                                Go to the main screen, switch to the <strong>Teams</strong> dashboard, create a team, and populate your roster before registering for team tournaments.
                              </p>
                            </div>
                          )
                        ) : (
                          isResolvingRegStatus ? (
                            <div className="space-y-3 p-4 bg-slate-900/60 rounded-xl border border-slate-850">
                              <div className="h-4 w-32 bg-slate-800 animate-pulse rounded" />
                              <div className="h-9 w-full bg-slate-800 animate-pulse rounded-lg" />
                            </div>
                          ) : registrationLookupError ? (
                            <div className="space-y-3 p-4 bg-slate-900/60 rounded-xl border border-amber-900/40 text-center">
                              <p className="text-xs text-amber-400 font-medium">{registrationLookupError}</p>
                              <button
                                onClick={() => {
                                  setRegistrationLookupError(null);
                                  setRegistrationStatusLoading(true);
                                  setRegistrationStatusResolved(false);
                                  setRegLookupTrigger(prev => prev + 1);
                                }}
                                className="px-3.5 py-1.5 rounded-xl border border-amber-800/60 bg-amber-950/30 hover:bg-amber-950/50 text-amber-400 text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Retry Check
                              </button>
                            </div>
                          ) : isUserRejected ? (
                            <div className="space-y-3">
                              <div className="text-xs text-red-400 bg-red-950/25 border border-red-800/40 p-2.5 rounded-lg font-mono">
                                ✕ Registration Request Rejected by Organizer.
                              </div>
                            </div>
                          ) : (standardPlayerRegistered || isTeamRegistered) ? (
                            <div className="space-y-3">
                              <div className={`text-xs p-2.5 rounded-lg font-mono border ${
                                isUserApproved 
                                  ? 'text-emerald-400 bg-emerald-950/25 border-emerald-800/40'
                                  : 'text-amber-400 bg-amber-950/25 border-amber-800/40'
                              }`}>
                                {isUserApproved ? '✓ Registered and Approved!' : '✓ Registered! Awaiting Organizer Approval.'}
                              </div>
                              <button
                                onClick={handlePlayerSelfLeave}
                                disabled={isSubmittingRegistration}
                                className="w-full py-2 rounded-lg border border-red-800 bg-red-950/20 hover:bg-red-950/30 text-xs font-bold text-red-400 transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                              >
                                {isSubmittingRegistration ? "Withdrawing..." : "Withdraw Roster Request"}
                              </button>
                            </div>
                          ) : remainingSlots <= 0 ? (
                            <button
                              disabled
                              className="w-full py-2 rounded-lg bg-slate-800 text-slate-500 text-xs font-bold transition shadow cursor-not-allowed"
                              id="btn-self-register-full"
                            >
                              Registration is Full
                            </button>
                          ) : (
                            <button
                              onClick={() => handlePlayerSelfJoin()}
                              disabled={isSubmittingRegistration}
                              className="w-full py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 disabled:cursor-not-allowed text-xs font-bold text-white transition shadow cursor-pointer flex items-center justify-center gap-1.5"
                              id="btn-self-register"
                            >
                              {isSubmittingRegistration ? "Submitting..." : "Join Tournament (Submit Request)"}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="max-w-md mx-auto border border-slate-800 bg-slate-950 p-5 rounded-2xl text-center space-y-2 text-xs text-slate-400">
                      <p className="font-bold text-slate-300">Registration is only open to accounts with the PLAYER role.</p>
                      <p className="text-[11px] text-slate-500">Your current role is <span className="font-mono text-amber-400 font-bold">{currentUser?.role}</span>.</p>
                    </div>
                  )
                )}
              </>
            )}
          </div>
        )}

        {/* 3. BRACKETS VIEW */}
        {activeTab === 'brackets' && (
          <div id="bracket-tab-content">
            {tournament.format === TournamentFormat.MULTI_STAGE && tournament.stages && (
              <div className="mb-6 space-y-6 animate-fadeIn" id="multi-stage-pipeline">
                {/* 1. TIMELINE OF TOURNAMENT STAGES */}
                <div className="bg-slate-900/70 rounded-2xl border border-slate-800/80 p-5 shadow-xl">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b border-slate-800/50 pb-3 mb-5 gap-2">
                    <div className="flex items-center gap-2">
                      <Layers className="h-4.5 w-4.5 text-blue-400" />
                      <div>
                        <h4 className="text-sm font-bold text-slate-100 font-sans tracking-tight">Tournament Pipeline Stages</h4>
                        <p className="text-[10px] text-slate-400 font-mono">Chain of custom formats, progression and qualification</p>
                      </div>
                    </div>
                    <div className="bg-blue-950/40 border border-blue-900 px-2.5 py-1 rounded-full text-[10px] text-blue-400 font-mono flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-pulse" />
                      Active Stage: {tournament.stages.find(s => s.id === tournament.currentStageId)?.name || "N/A"}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                    <div className="md:col-span-12 flex flex-wrap items-center justify-center gap-3">
                      {tournament.stages.map((stage, idx) => {
                        const isActive = stage.id === tournament.currentStageId;
                        const isSelected = stage.id === activeStageId;
                        const isCompleted = stage.status === 'Completed';
                        
                        return (
                          <React.Fragment key={stage.id}>
                            <button
                              onClick={() => setSelectedStageId(stage.id)}
                              className={`flex items-center gap-3 px-4 py-3.5 rounded-xl border transition text-left cursor-pointer duration-200 min-w-[200px] flex-1 sm:flex-initial ${
                                isSelected 
                                  ? "bg-blue-950/50 border-blue-500 text-slate-50 shadow-lg ring-1 ring-blue-700/50" 
                                  : isActive
                                    ? "bg-slate-900/90 border-blue-950 text-slate-200 hover:border-slate-700 hover:bg-slate-900"
                                    : isCompleted
                                      ? "bg-slate-950/30 border-slate-850/60 text-slate-400 hover:border-slate-700 hover:bg-slate-950/50"
                                      : "bg-slate-950/10 border-slate-900/40 text-slate-500 hover:border-slate-800 hover:bg-slate-950/20"
                              }`}
                              id={`stage-selector-btn-${stage.id}`}
                            >
                              <div className={`h-7 w-7 rounded-lg flex items-center justify-center text-xs font-mono font-bold shrink-0 ${
                                isSelected
                                  ? "bg-blue-700 text-white"
                                  : isCompleted
                                    ? "bg-emerald-950 text-emerald-400 border border-emerald-800/40"
                                    : isActive
                                      ? "bg-blue-950 text-blue-400 border border-blue-800/50"
                                      : "bg-slate-800 text-slate-400 border border-slate-700"
                              }`}>
                                {idx + 1}
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold flex items-center gap-1.5 truncate">
                                  <span className="truncate">{stage.name}</span>
                                  {isActive && <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-pulse shrink-0" />}
                                  {isCompleted && <CheckCircle className="h-3 w-3 text-emerald-400 shrink-0" />}
                                </div>
                                <div className="text-[9px] text-slate-500 font-mono uppercase tracking-wider mt-0.5">
                                  {stage.format} • {stage.status || 'Scheduled'}
                                </div>
                              </div>
                            </button>
                            {idx < (tournament.stages?.length || 0) - 1 && (
                              <div className="text-slate-500 font-bold shrink-0" id={`stage-arrow-${idx}`}>
                                <ArrowRight className="hidden md:block h-3.5 w-3.5 text-slate-500" />
                                <ArrowDown className="block md:hidden h-3.5 w-3.5 text-slate-500 my-1 mx-auto" />
                              </div>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* 2. DYNAMIC STAGE RULES & PERSPECTIVES GRID */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {/* LEFT COLUMN: ACTIVE STAGE INFO & PLAYER TRACKER */}
                  <div className="bg-slate-900/60 rounded-2xl border border-slate-800/80 p-5 space-y-4">
                    <div className="flex items-center gap-2 border-b border-slate-800/50 pb-2.5">
                      <Layers className="h-4 w-4 text-purple-400" />
                      <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider font-mono">Stage Parameters & Rules</h4>
                    </div>

                    {(() => {
                      const selectedStage = tournament.stages.find(s => s.id === activeStageId) || tournament.stages[0];
                      const qRule = selectedStage.qualificationRule || 'top_4';
                      const qPerGroup = selectedStage.qualifiersPerGroup || selectedStage.ruleSet?.qualifiersPerGroup || selectedStage.options?.qualifiersPerGroup;
                      const qCount = selectedStage.qualificationCount || qPerGroup || 4;
                      const source = selectedStage.participantSource || 'registration_pool';
                      const stageMatchFmt = selectedStage.matchFormat || selectedStage.ruleSet?.matchFormat || tournament.defaultMatchFormat || "BO1";
                      const isTargetPendingConfig = selectedStage.configStatus === 'PENDING_CONFIG';

                      let ruleDesc = "";
                      if (selectedStage.format === TournamentFormat.GROUP_STAGE_PLAYOFFS && qPerGroup) {
                        ruleDesc = `Top ${qPerGroup} competitor(s) from each group (by authoritative backend standings) qualify for the next stage.`;
                      } else if (qRule === 'top_2') ruleDesc = "Top 2 players with the best results/standings will qualify for the next stage.";
                      else if (qRule === 'top_4') ruleDesc = "Top 4 players with the best results/standings will qualify for the next stage.";
                      else if (qRule === 'top_8') ruleDesc = "Top 8 players with the best results/standings will qualify for the next stage.";
                      else if (qRule === 'top_50%') ruleDesc = "The top 50% of participants will qualify for the next stage.";
                      else ruleDesc = `Top ${qCount} players will qualify for the next stage.`;

                      let sourceDesc = "";
                      if (source === 'registration_pool') sourceDesc = "The tournament registration pool.";
                      else if (source === 'previous_stage') sourceDesc = "The qualifiers advancing from the previous stage.";
                      else sourceDesc = "Manual selection by the tournament host.";

                      return (
                        <div className="space-y-3.5 text-xs text-slate-300">
                          <div className="grid grid-cols-2 gap-3 bg-slate-950/40 p-3 rounded-xl border border-slate-850/60 font-mono text-[11px]">
                            <div>
                              <span className="text-slate-500 block uppercase text-[9px] tracking-wider mb-1">Source</span>
                              <span className="text-blue-400 font-bold">{source === 'registration_pool' ? 'Registration Pool' : source === 'previous_stage' ? 'Previous Stage' : 'Manual'}</span>
                            </div>
                            <div>
                              <span className="text-slate-500 block uppercase text-[9px] tracking-wider mb-1">Format & Match Series</span>
                              <span className="text-purple-400 font-bold">{selectedStage.format} ({stageMatchFmt})</span>
                            </div>
                            <div className="col-span-2 pt-2 border-t border-slate-850/40 flex items-center justify-between gap-2">
                              <div>
                                <span className="text-slate-500 block uppercase text-[9px] tracking-wider mb-1">Qualification Rule</span>
                                <span className="text-emerald-400 font-bold">
                                  {qPerGroup ? `Top ${qPerGroup} Per Group` : (qRule === 'custom_number' ? `Custom (Top ${qCount})` : qRule.toUpperCase().replace('_', ' '))}
                                </span>
                              </div>
                              {isTargetPendingConfig && (
                                <span className="px-2 py-0.5 rounded bg-amber-950/50 border border-amber-800/60 text-amber-400 text-[9px] font-bold uppercase">
                                  Pending Configuration
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="p-3 bg-blue-950/10 border border-blue-950/50 rounded-xl space-y-1.5">
                            <h5 className="font-bold text-slate-200 flex items-center gap-1">
                              <span className="text-blue-400 font-mono">ℹ</span> Qualification Criteria
                            </h5>
                            <p className="text-slate-400 text-[11px] leading-relaxed">
                              {ruleDesc} Participants are sourced dynamically from <span className="text-blue-400 font-semibold">{sourceDesc}</span>
                            </p>
                          </div>

                          {selectedStage.format === TournamentFormat.ROUND_ROBIN && (
                            <div className="space-y-2.5" id={`stage-params-rr-tiebreakers-${selectedStage.id}`}>
                              {(() => {
                                const currentStageTb =
                                  stageTiebreakersById[selectedStage.id] ?? getStageTiebreakers(selectedStage);
                                const isStageLocked =
                                  selectedStage.status === TournamentStatus.COMPLETED ||
                                  status === TournamentStatus.COMPLETED ||
                                  Boolean(tournament.isArchived);
                                const panelTarget = `stage-panel-${selectedStage.id}`;
                                const labelMap = new Map(
                                  ROUND_ROBIN_TIEBREAKER_OPTIONS.map((o) => [o.value, o.label])
                                );
                                return isOrganizer ? (
                                  <div className="space-y-2">
                                    <RoundRobinTiebreakerSelector
                                      value={currentStageTb}
                                      onChange={(next) =>
                                        setStageTiebreakersById((prev) => ({
                                          ...prev,
                                          [selectedStage.id]: next,
                                        }))
                                      }
                                      disabled={isStageLocked}
                                      stageLabel={selectedStage.name}
                                      idPrefix={`brackets-stage-${selectedStage.id}-rr`}
                                      compact={true}
                                    />
                                    {tiebreakerSaveStatus?.target === panelTarget && (
                                      <div
                                        className={`p-2.5 rounded-lg border text-[11px] ${
                                          tiebreakerSaveStatus.type === "success"
                                            ? "bg-emerald-950/30 border-emerald-800/70 text-emerald-300"
                                            : "bg-red-950/30 border-red-800/70 text-red-300"
                                        }`}
                                      >
                                        {tiebreakerSaveStatus.message}
                                      </div>
                                    )}
                                    {!isStageLocked && (
                                      <button
                                        type="button"
                                        disabled={savingTiebreakersTarget === panelTarget}
                                        onClick={() => void handleSaveStageTiebreakers(selectedStage.id, panelTarget)}
                                        className="w-full py-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg text-xs font-bold text-white transition cursor-pointer"
                                        id={`btn-save-stage-tiebreakers-${selectedStage.id}`}
                                      >
                                        {savingTiebreakersTarget === panelTarget
                                          ? "Saving Stage Tiebreakers..."
                                          : `Save ${selectedStage.name} Tiebreakers`}
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <div className="p-3 bg-slate-950/40 border border-slate-850/60 rounded-xl space-y-1">
                                    <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 block">
                                      Round Robin Ranking Criteria
                                    </span>
                                    <p className="text-[11px] text-slate-300">
                                      Points
                                      {currentStageTb.length > 0
                                        ? ` → ${currentStageTb.map((tb) => labelMap.get(tb) || tb).join(" → ")}`
                                        : " only (no secondary tiebreakers)"}
                                    </p>
                                  </div>
                                );
                              })()}
                            </div>
                          )}

                          {/* Player Perspective Tracker */}
                          {(() => {
                            const myPart = currentUser
                              ? tournament.participants.find(p => matchParticipantToUser(p, currentUser, teams))
                              : undefined;

                            if (!myPart) return null;

                            const currentStageIndex = tournament.stages.findIndex(s => s.id === tournament.currentStageId);
                            const selectedStageIndex = tournament.stages.findIndex(s => s.id === selectedStage.id);
                            const myIds = new Set([myPart.id, myPart.registrationId].filter(Boolean) as string[]);

                            let playerStatus = "Active";
                            let statusColor = "text-blue-400 bg-blue-950/40 border-blue-900";
                            let statusDesc = "You are currently competing in this tournament stage. Keep playing your matches to qualify!";

                            if (selectedStageIndex < currentStageIndex) {
                              const resolved = resolveAuthoritativeStageQualifiers(tournament, selectedStage);
                              const wasQualified = resolved.qualifiers.some(q => myIds.has(q.id));
                              if (wasQualified) {
                                playerStatus = "Qualified";
                                statusColor = "text-emerald-400 bg-emerald-950/40 border-emerald-900";
                                statusDesc = `🎉 Congratulations! You successfully qualified from ${selectedStage.name} and advanced!`;
                              } else {
                                playerStatus = "Eliminated";
                                statusColor = "text-red-400 bg-red-950/40 border-red-900";
                                statusDesc = `You were eliminated during this stage. Keep practicing for the next tournament!`;
                              }
                            } else if (selectedStageIndex > currentStageIndex) {
                              playerStatus = "Scheduled";
                              statusColor = "text-slate-400 bg-slate-900/40 border-slate-800";
                              statusDesc = `This stage is scheduled for later. You must qualify in the active stage to reach this stage.`;
                            } else if (selectedStage.participantSource === 'previous_stage') {
                              const resolved = resolveAuthoritativeStageQualifiers(tournament, selectedStage);
                              if (resolved.qualifiers.length > 0) {
                                const inThisStage = resolved.qualifiers.some(q => myIds.has(q.id));
                                if (!inThisStage) {
                                  playerStatus = "Eliminated";
                                  statusColor = "text-red-400 bg-red-950/40 border-red-900";
                                  statusDesc = `You did not qualify for ${selectedStage.name}.`;
                                } else {
                                  playerStatus = "Qualified";
                                  statusColor = "text-emerald-400 bg-emerald-950/40 border-emerald-900";
                                  statusDesc = `You qualified into ${selectedStage.name}. Prepare for upcoming stage matches!`;
                                }
                              }
                            }

                            return (
                              <div className="p-4 bg-slate-950/50 border border-slate-850 rounded-xl space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-slate-200 text-xs">Your Competitor Tracker</span>
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold border uppercase tracking-wider ${statusColor}`}>
                                    {playerStatus}
                                  </span>
                                </div>
                                <p className="text-slate-400 text-[11px] leading-relaxed">
                                  {statusDesc}
                                </p>
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })()}
                  </div>

                  {/* RIGHT COLUMN: INTERACTIVE ORGANIZER CONTROLS */}
                  <div className="bg-slate-900/60 rounded-2xl border border-slate-800/80 p-5 space-y-4">
                    <div className="flex items-center gap-2 border-b border-slate-800/50 pb-2.5">
                      <Trophy className="h-4 w-4 text-emerald-400" />
                      <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider font-mono">Host Stage Controls & Advancement</h4>
                    </div>

                    {isOrganizer ? (
                      (() => {
                        const selectedStage = tournament.stages.find(s => s.id === activeStageId) || tournament.stages[0];
                        const selectedStageIndex = tournament.stages.findIndex(s => s.id === selectedStage.id);
                        const isLastStage = selectedStageIndex === tournament.stages.length - 1;
                        const nextStage = !isLastStage ? tournament.stages[selectedStageIndex + 1] : undefined;
                        const isCurrentActive = selectedStage.id === tournament.currentStageId;
                        const canAdvanceFromStage =
                          !isLastStage &&
                          (isCurrentActive || selectedStage.status === TournamentStatus.COMPLETED);
                        const qualifierInfo = resolveAuthoritativeStageQualifiers(tournament, selectedStage);

                        const executeAuthoritativeStageAdvance = async () => {
                          if (!nextStage) return;
                          setStageAdvancementError(null);
                          setStageAdvancementSuccess(null);

                          if (!isBackendTourney) {
                            const msg = "Authoritative stage advancement is only available for backend-persisted tournaments.";
                            setStageAdvancementError(msg);
                            onSystemLog(`[ERROR] ${msg}`);
                            return;
                          }

                          setIsAdvancingStage(true);
                          try {
                            let advResult: AdvanceStageResponse | void;
                            if (onAdvanceStage) {
                              advResult = await onAdvanceStage(tournament.id, selectedStage.id, nextStage.id);
                            } else {
                              const { advanceResult, tournament: merged } = await runBackendStageAdvancement(tournament.id, {
                                sourceStageId: selectedStage.id,
                                targetStageId: nextStage.id,
                                sourceStageStatus: selectedStage.status,
                              });
                              await onUpdateTournament(merged, false);
                              advResult = advanceResult;
                            }

                            const targetId = (advResult ? advResult.targetStageId : undefined) || nextStage.id;
                            const countText = (advResult ? advResult.qualifiedCount : undefined) ?? "qualified";
                            setSelectedStageId(targetId);
                            setStageAdvancementSuccess(
                              `Advanced ${countText} qualified participants from "${selectedStage.name}" to "${nextStage.name}". Generate the ${nextStage.name} bracket when ready.`
                            );
                            onSystemLog(`Authoritative advancement: Moved ${countText} qualifiers from "${selectedStage.name}" to "${nextStage.name}".`);
                          } catch (err: any) {
                            const errMsg = err?.message || "Failed to advance stage on backend.";
                            setStageAdvancementError(errMsg);
                            onSystemLog(`[ERROR] Stage advancement rejected for "${selectedStage.name}": ${errMsg}`);
                          } finally {
                            setIsAdvancingStage(false);
                          }
                        };

                        return (
                          <div className="space-y-4 text-xs">
                            <p className="text-slate-400 text-[11px] leading-relaxed">
                              Finalizes the completed group stage standings on the server and advances authoritative qualifiers into the next configured stage.
                            </p>

                            {stageAdvancementError && (
                              <div className="p-3 rounded-xl bg-red-950/30 border border-red-800/80 text-red-300 text-[11px] flex items-start justify-between gap-2.5" id="stage-advancement-error">
                                <div className="flex items-start gap-2">
                                  <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                                  <span>{stageAdvancementError}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setStageAdvancementError(null)}
                                  className="text-red-400 hover:text-red-200 text-[10px] font-bold uppercase cursor-pointer shrink-0"
                                >
                                  Dismiss
                                </button>
                              </div>
                            )}

                            {stageAdvancementSuccess && (
                              <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-800/80 text-emerald-300 text-[11px] flex items-start justify-between gap-2.5" id="stage-advancement-success">
                                <div className="flex items-start gap-2">
                                  <CheckCircle className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                                  <span>{stageAdvancementSuccess}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setStageAdvancementSuccess(null)}
                                  className="text-emerald-400 hover:text-emerald-200 text-[10px] font-bold uppercase cursor-pointer shrink-0"
                                >
                                  Dismiss
                                </button>
                              </div>
                            )}

                            <div className="space-y-2.5">
                              {canAdvanceFromStage && nextStage && (
                                <button
                                  type="button"
                                  disabled={isAdvancingStage}
                                  id="btn-advance-stage"
                                  onClick={() => {
                                    setStageAdvancementError(null);
                                    setStageAdvancementSuccess(null);
                                    setConfirmModal({
                                      isOpen: true,
                                      title: `Advance Qualifiers to ${nextStage.name}?`,
                                      description: `This will finalize "${selectedStage.name}" standings on the server and advance qualified participants into "${nextStage.name}" (${nextStage.format}, ${nextStage.matchFormat || nextStage.ruleSet?.matchFormat || tournament.defaultMatchFormat || 'BO1'}). Matches must all be completed with no unresolved qualification ties.`,
                                      confirmText: "Finalize & Advance",
                                      isDestructive: false,
                                      onConfirm: () => {
                                        setConfirmModal(prev => ({ ...prev, isOpen: false }));
                                        void executeAuthoritativeStageAdvance();
                                      }
                                    });
                                  }}
                                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold rounded-xl cursor-pointer transition text-xs shadow-md border border-blue-500/30 font-sans"
                                >
                                  <span>
                                    {isAdvancingStage
                                      ? "Finalizing & Advancing..."
                                      : `Advance Qualifiers to ${nextStage.name}`}
                                  </span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  const qualifierNames = qualifierInfo.qualifiers.map(q => q.name);
                                  const newAnn: Announcement = {
                                    id: `ann-${Date.now()}`,
                                    title: `📣 Stage Update: ${selectedStage.name}`,
                                    content: qualifierNames.length > 0
                                      ? `Attention all competitors: Stage ${selectedStage.name} standings update. ${qualifierInfo.isFinalized ? 'Confirmed qualifiers' : 'Current qualification contenders'}: ${qualifierNames.join(', ')}. Ensure your scheduled matches are reported promptly!`
                                      : `Attention all competitors: Stage ${selectedStage.name} is currently underway. Ensure your scheduled matches are reported promptly!`,
                                    date: new Date().toLocaleDateString()
                                  };
                                  const updated = {
                                    ...tournament,
                                    announcements: [newAnn, ...(tournament.announcements || [])]
                                  };
                                  onUpdateTournament(updated);
                                  onSystemLog(`Sent announcement update for stage ${selectedStage.name}`);
                                  setStageAdvancementSuccess("Stage announcement broadcasted to participants.");
                                }}
                                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-750 text-slate-200 font-semibold rounded-xl cursor-pointer transition text-xs border border-slate-700/60 font-sans"
                              >
                                <span>📢 Broadcast Stage Status Notification</span>
                              </button>
                            </div>

                            {/* Authoritative Qualifiers List */}
                            <div className="bg-slate-950/40 border border-slate-850/60 rounded-xl p-3.5 space-y-2" id="stage-qualifiers-preview">
                              <div className="flex items-center justify-between gap-2">
                                <h5 className="font-bold text-slate-300 text-[11px] uppercase tracking-wider font-mono">
                                  {qualifierInfo.isFinalized
                                    ? "Confirmed Backend Qualifiers"
                                    : "Qualification Standings Preview"}
                                </h5>
                                {qualifierInfo.qualifiers.length > 0 && (
                                  <span className="text-[10px] font-mono text-emerald-400 font-bold">
                                    {qualifierInfo.qualifiers.length} Qualified
                                  </span>
                                )}
                              </div>
                              <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-1">
                                {qualifierInfo.qualifiers.map((part, idx) => (
                                  <div key={part.id} className="flex items-center justify-between text-[11px] py-1 border-b border-slate-850/30 last:border-0">
                                    <span className="text-slate-300 font-medium flex items-center gap-1.5 truncate">
                                      <span className="text-[10px] font-mono text-slate-500 bg-slate-900 px-1 rounded">
                                        {part.seed ?? idx + 1}
                                      </span>
                                      <span className="truncate">{part.name}</span>
                                      {part.sourceGroupName && (
                                        <span className="text-[9px] font-mono text-slate-500">
                                          ({part.sourceGroupName} #{part.sourceRank ?? "?"})
                                        </span>
                                      )}
                                    </span>
                                    <span className="text-emerald-400 font-semibold flex items-center gap-1 font-mono text-[10px] shrink-0">
                                      <CheckCircle className="h-3 w-3 text-emerald-400" />
                                      {qualifierInfo.isFinalized ? "QUALIFIED" : "LEADING"}
                                    </span>
                                  </div>
                                ))}
                                {qualifierInfo.qualifiers.length === 0 && (
                                  <div className="text-slate-500 text-[10px] text-center py-2">
                                    {selectedStage.participantSource === 'previous_stage'
                                      ? "No qualified participants advanced to this stage yet."
                                      : "Complete stage matches to determine authoritative group qualifiers."}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })()
                    ) : (
                      <div className="bg-slate-950/30 border border-slate-900 rounded-xl p-4 text-center text-slate-500 text-[11px]">
                        🔒 Organizer controls are restricted. Only the designated host can advance stages or manage stage transitions.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
            <BracketView
              tournament={displayTournament}
              onMatchClick={onMatchClick}
              isOrganizer={isOrganizer}
              onGenerateNextSwiss={onGenerateNextSwiss}
              onPropagateGroupPlayoffs={onPropagateGroupPlayoffs}
              onViewProfile={onViewProfile}
              onGenerateBracket={handleStartTournament}
              onResetBracket={handleResetTournament}
              currentUser={currentUser}
            />
          </div>
        )}

        {/* MATCHES/SCHEDULE TAB */}
        {activeTab === 'matches' && (
          <div id="matches-tab-content" className="w-full space-y-4">
            <MatchAdminSection
              tournament={displayTournament}
              onUpdateTournament={onUpdateTournament}
              onMatchClick={onMatchClick}
              onSystemLog={onSystemLog}
              verifyPermission={verifyPermission}
            />
          </div>
        )}

        {/* STANDINGS TAB */}
        {activeTab === 'standings' && (
          <div id="standings-tab-content" className="w-full space-y-4">
            <TournamentStandingsTab
              tournament={tournament}
              onViewProfile={onViewProfile}
              onMatchClick={onMatchClick}
            />
          </div>
        )}

        {/* 3.5 TOURNAMENT ANALYTICS INSIGHTS */}
        {activeTab === 'analytics' && (isStaff || isOwner) && (
          <div id="analytics-tab-content" className="w-full space-y-4">
            <TournamentAnalyticsTab tournament={tournament} systemLogs={systemLogs} currentUser={currentUser} />
          </div>
        )}

        {/* STAFF MANAGEMENT TAB (Phase 10) */}
        {activeTab === 'staff' && isOwner && (
          <div className="max-w-3xl mx-auto border border-slate-800 bg-slate-950 p-6 rounded-2xl space-y-6 text-left" id="staff-tab-content">
            <div className="text-left flex items-center justify-between">
              <div>
                <h3 className="text-slate-100 text-sm font-bold">Tournament Staff</h3>
                <p className="text-xs text-slate-400 font-sans mt-0.5 leading-relaxed">
                  Manage roles, permissions, and staff assignments for this tournament.
                </p>
              </div>
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-900/35 text-indigo-300 border border-indigo-800/60">
                <ShieldAlert className="w-3.5 h-3.5" />
                Owner Panel
              </span>
            </div>

            {/* ADD STAFF MEMBER */}
            <div className="border border-slate-800/80 bg-slate-900/40 rounded-xl p-4 space-y-3">
              <h4 className="text-xs font-bold text-slate-200">Add Staff Member</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Select User</label>
                  <select
                    id="add-staff-user-select"
                    className="w-full text-xs px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 focus:outline-none focus:border-blue-500"
                    value={selectedAddUserId}
                    onChange={(e) => setSelectedAddUserId(e.target.value)}
                  >
                    <option value="">-- Choose registered user --</option>
                    {users
                      .filter(u => !tournament.staff?.some(s => s.userId === u.id))
                      .map(u => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({u.role})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Assign Role</label>
                  <select
                    id="add-staff-role-select"
                    className="w-full text-xs px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 focus:outline-none focus:border-blue-500"
                    value={selectedAddRole}
                    onChange={(e) => setSelectedAddRole(e.target.value as StaffRole)}
                  >
                    <option value={StaffRole.ADMIN}>ADMIN</option>
                    <option value={StaffRole.MODERATOR}>MODERATOR</option>
                    <option value={StaffRole.SCOREKEEPER}>SCOREKEEPER</option>
                    <option value={StaffRole.VIEWER}>VIEWER</option>
                  </select>
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    id="btn-add-staff-submit"
                    onClick={handleAddStaffMember}
                    className="w-full px-4 py-2 text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white rounded-lg flex items-center justify-center gap-1.5 transition"
                  >
                    <UserPlus className="w-4 h-4" />
                    Add Staff
                  </button>
                </div>
              </div>
            </div>

            {/* STAFF LIST */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-slate-200">Current Staff Assignment</h4>
              <div className="overflow-x-auto border border-slate-800/80 rounded-xl">
                <table className="w-full text-left border-collapse" id="staff-table">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-900/60 text-slate-500 text-[10px] uppercase font-bold tracking-wider">
                      <th className="p-3">User Name</th>
                      <th className="p-3">Role</th>
                      <th className="p-3">Assigned At</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {tournament.staff?.map((staffMember) => (
                      <tr key={staffMember.userId} className="hover:bg-slate-900/30 text-xs text-slate-300">
                        <td className="p-3 font-semibold text-slate-100 flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${staffMember.role === StaffRole.OWNER ? "bg-amber-400 animate-pulse" : "bg-emerald-400"}`} />
                          {staffMember.userName}
                          {staffMember.userId === currentUser?.id && (
                            <span className="text-[9px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded">You</span>
                          )}
                        </td>
                        <td className="p-3">
                          {staffMember.role === StaffRole.OWNER ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-900/20 text-amber-300 border border-amber-800/50">
                              OWNER
                            </span>
                          ) : (
                            <select
                              className="text-xs px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-200 focus:outline-none focus:border-blue-500"
                              value={staffMember.role}
                              onChange={(e) => handleUpdateStaffRole(staffMember.userId, e.target.value as StaffRole)}
                            >
                              <option value={StaffRole.ADMIN}>ADMIN</option>
                              <option value={StaffRole.MODERATOR}>MODERATOR</option>
                              <option value={StaffRole.SCOREKEEPER}>SCOREKEEPER</option>
                              <option value={StaffRole.VIEWER}>VIEWER</option>
                            </select>
                          )}
                        </td>
                        <td className="p-3 text-slate-500 font-mono text-[10px]">
                          {new Date(staffMember.assignedAt).toLocaleDateString()}
                        </td>
                        <td className="p-3 text-right space-x-2">
                          {staffMember.role !== StaffRole.OWNER && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleTransferOwnership(staffMember.userId)}
                                className="px-2 py-1 text-[10px] font-bold bg-amber-700 hover:bg-amber-800 text-white rounded transition"
                                title="Transfer Ownership (Demotes you to Admin)"
                              >
                                Transfer Ownership
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveStaffMember(staffMember.userId)}
                                className="px-2 py-1 text-[10px] font-bold bg-red-950 hover:bg-red-900 text-red-200 rounded border border-red-900/60 transition"
                              >
                                Remove
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* DISPUTES RESOLUTION CENTER TAB */}
        {activeTab === 'disputes' && (
          <div id="disputes-tab-content" className="w-full">
            <DisputeResolutionCenter
              tournament={tournament}
              currentUser={currentUser}
              onSystemLog={onSystemLog}
              onUpdateTournament={onUpdateTournament}
              isOrganizer={isOrganizer}
            />
          </div>
        )}

        {/* 6. SETTINGS (Strict match with requirements) */}
        {activeTab === 'settings' && (isOrganizer || isOwner) && (
          <div className="max-w-xl mx-auto border border-slate-800 bg-slate-950 p-6 rounded-2xl space-y-6" id="settings-tab-content">
            <div className="text-left">
              <h3 className="text-slate-100 text-sm font-bold">Tournament Settings</h3>
              <p className="text-xs text-slate-400 font-sans mt-0.5 leading-relaxed">
                Configure tournament details, export local backups, or permanently delete this bracket.
              </p>
            </div>

            {/* Locked values notice banner */}
            {status !== TournamentStatus.SETUP && (
              <div className="p-4 bg-blue-950/20 border border-blue-900/50 rounded-2xl text-left text-blue-300 space-y-1">
                <span className="text-xs font-bold font-sans flex items-center gap-1.5">
                  🔒 Structural Rules Locked
                </span>
                <p className="text-[11px] font-sans text-blue-400 leading-relaxed">
                  Because the tournament bracket is generated and active, structural configurations (Format, Game, Team/Individual, Engine) are locked to maintain bracket schema consistency. Reset the bracket or revert to Setup mode to modify these values.
                </p>
              </div>
            )}

            <div className="space-y-6">
              
              {/* 1. RENAME TOURNAMENT */}
              {(isOrganizer || isOwner) && (
                <form 
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!verifyPermission('edit')) return;
                    if (!tourneyName.trim()) return;
                    const updated = {
                      ...tournament,
                      name: tourneyName.trim()
                    };
                    onUpdateTournament(updated);
                    onSystemLog(`Renamed tournament to "${tourneyName.trim()}"`);
                    alert("Tournament renamed successfully!");
                  }} 
                  className="p-4 rounded-xl border border-slate-850 bg-slate-900/10 space-y-3 text-left"
                >
                  <div>
                    <h4 className="text-xs font-bold text-slate-200">Rename Tournament</h4>
                    <p className="text-[10px] text-slate-500 font-sans mt-0.5">
                      Update the public display title of this tournament instantly.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={tourneyName}
                      onChange={(e) => setTourneyName(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-600 transition"
                      required
                      placeholder="Tournament name"
                    />
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-blue-700 hover:bg-blue-800 rounded-lg text-xs font-bold text-white transition cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </form>
              )}

              {/* ROUND ROBIN LEAGUE CONFIGURATION */}
              {(isOrganizer || isOwner) && tournament.format === TournamentFormat.ROUND_ROBIN && (
                <form 
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!verifyPermission('edit')) return;
                    const updated = {
                      ...tournament,
                      promotedSlots: Number(promotedSlotsInput),
                      playoffSlots: Number(playoffSlotsInput),
                      relegatedSlots: Number(relegatedSlotsInput)
                    };
                    onUpdateTournament(updated);
                    onSystemLog(`Updated Round Robin slots config: Promoted: ${promotedSlotsInput}, Playoffs: ${playoffSlotsInput}, Relegated: ${relegatedSlotsInput}`);
                    alert("Round Robin qualification rules updated successfully!");
                  }} 
                  className="p-4 rounded-xl border border-slate-850 bg-slate-900/10 space-y-4 text-left"
                >
                  <div>
                    <h4 className="text-xs font-bold text-slate-200">League Qualification Rules</h4>
                    <p className="text-[10px] text-slate-500 font-sans mt-0.5">
                      Configure the number of promotion, playoff, and relegation slots to highlight on the standings table.
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-[9px] font-mono font-bold text-slate-400 uppercase">Promoted Slots</label>
                      <input
                        type="number"
                        min="0"
                        value={promotedSlotsInput}
                        onChange={(e) => setPromotedSlotsInput(Math.max(0, parseInt(e.target.value) || 0))}
                        className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-600 transition"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] font-mono font-bold text-slate-400 uppercase">Playoff Slots</label>
                      <input
                        type="number"
                        min="0"
                        value={playoffSlotsInput}
                        onChange={(e) => setPlayoffSlotsInput(Math.max(0, parseInt(e.target.value) || 0))}
                        className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-600 transition"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] font-mono font-bold text-slate-400 uppercase">Relegated Slots</label>
                      <input
                        type="number"
                        min="0"
                        value={relegatedSlotsInput}
                        onChange={(e) => setRelegatedSlotsInput(Math.max(0, parseInt(e.target.value) || 0))}
                        className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-600 transition"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-1.5 bg-blue-700 hover:bg-blue-800 rounded-lg text-xs font-bold text-white transition cursor-pointer text-center"
                  >
                    Save Qualification Rules
                  </button>
                </form>
              )}

              {/* SINGLE-STAGE ROUND ROBIN TIEBREAKER RULES */}
              {(isOrganizer || isOwner) && tournament.format === TournamentFormat.ROUND_ROBIN && (
                <form
                  onSubmit={handleSaveSingleStageTiebreakers}
                  className="p-4 rounded-xl border border-slate-850 bg-slate-900/10 space-y-4 text-left"
                  id="settings-single-rr-tiebreakers-form"
                >
                  <RoundRobinTiebreakerSelector
                    value={singleRoundRobinTiebreakers}
                    onChange={setSingleRoundRobinTiebreakers}
                    disabled={status === TournamentStatus.COMPLETED || Boolean(tournament.isArchived)}
                    idPrefix="settings-single-rr"
                  />
                  {tiebreakerSaveStatus?.target === "single" && (
                    <div
                      className={`p-2.5 rounded-lg border text-[11px] ${
                        tiebreakerSaveStatus.type === "success"
                          ? "bg-emerald-950/30 border-emerald-800/70 text-emerald-300"
                          : "bg-red-950/30 border-red-800/70 text-red-300"
                      }`}
                    >
                      {tiebreakerSaveStatus.message}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={
                      savingTiebreakersTarget === "single" ||
                      status === TournamentStatus.COMPLETED ||
                      Boolean(tournament.isArchived)
                    }
                    className="w-full py-2 bg-blue-700 hover:bg-blue-800 disabled:bg-slate-800 disabled:text-slate-400 rounded-lg text-xs font-bold text-white transition cursor-pointer text-center"
                    id="btn-save-single-rr-tiebreakers"
                  >
                    {savingTiebreakersTarget === "single"
                      ? "Saving Tiebreaker Rules..."
                      : "Save Tiebreaker Rules"}
                  </button>
                </form>
              )}

              {/* MULTI-STAGE ROUND ROBIN TIEBREAKER RULES (PER STAGE INDEPENDENTLY) */}
              {(isOrganizer || isOwner) &&
                tournament.format === TournamentFormat.MULTI_STAGE &&
                Array.isArray(tournament.stages) &&
                tournament.stages.some((st) => st.format === TournamentFormat.ROUND_ROBIN) && (
                  <div
                    className="p-4 rounded-xl border border-slate-850 bg-slate-900/10 space-y-4 text-left"
                    id="settings-multistage-rr-tiebreakers"
                  >
                    <div>
                      <h4 className="text-xs font-bold text-slate-200">
                        Stage Round Robin Tiebreaker Rules
                      </h4>
                      <p className="text-[10px] text-slate-500 font-sans mt-0.5">
                        Configure ordered tiebreaker criteria independently for each Round Robin stage.
                      </p>
                    </div>
                    <div className="space-y-4">
                      {tournament.stages.map((st, idx) => {
                        if (st.format !== TournamentFormat.ROUND_ROBIN) return null;
                        const isStageLocked =
                          st.status === TournamentStatus.COMPLETED ||
                          status === TournamentStatus.COMPLETED ||
                          Boolean(tournament.isArchived);
                        const settingsTarget = `settings-stage-${st.id}`;
                        return (
                          <div
                            key={st.id}
                            className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/40 p-3"
                            id={`settings-rr-stage-card-${st.id}`}
                          >
                            <RoundRobinTiebreakerSelector
                              value={stageTiebreakersById[st.id] ?? getStageTiebreakers(st)}
                              onChange={(next) =>
                                setStageTiebreakersById((prev) => ({
                                  ...prev,
                                  [st.id]: next,
                                }))
                              }
                              disabled={isStageLocked}
                              stageLabel={`Stage ${st.order ?? idx + 1}: ${st.name}`}
                              idPrefix={`settings-stage-${st.id}-rr`}
                              compact={true}
                            />
                            {tiebreakerSaveStatus?.target === settingsTarget && (
                              <div
                                className={`p-2.5 rounded-lg border text-[11px] ${
                                  tiebreakerSaveStatus.type === "success"
                                    ? "bg-emerald-950/30 border-emerald-800/70 text-emerald-300"
                                    : "bg-red-950/30 border-red-800/70 text-red-300"
                                }`}
                              >
                                {tiebreakerSaveStatus.message}
                              </div>
                            )}
                            <button
                              type="button"
                              disabled={savingTiebreakersTarget === settingsTarget || isStageLocked}
                              onClick={() => void handleSaveStageTiebreakers(st.id, settingsTarget)}
                              className="w-full py-2 bg-blue-700 hover:bg-blue-800 disabled:bg-slate-800 disabled:text-slate-400 rounded-lg text-xs font-bold text-white transition cursor-pointer text-center"
                              id={`btn-save-settings-stage-rr-${st.id}`}
                            >
                              {isStageLocked
                                ? `🔒 ${st.name} Tiebreakers Locked`
                                : savingTiebreakersTarget === settingsTarget
                                ? `Saving ${st.name}...`
                                : `Save ${st.name} Tiebreakers`}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

              {/* MEDIA BRANDING & ASSETS */}
              {(isOrganizer || isOwner) && (
                <div className="p-4 rounded-xl border border-slate-850 bg-slate-900/10 space-y-4 text-left" id="media-branding-settings-block">
                  <div>
                    <h4 className="text-xs font-bold text-slate-200">Media & Branding</h4>
                    <p className="text-[10px] text-slate-500 font-sans mt-0.5">
                      Upload branding assets to personalize your public tournament board.
                    </p>
                  </div>

                  {/* Tournament Banner */}
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-sans block">
                      Tournament Banner
                    </label>
                    {tournament.bannerUrl ? (
                      <div className="relative rounded-lg overflow-hidden border border-slate-800 bg-slate-950 p-2 animate-fadeIn">
                        <img src={tournament.bannerUrl} alt="Tournament Banner" className="max-h-24 w-full object-cover rounded" />
                        <button
                          type="button"
                          onClick={() => {
                            if (!verifyPermission('edit')) return;
                            onUpdateTournament({ ...tournament, bannerUrl: "" });
                            onSystemLog("Removed tournament banner");
                          }}
                          className="absolute top-2.5 right-2.5 rounded-md bg-red-700/90 p-1.5 text-white hover:bg-red-800 transition cursor-pointer"
                          title="Remove Banner"
                        >
                          <Trash className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <MediaUploadZone
                        storagePath={`banners/tournaments/${tournament.id}/banner`}
                        onUploadSuccess={(url) => {
                          if (!verifyPermission('edit')) return;
                          onUpdateTournament({ ...tournament, bannerUrl: url });
                          onSystemLog("Uploaded new tournament banner");
                        }}
                        label="Upload Tournament Banner"
                        maxSizeMB={5}
                      />
                    )}
                  </div>

                  {/* Branding Logo */}
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-sans block">
                      Organizer Branding Logo
                    </label>
                    {tournament.brandingLogoUrl ? (
                      <div className="relative rounded-lg overflow-hidden border border-slate-800 bg-slate-950 p-2 flex items-center justify-between animate-fadeIn">
                        <img src={tournament.brandingLogoUrl} alt="Branding Logo" className="max-h-16 object-contain rounded" />
                        <button
                          type="button"
                          onClick={() => {
                            if (!verifyPermission('edit')) return;
                            onUpdateTournament({ ...tournament, brandingLogoUrl: "" });
                            onSystemLog("Removed organizer branding logo");
                          }}
                          className="rounded-md bg-red-700/90 p-1.5 text-white hover:bg-red-800 transition cursor-pointer"
                          title="Remove Logo"
                        >
                          <Trash className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <MediaUploadZone
                        storagePath={`branding/tournaments/${tournament.id}/logo`}
                        onUploadSuccess={(url) => {
                          if (!verifyPermission('edit')) return;
                          onUpdateTournament({ ...tournament, brandingLogoUrl: url });
                          onSystemLog("Uploaded organizer branding logo");
                        }}
                        label="Upload Organizer Logo (Square)"
                        isThumbnail={true}
                        maxSizeMB={2}
                      />
                    )}
                  </div>
                </div>
              )}

              {/* EDIT GAME RULES */}
              {(isOrganizer || isOwner) && (
                <form 
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (status !== TournamentStatus.SETUP || hasBrackets) {
                      alert("Cannot update settings: Tournament rules are locked once brackets have been generated.");
                      return;
                    }
                    if (!verifyPermission('edit')) return;
                    const finalGameName = editGameSelect === "Custom" ? editCustomGame.trim() : editGameSelect;
                    const canonical = resolveGameRules(
                      finalGameName,
                      editCategorySelect,
                      editGameSelect === "Custom" ? (editScoreRuleSelect === "BEST_OF_SERIES") : undefined,
                      editGameSelect === "Custom" ? editMatchFormatSelect : undefined
                    );

                    const updatedSupportsBestOf = canonical.supportsBestOf;
                    const updatedScoreRule = editGameSelect === "Custom" ? editScoreRuleSelect : canonical.scoreRule;
                    const updatedDefaultMatchFormat = updatedSupportsBestOf
                      ? (editMatchFormatSelect === "Single Match" ? canonical.defaultMatchFormat : editMatchFormatSelect)
                      : "Single Match";
                    const finalCategory = canonical.category;

                    const updated = {
                      ...tournament,
                      game: finalGameName,
                      category: finalCategory,
                      supportsBestOf: updatedSupportsBestOf,
                      scoreRule: updatedScoreRule,
                      defaultMatchFormat: updatedDefaultMatchFormat,
                      useBO5GrandFinal: updatedSupportsBestOf ? editUseBO5GrandFinal : false
                    };
                    onUpdateTournament(updated);
                    onSystemLog(`Updated tournament game rules for "${name}" to game: ${finalGameName}, category: ${finalCategory}, scoring system: ${updatedScoreRule}`);
                    alert("Game rules updated successfully!");
                  }}
                  className="p-4 rounded-xl border border-slate-850 bg-slate-900/10 space-y-4 text-left"
                >
                  <div>
                    <h4 className="text-xs font-bold text-slate-200">Configure Game & Series Rules</h4>
                    <p className="text-[10px] text-slate-500 font-sans mt-0.5">
                      Change category, game selection, series length, and grand final format.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[9px] font-mono font-bold text-slate-400 uppercase">Category</label>
                      <select
                        value={editCategorySelect}
                        disabled={status !== TournamentStatus.SETUP || hasBrackets}
                        onChange={(e) => {
                          const cat = e.target.value as "SPORTS" | "ESPORTS" | "Sports" | "Esports";
                          setEditCategorySelect(cat);
                          const firstGame = (cat === "Esports" || cat === "ESPORTS") ? "Valorant" : "Football";
                          setEditGameSelect(firstGame);
                          const meta = getGameMeta(firstGame);
                          if (meta) {
                            setEditMatchFormatSelect(meta.defaultMatchFormat);
                            setEditScoreRuleSelect(meta.scoreRule);
                            if (!meta.supportsBestOf) {
                              setEditUseBO5GrandFinal(false);
                            }
                          }
                        }}
                        className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-blue-600 transition disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        <option value="ESPORTS">Esports</option>
                        <option value="SPORTS">Sports</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-mono font-bold text-slate-400 uppercase">Game / Sport</label>
                      <select
                        value={editGameSelect}
                        disabled={status !== TournamentStatus.SETUP || hasBrackets}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditGameSelect(val);
                          if (val !== "Custom") {
                            const meta = getGameMeta(val, editCategorySelect);
                            if (meta) {
                              setEditMatchFormatSelect(meta.defaultMatchFormat);
                              setEditScoreRuleSelect(meta.scoreRule);
                              if (!meta.supportsBestOf) {
                                setEditUseBO5GrandFinal(false);
                              }
                            }
                          }
                        }}
                        className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-blue-600 transition disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {(editCategorySelect === "Esports" || editCategorySelect === "ESPORTS") ? (
                          <>
                            {gameCatalog.filter(g => gameMatchesCategory(g, "Esports")).map(g => (
                              <option key={g.id} value={g.name}>{g.name}</option>
                            ))}
                            <option value="Custom">Custom Esports Game...</option>
                          </>
                        ) : (
                          <>
                            {gameCatalog.filter(g => gameMatchesCategory(g, "Sports") || gameMatchesCategory(g, "Board Games") || gameMatchesCategory(g, "Card Games")).map(g => (
                              <option key={g.id} value={g.name}>{g.name}</option>
                            ))}
                            <option value="Custom">Custom Sport / Board Game...</option>
                          </>
                        )}
                      </select>
                    </div>

                    {editGameSelect === "Custom" && (
                      <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[9px] font-mono font-bold text-slate-400 uppercase">Custom Game Name</label>
                          <input
                            type="text"
                            value={editCustomGame}
                            disabled={status !== TournamentStatus.SETUP || hasBrackets}
                            onChange={(e) => setEditCustomGame(e.target.value)}
                            className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-blue-600 transition disabled:opacity-60 disabled:cursor-not-allowed"
                            required
                            placeholder="e.g. League of Legends"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[9px] font-mono font-bold text-slate-400 uppercase">Scoring System Rule</label>
                          <select
                            value={editScoreRuleSelect}
                            disabled={status !== TournamentStatus.SETUP || hasBrackets}
                            onChange={(e) => {
                              const val = e.target.value as ScoreRule;
                              setEditScoreRuleSelect(val);
                            }}
                            className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-blue-600 transition disabled:opacity-60 disabled:cursor-not-allowed"
                          >
                            <option value="BEST_OF_SERIES">BEST_OF_SERIES</option>
                            <option value="NUMERIC_SCORE">NUMERIC_SCORE</option>
                            <option value="BRACKET_WINNER_ONLY">BRACKET_WINNER_ONLY</option>
                          </select>
                        </div>
                      </div>
                    )}

                    {/* Best of dropdown (only if the game supports it) */}
                    {(editGameSelect === "Custom" ? editScoreRuleSelect === "BEST_OF_SERIES" : (getGameMeta(editGameSelect)?.supportsBestOf ?? false)) && (
                      <div className="space-y-1">
                        <label className="text-[9px] font-mono font-bold text-slate-400 uppercase">Match Series Format</label>
                        <select
                          value={editMatchFormatSelect === "Single Match" ? "BO3" : editMatchFormatSelect}
                          disabled={status !== TournamentStatus.SETUP || hasBrackets}
                          onChange={(e) => setEditMatchFormatSelect(e.target.value as any)}
                          className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-blue-600 transition disabled:opacity-60 disabled:cursor-not-allowed"
                          id="edit-match-series-format"
                        >
                          <option value="BO1">Best of 1 (BO1)</option>
                          <option value="BO3">Best of 3 (BO3)</option>
                          <option value="BO5">Best of 5 (BO5)</option>
                        </select>
                      </div>
                    )}

                    {(editGameSelect === "Custom" ? editScoreRuleSelect === "BEST_OF_SERIES" : (getGameMeta(editGameSelect)?.supportsBestOf ?? false)) && (
                      <div className="flex items-center gap-2 pt-5">
                        <input
                          type="checkbox"
                          id="edit-use-bo5-grand-final"
                          checked={editUseBO5GrandFinal}
                          disabled={status !== TournamentStatus.SETUP || hasBrackets}
                          onChange={(e) => setEditUseBO5GrandFinal(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-800 bg-slate-950 text-blue-600 focus:ring-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                        />
                        <label htmlFor="edit-use-bo5-grand-final" className="text-xs font-bold text-slate-200 cursor-pointer">
                          BO5 Grand Final
                        </label>
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={status !== TournamentStatus.SETUP || hasBrackets}
                    className="w-full py-2 bg-blue-700 hover:bg-blue-800 disabled:bg-slate-800 disabled:text-slate-400 rounded-lg text-xs font-bold text-white transition cursor-pointer"
                  >
                    {(status !== TournamentStatus.SETUP || hasBrackets) ? "🔒 Structural Rules Locked" : "Save Game Settings"}
                  </button>
                </form>
              )}

              {/* 2. EXPORT & IMPORT BACKUPS */}
              <div className="p-4 rounded-xl border border-slate-850 bg-slate-900/10 space-y-3 text-left">
                <div>
                  <h4 className="text-xs font-bold text-slate-200">Tournament Backups</h4>
                  <p className="text-[10px] text-slate-500 font-sans mt-0.5">
                    Download your tournament snapshot as a JSON file, or restore it to sync data and results across sessions.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    onClick={handleExportBackup}
                    className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-850 border border-slate-800 py-2 px-4 text-xs font-bold text-slate-300 transition cursor-pointer"
                    id="action-export-backup"
                    title="Export participants, brackets, configuration, and results as a JSON file"
                    type="button"
                  >
                    <Download className="h-3.5 w-3.5 text-blue-400" />
                    <span>Export JSON Backup</span>
                  </button>

                  <button
                    onClick={handleImportBackupClick}
                    className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-850 border border-slate-800 py-2 px-4 text-xs font-bold text-slate-300 transition cursor-pointer"
                    id="action-import-backup"
                    title="Restore tournament configuration and match progress from a previous JSON backup"
                    type="button"
                  >
                    <Upload className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Import JSON Backup</span>
                  </button>
                </div>
              </div>

              {/* 3. RESET TOURNAMENT BRACKET */}
              {isOwner && (
                ((status === TournamentStatus.SETUP || status === TournamentStatus.LIVE) && hasRounds && !anyMatchReported) ||
                (status === TournamentStatus.LIVE && !hasRounds)
              ) && (
                <div className="p-4 rounded-xl border border-amber-950 bg-amber-950/10 space-y-3 text-left">
                  <div>
                    <h4 className="text-xs font-bold text-amber-400">
                      {hasRounds ? "Reset Bracket & Restart" : "Unlock & Revert to Setup"}
                    </h4>
                    <p className="text-[10px] text-slate-500 font-sans mt-0.5">
                      {hasRounds 
                        ? "Reset matches, clear recorded scores, and restart registration. Use this if you need to reorganize participants. This action is irreversible."
                        : "This tournament is in Live mode without an active bracket. Reverting to Setup unlocks participant management, registrations, and bracket generation."
                      }
                    </p>
                  </div>
                  <button
                    onClick={handleResetTournament}
                    className="w-full sm:w-auto flex items-center justify-center gap-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 py-2 px-4 text-xs font-bold text-white transition cursor-pointer font-sans"
                    id="action-reset-tournament"
                    title={hasRounds ? "Reset all bracket match scores, schedules, and revert status back to Setup" : "Unlock tournament and revert status back to Setup"}
                    type="button"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-white" />
                    <span>{hasRounds ? "Reset Tournament" : "Revert to Setup"}</span>
                  </button>
                </div>
              )}

              {/* 4. DELETE TOURNAMENT */}
              {isOwner && (
                <div className="p-4 rounded-xl border border-red-950 bg-red-950/10 space-y-3 text-left">
                  <div>
                    <h4 className="text-xs font-bold text-red-400">Delete Tournament</h4>
                    <p className="text-[10px] text-slate-500 font-sans mt-0.5">
                      Permanently delete this tournament and erase all match results and participant registries. This action is irreversible.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      if (!verifyPermission('delete')) return;
                      const isLive = tournament.status === TournamentStatus.LIVE;
                      const description = isLive
                        ? `Are you absolutely sure you want to permanently delete "${tournament.name}"? This tournament is currently LIVE. Deleting it will permanently remove all matches, registrations, scores, and related tournament data. This action cannot be undone.`
                        : `Are you absolutely sure you want to permanently delete "${tournament.name}"? This will erase all match results, brackets, and participant registries. This action cannot be undone.`;

                      setConfirmModal({
                        isOpen: true,
                        title: isLive ? "Delete Live Tournament Permanently?" : "Delete Tournament Permanently?",
                        description,
                        confirmText: "Delete Tournament",
                        isDestructive: true,
                        onConfirm: async () => {
                          try {
                            await onDeleteTournament(tournament.id);
                            onBack();
                            setConfirmModal(prev => ({ ...prev, isOpen: false }));
                          } catch (err: any) {
                            console.error("[TournamentDetails] Deletion failed:", err);
                            // Preserve existing UI state, keep tournament visible, close modal
                            setConfirmModal(prev => ({ ...prev, isOpen: false }));
                          }
                        }
                      });
                    }}
                    className="w-full sm:w-auto flex items-center justify-center gap-1.5 rounded-lg bg-red-700 hover:bg-red-800 py-2 px-4 text-xs font-bold text-white transition cursor-pointer font-sans"
                    id="action-delete-tournament"
                    type="button"
                  >
                    <Trash className="h-3.5 w-3.5" />
                    <span>Delete Tournament</span>
                  </button>
                </div>
              )}

            </div>
          </div>
        )}

        {/* TOURNAMENT MULTI-STAGE PLANNING */}
        {activeTab === 'planning' && isOrganizer && (
          <TournamentPlanningSection
            tournament={tournament}
            currentUser={currentUser}
            onUpdateTournament={onUpdateTournament}
            onSystemLog={onSystemLog}
            teams={teams}
          />
        )}

        {/* 7. OPERATIONS CENTER */}
        {activeTab === 'operations' && isOrganizer && (
          <TournamentOperationsCenter
            tournament={tournament}
            onUpdateTournament={onUpdateTournament}
            onSystemLog={onSystemLog}
            currentUser={currentUser}
            setActiveTab={setActiveTab}
          />
        )}

        {/* MATCH OFFICIALS WORKFORCE HUB */}
        {activeTab === 'officials' && isOrganizer && (
          <OfficialManagementPanel
            tournament={tournament}
            onUpdateTournament={onUpdateTournament}
            onSystemLog={onSystemLog}
            currentUser={currentUser}
          />
        )}

      </div>

      {/* Reusable Confirmation Modal */}
      <ConfirmationModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        description={confirmModal.description}
        confirmText={confirmModal.confirmText}
        isDestructive={confirmModal.isDestructive}
        onConfirm={confirmModal.onConfirm}
        onCancel={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
      />

      {/* Bracket Sizing & Generation Confirmation Modal */}
      {showGenerationConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl space-y-6 text-left transform scale-100 transition-all font-sans"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 bg-blue-500/10 text-blue-400 border border-blue-900/30">
                  <Play className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-100 font-sans leading-tight">
                    Confirm Bracket Generation
                  </h3>
                  <p className="text-[11px] text-slate-500 font-sans mt-0.5">
                    Ready to start {tournament.name}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-slate-950/50 rounded-xl p-4 border border-slate-850 space-y-3 font-sans">
              <div className="flex justify-between items-center text-xs pb-2 border-b border-slate-850">
                <span className="text-slate-400 font-medium">Approved Participants:</span>
                <span className="font-bold text-slate-100 font-mono bg-slate-900 px-2 py-0.5 rounded border border-slate-800">{generationStats.approvedCount}</span>
              </div>
              <div className="flex justify-between items-center text-xs pb-2 border-b border-slate-850">
                <span className="text-slate-400 font-medium">Auto-calculated Bracket Size:</span>
                <span className="font-bold text-blue-400 font-mono bg-slate-900 px-2 py-0.5 rounded border border-slate-800">{generationStats.nearestPowerOfTwo} competitors</span>
              </div>
              <div className="flex justify-between items-center text-xs pb-2 border-b border-slate-850">
                <span className="text-slate-400 font-medium">BYEs to Insert (Round 1):</span>
                <span className="font-bold text-amber-400 font-mono bg-slate-900 px-2 py-0.5 rounded border border-slate-800">{generationStats.byes}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400 font-medium">Format:</span>
                <span className="font-bold text-slate-200 font-mono bg-slate-900 px-2 py-0.5 rounded border border-slate-800">{format}</span>
              </div>
            </div>

            <p className="text-xs text-slate-400 font-sans leading-relaxed">
              Generating the bracket will finalize registrations and advance the tournament to <span className="text-emerald-400 font-semibold font-mono">LIVE</span>. This action cannot be undone.
            </p>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-2">
              <button
                onClick={() => setShowGenerationConfirm(false)}
                className="w-full sm:w-auto h-11 px-5 bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 text-xs font-semibold rounded-xl transition cursor-pointer"
                type="button"
              >
                Cancel
              </button>
              <button
                onClick={() => executeBracketGeneration()}
                className="w-full sm:w-auto h-11 px-5 text-xs font-bold text-white rounded-xl transition cursor-pointer shadow-lg bg-blue-700 hover:bg-blue-800 shadow-blue-950/20"
                type="button"
              >
                Generate Bracket
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Extend Registration Modal */}
      {isExtendModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4" id="extend-registration-modal">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950 p-6 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between border-b border-slate-900 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-sky-400" />
                <h3 className="text-base font-bold text-slate-100 font-sans tracking-tight">Extend Registration Deadline</h3>
              </div>
              <button
                onClick={() => setIsExtendModalOpen(false)}
                className="text-slate-400 hover:text-white font-mono text-xs font-bold p-1 rounded hover:bg-slate-900 transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 font-sans text-sm">
              <div className="space-y-1.5">
                <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400 block">
                  New Closing Date
                </label>
                <input
                  type="date"
                  value={extendNewDate}
                  onChange={(e) => setExtendNewDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs text-slate-200 outline-none focus:border-blue-600 transition font-mono"
                  id="extend-closing-date-input"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-400 block">
                  Reason for Extension (Optional)
                </label>
                <textarea
                  value={extendReason}
                  onChange={(e) => setExtendReason(e.target.value)}
                  placeholder="e.g. Extending deadline to fill remaining slots."
                  rows={3}
                  className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs text-slate-200 outline-none focus:border-blue-600 transition"
                  id="extend-reason-input"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-2">
                <button
                  onClick={() => setIsExtendModalOpen(false)}
                  className="w-full sm:w-auto h-10 px-4 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 text-xs font-semibold rounded-xl transition cursor-pointer"
                  type="button"
                >
                  Cancel
                </button>
                <button
                  onClick={async () => {
                    const parts = extendNewDate.split('-');
                    if (parts.length === 3) {
                      const year = parseInt(parts[0], 10);
                      const month = parseInt(parts[1], 10) - 1;
                      const day = parseInt(parts[2], 10);
                      const targetDate = new Date(year, month, day, 23, 59, 59, 999);
                      if (targetDate.getTime() <= Date.now()) {
                        alert("The closing date must be a future date.");
                        return;
                      }
                      
                      const isoDate = targetDate.toISOString();
                      const updated = {
                        ...tournament,
                        registrationEndDate: extendNewDate,
                        isRegistrationOpen: true,
                        lifecycleState: 'REGISTRATION_OPEN' as const
                      };
                      try {
                        await onUpdateTournament(updated, {
                          status: "REGISTRATION_OPEN",
                          settings: {
                            registrationEnd: isoDate
                          }
                        });
                        onSystemLog("Registration extended by organizer");
                        setIsExtendModalOpen(false);
                        alert("Registration deadline successfully extended!");
                      } catch (err: any) {
                        console.error("Failed to extend registration:", err);
                        alert(err?.message || "Failed to extend registration deadline. Please try again.");
                      }
                    } else {
                      alert("Please select a valid closing date.");
                    }
                  }}
                  className="w-full sm:w-auto h-10 px-4 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition cursor-pointer shadow-lg shadow-blue-950/20"
                  type="button"
                  id="btn-confirm-extend-reg"
                >
                  Confirm Extension
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
