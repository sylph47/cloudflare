/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { OfficialEvidence } from "../utils/officialEvidence";
import { FileText, Image, ExternalLink, Paperclip, Calendar, Info } from "lucide-react";

interface EvidenceViewerProps {
  evidenceList: OfficialEvidence[];
}

export const EvidenceViewer: React.FC<EvidenceViewerProps> = ({ evidenceList }) => {
  const [selectedItem, setSelectedItem] = React.useState<OfficialEvidence | null>(null);

  React.useEffect(() => {
    if (evidenceList.length > 0 && !selectedItem) {
      // Auto-select first item if available
      setSelectedItem(evidenceList[0]);
    } else if (evidenceList.length === 0) {
      setSelectedItem(null);
    }
  }, [evidenceList, selectedItem]);

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
  };

  if (evidenceList.length === 0) {
    return (
      <div className="bg-slate-900/40 border border-slate-850 rounded-2xl p-6 text-center text-slate-400 font-sans" id="evidence-viewer-empty">
        <Paperclip className="h-8 w-8 mx-auto mb-2 text-slate-500" />
        <p className="text-xs font-semibold text-slate-300">No Attachments Uploaded</p>
        <p className="text-[10px] text-slate-500 mt-1">This dispute case does not have any attached files or screenshots.</p>
      </div>
    );
  }

  const isImage = (type: string) => type.startsWith("image/");

  return (
    <div className="space-y-4 font-sans text-left" id="evidence-viewer-container">
      <div className="flex items-center justify-between">
        <h4 className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider">
          📎 Attachments ({evidenceList.length})
        </h4>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Left list (col-span-4) */}
        <div className="md:col-span-4 space-y-2 max-h-[280px] overflow-y-auto pr-1">
          {evidenceList.map((item) => {
            const isSelected = selectedItem?.id === item.id;
            const itemIsImg = isImage(item.fileType);

            return (
              <button
                key={item.id}
                onClick={() => setSelectedItem(item)}
                className={`w-full p-2.5 rounded-xl border flex items-start gap-2.5 text-left transition cursor-pointer ${
                  isSelected
                    ? "bg-slate-950 border-blue-600/50 text-white"
                    : "bg-slate-900 border-slate-850 hover:border-slate-800 text-slate-400 hover:text-slate-200"
                }`}
                id={`evidence-item-${item.id}`}
              >
                <div className={`p-1.5 rounded-lg ${isSelected ? "bg-blue-600/10 text-blue-400" : "bg-slate-950 text-slate-400"} shrink-0`}>
                  {itemIsImg ? <Image className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                </div>
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-semibold truncate text-slate-200">{item.fileName}</p>
                  <p className="text-[9px] font-mono font-bold uppercase tracking-wide text-slate-400">
                    {formatBytes(item.fileSize)} • {itemIsImg ? "Image" : "Document"}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Preview area (col-span-8) */}
        <div className="md:col-span-8 bg-slate-950/60 border border-slate-850 rounded-xl p-4 flex flex-col justify-between min-h-[280px]">
          {selectedItem ? (
            <div className="space-y-3 flex-1 flex flex-col justify-between">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold text-slate-400 truncate max-w-[70%]">
                    {selectedItem.fileName}
                  </span>
                  <span className="text-[9px] font-mono font-medium text-slate-500">
                    Uploaded: {new Date(selectedItem.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <div className="border-t border-slate-900 my-2"></div>
              </div>

              {/* Body preview */}
              <div className="flex-1 flex items-center justify-center bg-slate-900/30 rounded-lg overflow-hidden min-h-[160px] p-2 border border-slate-900">
                {isImage(selectedItem.fileType) && selectedItem.url !== "#" ? (
                  <img
                    src={selectedItem.url}
                    alt={selectedItem.fileName}
                    referrerPolicy="no-referrer"
                    className="max-h-[180px] max-w-full object-contain rounded shadow-lg"
                    id="evidence-preview-image"
                  />
                ) : (
                  <div className="text-center p-4 space-y-2">
                    <FileText className="h-10 w-10 text-slate-500 mx-auto" />
                    <div>
                      <p className="text-xs font-bold text-slate-300">Document Attachment</p>
                      <p className="text-[10px] text-slate-500 mt-0.5">Previews are only supported for image formats (PNG, JPG, JPEG).</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 text-[10px] text-slate-500 font-mono">
                <span>ID: {selectedItem.id}</span>
                {selectedItem.url !== "#" && (
                  <a
                    href={selectedItem.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-blue-400 hover:text-blue-300 font-bold flex items-center gap-1 cursor-pointer"
                    id="btn-evidence-view-full"
                  >
                    <span>View Original</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          ) : (
            <div className="text-center p-8 text-slate-500 flex flex-col items-center justify-center flex-1">
              <Info className="h-8 w-8 mb-2 text-slate-500" />
              <p className="text-xs font-semibold">Select an attachment to preview</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
