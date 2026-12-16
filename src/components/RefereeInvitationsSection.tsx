/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  ShieldCheck, 
  Award, 
  Trophy, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  Loader2, 
  ArrowRight, 
  Mail, 
  Phone,
  Sparkles,
  ExternalLink
} from "lucide-react";
import { officialService, OfficialInvitationItem } from "../services/api/official.service";
import { Tournament, UserProfile } from "../types";
import { isShowcaseModeActive } from "../demo/showcaseManager";
import { filterOfficialInvitations, isTournamentClosed } from "../utils/officialAssignments";

interface RefereeInvitationsSectionProps {
  currentUser: UserProfile | null | undefined;
  tournaments?: Tournament[];
  onInvitationAccepted?: (result: any) => void;
  onSelectTournament?: (tournamentId: string) => void;
  onNavigateToOfficialsHub?: (tournamentId?: string) => void;
}

export const RefereeInvitationsSection: React.FC<RefereeInvitationsSectionProps> = ({
  currentUser,
  tournaments,
  onInvitationAccepted,
  onSelectTournament,
  onNavigateToOfficialsHub,
}) => {
  const [invitations, setInvitations] = React.useState<OfficialInvitationItem[]>([]);
  const [isLoading, setIsLoading] = React.useState<boolean>(false);
  const [acceptingId, setAcceptingId] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  const fetchInvitations = React.useCallback(async () => {
    if (!currentUser || currentUser.isMock || isShowcaseModeActive(currentUser)) {
      setInvitations([]);
      return;
    }
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const list = await officialService.getMyOfficialInvitations();
      setInvitations(list || []);
    } catch (err: any) {
      console.warn("[RefereeInvitationsSection] Failed to load invitations:", err?.message || err);
      // Fail silently without interrupting player dashboard if backend is unreachable
    } finally {
      setIsLoading(false);
    }
  }, [currentUser]);

  React.useEffect(() => {
    fetchInvitations();

    const handleWindowFocus = () => {
      fetchInvitations();
    };
    const handleCustomRefresh = () => {
      fetchInvitations();
    };

    if (typeof window !== "undefined") {
      window.addEventListener("focus", handleWindowFocus);
      window.addEventListener("bc-refresh-invitations", handleCustomRefresh);
    }

    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", handleWindowFocus);
        window.removeEventListener("bc-refresh-invitations", handleCustomRefresh);
      }
    };
  }, [fetchInvitations]);

  const visibleInvitations = React.useMemo(() => {
    return filterOfficialInvitations(invitations, tournaments);
  }, [invitations, tournaments]);

  const pendingInvitations = React.useMemo(() => {
    const now = Date.now();
    return visibleInvitations.filter(
      (i) => i.status === "PENDING" && new Date(i.expiresAt).getTime() > now
    );
  }, [visibleInvitations]);

  const handleAccept = async (invitation: OfficialInvitationItem) => {
    const matchedTourney = tournaments?.find((t) => t.id === invitation.tournamentId);
    if (isTournamentClosed({ status: invitation.tournamentStatus }) || isTournamentClosed(matchedTourney)) {
      setErrorMessage("This tournament has already completed. Pending referee invitations are no longer active.");
      return;
    }
    const isExpired = invitation.status === "EXPIRED" || new Date(invitation.expiresAt).getTime() <= Date.now();
    if (invitation.status === "REVOKED") {
      setErrorMessage("This referee invitation has been revoked by the tournament organizer.");
      return;
    }
    if (isExpired) {
      setErrorMessage("This referee invitation has expired. Please contact the tournament organizer.");
      return;
    }

    setAcceptingId(invitation.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const payload = { inviteCode: invitation.inviteCode };
      const res = await officialService.acceptOfficialInvitation(payload);
      
      setSuccessMessage(
        `Successfully accepted! You are now an official match referee for "${invitation.tournamentName || 'the tournament'}".`
      );

      // Refresh invitations list
      await fetchInvitations();

      if (onInvitationAccepted) {
        onInvitationAccepted(res);
      }
    } catch (err: any) {
      console.error("[RefereeInvitationsSection] Accept failed:", err);
      setErrorMessage(err?.message || "Failed to accept referee invitation. Please try again.");
    } finally {
      setAcceptingId(null);
    }
  };

  // If no visible invitations exist and not loading, render nothing to keep dashboard clean
  if (visibleInvitations.length === 0 && !isLoading) {
    return null;
  }

  return (
    <section className="space-y-3 text-left my-6" id="referee-invitations-hub">
      {/* Section Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <Award className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-100 font-sans flex items-center gap-2">
              <span>Referee Appointments & Invitations</span>
              {pendingInvitations.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  {pendingInvitations.length} Pending
                </span>
              )}
            </h3>
            <p className="text-[11px] text-slate-400 font-sans">
              Tournament organizers have invited your verified identity to officiate competitive fixtures.
            </p>
          </div>
        </div>

        {isLoading && (
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
            <span className="text-[10px] font-mono">Checking invitations...</span>
          </div>
        )}
      </div>

      {/* Global Error Notice */}
      {errorMessage && (
        <div className="p-3 bg-rose-950/30 border border-rose-900/40 rounded-xl text-xs text-rose-300 flex items-start gap-2 animate-in fade-in">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Global Success Notice */}
      {successMessage && (
        <div className="p-3 bg-emerald-950/30 border border-emerald-900/40 rounded-xl text-xs text-emerald-300 flex items-center justify-between animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successMessage}</span>
          </div>
          {onNavigateToOfficialsHub && (
            <button
              onClick={() => onNavigateToOfficialsHub()}
              className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[10px] rounded-lg transition cursor-pointer flex items-center gap-1"
            >
              <span>Workforce Hub</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      {/* Invitations Grid / List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <AnimatePresence mode="popLayout">
          {visibleInvitations.map((inv) => {
            const isActuallyExpired = inv.status === "EXPIRED" || (inv.status === "PENDING" && new Date(inv.expiresAt).getTime() <= Date.now());
            const isRevoked = inv.status === "REVOKED";
            const isPending = inv.status === "PENDING" && !isActuallyExpired && !isRevoked;
            const isAccepted = inv.status === "ACCEPTED";
            const isAcceptingThis = acceptingId === inv.id;

            return (
              <motion.div
                key={inv.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className={`p-4 rounded-2xl border transition relative overflow-hidden flex flex-col justify-between gap-4 ${
                  isPending
                    ? "bg-gradient-to-br from-slate-900 via-slate-900/90 to-amber-950/20 border-amber-500/30 shadow-lg shadow-amber-950/10"
                    : isAccepted
                    ? "bg-slate-900/50 border-emerald-500/20"
                    : isRevoked
                    ? "bg-slate-900/30 border-rose-900/30"
                    : "bg-slate-900/30 border-slate-800"
                }`}
                id={`referee-invitation-${inv.id}`}
              >
                {/* Card Top */}
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {inv.gameTitle && (
                          <span className="px-2 py-0.5 rounded-md text-[9px] font-mono font-bold bg-blue-500/10 text-blue-400 border border-blue-500/20 uppercase tracking-wider">
                            {inv.gameTitle}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md text-[9px] font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 uppercase tracking-wider">
                          Role: {inv.role || "Referee"}
                        </span>
                      </div>

                      <h4 className="text-sm font-bold text-slate-100 font-sans tracking-tight">
                        {inv.tournamentName || "Tournament Officiating Invitation"}
                      </h4>
                      
                      {inv.organizerName && (
                        <p className="text-[11px] text-slate-400 font-sans">
                          Organizer: <strong className="text-slate-300">{inv.organizerName}</strong>
                        </p>
                      )}
                    </div>

                    {/* Status Badge */}
                    <span
                      className={`px-2 py-0.5 rounded-md text-[9px] font-mono font-extrabold uppercase shrink-0 ${
                        isPending
                          ? "bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse"
                          : isAccepted
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                          : isRevoked
                          ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                          : "bg-slate-800 text-slate-400 border border-slate-700"
                      }`}
                    >
                      {isRevoked ? "REVOKED" : isActuallyExpired ? "EXPIRED" : inv.status}
                    </span>
                  </div>

                  {/* Contact / Recipient details */}
                  <div className="flex items-center gap-3 text-[10px] text-slate-400 font-mono pt-1">
                    {inv.email && (
                      <span className="flex items-center gap-1 truncate" title={inv.email}>
                        <Mail className="w-3 h-3 text-slate-500 shrink-0" />
                        <span className="truncate">{inv.email}</span>
                      </span>
                    )}
                    {inv.phoneNumber && (
                      <span className="flex items-center gap-1 truncate">
                        <Phone className="w-3 h-3 text-slate-500 shrink-0" />
                        <span>{inv.phoneNumber}</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Card Bottom / Actions */}
                <div className="pt-2 border-t border-slate-800/60 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-mono">
                    <Clock className="w-3 h-3" />
                    <span>
                      {isPending
                        ? `Expires: ${new Date(inv.expiresAt).toLocaleDateString()}`
                        : isAccepted
                        ? `Accepted: ${inv.acceptedAt ? new Date(inv.acceptedAt).toLocaleDateString() : 'Active'}`
                        : isRevoked
                        ? 'Revoked by Organizer'
                        : 'Expired'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {onSelectTournament && inv.tournamentId && (
                      <button
                        onClick={() => onSelectTournament(inv.tournamentId)}
                        className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-sans text-xs font-semibold rounded-lg transition cursor-pointer flex items-center gap-1"
                      >
                        <span>Details</span>
                      </button>
                    )}

                    {isPending && (
                      <button
                        onClick={() => handleAccept(inv)}
                        disabled={isAcceptingThis}
                        className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 active:scale-95 disabled:opacity-50 text-slate-950 font-sans text-xs font-bold rounded-lg transition cursor-pointer flex items-center gap-1.5 shadow-md shadow-amber-950/40"
                        id={`btn-accept-referee-${inv.id}`}
                      >
                        {isAcceptingThis ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Accepting...</span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Accept Appointment</span>
                          </>
                        )}
                      </button>
                    )}

                    {isAccepted && onNavigateToOfficialsHub && (
                      <button
                        onClick={() => onNavigateToOfficialsHub(inv.tournamentId)}
                        className="px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/20 font-sans text-xs font-bold rounded-lg transition cursor-pointer flex items-center gap-1"
                      >
                        <Award className="w-3.5 h-3.5" />
                        <span>Workforce Roster</span>
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </section>
  );
};
