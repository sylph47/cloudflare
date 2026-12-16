/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { 
  Flame, 
  ShieldAlert, 
  Play, 
  Pause, 
  CheckCircle2, 
  AlertTriangle, 
  X, 
  ChevronRight, 
  PhoneCall, 
  BookOpen, 
  User, 
  GitFork, 
  History, 
  Save, 
  Users, 
  Clock, 
  FileText,
  AlertCircle
} from "lucide-react";
import { Match, Tournament, MatchStatus, UserProfile } from "../types";
import { isOnlineOrEsportsTournament } from "../utils/tournamentResourceRules";
import { isTournamentClosed } from "../utils/officialAssignments";
import { OfficialTimer } from "./OfficialTimer";
import { EvidenceUploader } from "./EvidenceUploader";
import { IncidentReportModal } from "./IncidentReportModal";
import { 
  OfficialEvidence, 
  getEvidenceForMatch, 
  getIncidentReports, 
  addIncidentReport,
  deleteEvidenceRecord
} from "../utils/officialEvidence";
import { 
  emitMatchStarted, 
  emitMatchPaused, 
  emitMatchResumed, 
  emitMatchDelayed, 
  emitMatchCancelRequested, 
  emitMatchCompleted, 
  emitIncidentReported, 
  emitCompetitorStatusAlert 
} from "../utils/officialEvents";

interface MatchControlPanelProps {
  match: Match;
  tournament: Tournament;
  onUpdateMatch: (updatedMatch: Match) => void;
  onClose: () => void;
  currentUser?: UserProfile | null;
}

