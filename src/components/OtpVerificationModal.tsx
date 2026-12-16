/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, ShieldCheck, AlertTriangle, KeyRound, ArrowRight } from "lucide-react";
import { IdentityService } from "./IdentityService";
import { PlayerIdentity } from "./identityTypes";

interface OtpVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  mobileNumber: string;
  isRegistering: boolean;
  tempDisplayName?: string;
  onSuccess: (identity?: PlayerIdentity) => void;
  rawVerify?: boolean;
  customTitle?: string;
  customDescription?: string;
}

export const OtpVerificationModal: React.FC<OtpVerificationModalProps> = ({
  isOpen,
  onClose,
  mobileNumber,
  isRegistering,
  tempDisplayName,
  onSuccess,
  rawVerify = false,
  customTitle,
  customDescription
}) => {
  const [code, setCode] = React.useState("");
  const [errorText, setErrorText] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [resendStatus, setResendStatus] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setCode("");
      setErrorText(null);
      setResendStatus(null);
      // Automatically send OTP simulation on open
      try {
        IdentityService.sendOtp(mobileNumber, isRegistering, tempDisplayName);
      } catch (e: any) {
        setErrorText(e.message || "Failed to initialize verification.");
      }
    }
  }, [isOpen, mobileNumber, isRegistering, tempDisplayName]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);
    setIsLoading(true);

    setTimeout(() => {
      const result = IdentityService.verifyOtp(mobileNumber, code, rawVerify);
      setIsLoading(false);
      if (result.success) {
        onSuccess(result.identity);
        if (!rawVerify) {
          onClose();
        }
      } else {
        setErrorText(result.error || "Verification failed. Check the verification code.");
      }
    }, 800);
  };

  const handleResend = () => {
    setErrorText(null);
    try {
      const sentCode = IdentityService.sendOtp(mobileNumber, isRegistering, tempDisplayName);
      setResendStatus("Simulated SMS Code re-sent successfully!");
      setCode("");
      setTimeout(() => setResendStatus(null), 3000);
    } catch (e: any) {
      setErrorText(e.message || "Failed to resend code.");
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 backdrop-blur-md p-4 animate-fadeIn">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950 p-6 shadow-2xl relative space-y-5"
          id="otp-verification-modal-content"
        >
          {/* Close Button */}
          <button
            onClick={onClose}
            className="absolute top-4 right-4 text-slate-400 hover:text-slate-200 transition"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>

          {/* Header */}
          <div className="text-center space-y-2">
            <div className="mx-auto w-12 h-12 bg-blue-600/10 border border-blue-900/45 text-blue-400 rounded-2xl flex items-center justify-center">
              <KeyRound className="h-5 w-5" />
            </div>
            <h3 className="text-base font-black text-slate-100 font-sans tracking-tight">
              {customTitle || "OTP Verification"}
            </h3>
            <p className="text-[11px] text-slate-400 max-w-xs mx-auto leading-relaxed">
              {customDescription || <>We have dispatched a simulated 6-digit passcode to <strong className="text-slate-200">+{mobileNumber}</strong>.</>}
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4 text-left">
            {errorText && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-xl text-xs flex gap-2" id="otp-error-banner">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorText}</span>
              </div>
            )}

            {resendStatus && (
              <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-xl text-xs flex gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 animate-pulse" />
                <span>{resendStatus}</span>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-[10px] uppercase font-mono text-slate-500 font-bold tracking-wider block">
                Simulated 6-Digit Verification Code
              </label>
              <input
                type="text"
                placeholder="Enter verification code"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").substring(0, 6))}
                className="w-full text-center text-lg tracking-[0.3em] font-mono font-bold rounded-xl border border-slate-800 bg-slate-900 px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 transition"
                id="otp-code-input"
                maxLength={6}
                required
                autoFocus
              />
              <span className="text-[10px] font-mono font-bold text-blue-400 block text-center mt-1">
                💡 Showcase Bypass Code: <strong className="underline text-blue-300">123456</strong>
              </span>
            </div>

            <button
              type="submit"
              disabled={isLoading || code.length < 6}
              className="w-full h-10 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-black text-xs transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-blue-900/10"
              id="btn-verify-otp"
            >
              {isLoading ? (
                <span className="animate-pulse">Authenticating...</span>
              ) : (
                <>
                  <span>Verify Passcode</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </form>

          {/* Resend Action */}
          <div className="text-center pt-2 border-t border-slate-900">
            <span className="text-[11px] text-slate-500">
              Didn't receive the passcode?{" "}
              <button
                type="button"
                onClick={handleResend}
                className="text-blue-400 font-bold hover:underline transition cursor-pointer"
                id="btn-resend-otp"
              >
                Trigger simulated SMS resend
              </button>
            </span>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
