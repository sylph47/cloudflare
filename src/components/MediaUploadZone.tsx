/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Upload, X, RefreshCw, CheckCircle, FileImage, AlertCircle } from "lucide-react";
import { validateImageFile, compressImage, generateThumbnail } from "../utils/imageHandler";
import { ResumableUpload } from "../services/api/upload.service";

interface MediaUploadZoneProps {
  storagePath: string; // E.g. "banners/tournaments/123/banner"
  onUploadSuccess: (downloadUrl: string) => void;
  onUploadComplete?: (metadata: { downloadUrl: string; filename: string; size: number }) => void;
  label?: string;
  isThumbnail?: boolean; // If true, generates thumbnail instead of compressing full resolution
  maxSizeMB?: number;
}

export const MediaUploadZone: React.FC<MediaUploadZoneProps> = ({
  storagePath,
  onUploadSuccess,
  onUploadComplete,
  label = "Upload Image",
  isThumbnail = false,
  maxSizeMB = 5
}) => {
  const [dragActive, setDragActive] = React.useState(false);
  const [uploadState, setUploadState] = React.useState<"idle" | "processing" | "uploading" | "success" | "error">("idle");
  const [progress, setProgress] = React.useState(0);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [currentFile, setCurrentFile] = React.useState<File | null>(null);
  
  const uploadInstanceRef = React.useRef<ResumableUpload | null>(null);

  const processAndUpload = async (file: File) => {
    setCurrentFile(file);
    setUploadState("processing");
    setErrorMessage(null);

    // 1. Validate file
    const validation = validateImageFile(file, maxSizeMB * 1024 * 1024);
    if (!validation.valid) {
      setUploadState("error");
      setErrorMessage(validation.error || "File validation failed.");
      return;
    }

    try {
      // 2. Perform client-side image processing
      let processedBlob: Blob;
      if (isThumbnail) {
        // Generate high-quality thumbnail (150px cropped square)
        processedBlob = await generateThumbnail(file, 150, true);
      } else {
        // Compress large image preserving aspect ratio
        processedBlob = await compressImage(file, 1200, 1200, 0.8);
      }

      // 3. Initiate resumable Firebase storage upload
      setUploadState("uploading");
      setProgress(0);

      const upload = new ResumableUpload(storagePath, processedBlob);
      uploadInstanceRef.current = upload;

      upload.start({
        onProgress: (percent) => {
          setProgress(percent);
        },
        onSuccess: (downloadUrl) => {
          setUploadState("success");
          onUploadSuccess(downloadUrl);
          if (onUploadComplete && file) {
            onUploadComplete({
              downloadUrl,
              filename: file.name,
              size: file.size
            });
          }
        },
        onError: (err: any) => {
          // If cancelled, reset to idle; otherwise, error
          if (err.code === "storage/canceled") {
            setUploadState("idle");
            setCurrentFile(null);
          } else {
            setUploadState("error");
            setErrorMessage(err.message || "An unexpected storage error occurred.");
          }
        }
      });
    } catch (err: any) {
      setUploadState("error");
      setErrorMessage(err.message || "Image processing failed.");
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processAndUpload(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processAndUpload(e.target.files[0]);
    }
  };

  const handleCancel = () => {
    if (uploadInstanceRef.current) {
      uploadInstanceRef.current.cancel();
    }
  };

  const handleRetry = () => {
    if (uploadInstanceRef.current) {
      setUploadState("uploading");
      setProgress(0);
      setErrorMessage(null);
      uploadInstanceRef.current.retry();
    } else if (currentFile) {
      processAndUpload(currentFile);
    }
  };

  const handleReset = () => {
    setUploadState("idle");
    setProgress(0);
    setErrorMessage(null);
    setCurrentFile(null);
    uploadInstanceRef.current = null;
  };

  return (
    <div className="w-full space-y-2" id={`media-upload-zone-${storagePath.replace(/\//g, "-")}`}>
      {uploadState === "idle" && (
        <div
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          className={`relative border-2 border-dashed rounded-xl p-6 flex flex-col items-center justify-center text-center cursor-pointer transition ${
            dragActive
              ? "border-blue-500 bg-blue-500/5"
              : "border-slate-800 bg-slate-900/10 hover:border-slate-700 hover:bg-slate-900/20"
          }`}
        >
          <input
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            id={`file-input-${storagePath.replace(/\//g, "-")}`}
          />
          <Upload className="w-8 h-8 text-slate-400 mb-2 animate-pulse" />
          <p className="text-xs font-semibold text-slate-200">{label}</p>
          <p className="text-[10px] text-slate-500 font-sans mt-1">
            Drag & drop here or click to select. JPEG, PNG, WEBP, GIF (Max {maxSizeMB}MB)
          </p>
        </div>
      )}

      {uploadState === "processing" && (
        <div className="border border-slate-800 bg-slate-900/20 rounded-xl p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <RefreshCw className="w-5 h-5 text-blue-400 animate-spin" />
            <div>
              <p className="text-xs font-bold text-slate-200">Processing image...</p>
              <p className="text-[10px] text-slate-500 font-sans">Validating and compressing file for optimal transfer speed.</p>
            </div>
          </div>
        </div>
      )}

      {uploadState === "uploading" && (
        <div className="border border-slate-800 bg-slate-900/20 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <FileImage className="w-5 h-5 text-blue-400" />
              <div>
                <p className="text-xs font-bold text-slate-200">Uploading to cloud...</p>
                <p className="text-[10px] text-slate-500 font-sans truncate max-w-xs">{currentFile?.name}</p>
              </div>
            </div>
            <button
              onClick={handleCancel}
              className="text-[10px] font-bold text-red-400 hover:text-red-300 cursor-pointer uppercase border border-red-500/20 bg-red-500/10 px-2 py-0.5 rounded-md transition"
              type="button"
            >
              Cancel
            </button>
          </div>
          
          <div className="space-y-1">
            <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-850">
              <div 
                className="bg-blue-500 h-2 rounded-full transition-all duration-300" 
                style={{ width: `${progress}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] font-mono text-slate-400">
              <span>{progress}% complete</span>
              <span>resumable</span>
            </div>
          </div>
        </div>
      )}

      {uploadState === "success" && (
        <div className="border border-emerald-950/40 bg-emerald-950/10 border-emerald-900/40 rounded-xl p-4 flex items-center justify-between gap-4 animate-fadeIn">
          <div className="flex items-center gap-3">
            <CheckCircle className="w-5 h-5 text-emerald-400" />
            <div>
              <p className="text-xs font-bold text-emerald-300">Upload completed!</p>
              <p className="text-[10px] text-emerald-400 font-sans">Secure cloud download URL has been updated successfully.</p>
            </div>
          </div>
          <button
            onClick={handleReset}
            className="text-[10px] font-bold text-slate-400 hover:text-slate-200 cursor-pointer border border-slate-800 bg-slate-900 px-2.5 py-1 rounded-md transition"
            type="button"
          >
            Upload Another
          </button>
        </div>
      )}

      {uploadState === "error" && (
        <div className="border border-red-950/40 bg-red-950/10 border-red-900/40 rounded-xl p-4 space-y-3 animate-fadeIn">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-400 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-xs font-bold text-red-300">Upload failed</p>
                <p className="text-[10px] text-red-400 font-sans leading-relaxed">{errorMessage}</p>
              </div>
            </div>
            <button
              onClick={handleReset}
              className="text-slate-400 hover:text-slate-200 cursor-pointer"
              type="button"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex gap-2 justify-end">
            <button
              onClick={handleReset}
              className="text-[10px] font-semibold text-slate-400 hover:text-slate-200 cursor-pointer border border-slate-800 bg-slate-900 px-2.5 py-1 rounded-md transition"
              type="button"
            >
              Reset
            </button>
            <button
              onClick={handleRetry}
              className="text-[10px] font-bold text-blue-400 hover:text-blue-300 cursor-pointer border border-blue-500/20 bg-blue-500/10 px-2.5 py-1 rounded-md transition flex items-center gap-1"
              type="button"
            >
              <RefreshCw className="w-3 h-3" />
              Retry Upload
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
