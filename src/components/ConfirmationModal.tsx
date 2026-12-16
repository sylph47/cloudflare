/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { AlertCircle, X } from "lucide-react";

interface ConfirmationModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  isDestructive?: boolean;
}

export const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
  isOpen,
  title,
  description,
  confirmText = "Confirm",
  cancelText = "Cancel",
  onConfirm,
  onCancel,
  isDestructive = false
}) => {
  // Focus trapping, Escape/Enter keys, and focus restoration
  const modalRef = React.useRef<HTMLDivElement>(null);
  const lastActiveElementRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      lastActiveElementRef.current = document.activeElement as HTMLElement;
    } else {
      // Small timeout to allow element rendering transitions to complete before focusing
      const timer = setTimeout(() => {
        lastActiveElementRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  React.useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCancel();
        return;
      }

      if (e.key === "Enter") {
        const activeEl = document.activeElement;
        // If focusing on a button, let the default behavior (button click) trigger naturally
        if (activeEl && activeEl.tagName === "BUTTON") {
          return;
        }
        e.preventDefault();
        onConfirm();
        return;
      }

      if (e.key === "Tab") {
        const focusableElements = modalRef.current?.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (!focusableElements || focusableElements.length === 0) return;

        const firstElement = focusableElements[0] as HTMLElement;
        const lastElement = focusableElements[focusableElements.length - 1] as HTMLElement;

        if (e.shiftKey) {
          // Shift + Tab
          if (document.activeElement === firstElement) {
            lastElement.focus();
            e.preventDefault();
          }
        } else {
          // Tab
          if (document.activeElement === lastElement) {
            firstElement.focus();
            e.preventDefault();
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    
    // Focus first interactive button
    const focusable = modalRef.current?.querySelectorAll("button");
    if (focusable && focusable.length > 0) {
      // Focus confirm/primary action by default or last cancel button
      (focusable[focusable.length - 1] as HTMLButtonElement).focus();
    }

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onCancel, onConfirm]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl space-y-6 text-left transform scale-100 transition-all"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
              isDestructive 
                ? "bg-rose-500/10 text-rose-400 border border-rose-900/30" 
                : "bg-blue-500/10 text-blue-400 border border-blue-900/30"
            }`}>
              <AlertCircle className="h-5 w-5" />
            </div>
            <div>
              <h3 
                id="confirm-modal-title" 
                className="text-sm font-bold text-slate-100 font-sans leading-tight"
              >
                {title}
              </h3>
            </div>
          </div>
          <button
            onClick={onCancel}
            aria-label="Close dialog"
            className="text-slate-500 hover:text-slate-200 transition p-1.5 hover:bg-slate-800 rounded-lg shrink-0"
            type="button"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs text-slate-400 font-sans leading-relaxed">
          {description}
        </p>

        <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-2">
          <button
            onClick={onCancel}
            className="w-full sm:w-auto h-11 px-5 bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 text-xs font-semibold rounded-xl transition cursor-pointer"
            type="button"
          >
            {cancelText}
          </button>
          <button
            onClick={onConfirm}
            className={`w-full sm:w-auto h-11 px-5 text-xs font-bold text-white rounded-xl transition cursor-pointer shadow-lg ${
              isDestructive 
                ? "bg-red-600 hover:bg-red-700 shadow-red-950/20" 
                : "bg-blue-700 hover:bg-blue-800 shadow-blue-950/20"
            }`}
            type="button"
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};
