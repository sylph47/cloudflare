/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { X, ShieldAlert, AlertCircle, FileText, Check } from "lucide-react";
import { OfficialEvidence } from "../utils/officialEvidence";

interface IncidentReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  matchId: string;
  evidenceList: OfficialEvidence[];
  onReportSubmitted: (
    type: 'CONDUCT' | 'TECHNICAL' | 'RULE_DISPUTE' | 'OTHER',
    description: string,
    priority: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL',
    evidenceId?: string
  ) => void;
}

export const IncidentReportModal: React.FC<IncidentReportModalProps> = ({
  isOpen,
  onClose,
  matchId,
  evidenceList,
  onReportSubmitted
}) => {
  const [type, setType] = React.useState<'CONDUCT' | 'TECHNICAL' | 'RULE_DISPUTE' | 'OTHER'>('RULE_DISPUTE');
  const [priority, setPriority] = React.useState<'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL'>('NORMAL');
  const [description, setDescription] = React.useState("");
  const [selectedEvidenceId, setSelectedEvidenceId] = React.useState<string>("");
  const [validationError, setValidationError] = React.useState("");

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      setValidationError("Incident description is required. Please details what transpired.");
      return;
    }
    
    setValidationError("");
    onReportSubmitted(
      type,
      description,
      priority,
      selectedEvidenceId ? selectedEvidenceId : undefined
    );
    
    // Reset state and close
    setDescription("");
    setSelectedEvidenceId("");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in" id="incident-report-modal">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden font-sans">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800/60 bg-slate-950/30">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-rose-400 animate-pulse" />
            <h3 className="font-extrabold text-base text-white tracking-tight">Report Match Incident</h3>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            title="Close panel"
            id="btn-close-incident-modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {validationError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex gap-2" id="incident-validation-error">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <p className="font-semibold">{validationError}</p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            {/* Incident Type */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider block">Incident Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as any)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 focus:border-rose-500/50 rounded-xl text-slate-200 text-xs font-semibold focus:outline-none transition font-sans"
                id="incident-type-select"
              >
                <option value="RULE_DISPUTE">Rule Dispute</option>
                <option value="CONDUCT">Player Conduct</option>
                <option value="TECHNICAL">Technical Issue</option>
                <option value="OTHER">Other Discrepancy</option>
              </select>
            </div>

            {/* Incident Priority */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider block">Severity / Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 focus:border-rose-500/50 rounded-xl text-slate-200 text-xs font-semibold focus:outline-none transition font-sans"
                id="incident-priority-select"
              >
                <option value="LOW">Low (Log only)</option>
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High (Alert Organizers)</option>
                <option value="CRITICAL">Critical (Immediate Call)</option>
              </select>
            </div>
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider block">Incident Details & Observations</label>
            <textarea
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (validationError) setValidationError("");
              }}
              rows={4}
              placeholder="Provide objective facts of the incident. Name competitors, specify rounds/sets, detail rules breached, or specify technical equipment failures."
              className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 focus:border-rose-500/50 rounded-xl text-slate-200 text-xs leading-relaxed focus:outline-none transition resize-none placeholder:text-slate-500"
              id="incident-description-textarea"
            />
          </div>

          {/* Linked Evidence Upload Selector */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider block">Link Attached Evidence (Optional)</label>
            {evidenceList.length > 0 ? (
              <div className="grid grid-cols-1 gap-2 max-h-32 overflow-y-auto pr-1" id="linkable-evidence-container">
                {evidenceList.map((ev) => {
                  const isSelected = selectedEvidenceId === ev.id;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedEvidenceId(isSelected ? "" : ev.id)}
                      className={`p-2.5 rounded-xl border flex items-center justify-between text-left transition ${
                        isSelected 
                          ? "bg-rose-500/10 border-rose-500/40 text-rose-400" 
                          : "bg-slate-950 border-slate-850 hover:border-slate-800 text-slate-300"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className={`h-3.5 w-3.5 shrink-0 ${isSelected ? 'text-rose-400' : 'text-slate-500'}`} />
                        <span className="text-[11px] font-medium truncate max-w-[280px]">{ev.fileName}</span>
                      </div>
                      {isSelected && <Check className="h-4 w-4 text-rose-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-850 text-center">
                <p className="text-[11px] text-slate-500 font-medium">No files uploaded. Use the evidence uploader first to link media files.</p>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800/40">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-950 border border-slate-800 hover:bg-slate-900 text-xs font-bold text-slate-400 rounded-xl transition cursor-pointer"
              id="btn-cancel-incident"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white text-xs font-extrabold rounded-xl transition flex items-center gap-1 cursor-pointer shadow-lg shadow-rose-950/20"
              id="btn-submit-incident"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>File Incident Report</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
