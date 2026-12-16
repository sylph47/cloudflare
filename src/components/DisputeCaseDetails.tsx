/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { DisputeCase, DisputeStatus, DisputeOutcome, DISPUTE_OUTCOME_LABELS } from "./disputeTypes";
import { Tournament, Match, MatchStatus } from "../types";
import { EvidenceViewer } from "./EvidenceViewer";
import { DisputeTimeline } from "./DisputeTimeline";
import { ResolutionPanel } from "./ResolutionPanel";
import { getEvidenceForMatch } from "../utils/officialEvidence";
import { 
  ShieldAlert, UserCheck, Trophy, Calendar, Clock, AlertTriangle, 
  HelpCircle, ChevronRight, User, Play, CheckCircle2, Unlock 
} from "lucide-react";

interface DisputeCaseDetailsProps {
  dispute: DisputeCase;
  tournament: Tournament;
  onUpdateStatus: (caseId: string, nextStatus: DisputeStatus, notes: string, outcome?: DisputeOutcome) => void;
  onReopenCase: (caseId: string) => void;
  onSystemLog?: (text: string) => void;
  onBack: () => void;
}

export const DisputeCaseDetails: React.FC<DisputeCaseDetailsProps> = ({
  dispute,
  tournament,
  onUpdateStatus,
  onReopenCase,
  onSystemLog,
  onBack
}) => {
  const [showOverrideConfirm, setShowOverrideConfirm] = React.useState(false);

  // Find the actual Match from the tournament
  const matchDetails = React.useMemo(() => {
    let foundMatch: Match | null = null;
    let roundName = "";
    let roundNumber = 0;

    const scanRounds = (roundsList: any[]) => {
      for (const r of roundsList) {
        if (r.matches) {
          const m = r.matches.find((item: Match) => item.id === dispute.matchId);
          if (m) {
            foundMatch = m;
            roundName = r.name;
            roundNumber = r.roundNumber;
            break;
          }
        }
      }
    };

    if (tournament.rounds) {
      scanRounds(tournament.rounds);
    }
    if (!foundMatch && tournament.stages) {
      tournament.stages.forEach(st => {
        if (st.rounds) scanRounds(st.rounds);
      });
    }
    if (!foundMatch && tournament.groups) {
      tournament.groups.forEach(g => {
        if (g.rounds) scanRounds(g.rounds);
      });
    }
    if (!foundMatch && tournament.playoffRounds) {
      scanRounds(tournament.playoffRounds);
    }

    return { match: foundMatch as Match | null, roundName, roundNumber };
  }, [tournament, dispute.matchId]);

  // Pull associated evidence records
  const evidenceList = React.useMemo(() => {
    return getEvidenceForMatch(dispute.matchId);
  }, [dispute.matchId]);

  // Bracket Impact Analysis (Requirement 9)
  const impactAnalysis = React.useMemo(() => {
    if (!matchDetails.match) return null;
    const match = matchDetails.match;
    const winnerId = match.winnerId;
    if (!winnerId) return null;

    const affectedMatchIds: string[] = [];
    const affectedRounds: string[] = [];
    const affectedPlayers: string[] = [];

    // Collect all matches
    const allMatches: Match[] = [];
    const scanMatchesList = (roundsList: any[]) => {
      roundsList.forEach(r => {
        if (r.matches) {
          r.matches.forEach((m: Match) => {
            allMatches.push({ ...m, roundName: r.name });
          });
        }
      });
    };

    if (tournament.rounds) scanMatchesList(tournament.rounds);
    if (tournament.stages) {
      tournament.stages.forEach(st => {
        if (st.rounds) scanMatchesList(st.rounds);
      });
    }
    if (tournament.groups) {
      tournament.groups.forEach(g => {
        if (g.rounds) scanMatchesList(g.rounds);
      });
    }
    if (tournament.playoffRounds) scanMatchesList(tournament.playoffRounds);

    // Recursively find downstream matches affected starting from nextMatchId
    const findDownstream = (nextId: string | undefined) => {
      if (!nextId) return;
      const m = allMatches.find(item => item.id === nextId);
      if (m && !affectedMatchIds.includes(m.id)) {
        affectedMatchIds.push(m.id);
        if (m.roundName && !affectedRounds.includes(m.roundName)) {
          affectedRounds.push(m.roundName);
        }
        if (m.playerAName && !affectedPlayers.includes(m.playerAName)) affectedPlayers.push(m.playerAName);
        if (m.playerBName && !affectedPlayers.includes(m.playerBName)) affectedPlayers.push(m.playerBName);
        
        // Keep searching downstream
        findDownstream(m.nextMatchId);
        findDownstream(m.losersNextMatchId);
      }
    };

    findDownstream(match.nextMatchId);
    findDownstream(match.losersNextMatchId);

    // Also scan if winner has actually PLAYED in any other matches in subsequent rounds
    allMatches.forEach(m => {
      if (m.id !== match.id && m.roundNumber > matchDetails.roundNumber) {
        if (m.playerAId === winnerId || m.playerBId === winnerId) {
          if (!affectedMatchIds.includes(m.id)) {
            affectedMatchIds.push(m.id);
          }
          if (m.roundName && !affectedRounds.includes(m.roundName)) {
            affectedRounds.push(m.roundName);
          }
          const otherPlayer = m.playerAId === winnerId ? m.playerBName : m.playerAName;
          if (otherPlayer && !affectedPlayers.includes(otherPlayer)) {
            affectedPlayers.push(otherPlayer);
          }
        }
      }
    });

    const isWinnerPlayedFurther = allMatches.some(
      m => m.id !== match.id && 
      (m.playerAId === winnerId || m.playerBId === winnerId) && 
      m.status === MatchStatus.COMPLETED
    );

    if (affectedMatchIds.length === 0) return null;

    return {
      hasPlayedDownstream: isWinnerPlayedFurther,
      affectedMatchIds,
      affectedRounds,
      affectedPlayers,
    };
  }, [matchDetails, tournament]);

  const handleReopenSubmit = () => {
    setShowOverrideConfirm(false);
    onReopenCase(dispute.id);
    if (onSystemLog) {
      onSystemLog(`Organizer OVERRIDE: Reopened locked dispute case #${dispute.id}.`);
    }
  };

  const getPriorityColorClass = (pri: DisputeCase['priority']) => {
    switch (pri) {
      case 'CRITICAL': return 'bg-rose-500/15 text-rose-400 border border-rose-500/30';
      case 'HIGH': return 'bg-amber-500/15 text-amber-400 border border-amber-500/20';
      case 'NORMAL': return 'bg-blue-500/15 text-blue-400 border border-blue-500/25';
      default: return 'bg-slate-900 text-slate-400 border border-slate-800';
    }
  };

  const getStatusColorClass = (stat: DisputeCase['status']) => {
    switch (stat) {
      case 'OPEN': return 'bg-blue-950/40 text-blue-400 border border-blue-900/50';
      case 'UNDER_REVIEW': return 'bg-amber-950/40 text-amber-400 border border-amber-900/40 animate-pulse';
      case 'AWAITING_EVIDENCE': return 'bg-indigo-950/40 text-indigo-400 border border-indigo-900/40';
      case 'RESOLVED': return 'bg-emerald-950/40 text-emerald-400 border border-emerald-900/40';
      case 'REJECTED': return 'bg-rose-950/40 text-rose-400 border border-rose-900/40';
      case 'CLOSED': return 'bg-slate-900 text-slate-500 border border-slate-800';
    }
  };

  return (
    <div className="space-y-6 font-sans text-left" id="dispute-case-details-panel">
      {/* HEADER STRIP */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-950 border border-slate-850 p-5 rounded-2xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={onBack}
              className="text-xs font-bold text-blue-400 hover:text-blue-300 cursor-pointer flex items-center gap-1"
              id="back-to-disputes-list"
            >
              ← Case Queue
            </button>
            <ChevronRight className="h-3 w-3 text-slate-500" />
            <span className="text-[10px] font-mono font-bold text-slate-500 uppercase">
              Case #{dispute.id}
            </span>
          </div>
          <h2 className="text-base font-black text-slate-100 font-sans tracking-tight">
            Review Dispute Case
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <span className={`text-[9px] font-mono font-bold uppercase px-2.5 py-1 rounded-md ${getPriorityColorClass(dispute.priority)}`}>
            {dispute.priority} Priority
          </span>
          <span className={`text-[9px] font-mono font-bold uppercase px-2.5 py-1 rounded-md ${getStatusColorClass(dispute.status)}`}>
            {dispute.status.replace('_', ' ')}
          </span>
        </div>
      </div>

      {/* PROMINENT CASE HEADER STATUS PANEL */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4" id="dispute-case-header-metrics">
        {/* Metric 1: Dispute Window */}
        <div className="bg-slate-950 p-4 rounded-2xl border border-slate-850 flex flex-col justify-between space-y-2">
          <span className="text-[10px] font-mono font-bold text-slate-500 uppercase tracking-wider block">
            ⌛ Dispute Window
          </span>
          <div className="flex items-center gap-2">
            {dispute.locked || dispute.status === 'CLOSED' ? (
              <>
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse" />
                <span className="text-xs font-black text-rose-400 uppercase tracking-wide">Locked</span>
              </>
            ) : (
              <>
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-xs font-black text-emerald-400 uppercase tracking-wide">Open</span>
              </>
            )}
          </div>
        </div>

        {/* Metric 2: Official Outcome */}
        <div className="bg-slate-950 p-4 rounded-2xl border border-slate-850 flex flex-col justify-between space-y-2">
          <span className="text-[10px] font-mono font-bold text-slate-500 uppercase tracking-wider block">
            ⚖️ Official Outcome
          </span>
          <div>
            {dispute.outcome ? (
              <span className="inline-block px-2.5 py-0.5 bg-blue-500/10 border border-blue-500/25 text-blue-400 rounded-md text-[10px] font-black uppercase tracking-wide">
                {DISPUTE_OUTCOME_LABELS[dispute.outcome] || dispute.outcome.replace('_', ' ')}
              </span>
            ) : dispute.status === 'REJECTED' ? (
              <span className="inline-block px-2.5 py-0.5 bg-rose-500/10 border border-rose-500/25 text-rose-400 rounded-md text-[10px] font-black uppercase tracking-wide">
                Claim Rejected
              </span>
            ) : (
              <span className="text-slate-500 italic text-xs font-medium">Pending Resolution</span>
            )}
          </div>
        </div>

        {/* Metric 3: Organizer Override */}
        <div className="bg-slate-950 p-4 rounded-2xl border border-slate-850 flex flex-col justify-between space-y-2">
          <span className="text-[10px] font-mono font-bold text-slate-500 uppercase tracking-wider block">
            🛠️ Organizer Override
          </span>
          <div className="flex items-center gap-2">
            {dispute.organizerOverrideUsed || dispute.timeline.some(e => e.type === 'REOPENED') ? (
              <span className="px-2.5 py-0.5 bg-amber-500/10 border border-amber-500/25 text-amber-400 rounded-md text-[10px] font-black uppercase tracking-wide animate-pulse">
                ⚠️ Override Activated
              </span>
            ) : (
              <span className="text-slate-500 italic text-xs font-medium">Standard Flow</span>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Case details, summary, evidence (8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          
          {/* BRACKET IMPACT WARNING (Requirement 9) */}
          {impactAnalysis && (
            <div className="bg-amber-950/15 border border-amber-900/50 rounded-2xl p-4 space-y-3" id="bracket-impact-warning-card">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5 animate-bounce" />
                <div className="space-y-1">
                  <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider font-mono">
                    ⚠️ DOWNSTREAM BRACKET IMPACT DETECTED
                  </h4>
                  <p className="text-[11px] text-amber-200 leading-relaxed">
                    The winner of this match has already played subsequent matches or advanced in the bracket. Modifying this result may break or invalidate downstream rounds.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-amber-900/30 font-mono text-[10px]">
                <div className="p-2 bg-slate-950/50 rounded-lg">
                  <p className="text-slate-500 font-bold uppercase">Affected Rounds</p>
                  <p className="text-slate-200 mt-1">{impactAnalysis.affectedRounds.join(', ') || 'None'}</p>
                </div>
                <div className="p-2 bg-slate-950/50 rounded-lg">
                  <p className="text-slate-500 font-bold uppercase">Dependent Matches</p>
                  <p className="text-slate-200 mt-1">{impactAnalysis.affectedMatchIds.length} match IDs</p>
                </div>
                <div className="p-2 bg-slate-950/50 rounded-lg font-sans">
                  <p className="text-slate-500 font-mono text-[10px] font-bold uppercase">Affected Players</p>
                  <p className="text-slate-200 mt-1 text-xs truncate" title={impactAnalysis.affectedPlayers.join(', ')}>
                    {impactAnalysis.affectedPlayers.join(', ') || 'None'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* OVERVIEW DATA */}
          <div className="bg-slate-950 border border-slate-850 rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono pb-2 border-b border-slate-900">
              📋 Case Dossier
            </h3>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
              <div className="space-y-1">
                <p className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">Tournament</p>
                <p className="font-bold text-slate-300 truncate">{tournament.name}</p>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">Round / Stage</p>
                <p className="font-bold text-slate-300">{matchDetails.roundName || `Round ${matchDetails.roundNumber}`}</p>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">Reported By</p>
                <p className="font-bold text-slate-300">{dispute.reportedBy}</p>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">Official Assigned</p>
                <p className="font-bold text-slate-300 flex items-center gap-1">
                  <User className="h-3 w-3 text-blue-400 shrink-0" />
                  {dispute.assignedOfficialName || "Unassigned"}
                </p>
              </div>
            </div>

            {/* MATCH STATS */}
            {matchDetails.match && (
              <div className="bg-slate-900/30 border border-slate-900 rounded-xl p-3.5 flex items-center justify-between text-xs">
                <div className="space-y-1 text-left">
                  <span className="text-[9px] font-mono text-slate-500 uppercase tracking-wider font-bold">MATCH UP</span>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-slate-200">{matchDetails.match.playerAName || 'TBD'}</span>
                    <span className="text-slate-500 font-semibold text-[10px]">vs</span>
                    <span className="font-extrabold text-slate-200">{matchDetails.match.playerBName || 'TBD'}</span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-[9px] font-mono text-slate-500 uppercase tracking-wider font-bold block">RECORDED SCORE</span>
                  <span className="font-mono font-black text-blue-400 text-sm">
                    {matchDetails.match.scoreA !== undefined ? matchDetails.match.scoreA : '-'} : {matchDetails.match.scoreB !== undefined ? matchDetails.match.scoreB : '-'}
                  </span>
                </div>
              </div>
            )}

            {/* INCIDENT SUMMARY */}
            <div className="space-y-1.5 pt-2">
              <label className="text-[10px] font-mono font-bold text-slate-500 uppercase tracking-wider block">Incident Summary</label>
              <div className="p-3 bg-slate-900/40 border border-slate-900 rounded-xl text-xs leading-relaxed text-slate-300">
                {dispute.incidentSummary}
              </div>
            </div>
          </div>

          {/* EVIDENCE VIEWER */}
          <div className="bg-slate-950 border border-slate-850 rounded-2xl p-5">
            <EvidenceViewer evidenceList={evidenceList} />
          </div>

          {/* DECISION OR REOPENING (Requirement 8 & 12) */}
          {dispute.status === 'CLOSED' ? (
            <div className="p-5 bg-slate-950 border border-slate-850 rounded-2xl space-y-4">
              <div className="flex items-start gap-3">
                <div className="h-5 w-5 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0 mt-0.5">
                  🔒
                </div>
                <div className="space-y-1">
                  <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono">
                    CASE ARCHIVED AND LOCKED
                  </h4>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    This case has been resolved and marked as closed. Re-opening is possible but requires developer/organizer override authority.
                  </p>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  onClick={() => setShowOverrideConfirm(true)}
                  className="h-9 px-4 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-bold rounded-xl transition cursor-pointer flex items-center gap-1.5"
                  id="btn-reopen-case"
                >
                  <Unlock className="w-3.5 h-3.5 text-blue-400" />
                  Reopen Case (Override)
                </button>
              </div>
            </div>
          ) : (
            <ResolutionPanel
              dispute={dispute}
              onUpdateStatus={(next, notes, outcome) => onUpdateStatus(dispute.id, next, notes, outcome)}
              onSystemLog={onSystemLog}
            />
          )}

        </div>

        {/* RIGHT COLUMN: Case Timeline, notifications (4 cols) */}
        <div className="lg:col-span-4 bg-slate-950 border border-slate-850 rounded-2xl p-5 shadow-2xl">
          <DisputeTimeline events={dispute.timeline} />
        </div>
      </div>

      {/* REOPEN CONFIRMATION OVERLAY MODAL */}
      {showOverrideConfirm && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/90 backdrop-blur-md p-4 animate-fadeIn">
          <div className="w-full max-w-md rounded-2xl border border-rose-500 bg-slate-950 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-6 w-6 text-rose-400 shrink-0 animate-bounce" />
              <div className="space-y-1 text-left">
                <h3 className="text-sm font-extrabold text-rose-400 font-mono uppercase tracking-wider">
                  ⚠️ Organizer Override Warning
                </h3>
                <p className="text-xs text-rose-300 leading-relaxed font-semibold">
                  This match is already locked.
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed text-left">
              Later rounds may already depend on this match result. Re-evaluating or reopening this case may completely invalidate downstream matches and standings.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-900">
              <button
                onClick={() => setShowOverrideConfirm(false)}
                className="h-9 px-3.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl text-slate-300 text-xs font-bold transition cursor-pointer"
                id="btn-cancel-override"
              >
                Cancel
              </button>
              <button
                onClick={handleReopenSubmit}
                className="h-9 px-4 bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold rounded-xl transition cursor-pointer"
                id="btn-confirm-override"
              >
                Proceed & Reopen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
