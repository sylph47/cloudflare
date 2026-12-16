/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { BracketChampState, Tournament, TournamentStatus } from "../types";
import { PublicOrganizerProfile } from "../services/api/organizer.service";
import { Building2, ShieldCheck, Trophy, Calendar, ArrowLeft, ArrowRight, Gamepad2, X } from "lucide-react";

interface OrganizerProfileCardProps {
  organizerData: PublicOrganizerProfile;
  state: BracketChampState;
  onClose: () => void;
  onSelectTournament?: (tournamentId: string) => void;
  isSelf?: boolean;
}

export const OrganizerProfileCard: React.FC<OrganizerProfileCardProps> = ({
  organizerData,
  state,
  onClose,
  onSelectTournament,
  isSelf
}) => {
  const [showDetailedHistory, setShowDetailedHistory] = React.useState<boolean>(false);

  const orgName = organizerData.organizationName || organizerData.user?.displayName || "Tournament Organizer";
  const orgUsername = organizerData.user?.username || organizerData.slug;
  const logo = organizerData.organizationLogo ||
    organizerData.user?.photoUrl ||
    `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(orgName)}`;

  const formattedDate = organizerData.createdAt
    ? new Date(organizerData.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "long" })
    : "September 2026";

  // Filter hosted tournaments authored or managed by this organizer
  const hostedTournaments = React.useMemo(() => {
    const orgId = organizerData.id?.toLowerCase();
    const userId = organizerData.userId?.toLowerCase();
    const nameLower = orgName.toLowerCase();

    return state.tournaments.filter(t => {
      const matchOrgProfileId = t.organizerProfileId && t.organizerProfileId.toLowerCase() === orgId;
      const matchOrgId = (t as any).organizerId && (
        (t as any).organizerId.toLowerCase() === orgId ||
        (t as any).organizerId.toLowerCase() === userId
      );
      const matchOwnerId = (t as any).ownerId && (t as any).ownerId.toLowerCase() === userId;
      const matchCreatedBy = (t as any).createdBy && (t as any).createdBy.toLowerCase() === userId;
      const matchHostId = (t as any).hostId && (t as any).hostId.toLowerCase() === userId;
      const matchOrgName = (t as any).organizationName && (t as any).organizationName.toLowerCase() === nameLower;
      const matchOrganizerName = t.organizerName && t.organizerName.toLowerCase() === nameLower;

      return (
        matchOrgProfileId ||
        matchOrgId ||
        matchOwnerId ||
        matchCreatedBy ||
        matchHostId ||
        matchOrgName ||
        matchOrganizerName
      );
    });
  }, [state.tournaments, organizerData, orgName]);

  // Sort tournaments by creation / start date descending (most recent first)
  const sortedTournaments = React.useMemo(() => {
    return [...hostedTournaments].sort((a, b) => {
      const timeA = (a as any).createdAt ? new Date((a as any).createdAt).getTime() : (a.startDate ? new Date(a.startDate).getTime() : 0);
      const timeB = (b as any).createdAt ? new Date((b as any).createdAt).getTime() : (b.startDate ? new Date(b.startDate).getTime() : 0);
      return timeB - timeA;
    });
  }, [hostedTournaments]);

  // Total hosted count from real organizer data
  const totalTournamentsHosted =
    (organizerData as any).tournamentsCount ??
    (organizerData as any).totalTournaments ??
    (organizerData as any).stats?.totalHosted ??
    sortedTournaments.length;

  // Maximum 3 most recent tournaments for the compact card
  const recentTournaments = React.useMemo(() => {
    return sortedTournaments.slice(0, 3);
  }, [sortedTournaments]);

  // =========================================================================
  // VIEW 2: DEDICATED FULL TOURNAMENT HISTORY VIEW (TRIGGERED VIA VIEW MORE)
  // =========================================================================
  if (showDetailedHistory) {
    return (
      <div className="space-y-5 animate-fadeIn" id="organizer-detailed-history-view">
        {/* Detailed History Top Navigation Bar */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <button
            onClick={() => setShowDetailedHistory(false)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-slate-300 hover:text-white transition cursor-pointer"
            id="btn-back-to-organizer-profile"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-indigo-400" />
            <span>Back to Profile</span>
          </button>

          <div className="text-right">
            <span className="text-xs font-mono font-bold text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-1 rounded-lg">
              {totalTournamentsHosted} {totalTournamentsHosted === 1 ? "Tournament" : "Tournaments"}
            </span>
          </div>
        </div>

        <div>
          <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
            <Trophy className="h-5 w-5 text-indigo-400" />
            <span>Full Tournament History</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            All hosted championships and competitive arenas organized by {orgName}
          </p>
        </div>

        {/* Scrollable Detailed Tournament Cards */}
        {sortedTournaments.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-3" id="organizer-no-tournaments-empty">
            <div className="h-12 w-12 rounded-full bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center mx-auto text-indigo-400">
              <Trophy className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-slate-300">No Hosted Arenas Found</p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              This organizer has not published or hosted any tournaments yet.
            </p>
          </div>
        ) : (
          <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1" id="organizer-full-tournaments-list">
            {sortedTournaments.map(t => {
              const statusBadgeColor =
                t.status === TournamentStatus.LIVE
                  ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
                  : t.status === TournamentStatus.COMPLETED
                    ? "bg-slate-800 text-slate-400 border-slate-700"
                    : "bg-blue-500/10 text-blue-400 border-blue-500/20";

              return (
                <div
                  key={t.id}
                  className="p-4 rounded-2xl bg-slate-900/50 border border-slate-800 hover:border-slate-700 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                >
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider border ${statusBadgeColor}`}>
                        {t.status}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {t.participants?.length || 0} competitors
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-white group-hover:text-indigo-400 transition truncate">
                      {t.name}
                    </h3>

                    <p className="text-xs text-slate-400 flex items-center gap-2 font-mono">
                      <span className="flex items-center gap-1">
                        <Gamepad2 className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                        {t.game || (t as any).gameTitle || "Esports"}
                      </span>
                      <span>•</span>
                      <span>{t.format || "Elimination"}</span>
                    </p>
                  </div>

                  {onSelectTournament && (
                    <button
                      onClick={() => {
                        onClose();
                        onSelectTournament(t.id);
                      }}
                      className="py-2 px-3.5 rounded-xl bg-slate-900 hover:bg-indigo-600/20 border border-slate-800 hover:border-indigo-500/30 text-xs font-semibold text-slate-300 hover:text-indigo-300 transition flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <span>View Tournament</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Footer Navigation */}
        <div className="pt-2 flex items-center gap-3">
          <button
            onClick={() => setShowDetailedHistory(false)}
            className="flex-1 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-slate-300 hover:text-white rounded-xl transition cursor-pointer"
          >
            Back to Profile
          </button>
          <button
            onClick={onClose}
            className="py-2.5 px-6 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 hover:text-white rounded-xl transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 1: COMPACT ORGANIZER PROFILE CARD (DEFAULT - NO EXCESSIVE SCROLLING)
  // =========================================================================
  return (
    <div className="max-w-md mx-auto space-y-5 text-center py-2" id={`organizer-profile-${organizerData.id}`}>
      
      {/* 1. Identity Section: Avatar, Name, Handle, Badges, Joined, Bio */}
      <div className="space-y-3">
        <div className="relative inline-block mx-auto">
          <div className="absolute -inset-1 bg-gradient-to-r from-indigo-500 to-purple-600 rounded-full blur opacity-40"></div>
          <img
            src={logo}
            alt={orgName}
            className="h-20 w-20 rounded-full border-2 border-slate-800 bg-slate-900 object-cover relative z-10 mx-auto p-1"
            referrerPolicy="no-referrer"
          />
        </div>

        <div>
          <h2 className="text-xl font-extrabold text-white tracking-tight">
            {orgName}
          </h2>
          {orgUsername && (
            <p className="text-xs font-medium text-indigo-400 font-mono mt-0.5">
              @{orgUsername}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-semibold font-mono">
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-950/40 border border-indigo-800/40 text-indigo-300 text-[11px]">
            <Building2 className="h-3 w-3 text-indigo-400" />
            <span>Official Organizer</span>
          </span>

          {organizerData.verified && (
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-950/40 border border-emerald-800/40 text-emerald-300 text-[11px]">
              <ShieldCheck className="h-3 w-3 text-emerald-400" />
              <span>Verified Host</span>
            </span>
          )}

          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800 text-slate-400 text-[11px]">
            <Calendar className="h-3 w-3 text-indigo-400" />
            <span>Joined {formattedDate}</span>
          </span>
        </div>

        {organizerData.description && (
          <p className="text-xs text-slate-300 max-w-sm mx-auto leading-relaxed font-medium pt-0.5">
            {organizerData.description}
          </p>
        )}
      </div>

      {/* Divider */}
      <div className="border-t border-slate-800 my-4" />

      {/* 2. Total Tournaments Hosted */}
      <div className="py-1 space-y-0.5" id="organizer-total-tournaments-stat">
        <p className="text-3xl sm:text-4xl font-black text-white font-mono tracking-tight">
          {totalTournamentsHosted}
        </p>
        <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest font-mono">
          Total Tournaments Hosted
        </p>
      </div>

      {/* Divider */}
      <div className="border-t border-slate-800 my-4" />

      {/* 3. Recent Tournaments (Maximum 3 compact rows: Name & Game only) */}
      <div className="space-y-2.5 text-left" id="organizer-recent-tournaments-section">
        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">
          Recent Tournaments
        </h3>

        {recentTournaments.length === 0 ? (
          <div className="p-3.5 rounded-xl bg-slate-950/40 border border-slate-800/80 text-center">
            <p className="text-xs text-slate-400">No hosted tournaments yet.</p>
          </div>
        ) : (
          <div className="space-y-2" id="organizer-recent-tournaments-list">
            {recentTournaments.map(t => {
              const statusBadgeColor =
                t.status === TournamentStatus.LIVE
                  ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
                  : t.status === TournamentStatus.COMPLETED
                    ? "bg-slate-800 text-slate-400 border-slate-700"
                    : "bg-blue-500/10 text-blue-400 border-blue-500/20";

              return (
                <div
                  key={t.id}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-950/50 border border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">
                      {t.name}
                    </p>
                    <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                      {t.game || (t as any).gameTitle || "Esports"}
                    </p>
                  </div>

                  {t.status && (
                    <span className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider border shrink-0 ${statusBadgeColor}`}>
                      {t.status}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* View More Button */}
        {totalTournamentsHosted > 0 && (
          <button
            onClick={() => setShowDetailedHistory(true)}
            className="w-full py-2.5 px-4 bg-indigo-600/15 hover:bg-indigo-600/25 border border-indigo-500/30 text-indigo-300 hover:text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer mt-2"
            id="btn-view-more-tournaments"
          >
            <span>View More</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* 4. Close Button */}
      <div className="pt-2">
        <button
          onClick={onClose}
          className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-bold text-xs rounded-xl transition cursor-pointer"
          id="btn-close-organizer-profile"
        >
          Close
        </button>
      </div>

    </div>
  );
};