export const MatchControlPanel: React.FC<MatchControlPanelProps> = ({
  match,
  tournament,
  onUpdateMatch,
  onClose,
  currentUser
}) => {
  const isOnline = isOnlineOrEsportsTournament(tournament);
  const isTournamentReadOnly = isTournamentClosed(tournament);

  // Navigation / Tabs (Mobile Only)
  const [activeMobileTab, setActiveMobileTab] = React.useState<'control' | 'players' | 'evidence'>('control');

  // Match Status & States
  const [matchStatus, setMatchStatus] = React.useState<MatchStatus>(match.status);
  const [isPaused, setIsPaused] = React.useState(() => {
    if (typeof window !== "undefined") {
      const savedActive = localStorage.getItem(`ref_timer_active_${match.id}`);
      return savedActive === "false" && match.status === MatchStatus.LIVE;
    }
    return false;
  });
  const [isDelayed, setIsDelayed] = React.useState(match.isDelayed || false);
  const [delayReason, setDelayReason] = React.useState(match.delayReason || "");
  const [showDelayInput, setShowDelayInput] = React.useState(false);

  // Score Reporting
  const [scoreA, setScoreA] = React.useState<number>(match.scoreA !== undefined ? match.scoreA : 0);
  const [scoreB, setScoreB] = React.useState<number>(match.scoreB !== undefined ? match.scoreB : 0);
  const [winner, setWinner] = React.useState<'A' | 'B' | 'draw' | null>(match.winnerAOrB || null);
  const [showScoreSubmission, setShowScoreSubmission] = React.useState(false);

  // Player Statuses
  const [playerAStatus, setPlayerAStatus] = React.useState<string>("Checked In");
  const [playerBStatus, setPlayerBStatus] = React.useState<string>("Checked In");

  // Private notes
  const [privateNotes, setPrivateNotes] = React.useState(
    () => localStorage.getItem(`ref_notes_${match.id}`) || ""
  );
  const [notesSaved, setNotesSaved] = React.useState(false);

  // Evidence & Incidents State
  const [evidenceList, setEvidenceList] = React.useState<OfficialEvidence[]>(() => getEvidenceForMatch(match.id));
  const [incidents, setIncidents] = React.useState(() => getIncidentReports(match.id));
  const [isIncidentModalOpen, setIsIncidentModalOpen] = React.useState(false);

  // Cancel Match Request
  const [cancelReason, setCancelReason] = React.useState("");
  const [showCancelConfirmation, setShowCancelConfirmation] = React.useState(false);
  const [cancelRequested, setCancelRequested] = React.useState(false);

  // Modals & Panels overlays
  const [activeOverlay, setActiveOverlay] = React.useState<'rules' | 'profile' | 'history' | null>(null);
  const [callOrganizerSuccess, setCallOrganizerSuccess] = React.useState(false);

  // Audit Logs for this match officiating session
  const [auditLogs, setAuditLogs] = React.useState<Array<{ time: string; text: string }>>([
    { time: new Date(Date.now() - 300000).toISOString(), text: "Match loaded in Referee Workspace." }
  ]);

  const refereeName = currentUser?.name || currentUser?.username || "Official Referee";

  // Auto-sync score inputs with match
  React.useEffect(() => {
    if (match.scoreA !== undefined) setScoreA(match.scoreA);
    if (match.scoreB !== undefined) setScoreB(match.scoreB);
    if (match.winnerAOrB) setWinner(match.winnerAOrB);
    setMatchStatus(match.status);
    setIsDelayed(match.isDelayed || false);
    setDelayReason(match.delayReason || "");

    // Reload private notes, evidence and incidents for the active match
    setPrivateNotes(localStorage.getItem(`ref_notes_${match.id}`) || "");
    setEvidenceList(getEvidenceForMatch(match.id));
    setIncidents(getIncidentReports(match.id));

    // Resolve persistent paused status
    const savedActive = localStorage.getItem(`ref_timer_active_${match.id}`);
    setIsPaused(savedActive === "false" && match.status === MatchStatus.LIVE);

    // Reset overlay elements and sub-drawers
    setCancelRequested(false);
    setCancelReason("");
    setShowCancelConfirmation(false);
    setShowScoreSubmission(false);

    setAuditLogs([
      { time: new Date().toISOString(), text: `Match #${match.matchNumber || match.id} focused in Referee Workspace.` }
    ]);
  }, [match]);

  const addAuditLog = (text: string) => {
    setAuditLogs(prev => [{ time: new Date().toISOString(), text }, ...prev]);
  };

  // --- Match Lifecycle Operations ---
  const handleStartMatch = () => {
    if (isTournamentReadOnly) return;
    setMatchStatus(MatchStatus.LIVE);
    setIsPaused(false);
    
    // Create copy with updated status
    const updated: Match = {
      ...match,
      status: MatchStatus.LIVE
    };
    onUpdateMatch(updated);
    emitMatchStarted(tournament.id, match.id, `${match.playerAName || "TBD"} vs ${match.playerBName || "TBD"}`, refereeName);
    addAuditLog("Match started: status changed to LIVE.");
  };

  const handlePauseMatch = () => {
    if (isTournamentReadOnly) return;
    setIsPaused(true);
    emitMatchPaused(tournament.id, match.id, `${match.playerAName || "TBD"} vs ${match.playerBName || "TBD"}`, "Standard Referee Timeout", refereeName);
    addAuditLog("Match paused.");
  };

  const handleResumeMatch = () => {
    if (isTournamentReadOnly) return;
    setIsPaused(false);
    setMatchStatus(MatchStatus.LIVE);
    emitMatchResumed(tournament.id, match.id, `${match.playerAName || "TBD"} vs ${match.playerBName || "TBD"}`, refereeName);
    addAuditLog("Match resumed: status restored to LIVE.");
  };

  const handleDelayMatch = () => {
    if (isTournamentReadOnly) return;
    if (!delayReason.trim()) {
      alert("Please provide a delay reason first.");
      return;
    }
    setIsDelayed(true);
    setShowDelayInput(false);
    
    const updated: Match = {
      ...match,
      isDelayed: true,
      delayReason
    };
    onUpdateMatch(updated);
    emitMatchDelayed(tournament.id, match.id, `${match.playerAName || "TBD"} vs ${match.playerBName || "TBD"}`, delayReason, refereeName);
    addAuditLog(`Match marked as Delayed. Reason: ${delayReason}`);
  };

  const handleCancelRequestSubmit = () => {
    if (isTournamentReadOnly) return;
    if (!cancelReason.trim()) {
      alert("Please specify why this match must be cancelled.");
      return;
    }
    setCancelRequested(true);
    setShowCancelConfirmation(false);
    emitMatchCancelRequested(tournament.id, match.id, `${match.playerAName || "TBD"} vs ${match.playerBName || "TBD"}`, cancelReason, refereeName);
    addAuditLog(`Match cancellation requested. Reason: ${cancelReason}`);
  };

  const handleCompleteMatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (isTournamentReadOnly) return;
    if (!winner) {
      alert("Please select the winning side before completing the match.");
      return;
    }

    const updated: Match = {
      ...match,
      status: MatchStatus.COMPLETED,
      scoreA,
      scoreB,
      winnerAOrB: winner
    };

    onUpdateMatch(updated);
    setMatchStatus(MatchStatus.COMPLETED);
    setShowScoreSubmission(false);

    const winnerName = winner === 'A' ? (match.playerAName || "Player A") : (match.playerBName || "Player B");
    emitMatchCompleted(tournament.id, match.id, `${match.playerAName || "TBD"} vs ${match.playerBName || "TBD"}`, `${scoreA}-${scoreB}`, winnerName, refereeName);
    addAuditLog(`Match completed. Winner: ${winnerName} with score ${scoreA}-${scoreB}.`);
  };

  // --- Player Status updates ---
  const handlePlayerStatusChange = (player: 'A' | 'B', status: string) => {
    const playerName = player === 'A' ? (match.playerAName || "Player A") : (match.playerBName || "Player B");
    if (player === 'A') {
      setPlayerAStatus(status);
    } else {
      setPlayerBStatus(status);
    }

    emitCompetitorStatusAlert(tournament.id, match.id, playerName, status, refereeName);
    addAuditLog(`Marked competitor "${playerName}" status as ${status}.`);
  };

  // --- Private Notes persistence ---
  const handleSaveNotes = () => {
    localStorage.setItem(`ref_notes_${match.id}`, privateNotes);
    setNotesSaved(true);
    addAuditLog("Saved private match notes.");
    setTimeout(() => setNotesSaved(false), 2000);
  };

  // --- Evidence Upload & Incident Reporting ---
  const handleEvidenceUploaded = (newEv: OfficialEvidence) => {
    setEvidenceList(prev => [...prev, newEv]);
    addAuditLog(`Evidence uploaded: "${newEv.fileName}".`);
  };

  const handleEvidenceDeleted = (id: string) => {
    setEvidenceList(prev => prev.filter(e => e.id !== id));
    deleteEvidenceRecord(id);
    addAuditLog("Deleted evidence attachment.");
  };

  const handleIncidentReported = (
    type: 'CONDUCT' | 'TECHNICAL' | 'RULE_DISPUTE' | 'OTHER',
    description: string,
    priority: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL',
    evidenceId?: string
  ) => {
    const newReport = addIncidentReport(match.id, tournament.id, type, description, priority, evidenceId);
    setIncidents(prev => [newReport, ...prev]);
    emitIncidentReported(tournament.id, match.id, type, description, priority, refereeName);
    addAuditLog(`Filed incident report (Type: ${type}, Severity: ${priority}).`);
  };

  // --- Quick Actions ---
  const handleCallOrganizer = () => {
    setCallOrganizerSuccess(true);
    addAuditLog("Urgent call request dispatched to tournament directors.");
    emitIncidentReported(tournament.id, match.id, "ASSISTANCE_REQUIRED", "Referee is requesting organizer presence at Court/Station.", "HIGH", refereeName);
    setTimeout(() => setCallOrganizerSuccess(false), 3000);
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl font-sans text-left max-w-6xl mx-auto" id="match-control-workspace">
      
      {/* 1. MATCH HEADER INFORMATION */}
      <div className="p-6 bg-slate-950 border-b border-slate-850 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-slate-500 uppercase tracking-wider">
            <span>{tournament.name}</span>
            <ChevronRight className="h-3 w-3" />
            <span>{match.roundName || `Round ${match.roundNumber}`}</span>
            <ChevronRight className="h-3 w-3" />
            <span>Match #{match.matchNumber || match.id}</span>
          </div>

          <h2 className="text-xl font-extrabold text-white mt-1 tracking-tight flex items-center gap-2">
            {match.playerAName || "TBD"} <span className="text-slate-500 font-mono text-xs">VS</span> {match.playerBName || "TBD"}
          </h2>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400 mt-2 font-mono">
            {!isOnline && (
              <div className="flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-slate-500" />
                <span>Court / Station: <strong className="text-slate-200">{match.resource || "Main Arena"}</strong></span>
              </div>
            )}
            <div className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-slate-500" />
              <span>Scheduled: <strong className="text-slate-200">{match.time || "14:00 UTC"}</strong></span>
            </div>
          </div>
        </div>

        {/* Status Badges */}
        <div className="flex items-center gap-2 shrink-0">
          {cancelRequested ? (
            <span className="px-3 py-1 rounded-full bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-bold uppercase tracking-wide">
              Cancellation Pending
            </span>
          ) : isPaused ? (
            <span className="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 text-xs font-bold uppercase tracking-wide flex items-center gap-1 animate-pulse">
              <Pause className="h-3 w-3 fill-amber-400" /> Paused
            </span>
          ) : isDelayed ? (
            <span className="px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs font-bold uppercase tracking-wide flex items-center gap-1">
              <AlertTriangle className="h-3 w-3" /> Delayed
            </span>
          ) : matchStatus === MatchStatus.LIVE ? (
            <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-bold uppercase tracking-wide flex items-center gap-1">
              <Flame className="h-3.5 w-3.5 animate-pulse text-emerald-400" /> Live
            </span>
          ) : matchStatus === MatchStatus.COMPLETED ? (
            <span className="px-3 py-1 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-400 text-xs font-bold uppercase tracking-wide flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3 text-blue-400" /> Completed
            </span>
          ) : (
            <span className="px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-300 text-xs font-bold uppercase tracking-wide">
              Ready / Scheduled
            </span>
          )}

          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-850 hover:border-slate-800 rounded-xl transition"
            title="Exit Workspace"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 2. RESPONSIVE LAYOUTS */}
      
      {/* Mobile Tab Selectors */}
      <div className="flex md:hidden border-b border-slate-850/60 bg-slate-950/20 px-4">
        <button
          onClick={() => setActiveMobileTab('control')}
          className={`flex-1 py-3 text-center font-bold text-xs border-b-2 transition ${
            activeMobileTab === 'control' 
              ? "text-sky-400 border-sky-400" 
              : "text-slate-400 border-transparent hover:text-slate-200"
          }`}
        >
          Officiate
        </button>
        <button
          onClick={() => setActiveMobileTab('players')}
          className={`flex-1 py-3 text-center font-bold text-xs border-b-2 transition ${
            activeMobileTab === 'players' 
              ? "text-sky-400 border-sky-400" 
              : "text-slate-400 border-transparent hover:text-slate-200"
          }`}
        >
          Players & Notes
        </button>
        <button
          onClick={() => setActiveMobileTab('evidence')}
          className={`flex-1 py-3 text-center font-bold text-xs border-b-2 transition ${
            activeMobileTab === 'evidence' 
              ? "text-sky-400 border-sky-400" 
              : "text-slate-400 border-transparent hover:text-slate-200"
          }`}
        >
          Reports ({evidenceList.length + incidents.length})
        </button>
      </div>

      {/* Grid Container */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 p-6">
        
        {/* ================= COLUMN 1 (CONTROL & TIMER) ================= */}
        <div className={`space-y-6 md:col-span-7 ${activeMobileTab !== 'control' ? 'hidden md:block' : ''}`}>
          
          {/* Match Timer */}
          <OfficialTimer 
            matchId={match.id}
            controlledIsActive={!isTournamentReadOnly && matchStatus === MatchStatus.LIVE && !isPaused}
            onStatusChange={(status) => {
              if (isTournamentReadOnly) return;
              if (status === 'RUNNING' && matchStatus !== MatchStatus.LIVE) {
                handleStartMatch();
              } else if (status === 'PAUSED' && !isPaused) {
                handlePauseMatch();
              }
            }}
          />

          {/* Lifecycle Operations Toolbar */}
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 border-b border-slate-900 pb-2">
              <Flame className="h-4 w-4 text-orange-400" />
              Match Lifecycle Commands
            </h4>

            {isTournamentReadOnly ? (
              <div className="p-3.5 bg-slate-900/70 border border-slate-800 rounded-xl text-xs text-slate-400 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-blue-400 shrink-0" />
                <span>This tournament has completed. Historical match details remain available in read-only mode.</span>
              </div>
            ) : (
            <div className="grid grid-cols-2 gap-3">
              {matchStatus !== MatchStatus.LIVE && matchStatus !== MatchStatus.COMPLETED && (
                <button
                  onClick={handleStartMatch}
                  className="py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-950/20"
                >
                  <Play className="h-4 w-4" />
                  <span>Start Match</span>
                </button>
              )}

              {matchStatus === MatchStatus.LIVE && (
                isPaused ? (
                  <button
                    onClick={handleResumeMatch}
                    className="py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-950/20"
                  >
                    <Play className="h-4 w-4" />
                    <span>Resume Match</span>
                  </button>
                ) : (
                  <button
                    onClick={handlePauseMatch}
                    className="py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-amber-950/20"
                  >
                    <Pause className="h-4 w-4" />
                    <span>Pause Match</span>
                  </button>
                )
              )}

              <button
                onClick={() => setShowDelayInput(!showDelayInput)}
                className={`py-2.5 border font-extrabold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer ${
                  isDelayed 
                    ? "bg-rose-500/10 border-rose-500/30 text-rose-400 hover:bg-rose-500/20" 
                    : "bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700"
                }`}
              >
                <AlertTriangle className="h-4 w-4" />
                <span>{isDelayed ? "Edit Delay" : "Delay Match"}</span>
              </button>

              <button
                onClick={() => setShowCancelConfirmation(true)}
                disabled={cancelRequested}
                className="py-2.5 bg-slate-900 border border-slate-800 text-slate-400 hover:text-red-400 hover:border-red-500/20 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <X className="h-4 w-4" />
                <span>Cancel Match</span>
              </button>
            </div>
            )}

            {/* Delay Reason Input Drawer */}
            {showDelayInput && (
              <div className="bg-slate-900 p-4 border border-slate-850 rounded-xl space-y-3 animate-fade-in">
                <p className="text-[11px] font-mono font-bold text-rose-400 uppercase tracking-wider">Specify Delay Reason</p>
                <input
                  type="text"
                  value={delayReason}
                  onChange={(e) => setDelayReason(e.target.value)}
                  placeholder="e.g. Technical network glitch, Participant lateness, etc."
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-rose-500"
                />
                <div className="flex justify-end gap-2 text-xs font-bold">
                  <button onClick={() => setShowDelayInput(false)} className="px-3 py-1 bg-slate-950 text-slate-400 hover:text-slate-300 transition">Cancel</button>
                  <button onClick={handleDelayMatch} className="px-3.5 py-1 bg-rose-700 text-white rounded-lg hover:bg-rose-800 transition">Apply Delay</button>
                </div>
              </div>
            )}

            {/* Cancel Match Confirmation Modal */}
            {showCancelConfirmation && (
              <div className="bg-red-950/20 border border-red-500/25 p-4 rounded-xl space-y-3 animate-fade-in">
                <div className="flex gap-2">
                  <ShieldAlert className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <h5 className="font-extrabold text-xs text-red-200">Organizer Confirmation Required</h5>
                    <p className="text-[11px] text-red-300 leading-relaxed mt-0.5">Cancelling a match removes it from active tournament fixtures. Directors must approve this. State reasons below:</p>
                  </div>
                </div>
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Reason for cancellation request..."
                  className="w-full px-3 py-2 bg-slate-950 border border-red-500/20 focus:border-red-500/50 rounded-lg text-xs text-slate-200 focus:outline-none"
                />
                <div className="flex justify-end gap-2 text-xs font-bold">
                  <button onClick={() => setShowCancelConfirmation(false)} className="px-3 py-1 text-slate-400 hover:text-white transition">Dismiss</button>
                  <button onClick={handleCancelRequestSubmit} className="px-3.5 py-1 bg-red-700 hover:bg-red-800 text-white rounded-lg transition">Send Cancel Request</button>
                </div>
              </div>
            )}

            {/* Score submission button */}
            {!isTournamentReadOnly && matchStatus !== MatchStatus.COMPLETED && (
              <button
                onClick={() => setShowScoreSubmission(!showScoreSubmission)}
                className="w-full py-3 bg-gradient-to-r from-sky-700 to-blue-700 hover:from-sky-800 hover:to-blue-800 text-white text-xs font-black uppercase tracking-widest rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-blue-950/20"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Mark Match Complete (Record Score)</span>
              </button>
            )}

            {/* Finalize Score Form */}
            {showScoreSubmission && (
              <form onSubmit={handleCompleteMatch} className="p-4 bg-slate-900 border border-slate-850 rounded-xl space-y-4 animate-fade-in">
                <p className="text-xs font-mono font-extrabold text-sky-400 uppercase tracking-widest border-b border-slate-800 pb-1.5">Official Score Record Sheet</p>
                
                <div className="grid grid-cols-2 gap-4">
                  {/* Score A */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider block">{match.playerAName || "Player A"}</label>
                    <input
                      type="number"
                      min={0}
                      value={scoreA}
                      onChange={(e) => setScoreA(Math.max(0, parseInt(e.target.value) || 0))}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs font-bold text-slate-200 text-center"
                    />
                  </div>

                  {/* Score B */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider block">{match.playerBName || "Player B"}</label>
                    <input
                      type="number"
                      min={0}
                      value={scoreB}
                      onChange={(e) => setScoreB(Math.max(0, parseInt(e.target.value) || 0))}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs font-bold text-slate-200 text-center"
                    />
                  </div>
                </div>

                {/* Winner Picker */}
                <div className="space-y-1.5">
                  <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider block">Declare Winner</span>
                  <div className="grid grid-cols-3 gap-2 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setWinner('A')}
                      className={`py-1.5 rounded-lg border transition ${winner === 'A' ? "bg-sky-500/10 border-sky-400 text-sky-400" : "bg-slate-950 border-slate-850 text-slate-400 hover:text-slate-200"}`}
                    >
                      {match.playerAName || "Player A"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setWinner('B')}
                      className={`py-1.5 rounded-lg border transition ${winner === 'B' ? "bg-sky-500/10 border-sky-400 text-sky-400" : "bg-slate-950 border-slate-850 text-slate-400 hover:text-slate-200"}`}
                    >
                      {match.playerBName || "Player B"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setWinner('draw')}
                      className={`py-1.5 rounded-lg border transition ${winner === 'draw' ? "bg-sky-500/10 border-sky-400 text-sky-400" : "bg-slate-950 border-slate-850 text-slate-400 hover:text-slate-200"}`}
                    >
                      Draw
                    </button>
                  </div>
                </div>

                <div className="flex justify-end gap-2 text-xs font-bold pt-2 border-t border-slate-850">
                  <button type="button" onClick={() => setShowScoreSubmission(false)} className="px-3.5 py-1.5 bg-slate-950 text-slate-400 hover:text-slate-300">Close Form</button>
                  <button type="submit" className="px-4 py-1.5 bg-sky-700 hover:bg-sky-800 text-white rounded-lg transition">Submit Match Results</button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* ================= COLUMN 2 (PLAYERS, NOTES, OVERLAYS) ================= */}
        <div className={`space-y-6 md:col-span-5 ${activeMobileTab !== 'players' ? 'hidden md:block' : ''}`}>
          
          {/* Competitor Checks */}
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 border-b border-slate-900 pb-2">
              <Users className="h-4 w-4 text-emerald-400" />
              Competitor Status Tracking
            </h4>

            <div className="space-y-4">
              {/* Player A */}
              <div className="p-3 bg-slate-900 border border-slate-850 rounded-xl space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-extrabold text-white truncate max-w-[140px]">{match.playerAName || "Player A"}</span>
                  <span className="text-[10px] text-slate-500 font-mono">PLAYER 1</span>
                </div>
                <div className="grid grid-cols-3 gap-1 text-[9px] font-mono font-bold">
                  {["Checked In", "Late", "Disqualified"].map((st) => (
                    <button
                      key={st}
                      onClick={() => handlePlayerStatusChange('A', st)}
                      className={`py-1 rounded border transition ${
                        playerAStatus === st 
                          ? st === "Disqualified" ? "bg-rose-500/10 border-rose-500/40 text-rose-400" : "bg-emerald-500/10 border-emerald-500/40 text-emerald-400"
                          : "bg-slate-950 border-slate-850 text-slate-500 hover:text-slate-300"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {/* Player B */}
              <div className="p-3 bg-slate-900 border border-slate-850 rounded-xl space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-extrabold text-white truncate max-w-[140px]">{match.playerBName || "Player B"}</span>
                  <span className="text-[10px] text-slate-500 font-mono">PLAYER 2</span>
                </div>
                <div className="grid grid-cols-3 gap-1 text-[9px] font-mono font-bold">
                  {["Checked In", "Late", "Disqualified"].map((st) => (
                    <button
                      key={st}
                      onClick={() => handlePlayerStatusChange('B', st)}
                      className={`py-1 rounded border transition ${
                        playerBStatus === st 
                          ? st === "Disqualified" ? "bg-rose-500/10 border-rose-500/40 text-rose-400" : "bg-emerald-500/10 border-emerald-500/40 text-emerald-400"
                          : "bg-slate-950 border-slate-850 text-slate-500 hover:text-slate-300"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Referee Notes */}
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3.5">
            <div className="flex justify-between items-center border-b border-slate-900 pb-2">
              <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-amber-400" />
                Private Referee Notes
              </h4>
              <button
                onClick={handleSaveNotes}
                className="px-2.5 py-1 bg-slate-900 hover:bg-slate-850 border border-slate-800 rounded-lg text-[10px] font-mono font-bold text-slate-300 hover:text-white flex items-center gap-1 transition"
              >
                <Save className="h-3 w-3 text-sky-400" />
                <span>{notesSaved ? "Saved!" : "Save"}</span>
              </button>
            </div>
            <textarea
              value={privateNotes}
              onChange={(e) => setPrivateNotes(e.target.value)}
              placeholder="Keep confidential match details, side selections, delays history, or warnings issued. Saved locally."
              rows={3}
              className="w-full p-2.5 bg-slate-900 border border-slate-850 focus:border-slate-750 rounded-xl text-xs text-slate-200 focus:outline-none transition resize-none placeholder:text-slate-500 leading-relaxed font-sans"
            />
          </div>

          {/* Quick Actions Panel */}
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3.5">
            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400 border-b border-slate-900 pb-2">
              Officiating Helper Desk
            </h4>
            
            <div className="grid grid-cols-2 gap-2 text-xs font-bold">
              <button
                onClick={handleCallOrganizer}
                className={`py-2 px-3 border rounded-xl flex items-center gap-1.5 transition text-left cursor-pointer ${
                  callOrganizerSuccess 
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400" 
                    : "bg-slate-900 border-slate-850 hover:border-slate-750 text-rose-400 hover:bg-rose-500/5"
                }`}
                id="btn-call-organizer"
              >
                <PhoneCall className="h-4 w-4 text-rose-400 shrink-0" />
                <span>{callOrganizerSuccess ? "Called!" : "Call Organizer"}</span>
              </button>

              <button
                onClick={() => setActiveOverlay(activeOverlay === 'rules' ? null : 'rules')}
                className="py-2 px-3 bg-slate-900 border border-slate-850 hover:border-slate-750 text-slate-300 hover:text-white rounded-xl flex items-center gap-1.5 transition text-left cursor-pointer"
                id="btn-quick-rules"
              >
                <BookOpen className="h-4 w-4 text-amber-400 shrink-0" />
                <span>Quick Rules</span>
              </button>

              <button
                onClick={() => setActiveOverlay(activeOverlay === 'profile' ? null : 'profile')}
                className="py-2 px-3 bg-slate-900 border border-slate-850 hover:border-slate-750 text-slate-300 hover:text-white rounded-xl flex items-center gap-1.5 transition text-left cursor-pointer"
                id="btn-quick-profiles"
              >
                <User className="h-4 w-4 text-blue-400 shrink-0" />
                <span>Player Dossiers</span>
              </button>

              <button
                onClick={() => setActiveOverlay(activeOverlay === 'history' ? null : 'history')}
                className="py-2 px-3 bg-slate-900 border border-slate-850 hover:border-slate-750 text-slate-300 hover:text-white rounded-xl flex items-center gap-1.5 transition text-left cursor-pointer"
                id="btn-quick-history"
              >
                <History className="h-4 w-4 text-sky-400 shrink-0" />
                <span>Referee Log</span>
              </button>
            </div>

            {/* Quick Action Overlay Area */}
            {activeOverlay && (
              <div className="p-3.5 bg-slate-900 border border-slate-850 rounded-xl space-y-2.5 text-xs animate-fade-in text-left relative" id="quick-action-overlay-drawer">
                <button 
                  onClick={() => setActiveOverlay(null)} 
                  className="absolute top-2.5 right-2.5 p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>

                {/* Overlays 1: Rules */}
                {activeOverlay === 'rules' && (
                  <div className="space-y-2 pr-4">
                    <h5 className="font-extrabold text-xs text-amber-400">Standard Rulebook Quick Reference</h5>
                    <ul className="list-disc pl-4 space-y-1 text-slate-400 text-[11px] leading-relaxed">
                      <li>Matches are standard format. Max delay allowable is 15 minutes before forfeiture.</li>
                      <li>Sides/stations must be assigned before start.</li>
                      <li>In case of disconnects, refer to direct logs or replay setup.</li>
                    </ul>
                  </div>
                )}

                {/* Overlays 2: Profiles */}
                {activeOverlay === 'profile' && (
                  <div className="space-y-3">
                    <h5 className="font-extrabold text-xs text-blue-400">Player Dossiers</h5>
                    <div className="space-y-2 text-[11px] font-mono">
                      <div className="p-2 bg-slate-950 border border-slate-850 rounded-lg">
                        <p className="font-bold text-slate-200">{match.playerAName || "Player A"}</p>
                        <p className="text-slate-500 text-[10px]">Wins: 14 | Losses: 3 | Seed: #3</p>
                      </div>
                      <div className="p-2 bg-slate-950 border border-slate-850 rounded-lg">
                        <p className="font-bold text-slate-200">{match.playerBName || "Player B"}</p>
                        <p className="text-slate-500 text-[10px]">Wins: 11 | Losses: 6 | Seed: #14</p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Overlays 3: History/Referee logs */}
                {activeOverlay === 'history' && (
                  <div className="space-y-2 pr-2">
                    <h5 className="font-extrabold text-xs text-sky-400">Referee Log Summary</h5>
                    <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                      {auditLogs.map((log, lIdx) => (
                        <div key={lIdx} className="text-[10px] border-b border-slate-850/50 pb-1 flex justify-between gap-2 font-mono">
                          <span className="text-slate-400">{log.text}</span>
                          <span className="text-slate-500 shrink-0">{new Date(log.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ================= COLUMN 3 (EVIDENCE & INCIDENTS) ================= */}
        <div className={`space-y-6 md:col-span-12 ${activeMobileTab !== 'evidence' ? 'hidden md:block' : ''}`}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-slate-850/60">
            
            {/* Evidence File Uploader */}
            <EvidenceUploader
              matchId={match.id}
              existingEvidence={evidenceList}
              onEvidenceUploaded={handleEvidenceUploaded}
              onEvidenceDeleted={handleEvidenceDeleted}
            />

            {/* Incident logs and reporter button */}
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col justify-between h-full" id="match-incidents-section">
              <div className="space-y-3.5">
                <div className="flex justify-between items-center border-b border-slate-900 pb-2">
                  <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <ShieldAlert className="h-4 w-4 text-rose-400" />
                    Incident Log File ({incidents.length})
                  </h4>

                  <button
                    onClick={() => setIsIncidentModalOpen(true)}
                    className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white font-extrabold text-[10px] uppercase rounded-lg transition cursor-pointer"
                    id="btn-report-incident-trigger"
                  >
                    Report Incident
                  </button>
                </div>

                {/* Incidents List */}
                <div className="space-y-2.5 max-h-[180px] overflow-y-auto pr-1">
                  {incidents.length > 0 ? (
                    incidents.map((inc) => (
                      <div 
                        key={inc.id}
                        className="p-3 bg-slate-900 border border-slate-850 rounded-xl space-y-1.5"
                      >
                        <div className="flex justify-between items-center">
                          <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-wider ${
                            inc.priority === 'CRITICAL' || inc.priority === 'HIGH'
                              ? "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                              : "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                          }`}>
                            {inc.type} • {inc.priority}
                          </span>
                          <span className="text-[9px] text-slate-500 font-mono">
                            {new Date(inc.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed font-sans">{inc.description}</p>
                        
                        {inc.evidenceId && (
                          <div className="flex items-center gap-1.5 text-[9px] text-slate-500 font-mono pt-1">
                            <FileText className="h-3 w-3 text-slate-500" />
                            <span>Linked Evidence ID: {inc.evidenceId}</span>
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-slate-500 space-y-2 bg-slate-900/10 border border-dashed border-slate-850 rounded-xl">
                      <CheckCircle2 className="h-6 w-6 text-slate-500 mx-auto" />
                      <p className="text-xs font-medium">All clear. No match incidents recorded.</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Footnote */}
              <div className="pt-3 border-t border-slate-900 text-[10px] text-slate-500 leading-relaxed flex gap-1 mt-4">
                <AlertCircle className="h-3.5 w-3.5 text-slate-500 shrink-0 mt-0.5" />
                <p>All incident filings are stored securely in audit ledgers. Organizers will receive standard alerts for priority filings.</p>
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* Incident reporting modal */}
      <IncidentReportModal
        isOpen={isIncidentModalOpen}
        onClose={() => setIsIncidentModalOpen(false)}
        matchId={match.id}
        evidenceList={evidenceList}
        onReportSubmitted={handleIncidentReported}
      />

    </div>
  );
};
