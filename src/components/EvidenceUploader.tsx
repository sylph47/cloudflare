/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Upload, FileText, Image, Trash2, CheckCircle2, ShieldAlert } from "lucide-react";
import { OfficialEvidence, addEvidenceRecord } from "../utils/officialEvidence";

interface EvidenceUploaderProps {
  matchId: string;
  onEvidenceUploaded?: (evidence: OfficialEvidence) => void;
  onEvidenceDeleted?: (id: string) => void;
  existingEvidence?: OfficialEvidence[];
}

export const EvidenceUploader: React.FC<EvidenceUploaderProps> = ({
  matchId,
  onEvidenceUploaded,
  onEvidenceDeleted,
  existingEvidence = []
}) => {
  const [dragActive, setDragActive] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const processFile = (name: string, size: number, type: string) => {
    setUploading(true);
    setProgress(10);
    
    // Simulate real uploading progress
    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval);
          setTimeout(() => {
            setUploading(false);
            setProgress(0);
            
            // Create the record in our mock database
            const mockUrl = type.startsWith("image/") 
              ? "https://images.unsplash.com/photo-1542751371-adc38448a05e?w=800&auto=format&fit=crop&q=60" 
              : "#";
            const newRecord = addEvidenceRecord(matchId, name, type, size, mockUrl);
            
            if (onEvidenceUploaded) {
              onEvidenceUploaded(newRecord);
            }
          }, 350);
          return 100;
        }
        return prev + 25;
      });
    }, 150);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      processFile(file.name, file.size, file.type);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      processFile(file.name, file.size, file.type);
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
  };

  const getFileIcon = (type: string) => {
    if (type.startsWith("image/")) {
      return <Image className="h-4 w-4 text-sky-400" />;
    }
    return <FileText className="h-4 w-4 text-amber-400" />;
  };

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 shadow-xl font-sans" id="official-evidence-uploader">
      <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400 mb-3.5 flex items-center gap-1.5">
        <Upload className="h-4 w-4 text-sky-400" />
        Match Evidence & Media
      </h4>

      {/* Drag & Drop Area */}
      <div 
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        onClick={triggerFileInput}
        className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition relative overflow-hidden ${
          dragActive 
            ? "border-sky-500 bg-sky-500/5" 
            : "border-slate-800 hover:border-slate-700 bg-slate-900/20 hover:bg-slate-900/40"
        }`}
        id="evidence-drop-zone"
      >
        <input 
          ref={fileInputRef}
          type="file" 
          onChange={handleChange}
          className="hidden" 
          accept="image/*,.pdf,.txt,.doc,.docx"
        />

        {uploading ? (
          <div className="space-y-3.5 py-2">
            <div className="relative h-1 w-full bg-slate-800 rounded-full overflow-hidden max-w-xs mx-auto">
              <div 
                className="absolute top-0 left-0 h-full bg-gradient-to-r from-sky-400 to-blue-500 transition-all duration-150"
                style={{ width: `${progress}%` }}
              ></div>
            </div>
            <p className="text-xs text-sky-400 font-bold font-mono uppercase tracking-wider animate-pulse">
              Uploading Evidence... {progress}%
            </p>
          </div>
        ) : (
          <div className="space-y-2 py-1">
            <Upload className="h-8 w-8 text-slate-500 mx-auto group-hover:text-slate-400 transition" />
            <p className="text-xs font-semibold text-slate-200">
              Drag & drop match screenshot or document, or <span className="text-sky-400 font-bold">browse</span>
            </p>
            <p className="text-[10px] text-slate-500 font-mono">
              PNG, JPG, PDF, TXT (Max 10MB)
            </p>
          </div>
        )}
      </div>

      {/* Uploaded Evidence List */}
      {existingEvidence.length > 0 && (
        <div className="mt-4 pt-4 border-t border-slate-900 space-y-2.5" id="evidence-attachments-list">
          <p className="text-[10px] text-slate-500 font-bold font-mono uppercase tracking-widest mb-1.5 flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3 text-emerald-400" />
            Attached Meta-Records ({existingEvidence.length})
          </p>
          {existingEvidence.map((ev) => (
            <div 
              key={ev.id}
              className="flex items-center justify-between p-2.5 bg-slate-900 border border-slate-850 rounded-xl hover:border-slate-800 transition gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-1.5 rounded bg-slate-950 border border-slate-800 shrink-0">
                  {getFileIcon(ev.fileType)}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-200 truncate pr-2 max-w-[150px] sm:max-w-[200px]" title={ev.fileName}>
                    {ev.fileName}
                  </p>
                  <p className="text-[9px] text-slate-500 font-mono mt-0.5">
                    {formatBytes(ev.fileSize)} • {new Date(ev.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              </div>

              {onEvidenceDeleted && (
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    onEvidenceDeleted(ev.id);
                  }}
                  className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/10 rounded-lg transition"
                  title="Remove Attachment"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Quick Mock Button to attach Sample files easily */}
      {existingEvidence.length === 0 && (
        <button 
          onClick={() => processFile("match_discrepancy_scorecard.png", 685 * 1024, "image/png")}
          className="mt-3.5 w-full py-1.5 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-[10px] font-mono font-bold text-sky-400 rounded-lg transition flex items-center justify-center gap-1 cursor-pointer"
          id="btn-upload-mock-evidence"
        >
          <ShieldAlert className="h-3.5 w-3.5 text-sky-400" />
          <span>Quick Attach Sample Match Scorecard</span>
        </button>
      )}
    </div>
  );
};
