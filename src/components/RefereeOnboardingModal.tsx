/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { 
  ShieldCheck, 
  X, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  Mail, 
  Phone, 
  Award, 
  Trophy, 
  ArrowRight,
  ExternalLink,
  Lock,
  UserCheck
} from "lucide-react";
import { officialService } from "../services/api/official.service";

interface RefereeOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser?: any;
  initialCodeOrToken?: string;
  onAccepted?: (response: any) => void;
  onLoginRequired?: () => void;
}

export const RefereeOnboardingModal: React.FC<RefereeOnboardingModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  initialCodeOrToken = "",
  onAccepted,
  onLoginRequired,
}) => {
  const [codeOrToken, setCodeOrToken] = React.useState(initialCodeOrToken);
  const [isValidating, setIsValidating] = React.useState(false);
  const [validationResult, setValidationResult] = React.useState<any | null>(null);
  const [validationError, setValidationError] = React.useState<string | null>(null);

  const [isAccepting, setIsAccepting] = React.useState(false);
  const [acceptError, setAcceptError] = React.useState<string | null>(null);
  const [acceptSuccess, setAcceptSuccess] = React.useState(false);

  // Validate whenever initialCodeOrToken is passed or user submits check
  const handleValidate = React.useCallback(async (val: string) => {
    const clean = val.trim();
    if (!clean) {
      setValidationError("Please enter an invitation code or token.");
      return;
    }
    setIsValidating(true);
    setValidationError(null);
    setAcceptError(null);
    try {
      const res = await officialService.validateInvitation(clean);
      setValidationResult(res);
      if (!res.valid) {
        if (res.isExpired) {
          setValidationError("This referee invitation has expired. Contact the tournament organizer to request a renewal.");
        } else if (res.isRevoked) {
          setValidationError("This referee invitation has been revoked by the tournament organizer.");
        } else if (res.status === 'ACCEPTED') {
          setValidationError("This invitation has already been accepted and linked to an account.");
        } else {
          setValidationError("This invitation is no longer valid.");
        }
      }
    } catch (err: any) {
      setValidationResult(null);
      setValidationError(err?.message || "Invitation not found. Please double-check your code.");
    } finally {
      setIsValidating(false);
    }
  }, []);

  React.useEffect(() => {
    if (isOpen && initialCodeOrToken) {
      setCodeOrToken(initialCodeOrToken);
      handleValidate(initialCodeOrToken);
    } else if (isOpen && !initialCodeOrToken) {
      // Check window query string
      const params = new URLSearchParams(window.location.search);
      const urlCode = params.get("code") || params.get("refCode") || params.get("inviteCode");
      const urlToken = params.get("token") || params.get("refToken");
      const autoVal = urlToken || urlCode;
      if (autoVal) {
        setCodeOrToken(autoVal);
        handleValidate(autoVal);
      }
    }
  }, [isOpen, initialCodeOrToken, handleValidate]);

  if (!isOpen) return null;

  const handleAccept = async () => {
    if (!currentUser) {
      if (onLoginRequired) {
        onLoginRequired();
      } else {
        setAcceptError("You must sign in or register before accepting this invitation.");
      }
      return;
    }

    setIsAccepting(true);
    setAcceptError(null);

    try {
      const payload: { token?: string; inviteCode?: string } = {};
      const isCode = codeOrToken.trim().startsWith("REF-") || codeOrToken.trim().length <= 12;
      if (isCode) {
        payload.inviteCode = codeOrToken.trim();
      } else {
        payload.token = codeOrToken.trim();
      }

      const response = await officialService.acceptOfficialInvitation(payload);
      setAcceptSuccess(true);
      if (onAccepted) {
        onAccepted(response);
      }
    } catch (err: any) {
      setAcceptError(err?.message || "Failed to accept invitation. Verify that your email matches the invitation recipient.");
    } finally {
      setIsAccepting(false);
    }
  };

  const isUserEmailMismatch = Boolean(
    currentUser &&
    validationResult?.invitedEmail &&
    currentUser.email &&
    validationResult.invitedEmail.toLowerCase() !== currentUser.email.toLowerCase()
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-sans font-bold text-slate-100 text-sm">Referee Onboarding Portal</h3>
              <p className="text-[10px] text-slate-400 mt-0.5">Accept your official tournament referee invitation</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5">
          {acceptSuccess ? (
            <div className="text-center py-4 space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mx-auto animate-bounce">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <h4 className="font-sans font-bold text-slate-100 text-base">Onboarding Complete!</h4>
                <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                  You are now an officially recognized match referee on the workforce roster for{" "}
                  <strong className="text-blue-400">{validationResult?.tournamentName || "the tournament"}</strong>.
                </p>
              </div>

              <div className="p-3.5 bg-slate-950/50 border border-slate-850 rounded-xl text-left text-xs font-sans space-y-1.5">
                <div className="flex items-center gap-2 text-emerald-400 font-semibold text-[11px]">
                  <UserCheck className="w-4 h-4" />
                  Official Profile Created & Linked
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Your certified referee account has been configured. The tournament organizer can now assign you to match fixtures.
                </p>
              </div>

              <button
                onClick={onClose}
                className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs rounded-xl transition cursor-pointer shadow-lg shadow-blue-950/50"
              >
                Go to Match Officials Hub
              </button>
            </div>
          ) : (
            <>
              {/* Code Entry Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 font-sans flex items-center justify-between">
                  <span>Invitation Code or Token</span>
                  <span className="text-[10px] text-slate-500 font-mono">e.g. REF-ABCD-1234</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={codeOrToken}
                    onChange={(e) => {
                      setCodeOrToken(e.target.value);
                      setValidationError(null);
                    }}
                    placeholder="Enter REF code or paste invite token..."
                    className="flex-1 px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleValidate(codeOrToken)}
                    disabled={isValidating || !codeOrToken.trim()}
                    className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-bold text-slate-200 rounded-xl transition cursor-pointer flex items-center gap-1.5"
                  >
                    {isValidating ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Verifying...
                      </>
                    ) : (
                      "Verify Code"
                    )}
                  </button>
                </div>
              </div>

              {/* Validation Error Banner */}
              {validationError && (
                <div className="p-3.5 rounded-xl bg-rose-950/30 border border-rose-900/40 text-rose-300 text-xs flex items-start gap-2.5 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{validationError}</span>
                </div>
              )}

              {/* Verified Invitation Details */}
              {validationResult?.valid && (
                <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3 animate-in fade-in">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-[10px] font-mono font-bold text-blue-400 uppercase tracking-widest">Verified Tournament Invitation</div>
                      <h4 className="font-sans font-bold text-slate-100 text-sm mt-0.5">{validationResult.tournamentName}</h4>
                    </div>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                      VALID
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 bg-slate-900/60 rounded-lg border border-slate-850">
                      <div className="text-[9px] font-mono text-slate-500">INVITED REFEREE</div>
                      <div className="font-bold text-slate-200 mt-0.5 truncate">{validationResult.invitedRefereeName}</div>
                    </div>
                    <div className="p-2.5 bg-slate-900/60 rounded-lg border border-slate-850">
                      <div className="text-[9px] font-mono text-slate-500">ASSIGNED ROLE</div>
                      <div className="font-bold text-blue-400 mt-0.5">{validationResult.role === 'REFEREE' || !validationResult.role ? 'Referee' : validationResult.role}</div>
                    </div>
                  </div>

                  {validationResult.invitedEmail && (
                    <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-slate-500" />
                      <span>Linked Recipient: <strong>{validationResult.invitedEmail}</strong></span>
                    </div>
                  )}

                  {/* Anti-impersonation / Verified Account Notice */}
                  {currentUser ? (
                    isUserEmailMismatch ? (
                      <div className="p-3 rounded-lg bg-amber-950/20 border border-amber-900/30 text-amber-300 text-xs flex items-start gap-2">
                        <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold">Email Mismatch</span>
                          <p className="text-[11px] text-amber-300 mt-0.5">
                            You are signed in as <strong>{currentUser.email}</strong>, but this invitation is designated for <strong>{validationResult.invitedEmail}</strong>. Please switch accounts to accept.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 rounded-lg bg-emerald-950/20 border border-emerald-900/30 text-emerald-300 text-xs flex items-start gap-2">
                        <UserCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold">Ready to link verified account</span>
                          <p className="text-[11px] text-emerald-300 mt-0.5">
                            Signing in as <strong>{currentUser.email}</strong>. Accepting will link this invitation to your account and grant referee privileges.
                          </p>
                        </div>
                      </div>
                    )
                  ) : (
                    <div className="p-3 rounded-lg bg-blue-950/20 border border-blue-900/30 text-blue-300 text-xs flex items-start gap-2">
                      <Lock className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold">Authentication Required</span>
                        <p className="text-[11px] text-blue-300 mt-0.5">
                          To protect against impersonation, you must sign in or register with your verified email address before accepting.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Accept Error Banner */}
              {acceptError && (
                <div className="p-3.5 rounded-xl bg-rose-950/30 border border-rose-900/40 text-rose-300 text-xs flex items-start gap-2.5 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{acceptError}</span>
                </div>
              )}

              {/* Footer Actions */}
              <div className="pt-2 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>

                {validationResult?.valid && (
                  currentUser ? (
                    <button
                      type="button"
                      disabled={isAccepting || isUserEmailMismatch}
                      onClick={handleAccept}
                      className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition cursor-pointer flex items-center gap-1.5 shadow-lg shadow-emerald-950/50"
                    >
                      {isAccepting ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Accepting...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Accept & Join Workforce
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (onLoginRequired) onLoginRequired();
                      }}
                      className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs rounded-xl transition cursor-pointer flex items-center gap-1.5 shadow-lg shadow-blue-950/50"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      Sign In / Register to Accept
                    </button>
                  )
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
