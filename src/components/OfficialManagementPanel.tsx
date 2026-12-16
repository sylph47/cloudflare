/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { MatchOfficial, getOfficials, saveOfficials, getOfficialWorkload, assignOfficialToMatch, getAllMatchesFromTournament, calculateAverageRating, formatOfficialRole, isTournamentClosed } from "./officialAssignments";
import { OfficialPerformanceCard } from "./OfficialPerformanceCard";
import { OfficialAssignmentBoard } from "./OfficialAssignmentBoard";
import { Tournament, Match, MatchStatus } from "../types";
import { isOnlineOrEsportsTournament } from "../utils/tournamentResourceRules";
import { isShowcaseModeActive, clearAllDemoCaches } from "../demo/showcaseManager";
import { officialService } from "../services/api/official.service";
import { 
  Users, 
  Search, 
  Sparkles, 
  Shield, 
  HelpCircle, 
  Grid, 
  Kanban,
  CheckCircle2,
  X,
  UserCheck,
  Award,
  BookOpen,
  Info,
  Sliders,
  Zap,
  Play,
  Star,
  AlertCircle,
  RefreshCw,
  Loader2,
  UserPlus,
  Mail,
  Send,
  Copy,
  Check,
  RotateCw,
  Ban,
  Trash2,
  ExternalLink,
  Smartphone,
  AlertTriangle
} from "lucide-react";
import { OfficialInvitationItem } from "../services/api/official.service";

interface OfficialManagementPanelProps {
  tournament: Tournament;
  onUpdateTournament: (updated: Tournament) => void;
  currentUser?: any;
  onSystemLog?: (text: string) => void;
}

