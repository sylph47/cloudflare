/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Tournament, Match, MatchStatus } from "../types";
import { 
  DisputeCase, DisputeStatus, DisputePriority, DisputePolicy, DisputePolicySettings,
  STORAGE_KEY_DISPUTES, STORAGE_KEY_DISPUTE_SETTINGS, isValidStateTransition, DisputeTimelineEvent,
  DisputeCategory, DisputeOutcome, DisputeCreatorRole, DISPUTE_CATEGORY_LABELS, DISPUTE_OUTCOME_LABELS
} from "./disputeTypes";
import { DisputeCaseList } from "./DisputeCaseList";
import { DisputeCaseDetails } from "./DisputeCaseDetails";
import { DisputeSettings } from "./DisputeSettings";
import { eventDispatcher } from "../notificationEvents";
import { 
  ShieldAlert, Settings, ClipboardList, HelpCircle, AlertTriangle, 
  CheckCircle2, Flame, UserCheck, PlusCircle, X, Check, ShieldCheck
} from "lucide-react";

interface DisputeResolutionCenterProps {
  tournament: Tournament;
  currentUser?: { id: string; email: string; name: string; isOrganizer?: boolean } | null;
  onSystemLog?: (text: string) => void;
  onUpdateTournament?: (updated: Tournament) => void;
  isOrganizer?: boolean;
}

// Helper to update the match dispute fields recursively inside a tournament structure
const updateMatchDisputeFields = (
  tourney: Tournament,
  matchId: string,
  outcome: DisputeOutcome,
  notes: string
): Tournament => {
  const updateMatchInList = (matches: Match[]): Match[] => {
    return matches.map(m => {
      if (m.id === matchId) {
        return {
          ...m,
          disputeOutcome: outcome,
          disputeOutcomeNotes: notes
        };
      }
      return m;
    });
  };

  const updateRounds = (roundsList: any[]): any[] => {
    return roundsList.map(r => ({
      ...r,
      matches: updateMatchInList(r.matches || [])
    }));
  };

  const updated = { ...tourney };

  if (updated.rounds) {
    updated.rounds = updateRounds(updated.rounds);
  }

  if (updated.stages) {
    updated.stages = updated.stages.map(st => {
      const uSt = { ...st };
      if (uSt.rounds) uSt.rounds = updateRounds(uSt.rounds);
      if (uSt.playoffRounds) uSt.playoffRounds = updateRounds(uSt.playoffRounds);
      if (uSt.groups) {
        uSt.groups = uSt.groups.map((g: any) => ({
          ...g,
          rounds: updateRounds(g.rounds || [])
        }));
      }
      return uSt;
    });
  }

  if (updated.groups) {
    updated.groups = updated.groups.map(g => ({
      ...g,
      rounds: updateRounds(g.rounds || [])
    }));
  }

  if (updated.playoffRounds) {
    updated.playoffRounds = updateRounds(updated.playoffRounds);
  }

  return updated;
};

