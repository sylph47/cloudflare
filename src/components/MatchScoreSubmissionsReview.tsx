/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from "react";
import {
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Image as ImageIcon,
  FileText,
  ExternalLink,
  ShieldCheck,
  Eye,
  X,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  User,
  AlertCircle
} from "lucide-react";
import { Match, MatchScoreSubmission, Tournament, UserProfile, Participant } from "../types";
import { matchService } from "../services/api/match.service";
import { isBackendTournament } from "../demo/showcaseManager";

interface MatchScoreSubmissionsReviewProps {
  matchId: string;
  match: Match;
  isOrganizer: boolean;
  isAdmin?: boolean;
  currentUser?: UserProfile | null;
  participants?: Participant[];
  tournament?: Tournament | any;
  onApproved?: (updatedMatch: any) => void;
  onRejected?: (submission: MatchScoreSubmission) => void;
  onRefreshTournament?: () => Promise<void> | void;
}

export const MatchScoreSubmissionsReview: React.FC<MatchScoreSubmissionsReviewProps> = ({
  matchId,
  match,
  isOrganizer,
  isAdmin = false,
  currentUser = null,
  participants = [],
  tournament = null,
  onApproved,
  onRejected,
  onRefreshTournament,
}) => {
  const [submissions, setSubmissions] = useState<MatchScoreSubmission[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [actionInProgressId, setActionInProgressId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Rejection modal state
  const [rejectingSubmission, setRejectingSubmission] = useState<MatchScoreSubmission | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectionError, setRejectionError] = useState<string | null>(null);

  // Screenshot preview state
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  // History expanded state
  const [showHistory, setShowHistory] = useState(false);

  // Authorization check: Only organizer or admin should see/interact with review UI
  const isAuthorized = isOrganizer || isAdmin;
  const effectiveTournament = tournament || (match as any)?.tournament || (match as any)?.bracket?.tournament;
  const isBackendSync = isBackendTournament(effectiveTournament || (match as any)?.tournamentId || matchId, currentUser);

  const fetchSubmissions = useCallback(async () => {
    if (!matchId || !isAuthorized || !isBackendSync) {
      setSubmissions([]);
      return;
    }
    try {
      setIsLoading(true);
      setErrorMessage(null);
      const data = await matchService.getMatchSubmissions(matchId);
      setSubmissions(data || []);
    } catch (err: any) {
      const status = err?.response?.status || err?.status;
      if (status === 403 || status === 401) {
        // Not authorized or ordinary user
        setSubmissions([]);
      } else if (status === 404) {
        setSubmissions([]);
      } else {
        console.warn("[MatchScoreSubmissionsReview] Failed to fetch submissions:", err?.message);
        setSubmissions([]);
      }
    } finally {
      setIsLoading(false);
    }
  }, [matchId, isAuthorized, isBackendSync]);

  useEffect(() => {
    fetchSubmissions();
  }, [fetchSubmissions]);

  if (!isAuthorized) {
    return null;
  }

  const pendingSubmissions = submissions.filter((s) => s.status === "PENDING");
  const reviewedSubmissions = submissions.filter((s) => s.status !== "PENDING");

  // Determine submitter display name and side (A or B)
  const getSubmitterInfo = (submission: MatchScoreSubmission) => {
    const regId = submission.submitterRegistrationId;
    const isPlayerA = regId === match.playerAId;
    const isPlayerB = regId === match.playerBId;

    let submitterName = "Participant";
    if (submission.submitterRegistration?.playerProfile?.name) {
      submitterName = submission.submitterRegistration.playerProfile.name;
    } else if (submission.submitterRegistration?.playerProfile?.gamerTag) {
      submitterName = submission.submitterRegistration.playerProfile.gamerTag;
    } else if (submission.submitterRegistration?.team?.name) {
      submitterName = submission.submitterRegistration.team.name;
    } else if (isPlayerA && match.playerAName) {
      submitterName = match.playerAName;
    } else if (isPlayerB && match.playerBName) {
      submitterName = match.playerBName;
    } else {
      const matchedP = participants.find((p) => p.id === regId);
      if (matchedP?.name) submitterName = matchedP.name;
    }

    return {
      name: submitterName,
      isPlayerA,
      isPlayerB,
      sideLabel: isPlayerA ? "Player A" : isPlayerB ? "Player B" : "Competitor",
    };
  };

  const handleApprove = async (submission: MatchScoreSubmission) => {
    if (actionInProgressId || !isBackendSync) return;
    try {
      setActionInProgressId(submission.id);
      setErrorMessage(null);
      setSuccessMessage(null);

      const result = await matchService.approveScoreSubmission(matchId, submission.id);

      setSuccessMessage(`Score submission approved! Match finalized as ${submission.playerOneScore} - ${submission.playerTwoScore}.`);

      // Refresh authoritative data from backend
      await fetchSubmissions();
      if (onRefreshTournament) {
        await onRefreshTournament();
      }
      if (onApproved && result?.match) {
        onApproved(result.match);
      }
    } catch (err: any) {
      console.error("[MatchScoreSubmissionsReview] Approval failed:", err);
      const status = err?.response?.status || err?.status;
      if (status === 403) {
        setErrorMessage("Forbidden: You are not authorized to approve submissions for this match, or self-approval is restricted.");
      } else if (status === 404) {
        setErrorMessage("Match or submission not found. It may have already been removed.");
      } else if (status === 409) {
        setErrorMessage("Conflict: This submission or match has already been processed.");
      } else if (status === 400) {
        setErrorMessage(err?.response?.data?.message || err?.message || "Invalid score submission state.");
      } else {
        setErrorMessage(err?.message || "Failed to approve score submission. Please try again.");
      }
    } finally {
      setActionInProgressId(null);
    }
  };

  const handleOpenRejectModal = (submission: MatchScoreSubmission) => {
    setRejectingSubmission(submission);
    setRejectionReason("");
    setRejectionError(null);
  };

  const handleConfirmReject = async () => {
    if (!rejectingSubmission || !isBackendSync) return;
    const trimmedReason = rejectionReason.trim();
    if (!trimmedReason) {
      setRejectionError("Please provide a rejection reason so the participant knows why their score was declined.");
      return;
    }

    try {
      setActionInProgressId(rejectingSubmission.id);
      setRejectionError(null);
      setErrorMessage(null);
      setSuccessMessage(null);

      const result = await matchService.rejectScoreSubmission(matchId, rejectingSubmission.id, trimmedReason);

      setSuccessMessage("Score submission rejected. The match remains unresolved.");
      setRejectingSubmission(null);
      setRejectionReason("");

      // Refresh authoritative data from backend
      await fetchSubmissions();
      if (onRefreshTournament) {
        await onRefreshTournament();
      }
      if (onRejected && result?.rejectedSubmission) {
        onRejected(result.rejectedSubmission);
      }
    } catch (err: any) {
      console.error("[MatchScoreSubmissionsReview] Rejection failed:", err);
      const status = err?.response?.status || err?.status;
      if (status === 403) {
        setRejectionError("Forbidden: You are not authorized to reject score submissions.");
      } else if (status === 404) {
        setRejectionError("Submission not found. It may have already been reviewed.");
      } else if (status === 409) {
        setRejectionError("Conflict: This submission has already been reviewed.");
      } else {
        setRejectionError(err?.response?.data?.message || err?.message || "Failed to reject submission.");
      }
    } finally {
      setActionInProgressId(null);
    }
  };

  // If there are no pending submissions and no history, do not display anything
  if (pendingSubmissions.length === 0 && reviewedSubmissions.length === 0 && !isLoading) {
    return null;
  }

  return (
    <div className="space-y-4" id="match-score-submissions-review">
      {/* Messages */}
      {errorMessage && (
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-950/40 border border-red-800/60 text-red-300 text-xs">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
          <div className="flex-1 font-medium">{errorMessage}</div>
          <button
            onClick={() => setErrorMessage(null)}
            className="text-red-400 hover:text-red-200 transition"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {successMessage && (
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-950/40 border border-emerald-800/60 text-emerald-300 text-xs">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
          <div className="flex-1 font-medium">{successMessage}</div>
          <button
            onClick={() => setSuccessMessage(null)}
            className="text-emerald-400 hover:text-emerald-200 transition"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* PENDING SUBMISSIONS SECTION */}
      {pendingSubmissions.length > 0 && (
        <div className="rounded-2xl border border-amber-500/40 bg-gradient-to-b from-amber-950/20 to-slate-950/60 p-4 space-y-4 shadow-xl">
          {/* Header Banner */}
          <div className="flex items-center justify-between pb-3 border-b border-amber-500/20">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500"></span>
              </span>
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-amber-300">
                Score Submission Pending Approval
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded-full">
                {pendingSubmissions.length} {pendingSubmissions.length === 1 ? "Pending" : "Conflicting"}
              </span>
              <button
                type="button"
                onClick={fetchSubmissions}
                disabled={isLoading}
                title="Refresh Submissions"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin text-amber-400" : ""}`} />
              </button>
            </div>
          </div>

          {/* Conflicting submissions notice */}
          {pendingSubmissions.length > 1 && (
            <div className="p-3 rounded-xl bg-orange-950/40 border border-orange-500/40 text-orange-200 text-xs flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-orange-400 mt-0.5" />
              <div>
                <p className="font-bold text-orange-300">Conflicting Submissions Detected</p>
                <p className="text-[11px] text-orange-200 mt-0.5 leading-relaxed">
                  Multiple participants submitted differing results for this match. Carefully inspect the submitted scores and attached evidence before approving the official winner, or reject inaccurate submissions.
                </p>
              </div>
            </div>
          )}

          {/* List of Pending Submissions */}
          <div className="space-y-3">
            {pendingSubmissions.map((sub, index) => {
              const submitter = getSubmitterInfo(sub);
              const isBusy = actionInProgressId === sub.id;

              return (
                <div
                  key={sub.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 space-y-3 shadow-md hover:border-slate-750 transition"
                  id={`pending-submission-${sub.id}`}
                >
                  {/* Top Bar: Submitter & Timestamp */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <div className="h-7 w-7 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-400 font-bold text-xs">
                        {submitter.isPlayerA ? "A" : submitter.isPlayerB ? "B" : <User className="h-3.5 w-3.5" />}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-100">
                            {submitter.name}
                          </span>
                          <span className="text-[9px] font-mono font-semibold px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 border border-slate-700">
                            {submitter.sideLabel}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                          <Clock className="h-2.5 w-2.5" />
                          {new Date(sub.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {new Date(sub.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>

                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-400 bg-amber-950/40 border border-amber-800/50 px-2 py-0.5 rounded-full">
                      Pending Review
                    </span>
                  </div>

                  {/* Score & Winner display */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
                    <div className="space-y-1">
                      <span className="text-[9px] font-mono uppercase tracking-wider text-slate-500 block">
                        Submitted Score
                      </span>
                      <div className="flex items-center gap-2 text-sm font-mono font-black text-slate-100">
                        <span className="text-blue-400">{match.playerAName || "Player A"}: {sub.playerOneScore}</span>
                        <span className="text-slate-500">—</span>
                        <span className="text-indigo-400">{match.playerBName || "Player B"}: {sub.playerTwoScore}</span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[9px] font-mono uppercase tracking-wider text-slate-500 block">
                        Declared Winner
                      </span>
                      <div className="text-xs font-bold text-slate-200">
                        {sub.winnerAOrB === "A" && (
                          <span className="text-emerald-400 font-bold flex items-center gap-1">
                            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                            {match.playerAName || "Player A"} (A)
                          </span>
                        )}
                        {sub.winnerAOrB === "B" && (
                          <span className="text-emerald-400 font-bold flex items-center gap-1">
                            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                            {match.playerBName || "Player B"} (B)
                          </span>
                        )}
                        {sub.winnerAOrB === "draw" && (
                          <span className="text-amber-400 font-bold">Draw</span>
                        )}
                        {!sub.winnerAOrB && (
                          <span className="text-slate-400">
                            {sub.playerOneScore > sub.playerTwoScore
                              ? `${match.playerAName || "Player A"}`
                              : sub.playerTwoScore > sub.playerOneScore
                              ? `${match.playerBName || "Player B"}`
                              : "Draw"}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Notes if provided */}
                  {sub.notes && (
                    <div className="text-xs bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/60 text-slate-300 space-y-1">
                      <span className="text-[9px] font-mono uppercase tracking-wider text-slate-500 flex items-center gap-1">
                        <FileText className="h-2.5 w-2.5" /> Player Notes:
                      </span>
                      <p className="italic text-[11px] leading-relaxed pl-3 border-l-2 border-slate-700 text-slate-300">
                        "{sub.notes}"
                      </p>
                    </div>
                  )}

                  {/* Screenshot evidence if provided */}
                  {sub.screenshotUrl && (
                    <div className="space-y-1.5">
                      <span className="text-[9px] font-mono uppercase tracking-wider text-slate-500 flex items-center gap-1">
                        <ImageIcon className="h-2.5 w-2.5 text-blue-400" /> Attached Evidence:
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setPreviewImageUrl(sub.screenshotUrl!)}
                          className="group relative h-16 w-24 rounded-lg overflow-hidden border border-slate-700 bg-slate-950 hover:border-blue-500 transition cursor-pointer"
                        >
                          <img
                            src={sub.screenshotUrl}
                            alt="Score evidence"
                            className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                          />
                          <div className="absolute inset-0 bg-slate-950/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            <Eye className="h-4 w-4 text-white" />
                          </div>
                        </button>
                        <div className="space-y-1">
                          <button
                            type="button"
                            onClick={() => setPreviewImageUrl(sub.screenshotUrl!)}
                            className="text-xs font-semibold text-blue-400 hover:text-blue-300 transition flex items-center gap-1 cursor-pointer"
                          >
                            <span>Inspect Screenshot</span>
                            <Eye className="h-3 w-3" />
                          </button>
                          <a
                            href={sub.screenshotUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[10px] text-slate-500 hover:text-slate-300 transition flex items-center gap-1"
                          >
                            <span>Open in new tab</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Actions: Approve / Reject */}
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleOpenRejectModal(sub)}
                      className="px-3 py-1.5 rounded-lg border border-red-700/60 bg-red-950/30 hover:bg-red-900/40 text-red-300 hover:text-red-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      id={`btn-reject-submission-${sub.id}`}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Reject Submission</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleApprove(sub)}
                      className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-md shadow-emerald-950/50 cursor-pointer disabled:opacity-50"
                      id={`btn-approve-submission-${sub.id}`}
                    >
                      {isBusy ? (
                        <>
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          <span>Finalizing...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Approve & Finalize Match</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* HISTORICAL REVIEWED SUBMISSIONS ACCORDION */}
      {reviewedSubmissions.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-3">
          <button
            type="button"
            onClick={() => setShowHistory(!showHistory)}
            className="w-full flex items-center justify-between text-xs text-slate-400 hover:text-slate-200 transition font-mono uppercase tracking-wider"
          >
            <span>Submission Audit History ({reviewedSubmissions.length} processed)</span>
            {showHistory ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {showHistory && (
            <div className="mt-3 space-y-2 border-t border-slate-850 pt-2">
              {reviewedSubmissions.map((sub) => {
                const submitter = getSubmitterInfo(sub);
                const isApproved = sub.status === "APPROVED";

                return (
                  <div
                    key={sub.id}
                    className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-slate-200">{submitter.name}</span>
                        <span className="text-[9px] text-slate-500">({submitter.sideLabel})</span>
                      </div>
                      <span
                        className={`text-[9px] font-mono font-bold uppercase px-2 py-0.2 rounded-full border ${
                          isApproved
                            ? "bg-emerald-950/40 text-emerald-400 border-emerald-800/40"
                            : "bg-red-950/40 text-red-400 border-red-800/40"
                        }`}
                      >
                        {sub.status}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                      <span>Submitted: {sub.playerOneScore} - {sub.playerTwoScore}</span>
                      <span>{new Date(sub.createdAt).toLocaleDateString()}</span>
                    </div>

                    {sub.rejectionReason && (
                      <p className="text-[10px] text-red-400 italic pl-2 border-l border-red-700/50">
                        Reason: {sub.rejectionReason}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* REJECTION REASON DIALOG MODAL */}
      {rejectingSubmission && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setRejectingSubmission(null);
            }
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4 shadow-2xl"
            role="dialog"
            aria-modal="true"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-red-400 font-bold text-sm">
                <XCircle className="h-4 w-4" />
                <span>Reject Score Submission</span>
              </div>
              <button
                type="button"
                onClick={() => setRejectingSubmission(null)}
                className="text-slate-400 hover:text-white transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              State the reason for rejecting this score report. The submitter will receive a notification explaining why their submission was declined. The match will remain unresolved so correct scores can be resubmitted.
            </p>

            {rejectionError && (
              <div className="p-2.5 rounded-lg bg-red-950/50 border border-red-800/60 text-red-300 text-xs flex items-center gap-2">
                <AlertCircle className="h-3.5 w-3.5 text-red-400 shrink-0" />
                <span>{rejectionError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 block">
                Rejection Reason <span className="text-red-400">*</span>
              </label>
              <textarea
                rows={3}
                value={rejectionReason}
                onChange={(e) => {
                  setRejectionReason(e.target.value);
                  if (rejectionError) setRejectionError(null);
                }}
                placeholder="e.g. Screenshot does not match reported score, conflicting report from opponent, invalid round count..."
                className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-red-500/50 transition resize-none"
                autoFocus
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-850">
              <button
                type="button"
                onClick={() => setRejectingSubmission(null)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-white transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!rejectionReason.trim() || actionInProgressId === rejectingSubmission.id}
                onClick={handleConfirmReject}
                className="px-4 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-bold transition flex items-center gap-1.5 disabled:opacity-70 cursor-pointer shadow-md shadow-red-950/50"
              >
                {actionInProgressId === rejectingSubmission.id ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Rejecting...</span>
                  </>
                ) : (
                  <>
                    <XCircle className="h-3.5 w-3.5" />
                    <span>Confirm Rejection</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SCREENSHOT LIGHTBOX MODAL */}
      {previewImageUrl && (
        <div
          className="fixed inset-0 z-70 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-md animate-fade-in"
          onClick={() => setPreviewImageUrl(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-3 bg-slate-950 border-b border-slate-800">
              <span className="text-xs font-mono font-bold text-slate-300 flex items-center gap-1.5">
                <ImageIcon className="h-3.5 w-3.5 text-blue-400" />
                Screenshot Evidence Preview
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={previewImageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1 text-slate-400 hover:text-white transition"
                  title="Open original"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewImageUrl(null)}
                  className="p-1 text-slate-400 hover:text-white transition"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="p-2 overflow-auto max-h-[calc(90vh-4rem)] flex items-center justify-center bg-slate-950/50">
              <img
                src={previewImageUrl}
                alt="Evidence full size"
                className="max-h-full max-w-full object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