export const OfficialManagementPanel: React.FC<OfficialManagementPanelProps> = ({
  tournament,
  onUpdateTournament,
  currentUser,
  onSystemLog
}) => {
  const isOnline = isOnlineOrEsportsTournament(tournament);
  const isShowcase = isShowcaseModeActive(currentUser, tournament);
  const tourneyClosed = isTournamentClosed(tournament);

  const [officials, setOfficials] = React.useState<MatchOfficial[]>(() => {
    if (isShowcase) {
      return getOfficials({ isShowcase: true, currentUser, tournament });
    }
    return [];
  });
  const [isLoading, setIsLoading] = React.useState<boolean>(!isShowcase);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [activeTab, setActiveTab] = React.useState<'directory' | 'invitations' | 'kanban'>('directory');
  
  // Selection states for assignment/reassignment modals
  const [assigningOfficial, setAssigningOfficial] = React.useState<MatchOfficial | null>(null);
  const [reassigningOfficial, setReassigningOfficial] = React.useState<MatchOfficial | null>(null);
  const [selectedHistoryOfficial, setSelectedHistoryOfficial] = React.useState<MatchOfficial | null>(null);
  const [toastMessage, setToastMessage] = React.useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);

  // Referee Invitations State
  const [invitations, setInvitations] = React.useState<OfficialInvitationItem[]>([]);
  const [isLoadingInvitations, setIsLoadingInvitations] = React.useState<boolean>(false);
  const [invitationsError, setInvitationsError] = React.useState<string | null>(null);

  // Add Official Modal State (Selecting existing platform referee)
  const [isAddOfficialOpen, setIsAddOfficialOpen] = React.useState<boolean>(false);
  const [availableOfficials, setAvailableOfficials] = React.useState<any[]>([]);
  const [isLoadingAvailableOfficials, setIsLoadingAvailableOfficials] = React.useState<boolean>(false);
  const [selectedOfficialUserId, setSelectedOfficialUserId] = React.useState<string>("");
  const [isSubmittingAdd, setIsSubmittingAdd] = React.useState<boolean>(false);
  const [addError, setAddError] = React.useState<string | null>(null);

  // Invite New Official Modal State
  const [isInviteOfficialOpen, setIsInviteOfficialOpen] = React.useState<boolean>(false);
  const [inviteName, setInviteName] = React.useState<string>("");
  const [inviteEmail, setInviteEmail] = React.useState<string>("");
  const [invitePhone, setInvitePhone] = React.useState<string>("");
  const [isSubmittingInvite, setIsSubmittingInvite] = React.useState<boolean>(false);
  const [inviteError, setInviteError] = React.useState<string | null>(null);
  const [createdInviteResult, setCreatedInviteResult] = React.useState<{
    invitation: OfficialInvitationItem;
    inviteCode: string;
    webAcceptUrl: string;
    androidDeepLink: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);

  // Load officials from authoritative data source
  const loadOfficialsData = React.useCallback(async () => {
    if (isShowcase) {
      setIsLoading(false);
      setLoadError(null);
      setOfficials(getOfficials({ isShowcase: true, currentUser, tournament }));
      return;
    }

    // In authenticated Organizer Mode:
    // Strictly clear any lingering demo caches and query real backend API exclusively
    clearAllDemoCaches();
    setIsLoading(true);
    setLoadError(null);
    try {
      const realOfficials = await officialService.getTournamentOfficials(tournament.id);
      setOfficials(realOfficials || []);
    } catch (err: any) {
      console.warn("[OfficialManagementPanel] Failed to fetch real officials:", err?.message || err);
      setLoadError(err?.message || "Failed to load match officials from the backend service.");
      // NEVER fall back to fictional data
      setOfficials([]);
    } finally {
      setIsLoading(false);
    }
  }, [isShowcase, currentUser, tournament.id]);

  // Load invitations from backend API
  const loadInvitationsData = React.useCallback(async () => {
    if (isShowcase) {
      setInvitations([]);
      setIsLoadingInvitations(false);
      return;
    }

    setIsLoadingInvitations(true);
    setInvitationsError(null);
    try {
      const realInvitations = await officialService.getTournamentInvitations(tournament.id);
      setInvitations(realInvitations || []);
    } catch (err: any) {
      console.warn("[OfficialManagementPanel] Failed to fetch invitations:", err?.message || err);
      setInvitationsError(err?.message || "Failed to load invitations from backend.");
      setInvitations([]);
    } finally {
      setIsLoadingInvitations(false);
    }
  }, [isShowcase, tournament.id]);

  React.useEffect(() => {
    loadOfficialsData();
    loadInvitationsData();
  }, [loadOfficialsData, loadInvitationsData]);

  // Sync officials only in Showcase Mode
  React.useEffect(() => {
    if (isShowcase) {
      saveOfficials(officials, { isShowcase: true, currentUser, tournament });
    }
  }, [officials, isShowcase, currentUser, tournament]);

  const showToast = (text: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToastMessage({ text, type });
    if (onSystemLog) {
      onSystemLog(`[OFFICIALS] ${text}`);
    }
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  // Status Change handler
  const handleStatusChange = (officialId: string, status: MatchOfficial['status']) => {
    const updated = officials.map(off => {
      if (off.id === officialId) {
        return { ...off, status };
      }
      return off;
    });
    setOfficials(updated);
    showToast(`Status of ${officials.find(o => o.id === officialId)?.name} changed to ${status}`, 'info');
  };

  // Get all active (not completed) matches in this tournament
  const tournamentMatches = React.useMemo(() => {
    return getAllMatchesFromTournament(tournament);
  }, [tournament]);

  // Active matches in this tournament ready for officiating (none once tournament completes/archives)
  const assignableMatches = React.useMemo(() => {
    if (tourneyClosed) return [];
    return tournamentMatches.filter(m => 
      m.playerAName && 
      m.playerBName && 
      m.status !== MatchStatus.COMPLETED
    );
  }, [tournamentMatches, tourneyClosed]);

  // All matches that currently have a referee override
  const refereedMatches = React.useMemo(() => {
    return tournamentMatches.filter(m => !!m.referee);
  }, [tournamentMatches]);

  // Assign an official to a specific match (Match Override)
  const handlePerformAssignment = async (officialName: string, matchId: string) => {
    if (tourneyClosed) {
      showToast("Tournament is completed. Active referee assignments are closed.", 'info');
      return;
    }
    const targetOfficial = officials.find(o => o.name === officialName);
    
    // Persist to real backend API when not in Showcase Mode
    if (!isShowcase) {
      try {
        const officialIdentifier = targetOfficial?.id || officialName;
        await officialService.assignOfficialToMatch(matchId, officialIdentifier);
      } catch (err: any) {
        console.error("[OfficialManagementPanel] Failed to persist official assignment:", err);
        showToast(err?.message || `Failed to assign ${officialName} to match #${matchId} on backend.`, 'error');
        return;
      }
    }

    const updatedTournament = assignOfficialToMatch(tournament, matchId, officialName);
    
    // Automatically change official status to Busy if the match is LIVE, or keep Available
    const targetMatch = tournamentMatches.find(m => m.id === matchId);
    if (targetMatch && targetMatch.status === MatchStatus.LIVE) {
      const updatedOfficials = officials.map(o => {
        if (o.name === officialName) {
          return { ...o, status: 'Busy' as const };
        }
        return o;
      });
      setOfficials(updatedOfficials);
    }

    onUpdateTournament(updatedTournament);
    setAssigningOfficial(null);
    setReassigningOfficial(null);
    showToast(`Set match-specific override: ${officialName} assigned to match #${matchId}`, 'success');
  };

  // Mark match as organizer-managed override
  const handleMarkOrganizerManaged = async (matchId: string) => {
    if (!isShowcase) {
      try {
        await officialService.assignOfficialToMatch(matchId, 'ORGANIZER');
      } catch (err: any) {
        console.error("[OfficialManagementPanel] Failed to mark match organizer-managed:", err);
        showToast(err?.message || "Failed to mark match as organizer-managed.", 'error');
        return;
      }
    }
    const updated = assignOfficialToMatch(tournament, matchId, 'Organizer Managed');
    onUpdateTournament(updated);
    showToast(`Match #${matchId} set to Organizer-Managed (default referees excluded)`, 'info');
  };

  // Reset match override back to tournament-wide default
  const handleResetMatchToDefault = async (matchId: string) => {
    if (!isShowcase) {
      try {
        await officialService.unassignOfficialFromMatch(matchId);
      } catch (err: any) {
        console.error("[OfficialManagementPanel] Failed to reset match to default:", err);
        showToast(err?.message || "Failed to reset match to tournament default.", 'error');
        return;
      }
    }
    const updated = assignOfficialToMatch(tournament, matchId, undefined);
    onUpdateTournament(updated);
    showToast(`Match #${matchId} reset to Tournament Default (all referees eligible)`, 'success');
  };

  // Remove assignment handler
  const handleRemoveAssignment = async (official: MatchOfficial) => {
    const assigned = tournamentMatches.filter(m => m.referee === official.name);

    if (!isShowcase && assigned.length > 0) {
      try {
        await Promise.all(
          assigned.map(m => officialService.unassignOfficialFromMatch(m.id, official.id))
        );
      } catch (err: any) {
        console.error("[OfficialManagementPanel] Failed to unassign official on backend:", err);
        showToast(err?.message || `Failed to unassign ${official.name} on backend.`, 'error');
        return;
      }
    }

    // Find all matches assigned to this official and unassign them
    let updatedTournament = tournament;
    assigned.forEach(m => {
      updatedTournament = assignOfficialToMatch(updatedTournament, m.id, undefined);
    });

    // Reset status back to Available if they were Busy
    const updatedOfficials = officials.map(o => {
      if (o.id === official.id && o.status === 'Busy') {
        return { ...o, status: 'Available' as const };
      }
      return o;
    });

    setOfficials(updatedOfficials);
    onUpdateTournament(updatedTournament);
    showToast(`Cleared all match assignments for ${official.name}`, 'info');
  };

  // Reassignment trigger
  const handlePerformReassignment = async (officialName: string, currentMatchId: string, targetMatchId: string) => {
    const targetOfficial = officials.find(o => o.name === officialName);

    if (!isShowcase) {
      try {
        const officialIdentifier = targetOfficial?.id || officialName;
        await officialService.unassignOfficialFromMatch(currentMatchId, officialIdentifier);
        await officialService.assignOfficialToMatch(targetMatchId, officialIdentifier);
      } catch (err: any) {
        console.error("[OfficialManagementPanel] Failed to reassign official on backend:", err);
        showToast(err?.message || `Failed to reassign ${officialName} on backend.`, 'error');
        return;
      }
    }

    // 1. Clear old match
    let updated = assignOfficialToMatch(tournament, currentMatchId, undefined);
    // 2. Assign new match
    updated = assignOfficialToMatch(updated, targetMatchId, officialName);
    
    onUpdateTournament(updated);
    setReassigningOfficial(null);
    showToast(`Reassigned ${officialName} to match #${targetMatchId}`, 'success');
  };

  // Auto/Bulk Assignment Algorithm (Automated dispatcher)
  const handleBulkAutoAssign = async () => {
    if (tourneyClosed) {
      showToast("Tournament is completed. Active referee assignments are closed.", 'info');
      return;
    }
    const availableRefs = officials.filter(o => o.status === 'Available');
    if (availableRefs.length === 0) {
      showToast("No officials are currently 'Available'. Adjust status first.", 'error');
      return;
    }

    if (assignableMatches.length === 0) {
      showToast("No unassigned matches are ready for referee allocation.", 'info');
      return;
    }

    let currentTournament = tournament;
    let assignedCount = 0;

    // Distribute matches evenly to available refs (Workload optimization)
    for (let idx = 0; idx < assignableMatches.length; idx++) {
      const match = assignableMatches[idx];
      const referee = availableRefs[idx % availableRefs.length];
      if (!isShowcase) {
        try {
          await officialService.assignOfficialToMatch(match.id, referee.id || referee.name);
        } catch (err: any) {
          console.warn(`[OfficialManagementPanel] Failed to persist bulk auto-assign for match #${match.id}:`, err);
        }
      }
      currentTournament = assignOfficialToMatch(currentTournament, match.id, referee.name);
      assignedCount++;
    }

    onUpdateTournament(currentTournament);
    showToast(`Automated Dispatcher allocated ${assignedCount} matches to available officials.`, 'success');
  };

  // Remove official from tournament workforce roster
  const handleRemoveFromRoster = async (official: MatchOfficial) => {
    if (!window.confirm(`Are you sure you want to remove ${official.name} from the tournament workforce roster?`)) {
      return;
    }
    if (!isShowcase) {
      try {
        await officialService.removeTournamentOfficial(tournament.id, official.id);
        showToast(`${official.name} removed from tournament roster.`, 'info');
        await loadOfficialsData();
      } catch (err: any) {
        console.error("[OfficialManagementPanel] Failed to remove official:", err);
        showToast(err?.message || `Failed to remove ${official.name} from roster.`, 'error');
        return;
      }
    } else {
      setOfficials(prev => prev.filter(o => o.id !== official.id));
      showToast(`${official.name} removed from roster (Showcase Mode).`, 'info');
    }
  };

  // Open modal to add existing registered official
  const handleOpenAddOfficial = async () => {
    setIsAddOfficialOpen(true);
    setAddError(null);
    setSelectedOfficialUserId("");
    setIsLoadingAvailableOfficials(true);
    try {
      const list = await officialService.listAvailableOfficials();
      const existingUserIds = new Set(officials.map(o => o.id));
      const filtered = (list || []).filter((u: any) => !existingUserIds.has(u.id));
      setAvailableOfficials(filtered);
    } catch (err: any) {
      console.warn("Failed to list available officials:", err);
      setAddError("Failed to fetch registered officials list.");
    } finally {
      setIsLoadingAvailableOfficials(false);
    }
  };

  // Submit adding existing registered official to roster
  const handleAddOfficialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOfficialUserId) {
      setAddError("Please select an official from the platform list.");
      return;
    }
    setIsSubmittingAdd(true);
    setAddError(null);
    try {
      if (!isShowcase) {
        await officialService.addTournamentOfficial(tournament.id, selectedOfficialUserId, 'REFEREE');
      }
      showToast("Official successfully added to tournament roster.", "success");
      setIsAddOfficialOpen(false);
      await loadOfficialsData();
    } catch (err: any) {
      setAddError(err?.message || "Failed to add official to tournament.");
    } finally {
      setIsSubmittingAdd(false);
    }
  };

  // Submit new referee invitation
  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteName.trim()) {
      setInviteError("Official's name is required.");
      return;
    }
    if (!inviteEmail.trim() && !invitePhone.trim()) {
      setInviteError("Please provide at least a verified email address or phone number.");
      return;
    }
    setIsSubmittingInvite(true);
    setInviteError(null);
    try {
      if (isShowcase) {
        const mockCode = `REF-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
        const mockResult = {
          success: true,
          invitation: {
            id: `inv-mock-${Date.now()}`,
            tournamentId: tournament.id,
            name: inviteName.trim(),
            email: inviteEmail.trim() || null,
            phoneNumber: invitePhone.trim() || null,
            role: 'REFEREE',
            status: 'PENDING' as const,
            inviteCode: mockCode,
            expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
            createdAt: new Date().toISOString(),
          },
          inviteCode: mockCode,
          webAcceptUrl: `${window.location.origin}/officials/invite?token=mock_token&code=${mockCode}`,
          androidDeepLink: `bractrac://officials/invite?code=${mockCode}`,
        };
        setCreatedInviteResult(mockResult);
        setInvitations(prev => [mockResult.invitation, ...prev]);
        try {
          const stored = JSON.parse(sessionStorage.getItem("bc_showcase_invitations") || "[]");
          sessionStorage.setItem("bc_showcase_invitations", JSON.stringify([mockResult.invitation, ...stored]));
        } catch {}
        showToast(`Invitation created for ${inviteName.trim()}`, "success");
      } else {
        const result = await officialService.createOfficialInvitation(tournament.id, {
          name: inviteName.trim(),
          email: inviteEmail.trim() || undefined,
          phoneNumber: invitePhone.trim() || undefined,
          role: 'REFEREE',
        });
        setCreatedInviteResult(result);
        showToast(`Invitation sent to ${inviteName.trim()}`, "success");
        await loadInvitationsData();
      }
    } catch (err: any) {
      setInviteError(err?.message || "Failed to generate invitation.");
    } finally {
      setIsSubmittingInvite(false);
    }
  };

  // Resend / renew invitation
  const handleResendInvite = async (invitationId: string) => {
    try {
      if (!isShowcase) {
        const res = await officialService.resendOfficialInvitation(tournament.id, invitationId);
        showToast(`Invitation renewed! New code: ${res.inviteCode}`, "success");
        await loadInvitationsData();
      } else {
        showToast("Invitation renewed (Showcase Mode).", "success");
      }
    } catch (err: any) {
      showToast(err?.message || "Failed to resend invitation.", "error");
    }
  };

  // Revoke invitation
  const handleRevokeInvite = async (invitationId: string) => {
    if (!window.confirm("Are you sure you want to revoke this invitation? The referee will no longer be able to onboard.")) {
      return;
    }
    try {
      if (!isShowcase) {
        await officialService.revokeOfficialInvitation(tournament.id, invitationId);
        showToast("Invitation revoked successfully.", "info");
        await loadInvitationsData();
      } else {
        setInvitations(prev => prev.map(inv => inv.id === invitationId ? { ...inv, status: 'REVOKED' as const } : inv));
        showToast("Invitation revoked (Showcase Mode).", "info");
      }
    } catch (err: any) {
      showToast(err?.message || "Failed to revoke invitation.", "error");
    }
  };

  // Copy helper
  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    showToast("Copied to clipboard!", "success");
    setTimeout(() => setCopiedKey(null), 2500);
  };

  // Filtered officials
  const filteredOfficials = React.useMemo(() => {
    return officials.filter(off => {
      const matchesSearch = off.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                            off.certificationLevel.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            off.specializations.some(s => s.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchesStatus = statusFilter === 'all' || off.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [officials, searchQuery, statusFilter]);

  // Workforce summary statistics
  const stats = React.useMemo(() => {
    const total = officials.length;
    const available = tourneyClosed
      ? officials.filter(o => o.status === 'Available' || o.status === 'Busy').length
      : officials.filter(o => o.status === 'Available').length;
    const busy = tourneyClosed ? 0 : officials.filter(o => o.status === 'Busy').length;
    const onBreak = officials.filter(o => o.status === 'Break').length;
    
    // Safely calculate average rating: safely handles empty lists, missing values, and invalid numbers
    const avgRating = calculateAverageRating(officials, "—");
    
    let overloadedCount = 0;
    if (!tourneyClosed) {
      officials.forEach(o => {
        const workload = getOfficialWorkload(o.name, tournament);
        if (workload.workloadLevel === 'Overloaded') overloadedCount++;
      });
    }

    return {
      total,
      available,
      busy,
      onBreak,
      avgRating,
      overloadedCount
    };
  }, [officials, tournament, tourneyClosed]);

  return (
    <div className="space-y-6" id="official-workforce-coordination-panel">
      {/* TOAST SYSTEM FEEDBACK NOTICE */}
      {toastMessage && (
        <div className={`fixed bottom-5 right-5 z-50 p-4 rounded-xl border shadow-2xl transition duration-300 max-w-sm flex items-start gap-3 animate-bounce ${
          toastMessage.type === 'success' ? 'bg-emerald-950/95 border-emerald-500/30 text-emerald-300' :
          toastMessage.type === 'error' ? 'bg-rose-950/95 border-rose-500/30 text-rose-300' :
          'bg-slate-900/95 border-blue-500/30 text-blue-300'
        }`}>
          <div className="flex-1 text-xs font-sans font-semibold leading-relaxed">
            {toastMessage.text}
          </div>
          <button onClick={() => setToastMessage(null)} className="text-slate-400 hover:text-white transition">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* HEADER WITH STATS */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h2 className="text-xl font-bold text-slate-100 tracking-tight flex items-center gap-2 font-sans">
            <Users className="h-5 w-5 text-blue-400" />
            Match Officials Workforce Hub
          </h2>
          <p className="text-xs text-slate-400 mt-1 font-sans max-w-2xl">
            Coordinate, assign, and track the active referee crew for your tournament. Monitor live workload status, resolve overloads, and view audit reports.
          </p>
        </div>

        {/* WORKFORCE HUB ACTIONS */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleOpenAddOfficial}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 font-sans font-bold text-xs text-slate-100 border border-slate-700 shadow-sm cursor-pointer transition-all"
            title="Add an existing registered official to tournament roster"
            id="btn-add-registered-official"
          >
            <UserCheck className="w-3.5 h-3.5 text-blue-400" />
            Add Official
          </button>
          <button
            onClick={() => {
              setIsInviteOfficialOpen(true);
              setCreatedInviteResult(null);
              setInviteError(null);
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 font-sans font-bold text-xs text-white shadow-lg shadow-emerald-950/50 cursor-pointer border border-emerald-500/20 transition-all"
            title="Invite an unregistered referee to onboard"
            id="btn-invite-new-official"
          >
            <Mail className="w-3.5 h-3.5" />
            Invite New Official
          </button>
          <button
            onClick={handleBulkAutoAssign}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 font-sans font-bold text-xs text-white shadow-lg shadow-blue-950/50 cursor-pointer border border-blue-500/20 transition-all"
            title="Auto-assign available officials to unassigned ready matches"
          >
            <Sparkles className="w-3.5 h-3.5 animate-pulse" />
            Auto-Dispatch Crew
          </button>
          <button
            onClick={() => showToast("Auto-Assignment configuration matches standard FIFA/Esports Rules guidelines.", 'info')}
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition cursor-pointer"
            title="View Dispatch Configuration"
          >
            <Sliders className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* TOURNAMENT-WIDE DEFAULT INFORMATION BANNER */}
      <div className="p-4 bg-gradient-to-r from-blue-950/40 via-indigo-950/20 to-slate-900/40 border border-blue-500/20 rounded-2xl flex items-start gap-3.5 shadow-sm">
        <div className="p-2 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 shrink-0 mt-0.5">
          <Shield className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h4 className="text-xs font-bold text-slate-100 font-sans">Tournament-Wide Referee Assignment Active</h4>
            <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 uppercase tracking-wider">
              Default Mode
            </span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed font-sans">
            Officials added to this tournament are authorized to officiate and score <strong>all matches by default</strong>, including newly generated bracket rounds and dynamic stages. You do not need to assign referees match by match. The per-match assignment interface below serves as an <strong>optional override</strong> when you want to designate an exclusive referee or reserve a match as organizer-managed.
          </p>
        </div>
      </div>

      {/* WORKFORCE METRICS SUMMARY */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-3 bg-slate-950/40 border border-slate-850 rounded-xl text-center">
          <div className="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-widest">Total Staff</div>
          <div className="text-xl font-extrabold text-white mt-1">{stats.total}</div>
        </div>
        <div className="p-3 bg-emerald-950/15 border border-emerald-900/30 rounded-xl text-center">
          <div className="text-[9px] font-mono font-bold text-emerald-400 uppercase tracking-widest">Available</div>
          <div className="text-xl font-extrabold text-emerald-400 mt-1">{stats.available}</div>
        </div>
        <div className="p-3 bg-amber-950/15 border border-amber-900/30 rounded-xl text-center">
          <div className="text-[9px] font-mono font-bold text-amber-400 uppercase tracking-widest">Live Busy</div>
          <div className="text-xl font-extrabold text-amber-400 mt-1">{stats.busy}</div>
        </div>
        <div className="p-3 bg-sky-950/15 border border-sky-900/30 rounded-xl text-center">
          <div className="text-[9px] font-mono font-bold text-sky-400 uppercase tracking-widest">On Break</div>
          <div className="text-xl font-extrabold text-sky-400 mt-1">{stats.onBreak}</div>
        </div>
        <div className="p-3 bg-slate-950/40 border border-slate-850 rounded-xl text-center">
          <div className="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-widest">Avg Rating</div>
          <div className="text-xl font-extrabold text-slate-200 mt-1 flex items-center justify-center gap-1">
            {stats.avgRating !== "—" && stats.avgRating !== "N/A" && (
              <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
            )}
            <span>{stats.avgRating}</span>
          </div>
        </div>
        <div className={`p-3 rounded-xl text-center border transition ${
          stats.overloadedCount > 0 
            ? 'bg-rose-950/25 border-rose-900/40 text-rose-300 animate-pulse' 
            : 'bg-slate-950/40 border-slate-850 text-slate-500'
        }`}>
          <div className="text-[9px] font-mono font-bold uppercase tracking-widest">Overloaded</div>
          <div className="text-xl font-extrabold mt-1">{stats.overloadedCount}</div>
        </div>
      </div>

      {/* SEARCH, FILTER & TAB CONTROLS */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-900/40 p-3 rounded-2xl border border-slate-850">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          {/* Layout togglers */}
          <button
            onClick={() => setActiveTab('directory')}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              activeTab === 'directory' 
                ? 'bg-slate-950 text-white border border-slate-800' 
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            Directory ({officials.length})
          </button>
          <button
            onClick={() => setActiveTab('invitations')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              activeTab === 'invitations' 
                ? 'bg-slate-950 text-white border border-slate-800' 
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            Invitations ({invitations.length})
            {invitations.filter(i => i.status === 'PENDING').length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-500/20 border border-amber-500/30 text-amber-300 text-[10px] font-mono font-bold">
                {invitations.filter(i => i.status === 'PENDING').length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('kanban')}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              activeTab === 'kanban' 
                ? 'bg-slate-950 text-white border border-slate-800' 
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Kanban className="w-3.5 h-3.5" />
            Kanban Board
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-2 w-full sm:w-auto">
          {/* Search bar */}
          <div className="relative w-full sm:w-60">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              placeholder="Search Name or Spec..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-slate-700 font-sans"
            />
          </div>

          {/* Status selector */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full sm:w-36 px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 focus:outline-none focus:border-slate-700 font-sans cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="Available">Available</option>
            <option value="Busy">Busy (Live)</option>
            <option value="Break">On Break</option>
            <option value="Offline">Offline</option>
            <option value="Unavailable">Unavailable</option>
          </select>
        </div>
      </div>

      {/* CORE CONTENT LAYOUT */}
      {loadError ? (
        <div className="col-span-full py-16 flex flex-col items-center justify-center border-2 border-dashed border-rose-900/50 bg-rose-950/20 rounded-2xl p-8 text-center" id="officials-error-state">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center mb-4 text-rose-400">
            <AlertCircle className="w-7 h-7 text-rose-400" />
          </div>
          <h3 className="font-sans font-bold text-base text-rose-200">Unable to Load Match Officials</h3>
          <p className="text-xs text-rose-300 max-w-lg mt-2 leading-relaxed font-sans bg-rose-950/60 p-3 rounded-xl border border-rose-900/40 font-mono text-[11px] break-all">
            {loadError}
          </p>
          <div className="mt-5 flex items-center gap-3">
            <button
              onClick={() => loadOfficialsData()}
              className="flex items-center gap-2 px-4 py-2 bg-rose-900/70 hover:bg-rose-800 text-rose-100 text-xs font-bold rounded-xl border border-rose-700 transition cursor-pointer"
              id="btn-retry-officials"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry Loading
            </button>
          </div>
        </div>
      ) : isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" id="officials-loading-skeleton">
          {[1, 2, 3].map(i => (
            <div key={i} className="bg-slate-900/40 border border-slate-800 rounded-2xl p-5 space-y-4 animate-pulse">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-slate-800 rounded-full" />
                <div className="space-y-2 flex-1">
                  <div className="h-4 bg-slate-800 rounded w-2/3" />
                  <div className="h-3 bg-slate-800/60 rounded w-1/3" />
                </div>
              </div>
              <div className="h-20 bg-slate-800/40 rounded-xl" />
              <div className="h-8 bg-slate-800/50 rounded-xl" />
            </div>
          ))}
        </div>
      ) : activeTab === 'invitations' ? (
        <div className="space-y-4" id="referee-invitations-panel">
          {/* Informational Guidance Box */}
          <div className="p-4 rounded-xl bg-blue-950/20 border border-blue-500/20 flex items-start gap-3">
            <Info className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
            <div className="text-xs text-blue-200 leading-relaxed space-y-1">
              <p className="font-semibold text-blue-100">Workforce Invitation & Onboarding Protocol</p>
              <p>
                Pending referee invitations are kept strictly separate from active match assignment rosters.
                Referees <strong className="text-amber-300">cannot be assigned to matches</strong> until they accept their invitation and complete account verification.
              </p>
              <p className="text-[11px] text-blue-200">
                Invitations generate single-use cryptographically secure tokens and human-readable codes compatible with both the BracTrac Web Portal and the BracTrac Android mobile application.
              </p>
            </div>
          </div>

          {/* Invitation Actions Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-900/30 p-3 rounded-xl border border-slate-800">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
              <Mail className="w-4 h-4 text-blue-400" />
              <span>Managed Invitations ({invitations.length})</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setIsInviteOfficialOpen(true);
                  setCreatedInviteResult(null);
                  setInviteError(null);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold transition shadow-sm cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Invite New Official
              </button>
              <button
                onClick={() => loadInvitationsData()}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
                title="Refresh invitations"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingInvitations ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Invitations Content */}
          {invitationsError ? (
            <div className="p-6 rounded-xl bg-rose-950/20 border border-rose-900/40 text-center space-y-2">
              <AlertCircle className="w-6 h-6 text-rose-400 mx-auto" />
              <p className="text-xs font-bold text-rose-200">Failed to Load Invitations</p>
              <p className="text-[11px] text-rose-400 font-mono">{invitationsError}</p>
              <button
                onClick={() => loadInvitationsData()}
                className="px-3 py-1.5 rounded-lg bg-rose-900/60 hover:bg-rose-800 text-rose-100 text-xs font-bold transition mt-2 cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : isLoadingInvitations ? (
            <div className="space-y-3">
              {[1, 2].map(i => (
                <div key={i} className="h-24 bg-slate-900/40 border border-slate-800 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : invitations.length === 0 ? (
            <div className="py-12 border-2 border-dashed border-slate-800 rounded-2xl bg-slate-900/20 text-center p-6 space-y-3">
              <Mail className="w-8 h-8 text-slate-500 mx-auto" />
              <p className="text-sm font-bold text-slate-200">No Referee Invitations</p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                You haven't sent any invitations for this tournament yet. Send an invitation to onboard new or unregistered referees.
              </p>
              <button
                onClick={() => {
                  setIsInviteOfficialOpen(true);
                  setCreatedInviteResult(null);
                  setInviteError(null);
                }}
                className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold transition shadow-lg shadow-blue-950/50 cursor-pointer"
              >
                Invite First Referee
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {invitations.map(inv => {
                const isPending = inv.status === 'PENDING';
                const isAccepted = inv.status === 'ACCEPTED';
                const isExpired = inv.status === 'EXPIRED';
                const isRevoked = inv.status === 'REVOKED';

                const statusBadge = isAccepted
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                  : isPending
                  ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                  : isRevoked
                  ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                  : 'bg-slate-500/10 text-slate-400 border-slate-500/30';

                return (
                  <div
                    key={inv.id}
                    className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 hover:border-slate-700/80 transition flex flex-col justify-between space-y-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="font-sans font-bold text-slate-100 text-sm flex items-center gap-1.5">
                            {inv.name}
                            <span className="text-[10px] font-mono font-normal text-slate-400">
                              ({formatOfficialRole(inv.role)})
                            </span>
                          </h4>
                          <p className="text-xs text-slate-400 mt-0.5">
                            {inv.email || inv.phoneNumber || 'No contact provided'}
                          </p>
                        </div>
                        <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border uppercase ${statusBadge}`}>
                          {inv.status}
                        </span>
                      </div>

                      <div className="mt-3 p-2.5 rounded-lg bg-slate-950/60 border border-slate-850 space-y-1.5 text-[11px] font-mono">
                        <div className="flex items-center justify-between text-slate-400">
                          <span>Invite Code:</span>
                          <span className="font-bold text-blue-400">{inv.inviteCode}</span>
                        </div>
                        <div className="flex items-center justify-between text-slate-400">
                          <span>Sent:</span>
                          <span className="text-slate-300">{new Date(inv.createdAt).toLocaleDateString()}</span>
                        </div>
                        <div className="flex items-center justify-between text-slate-400">
                          <span>Expires:</span>
                          <span className={`${isExpired ? 'text-rose-400' : 'text-slate-300'}`}>
                            {new Date(inv.expiresAt).toLocaleDateString()}
                          </span>
                        </div>
                        {isPending && (
                          <div className="pt-1 text-[10px] text-amber-400 font-sans italic">
                            * Not yet assignable to matches (Awaiting referee acceptance)
                          </div>
                        )}
                        {isAccepted && (
                          <div className="pt-1 text-[10px] text-emerald-400 font-sans flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            Accepted and active on tournament workforce roster
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-850/60">
                      <button
                        onClick={() => copyToClipboard(inv.inviteCode, `code-${inv.id}`)}
                        className="text-[11px] font-medium text-slate-400 hover:text-white flex items-center gap-1 transition px-2 py-1 rounded bg-slate-800/40 hover:bg-slate-800 cursor-pointer"
                        title="Copy Invitation Code"
                      >
                        {copiedKey === `code-${inv.id}` ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3 text-slate-400" />
                            Copy Code
                          </>
                        )}
                      </button>

                      <div className="flex items-center gap-1.5">
                        {(isPending || isExpired) && (
                          <button
                            onClick={() => handleResendInvite(inv.id)}
                            className="text-[11px] font-bold text-blue-400 hover:text-blue-300 px-2 py-1 rounded bg-blue-950/30 hover:bg-blue-900/40 border border-blue-800/30 flex items-center gap-1 transition cursor-pointer"
                            title="Resend invitation (renews code and extends expiration 7 days)"
                          >
                            <RotateCw className="w-3 h-3" />
                            Resend
                          </button>
                        )}
                        {isPending && (
                          <button
                            onClick={() => handleRevokeInvite(inv.id)}
                            className="text-[11px] font-bold text-rose-400 hover:text-rose-300 px-2 py-1 rounded bg-rose-950/30 hover:bg-rose-900/40 border border-rose-900/30 flex items-center gap-1 transition cursor-pointer"
                            title="Revoke this invitation"
                          >
                            <Ban className="w-3 h-3" />
                            Revoke
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : officials.length === 0 ? (
        <div className="col-span-full py-16 flex flex-col items-center justify-center border-2 border-dashed border-slate-800 bg-slate-900/30 rounded-2xl p-8 text-center" id="officials-empty-state">
          <div className="w-14 h-14 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center mb-4 text-blue-400">
            <Users className="w-7 h-7 text-blue-400" />
          </div>
          <h3 className="font-sans font-bold text-base text-slate-100">No Match Officials Assigned</h3>
          <p className="text-xs text-slate-400 max-w-md mt-1.5 leading-relaxed font-sans">
            There are currently no referees or match officials on this tournament's roster. You can invite new referees or add registered officials from the platform.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => {
                setIsInviteOfficialOpen(true);
                setCreatedInviteResult(null);
                setInviteError(null);
              }}
              className="flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-lg shadow-emerald-950/40"
              id="btn-empty-invite-official"
            >
              <Mail className="w-3.5 h-3.5" />
              Invite New Official
            </button>
            <button
              onClick={handleOpenAddOfficial}
              className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl border border-slate-700 transition cursor-pointer"
              id="btn-empty-add-official"
            >
              <UserCheck className="w-3.5 h-3.5 text-blue-400" />
              Add Registered Official
            </button>
            <button
              onClick={() => loadOfficialsData()}
              className="flex items-center gap-2 px-3 py-2 bg-slate-900 hover:bg-slate-850 text-slate-400 hover:text-slate-200 text-xs font-medium rounded-xl border border-slate-800 transition cursor-pointer"
              id="btn-refresh-officials"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>
        </div>
      ) : activeTab === 'directory' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" id="officials-grid-directory">
          {filteredOfficials.length > 0 ? (
            filteredOfficials.map(off => (
              <OfficialPerformanceCard
                key={off.id}
                official={off}
                tournament={tournament}
                onAssignClick={setAssigningOfficial}
                onReassignClick={setReassigningOfficial}
                onRemoveClick={handleRemoveAssignment}
                onStatusChange={handleStatusChange}
                onRemoveFromRosterClick={handleRemoveFromRoster}
                onViewWorkspaceClick={(o) => {
                  showToast(`Redirecting to match-official workspace for ${o.name}`, 'info');
                }}
                onViewHistoryClick={setSelectedHistoryOfficial}
                onMessageClick={(o) => {
                  showToast(`Real-time messaging thread created with ${o.name} (Organizer Sandbox)`, 'info');
                }}
              />
            ))
          ) : (
            <div className="col-span-full h-44 flex flex-col items-center justify-center border-2 border-dashed border-slate-850 rounded-2xl p-6 text-center text-slate-500">
              <Users className="w-8 h-8 text-slate-500 mb-2" />
              <p className="font-sans font-semibold text-sm">No Officials Match Your Filters</p>
              <p className="text-xs text-slate-500 mt-1">Try modifying search query or selecting a different status filter.</p>
            </div>
          )}
        </div>
      ) : (
        <div className="border border-slate-850 bg-slate-950/10 p-4 rounded-2xl">
          <OfficialAssignmentBoard
            officials={filteredOfficials}
            tournament={tournament}
            onAssignClick={setAssigningOfficial}
            onReassignClick={setReassigningOfficial}
            onRemoveClick={handleRemoveAssignment}
            onViewWorkspace={(o) => {
              showToast(`Navigating to workspace of ${o.name}`, 'info');
            }}
          />
        </div>
      )}

      {/* ASSIGNMENT MODAL (OPTIONAL MATCH-LEVEL OVERRIDE) */}
      {assigningOfficial && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            {/* Modal header */}
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sliders className="w-5 h-5 text-blue-400" />
                <div>
                  <h3 className="font-sans font-bold text-slate-100 text-sm">Set Match Referee Override (Optional)</h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    <strong className="text-blue-400">{assigningOfficial.name}</strong> can officiate all matches by default. Select a fixture below to set a specific override.
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setAssigningOfficial(null)}
                className="text-slate-400 hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Explanatory callout */}
            <div className="px-5 pt-3 pb-1">
              <div className="p-2.5 rounded-xl bg-blue-950/20 border border-blue-900/30 text-[10px] text-blue-300 leading-relaxed font-sans">
                💡 <strong>Tournament Default:</strong> Matches without a specific referee assignment are open to all tournament officials. Assigning a referee here sets an exclusive override for that fixture.
              </div>
            </div>

            {/* Modal body */}
            <div className="p-5 max-h-[350px] overflow-y-auto space-y-3 scrollbar-thin">
              {assignableMatches.length > 0 ? (
                assignableMatches.map(m => {
                  const isOrgManaged = m.isOrganizerManaged || m.referee === 'Organizer Managed';
                  const isCurrentAssigned = m.referee === assigningOfficial.name;
                  const isOtherAssigned = Boolean(m.referee && !isOrgManaged && !isCurrentAssigned);
                  const isDefault = !m.referee && !isOrgManaged;

                  return (
                    <div 
                      key={m.id}
                      className="p-3.5 bg-slate-950/50 hover:bg-slate-950 border border-slate-800/80 hover:border-slate-700 rounded-xl transition duration-150 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="truncate flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-widest">#{m.id}</span>
                          <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded ${
                            m.status === MatchStatus.LIVE ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' : 'bg-slate-800 text-slate-400'
                          }`}>{m.status}</span>
                          {isDefault && (
                            <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                              Tournament Default
                            </span>
                          )}
                          {isOrgManaged && (
                            <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-400 border border-purple-500/20">
                              Organizer-Managed
                            </span>
                          )}
                          {isCurrentAssigned && (
                            <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">
                              Override: {assigningOfficial.name}
                            </span>
                          )}
                          {isOtherAssigned && (
                            <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
                              Override: {m.referee}
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-bold text-slate-200 truncate mt-1">
                          {m.playerAName} <span className="text-slate-500 font-normal">vs</span> {m.playerBName}
                        </div>
                        <div className="text-[9px] text-slate-500 font-sans mt-0.5">
                          {m.roundName || `Round ${m.roundNumber}`}
                          {!isOnline && ` • Station: ${m.resource || "Unspecified"}`}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                        {isCurrentAssigned ? (
                          <button
                            onClick={() => handleResetMatchToDefault(m.id)}
                            className="px-2.5 py-1.5 bg-rose-950/40 hover:bg-rose-950/70 border border-rose-900/40 text-[10px] font-bold text-rose-300 rounded-lg transition cursor-pointer"
                            title="Reset this fixture back to tournament-wide default"
                          >
                            Reset to Default
                          </button>
                        ) : (
                          <button
                            onClick={() => handlePerformAssignment(assigningOfficial.name, m.id)}
                            className="px-2.5 py-1.5 bg-blue-700 hover:bg-blue-800 text-[10px] font-bold text-white rounded-lg transition cursor-pointer shadow-sm"
                            title="Assign official as match-specific override"
                          >
                            Set Override
                          </button>
                        )}

                        {!isOrgManaged && (
                          <button
                            onClick={() => handleMarkOrganizerManaged(m.id)}
                            className="px-2 py-1.5 bg-slate-900 hover:bg-slate-800 text-[10px] font-medium text-slate-400 hover:text-slate-200 border border-slate-800 rounded-lg transition cursor-pointer"
                            title="Reserve match exclusively for the tournament organizer"
                          >
                            Organizer Only
                          </button>
                        )}

                        {isOrgManaged && (
                          <button
                            onClick={() => handleResetMatchToDefault(m.id)}
                            className="px-2 py-1.5 bg-slate-800 hover:bg-slate-700 text-[10px] font-medium text-slate-300 rounded-lg transition cursor-pointer"
                            title="Remove organizer restriction and restore tournament default"
                          >
                            Reset to Default
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-8 text-center text-slate-500 space-y-2">
                  <Info className="w-8 h-8 text-slate-500 mx-auto" />
                  <p className="font-sans font-semibold text-xs">No Assignable Matches Found</p>
                  <p className="text-[10px] text-slate-500 max-w-[280px] mx-auto">All active matches have completed or the tournament does not have ready matches.</p>
                </div>
              )}
            </div>

            {/* Modal footer */}
            <div className="px-5 py-3 border-t border-slate-800 bg-slate-950/30 flex justify-end">
              <button
                onClick={() => setAssigningOfficial(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REASSIGNMENT MODAL */}
      {reassigningOfficial && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            {/* Modal header */}
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sliders className="w-5 h-5 text-blue-400" />
                <div>
                  <h3 className="font-sans font-bold text-slate-100 text-sm">Reallocate Match Referee</h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">Change referee assignment for <strong className="text-blue-400">{reassigningOfficial.name}</strong></p>
                </div>
              </div>
              <button 
                onClick={() => setReassigningOfficial(null)}
                className="text-slate-400 hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal body */}
            <div className="p-5 space-y-4">
              <div className="p-3 bg-slate-950 border border-slate-850 rounded-xl">
                <div className="text-[8px] font-mono font-bold text-slate-500 uppercase tracking-widest">Currently Assigned To:</div>
                {(() => {
                  const currentAssigned = tournamentMatches.filter(m => m.referee === reassigningOfficial.name);
                  return currentAssigned.length > 0 ? (
                    currentAssigned.map(m => (
                      <div key={m.id} className="text-xs font-bold text-slate-300 mt-1 flex justify-between">
                        <span>{m.playerAName} vs {m.playerBName}</span>
                        <span className="text-[10px] font-mono text-slate-500 font-normal">Match #{m.id}</span>
                      </div>
                    ))
                  ) : (
                    <div className="text-xs text-slate-500 italic mt-1">No active assignment detected</div>
                  );
                })()}
              </div>

              <div className="text-[10px] font-sans font-bold text-slate-400 uppercase tracking-wider">Select New Target Match:</div>
              <div className="max-h-[220px] overflow-y-auto space-y-2 scrollbar-thin">
                {assignableMatches.length > 0 ? (
                  assignableMatches.map(m => (
                    <div 
                      key={m.id}
                      className="p-3 bg-slate-950/40 hover:bg-slate-950 border border-slate-850 hover:border-slate-750 rounded-xl transition duration-150 flex items-center justify-between gap-3"
                    >
                      <div className="truncate flex-1">
                        <div className="text-xs font-bold text-slate-200 truncate">{m.playerAName} vs {m.playerBName}</div>
                        <div className="text-[9px] text-slate-500 font-sans mt-0.5">{m.roundName} • ID: {m.id}</div>
                      </div>
                      <button
                        onClick={() => {
                          // Find current assigned match to clear it
                          const currentMatch = tournamentMatches.find(x => x.referee === reassigningOfficial.name);
                          if (currentMatch) {
                            handlePerformReassignment(reassigningOfficial.name, currentMatch.id, m.id);
                          } else {
                            handlePerformAssignment(reassigningOfficial.name, m.id);
                          }
                        }}
                        className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-[10px] font-bold text-white rounded-lg transition cursor-pointer"
                      >
                        Reassign Here
                      </button>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-6 text-slate-500 text-xs italic">
                    No alternative unassigned ready matches available.
                  </div>
                )}
              </div>
            </div>

            {/* Modal footer */}
            <div className="px-5 py-3 border-t border-slate-800 bg-slate-950/30 flex justify-end">
              <button
                onClick={() => setReassigningOfficial(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HISTORY & AUDIT REPORT MODAL */}
      {selectedHistoryOfficial && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            {/* Modal header */}
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-5 h-5 text-blue-400" />
                <div>
                  <h3 className="font-sans font-bold text-slate-100 text-sm">Official's Work History & Audit</h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">Historical and active records of <strong className="text-blue-400">{selectedHistoryOfficial.name}</strong> • <span className="text-slate-300 font-semibold">{formatOfficialRole(selectedHistoryOfficial.role)}</span></p>
                </div>
              </div>
              <button 
                onClick={() => setSelectedHistoryOfficial(null)}
                className="text-slate-400 hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal body */}
            <div className="p-5 space-y-4">
              {/* Stats overview */}
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2 bg-slate-950/50 rounded-lg border border-slate-850">
                  <div className="text-[8px] font-mono font-bold text-slate-500 uppercase">Rating</div>
                  <div className="text-xs font-black text-slate-200 mt-1">
                    {typeof selectedHistoryOfficial.performanceRating === 'number' && !isNaN(selectedHistoryOfficial.performanceRating) && selectedHistoryOfficial.performanceRating > 0
                      ? selectedHistoryOfficial.performanceRating.toFixed(2)
                      : "N/A"}
                  </div>
                </div>
                <div className="p-2 bg-slate-950/50 rounded-lg border border-slate-850">
                  <div className="text-[8px] font-mono font-bold text-slate-500 uppercase">Cert</div>
                  <div className="text-xs font-black text-slate-200 mt-1">{selectedHistoryOfficial.certificationLevel}</div>
                </div>
                <div className="p-2 bg-slate-950/50 rounded-lg border border-slate-850">
                  <div className="text-[8px] font-mono font-bold text-slate-500 uppercase">Incidents</div>
                  <div className="text-xs font-black text-slate-200 mt-1">{selectedHistoryOfficial.incidentsHandled}</div>
                </div>
                <div className="p-2 bg-slate-950/50 rounded-lg border border-slate-850">
                  <div className="text-[8px] font-mono font-bold text-slate-500 uppercase">Lates</div>
                  <div className="text-xs font-black text-slate-200 mt-1">{selectedHistoryOfficial.lateStarts}</div>
                </div>
              </div>

              {/* Assignment logs */}
              <div className="space-y-2">
                <div className="text-[10px] font-sans font-bold text-slate-400 uppercase tracking-wider">Tournament Fixture Allocations:</div>
                <div className="space-y-1.5 max-h-[180px] overflow-y-auto scrollbar-thin">
                  {(() => {
                    const assigned = tournamentMatches.filter(m => m.referee === selectedHistoryOfficial.name);
                    return assigned.length > 0 ? (
                      assigned.map(m => (
                        <div key={m.id} className="p-2.5 bg-slate-950/40 border border-slate-850 rounded-lg flex items-center justify-between text-xs">
                          <div>
                            <span className="text-[9px] font-mono font-bold text-slate-500">MATCH #{m.id}</span>
                            <div className="font-bold text-slate-300 mt-0.5">{m.playerAName} vs {m.playerBName}</div>
                          </div>
                          <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-full ${
                            m.status === MatchStatus.COMPLETED ? 'bg-blue-500/10 text-blue-400' :
                            m.status === MatchStatus.LIVE ? 'bg-amber-500/10 text-amber-400 animate-pulse' :
                            'bg-slate-800 text-slate-400'
                          }`}>{m.status}</span>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-6 text-slate-500 text-xs italic">
                        No matches allocated in this specific tournament.
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* Modal footer */}
            <div className="px-5 py-3 border-t border-slate-800 bg-slate-950/30 flex justify-end">
              <button
                onClick={() => setSelectedHistoryOfficial(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition cursor-pointer"
              >
                Close Audit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD REGISTERED OFFICIAL MODAL */}
      {isAddOfficialOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <UserCheck className="w-5 h-5 text-blue-400" />
                <div>
                  <h3 className="font-sans font-bold text-slate-100 text-sm">Add Registered Official</h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">Select from registered officials on the platform</p>
                </div>
              </div>
              <button
                onClick={() => setIsAddOfficialOpen(false)}
                className="text-slate-400 hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddOfficialSubmit} className="p-5 space-y-4">
              {addError && (
                <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-900/40 text-rose-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{addError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 font-sans">Select Official</label>
                {isLoadingAvailableOfficials ? (
                  <div className="p-3 bg-slate-950 rounded-xl text-xs text-slate-500 flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                    Loading available officials...
                  </div>
                ) : availableOfficials.length === 0 ? (
                  <div className="p-3 bg-slate-950/60 border border-slate-800 rounded-xl text-xs text-slate-400">
                    No unregistered officials available on platform. Use <strong>Invite New Official</strong> to onboard referees who do not have an account.
                  </div>
                ) : (
                  <select
                    value={selectedOfficialUserId}
                    onChange={(e) => setSelectedOfficialUserId(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-blue-500 font-sans cursor-pointer"
                    required
                  >
                    <option value="">-- Choose a registered official --</option>
                    {availableOfficials.map((off: any) => (
                      <option key={off.id} value={off.id}>
                        {off.displayName || off.username} ({off.email}) - {off.officialProfile?.certification || 'Official'}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="p-3 rounded-xl bg-slate-950/40 border border-slate-850 text-[11px] text-slate-400 leading-relaxed">
                Adding an official enrolls them in this tournament's workforce crew with standard Referee access. Roster membership is separate from match assignments.
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddOfficialOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAdd || !selectedOfficialUserId}
                  className="px-4 py-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-xs font-bold text-white rounded-xl transition cursor-pointer flex items-center gap-1.5 shadow-lg shadow-blue-950/50"
                >
                  {isSubmittingAdd ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Adding...
                    </>
                  ) : (
                    <>
                      <UserCheck className="w-3.5 h-3.5" />
                      Add to Roster
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* INVITE NEW OFFICIAL MODAL */}
      {isInviteOfficialOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Mail className="w-5 h-5 text-blue-400" />
                <div>
                  <h3 className="font-sans font-bold text-slate-100 text-sm">
                    {createdInviteResult ? "Invitation Generated" : "Invite New Match Official"}
                  </h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {createdInviteResult ? "Share the code or deep-link with the referee" : "Onboard a referee who hasn't registered yet"}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsInviteOfficialOpen(false);
                  setCreatedInviteResult(null);
                }}
                className="text-slate-400 hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {createdInviteResult ? (
              <div className="p-5 space-y-4">
                <div className="p-3.5 rounded-xl bg-emerald-950/20 border border-emerald-500/30 text-emerald-300 text-xs flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Invitation successfully created!</span>
                    <p className="text-[11px] text-emerald-300 mt-0.5">
                      A pending invitation was recorded for {createdInviteResult.invitation.name}. No fake account was created. The referee will link their verified account upon onboarding.
                    </p>
                  </div>
                </div>

                {/* Human-readable Invite Code */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono font-bold text-slate-400 uppercase">
                    Referee Invite Code (Quick Entry / Android App)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={createdInviteResult.inviteCode}
                      className="flex-1 px-3 py-2 bg-slate-950 border border-slate-850 rounded-xl text-sm font-mono font-bold text-blue-400"
                    />
                    <button
                      type="button"
                      onClick={() => copyToClipboard(createdInviteResult.inviteCode, 'created-code')}
                      className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 rounded-xl transition flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === 'created-code' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      Copy
                    </button>
                  </div>
                </div>

                {/* Direct Web Acceptance Link */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono font-bold text-slate-400 uppercase flex items-center gap-1">
                    <ExternalLink className="w-3 h-3 text-slate-400" />
                    Web Onboarding URL
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={createdInviteResult.webAcceptUrl}
                      className="flex-1 px-3 py-2 bg-slate-950 border border-slate-850 rounded-xl text-xs font-mono text-slate-300 truncate"
                    />
                    <button
                      type="button"
                      onClick={() => copyToClipboard(createdInviteResult.webAcceptUrl, 'created-web')}
                      className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 rounded-xl transition flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === 'created-web' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      Copy
                    </button>
                  </div>
                </div>

                {/* Android Deep Link */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono font-bold text-slate-400 uppercase flex items-center gap-1">
                    <Smartphone className="w-3 h-3 text-emerald-400" />
                    BracTrac Android Deep Link
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={createdInviteResult.androidDeepLink}
                      className="flex-1 px-3 py-2 bg-slate-950 border border-slate-850 rounded-xl text-xs font-mono text-slate-300 truncate"
                    />
                    <button
                      type="button"
                      onClick={() => copyToClipboard(createdInviteResult.androidDeepLink, 'created-deep')}
                      className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 rounded-xl transition flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === 'created-deep' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      Copy
                    </button>
                  </div>
                </div>

                <div className="pt-2 flex justify-between items-center">
                  <button
                    type="button"
                    onClick={() => {
                      setCreatedInviteResult(null);
                      setInviteName("");
                      setInviteEmail("");
                      setInvitePhone("");
                    }}
                    className="text-xs text-blue-400 hover:text-blue-300 font-semibold cursor-pointer"
                  >
                    + Invite Another Official
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsInviteOfficialOpen(false);
                      setCreatedInviteResult(null);
                      setActiveTab('invitations');
                    }}
                    className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-xs font-bold text-white rounded-xl transition cursor-pointer"
                  >
                    View All Invitations
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleInviteSubmit} className="p-5 space-y-4">
                {inviteError && (
                  <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-900/40 text-rose-300 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{inviteError}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 font-sans">Referee Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Sarah Connor"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500 font-sans"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-300 font-sans">Email Address</label>
                    <input
                      type="email"
                      placeholder="referee@example.org"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500 font-sans"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-300 font-sans">Phone Number</label>
                    <input
                      type="tel"
                      placeholder="+1 (555) 012-3456"
                      value={invitePhone}
                      onChange={(e) => setInvitePhone(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500 font-sans"
                    />
                  </div>
                </div>
                <p className="text-[10px] text-slate-500 italic">
                  * Provide at least one contact channel (email or phone) for verification during onboarding.
                </p>

                <div className="p-3 rounded-xl bg-slate-950/40 border border-slate-850 text-[11px] text-slate-400 leading-relaxed">
                  Generates an expiring 7-day single-use cryptographic invitation for the standard <strong>Referee</strong> role. The recipient can accept on web or within the BracTrac Android app with account linking.
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsInviteOfficialOpen(false)}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingInvite || !inviteName.trim() || (!inviteEmail.trim() && !invitePhone.trim())}
                    className="px-4 py-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-xs font-bold text-white rounded-xl transition cursor-pointer flex items-center gap-1.5 shadow-lg shadow-blue-950/50"
                  >
                    {isSubmittingInvite ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Generating...
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        Send Invitation
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
