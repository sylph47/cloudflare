/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { DisputeCase, DisputeStatus, isValidStateTransition, DISPUTE_STATUS_LABELS, DisputeOutcome, DISPUTE_OUTCOME_LABELS } from "./disputeTypes";
import { CheckCircle2, XCircle, FileQuestion, Archive, Send, AlertTriangle } from "lucide-react";

interface ResolutionPanelProps {
  dispute: DisputeCase;
  onUpdateStatus: (nextStatus: DisputeStatus, notes: string, outcome?: DisputeOutcome) => void;
  onSystemLog?: (text: string) => void;
}

export const ResolutionPanel: React.FC<ResolutionPanelProps> = ({
  dispute,
  onUpdateStatus,
  onSystemLog
}) => {
  const [notes, setNotes] = React.useState("");
  const [errorMsg, setErrorMsg] = React.useState("");
  const [outcome, setOutcome] = React.useState<DisputeOutcome>('RESULT_CONFIRMED');

  const handleAction = (actionStatus: DisputeStatus) => {
    if (!notes.trim()) {
      setErrorMsg("Resolution notes are required to execute any dispute action.");
      return;
    }

    if (!isValidStateTransition(dispute.status, actionStatus)) {
      setErrorMsg(`Invalid status transition from ${DISPUTE_STATUS_LABELS[dispute.status]} to ${DISPUTE_STATUS_LABELS[actionStatus]}.`);
      return;
    }

    setErrorMsg("");
    onUpdateStatus(actionStatus, notes.trim(), actionStatus === 'RESOLVED' ? outcome : undefined);
    setNotes(""); // Clear notes after successful update
    if (onSystemLog) {
      onSystemLog(`Dispute case #${dispute.id} updated to status "${actionStatus}" with outcome: ${actionStatus === 'RESOLVED' ? outcome : 'N/A'}.`);
    }
  };

  const isResolvedOrRejected = ['RESOLVED', 'REJECTED', 'CLOSED'].includes(dispute.status);

  return (
    <div className="bg-slate-950 border border-slate-850 rounded-2xl p-5 shadow-2xl font-sans text-left space-y-4" id="resolution-panel-container">
      <div className="space-y-1.5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono">
          🛠 Organizer Decision Console
        </h3>
        <p className="text-[11px] text-slate-500 leading-relaxed">
          Record observations, review regulations, and select an authoritative resolution. Your notes will be logged permanently and dispatched to all affected match competitors.
        </p>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-xs flex items-center gap-2" id="resolution-panel-error">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="font-semibold">{errorMsg}</span>
        </div>
      )}

      {/* Outcome Selection (Only active when not already resolved/closed) */}
      {dispute.status !== 'CLOSED' && dispute.status !== 'RESOLVED' && (
        <div className="space-y-1.5">
          <label className="text-[10px] font-mono font-extrabold text-slate-400 uppercase tracking-wider block">
            Resolution Outcome (Applies on Resolve)
          </label>
          <select
            value={outcome}
            onChange={(e) => setOutcome(e.target.value as DisputeOutcome)}
            className="w-full px-3 py-2 bg-slate-900 border border-slate-800 focus:border-blue-500/50 rounded-xl text-xs text-slate-200 font-semibold focus:outline-none transition font-sans"
            id="resolution-outcome-selector"
          >
            {(Object.keys(DISPUTE_OUTCOME_LABELS) as DisputeOutcome[]).map((key) => (
              <option key={key} value={key}>
                {DISPUTE_OUTCOME_LABELS[key]}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Decision Notes */}
      <div className="space-y-1.5">
        <label className="text-[10px] font-mono font-extrabold text-slate-400 uppercase tracking-wider block">
          Resolution / Official Notes
        </label>
        <textarea
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value);
            if (errorMsg) setErrorMsg("");
          }}
          rows={3}
          placeholder="State the facts, cited regulations, power-grid reboots, or chat log verification findings that led to this decision..."
          className="w-full px-3 py-2 bg-slate-900 border border-slate-800 focus:border-blue-500/50 rounded-xl text-xs text-slate-200 leading-relaxed focus:outline-none transition resize-none placeholder:text-slate-500 font-sans"
          id="resolution-notes-textarea"
        />
      </div>

      {/* Button controls */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-900">
        {/* Under Review */}
        <button
          onClick={() => handleAction('UNDER_REVIEW')}
          disabled={dispute.status === 'UNDER_REVIEW' || dispute.status === 'CLOSED'}
          className={`h-9 px-3 rounded-xl font-bold text-[11px] transition flex items-center justify-center gap-1.5 cursor-pointer border ${
            dispute.status === 'UNDER_REVIEW'
              ? "bg-amber-950/30 border-amber-800/40 text-amber-300 cursor-not-allowed opacity-75"
              : "bg-slate-900 border-slate-800 hover:bg-slate-800 text-slate-300"
          }`}
          id="btn-action-review"
          title="Place case under active review"
        >
          <Send className="w-3.5 h-3.5 text-amber-400" />
          Review Case
        </button>

        {/* Request Evidence */}
        <button
          onClick={() => handleAction('AWAITING_EVIDENCE')}
          disabled={dispute.status === 'AWAITING_EVIDENCE' || dispute.status === 'CLOSED'}
          className={`h-9 px-3 rounded-xl font-bold text-[11px] transition flex items-center justify-center gap-1.5 cursor-pointer border ${
            dispute.status === 'AWAITING_EVIDENCE'
              ? "bg-indigo-950/30 border-indigo-800/40 text-indigo-300 cursor-not-allowed opacity-75"
              : "bg-slate-900 border-slate-800 hover:bg-slate-800 text-slate-300"
          }`}
          id="btn-action-request"
          title="Request players to provide additional screenshot or VOD links"
        >
          <FileQuestion className="w-3.5 h-3.5 text-indigo-400" />
          Request Evid.
        </button>

        {/* Approve / Resolve */}
        <button
          onClick={() => handleAction('RESOLVED')}
          disabled={dispute.status === 'RESOLVED' || dispute.status === 'CLOSED'}
          className={`h-9 px-3 rounded-xl font-bold text-[11px] transition flex items-center justify-center gap-1.5 cursor-pointer border ${
            dispute.status === 'RESOLVED'
              ? "bg-emerald-950/30 border-emerald-800/40 text-emerald-300 cursor-not-allowed opacity-75"
              : "bg-emerald-700 hover:bg-emerald-800 border-transparent text-white"
          }`}
          id="btn-action-resolve"
          title="Resolve the dispute and uphold the claim"
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          Uphold/Resolve
        </button>

        {/* Reject claim */}
        <button
          onClick={() => handleAction('REJECTED')}
          disabled={dispute.status === 'REJECTED' || dispute.status === 'CLOSED'}
          className={`h-9 px-3 rounded-xl font-bold text-[11px] transition flex items-center justify-center gap-1.5 cursor-pointer border ${
            dispute.status === 'REJECTED'
              ? "bg-rose-950/30 border-rose-800/40 text-rose-300 cursor-not-allowed opacity-75"
              : "bg-rose-700 hover:bg-rose-800 border-transparent text-white"
          }`}
          id="btn-action-reject"
          title="Reject the dispute claim"
        >
          <XCircle className="w-3.5 h-3.5" />
          Reject Claim
        </button>
      </div>

      {isResolvedOrRejected && (
        <div className="pt-3 border-t border-slate-900 flex justify-end">
          <button
            onClick={() => handleAction('CLOSED')}
            disabled={dispute.status === 'CLOSED'}
            className="h-9 px-4 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-300 font-bold text-[11px] rounded-xl transition flex items-center gap-1.5 cursor-pointer"
            id="btn-action-close"
            title="Archive and lock this dispute case"
          >
            <Archive className="w-3.5 h-3.5 text-slate-500" />
            Archive / Close Case
          </button>
        </div>
      )}
    </div>
  );
};