export const DisputeResolutionCenter: React.FC<DisputeResolutionCenterProps> = ({
  tournament,
  currentUser,
  onSystemLog,
  onUpdateTournament,
  isOrganizer: parentIsOrganizer
}) => {
  const [activeSubTab, setActiveSubTab] = React.useState<'queue' | 'settings'>('queue');
  const [selectedCaseId, setSelectedCaseId] = React.useState<string | null>(null);
  const [disputes, setDisputes] = React.useState<DisputeCase[]>([]);
  const [settings, setSettings] = React.useState<DisputePolicySettings>({
    policy: 'NEXT_ROUND',
    manualLockedMatchIds: []
  });

  // Simulator State for AI Studio Showcase (Requirement 14 & Roles)
  const [simulatedRole, setSimulatedRole] = React.useState<'ORGANIZER' | 'PLAYER' | 'TEAM_CAPTAIN' | 'TEAM_MANAGER' | 'MATCH_OFFICIAL'>(
    parentIsOrganizer ? 'ORGANIZER' : 'PLAYER'
  );

  // File Dispute Modal States
  const [isCreateModalOpen, setIsCreateModalOpen] = React.useState(false);
  const [selectedMatchId, setSelectedMatchId] = React.useState("");
  const [selectedCategory, setSelectedCategory] = React.useState<DisputeCategory>('RULE_VIOLATION');
  const [selectedPriority, setSelectedPriority] = React.useState<DisputePriority>('NORMAL');
  const [selectedCreatorRole, setSelectedCreatorRole] = React.useState<DisputeCreatorRole>('PLAYER');
  const [reportedByName, setReportedByName] = React.useState("");
  const [incidentSummaryText, setIncidentSummaryText] = React.useState("");
  const [filingError, setFilingError] = React.useState("");
  const [redirectingCaseId, setRedirectingCaseId] = React.useState<string | null>(null);

  const tournamentId = tournament.id;
  const isSimulatingOrganizer = simulatedRole === 'ORGANIZER';

  // 1. Get all matches from the tournament
  const tournamentMatches = React.useMemo(() => {
    const list: Match[] = [];
    const scanRounds = (roundsList: any[]) => {
      roundsList.forEach(r => {
        if (r.matches) {
          r.matches.forEach((m: Match) => {
            list.push(m);
          });
        }
      });
    };

    if (tournament.rounds) scanRounds(tournament.rounds);
    if (tournament.stages) {
      tournament.stages.forEach(st => {
        if (st.rounds) scanRounds(st.rounds);
      });
    }
    if (tournament.groups) {
      tournament.groups.forEach(g => {
        if (g.rounds) scanRounds(g.rounds);
      });
    }
    if (tournament.playoffRounds) scanRounds(tournament.playoffRounds);

    return list;
  }, [tournament]);

  // 2. Load settings and disputes from LocalStorage
  React.useEffect(() => {
    if (!tournamentId) return;

    // Load Settings
    const storedSettings = localStorage.getItem(`${STORAGE_KEY_DISPUTE_SETTINGS}${tournamentId}`);
    let loadedSettings: DisputePolicySettings = { policy: 'NEXT_ROUND', manualLockedMatchIds: [] };
    if (storedSettings) {
      try {
        loadedSettings = JSON.parse(storedSettings);
      } catch (e) {
        console.error("Error parsing stored dispute settings:", e);
      }
    }
    setSettings(loadedSettings);

    // Load Disputes
    const storedDisputes = localStorage.getItem(STORAGE_KEY_DISPUTES);
    let loadedDisputes: DisputeCase[] = [];
    if (storedDisputes) {
      try {
        const parsed = JSON.parse(storedDisputes);
        if (Array.isArray(parsed)) {
          // Filter to only those matching this tournamentId
          loadedDisputes = parsed.filter((d: DisputeCase) => d.tournamentId === tournamentId);
        }
      } catch (e) {
        console.error("Error parsing stored disputes:", e);
      }
    }

    // 3. Seed Showcase Data if none exist and we have matches
    if (loadedDisputes.length === 0 && tournamentMatches.length > 0) {
      const seeded = generateShowcaseDisputes(tournamentId, tournamentMatches, loadedSettings.policy);
      if (seeded.length > 0) {
        // Save back to master dispute storage list
        const allDisputesStored = storedDisputes ? JSON.parse(storedDisputes) : [];
        const otherTournamentsDisputes = allDisputesStored.filter((d: any) => d.tournamentId !== tournamentId);
        const merged = [...otherTournamentsDisputes, ...seeded];
        localStorage.setItem(STORAGE_KEY_DISPUTES, JSON.stringify(merged));
        loadedDisputes = seeded;
        if (onSystemLog) {
          onSystemLog(`Seeded context-aware showcase disputes (Captain, Official, Replay Required, Result Confirmed, Disqualification) for tournament ${tournamentId}.`);
        }
      }
    }

    setDisputes(loadedDisputes);
  }, [tournamentId, tournamentMatches]);

  // Sync role to default reportedByName when role changes
  React.useEffect(() => {
    if (simulatedRole === 'PLAYER') {
      setReportedByName("Simulated Player");
      setSelectedCreatorRole('PLAYER');
    } else if (simulatedRole === 'TEAM_CAPTAIN') {
      setReportedByName("Captain America");
      setSelectedCreatorRole('TEAM_CAPTAIN');
    } else if (simulatedRole === 'TEAM_MANAGER') {
      setReportedByName("Manager Stark");
      setSelectedCreatorRole('TEAM_MANAGER');
    } else if (simulatedRole === 'MATCH_OFFICIAL') {
      setReportedByName("Referee Nick Fury");
      setSelectedCreatorRole('MATCH_OFFICIAL');
    } else {
      setReportedByName(currentUser?.name || "Tournament Organizer");
    }
  }, [simulatedRole, currentUser]);

  const saveDisputesToMasterStorage = (updatedList: DisputeCase[]) => {
    const stored = localStorage.getItem(STORAGE_KEY_DISPUTES);
    let allStored: DisputeCase[] = [];
    if (stored) {
      try {
        allStored = JSON.parse(stored);
      } catch (e) {}
    }
    const filtered = allStored.filter(d => d.tournamentId !== tournamentId);
    const merged = [...filtered, ...updatedList];
    localStorage.setItem(STORAGE_KEY_DISPUTES, JSON.stringify(merged));
    setDisputes(updatedList);
  };

  const handleSaveSettings = (newSettings: DisputePolicySettings) => {
    localStorage.setItem(`${STORAGE_KEY_DISPUTE_SETTINGS}${tournamentId}`, JSON.stringify(newSettings));
    setSettings(newSettings);
  };

  // Helper to append a timeline event
  const createTimelineEvent = (
    type: DisputeTimelineEvent['type'],
    title: string,
    desc: string,
    author: string
  ): DisputeTimelineEvent => {
    return {
      id: `ev-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      type,
      title,
      description: desc,
      author
    };
  };

  // Status transitions handler with optional DisputeOutcome link
  const handleUpdateCaseStatus = (caseId: string, nextStatus: DisputeStatus, notes: string, outcome?: DisputeOutcome) => {
    const updated = disputes.map(dis => {
      if (dis.id === caseId) {
        if (!isValidStateTransition(dis.status, nextStatus)) return dis;

        const descriptionSuffix = outcome ? ` | Outcome: ${DISPUTE_OUTCOME_LABELS[outcome]}` : "";
        const timelineEvent = createTimelineEvent(
          nextStatus === 'RESOLVED' ? 'RESOLUTION' : 'STATUS_CHANGE',
          `Case status changed to ${nextStatus.replace('_', ' ')}`,
          `Official notes: "${notes}"${descriptionSuffix}`,
          currentUser?.name || "Tournament Organizer"
        );

        const newCase = {
          ...dis,
          status: nextStatus,
          timeline: [...dis.timeline, timelineEvent],
          resolutionNotes: notes,
          resolvedAt: ['RESOLVED', 'REJECTED', 'CLOSED'].includes(nextStatus) ? new Date().toISOString() : dis.resolvedAt,
          resolvedBy: ['RESOLVED', 'REJECTED', 'CLOSED'].includes(nextStatus) ? (currentUser?.name || "Organizer") : dis.resolvedBy,
          locked: nextStatus === 'CLOSED' ? true : dis.locked,
          outcome: nextStatus === 'RESOLVED' ? (outcome || 'RESULT_CONFIRMED') : dis.outcome
        };

        // Propagate official dispute outcome on resolving the dispute case
        if (nextStatus === 'RESOLVED' && outcome && onUpdateTournament) {
          const updatedT = updateMatchDisputeFields(tournament, dis.matchId, outcome, notes);
          onUpdateTournament(updatedT);
          if (onSystemLog) {
            onSystemLog(`Linked official dispute outcome "${outcome}" to Match #${dis.matchId} record.`);
          }
        }

        // Emit Operational Notifications
        eventDispatcher.emit({
          type: 'SYSTEM_ALERT',
          timestamp: new Date().toISOString(),
          recipientId: dis.reportedById || 'all',
          recipientType: 'Player',
          title: `🛡️ Dispute case #${dis.id} is ${nextStatus.replace('_', ' ')}`,
          message: `The tournament organizer updated your reported match dispute. Notes: ${notes.substring(0, 80)}...`,
          relatedTournamentId: tournamentId,
          relatedMatchId: dis.matchId,
          priority: 'HIGH'
        });

        return newCase;
      }
      return dis;
    });

    saveDisputesToMasterStorage(updated);
  };

  // Reopen Case Organizer Override
  const handleReopenCase = (caseId: string) => {
    const updated = disputes.map(dis => {
      if (dis.id === caseId) {
        const timelineEvent = createTimelineEvent(
          'REOPENED',
          "Case Reopened via Organizer Override",
          "This locked case was explicitly reopened by the tournament organizer. The match locks have been released for re-evaluation.",
          currentUser?.name || "Tournament Organizer"
        );

        const reopenedCase = {
          ...dis,
          status: 'UNDER_REVIEW' as DisputeStatus,
          locked: false,
          organizerOverrideUsed: true,
          timeline: [...dis.timeline, timelineEvent],
          resolvedAt: undefined,
          resolvedBy: undefined
        };

        // Notify
        eventDispatcher.emit({
          type: 'DISPUTE_OPENED',
          timestamp: new Date().toISOString(),
          recipientId: dis.reportedById || 'all',
          recipientType: 'Player',
          title: `🛡️ Dispute #${dis.id} REOPENED`,
          message: `Organizer bypassed locks and reopened dispute case #${dis.id} for match ${dis.matchId}.`,
          relatedTournamentId: tournamentId,
          relatedMatchId: dis.matchId,
          priority: 'CRITICAL'
        });

        return reopenedCase;
      }
      return dis;
    });

    saveDisputesToMasterStorage(updated);
  };

  // Handle filing a new dispute
  const handleFileDisputeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFilingError("");
    setRedirectingCaseId(null);

    if (!selectedMatchId) {
      setFilingError("Please select a match to dispute.");
      return;
    }
    if (!reportedByName.trim()) {
      setFilingError("Reporter's Name is required.");
      return;
    }
    if (!incidentSummaryText.trim()) {
      setFilingError("Please explain the rules breach or incident in the summary.");
      return;
    }

    const targetMatch = tournamentMatches.find(m => m.id === selectedMatchId);
    if (!targetMatch) {
      setFilingError("Selected match not found.");
      return;
    }

    // Constraint 1: ONE DISPUTE PER MATCH
    const activeCaseForMatch = disputes.find(
      d => d.matchId === selectedMatchId && !['CLOSED', 'RESOLVED', 'REJECTED'].includes(d.status)
    );

    if (activeCaseForMatch) {
      setRedirectingCaseId(activeCaseForMatch.id);
      setFilingError(`An active dispute already exists for this match. Redirecting to Case #${activeCaseForMatch.id}...`);
      
      // Auto-redirect to the existing case after a brief delay
      setTimeout(() => {
        setSelectedCaseId(activeCaseForMatch.id);
        setIsCreateModalOpen(false);
        setFilingError("");
        setRedirectingCaseId(null);
      }, 1500);
      return;
    }

    // Constraint 2: ROLES PERMISSIONS VALIDATION
    const isTeamTourney = tournament.type === 'Team' || tournament.tournamentType === 'TEAM';

    if (selectedCreatorRole === 'PLAYER' && isTeamTourney) {
      setFilingError("Dispute creation restricted: In Team tournaments, only Team Captains (or Team Managers) may file disputes.");
      return;
    }
    if (selectedCreatorRole === 'TEAM_CAPTAIN' && !isTeamTourney) {
      setFilingError("Dispute creation restricted: Team Captain role is not applicable to Solo/Individual tournaments.");
      return;
    }
    if (selectedCreatorRole === 'TEAM_MANAGER' && !isTeamTourney) {
      setFilingError("Dispute creation restricted: Team Managers are only applicable to Team tournaments.");
      return;
    }

    // Success: Create and append new dispute case
    const newCaseId = `dis-${tournamentId.substring(0, 4)}-${Math.floor(100 + Math.random() * 900)}`;
    const timelineEvent: DisputeTimelineEvent = {
      id: `ev-${newCaseId}-init`,
      timestamp: new Date().toISOString(),
      type: 'CREATED',
      title: "Dispute Case Created",
      description: `Dispute filed by ${reportedByName} as simulated ${selectedCreatorRole.replace('_', ' ')}. Category: ${DISPUTE_CATEGORY_LABELS[selectedCategory]}.`,
      author: reportedByName
    };

    const newDispute: DisputeCase = {
      id: newCaseId,
      tournamentId,
      matchId: selectedMatchId,
      reportedBy: reportedByName,
      reportedById: simulatedRole === 'PLAYER' ? targetMatch.playerAId : 'sim-user',
      assignedOfficialName: "Unassigned",
      priority: selectedPriority,
      status: 'OPEN',
      createdAt: new Date().toISOString(),
      incidentSummary: incidentSummaryText,
      evidenceIds: [],
      timeline: [timelineEvent],
      category: selectedCategory,
      creatorRole: selectedCreatorRole,
      policyApplied: settings.policy
    };

    const updatedList = [newDispute, ...disputes];
    saveDisputesToMasterStorage(updatedList);

    if (onSystemLog) {
      onSystemLog(`Created new dispute case #${newCaseId} for Match #${selectedMatchId} [Role: ${selectedCreatorRole}].`);
    }

    // Clear and Close Modal
    setIsCreateModalOpen(false);
    setSelectedMatchId("");
    setIncidentSummaryText("");
    setFilingError("");
  };

  // Find active case for inspection
  const activeCase = disputes.find(d => d.id === selectedCaseId);

  // Helper stats for headers
  const stats = React.useMemo(() => {
    return {
      total: disputes.length,
      open: disputes.filter(d => d.status === 'OPEN').length,
      review: disputes.filter(d => d.status === 'UNDER_REVIEW').length,
      resolved: disputes.filter(d => d.status === 'RESOLVED' || d.status === 'CLOSED').length,
    };
  }, [disputes]);

  return (
    <div className="space-y-6 font-sans text-left max-w-7xl mx-auto px-4 sm:px-6" id="bracket-champ-dispute-resolution-center">
      
      {/* SIMULATOR DASHBOARD BANNER */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4" id="role-simulation-banner">
        <div className="space-y-1">
          <h4 className="text-xs font-black text-blue-400 font-mono uppercase tracking-wider flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 shrink-0 text-blue-400 animate-pulse" />
            AI Studio Showcase Simulator
          </h4>
          <p className="text-[11px] text-slate-400 leading-relaxed font-sans max-w-2xl">
            Toggle simulated identities in real-time. Witness how the security rules adaptively lock down administration features for players, restrict creation permissions, and prevent duplicates.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 bg-slate-950 border border-slate-800 p-1.5 rounded-xl">
          <span className="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-wider px-2">Role:</span>
          <select
            value={simulatedRole}
            onChange={(e) => {
              const r = e.target.value as any;
              setSimulatedRole(r);
              if (onSystemLog) {
                onSystemLog(`Simulated role shifted to "${r}".`);
              }
            }}
            className="bg-slate-900 border-none text-xs text-blue-400 font-black font-sans py-1 px-3.5 rounded-lg focus:outline-none cursor-pointer"
            id="simulation-role-dropdown"
          >
            <option value="ORGANIZER">Organizer (Admin)</option>
            <option value="PLAYER">Participating Player</option>
            <option value="TEAM_CAPTAIN">Team Captain</option>
            <option value="TEAM_MANAGER">Team Manager (Prep Arch.)</option>
            <option value="MATCH_OFFICIAL">Match Official (Referee)</option>
          </select>
        </div>
      </div>

      {/* MODULE HEADER AND QUICK STATS */}
      {!selectedCaseId && (
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-850 pb-5">
          <div className="space-y-1">
            <h1 className="text-xl font-black text-slate-100 flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-blue-400" />
              Dispute Resolution Center
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">
              Strictly structured tournament litigation desk. Investigate rules breaches, evaluate logs, and resolve score discrepancies authoritatively.
            </p>
          </div>

          {/* Quick stats indicator panel */}
          <div className="grid grid-cols-4 gap-2 text-center" id="disputes-kpi-grid">
            <div className="px-3 py-1.5 bg-slate-950 border border-slate-900 rounded-xl">
              <span className="text-[10px] font-mono font-bold text-slate-500 block uppercase">Total</span>
              <span className="text-sm font-black text-slate-200">{stats.total}</span>
            </div>
            <div className="px-3 py-1.5 bg-slate-950 border border-slate-900 rounded-xl">
              <span className="text-[10px] font-mono font-bold text-slate-500 block uppercase">Open</span>
              <span className="text-sm font-black text-blue-400">{stats.open}</span>
            </div>
            <div className="px-3 py-1.5 bg-slate-950 border border-slate-900 rounded-xl">
              <span className="text-[10px] font-mono font-bold text-slate-500 block uppercase">In Review</span>
              <span className="text-sm font-black text-amber-400">{stats.review}</span>
            </div>
            <div className="px-3 py-1.5 bg-slate-950 border border-slate-900 rounded-xl">
              <span className="text-[10px] font-mono font-bold text-slate-500 block uppercase">Resolved</span>
              <span className="text-sm font-black text-emerald-400">{stats.resolved}</span>
            </div>
          </div>
        </div>
      )}

      {/* RENDER ACTIVE CASE OR THE LISTS VIEW */}
      {activeCase ? (
        <div className="space-y-4">
          {/* Warn non-organizer viewing admin case detail restrictions */}
          {!isSimulatingOrganizer && (
            <div className="p-3.5 bg-blue-950/20 border border-blue-900/40 rounded-xl flex items-center gap-2.5 text-xs text-blue-400">
              <InfoIcon className="h-4.5 w-4.5 text-blue-400 shrink-0" />
              <span><strong>Viewer Mode:</strong> You are inspecting this case as a competitor. Decision Console features are locked for your security.</span>
            </div>
          )}

          <DisputeCaseDetails
            dispute={activeCase}
            tournament={tournament}
            onUpdateStatus={handleUpdateCaseStatus}
            onReopenCase={handleReopenCase}
            onSystemLog={onSystemLog}
            onBack={() => setSelectedCaseId(null)}
          />
        </div>
      ) : (
        <div className="space-y-5">
          {/* TOURNAMENT COMPILATION STATE CHECK */}
          {tournamentMatches.length === 0 ? (
            <div className="bg-slate-950 border border-slate-850 p-8 rounded-2xl text-center max-w-md mx-auto space-y-3" id="no-brackets-alert">
              <AlertTriangle className="h-10 w-10 text-amber-400 mx-auto animate-pulse" />
              <div className="space-y-1">
                <h3 className="text-xs font-mono font-black uppercase text-amber-400 tracking-wider">
                  Bracket is Empty / Draft State
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  You must generate the tournament bracket tree and start matches before any disputes or reports can be filed.
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* SUB NAVIGATION BAR */}
              <div className="flex border-b border-slate-900 justify-between items-center" id="disputes-sub-tab-bar">
                <div className="flex">
                  <button
                    onClick={() => setActiveSubTab('queue')}
                    className={`px-4 py-2 text-xs font-bold transition flex items-center gap-1.5 border-b-2 cursor-pointer ${
                      activeSubTab === 'queue'
                        ? "border-blue-600 text-slate-200"
                        : "border-transparent text-slate-500 hover:text-slate-300"
                    }`}
                  >
                    <ClipboardList className="w-3.5 h-3.5" />
                    Disputes Queue ({disputes.length})
                  </button>
                  {isSimulatingOrganizer && (
                    <button
                      onClick={() => setActiveSubTab('settings')}
                      className={`px-4 py-2 text-xs font-bold transition flex items-center gap-1.5 border-b-2 cursor-pointer ${
                        activeSubTab === 'settings'
                          ? "border-blue-600 text-slate-200"
                          : "border-transparent text-slate-500 hover:text-slate-300"
                      }`}
                    >
                      <Settings className="w-3.5 h-3.5" />
                      Dispute Window Policy
                    </button>
                  )}
                </div>

                {/* File Dispute Button */}
                <button
                  onClick={() => {
                    setFilingError("");
                    setRedirectingCaseId(null);
                    setIsCreateModalOpen(true);
                  }}
                  className="px-3.5 py-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-black rounded-lg transition flex items-center gap-1 cursor-pointer shadow-lg shadow-blue-950/20 mr-2"
                  id="btn-file-new-dispute"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>File Dispute</span>
                </button>
              </div>

              {/* RENDER TAB COMPONENT */}
              {activeSubTab === 'queue' ? (
                <DisputeCaseList
                  disputes={disputes}
                  onSelectCase={(id) => setSelectedCaseId(id)}
                />
              ) : (
                isSimulatingOrganizer ? (
                  <DisputeSettings
                    tournamentId={tournamentId}
                    currentSettings={settings}
                    onSaveSettings={handleSaveSettings}
                    onSystemLog={onSystemLog}
                  />
                ) : (
                  <div className="p-8 text-center bg-slate-950 rounded-2xl border border-slate-900 text-slate-400 text-xs">
                    Administrative Policy controls are locked for Organizer role simulation only.
                  </div>
                )
              )}
            </>
          )}
        </div>
      )}

      {/* CREATE NEW DISPUTE MODAL */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/90 backdrop-blur-md p-4 animate-fadeIn">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-950 p-6 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-900 pb-3">
              <h3 className="text-sm font-black text-slate-100 flex items-center gap-1.5">
                <ShieldAlert className="h-4.5 w-4.5 text-blue-400" />
                File New Dispute Case
              </h3>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="text-slate-500 hover:text-slate-300 transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleFileDisputeSubmit} className="space-y-4 text-left">
              {filingError && (
                <div className={`p-3 border rounded-xl text-xs flex items-start gap-2 ${
                  redirectingCaseId 
                    ? "bg-blue-500/10 border-blue-500/25 text-blue-400"
                    : "bg-rose-500/10 border-rose-500/20 text-rose-400"
                }`}>
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 animate-bounce" />
                  <div className="space-y-1">
                    <span className="font-semibold block">{filingError}</span>
                    {redirectingCaseId && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCaseId(redirectingCaseId);
                          setIsCreateModalOpen(false);
                          setFilingError("");
                          setRedirectingCaseId(null);
                        }}
                        className="text-[10px] bg-blue-700 hover:bg-blue-800 text-white font-extrabold px-2.5 py-1 rounded transition mt-1.5 cursor-pointer block text-center"
                      >
                        Redirect Now to Case #{redirectingCaseId}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Select Target Match */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-mono font-extrabold text-slate-500 uppercase tracking-wider block">
                  Select Match Under Dispute *
                </label>
                <select
                  value={selectedMatchId}
                  onChange={(e) => setSelectedMatchId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-800 focus:border-blue-500/50 rounded-xl text-xs text-slate-200 font-medium focus:outline-none transition font-sans cursor-pointer"
                  id="form-match-selector"
                  required
                >
                  <option value="">-- Choose Match --</option>
                  {tournamentMatches.map((m) => (
                    <option key={m.id} value={m.id}>
                      Match #{m.id.substring(0, 8)}: {m.playerAName || 'TBD'} vs {m.playerBName || 'TBD'} ({m.scoreA !== undefined ? m.scoreA : '-'}:{m.scoreB !== undefined ? m.scoreB : '-'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Simulated Creator Role */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono font-extrabold text-slate-500 uppercase tracking-wider block">
                    Filing Under Role *
                  </label>
                  <select
                    value={selectedCreatorRole}
                    onChange={(e) => {
                      const r = e.target.value as DisputeCreatorRole;
                      setSelectedCreatorRole(r);
                      if (r === 'PLAYER') {
                        setReportedByName("Simulated Player");
                      } else if (r === 'TEAM_CAPTAIN') {
                        setReportedByName("Captain Rogers");
                      } else if (r === 'TEAM_MANAGER') {
                        setReportedByName("Manager Stark");
                      } else if (r === 'MATCH_OFFICIAL') {
                        setReportedByName("Referee Fury");
                      }
                    }}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 focus:border-blue-500/50 rounded-xl text-xs text-slate-200 font-semibold focus:outline-none transition font-sans cursor-pointer"
                    id="form-creator-role-selector"
                  >
                    <option value="PLAYER">Player (Solo Only)</option>
                    <option value="TEAM_CAPTAIN">Team Captain (Team Only)</option>
                    <option value="TEAM_MANAGER">Team Manager (Prep Arch.)</option>
                    <option value="MATCH_OFFICIAL">Match Official / Referee</option>
                  </select>
                </div>

                {/* Category Selection */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono font-extrabold text-slate-500 uppercase tracking-wider block">
                    Dispute Category *
                  </label>
                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value as DisputeCategory)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 focus:border-blue-500/50 rounded-xl text-xs text-slate-200 font-semibold focus:outline-none transition font-sans cursor-pointer"
                    id="form-category-selector"
                  >
                    {(Object.keys(DISPUTE_CATEGORY_LABELS) as DisputeCategory[]).map((key) => (
                      <option key={key} value={key}>
                        {DISPUTE_CATEGORY_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Reporter's Name */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono font-extrabold text-slate-500 uppercase tracking-wider block">
                    Reporter Name *
                  </label>
                  <input
                    type="text"
                    value={reportedByName}
                    onChange={(e) => setReportedByName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 focus:border-blue-500/50 rounded-xl text-xs text-slate-200 font-semibold focus:outline-none transition font-sans"
                    id="form-reporter-name-input"
                    required
                  />
                </div>

                {/* Severity Selection */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono font-extrabold text-slate-500 uppercase tracking-wider block">
                    Dispute Severity *
                  </label>
                  <select
                    value={selectedPriority}
                    onChange={(e) => setSelectedPriority(e.target.value as DisputePriority)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 focus:border-blue-500/50 rounded-xl text-xs text-slate-200 font-semibold focus:outline-none transition font-sans cursor-pointer"
                    id="form-priority-selector"
                  >
                    <option value="LOW">Low</option>
                    <option value="NORMAL">Normal</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                </div>
              </div>

              {/* Dispute Summary Textarea */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-mono font-extrabold text-slate-500 uppercase tracking-wider block">
                  Incident Report Summary *
                </label>
                <textarea
                  value={incidentSummaryText}
                  onChange={(e) => setIncidentSummaryText(e.target.value)}
                  rows={4}
                  placeholder="Clearly explain the rule infraction, server lag spikes, or equipment failure that took place. Cite bracket rounds..."
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-800 focus:border-blue-500/50 rounded-xl text-xs text-slate-200 leading-relaxed focus:outline-none transition resize-none placeholder:text-slate-500 font-sans"
                  id="form-summary-textarea"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-900">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="h-9 px-4 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl text-slate-300 text-xs font-bold transition cursor-pointer"
                  id="btn-cancel-dispute"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 px-5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-black rounded-xl transition cursor-pointer flex items-center gap-1 shadow-lg shadow-blue-900/10"
                  id="btn-submit-dispute"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>File Dispute Ticket</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

// Help icon component
const InfoIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
  <svg 
    viewBox="0 0 24 24" 
    fill="none" 
    stroke="currentColor" 
    strokeWidth="2" 
    strokeLinecap="round" 
    strokeLinejoin="round" 
    {...props}
  >
    <circle cx="12" cy="12" r="10" />
    <path d="M12 16v-4" />
    <path d="M12 8h.01" />
  </svg>
);

// SHOWCASE DISPUTES GENERATOR (Requirement 14)
function generateShowcaseDisputes(
  tournamentId: string,
  matches: Match[],
  policyApplied: DisputePolicy
): DisputeCase[] {
  if (matches.length === 0) return [];

  // Let's grab some matches to bind to
  const match1 = matches[0];
  const match2 = matches[1] || match1;
  const match3 = matches[2] || match2;
  const match4 = matches[3] || match3;
  const match5 = matches[4] || match4;
  const match6 = matches[5] || match5;

  const baseDate = new Date();

  // Create timeline helper
  const createTimeline = (
    caseId: string,
    match: Match,
    status: DisputeStatus,
    reporter: string,
    outcome?: DisputeOutcome,
    creatorRole?: DisputeCreatorRole,
    category?: DisputeCategory
  ): DisputeTimelineEvent[] => {
    const list: DisputeTimelineEvent[] = [
      {
        id: `ev-${caseId}-1`,
        timestamp: new Date(baseDate.getTime() - 4 * 60 * 60 * 1000).toISOString(),
        type: 'CREATED',
        title: "Dispute Claim Filed",
        description: `Claim raised regarding set score. Simulated Role: ${creatorRole || 'Competitor'}. Category: ${category || 'Incident'}.`,
        author: reporter
      }
    ];

    if (status !== 'OPEN') {
      list.push({
        id: `ev-${caseId}-2`,
        timestamp: new Date(baseDate.getTime() - 3 * 60 * 60 * 1000).toISOString(),
        type: 'STATUS_CHANGE',
        title: "Placed Under Review",
        description: "Tournament organizer accepted the dispute and placed it in active investigation.",
        author: "Tournament Organizer"
      });
    }

    if (status === 'RESOLVED') {
      const outcomeLabel = outcome ? DISPUTE_OUTCOME_LABELS[outcome] : "Uphold Claim";
      list.push({
        id: `ev-${caseId}-4`,
        timestamp: new Date(baseDate.getTime() - 1 * 60 * 60 * 1000).toISOString(),
        type: 'RESOLUTION',
        title: `Dispute Resolved: ${outcomeLabel}`,
        description: "Official match inspection complete. Official score outcome stored with the match record.",
        author: "Tournament Organizer"
      });
    }

    if (status === 'REJECTED') {
      list.push({
        id: `ev-${caseId}-5`,
        timestamp: new Date(baseDate.getTime() - 1 * 60 * 60 * 1000).toISOString(),
        type: 'RESOLUTION',
        title: "Dispute Rejected",
        description: "Infraction claim unsubstantiated. Previous score remains.",
        author: "Tournament Organizer"
      });
    }

    if (status === 'CLOSED') {
      list.push({
        id: `ev-${caseId}-6`,
        timestamp: new Date(baseDate.getTime() - 30 * 60 * 1000).toISOString(),
        type: 'STATUS_CHANGE',
        title: "Archived & Locked",
        description: "Dispute ticket archived. Permanent outcome recorded.",
        author: "System Automated"
      });
    }

    return list;
  };

  const disputesList: DisputeCase[] = [];

  // Case 1: Captain Dispute (Scenario 1)
  disputesList.push({
    id: `dis-${tournamentId.substring(0,4)}-101`,
    tournamentId,
    matchId: match1.id,
    reportedBy: "Captain Rogers",
    reportedById: match1.playerAId,
    assignedOfficialName: "Referee Alex",
    priority: "HIGH",
    status: "OPEN",
    createdAt: new Date(baseDate.getTime() - 4 * 60 * 60 * 1000).toISOString(),
    incidentSummary: `Opponent team fielded an unregistered player during the final match point. We flagged this in chat and have screenshots.`,
    evidenceIds: [],
    timeline: createTimeline(`dis-101`, match1, 'OPEN', "Captain Rogers", undefined, 'TEAM_CAPTAIN', 'RULE_VIOLATION'),
    policyApplied,
    creatorRole: 'TEAM_CAPTAIN',
    category: 'RULE_VIOLATION'
  });

  // Case 2: Official Dispute (Scenario 2)
  disputesList.push({
    id: `dis-${tournamentId.substring(0,4)}-102`,
    tournamentId,
    matchId: match2.id,
    reportedBy: "Referee Alex",
    reportedById: 'official-ref',
    assignedOfficialName: "Admin Chief",
    priority: "CRITICAL",
    status: "UNDER_REVIEW",
    createdAt: new Date(baseDate.getTime() - 3.5 * 60 * 60 * 1000).toISOString(),
    incidentSummary: `Official match inspection detected anomalous player inputs and packet manipulation metrics consistent with third-party software assistance.`,
    evidenceIds: [],
    timeline: createTimeline(`dis-102`, match2, 'UNDER_REVIEW', "Referee Alex", undefined, 'MATCH_OFFICIAL', 'CHEATING_SUSPICION'),
    policyApplied,
    creatorRole: 'MATCH_OFFICIAL',
    category: 'CHEATING_SUSPICION'
  });

  // Case 3: Replay Required (Scenario 3)
  disputesList.push({
    id: `dis-${tournamentId.substring(0,4)}-103`,
    tournamentId,
    matchId: match3.id,
    reportedBy: "Alpha Competitor",
    reportedById: match3.playerAId,
    assignedOfficialName: "Referee Alex",
    priority: "NORMAL",
    status: "RESOLVED",
    createdAt: new Date(baseDate.getTime() - 3 * 60 * 60 * 1000).toISOString(),
    incidentSummary: `Power grid failure on Main Arena station mid-game led to immediate console shutdowns. Both teams agree on replay.`,
    evidenceIds: [],
    timeline: createTimeline(`dis-103`, match3, 'RESOLVED', "Alpha Competitor", 'REPLAY_REQUIRED', 'PLAYER', 'TECHNICAL_ISSUE'),
    resolutionNotes: "Power surge verified. Replay mandated under Section 9.1 rules.",
    resolvedAt: new Date(baseDate.getTime() - 2 * 60 * 60 * 1000).toISOString(),
    resolvedBy: "Referee Alex",
    policyApplied,
    creatorRole: 'PLAYER',
    category: 'TECHNICAL_ISSUE',
    outcome: 'REPLAY_REQUIRED'
  });

  // Case 4: Result Confirmed (Scenario 4)
  disputesList.push({
    id: `dis-${tournamentId.substring(0,4)}-104`,
    tournamentId,
    matchId: match4.id,
    reportedBy: "Beta Competitor",
    reportedById: match4.playerBId,
    assignedOfficialName: "Lead Referee",
    priority: "LOW",
    status: "RESOLVED",
    createdAt: new Date(baseDate.getTime() - 2 * 60 * 60 * 1000).toISOString(),
    incidentSummary: `Disagreement on score submittal. Competitor A submitted 2-1 but Competitor B disputed claiming 2-0. Verified stream.`,
    evidenceIds: [],
    timeline: createTimeline(`dis-104`, match4, 'RESOLVED', "Beta Competitor", 'RESULT_CONFIRMED', 'PLAYER', 'RULE_VIOLATION'),
    resolutionNotes: "VOD replay inspected. Competitor B did win a single set. Result 2-1 confirmed official.",
    resolvedAt: new Date(baseDate.getTime() - 1 * 60 * 60 * 1000).toISOString(),
    resolvedBy: "Lead Referee",
    policyApplied,
    creatorRole: 'PLAYER',
    category: 'RULE_VIOLATION',
    outcome: 'RESULT_CONFIRMED'
  });

  // Case 5: Disqualification (Scenario 5)
  disputesList.push({
    id: `dis-${tournamentId.substring(0,4)}-105`,
    tournamentId,
    matchId: match5.id,
    reportedBy: "Admin Chief",
    reportedById: 'official-admin',
    assignedOfficialName: "Admin Chief",
    priority: "CRITICAL",
    status: "RESOLVED",
    createdAt: new Date(baseDate.getTime() - 1.5 * 60 * 60 * 1000).toISOString(),
    incidentSummary: `A player on Team Specter was found using macro-scripts during Stage 1. Evidence was verified by logs and official match referees.`,
    evidenceIds: [],
    timeline: createTimeline(`dis-105`, match5, 'RESOLVED', "Admin Chief", 'DISQUALIFICATION', 'MATCH_OFFICIAL', 'CHEATING_SUSPICION'),
    resolutionNotes: "Script use proven. Team Specter disqualified from the tournament immediately.",
    resolvedAt: new Date(baseDate.getTime() - 30 * 60 * 1000).toISOString(),
    resolvedBy: "Admin Chief",
    policyApplied,
    creatorRole: 'MATCH_OFFICIAL',
    category: 'CHEATING_SUSPICION',
    outcome: 'DISQUALIFICATION'
  });

  // Case 6: Locked/Closed with Organizer Override
  const reopenedTimeline = createTimeline(`dis-106`, match6, 'CLOSED', "Charlie Competitor", 'ADMIN_DECISION', 'PLAYER', 'EQUIPMENT_ISSUE');
  reopenedTimeline.push({
    id: `ev-reopen-override-showcase`,
    timestamp: new Date(baseDate.getTime() - 15 * 60 * 1000).toISOString(),
    type: 'REOPENED',
    title: "Case Reopened (Bypassed)",
    description: "This dispute was closed, but reopened by the tournament organizer to swap equipment and re-test controllers.",
    author: "Tournament Organizer"
  });

  disputesList.push({
    id: `dis-${tournamentId.substring(0,4)}-106`,
    tournamentId,
    matchId: match6.id,
    reportedBy: "Charlie Competitor",
    reportedById: match6.playerAName ? match6.playerAId : 'sim-charlie',
    assignedOfficialName: "Admin Chief",
    priority: "HIGH",
    status: "CLOSED",
    createdAt: new Date(baseDate.getTime() - 6 * 60 * 60 * 1000).toISOString(),
    incidentSummary: `Dispute regarding tournament-provided controllers having stuck buttons. Organizer bypassed lock to grant administrative replacement decision.`,
    evidenceIds: [],
    timeline: reopenedTimeline,
    policyApplied,
    creatorRole: 'PLAYER',
    category: 'EQUIPMENT_ISSUE',
    outcome: 'ADMIN_DECISION',
    organizerOverrideUsed: true
  });

  return disputesList;
}
